"use client";
// Drag the move, see the steps pay. Uses the same functions as the real product.
import { useState } from "react";
import { money, pct } from "@/lib/format";
import { convexRungs, payoutFor, settlementSide, trueLoss } from "@/lib/pricing";

const SPOT = 18.5, NOTIONAL = 500, CAP = 0.08;
const RUNGS = convexRungs(SPOT, CAP, 5);
const BIGGEST = Math.max(...RUNGS.map((r) => r.rungNotionalPerUnit));

export function PayoutDemo() {
  const [move, setMove] = useState(0.04);
  const settle = SPOT * (1 - move);
  const paid = payoutFor(settle, RUNGS, NOTIONAL);
  const loss = trueLoss(NOTIONAL, move);
  const gap = loss - paid;
  return (
    <div className="card p-5 sm:p-7">
      <p className="label">Try it: $500 to Mexican pesos, 8% cap</p>
      <div className="mt-5 flex h-44 items-end gap-2 sm:gap-3" aria-hidden>
        {RUNGS.map((r) => {
          const on = settlementSide(settle, r.strike) === "yes";
          return (
            <div key={r.index} className="flex h-full flex-1 flex-col justify-end gap-1.5">
              {/* height grows with the step's distance and its size */}
              <div className="relative w-full" style={{ height: `${(r.rungNotionalPerUnit / BIGGEST) * (28 + r.index * 14)}%` }}>
                <div className="absolute inset-0 rounded-t-xl border-2 border-dashed border-ink/20" />
                <div className={`absolute inset-0 origin-bottom rounded-t-xl bg-coral-bright transition duration-300 ${on ? "scale-y-100 opacity-100" : "scale-y-0 opacity-0"}`} />
              </div>
              <span className="mono text-center text-xs text-muted">{money(r.rungNotionalPerUnit * NOTIONAL)}</span>
            </div>
          );
        })}
      </div>
      <label htmlFor="demo-move" className="mt-6 flex items-baseline justify-between gap-3 font-semibold">
        <span>The rate moves against you by</span><span className="mono text-xl">{pct(move, 1)}</span>
      </label>
      <input id="demo-move" type="range" min={0} max={0.12} step={0.001} value={move} onChange={(e) => setMove(Number(e.target.value))} aria-valuetext={`${pct(move, 1)} move, we pay ${money(paid)}`} className="h-11 w-full accent-coral" />
      <dl className="mt-2 grid grid-cols-2 gap-3" aria-live="polite">
        <div className="rounded-2xl bg-lock-soft p-4"><dt className="text-sm text-lock-deep">We pay</dt><dd className="mono text-2xl font-bold text-lock-deep sm:text-3xl">{money(paid)}</dd></div>
        <div className="rounded-2xl bg-ink/[0.05] p-4"><dt className="text-sm text-muted">Extra it costs you</dt><dd className="mono text-2xl font-bold sm:text-3xl">{money(loss)}</dd></div>
      </dl>
      <p className="mt-3 min-h-12 text-muted">
        {move > CAP + 1e-9 ? `Past the cap. Payment stops at ${money(paid)}; the other ${money(gap)} is yours.` : paid === 0 ? (move === 0 ? "Nothing moved, nothing to pay." : "Too small to reach the first step, so it pays nothing.") : gap > 0.005 ? `The steps leave ${money(gap)} uncovered here.` : "The steps cover the whole extra cost here."}
      </p>
    </div>
  );
}
