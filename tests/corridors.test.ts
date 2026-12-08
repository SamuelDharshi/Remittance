import { describe, it, expect } from "vitest";
import { consecutiveRejections, corridorRows, headroomFor } from "@/lib/corridorStatus";
import { CORRIDORS } from "@/config/corridors";
import { exposureOf, type OpenLock } from "@/lib/risk";
import type { LockProduct, ResolutionLogEntry } from "@/lib/products";

const NOW = 1_800_000_000;
const lock = (o: Partial<OpenLock> = {}): OpenLock => ({ corridorId: "usdmxn", managed: false, notional: 500, cap: 0.08, expiryTs: NOW + 86_400, createdTs: NOW, ...o });
const entry = (accepted: boolean, corridorId = "usdmxn"): ResolutionLogEntry => ({ ts: NOW, productId: "p", corridorId, accepted });
const product = (o: Partial<LockProduct> = {}) => ({ id: "p14", corridorId: "usdmxn", tenorDays: 14, status: "open", closesAt: NOW + 1000, expiryTs: NOW + 2000, ...o }) as LockProduct;
const rows = (o: Partial<Parameters<typeof corridorRows>[0]> = {}) => corridorRows({ corridors: CORRIDORS, products: [product()], log: [], book: { open: [], navUsd: 10_000 }, nowTs: NOW, events: {}, pythKey: false, ...o });
const mxn = (r: ReturnType<typeof rows>) => r.find((x) => x.id === "usdmxn")!;

describe("consecutiveRejections", () => {
  it("counts only the run since the last accepted print, per corridor", () => {
    expect(consecutiveRejections([entry(false), entry(true), entry(false), entry(false, "usdinr"), entry(false)], "usdmxn")).toBe(2);
    expect(consecutiveRejections([], "usdmxn")).toBe(0);
  });
});

describe("headroom", () => {
  it("is the tighter of the corridor and global limits, never negative", () => {
    const h = headroomFor({ id: "usdmxn", managed: false }, { open: [lock()], navUsd: 10_000 });
    expect(h.capUsd).toBe(2500);
    expect(h.headroomUsd).toBeCloseTo(2500 - exposureOf(lock()), 9);
    const crowded = headroomFor({ id: "usdmxn", managed: false }, { open: [lock({ corridorId: "other", notional: 100_000 })], navUsd: 10_000 });
    expect(crowded.headroomUsd).toBe(0);
  });
  it("managed corridors get the smaller limit", () => expect(headroomFor({ id: "usdngn", managed: true }, { open: [], navUsd: 10_000 }).capUsd).toBe(1000));
});

describe("corridor rows", () => {
  it("open with a sellable product, and names the fallback source honestly", () => {
    const r = mxn(rows());
    expect(r.status).toBe("open");
    expect(r.tenors.find((t) => t.days === 14)!.openProductId).toBe("p14");
    expect(r.tenors.find((t) => t.days === 30)!.openProductId).toBeNull();
    expect(r.settlement.name).toMatch(/fallback/);
  });
  it("no sellable product after closesAt", () => expect(mxn(rows({ nowTs: NOW + 1000 })).status).toBe("no-product"));
  it("pauses after three rejected prints", () => expect(mxn(rows({ log: [entry(false), entry(false), entry(false)] })).status).toBe("paused"));
  it("pauses within 10% of the exposure cap", () => expect(mxn(rows({ book: { open: [lock({ notional: 4900, cap: 0.4 })], navUsd: 10_000 } })).status).toBe("paused"));
  it("reports unknown exposure as null, not zero", () => expect(mxn(rows({ book: null })).exposure).toBeNull());
  it("attested corridors are disabled and say why", () => {
    const ngn = rows().find((x) => x.id === "usdngn")!;
    expect(ngn.status).toBe("disabled");
    expect(ngn.reasons[0]).toMatch(/adapter/);
    expect(ngn.exposure).toBeNull();
  });
});
