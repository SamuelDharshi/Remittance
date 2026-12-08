// Operational alert rules (PRD §15). Pure: keeper/monitor.ts gathers the inputs.
import { CONFIG } from "@/config";
import type { Corridor } from "@/config/corridors";
import { consecutiveRejections, headroomFor } from "./corridorStatus";
import type { Book } from "./exposure";
import type { LockProduct, ResolutionLogEntry } from "./products";
import { exposureOf } from "./risk";

export type AlertCode =
  | "FailedResolution"
  | "RejectedPrints"
  | "ExposureHigh"
  | "ExposureUnknown"
  | "KeeperSolLow"
  | "KeeperSolUnknown"
  | "ExpiredUnresolved";

export type Alert = { code: AlertCode; severity: "warn" | "critical"; subject: string; message: string };

export const MONITOR_DEFAULTS = {
  exposureFraction: 0.8, // of any limit
  minKeeperSol: 0.1, // about one more ladder (README)
  resolveGraceSecs: 300, // how long after expiry a resolver may reasonably take
  windowSecs: 86_400, // rejected prints are reported for this long
  rejectStreak: 3, // matches the §9.5 breaker
} as const;

export function checkAlerts(i: {
  corridors: Corridor[];
  products: LockProduct[];
  log: ResolutionLogEntry[];
  book: Pick<Book, "open" | "navUsd"> | null;
  keeperSol: number | null;
  nowTs: number;
  thresholds?: Partial<Record<keyof typeof MONITOR_DEFAULTS, number>>;
}): Alert[] {
  const t = { ...MONITOR_DEFAULTS, ...i.thresholds };
  const out: Alert[] = [];
  const add = (code: AlertCode, severity: Alert["severity"], subject: string, message: string) => out.push({ code, severity, subject, message });

  for (const p of i.products) {
    if (p.status === "resolved" || p.expiryTs > i.nowTs) continue;
    const late = i.nowTs - p.expiryTs;
    if (late > t.resolveGraceSecs) add("ExpiredUnresolved", "critical", p.id, `expired ${late}s ago and is still unresolved`);
    const done = p.resolutionLog?.length ?? 0;
    if (p.settlement && done < p.rungs.length) add("FailedResolution", "critical", p.id, `a print was accepted but only ${done} of ${p.rungs.length} rungs are resolved`);
    else {
      const failed = i.log.filter((l) => l.productId === p.id && !l.accepted);
      if (failed.length) add("FailedResolution", "critical", p.id, `${failed.length} failed attempt(s), last: ${failed[failed.length - 1].reason ?? "no reason recorded"}`);
    }
  }

  const recent = i.log.filter((l) => !l.accepted && l.ts > i.nowTs - t.windowSecs);
  for (const id of new Set(recent.map((l) => l.corridorId))) {
    const streak = consecutiveRejections(i.log, id);
    const n = recent.filter((l) => l.corridorId === id).length;
    add("RejectedPrints", streak >= t.rejectStreak ? "critical" : "warn", id, `${n} rejected print(s) in the window, ${streak} in a row${streak >= t.rejectStreak ? ": new sales are paused" : ""}`);
  }

  if (!i.book) add("ExposureUnknown", "critical", "book", "exposure could not be read from chain");
  else {
    const { open, navUsd } = i.book;
    const high = (subject: string, used: number, limit: number) => {
      const f = limit > 0 ? used / limit : used > 0 ? Infinity : 0;
      if (f > t.exposureFraction) add("ExposureHigh", f > 1 ? "critical" : "warn", subject, `$${used.toFixed(2)} owed is ${(f * 100).toFixed(0)}% of the $${limit.toFixed(2)} limit`);
    };
    for (const c of i.corridors.filter((c) => open.some((o) => o.corridorId === c.id))) {
      const h = headroomFor(c, i.book);
      high(c.id, h.usedUsd, h.capUsd);
    }
    const total = (list: typeof open) => list.reduce((a, o) => a + exposureOf(o), 0);
    high("global", total(open), navUsd * CONFIG.limits.global);
    for (const day of new Set(open.map((o) => Math.floor(o.expiryTs / 86_400)))) {
      high(`expiry ${new Date(day * 86_400_000).toISOString().slice(0, 10)}`, total(open.filter((o) => Math.floor(o.expiryTs / 86_400) === day)), navUsd * CONFIG.limits.perExpiry);
    }
  }

  if (i.keeperSol === null) add("KeeperSolUnknown", "critical", "keeper", "keeper SOL balance could not be read");
  else if (i.keeperSol < t.minKeeperSol) add("KeeperSolLow", "warn", "keeper", `${i.keeperSol.toFixed(4)} SOL is below the ${t.minKeeperSol} SOL floor`);

  return out;
}
