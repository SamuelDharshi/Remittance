// Recurring locks (PRD §10.1) and tranching (§10.2). Pure: no network, storage or clock.
//
// NOTHING HERE BUYS ANYTHING. There is no allowance and no delegated authority: a schedule is a list of dates, and the
// user confirms every lock themselves. That also makes cancelling trivial: there is nothing to revoke.
// Dates are calendar days ("YYYY-MM-DD"); arithmetic is done in UTC so it never shifts with a timezone.

export type ScheduleKind = "monthly" | "tranche";
export type Mark = "locked" | "skipped";
export type CycleStatus = Mark | "missed" | "due" | "upcoming";

export type Cycle = { date: string /* when the money is to be sent */; amount: number /* delivered, quote currency */; opensOn: string /* earliest sensible day to lock */ };
export type Schedule = {
  id: string;
  kind: ScheduleKind;
  corridorId: string;
  createdOn: string;
  cycles: Cycle[];
  marks: Record<string /* cycle date */, Mark>;
};

export const TRANCHES = 4;
export const MAX_MONTHS = 12;
export const MATCH_TOLERANCE_DAYS = 3;

const DAY_MS = 86_400_000;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const toMs = (d: string): number => {
  const ms = Date.parse(`${d}T00:00:00Z`);
  if (!ISO.test(d) || Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== d) throw new Error(`bad date: ${d}`);
  return ms;
};
const toDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
export const addDays = (d: string, n: number): string => toDay(toMs(d) + n * DAY_MS);
export const daysBetween = (from: string, to: string): number => Math.round((toMs(to) - toMs(from)) / DAY_MS);
export const dayOfTs = (ts: number): string => toDay(ts * 1000);

/** The next `months` paydays strictly after `today`. Day 29–31 falls back to the month's last day. */
export function paydays(today: string, dayOfMonth: number, months: number): string[] {
  if (!Number.isInteger(dayOfMonth) || dayOfMonth < 1 || dayOfMonth > 31) throw new Error("day of month must be 1–31");
  if (!Number.isInteger(months) || months < 1 || months > MAX_MONTHS) throw new Error(`months must be 1–${MAX_MONTHS}`);
  const start = new Date(toMs(today));
  const out: string[] = [];
  for (let m = 0; out.length < months; m++) {
    const y = start.getUTCFullYear(), mo = start.getUTCMonth() + m;
    const last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
    const d = toDay(Date.UTC(y, mo, Math.min(dayOfMonth, last)));
    if (d > today) out.push(d);
  }
  return out;
}

/** Whole-unit split whose parts differ by at most 1 and sum to `total` exactly. */
export function splitAmount(total: number, parts: number): number[] {
  if (!Number.isInteger(total) || total < parts || !Number.isInteger(parts) || parts < 1) throw new Error("amount must be a whole number at least as large as the number of parts");
  const base = Math.floor(total / parts), extra = total - base * parts;
  return Array.from({ length: parts }, (_, i) => base + (i < extra ? 1 : 0));
}

export function monthlyCycles(i: { today: string; amount: number; dayOfMonth: number; months: number; tenorDays: number }): Cycle[] {
  if (!Number.isInteger(i.amount) || i.amount <= 0) throw new Error("amount must be a positive whole number");
  return paydays(i.today, i.dayOfMonth, i.months).map((date) => {
    const opens = addDays(date, -i.tenorDays);
    return { date, amount: i.amount, opensOn: opens > i.today ? opens : i.today };
  });
}

/** "Spread it over four weeks": a quarter is sent at the end of each week, and each part is locked now. */
export function trancheCycles(i: { today: string; amount: number }): Cycle[] {
  return splitAmount(i.amount, TRANCHES).map((amount, k) => ({ date: addDays(i.today, 7 * (k + 1)), amount, opensOn: i.today }));
}

export function cycleStatus(s: Pick<Schedule, "marks">, c: Cycle, today: string): CycleStatus {
  const mark = s.marks[c.date];
  if (mark) return mark;
  if (c.date < today) return "missed";
  return today >= c.opensOn ? "due" : "upcoming";
}

