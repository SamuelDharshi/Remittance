// Quote builder (PRD §7.5). Server-side and chain-light: takes the live curve states as input so it is unit-testable.

import { CONFIG } from "@/config";
import { type Corridor, formatQuote, tenorAllowed } from "@/config/corridors";
import type { RungQuote } from "./pmamm";
import { payoutTable, type PayoutRow } from "./pricing";
import { checkNewLock, type OpenLock } from "./risk";
import type { LockProduct } from "./products";
import { statusAt } from "./status";
import type { Observation } from "./sources/types";

export type QuoteRungOut = { index: number; strike: number; rungNotional: number; curvePrice: number; usdcIn: number; usdcInRaw: number; minOutRaw: number };

export type Quote = {
  productId: string;
  corridorId: string;
  deliveredAmount: number;
  quoteCurrency: string;
  quoteSymbol: string;
  spot: number;
  forward: number;
  costTodayUsd: number;
  premiumUsd: number;
  premiumPct: number;
  premiumInQuote: number;
  guaranteedUntil: number;
  rungs: QuoteRungOut[];
  capPct: number;
  stepPct: number;
  payoutTable: PayoutRow[];
  settlementSource: { kind: "pyth" | "attested"; name: string; evidenceUri?: string };
  disclosures: string[];
  quoteValidUntil: number;
  notional: number;
};

export type QuoteError = { error: string; code: string };

export function disclosures(c: Corridor, capPct: number, settlement: { kind: "pyth" | "attested"; name: string }): string[] {
  const d = [
    "We don't move your money. We pay you the shortfall if the rate moves against you; you still send through whoever you already use.",
    "It pays in steps, so a small move in the rate may pay nothing.",
    `It stops at the cap: nothing beyond a ${(capPct * 100).toFixed(0)}% fall is covered.`,
    "Solana devnet, no real money. Not insurance, not compliant, not production-ready.",
  ];
  d.push(
    settlement.kind === "pyth"
      ? `Settles from ${settlement.name}. Our keeper authorises the resolution, and every price it accepts or rejects is public.`
      : `Settles from an official published rate (${settlement.name}), archived and signed, with the raw evidence public. That is a trusted operator, not a trustless oracle. The official rate can differ from the rate you actually get when you send.`,
  );
  if (c.managed) d.push("Managed currency: low measured volatility can end abruptly. Limits are tighter and tenors are capped at 30 days.");
  return d;
}

export function buildQuote(args: {
  corridor: Corridor;
  product: LockProduct;
  deliveredAmount: number;
  spotObs: Observation;
  rungQuotes: (RungQuote | null)[]; // index-aligned with product.rungs; from quoteRungsLive() (simulation-exact)
  settlement: { kind: "pyth" | "attested"; name: string };
  nowTs: number;
  open?: OpenLock[];
  navUsd?: number;
}): Quote | QuoteError {
  const { corridor: c, product: p, deliveredAmount, spotObs, rungQuotes, nowTs } = args;
  const err = (code: string, error: string): QuoteError => ({ code, error });

  if (!c.enabled) return err("CorridorDisabled", `${c.quote} is not enabled`);
  if (!tenorAllowed(c, Math.round(p.tenorDays)) && !p.demo) return err("TenorNotAllowed", "tenor not allowed for this corridor");
  if (!(deliveredAmount >= c.minDelivered) || !(deliveredAmount <= c.maxDelivered)) return err("AmountOutOfRange", `amount must be between ${formatQuote(c, c.minDelivered)} and ${formatQuote(c, c.maxDelivered)}`);
  const st = statusAt(p, nowTs);
  if (st !== "open") return err("SalesClosed", st === "closed" ? "sales closed for this product (too close to expiry)" : `product is ${st}`);

  const spot = spotObs.price;
  const notional = deliveredAmount / spot;
  const rungs: QuoteRungOut[] = [];
  for (const r of p.rungs) {
    const rungNotional = r.rungNotionalPerUnit * notional;
    const q = rungQuotes[r.index];
    if (!q) return err("PoolTooThin", `rung ${r.index} pool is too thin for this size`);
    rungs.push({ index: r.index, strike: r.strike, rungNotional, curvePrice: q.curvePrice, usdcIn: q.usdcIn, usdcInRaw: q.usdcInRaw, minOutRaw: q.minOutRaw });
  }
  const premiumUsd = rungs.reduce((a, r) => a + r.usdcIn, 0);
  if (premiumUsd > notional * CONFIG.maxPremiumPct) return err("PremiumAboveMax", `premium ${((premiumUsd / notional) * 100).toFixed(1)}% exceeds the ${(CONFIG.maxPremiumPct * 100).toFixed(0)}% ceiling`);

  if (args.open && args.navUsd !== undefined) {
    const chk = checkNewLock({ lock: { corridorId: c.id, managed: c.managed, notional, cap: p.cap, expiryTs: p.expiryTs, createdTs: nowTs }, open: args.open, navUsd: args.navUsd, nowTs });
    if (!chk.ok) return err(chk.code, chk.reason);
  }

  return {
    productId: p.id,
    corridorId: c.id,
    deliveredAmount,
    quoteCurrency: c.quote,
    quoteSymbol: c.quoteSymbol,
    spot,
    forward: p.forwardAtCreation,
    costTodayUsd: notional,
    premiumUsd,
    premiumPct: premiumUsd / notional,
    premiumInQuote: premiumUsd * spot,
    guaranteedUntil: p.expiryTs,
    rungs,
    capPct: p.cap,
    stepPct: p.cap / p.rungs.length,
    payoutTable: payoutTable(spot, p.rungs, notional, p.cap),
    settlementSource: { ...args.settlement, evidenceUri: "/api/resolution-log" },
    disclosures: [...disclosures(c, p.cap, args.settlement), `Protection levels were fixed when this product was created, at ${p.spotAtCreation.toFixed(4)} ${c.quote} per USD.`],
    quoteValidUntil: nowTs + CONFIG.quoteTtlSecs,
    notional,
  };
}
