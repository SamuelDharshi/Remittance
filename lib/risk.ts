// Exposure accounting + risk limits + circuit breakers (PRD §9.3–§9.5). Pure.
// exposureOf(position) = notional · cap  — the maximum payout in USD terms (≈ trueLoss at the cap).

import { CONFIG } from "@/config";
import { trueLoss } from "./pricing";

export type OpenLock = { corridorId: string; managed: boolean; notional: number; cap: number; expiryTs: number; createdTs: number };

export const exposureOf = (l: Pick<OpenLock, "notional" | "cap">): number => trueLoss(l.notional, l.cap);

export type Limits = typeof CONFIG.limits;

export type LimitCheck = { ok: true } | { ok: false; code: string; reason: string };

/**
 * Check a prospective lock against §9.4. `navUsd` is the underwriting capital (Phase A: the keeper's seeded USDC).
 * Correlation is the trap: every corridor is USD-funded, so the global limit assumes correlation ≈ 1 in a stress move.
 */
export function checkNewLock(args: { lock: OpenLock; open: OpenLock[]; navUsd: number; nowTs: number; limits?: Limits }): LimitCheck {
  const L = args.limits ?? CONFIG.limits;
  const { lock, open, navUsd, nowTs } = args;
  const add = exposureOf(lock);

  if (lock.notional > L.maxNotionalPerLock) return { ok: false, code: "NotionalAboveCap", reason: `max $${L.maxNotionalPerLock} per lock` };
  if (!(navUsd > 0)) return { ok: false, code: "NoCapital", reason: "no underwriting capital" };

  const corridorNow = open.filter((o) => o.corridorId === lock.corridorId).reduce((a, o) => a + exposureOf(o), 0);
  const corridorCap = navUsd * (lock.managed ? L.corridorManaged : L.corridorFreeFloat);
  if (corridorNow + add > corridorCap) return { ok: false, code: "CorridorExposureCapReached", reason: `corridor exposure would exceed ${(corridorCap / navUsd) * 100}% of NAV` };

  const globalNow = open.reduce((a, o) => a + exposureOf(o), 0);
  if (globalNow + add > navUsd * L.global) return { ok: false, code: "GlobalExposureCapReached", reason: `global exposure would exceed ${L.global * 100}% of NAV` };

  const sameExpiry = open.filter((o) => Math.floor(o.expiryTs / 86_400) === Math.floor(lock.expiryTs / 86_400)).reduce((a, o) => a + exposureOf(o), 0);
  if (sameExpiry + add > navUsd * L.perExpiry) return { ok: false, code: "ExpiryConcentration", reason: `exposure settling on one date would exceed ${L.perExpiry * 100}% of NAV` };

  const last24 = open.filter((o) => o.createdTs > nowTs - 86_400).reduce((a, o) => a + exposureOf(o), 0);
  if (last24 + add > navUsd * L.new24h) return { ok: false, code: "VelocityLimit", reason: `new exposure in 24h would exceed ${L.new24h * 100}% of NAV` };

  return { ok: true };
}

export type BreakerInput = {
  realisedVol5d?: number; // annualised, optional
  configuredSigma: number;
  consecutiveRejectedPrints: number;
  attestationDisputed?: boolean;
  corridorExposure: number;
  corridorExposureCap: number;
  /** unix seconds of scheduled central-bank decisions for this corridor's currency */
  eventTimes?: number[];
  nowTs: number;
  tenorSecs: number;
  maxRejectedPrints?: number;
};

/** §9.5 — reasons to pause NEW sales on a corridor. Empty array = open. */
export function circuitBreakers(i: BreakerInput): string[] {
  const out: string[] = [];
  if (i.realisedVol5d !== undefined && i.realisedVol5d > 2 * i.configuredSigma) out.push("realised vol over 5 days exceeds 2× configured σ");
  if (i.consecutiveRejectedPrints >= (i.maxRejectedPrints ?? 3)) out.push(`oracle rejected ${i.consecutiveRejectedPrints} consecutive prints`);
  if (i.attestationDisputed) out.push("attestation under dispute");
  if (i.corridorExposureCap > 0 && i.corridorExposure >= 0.9 * i.corridorExposureCap) out.push("corridor exposure within 10% of its cap");
  if ((i.eventTimes ?? []).some((t) => t > i.nowTs && t <= i.nowTs + i.tenorSecs)) out.push("a scheduled central-bank decision falls inside this tenor");
  return out;
}
