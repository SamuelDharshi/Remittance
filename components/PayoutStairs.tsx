"use client";
// Payout staircase for the quoted lock: drag the move, see what it costs and what we pay.
import { useState } from "react";
import { money, pct } from "@/lib/format";
import { payoutFor, trueLoss } from "@/lib/pricing";
import type { Quote } from "@/lib/quote";

export function PayoutStairs({ q }: { q: Quote }) {
  const max = q.capPct * 1.4;
  const [move, setMove] = useState(q.capPct / 2);
  const rungs = q.rungs.map((r) => ({ strike: r.strike, rungNotionalPerUnit: r.rungNotional / q.notional }));
  const at = (x: number) => payoutFor(q.spot * (1 - x), rungs, q.notional);
  const top = trueLoss(q.notional, max);
  const bars = Array.from({ length: 28 }, (_, i) => (max * (i + 1)) / 28);
  const paid = at(move);
  const cost = trueLoss(q.notional, move);
  return (
    <div className="mb-4 space-y-2">
      <div className="flex h-28 items-end gap-px" aria-hidden>
        {bars.map((x) => (
          <div key={x} className="relative h-full flex-1">
            <div className="absolute inset-x-0 bottom-0 bg-ink/10" style={{ height: `${(trueLoss(q.notional, x) / top) * 100}%` }} />
            <div className={`absolute inset-x-0 bottom-0 ${x <= move ? "bg-coral-bright" : "bg-coral-bright/40"}`} style={{ height: `${(at(x) / top) * 100}%` }} />
          </div>
        ))}
      </div>
      <p className="flex gap-4 text-xs text-muted"><span><span className="mr-1 inline-block h-2 w-2 bg-coral-bright" aria-hidden />We pay</span><span><span className="mr-1 inline-block h-2 w-2 bg-ink/20" aria-hidden />Extra it costs you</span></p>
      <label className="flex justify-between gap-3 text-sm font-semibold" htmlFor="stairs-move"><span>If it moves against you by</span><span className="mono">{pct(move, 1)}</span></label>
      <input id="stairs-move" type="range" className="h-11 w-full accent-coral" min={0} max={max} step={max / 200} value={move} onChange={(e) => setMove(Number(e.target.value))} aria-valuetext={`${pct(move, 1)} move, we pay ${money(paid)}`} />
      <p className="text-sm">Sending costs <b className="mono">{money(cost)}</b> more. We pay <b className="mono text-lock-deep">{money(paid)}</b>{cost - paid > 0.005 ? <> and <b className="mono">{money(cost - paid)}</b> is not covered.</> : "."}</p>
    </div>
  );
}
