"use client";
// Recurring locks and four-week tranches (PRD §10.1, §10.2). A schedule is a to-do list: every lock is confirmed by hand.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarPlus, Trash2 } from "lucide-react";
import { Footer } from "@/components/Footer";
import { Tabs } from "@/components/Tabs";
import { useCatalogue, type P } from "@/components/useProducts";
import { enabledCorridors, formatQuote, getCorridor } from "@/config/corridors";
import { pct } from "@/lib/format";
import { capFor, corridorPremiumPct, yearsFromDays } from "@/lib/pricing";
import { calendarFor, compareTranches, cycleStatus, dayOfTs, matchProduct, MAX_MONTHS, monthlyCycles, trancheCycles, TRANCHES, type Cycle, type CycleStatus, type Schedule, type ScheduleKind } from "@/lib/schedule";
import { loadSchedules, saveSchedules, setMark } from "@/lib/scheduleStore";

const KINDS = [["monthly", "Every payday"], ["tranche", "Spread over four weeks"]] as const;
const STATUS: Record<CycleStatus, [string, string]> = {
  locked: ["Locked", "bg-moss-soft text-moss"],
  due: ["Waiting for you", "bg-lock-soft text-lock-deep"],
  upcoming: ["Pending", "bg-ink/10 text-muted"],
  skipped: ["Skipped", "bg-warn-soft text-warn"],
  missed: ["Missed", "bg-danger-soft text-danger"],
};
const nice = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const field = "input mt-1";

function download(name: string, text: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/calendar;charset=utf-8" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function Row({ s, c, today, products, onMark }: { s: Schedule; c: Cycle; today: string; products: P[] | null; onMark: (m: "locked" | "skipped" | null) => void }) {
  const corridor = getCorridor(s.corridorId)!;
  const status = cycleStatus(s, c, today);
  const [label, cls] = STATUS[status];
  // only a product expiring near the send date can protect it
  const match = status === "due" && products ? matchProduct(c.date, s.corridorId, products, Math.floor(Date.now() / 1000)) : null;
  const small = "inline-flex min-h-11 items-center text-sm font-semibold underline";
  return (
    <li className="space-y-1 border-t border-ink/10 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span><span className="mono font-bold">{formatQuote(corridor, c.amount)}</span> <span className="text-sm text-muted">to send {nice(c.date)}</span></span>
        <span className={`rounded-lg px-2 py-1 text-xs font-bold ${cls}`}>{label}</span>
      </div>
      {status === "upcoming" && <p className="text-xs text-muted">Lock it from {nice(c.opensOn)}.</p>}
      {status === "due" && products && !match && <p className="text-xs text-warn">No lock on sale expires within 3 days of this date, so it cannot be protected yet.</p>}
      {match && <p className="text-xs text-muted">A lock expiring {match.offsetDays === 0 ? "on the day" : `${Math.abs(match.offsetDays)} day${Math.abs(match.offsetDays) === 1 ? "" : "s"} ${match.offsetDays < 0 ? "before" : "after"} you send`} is on sale. It settles at its own expiry.</p>}
      <div className="flex flex-wrap gap-x-4">
        {match && <Link className={`${small} text-lock`} href={`/lock/${match.product.productId}?amount=${c.amount}&schedule=${s.id}&cycle=${c.date}`}>Review and confirm</Link>}
        {(status === "due" || status === "upcoming") && <button type="button" className={small} onClick={() => onMark("skipped")}>Skip</button>}
        {status === "due" && <button type="button" className={small} onClick={() => onMark("locked")}>I locked it elsewhere</button>}
        {s.marks[c.date] && <button type="button" className={`${small} text-muted`} onClick={() => onMark(null)}>Undo mark</button>}
      </div>
    </li>
  );
}

