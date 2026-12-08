import { describe, it, expect } from "vitest";
import { checkObservation } from "@/lib/sources/guards";
import type { Observation } from "@/lib/sources/types";

const obs = (o: Partial<Observation> = {}): Observation => ({ price: 18.5, conf: 0.01, publishTime: 1_000_000, sourceKind: "pyth", ...o });

describe("§5.3 guards", () => {
  it("accepts a clean print", () => expect(checkObservation(obs(), { expiryTs: 1_000_030, prevPrice: 18.4 })).toEqual({ ok: true }));
  it("rejects a wide confidence interval", () => {
    const v = checkObservation(obs({ conf: 0.2 }));
    expect(v.ok).toBe(false);
  });
  it("rejects a stale print", () => expect(checkObservation(obs(), { expiryTs: 1_000_000 + 500 }).ok).toBe(false));
  it("rejects an early print", () => expect(checkObservation(obs(), { expiryTs: 1_000_000 - 500 }).ok).toBe(false));
  it("accepts a print within the lag window", () => expect(checkObservation(obs(), { expiryTs: 1_000_000 + 119 }).ok).toBe(true));
  it("rejects a >10% jump without corroboration, accepts with it", () => {
    expect(checkObservation(obs({ price: 21 }), { prevPrice: 18.5 }).ok).toBe(false);
    expect(checkObservation(obs({ price: 21 }), { prevPrice: 18.5, corroborated: true }).ok).toBe(true);
  });
  it("rejects zero, negative, NaN and absurd values", () => {
    for (const price of [0, -5, NaN, Infinity]) expect(checkObservation(obs({ price })).ok).toBe(false);
    expect(checkObservation(obs({ price: 1e9 }), { prevPrice: 18.5 }).ok).toBe(false);
  });
  it("rejects an attestation that failed validation", () => expect(checkObservation(obs({ sourceKind: "attested" }), { attestationValid: false }).ok).toBe(false));
});
