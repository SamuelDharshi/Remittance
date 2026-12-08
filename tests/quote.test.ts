import { describe, it, expect } from "vitest";
import { curveAt } from "./helpers";
import { solveUsdcIn, yesOut, quoteRung, type CurveState } from "@/lib/pmamm";
import { buildQuote } from "@/lib/quote";
import { planProduct, productId, statusAt, type LockProduct } from "@/lib/products";
import { getCorridor } from "@/config/corridors";
import { toRaw } from "@/lib/units";

const NOW = 1_800_000_000;
const mxn = getCorridor("usdmxn")!;

function mkProduct(spot = 18.5, tenorSecs = 14 * 86_400): LockProduct {
  const plan = planProduct(mxn, spot, tenorSecs, NOW);
  return {
    id: productId("usdmxn", tenorSecs, NOW), corridorId: "usdmxn", label: mxn.label, tenorDays: tenorSecs / 86_400, expiryTs: NOW + tenorSecs, createdTs: NOW,
    spotAtCreation: spot, forwardAtCreation: plan.forward, spotObservation: { price: spot, conf: 0.001, publishTime: NOW, sourceKind: "pyth" }, sigma: plan.sigma, rateDiff: mxn.rateDiff, cap: plan.cap,
    rungs: plan.rungs.map((r) => ({ ...r, market: "m" + r.index, marketId: r.index, yesMint: "y", noMint: "n", seededPriceBps: r.seedBps, fairDigitalAtCreation: r.fairDigital })),
    status: "open", closesAt: plan.closesAt,
  };
}

describe("solveUsdcIn", () => {
  it("delivers the target YES within tolerance and costs more than rungNotional·price (fee + impact)", () => {
    const curve = curveAt(0.3, 5_000_000_000 /* L_eff, raw */);
    const target = toRaw(50);
    const inRaw = solveUsdcIn(curve, target)!;
    expect(yesOut(curve, inRaw)).toBeGreaterThanOrEqual(target - 1);
    expect(yesOut(curve, inRaw - 5)).toBeLessThan(target + 1);
    expect(inRaw).toBeGreaterThan(target * 0.3);
    expect(inRaw / 1e6 / 50).toBeLessThan(0.4);
  });
  it("returns null when the pool can't deliver", () => expect(solveUsdcIn(curveAt(0.5, 1_000_000), toRaw(500))).toBeNull());
  it("quoteRung sets minOut under the target by the slippage", () => {
    const q = quoteRung(curveAt(0.2, 5e9), 10, 0, 0.01)!;
    expect(q.minOutRaw).toBe(Math.floor(toRaw(10) * 0.99));
  });
});

describe("planProduct (keeper step)", () => {
  it("MXN 14d: 5 rungs, 8% cap, seed bps clamped to [100, 9900], strikes below spot", () => {
    const p = planProduct(mxn, 18.5, 14 * 86_400, NOW);
    expect(p.n).toBe(5);
    expect(p.cap).toBeCloseTo(0.08, 9);
    for (const r of p.rungs) { expect(r.seedBps).toBeGreaterThanOrEqual(100); expect(r.seedBps).toBeLessThanOrEqual(9900); expect(r.strike).toBeLessThan(18.5); }
    expect(p.rungs[0].seedBps).toBeGreaterThan(p.rungs[4].seedBps);
  });
  it("seed budget is spread proportionally to fair value", () => {
    const p = planProduct(mxn, 18.5, 14 * 86_400, NOW, 100);
    expect(p.rungs[0].seedUsdc).toBeGreaterThan(p.rungs[4].seedUsdc);
  });
});

describe("buildQuote", () => {
  const product = mkProduct();
  const curves = product.rungs.map((r) => curveAt(Math.min(0.9, r.fairDigitalAtCreation * 1.28 + 0.005), 5e10));
  const qs = (p: LockProduct, cs: CurveState[], delivered: number) => p.rungs.map((r, i) => quoteRung(cs[i], r.rungNotionalPerUnit * (delivered / p.spotAtCreation), i));
  const base = { corridor: mxn, product, spotObs: product.spotObservation, rungQuotes: qs(product, curves, 9250), settlement: { kind: "pyth" as const, name: "Pyth oracle" }, nowTs: NOW + 60 };

  it("builds a quote whose delivered amount and premium are coherent", () => {
    const q = buildQuote({ ...base, deliveredAmount: 9250 });
    if ("error" in q) throw new Error(q.error);
    expect(q.costTodayUsd).toBeCloseTo(500, 6);
    expect(q.premiumPct).toBeGreaterThan(0);
    expect(q.premiumPct).toBeLessThan(0.15);
    expect(q.rungs).toHaveLength(5);
    expect(q.rungs.every((r) => r.minOutRaw > 0)).toBe(true);
    expect(q.disclosures.join(" ")).toMatch(/don't move your money/i);
    expect(q.disclosures.join(" ")).toMatch(/steps/);
    expect(q.disclosures.join(" ")).toMatch(/cap/);
    expect(q.quoteValidUntil).toBe(NOW + 60 + 30);
  });
  it("blocks purchases after closesAt (one second before is fine, at closesAt is not)", () => {
    expect("error" in buildQuote({ ...base, deliveredAmount: 9250, nowTs: product.closesAt - 1 })).toBe(false);
    expect(buildQuote({ ...base, deliveredAmount: 9250, nowTs: product.closesAt })).toMatchObject({ code: "SalesClosed" });
    expect(statusAt(product, product.expiryTs + 1)).toBe("expired");
  });
  it("rejects amounts out of range and disabled corridors", () => {
    expect(buildQuote({ ...base, deliveredAmount: 1 })).toMatchObject({ code: "AmountOutOfRange" });
    expect(buildQuote({ ...base, deliveredAmount: 1e9 })).toMatchObject({ code: "AmountOutOfRange" });
    expect(buildQuote({ ...base, corridor: { ...mxn, enabled: false }, deliveredAmount: 9250 })).toMatchObject({ code: "CorridorDisabled" });
  });
  it("rejects when the pool prices above the premium ceiling (managed corridor: cap 20% → 25% max payout)", () => {
    const wild = { ...mxn, sigma: 0.28, managed: true, maxDelivered: 1e7 };
    const plan = planProduct(wild, 1500, 14 * 86_400, NOW);
    const p2: LockProduct = { ...product, rungs: plan.rungs.map((r) => ({ ...r, market: "m", marketId: r.index, yesMint: "y", noMint: "n", seededPriceBps: r.seedBps, fairDigitalAtCreation: r.fairDigital })), cap: plan.cap, closesAt: plan.closesAt, spotAtCreation: 1500, spotObservation: { ...product.spotObservation, price: 1500 } };
    const hot = p2.rungs.map(() => curveAt(0.85, 5e10));
    expect(buildQuote({ ...base, corridor: wild, product: p2, spotObs: p2.spotObservation, rungQuotes: qs(p2, hot, 750_000), deliveredAmount: 750_000 })).toMatchObject({ code: "PremiumAboveMax" });
  });
  it("enforces exposure limits when given a book", () => {
    expect(buildQuote({ ...base, deliveredAmount: 9250, open: [], navUsd: 100 })).toMatchObject({ code: "CorridorExposureCapReached" });
  });
});
