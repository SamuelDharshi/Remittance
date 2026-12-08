import { describe, it, expect } from "vitest";
import { cbnDate, parseCbnNfem } from "@/lib/sources/adapters/usdngn";

// Two rows trimmed from the CBN response captured on 2026-12-08. A parser fixture, not a live rate.
const RAW = JSON.stringify([
  { id: 2511, closingrate: "1391.0000", ratedate: "December-04-2026", weightedAvgRate: "1385.5655" },
  { id: 2512, closingrate: "1389.0000", ratedate: "December-07-2026", weightedAvgRate: "1387.6400" },
]);

describe("CBN NFEM adapter", () => {
  it("reads the newest row regardless of order, by the field asked for", () => {
    expect(parseCbnNfem(RAW, "closingrate")).toEqual({ date: "2026-12-07", price: 1389, field: "closingrate" });
    expect(parseCbnNfem("﻿" + RAW, "weightedAvgRate").price).toBe(1387.64);
  });
  it("reads a given date and never substitutes another", () => {
    expect(parseCbnNfem(RAW, "closingrate", "2026-12-04").price).toBe(1391);
    expect(() => parseCbnNfem(RAW, "closingrate", "2026-12-05")).toThrow(/0 rows/);
  });
  it("throws on a changed shape", () => {
    const one = (o: object) => JSON.stringify([{ ratedate: "December-07-2026", closingrate: "1389", ...o }]);
    for (const raw of ["{}", "[]", "<html>", one({ ratedate: "07/12/2026" }), one({ closingrate: "" }), one({ closingrate: "0" }), one({ closingrate: 1389 }), one({ closingrate: undefined })]) {
      expect(() => parseCbnNfem(raw, "closingrate")).toThrow();
    }
  });
  it("parses dates strictly", () => {
    expect(cbnDate("February-29-2028")).toBe("2028-02-29");
    expect(cbnDate("February-30-2027")).toBeNull();
    expect(cbnDate("Foo-01-2027")).toBeNull();
  });
});
