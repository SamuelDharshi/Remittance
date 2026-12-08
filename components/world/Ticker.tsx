"use client";
import { useFeed, fmtRate, shortName } from "../useFeed";

export function Ticker() {
  const { rows } = useFeed();
  const live = rows.filter((r) => r.price != null);
  if (!live.length) return null;
  const line = live.map((r) => <span key={r.id} className="mx-4 inline-flex items-center gap-1.5"><b>{shortName(r)}</b><span className="mono">{fmtRate(r.price!)}</span><span className={`h-1.5 w-1.5 rounded-full ${r.products.length ? "bg-emerald-500" : "bg-slate-400"}`} /></span>);
  return (
    <div className="absolute left-72 right-[40rem] top-5 z-20 hidden overflow-hidden rounded-xl border-b-4 border-ink/15 bg-surface py-2 text-xs shadow-lg xl:block" role="marquee" aria-label="Live market rates">
      <div className="ticker flex w-max whitespace-nowrap"><div>{line}</div><div aria-hidden>{line}</div></div>
    </div>
  );
}
