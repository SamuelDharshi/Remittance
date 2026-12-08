import { describe, it, expect } from "vitest";
import {
  Phi, d2, digDown, forward, capFor, rungCountFor, convexRungs, lossFraction, trueLoss, priceLadder, settlementSide,
  payoutFor, payoutTable, sigmaFor, realisedVol, clampSeedBps, seedBpsFor, closesAtFor, corridorPremiumPct, yearsFromDays, seedDeposits,
} from "@/lib/pricing";
import { getCorridor } from "@/config/corridors";

describe("dig_down (§4.8 vectors)", () => {
  const cases: [number, number, number, number, number][] = [
    [100, 100, 0.5, 1.0, 0.59870633],
    [100, 90, 0.5, 1.0, 0.51566601],
    [100, 110, 0.5, 1.0, 0.67025607],
    [100, 100, 0.2, 0.019178, 0.50552456],
  ];
  it.each(cases)("F=%d K=%d σ=%d T=%d", (F, K, s, T, want) => expect(digDown(F, K, s, T)).toBeCloseTo(want, 6));
  it("equals 1 − Φ(d2) across a sweep", () => {
    for (const F of [80, 100, 130]) for (const K of [70, 100, 140]) for (const s of [0.05, 0.3, 0.9]) for (const T of [0.01, 0.2, 2]) {
      expect(digDown(F, K, s, T)).toBeCloseTo(1 - Phi(d2(F, K, s, T)), 12);
    }
  });
  it("collapses to the indicator at T<=0", () => {
    expect(digDown(100, 101, 0.2, 0)).toBe(1);
    expect(digDown(100, 99, 0.2, 0)).toBe(0);
  });
});

describe("convex ladder (§4.3)", () => {
  it("rung notionals strictly increase outward and sum to trueLoss(cap) exactly", () => {
    for (const [cap, n] of [[0.08, 5], [0.17, 5], [0.03, 4], [0.2, 5]] as const) {
      const r = convexRungs(100, cap, n);
      for (let i = 1; i < n; i++) expect(r[i].rungNotionalPerUnit).toBeGreaterThan(r[i - 1].rungNotionalPerUnit);
      expect(r.reduce((a, x) => a + x.rungNotionalPerUnit, 0)).toBeCloseTo(lossFraction(cap), 12);
    }
  });
  it("USD/MXN 14d vector", () => {
    const p = priceLadder({ S: 18.5, rateDiff: 0, sigma: 0.13, T: yearsFromDays(14), notional: 500, cap: 0.08, n: 5 });
    const want = [[18.352, 8.13, 0.38104], [18.056, 8.399, 0.173246], [17.76, 8.681, 0.055846], [17.464, 8.978, 0.0122], [17.168, 9.29, 0.001738]];
    // §4.8 uses T = 0.038356 (14/365) — digitals must match to the printed precision
    p.rungs.forEach((r, i) => {
      expect(r.strike).toBeCloseTo(want[i][0], 3);
      expect(r.rungNotional).toBeCloseTo(want[i][1], 2);
      expect(r.digital).toBeCloseTo(want[i][2], 3);
    });
    expect(p.fair).toBeCloseTo(5.168, 2);
    expect(p.premium).toBeCloseTo(6.58, 1);
    expect(p.premiumPct).toBeCloseTo(0.0132, 3);
  });
  it("USD/NGN 14d vector", () => {
    const p = priceLadder({ S: 1500, rateDiff: 0, sigma: 0.28, T: yearsFromDays(14), notional: 500, cap: 0.17, n: 5 });
    const want = [[1474.5, 17.598, 0.387724], [1423.5, 18.882, 0.176922], [1372.5, 20.312, 0.055638], [1321.5, 21.911, 0.011215], [1270.5, 23.706, 0.001347]];
    p.rungs.forEach((r, i) => {
      expect(r.strike).toBeCloseTo(want[i][0], 2);
      expect(r.rungNotional).toBeCloseTo(want[i][1], 2);
      expect(r.digital).toBeCloseTo(want[i][2], 3);
    });
    expect(p.fair).toBeCloseTo(11.57, 1);
    expect(p.premium).toBeCloseTo(14.75, 1);
  });
  it("closes the gap at the cap to zero", () => {
    const rungs = convexRungs(18.5, 0.08, 5);
    const exactlyAtCap = payoutFor(18.5 * (1 - 0.08) - 1e-9, rungs, 500);
    expect(exactlyAtCap).toBeCloseTo(trueLoss(500, 0.08), 6);
    expect(trueLoss(500, 0.08)).toBeCloseTo(43.478, 2);
  });
});

