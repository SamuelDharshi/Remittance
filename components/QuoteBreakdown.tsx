// One row per step of the ladder, as priced by the live pools.
import { money } from "@/lib/format";
import type { Quote } from "@/lib/quote";

export function QuoteBreakdown({ q }: { q: Quote }) {
  return (
    <div>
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