export default function Recurring() {
  const corridors = enabledCorridors();
  const { data, error } = useCatalogue();
  const [kind, setKind] = useState<ScheduleKind>("monthly");
  const [corridorId, setCorridorId] = useState(corridors[0].id);
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState("20");
  const [months, setMonths] = useState("3");
  const [tenor, setTenor] = useState(14);
  const [list, setList] = useState<Schedule[]>([]);
  const [today, setToday] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    const now = new Date();
    setList(loadSchedules());
    setToday(dayOfTs(Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / 1000))); // the sender's own calendar day
  }, []);

  const corridor = getCorridor(corridorId)!;
  const value = Number(amount);
  const preview = useMemo((): { cycles?: Cycle[]; error?: string } => {
    if (!today || !amount) return {};
    try {
      const cycles = kind === "monthly" ? monthlyCycles({ today, amount: value, dayOfMonth: Number(day), months: Number(months), tenorDays: tenor }) : trancheCycles({ today, amount: value });
      if (cycles.some((c) => c.amount < corridor.minDelivered || c.amount > corridor.maxDelivered)) {
        return { error: `Each lock must be between ${formatQuote(corridor, corridor.minDelivered)} and ${formatQuote(corridor, corridor.maxDelivered)}${kind === "tranche" ? ` (the total is split into ${TRANCHES})` : ""}.` };
      }
      return { cycles };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [today, amount, value, kind, day, months, tenor, corridor]);

  const compare = kind === "tranche" && preview.cycles
    ? compareTranches((d) => corridorPremiumPct(corridor, d), (d) => capFor({ sigma: corridor.sigma, T: yearsFromDays(d), managed: corridor.managed }), preview.cycles.map((c) => c.amount))
    : null;

  function save() {
    if (!preview.cycles) return;
    const next = [{ id: Math.random().toString(36).slice(2, 10), kind, corridorId, createdOn: today, cycles: preview.cycles, marks: {} }, ...list];
    setList(next);
    setMsg(saveSchedules(next) ? "Saved in this browser." : "This browser blocks storage: the schedule will be gone when you leave.");
    setAmount("");
  }
  function remove(id: string) {
    const next = list.filter((s) => s.id !== id);
    setList(next);
    saveSchedules(next);
    setMsg("Schedule removed. Locks you already bought are unchanged.");
  }
  function calendar(s: Schedule) {
    const c = getCorridor(s.corridorId)!;
    const ics = calendarFor(s, (x) => formatQuote(c, x.amount), `${window.location.origin}/recurring`, today, Math.floor(Date.now() / 1000));
    if (ics) download(`remittance-${s.corridorId}-${s.id}.ics`, ics);
    else setMsg("Nothing left to be reminded about.");
  }

  const due = list.flatMap((s) => s.cycles.filter((c) => today && cycleStatus(s, c, today) === "due")).length;

  return (
    <>
      <div className="page max-w-xl space-y-4">
        <h1 className="text-4xl">Recurring locks</h1>
        <p className="subtitle">Plan the money you send again and again.</p>
        <p className="rounded-xl bg-warn-soft p-3 text-sm text-warn"><strong>Nothing is bought for you.</strong> We hold no permission to spend from your wallet. Each lock waits until you open it and confirm. We send no email or messages: add the dates to your calendar. Schedules are kept only in this browser.</p>
        {due > 0 && <p role="status" className="rounded-xl bg-lock-soft p-3 text-sm font-semibold">{due} lock{due === 1 ? " is" : "s are"} waiting for you below.</p>}

        <form className="card space-y-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <Tabs label="Kind of plan" tabs={KINDS} value={kind} onChange={setKind} />
          <label className="block"><span className="label">Currency received</span>
            <select className={field} value={corridorId} onChange={(e) => setCorridorId(e.target.value)}>{corridors.map((c) => <option key={c.id} value={c.id}>{c.quote}: {c.label}</option>)}</select>
          </label>
          <label className="block"><span className="label">{kind === "monthly" ? "Amount that must arrive each time" : "Total that must arrive"}</span>
            <input className={field} inputMode="numeric" value={amount} placeholder={corridor.quote} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 12))} />
          </label>
          {kind === "monthly" && (
            <div className="grid grid-cols-3 gap-2">
              <label className="block"><span className="label">Day</span><input className={field} inputMode="numeric" value={day} onChange={(e) => setDay(e.target.value.replace(/\D/g, "").slice(0, 2))} /></label>
              <label className="block"><span className="label">Months</span><input className={field} inputMode="numeric" value={months} aria-describedby="months-max" onChange={(e) => setMonths(e.target.value.replace(/\D/g, "").slice(0, 2))} /><span id="months-max" className="text-xs text-muted">up to {MAX_MONTHS}</span></label>
              <label className="block"><span className="label">Lock ahead</span><select className={field} value={tenor} onChange={(e) => setTenor(Number(e.target.value))}>{corridor.tenorsDays.map((d) => <option key={d} value={d}>{d} days</option>)}</select></label>
            </div>
          )}
          {preview.error && <p role="alert" className="text-sm font-semibold text-danger">{preview.error}</p>}
          {preview.cycles && <p className="text-sm text-muted">{preview.cycles.length} locks: {preview.cycles.map((c) => `${formatQuote(corridor, c.amount)} on ${nice(c.date)}`).join(", ")}.</p>}
          {compare && (
            <div className="rounded-xl bg-white/60 p-3 text-sm">
              <p>Model estimate: <span className="mono font-bold">{pct(compare.tranchePremiumPct)}</span> on average for four weekly parts, against <span className="mono font-bold">{pct(compare.singlePremiumPct)}</span> for one 30-day lock.</p>
              <p className="mt-1 text-muted">It is not like for like: the weekly parts stop paying at {compare.trancheCaps.map((c) => pct(c, 0)).join(", ")}, the single lock at {pct(compare.singleCap, 0)}. Only 14 and 30 day locks are created today, so some weeks may have none to buy.</p>
            </div>
          )}
          <button type="submit" className="btn-primary w-full" disabled={!preview.cycles}>Save plan</button>
        </form>

        {msg && <p role="status" className="card p-3 text-sm">{msg}</p>}
        {error && <p role="alert" className="card p-3 text-sm text-danger">Could not load the locks on sale. Reload to try again.</p>}

        {list.map((s) => {
          const c = getCorridor(s.corridorId);
          if (!c) return null;
          return (
            <section key={s.id} className="card">
              <h2 className="text-xl">{s.kind === "monthly" ? "Every payday" : "Four weekly parts"} · USD to {c.quote}</h2>
              <ul className="mt-2">
                {s.cycles.map((cy) => <Row key={cy.date} s={s} c={cy} today={today} products={data?.products ?? null} onMark={(m) => setList(setMark(s.id, cy.date, m))} />)}
              </ul>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className="btn-ghost flex-1" onClick={() => calendar(s)}><CalendarPlus size={16} aria-hidden />Add to calendar</button>
                <button type="button" className="btn-ghost flex-1" onClick={() => remove(s.id)}><Trash2 size={16} aria-hidden />Cancel plan</button>
              </div>
            </section>
          );
        })}
      </div>
      <Footer />
    </>
  );
}