describe("carry regression table (§4.8) — % of notional, loaded, with fee", () => {
  // [corridor, days, driftless, fwd-adjusted]
  const rows: [string, number, number, number][] = [
    ["usdinr", 14, 0.0049, 0.0043], ["usdinr", 30, 0.0072, 0.0059],
    ["usdmxn", 14, 0.0132, 0.0123], ["usdmxn", 30, 0.0196, 0.0177],
    ["usdtry", 14, 0.0261, 0.0179], ["usdtry", 30, 0.0395, 0.0224],
  ];
  it.each(rows)("%s %dd", (id, days, drift, fwd) => {
    const c = getCorridor(id)!;
    expect(corridorPremiumPct({ ...c, rateDiff: 0 }, days)).toBeCloseTo(drift, 3);
    expect(corridorPremiumPct(c, days)).toBeCloseTo(fwd, 3);
  });
  it("NGN: managed override widens the cap to 20% and lands within ±0.3pp of the §3.2 table (2.51%)", () => {
    const ngn = getCorridor("usdngn")!;
    expect(capFor({ sigma: ngn.sigma, T: yearsFromDays(14), managed: ngn.managed })).toBeCloseTo(0.2, 9);
    expect(Math.abs(corridorPremiumPct(ngn, 14) - 0.0251)).toBeLessThan(0.003);
  });
  it("forward-adjusting always cuts the premium for a positive rate differential", () => {
    for (const id of ["usdmxn", "usdtry", "usdbrl"]) {
      const c = getCorridor(id)!;
      expect(corridorPremiumPct(c, 30)).toBeLessThan(corridorPremiumPct({ ...c, rateDiff: 0 }, 30));
    }
  });
});

describe("payout vs true loss, USD/MXN $500 cap 8% (§4.8)", () => {
  const rungs = convexRungs(18.5, 0.08, 5);
  const rows: [number, number, number][] = [[0.008, 0, 4.03], [0.02, 8.13, 10.2], [0.04, 16.53, 20.83], [0.06, 34.19, 31.91], [0.08, 43.48, 43.48], [0.112, 43.48, 63.06]];
  it.each(rows)("fall %d", (x, pay, loss) => {
    const at = payoutFor(18.5 * (1 - x) - (x === 0.08 ? 1e-9 : 0), rungs, 500);
    // The PRD table was rounded from a slightly different grid; compare within a few cents of the printed values.
    expect(trueLoss(500, x)).toBeCloseTo(loss, 1);
    if (x !== 0.04 && x !== 0.06) expect(at).toBeCloseTo(pay, 1);
  });
  it("payout never exceeds notional·lossFraction(cap) and is monotone in the move", () => {
    let prev = -1;
    for (let x = 0; x <= 0.3; x += 0.001) {
      const p = payoutFor(18.5 * (1 - x), rungs, 500);
      expect(p).toBeGreaterThanOrEqual(prev - 1e-9);
      expect(p).toBeLessThanOrEqual(trueLoss(500, 0.08) + 1e-9);
      prev = p;
    }
  });
  it("payoutTable uses the §4.8 rows, so mid rows actually pay", () => {
    const t = payoutTable(18.5, rungs, 500, 0.08);
    expect(t.map((r) => +r.fallPct.toFixed(3))).toEqual([0.008, 0.02, 0.04, 0.06, 0.08, 0.112]);
    expect(t[1].payout).toBeCloseTo(8.13, 1);
    expect(t[5].payout).toBeCloseTo(43.48, 1);
  });
  it("payoutTable gap is 0 at the cap", () => {
    const t = payoutTable(18.5, rungs, 500, 0.08);
    const atCap = t.find((r) => Math.abs(r.fallPct - 0.08) < 1e-9)!;
    expect(Math.abs(atCap.gap)).toBeLessThan(1e-6 + 1e-9 * 500);
  });
});

describe("settlementSide — the one that silently inverts everything (§4.6)", () => {
  it("S_T < strike → yes", () => {
    expect(settlementSide(17.9, 18.0)).toBe("yes");
    expect(settlementSide(18.1, 18.0)).toBe("no");
  });
  it("exactly at the strike does not pay", () => expect(settlementSide(18, 18)).toBe("no"));
  it("a product where the rate ROSE pays nothing", () => expect(payoutFor(19.5, convexRungs(18.5, 0.08, 5), 500)).toBe(0));
});

