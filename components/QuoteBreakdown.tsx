// One row per step of the ladder, as priced by the live pools.
import { money } from "@/lib/format";
import type { Quote } from "@/lib/quote";
import { getCorridor } from "@/config/corridors";
import { DEFAULT_LOAD_BPS, digDown, forward, PM_AMM_FEE, sigmaFor, yearsFromSecs } from "@/lib/pricing";

/** Our model's view of the same lock, to show what the price is made of. The price actually paid is the pool's. */
function model(q: Quote) {
  const c = getCorridor(q.corridorId);
  const T = yearsFromSecs(q.guaranteedUntil - Math.floor(Date.now() / 1000));
  if (!c || T <= 0) return null;
  const F = forward(q.spot, c.rateDiff, T);
  const fair = q.rungs.reduce((a, r) => a + r.rungNotional * digDown(F, r.strike, sigmaFor(c.sigma, c.managed), T), 0);
  const load = fair * (DEFAULT_LOAD_BPS / 10_000);
  const fee = (fair + load) * PM_AMM_FEE;
  return { fair, load, fee, pool: q.premiumUsd - fair - load - fee };
}

export function QuoteBreakdown({ q }: { q: Quote }) {
  const m = model(q);
  return (
    <div>
      {m && (
        <dl className="mb-4 grid grid-cols-[1fr_auto] gap-y-1 text-sm">
          <dt className="text-muted">Fair value (our model)</dt><dd className="mono text-right">{money(m.fair)}</dd>
          <dt className="text-muted">25% load for risk and costs</dt><dd className="mono text-right">{money(m.load)}</dd>
          <dt className="text-muted">2% pm-AMM fee</dt><dd className="mono text-right">{money(m.fee)}</dd>
          <dt className="text-muted">Pool price difference from the model</dt><dd className="mono text-right">{m.pool < 0 ? "-" : "+"}{money(Math.abs(m.pool))}</dd>
          <dt className="border-t border-ink/15 pt-1 font-semibold">You pay</dt><dd className="mono border-t border-ink/15 pt-1 text-right font-bold">{money(q.premiumUsd)}</dd>
        </dl>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">Premium for each step of the ladder</caption>
          <thead className="text-left text-xs text-muted">
            <tr><th scope="col" className="py-2 pr-2 font-semibold">Step</th><th scope="col" className="pr-2 font-semibold">Level ({q.quoteCurrency} per $1)</th><th scope="col" className="pr-2 font-semibold">Pays</th><th scope="col" className="font-semibold">Costs</th></tr>
          </thead>
          <tbody className="mono text-xs sm:text-sm">
            {q.rungs.map((r) => (
              <tr key={r.index} className="border-t border-ink/10">
                <th scope="row" className="py-2 pr-2 text-left font-normal">{r.index + 1}</th>
                <td className="pr-2">{r.strike.toPrecision(6)}</td>
                <td className="pr-2">{money(r.rungNotional)}</td>
                <td>{money(r.usdcIn, 3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-muted">Each step is its own pm-AMM market. A step pays if the rate at expiry is below its level. The cost is what the pool charges right now, including its 2% fee and price impact.</p>
    </div>
  );
}
