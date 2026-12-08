// The payout table from the quote, rendered honestly: it pays in steps and stops at the cap.
import { inQuote, money, pct } from "@/lib/format";
import type { PayoutRow } from "@/lib/pricing";

export function PayoutDisclosure({ rows, capPct, steps, spot, quote }: { rows: PayoutRow[]; capPct: number; steps: number; spot: number; quote: { quoteSymbol: string; locale: string } }) {
  const firstStep = capPct / steps / 2;
  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">What we pay for different sized moves against you</caption>
          <thead className="text-left text-xs text-muted">
            <tr><th scope="col" className="py-2 pr-2 font-semibold">Move against you</th><th scope="col" className="pr-2 font-semibold">We pay</th><th scope="col" className="pr-2 font-semibold">Extra it costs you</th><th scope="col" className="font-semibold">Not covered</th></tr>
          </thead>
          <tbody className="mono text-xs sm:text-sm">
            {rows.map((r, i) => {
              const short = -r.gap;
              const above = r.fallPct > capPct + 1e-9;
              return (
                <tr key={i} className="border-t border-ink/10 align-top">
                  <th scope="row" className="py-2 pr-2 text-left font-normal">{pct(r.fallPct)}{above && <span className="block font-sans text-[11px] text-warn">past the cap</span>}</th>
                  <td className="py-2 pr-2 font-bold">{money(r.payout)}<span className="block text-[11px] font-normal text-muted">{inQuote(quote, r.payout * spot)}</span></td>
                  <td className="py-2 pr-2">{money(r.trueLoss)}</td>
                  <td className={`py-2 ${short > 0.005 ? "text-warn" : "text-muted"}`}>{short > 0.005 ? money(short) : "none"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-muted">Pays in {steps} steps. The first one pays only after a {pct(firstStep)} move, so a small move may pay nothing. It stops at the {pct(capPct, 0)} cap. The premium is the most you can lose.</p>
    </div>
  );
}
