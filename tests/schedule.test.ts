import { describe, it, expect } from "vitest";
import { addDays, calendarFor, compareTranches, cycleStatus, markCycle, matchProduct, monthlyCycles, parseSchedules, paydays, splitAmount, trancheCycles, type Schedule } from "@/lib/schedule";
import { capFor, corridorPremiumPct, yearsFromDays } from "@/lib/pricing";
import { getCorridor } from "@/config/corridors";

const TODAY = "2026-12-08";
const schedule = (o: Partial<Schedule> = {}): Schedule => ({ id: "s1", kind: "monthly", corridorId: "usdmxn", createdOn: TODAY, marks: {}, cycles: monthlyCycles({ today: TODAY, amount: 9000, dayOfMonth: 20, months: 3, tenorDays: 14 }), ...o });

describe("paydays", () => {
  it("starts strictly after today and crosses the year", () => {
    expect(paydays(TODAY, 20, 3)).toEqual(["2026-12-20", "2027-01-20", "2027-02-20"]);
    expect(paydays(TODAY, 8, 2)).toEqual(["2027-01-08", "2027-02-08"]);
  });
  it("clamps day 31 to the month's last day, including leap years", () => {
    expect(paydays("2027-01-15", 31, 3)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);
    expect(paydays("2028-02-01", 30, 1)).toEqual(["2028-02-29"]);
  });
  it("rejects bad input", () => {
    for (const bad of [() => paydays(TODAY, 0, 1), () => paydays(TODAY, 32, 1), () => paydays(TODAY, 1, 0), () => paydays(TODAY, 1, 13), () => paydays("2027-02-30", 1, 1)]) expect(bad).toThrow();
  });
});

describe("tranches", () => {
  it("split sums exactly and parts differ by at most one", () => {
    for (const t of [4, 7, 10_001, 99_999]) {
      const parts = splitAmount(t, 4);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(t);
      expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(1);
    }
    expect(() => splitAmount(3, 4)).toThrow();
    expect(() => splitAmount(10.5, 4)).toThrow();
  });
  it("four weekly send dates, all lockable now", () => {
    const c = trancheCycles({ today: TODAY, amount: 10_000 });
    expect(c.map((x) => x.date)).toEqual(["2026-12-15", "2026-12-22", "2026-12-29", "2027-01-05"]);
    expect(c.every((x) => x.opensOn === TODAY)).toBe(true);
  });
  it("model average premium is below one 30-day lock, with lower caps (stated in the UI)", () => {
    const c = getCorridor("usdmxn")!;
    const r = compareTranches((d) => corridorPremiumPct(c, d), (d) => capFor({ sigma: c.sigma, T: yearsFromDays(d), managed: false }), [1, 1, 1, 1]);
    expect(r.tranchePremiumPct).toBeLessThan(r.singlePremiumPct);
    expect(Math.max(...r.trancheCaps)).toBeLessThanOrEqual(r.singleCap);
    expect(r.trancheCaps[0]).toBeLessThan(r.singleCap);
  });
});

describe("cycle status", () => {
  const s = schedule();
  const [first, second] = s.cycles;
  it("opens one tenor before the send date, never before today", () => {
    expect(first.opensOn).toBe(TODAY);
    expect(second.opensOn).toBe(addDays(second.date, -14));
  });
  it("upcoming, due, missed", () => {
    expect(cycleStatus(s, second, TODAY)).toBe("upcoming");
    expect(cycleStatus(s, second, second.opensOn)).toBe("due");
    expect(cycleStatus(s, second, second.date)).toBe("due");
    expect(cycleStatus(s, second, addDays(second.date, 1))).toBe("missed");
  });
  it("a mark wins, can be undone, and ignores unknown cycles", () => {
    const [marked] = markCycle([s], "s1", first.date, "locked");
    expect(cycleStatus(marked, first, "2030-01-01")).toBe("locked");
    expect(markCycle([marked], "s1", first.date, null)[0].marks).toEqual({});
    expect(markCycle([s], "s1", "2030-01-01", "skipped")[0].marks).toEqual({});
  });
});

describe("matching a product to a send date", () => {
  const at = (d: string) => Math.floor(Date.parse(`${d}T12:00:00Z`) / 1000);
  const now = at(TODAY);
  const p = (productId: string, expiry: string, o = {}) => ({ productId, assetId: "usdmxn", expiryTs: at(expiry), closesAt: at(expiry) - 86_400, status: "open", demo: false, ...o });
  it("picks the closest expiry within three days and reports the offset", () => {
    const m = matchProduct("2026-12-20", "usdmxn", [p("early", "2026-12-18"), p("late", "2026-12-21")], now)!;
    expect(m.product.productId).toBe("late");
    expect(m.offsetDays).toBe(1);
  });
  it("on a tie prefers the one that expires after the send date", () => expect(matchProduct("2026-12-20", "usdmxn", [p("a", "2026-12-19"), p("b", "2026-12-21")], now)!.product.productId).toBe("b"));
  it("ignores far, closed, demo and other-corridor products", () => {
    expect(matchProduct("2026-12-20", "usdmxn", [p("far", "2026-12-30"), p("demo", "2026-12-20", { demo: true }), p("closed", "2026-12-20", { status: "closed" }), p("inr", "2026-12-20", { assetId: "usdinr" })], now)).toBeNull();
    expect(matchProduct("2026-12-20", "usdmxn", [p("a", "2026-12-20", { closesAt: now })], now)).toBeNull();
  });
});

describe("calendar export", () => {
  const now = Math.floor(Date.parse(`${TODAY}T10:00:00Z`) / 1000);
  const ics = calendarFor(schedule({ marks: { "2026-12-20": "locked" } }), () => "₹85,000, for Ma; home", "https://example.test/recurring", TODAY, now)!;
  it("has one event per unmarked future cycle with the required properties", () => {
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics).toContain("DTSTAMP:20261208T100000Z");
    expect(ics).toContain("DTSTART;VALUE=DATE:20270106");
    expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
  it("escapes text and folds lines at 75 octets", () => {
    expect(ics.replace(/\r\n /g, "")).toContain("₹85\\,000\\, for Ma\\; home");
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
  it("returns nothing when there is nothing to remind", () => expect(calendarFor(schedule(), () => "x", "u", "2030-01-01", now)).toBeNull());
});

describe("stored schedules", () => {
  it("round-trips and drops junk", () => {
    expect(parseSchedules(JSON.stringify([schedule(), { id: 1 }, null]))).toHaveLength(1);
    for (const raw of [null, "", "{", "{}", '"x"']) expect(parseSchedules(raw)).toEqual([]);
  });
});
