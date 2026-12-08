import { describe, it, expect } from "vitest";
import { exposureOf, checkNewLock, circuitBreakers, type OpenLock } from "@/lib/risk";
import { trueLoss } from "@/lib/pricing";

const NOW = 1_800_000_000;
const lock = (o: Partial<OpenLock> = {}): OpenLock => ({ corridorId: "usdmxn", managed: false, notional: 500, cap: 0.08, expiryTs: NOW + 14 * 86_400, createdTs: NOW, ...o });

describe("exposure accounting", () => {
  it("exposure = max payout = true loss at the cap", () => expect(exposureOf(lock())).toBeCloseTo(trueLoss(500, 0.08), 9));
});

describe("§9.4 limits", () => {
  const nav = 100_000;
  it("allows a normal lock", () => expect(checkNewLock({ lock: lock(), open: [], navUsd: nav, nowTs: NOW }).ok).toBe(true));
  it("blocks over the per-lock maximum", () => expect(checkNewLock({ lock: lock({ notional: 6000 }), open: [], navUsd: nav, nowTs: NOW })).toMatchObject({ ok: false, code: "NotionalAboveCap" }));
  it("managed corridors are capped harder than free-floaters", () => {
    const open = Array.from({ length: 60 }, () => lock({ managed: true, corridorId: "usdngn", createdTs: NOW - 5 * 86_400, expiryTs: NOW + 9 * 86_400 }));
    const r = checkNewLock({ lock: lock({ managed: true, corridorId: "usdngn", notional: 5000, cap: 0.2 }), open, navUsd: 30_000, nowTs: NOW });
    expect(r).toMatchObject({ ok: false, code: "CorridorExposureCapReached" });
  });
  it("the global cap binds when every corridor is filled simultaneously", () => {
    const corridors = ["a", "b", "c", "d", "e"];
    const open: OpenLock[] = [];
    let rejected = false;
    for (let i = 0; i < 2000 && !rejected; i++) {
      const l = lock({ corridorId: corridors[i % 5], notional: 1000, cap: 0.1, createdTs: NOW - 2 * 86_400 - i, expiryTs: NOW + (i % 40) * 86_400 });
      const r = checkNewLock({ lock: l, open, navUsd: 50_000, nowTs: NOW });
      if (r.ok) open.push(l); else rejected = true;
    }
    expect(rejected).toBe(true);
    expect(open.reduce((a, o) => a + exposureOf(o), 0)).toBeLessThanOrEqual(50_000 * 0.6 + 1e-6);
  });
  it("exposure decrements when a lock leaves the book", () => {
    const open = [lock({ notional: 5000 }), lock({ notional: 5000 })];
    const full = checkNewLock({ lock: lock({ notional: 5000 }), open, navUsd: 5_000 * 0.0869 * 2 / 0.15 * 1.01, nowTs: NOW });
    const after = checkNewLock({ lock: lock({ notional: 5000 }), open: open.slice(1), navUsd: 5_000 * 0.0869 * 2 / 0.15 * 1.01, nowTs: NOW });
    expect(full.ok).toBe(false);
    expect(after.ok).toBe(true);
  });
});

describe("§9.5 circuit breakers", () => {
  const base = { configuredSigma: 0.13, consecutiveRejectedPrints: 0, corridorExposure: 0, corridorExposureCap: 1000, nowTs: NOW, tenorSecs: 14 * 86_400 };
  it("is quiet when nothing is wrong", () => expect(circuitBreakers(base)).toEqual([]));
  it("trips on vol, rejected prints, dispute, exposure and an event inside the tenor", () => {
    expect(circuitBreakers({ ...base, realisedVol5d: 0.3 })).toHaveLength(1);
    expect(circuitBreakers({ ...base, consecutiveRejectedPrints: 3 })).toHaveLength(1);
    expect(circuitBreakers({ ...base, attestationDisputed: true })).toHaveLength(1);
    expect(circuitBreakers({ ...base, corridorExposure: 950 })).toHaveLength(1);
    expect(circuitBreakers({ ...base, eventTimes: [NOW + 3 * 86_400] })).toHaveLength(1);
    expect(circuitBreakers({ ...base, eventTimes: [NOW + 20 * 86_400] })).toHaveLength(0);
  });
});
