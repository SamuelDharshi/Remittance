"use client";
// Amount that must arrive → quote → buy. Usable as a page or inside a drawer. Works without any 3D.
import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { CheckCircle2, Loader2, RefreshCw } from "lucide-react";
import { TxLink } from "./TxLink";
import { Tabs } from "./Tabs";
import { PayoutDisclosure } from "./PayoutDisclosure";
import { QuoteBreakdown } from "./QuoteBreakdown";
import { PayoutStairs } from "./PayoutStairs";
import { SourceBadge } from "./SourceBadge";
import { timeLeft, type P } from "./useProducts";
import { CONFIG } from "@/config";
import { buyWithBurner } from "@/lib/burner";
import { inQuote, money, pct } from "@/lib/format";
import { trueLoss } from "@/lib/pricing";
import type { Quote, QuoteError } from "@/lib/quote";

type Result = { key: string; at: number; quote?: Quote; error?: string };
type Done = { signatures: string[]; quote: Quote };
const TABS = [["pays", "What it pays"], ["steps", "Steps"], ["terms", "Terms"]] as const;

/** About $500 worth, rounded to two significant figures. */
function startAmount(p: P) {
  const raw = Math.min(p.maxDelivered, Math.max(p.minDelivered, 500 * p.createdSpot));
  const unit = 10 ** Math.max(0, Math.floor(Math.log10(raw)) - 1);
  return Math.min(p.maxDelivered, Math.max(p.minDelivered, Math.round(raw / unit) * unit));
}

const when = (ts: number) => new Date(ts * 1000).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Premiums add up when the same lock is bought twice; /positions reads this. */
function rememberPremium(productId: string, usd: number) {
  try {
    const k = `latch.premium.${productId}`;
    localStorage.setItem(k, String((Number(localStorage.getItem(k)) || 0) + usd));
  } catch { /* storage blocked: /positions says it was not recorded */ }
}

