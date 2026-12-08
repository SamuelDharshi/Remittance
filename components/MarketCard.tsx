"use client";
import { motion } from "motion/react";
import { FileCheck2, Radio } from "lucide-react";
import { Sparkline, TenorChoices, examplePremium } from "./FeedRowCard";
import { fmtRate, shortName, type FeedRow } from "./useFeed";
import { getCorridor } from "@/config/corridors";
import { pct } from "@/lib/format";

export function MarketCard({ r, history, i, onLock }: { r: FeedRow; history: number[]; i: number; onLock: (productId: string) => void }) {
  const attested = getCorridor(r.id)?.settlement.kind === "attested";
  const open = r.products.length > 0;
  const Icon = attested ? FileCheck2 : Radio;
  return (
    <motion.li layout="position" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ delay: Math.min(i, 11) * 0.05, duration: 0.35, ease: "easeOut" }} className="flex min-w-0">
      <article className={`card flex w-full flex-col gap-4 transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_32px_rgba(43,35,32,0.14)] ${r.enabled ? "hover:border-lock/50" : "border-dashed shadow-none"}`}>
        <div className="flex items-center justify-between gap-2">
          <span className={`mono grid h-11 min-w-11 place-items-center rounded-xl px-2 text-sm font-bold ${r.enabled ? "bg-lock-soft text-lock-deep" : "bg-ink/[0.06] text-muted"}`} aria-hidden>{r.quoteSymbol}</span>
          <span className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold ${open ? "bg-moss-soft text-moss" : "bg-ink/[0.06] text-muted"}`}>
            {open && <span className="h-1.5 w-1.5 rounded-full bg-moss" aria-hidden />}{open ? "Open now" : r.enabled ? "Between locks" : "Coming soon"}
          </span>
        </div>
        <div>
          <h2 className="text-lg leading-snug">{r.label}</h2>
          <p className="mono mt-1 text-xs text-muted">{shortName(r)}{r.managed ? " · managed currency" : ""}</p>
        </div>
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="label">$1 today</div>
            <div className="mono truncate text-2xl font-bold">{r.price != null ? `${r.quoteSymbol}${fmtRate(r.price)}` : "—"}</div>
          </div>
          <Sparkline values={history} className="h-9 w-20 shrink-0 text-lock-bright" />
        </div>
        <dl className="grid grid-cols-[1fr_auto] gap-3 border-t border-ink/10 pt-3 text-sm">
          <div><dt className="text-xs text-muted">Typical cost, $500, 14 days</dt><dd className="mono font-bold">{examplePremium(r)}</dd></div>
          <div className="text-right"><dt className="text-xs text-muted">Cap</dt><dd className="mono font-bold">{pct(r.capPct, 0)}</dd></div>
        </dl>
        <p className="flex items-start gap-1.5 text-xs text-muted"><Icon size={13} className="mt-0.5 shrink-0" aria-hidden /><span>{attested ? `Attested: ${r.sourceName}` : /fallback/i.test(r.sourceName) ? "Coinbase reference rate (fallback)" : "Pyth oracle"}</span></p>
        <div className="mt-auto"><TenorChoices r={r} onLock={onLock} /></div>
      </article>
    </motion.li>
  );
}
