import { describe, expect, it } from "vitest";
import { accrueReserves } from "@/lib/pmamm";

describe("accrueReserves", () => {
  it("leaves reserves alone when nothing has elapsed", () => {
    expect(accrueReserves(10, 20, 1000, 400, 400)).toEqual({ reserveYes: 10, reserveNo: 20 });
  });
  it("shrinks both sides with the square root of the time left", () => {
    // 400s left when stored, 100s left now: half the size
    expect(accrueReserves(10, 20, 1000, 600, 900)).toEqual({ reserveYes: 5, reserveNo: 10 });
  });
  it("is empty at expiry and never grows", () => {
    expect(accrueReserves(10, 20, 1000, 600, 1200)).toEqual({ reserveYes: 0, reserveNo: 0 });
    expect(accrueReserves(10, 20, 1000, 600, 500)).toEqual({ reserveYes: 10, reserveNo: 20 });
  });
  it("does nothing without a usable timestamp", () => {
    expect(accrueReserves(10, 20, 1000, 0, 900)).toEqual({ reserveYes: 10, reserveNo: 20 });
  });
});