export function LockFlow({ p, initial, onLocked }: { p: P; initial?: number; onLocked?: (r: { tx: string; fee: number; maxPayout: number; notional: number }) => void }) {
  const id = useId();
  const [text, setText] = useState(() => String(initial && initial > 0 ? Math.round(initial) : startAmount(p)));
  const [res, setRes] = useState<Result | null>(null);
  const [nonce, setNonce] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [status, setStatus] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("pays");

  const amount = Number(text);
  const fmt = (n: number, dp = 0) => inQuote(p, n, dp);
  const inRange = amount >= p.minDelivered && amount <= p.maxDelivered;
  const selling = p.status === "open" && now / 1000 < p.closesAt;
  const key = `${p.productId}:${amount}:${nonce}`;
  const current = res?.key === key ? res : null;
  const quote = current?.quote;
  const quoting = selling && inRange && !current;
  const secsLeft = quote && current ? Math.max(0, CONFIG.quoteTtlSecs - Math.floor((now - current.at) / 1000)) : 0;
  const stale = !!quote && secsLeft === 0;
  const finished = !!done;

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);

  // one quote per (product, amount, refresh); answers to older keys are dropped
  useEffect(() => {
    if (!selling || !inRange || finished) return;
    const ctl = new AbortController();
    let dead = false;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const t = setTimeout(async () => {
      const put = (r: Omit<Result, "key" | "at">) => { if (!dead) { setNow(Date.now()); setRes({ key, at: Date.now(), ...r }); } };
      timeout = setTimeout(() => ctl.abort(), 90_000);
      try {
        const r = await fetch("/api/quote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ productId: p.productId, deliveredAmount: amount }), signal: ctl.signal });
        const j = (await r.json()) as Quote | QuoteError;
        put("error" in j ? { error: j.error } : r.ok ? { quote: j } : { error: "Could not get a price." });
      } catch {
        put({ error: "Could not get a price. Devnet may be slow." });
      } finally {
        clearTimeout(timeout);
      }
    }, 700);
    return () => { dead = true; clearTimeout(t); clearTimeout(timeout); ctl.abort(); };
  }, [key, selling, inRange, finished, p.productId, amount]);

  async function buy() {
    if (!quote || stale) return;
    const q = quote;
    let confirmed = 0;
    setErr(null);
    setStatus("Preparing…");
    try {
      const { signatures } = await buyWithBurner(p, q, (s) => {
        const m = s.match(/(\d+) of (\d+)/);
        if (m) confirmed = Number(m[1]) - 1;
        setStatus(s);
      });
      rememberPremium(p.productId, q.premiumUsd);
      setDone({ signatures, quote: q });
      onLocked?.({ tx: signatures[signatures.length - 1], fee: q.premiumUsd, maxPayout: trueLoss(q.notional, p.cap), notional: q.notional });
    } catch (e) {
      const reason = (e as Error).message.split("\n")[0].slice(0, 220);
      if (confirmed > 0) rememberPremium(p.productId, q.rungs.slice(0, confirmed).reduce((a, r) => a + r.usdcIn, 0));
      setErr(confirmed > 0 ? `Stopped after ${confirmed} of ${q.rungs.length} steps. You hold a partial lock with a lower cap: check My locks. ${reason}` : reason);
      setNonce((n) => n + 1);
    }
    setStatus(null);
  }

  if (done) {
    const q = done.quote;
    return (
      <motion.div initial={{ scale: 0.94, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 220, damping: 22 }} className="card space-y-3" role="status">
        <CheckCircle2 className="text-moss" size={32} aria-hidden />
        <h2 className="text-2xl">{fmt(q.deliveredAmount)} arrives, guaranteed</h2>
        <p className="text-sm text-muted">Locked until {when(q.guaranteedUntil)}. You paid {money(q.premiumUsd)} ({fmt(q.premiumInQuote)}). We pay the shortfall in steps, up to {money(trueLoss(q.notional, p.cap))}.</p>
        <div>
          <div className="label">{done.signatures.length} transactions on Solana devnet</div>
          <ol className="mt-1">
            {done.signatures.map((s, i) => <li key={s} className="flex items-center gap-3 border-t border-ink/10 text-sm"><span className="w-14 text-muted">Step {i + 1}</span><TxLink hash={s} /></li>)}
          </ol>
        </div>
        <Link href="/positions" className="btn-primary w-full">See my locks</Link>
        <button type="button" className="btn-ghost w-full" onClick={() => { setDone(null); setNonce((n) => n + 1); }}>Lock another amount</button>
      </motion.div>
    );
  }

  const progress = status?.match(/(\d+) of (\d+)/);
  const step = progress ? Number(progress[1]) - 1 : -1;
  const maxPay = quote ? trueLoss(quote.notional, p.cap) : null;

  return (
    <div className="space-y-3">
      <SourceBadge source={p.source} sourceName={p.sourceName} />
      <div className="card space-y-4">
        <div>
          <label className="label" htmlFor={`${id}-amt`}>Amount that must arrive</label>
          <div className="mt-1 flex items-center gap-2 rounded-2xl border border-ink/20 bg-white px-3 focus-within:border-lock focus-within:ring-2 focus-within:ring-lock/40">
            <span className="mono text-lg text-muted" aria-hidden>{p.quoteSymbol}</span>
            <input id={`${id}-amt`} inputMode="numeric" autoComplete="off" disabled={!!status} value={text} onChange={(e) => { setErr(null); setText(e.target.value.replace(/\D/g, "").slice(0, 12)); }} aria-invalid={!inRange} aria-describedby={`${id}-range`} className="mono min-h-14 w-full min-w-0 bg-transparent text-2xl font-bold outline-none" />
            <span className="text-sm font-semibold text-muted">{p.quoteCcy}</span>
          </div>
          <p id={`${id}-range`} className={`mt-1 text-xs ${inRange ? "text-muted" : "font-semibold text-danger"}`}>Between {fmt(p.minDelivered)} and {fmt(p.maxDelivered)}</p>
        </div>

        {inRange && <h2 className="break-words text-2xl leading-tight sm:text-3xl">{fmt(amount)} arrives, guaranteed</h2>}

        {!selling && <p role="status" className="rounded-xl bg-warn-soft p-3 text-sm text-warn">Sales are closed for this lock. <Link href="/market" className="font-semibold underline">Pick another</Link></p>}

        <div aria-live="polite">
          {quoting && (
            <div className="space-y-2" aria-busy="true">
              <p className="flex items-center gap-2 text-sm text-muted"><Loader2 size={16} className="shrink-0 animate-spin" aria-hidden />Checking the live price on Solana. This takes a few seconds.</p>
              <div className="h-1 overflow-hidden rounded-full bg-ink/10"><div className="sweep h-full w-1/3 rounded-full bg-lock-bright" /></div>
              <div className="skeleton h-6" /><div className="skeleton h-12" /><div className="skeleton h-6" />
            </div>
          )}
          {current?.error && (
            <div role="alert" className="rounded-xl bg-danger-soft p-3 text-sm text-danger">
              <p className="break-words">{current.error}</p>
              <button type="button" onClick={() => setNonce((n) => n + 1)} className="mt-1 inline-flex min-h-11 items-center gap-1.5 font-semibold underline"><RefreshCw size={14} aria-hidden />Try again</button>
            </div>
          )}
          {quote && (
            <motion.dl initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="divide-y divide-ink/10">
              <div className="flex items-baseline justify-between gap-3 py-2"><dt className="text-sm text-muted">Costs today</dt><dd className="mono text-right font-bold">{money(quote.costTodayUsd)}</dd></div>
              <div className="flex items-baseline justify-between gap-3 py-2">
                <dt className="text-sm text-muted">Guarantee it for</dt>
                <dd className="text-right"><span className="mono block text-3xl font-bold text-lock">{money(quote.premiumUsd)}</span><span className="mono block text-sm text-muted">{fmt(quote.premiumInQuote)} · {pct(quote.premiumPct)}</span></dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-2"><dt className="text-sm text-muted">Guaranteed until</dt><dd className="text-right text-sm font-semibold">{when(quote.guaranteedUntil)}<span className="block font-normal text-muted">{timeLeft(quote.guaranteedUntil)} from now</span></dd></div>
            </motion.dl>
          )}
        </div>

        {status ? (
          <div role="status" className="space-y-2">
            <div className="flex gap-1" aria-hidden>
              {Array.from({ length: p.rungCount }, (_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i < step || status === "Locked" ? "bg-lock" : i === step ? "animate-pulse bg-lock-bright" : "bg-ink/10"}`} />)}
            </div>
            <button type="button" disabled className="btn-primary w-full py-4 text-lg"><Loader2 size={18} className="animate-spin" aria-hidden />{status}</button>
            <p className="text-center text-xs text-muted">One transaction per step. Keep this open.</p>
          </div>
        ) : stale ? (
          <button type="button" onClick={() => setNonce((n) => n + 1)} className="btn-ghost w-full py-4 text-lg"><RefreshCw size={18} aria-hidden />Price expired. Refresh</button>
        ) : (
          <button type="button" onClick={buy} disabled={!quote || !selling} className="btn-primary w-full py-4 text-lg">{quote ? `Guarantee for ${money(quote.premiumUsd)}` : quoting ? "Getting your price…" : "Guarantee"}</button>
        )}
        {quote && !stale && !status && <p className="text-center text-xs text-muted">Price held for {secsLeft}s. No wallet to install: this browser has its own.</p>}
        {err && <p role="alert" className="break-words rounded-xl bg-danger-soft p-3 text-sm text-danger">{err}</p>}

        <p className="rounded-xl bg-lock-soft p-3 text-sm">We pay the shortfall{maxPay != null ? `, up to ${money(maxPay)}` : ""}. It pays in steps and stops at the {pct(p.cap, 0)} cap. We don&apos;t send your money.</p>
      </div>

      {quote && (
        <div className="card space-y-3 p-4">
          <Tabs label="Lock details" tabs={TABS} value={tab} onChange={setTab} />
          <div role="tabpanel">
            {tab === "pays" && <><PayoutStairs q={quote} /><PayoutDisclosure rows={quote.payoutTable} capPct={quote.capPct} steps={quote.rungs.length} spot={quote.spot} quote={p} /></>}
            {tab === "steps" && <QuoteBreakdown q={quote} />}
            {tab === "terms" && (
              <div className="space-y-3">
                <ul className="list-disc space-y-2 pl-5 text-sm">{quote.disclosures.map((d) => <li key={d}>{d}</li>)}</ul>
                {/coinbase/i.test(p.sourceName) && <p className="rounded-xl bg-warn-soft p-3 text-sm text-warn">This lock uses Coinbase exchange rates as its reference, not the Pyth oracle.</p>}
                <a className="inline-flex min-h-11 items-center text-sm font-semibold text-lock underline" href={quote.settlementSource.evidenceUri ?? "/api/resolution-log"} target="_blank" rel="noreferrer">Public settlement log</a>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
