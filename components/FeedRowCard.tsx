"use client";
// One corridor, compact: used inside the world drawer. The market page uses MarketCard.
import { Clock, MapPin } from "lucide-react";
import { fmtRate, shortName, type FeedRow } from "./useFeed";
import { inQuote, money, pct } from "@/lib/format";

export const tenorLabel = (t: { tenorDays: number; demo: boolean }) =>
  `${t.tenorDays < 1 ? `${Math.max(1, Math.round(t.tenorDays * 24))} hours` : `${Math.round(t.tenorDays)} days`}${t.demo ? " demo" : ""}`;

/** Example premium on $500, in both currencies. A model figure for 14 days. */
export function examplePremium(r: FeedRow) {
  const usd = 500 * r.premiumPct;
  return `${money(usd)}${r.price != null ? ` (${inQuote(r, usd * r.price)})` : ""}`;
}

export function Sparkline({ values, className = "h-8 w-20" }: { values: number[]; className?: string }) {
  if (values.length < 2) return <span className={className} aria-hidden />;
  const lo = Math.min(...values), span = Math.max(...values) - lo;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * 100).toFixed(1)},${(span ? 27 - ((v - lo) / span) * 24 : 15).toFixed(1)}`).join(" ");
  return <svg viewBox="0 0 100 30" preserveAspectRatio="none" className={className} aria-hidden><polyline points={pts} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" /></svg>;
}

export function TenorChoices({ r, onLock }: { r: FeedRow; onLock: (productId: string) => void }) {
  if (!r.enabled) return <p className="flex min-h-11 items-center gap-2 text-sm font-semibold text-muted"><Clock size={15} aria-hidden />Coming soon</p>;
  if (!r.products.length) return <p className="flex min-h-11 items-center text-sm text-muted">No lock open right now.</p>;
  return (
    <div role="group" aria-label={`Lock ${r.quote} for`} className="flex flex-wrap gap-2">
      {r.products.map((t) => (
        <button key={t.productId} type="button" onClick={() => onLock(t.productId)} aria-label={`Lock ${r.quote} for ${tenorLabel(t)}`} className="min-h-11 flex-1 whitespace-nowrap rounded-xl bg-lock px-3 text-sm font-semibold text-white transition hover:brightness-110 active:scale-[0.98]">{tenorLabel(t)}</button>
      ))}
    </div>
  );
}

export function FeedRowCard({ r, history, onLock, onPreview }: { r: FeedRow; history: Record<string, number[]>; onLock: (productId: string) => void; onPreview?: () => void }) {
  return (
    <div className="card space-y-3 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base leading-snug">{r.label}</h3>
          <p className="mono mt-1 text-xs text-muted">{shortName(r)}{r.price != null ? ` · $1 = ${r.quoteSymbol}${fmtRate(r.price)}` : ""}</p>
        </div>
        <Sparkline values={history[r.id] ?? []} className="h-8 w-16 shrink-0 text-lock-bright" />
      </div>
      {r.enabled && <p className="text-sm text-muted">About {examplePremium(r)} on $500 for 14 days. Cap {pct(r.capPct, 0)}.</p>}
      <TenorChoices r={r} onLock={onLock} />
      {onPreview && <button type="button" onClick={onPreview} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-lock"><MapPin size={15} aria-hidden />Show the route</button>}
    </div>
  );
}