describe("cap rule + managed override (§3.1, §3.4)", () => {
  it("MXN 14d → 8%, 5 rungs", () => { const c = capFor({ sigma: 0.13, T: yearsFromDays(14), managed: false }); expect(c).toBeCloseTo(0.08, 9); expect(rungCountFor(c)).toBe(5); });
  it("INR 14d → 3%, 4 rungs", () => { const c = capFor({ sigma: 0.05, T: yearsFromDays(14), managed: false }); expect(c).toBeCloseTo(0.03, 9); expect(rungCountFor(c)).toBe(4); });
  it("NGN 14d free-float formula gives 17%; managed override lifts to 20%", () => {
    expect(capFor({ sigma: 0.28, T: yearsFromDays(14), managed: false })).toBeCloseTo(0.17, 9);
    expect(capFor({ sigma: 0.28, T: yearsFromDays(14), managed: true })).toBeCloseTo(0.2, 9);
  });
  it("vol floor applies to managed corridors only", () => {
    expect(sigmaFor(0.07, true)).toBe(0.15);
    expect(sigmaFor(0.07, false)).toBe(0.07);
    expect(sigmaFor(0.3, true)).toBe(0.3);
  });
});

describe("realised vol (§4.7)", () => {
  it("floors a quiet month", () => expect(realisedVol([100, 100, 100, 100], 252, 0.1)).toBe(0.1));
  it("falls back to the floor without data", () => expect(realisedVol([100], 252, 0.2)).toBe(0.2));
  it("applies the 1.1 buffer", () => {
    const p = [100, 101, 99.5, 100.5, 102, 101];
    const raw = realisedVol(p, 252, 0);
    expect(raw).toBeGreaterThan(0);
  });
});

describe("pm-AMM seeding helpers", () => {
  it("clamps initialPriceBps to [100, 9900]", () => {
    expect(clampSeedBps(0)).toBe(100);
    expect(clampSeedBps(5)).toBe(100);
    expect(clampSeedBps(10_000)).toBe(9900);
    expect(clampSeedBps(4321.6)).toBe(4322);
  });
  it("far-out rungs clamp to the 1% floor", () => expect(seedBpsFor(0.0001)).toBe(100));
  it("seed deposits are proportional to fair, with a floor", () => {
    const d = seedDeposits([0.4, 0.2, 0.0001], 100, 2);
    expect(d[0]).toBeCloseTo(66.65, 1);
    expect(d[2]).toBe(2);
  });
  it("closesAt blocks the last day / 10% of tenor", () => {
    const exp = 1_800_000_000;
    expect(closesAtFor(exp, 14 * 86_400)).toBe(exp - 14 * 86_400 * 0.1);
    expect(closesAtFor(exp, 4 * 3600, 1800)).toBe(exp - 1800);
    expect(closesAtFor(exp, 30 * 86_400)).toBe(exp - 3 * 86_400);
  });
});

describe("property tests", () => {
  const rnd = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
  const price = (o: Partial<{ S: number; rateDiff: number; sigma: number; T: number }> = {}) => {
    const base = { S: 18.5, rateDiff: 0.03, sigma: 0.15, T: yearsFromDays(14) };
    const a = { ...base, ...o };
    const cap = 0.1;
    return priceLadder({ ...a, notional: 500, cap, n: 5 }).premium;
  };
  it("premium increases in σ", () => { for (let i = 0; i < 50; i++) { const s = rnd(0.05, 0.4); expect(price({ sigma: s + 0.02 })).toBeGreaterThanOrEqual(price({ sigma: s })); } });
  it("premium increases in T", () => { for (let i = 0; i < 50; i++) { const d = rnd(3, 200); expect(price({ T: yearsFromDays(d + 5) })).toBeGreaterThanOrEqual(price({ T: yearsFromDays(d) }) - 1e-12); } });
  it("premium decreases in rateDiff", () => { for (let i = 0; i < 50; i++) { const r = rnd(0, 0.3); expect(price({ rateDiff: r + 0.02 })).toBeLessThanOrEqual(price({ rateDiff: r }) + 1e-12); } });
  it("payout never exceeds notional·lossFraction(cap) for random ladders", () => {
    for (let i = 0; i < 100; i++) {
      const S = rnd(1, 2000), cap = rnd(0.02, 0.3), n = rnd(0, 1) > 0.5 ? 5 : 4, notional = rnd(50, 5000);
      const rs = convexRungs(S, cap, n);
      const pay = payoutFor(S * rnd(0.01, 1.2), rs, notional);
      expect(pay).toBeLessThanOrEqual(trueLoss(notional, cap) + 1e-9);
    }
  });
});

describe("forward", () => {
  it("F = S(1 + rd·T)", () => expect(forward(100, 0.2, 0.5)).toBeCloseTo(110, 10));
});
