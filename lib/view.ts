// The shapes the UI consumes. Client-safe (types only + pure mapping).
import { getCorridor } from "@/config/corridors";
import { statusAt } from "./status";
import type { LockProduct, ProductRung } from "./products";

export type P = {
  productId: string;
  slug: string; // same as productId
  label: string;
  assetId: string; // corridor id, e.g. "usdinr"
  class: "fx";
  source: "pyth" | "attested";
  sourceName: string;
  expiryTs: number;
  closesAt: number;
  status: "open" | "closed" | "expired" | "resolved";
  strikes: number[];
  cap: number;
  sigma: number;
  rungCount: number;
  tenorDays: number;
  demo: boolean;
  settled: boolean;
  settlementPrice: number | null;
  quoteCcy: string;
  quoteSymbol: string;
  locale: string;
  minDelivered: number;
  maxDelivered: number;
  createdSpot: number;
  rungs: Pick<ProductRung, "index" | "strike" | "rungNotionalPerUnit" | "market" | "yesMint" | "noMint">[];
};

export type Catalogue = { now: number; products: P[] };

export function toView(p: LockProduct, nowTs: number): P {
  const c = getCorridor(p.corridorId)!;
  const status = statusAt(p, nowTs);
  return {
    productId: p.id, slug: p.id, label: p.label, assetId: p.corridorId, class: "fx",
    source: c.settlement.kind, sourceName: p.spotObservation.sourceName ?? (c.settlement.kind === "pyth" ? "Pyth oracle" : c.settlement.sourceName),
    expiryTs: p.expiryTs, closesAt: p.closesAt, status, strikes: p.rungs.map((r) => r.strike), cap: p.cap, sigma: p.sigma, rungCount: p.rungs.length,
    tenorDays: p.tenorDays, demo: !!p.demo, settled: status === "resolved", settlementPrice: p.settlement?.price ?? null,
    quoteCcy: c.quote, quoteSymbol: c.quoteSymbol, locale: c.locale, minDelivered: c.minDelivered, maxDelivered: c.maxDelivered, createdSpot: p.spotAtCreation,
    rungs: p.rungs.map(({ index, strike, rungNotionalPerUnit, market, yesMint, noMint }) => ({ index, strike, rungNotionalPerUnit, market, yesMint, noMint })),
  };
}
