import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/components/Footer";
import { SourceBadge } from "@/components/SourceBadge";
import { CONFIG } from "@/config";
import { loadCorridorData } from "@/lib/corridorData";
import type { CorridorRow, CorridorStatus } from "@/lib/corridorStatus";
import { money, pct } from "@/lib/format";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const metadata: Metadata = { title: "Corridors" };

const STATUS: Record<CorridorStatus, [string, string]> = {
  open: ["On sale", "bg-moss-soft text-moss"],
  paused: ["Paused", "bg-danger-soft text-danger"],
  "no-product": ["Nothing on sale", "bg-warn-soft text-warn"],
  disabled: ["Not available", "bg-ink/10 text-muted"],
};
const ORDER: CorridorStatus[] = ["open", "paused", "no-product", "disabled"];

function Exposure({ r }: { r: CorridorRow }) {
  if (!r.enabled) return null;
  const e = r.exposure;
  if (!e) return <p className="text-sm text-warn">Exposure headroom is unavailable: devnet could not be read.</p>;
  const used = Math.min(1, e.usedFraction);
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span className="text-muted">Room for new payouts</span>
        <span className="mono font-bold">{money(e.headroomUsd)}</span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-ink/10" role="meter" aria-label={`${r.quote} corridor limit used`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(used * 100)}>
        <div className={`h-full ${used > 0.8 ? "bg-danger" : "bg-moss"}`} style={{ width: `${used * 100}%` }} />
      </div>
      <p className="mono mt-1 text-xs text-muted">{money(e.usedUsd)} owed of a {money(e.capUsd)} corridor limit ({pct(e.usedFraction, 1)})</p>
    </div>
  );
}

function Card({ r }: { r: CorridorRow }) {
  const [label, cls] = STATUS[r.status];
  return (
    <li className="card space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-2xl">USD to {r.quote}</h2>
          <p className="text-sm text-muted">{r.label}{r.managed ? " · managed currency" : ""}</p>
        </div>
        <span className={`rounded-lg px-2.5 py-1.5 text-xs font-bold ${cls}`}>{label}</span>
      </div>
      {r.reasons.length > 0 && <p className="text-sm text-muted">{r.reasons.join("; ")}.</p>}
      <SourceBadge source={r.settlement.kind} sourceName={r.settlement.name} />
      <p className="text-sm text-muted">
        σ <span className="mono font-bold text-ink">{pct(r.sigmaUsed, 1)}</span> a year{r.sigmaUsed !== r.sigma ? ` (floored from ${pct(r.sigma, 1)})` : ""} · rate gap <span className="mono">{pct(r.rateDiff, 1)}</span>
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">Cap and model premium by tenor for {r.quote}</caption>
          <thead className="text-left text-xs text-muted"><tr><th scope="col" className="py-1 pr-2">Tenor</th><th scope="col" className="pr-2">Cap</th><th scope="col" className="pr-2">Model premium</th><th scope="col">Lock</th></tr></thead>
          <tbody className="mono text-xs sm:text-sm">
            {r.tenors.map((t) => (
              <tr key={t.days} className="border-t border-ink/10">
                <th scope="row" className="py-1 pr-2 text-left font-normal">{t.days} days</th>
                <td className="pr-2">{pct(t.capPct, 0)}</td>
                <td className="pr-2">{pct(t.modelPremiumPct)}</td>
                <td>{t.openProductId && r.status === "open" ? <Link className="inline-flex min-h-11 items-center font-sans font-semibold text-lock underline" href={`/lock/${t.openProductId}`}>Price it</Link> : <span className="inline-flex min-h-11 items-center text-muted">none</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {r.demoProductId && r.status === "open" && <Link className="inline-flex min-h-11 items-center text-sm font-semibold text-lock underline" href={`/lock/${r.demoProductId}`}>A short demo lock is on sale</Link>}
      <Exposure r={r} />
    </li>
  );
}

export default async function Corridors() {
  const d = await loadCorridorData();
  const rows = [...d.rows].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
  const L = CONFIG.limits;
  return (
    <>
      <div className="page space-y-4">
        <h1 className="text-4xl">Corridors</h1>
        <p className="subtitle">What each currency costs to protect, who decides the settlement rate, and how much room is left.</p>
        <div className="card space-y-2 p-4 text-sm text-muted">
          <p>Model premiums are estimates on indicative σ and rate gaps. Your price comes from the live pool when you enter an amount.</p>
          <p>Capital behind the limits: <span className="mono font-bold text-ink">{d.navUsd == null ? "unavailable" : money(d.navUsd)}</span> of devnet play money. A corridor may owe up to {pct(L.corridorFreeFloat, 0)} of it ({pct(L.corridorManaged, 0)} if managed), all corridors together {pct(L.global, 0)}. Limits on one expiry date and on new sales in 24 hours can bind sooner.</p>
          <p>The central-bank event calendar is empty and 5-day realised volatility is not measured, so those two pause rules cannot trigger yet.</p>
        </div>
        <ul className="space-y-3">{rows.map((r) => <Card key={r.id} r={r} />)}</ul>
        <p className="text-xs text-muted">Limits are checked when we quote. The pm-AMM markets are public, so someone trading them directly is not stopped by our checks.</p>
      </div>
      <Footer />
    </>
  );
}