/** The sellable (non-demo) product whose expiry is closest to the send date, if within tolerance. */
export function matchProduct<P extends { productId: string; assetId: string; expiryTs: number; closesAt: number; status: string; demo: boolean }>(
  date: string, corridorId: string, products: P[], nowTs: number, toleranceDays = MATCH_TOLERANCE_DAYS,
): { product: P; offsetDays: number } | null {
  const near = products
    .filter((p) => p.assetId === corridorId && !p.demo && p.status === "open" && nowTs < p.closesAt)
    .map((product) => ({ product, offsetDays: daysBetween(date, dayOfTs(product.expiryTs)) })) // negative = expires before you send
    .filter((m) => Math.abs(m.offsetDays) <= toleranceDays)
    .sort((a, b) => Math.abs(a.offsetDays) - Math.abs(b.offsetDays) || b.offsetDays - a.offsetDays);
  return near[0] ?? null;
}

/**
 * Model premium of four weekly tranches against one `singleDays` lock on the whole amount, as fractions of notional.
 * Shorter locks cost less partly because their caps are lower, so they also cover less: return both.
 */
export function compareTranches(premiumPct: (days: number) => number, capPct: (days: number) => number, amounts: number[], singleDays = 30) {
  const total = amounts.reduce((a, b) => a + b, 0);
  const parts = amounts.map((amount, k) => ({ days: 7 * (k + 1), weight: amount / total }));
  return {
    tranchePremiumPct: parts.reduce((a, p) => a + p.weight * premiumPct(p.days), 0),
    trancheCaps: parts.map((p) => capPct(p.days)),
    singlePremiumPct: premiumPct(singleDays),
    singleCap: capPct(singleDays),
  };
}

// ───────────── calendar export (RFC 5545) ─────────────

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Content lines are folded at 75 octets, never inside a UTF-8 character. */
function fold(line: string): string {
  const enc = new TextEncoder();
  let out = "", cur = "";
  for (const ch of line) {
    if (enc.encode(cur + ch).length > 75) { out += cur + "\r\n"; cur = " "; }
    cur += ch;
  }
  return out + cur;
}

const compact = (d: string) => d.replace(/-/g, "");

/** One all-day reminder per unmarked, still-future cycle, on the day it can be locked. The user's calendar does the reminding. */
export function calendarFor(s: Schedule, describe: (c: Cycle) => string, url: string, today: string, nowTs: number): string | null {
  const todo = s.cycles.filter((c) => !s.marks[c.date] && c.date >= today);
  if (!todo.length) return null;
  const stamp = new Date(nowTs * 1000).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const events = todo.flatMap((c) => {
    const day = c.opensOn > today ? c.opensOn : today;
    const summary = esc(`Confirm your Remittance lock: ${describe(c)}`);
    return [
      "BEGIN:VEVENT",
      `UID:${s.id}-${compact(c.date)}@remittance.devnet`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(day)}`,
      `DTEND;VALUE=DATE:${compact(addDays(day, 1))}`,
      `SUMMARY:${summary}`,
      `DESCRIPTION:${esc(`Nothing is bought automatically. To be sent on ${c.date}. Devnet play money.\n${url}`)}`,
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${summary}`, "TRIGGER:PT9H", "END:VALARM",
      "END:VEVENT",
    ];
  });
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Remittance//devnet//EN", "CALSCALE:GREGORIAN", ...events, "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}

// ───────────── storage format ─────────────

/** Parse whatever was in browser storage; anything malformed is dropped rather than crashing the page. */
export function parseSchedules(raw: string | null): Schedule[] {
  try {
    const list: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(list)) return [];
    return list.filter((s): s is Schedule =>
      !!s && typeof s.id === "string" && (s.kind === "monthly" || s.kind === "tranche") && typeof s.corridorId === "string" && !!s.marks && typeof s.marks === "object" &&
      Array.isArray(s.cycles) && s.cycles.every((c: Cycle) => !!c && ISO.test(c.date) && ISO.test(c.opensOn) && Number.isFinite(c.amount)));
  } catch {
    return [];
  }
}

export function markCycle(list: Schedule[], id: string, date: string, mark: Mark | null): Schedule[] {
  return list.map((s) => {
    if (s.id !== id || !s.cycles.some((c) => c.date === date)) return s;
    const marks = { ...s.marks };
    if (mark) marks[date] = mark;
    else delete marks[date];
    return { ...s, marks };
  });
}
