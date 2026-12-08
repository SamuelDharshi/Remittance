"use client";
// The first thing on the page: amount, currency, live price, button. The price is the same live quote the lock screen uses.
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useCatalogue, type P } from "./useProducts";
import { inQuote, money } from "@/lib/format";
import type { Quote } from "@/lib/quote";

const EXAMPLE: Record<string, number> = { MXN: 10000, INR: 20000, PHP: 10000, BRL: 2000, TRY: 10000, SGD: 300, MYR: 1000, JPY: 30000, CNY: 2000, TWD: 6000, VND: 5000000 };

export function HomeCalculator() {
  const { data, error } = useCatalogue();
  // one choice per currency: the longest open lock
  const choices = Object.values(
    (data?.products ?? []).filter((p) => !p.demo).reduce<Record<string, P>>((m, p) => ((m[p.assetId] = !m[p.assetId] || p.expiryTs > m[p.assetId].expiryTs ? p : m[p.assetId]), m), {}),
  );
  const [id, setId] = useState("");
  const [text, setText] = useState("");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const p = choices.find((c) => c.productId === id) ?? choices.find((c) => c.quoteCcy === "INR") ?? choices[0];
  const amount = Number(text || (p ? EXAMPLE[p.quoteCcy] ?? p.minDelivered * 2 : 0));
  const inRange = !!p && amount >= p.minDelivered && amount <= p.maxDelivered;

  useEffect(() => {
    setQuote(null);
    setProblem(null);
    if (!p || !inRange) return;
    const stop = new AbortController();
    const t = setTimeout(async () => {
      try {
        const r = await fetch("/api/quote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ productId: p.productId, deliveredAmount: amount }), signal: stop.signal });
        const j = await r.json();
        if (r.ok) setQuote(j);
        else setProblem(j.error ?? "No price right now.");
      } catch {
        if (!stop.signal.aborted) setProblem("Could not get a price.");
      }
    }, 700);
    return () => { clearTimeout(t); stop.abort(); };
  }, [p?.productId, amount, inRange]);

  if (error) return <p className="card mt-5">Prices are unavailable right now. <Link href="/market" className="underline">Open the market</Link></p>;
  if (data && !p) return <p className="card mt-5">No lock is open right now. <Link href="/market" className="underline">See the market</Link></p>;

  return (
    <div className="card mt-5 max-w-md space-y-3">
      <label className="block">
        <span className="label">Amount that must arrive</span>
        <span className="mt-1 flex gap-2">
          <input className="input min-w-0 flex-1" type="number" inputMode="numeric" value={text} placeholder={p ? String(EXAMPLE[p.quoteCcy] ?? "") : ""} onChange={(e) => setText(e.target.value)} />
          <select aria-label="Currency" className="input w-28" value={p?.productId ?? ""} onChange={(e) => { setId(e.target.value); setText(""); }}>
            {choices.map((c) => <option key={c.productId} value={c.productId}>{c.quoteCcy}</option>)}
          </select>
        </span>
      </label>
      <p className="min-h-12 text-sm" aria-live="polite">
        {!p ? "Loading prices…"
          : !inRange ? `Between ${inQuote(p, p.minDelivered)} and ${inQuote(p, p.maxDelivered)}.`
          : problem ? problem
          : quote ? <><b className="mono">{inQuote(p, amount)}</b> costs <b className="mono">{money(quote.costTodayUsd)}</b> today. Guarantee it for <b className="mono text-lock-deep">{money(quote.premiumUsd)}</b> ({inQuote(p, quote.premiumInQuote)}).</>
          : "Getting a live price…"}
      </p>
      {p && quote
        ? <Link href={`/lock/${p.productId}?amount=${amount}`} className="btn-primary w-full">Guarantee for {money(quote.premiumUsd)} <ArrowRight size={18} aria-hidden /></Link>
        : <button type="button" className="btn-primary w-full" disabled>Guarantee</button>}
      <p className="text-xs text-muted">Pays in steps and stops at a cap. We don&apos;t send your money. Solana devnet, no real money.</p>
    </div>
  );
}
