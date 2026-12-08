import { describe, it, expect } from "vitest";
import { toRaw, toHuman, byteTruncate } from "@/lib/units";

describe("units", () => {
  it("round-trips odd values", () => {
    for (const v of [0, 0.000001, 0.1 + 0.2, 5, 123456.789012, 999999.999999]) expect(toHuman(toRaw(v))).toBeCloseTo(v, 6);
  });
  it("5 USDC = 5_000_000 raw", () => expect(toRaw(5)).toBe(5_000_000));
  it("rejects NaN, Infinity and negatives", () => {
    expect(() => toRaw(NaN)).toThrow();
    expect(() => toRaw(Infinity)).toThrow();
    expect(() => toRaw(-1)).toThrow();
  });
  it("truncates on BYTES not characters", () => {
    const s = "₹".repeat(40); // 3 bytes each = 120 bytes
    const t = byteTruncate(s, 64);
    expect(new TextEncoder().encode(t).length).toBeLessThanOrEqual(64);
    expect(t.length).toBe(21);
    expect(byteTruncate("short")).toBe("short");
  });
});
