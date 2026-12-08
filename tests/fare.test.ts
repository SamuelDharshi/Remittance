import { describe, it, expect } from "vitest";
import { digUp, fareLadder, fareSide, farePayout, farePayoutTable, fareModelPct, FARE, checkFareSettlement, FARE_WINDOW_SECS } from "@/lib/fare";
import { digDown, settlementSide } from "@/lib/pricing";

const week = 7 * 86_400;

describe("fare settlement direction (the opposite of a rate lock)", () => {
  it("a fare ABOVE the strike pays", () => {
    expect(fareSide(230, 220)).toBe("yes");
    expect(fareSide(210, 220)).toBe("no");
    expect(fareSide(220, 220)).toBe("no");
  });
  it("is the mirror of the remittance rule", () => {
    expect(fareSide(230, 220)).not.toBe(settlementSide(230, 220));
  });
  it("a fare that FELL pays nothing", () => expect(farePayout(150, fareLadder(216, week), 216)).toBe(0));
});

describe("fare ladder", () => {
  const rungs = fareLadder(216, week);
  it("has five strikes above today's fare, rising", () => {
    expect(rungs).toHaveLength(FARE.rungs);
    rungs.forEach((r, i) => { expect(r.strike).toBeGreaterThan(216); if (i) expect(r.strike).toBeGreaterThan(rungs[i - 1].strike); });
  });
  it("further steps are less likely, and seed prices stay in pm-AMM bounds", () => {
    rungs.forEach((r, i) => { if (i) expect(r.digital).toBeLessThan(rungs[i - 1].digital); expect(r.seedBps).toBeGreaterThanOrEqual(100); expect(r.seedBps).toBeLessThanOrEqual(9900); });
  });
  it("pays exactly the rise at the cap and nothing beyond it", () => {
    expect(farePayout(216 * 1.25, rungs, 216)).toBeCloseTo(54, 8);
    expect(farePayout(216 * 2, rungs, 216)).toBeCloseTo(54, 8);
    expect(farePayoutTable(216, rungs, 216).at(-1)!.payout).toBeCloseTo(54, 8);
  });
  it("digUp and digDown are complements", () => expect(digUp(100, 110, 0.35, 0.1) + digDown(100, 110, 0.35, 0.1)).toBeCloseTo(1, 12));
  it("model price is a few percent of the fare", () => {
    const p = fareModelPct(fareLadder(216, 14 * 86_400));
    expect(p).toBeGreaterThan(0.02);
    expect(p).toBeLessThan(0.05);
  });
});

describe("fare settlement guard", () => {
  const base = { expiryTs: 1000, nowTs: 1060, fareAtCreation: 216, fare: 230 };
  it("accepts a normal settlement", () => expect(checkFareSettlement(base)).toEqual({ ok: true }));
  it("refuses before expiry", () => expect(checkFareSettlement({ ...base, nowTs: 999 }).ok).toBe(false));
  it("accepts up to the end of the window, refuses after it", () => {
    expect(checkFareSettlement({ ...base, nowTs: 1000 + FARE_WINDOW_SECS }).ok).toBe(true);
    expect(checkFareSettlement({ ...base, nowTs: 1001 + FARE_WINDOW_SECS }).ok).toBe(false);
  });
  it("refuses garbage and absurd fares", () => {
    for (const fare of [0, -1, NaN, 1000, 20]) expect(checkFareSettlement({ ...base, fare }).ok).toBe(false);
  });
});
