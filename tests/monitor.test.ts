import { describe, it, expect } from "vitest";
import { checkAlerts } from "@/lib/monitor";
import { CORRIDORS } from "@/config/corridors";
import type { LockProduct, ResolutionLogEntry } from "@/lib/products";
import type { OpenLock } from "@/lib/risk";

const NOW = 1_800_000_000;
const product = (o: Partial<LockProduct> = {}) => ({ id: "p", corridorId: "usdmxn", status: "open", expiryTs: NOW + 3600, rungs: [{}, {}, {}, {}], ...o }) as unknown as LockProduct;
const entry = (o: Partial<ResolutionLogEntry> = {}): ResolutionLogEntry => ({ ts: NOW - 60, productId: "p", corridorId: "usdmxn", accepted: false, reason: "stale", ...o });
const lock = (notional: number): OpenLock => ({ corridorId: "usdmxn", managed: false, notional, cap: 0.08, expiryTs: NOW + 86_400, createdTs: NOW });
const run = (o: Partial<Parameters<typeof checkAlerts>[0]> = {}) => checkAlerts({ corridors: CORRIDORS, products: [product()], log: [], book: { open: [], navUsd: 1000 }, keeperSol: 1, nowTs: NOW, ...o });
const codes = (o?: Parameters<typeof run>[0]) => run(o).map((a) => a.code);

describe("§15 monitor", () => {
  it("is quiet when healthy", () => expect(run()).toEqual([]));
  it("flags an expired unresolved product after the grace period only", () => {
    expect(codes({ products: [product({ expiryTs: NOW - 100 })] })).toEqual([]);
    expect(codes({ products: [product({ expiryTs: NOW - 301 })] })).toEqual(["ExpiredUnresolved"]);
    expect(codes({ products: [product({ expiryTs: NOW - 301, status: "resolved" })] })).toEqual([]);
  });
  it("flags a failed resolution and a partial one", () => {
    const p = product({ expiryTs: NOW - 100 });
    expect(codes({ products: [p], log: [entry()] })).toContain("FailedResolution");
    const partial = product({ expiryTs: NOW - 100, settlement: { price: 1, conf: 0, publishTime: NOW, sourceKind: "pyth" }, resolutionLog: [] });
    expect(codes({ products: [partial] })).toEqual(["FailedResolution"]);
  });
  it("escalates rejected prints when the breaker would trip, and forgets old ones", () => {
    expect(run({ log: [entry()] })[0]).toMatchObject({ code: "RejectedPrints", severity: "warn" });
    expect(run({ log: [entry(), entry(), entry()] })[0]).toMatchObject({ severity: "critical" });
    expect(codes({ log: [entry({ ts: NOW - 90_000 })] })).toEqual([]);
  });
  it("flags exposure above 80% of a limit, not below", () => {
    // perExpiry limit = $200 and corridor limit = $250 on $1000 NAV
    expect(codes({ book: { open: [lock(1500)], navUsd: 1000 } })).toEqual([]); // $130 owed
    const a = run({ book: { open: [lock(2500)], navUsd: 1000 } }); // $217 owed
    expect(a.map((x) => x.subject)).toContain("usdmxn");
    expect(a.every((x) => x.code === "ExposureHigh")).toBe(true);
  });
  it("never treats an unreadable chain as healthy", () => expect(codes({ book: null, keeperSol: null })).toEqual(["ExposureUnknown", "KeeperSolUnknown"]));
  it("flags a low keeper balance, with an overridable floor", () => {
    expect(codes({ keeperSol: 0.05 })).toEqual(["KeeperSolLow"]);
    expect(codes({ keeperSol: 0.05, thresholds: { minKeeperSol: 0.01 } })).toEqual([]);
  });
});
