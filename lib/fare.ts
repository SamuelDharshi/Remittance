// Flight FARE locks — pure pricing. Separate from remittance on purpose: the direction is the OPPOSITE.
// A fare lock pays when the fare goes UP; a rate lock pays when the rate goes DOWN. Never mix the two comparisons.
// A fare lock does NOT book a ticket or hold a seat. It pays cash.
import { clampSeedBps, d2, Phi, DEFAULT_LOAD_BPS, PM_AMM_FEE, yearsFromSecs } from "./pricing";

export const FARE = { sigma: 0.35, cap: 0.25, rungs: 5 } as const; // σ is an assumption, not measured

export type FareRung = { index: number; strike: number; rungNotionalPerUnit: number; digital: number; seedBps: number };

/** P(fare_T > K). */
export function digUp(S: number, K: number, sigma: number, T: number): number {
  if (T <= 0) return S > K ? 1 : 0;
  return Phi(d2(S, K, sigma, T));
}

/** Midpoint strikes ABOVE today's fare; each step covers an equal slice (a fare rise is a linear cost). */
export function fareLadder(fare: number, tenorSecs: number, sigma: number = FARE.sigma, cap: number = FARE.cap, n: number = FARE.rungs): FareRung[] {
  const T = yearsFromSecs(tenorSecs);
  const step = cap / n;
  return Array.from({ length: n }, (_, i) => {
    const strike = fare * (1 + step * (i + 0.5));
    const digital = digUp(fare, strike, sigma, T);
    return { index: i, strike, rungNotionalPerUnit: step, digital, seedBps: clampSeedBps(digital * (1 + DEFAULT_LOAD_BPS / 10_000) * 10_000) };
  });
}

/** Model price as a fraction of the fare (the live price comes from the pool). */
export const fareModelPct = (rungs: FareRung[]): number => rungs.reduce((a, r) => a + r.rungNotionalPerUnit * r.digital, 0) * (1 + DEFAULT_LOAD_BPS / 10_000) * (1 + PM_AMM_FEE);

/** THE comparison for fares: settled fare ABOVE the strike → the step pays. */
export function fareSide(settledFare: number, strike: number): "yes" | "no" {
  return settledFare > strike ? "yes" : "no";
}

export function farePayout(settledFare: number, rungs: Pick<FareRung, "strike" | "rungNotionalPerUnit">[], notional: number): number {
  return rungs.reduce((a, r) => a + (fareSide(settledFare, r.strike) === "yes" ? r.rungNotionalPerUnit * notional : 0), 0);
}

export function farePayoutTable(fare: number, rungs: Pick<FareRung, "strike" | "rungNotionalPerUnit">[], notional: number, cap: number = FARE.cap) {
  return [0.1, 0.25, 0.5, 0.75, 1, 1.4].map((k) => {
    const rise = cap * k;
    const payout = farePayout(fare * (1 + rise), rungs, notional);
    return { risePct: rise, payout, extraCost: notional * rise };
  });
}

// ───────────── settlement guard ─────────────
/** SerpApi has no price history, so a fare is read at settlement time. This is how late that may be. */
export const FARE_WINDOW_SECS = 12 * 3600;
export const FARE_MAX_MOVE = 0.6;

export function checkFareSettlement(a: { expiryTs: number; nowTs: number; fareAtCreation: number; fare: number }): { ok: true } | { ok: false; reason: string } {
  if (a.nowTs < a.expiryTs) return { ok: false, reason: "not expired yet" };
  if (a.nowTs > a.expiryTs + FARE_WINDOW_SECS) return { ok: false, reason: `missed the ${FARE_WINDOW_SECS / 3600} hour settlement window` };
  if (!Number.isFinite(a.fare) || a.fare <= 0) return { ok: false, reason: "bad fare" };
  if (Math.abs(a.fare / a.fareAtCreation - 1) > FARE_MAX_MOVE) return { ok: false, reason: `fare moved over ${FARE_MAX_MOVE * 100}%, check by hand` };
  return { ok: true };
}
