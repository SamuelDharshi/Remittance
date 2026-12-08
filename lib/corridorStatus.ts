// Per-corridor state for /corridors, the partner API and the monitor (PRD §12, §9). Pure: all inputs are passed in.
import { CONFIG } from "@/config";
import type { Corridor } from "@/config/corridors";
import type { Book } from "./exposure";
import type { LockProduct, ResolutionLogEntry } from "./products";
import { capFor, corridorPremiumPct, sigmaFor, yearsFromDays } from "./pricing";
import { circuitBreakers, exposureOf, type OpenLock } from "./risk";
import { isSellable } from "./status";

/** Rejected prints since the last accepted one, for the §9.5 breaker. */
export function consecutiveRejections(log: ResolutionLogEntry[], corridorId: string): number {
  const mine = log.filter((l) => l.corridorId === corridorId);
  let n = 0;
  for (let i = mine.length - 1; i >= 0 && !mine[i].accepted; i--) n++;
  return n;
}

export type Headroom = {
  usedUsd: number; // maximum payout still owed on this corridor
  capUsd: number; // corridor limit, a fraction of NAV
  headroomUsd: number; // room for new max-payout: the tighter of the corridor and global limits
  usedFraction: number; // usedUsd / capUsd
};

const sumExposure = (open: OpenLock[]) => open.reduce((a, o) => a + exposureOf(o), 0);

export function headroomFor(c: Pick<Corridor, "id" | "managed">, book: Pick<Book, "open" | "navUsd">): Headroom {
  const capUsd = book.navUsd * (c.managed ? CONFIG.limits.corridorManaged : CONFIG.limits.corridorFreeFloat);
  const usedUsd = sumExposure(book.open.filter((o) => o.corridorId === c.id));
  const globalRoom = book.navUsd * CONFIG.limits.global - sumExposure(book.open);
  return { usedUsd, capUsd, headroomUsd: Math.max(0, Math.min(capUsd - usedUsd, globalRoom)), usedFraction: capUsd > 0 ? usedUsd / capUsd : 0 };
}

export type CorridorStatus = "open" | "paused" | "no-product" | "disabled";

export type CorridorRow = {
  id: string;
  label: string;
  quote: string;
  managed: boolean;
  enabled: boolean;
  status: CorridorStatus;
  reasons: string[]; // why it is paused or disabled
  sigma: number;
  sigmaUsed: number;
  rateDiff: number;
  tenors: { days: number; capPct: number; modelPremiumPct: number; openProductId: string | null }[];
  demoProductId: string | null; // a sellable short demo product, which is not one of the tenors above
  settlement: { kind: "pyth" | "attested"; name: string };
  exposure: Headroom | null; // null when the chain could not be read, or the corridor is disabled
};

export function corridorRows(i: {
  corridors: Corridor[];
  products: LockProduct[];
  log: ResolutionLogEntry[];
  book: Pick<Book, "open" | "navUsd"> | null;
  nowTs: number;
  events: Record<string, number[]>;
  pythKey: boolean; // false → the app reads the Coinbase reference fallback, and must say so
}): CorridorRow[] {
  return i.corridors.map((c) => {
    const sellable = i.products.filter((p) => p.corridorId === c.id && !p.demo && isSellable(p, i.nowTs));
    const tenors = c.tenorsDays.map((days) => ({
      days,
      capPct: capFor({ sigma: c.sigma, T: yearsFromDays(days), managed: c.managed }),
      modelPremiumPct: corridorPremiumPct(c, days),
      openProductId: sellable.filter((p) => Math.round(p.tenorDays) === days).sort((a, b) => b.expiryTs - a.expiryTs)[0]?.id ?? null,
    }));
    const exposure = c.enabled && i.book ? headroomFor(c, i.book) : null;
    const demoProductId = i.products.find((p) => p.corridorId === c.id && p.demo && isSellable(p, i.nowTs))?.id ?? null;
    const anyOpen = !!demoProductId || tenors.some((t) => t.openProductId);
    const reasons = !c.enabled
      ? [c.settlement.kind === "attested" ? "no central-bank adapter is connected to settlement yet" : "switched off in config"]
      : circuitBreakers({
          configuredSigma: c.sigma,
          consecutiveRejectedPrints: consecutiveRejections(i.log, c.id),
          corridorExposure: exposure?.usedUsd ?? 0,
          corridorExposureCap: exposure?.capUsd ?? 0,
          eventTimes: i.events[c.id],
          nowTs: i.nowTs,
          tenorSecs: Math.max(...c.tenorsDays) * 86_400,
        });
    const status: CorridorStatus = !c.enabled ? "disabled" : reasons.length ? "paused" : anyOpen ? "open" : "no-product";
    const settlement =
      c.settlement.kind === "attested"
        ? { kind: "attested" as const, name: c.settlement.sourceName }
        : { kind: "pyth" as const, name: i.pythKey ? "Pyth oracle" : "Coinbase reference rate (fallback: no Pyth key)" };
    return { id: c.id, label: c.label, quote: c.quote, managed: c.managed, enabled: c.enabled, status, reasons, sigma: c.sigma, sigmaUsed: sigmaFor(c.sigma, c.managed), rateDiff: c.rateDiff, tenors, demoProductId, settlement, exposure };
  });
}
