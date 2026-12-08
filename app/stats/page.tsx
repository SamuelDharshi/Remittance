import type { Metadata } from "next";
import Link from "next/link";
import { Activity, Coins, ExternalLink, HandCoins, Layers, Lock, Scale, Users } from "lucide-react";
import { Footer } from "@/components/Footer";
import { TxLink } from "@/components/TxLink";
import { money, solscanAcct } from "@/lib/format";
import { readStats } from "@/lib/statsData";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const metadata: Metadata = { title: "Stats" };

const TABS = [["overview", "Overview"], ["resolutions", "Resolutions"], ["markets", "Markets"]] as const;
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-6)}`;
const utc = (ts: number) => `${new Date(ts * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC`;

function Account({ a }: { a: string }) {
  return <a className="mono inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap text-xs text-lock underline underline-offset-2" href={solscanAcct(a)} target="_blank" rel="noreferrer">{short(a)}<ExternalLink size={12} aria-hidden /></a>;
}

function Stat({ icon: Icon, label, value, note }: { icon: typeof Lock; label: string; value: string | number; note?: string }) {
  return (
    <div className="card p-4">
      <Icon size={18} className="text-lock" aria-hidden />
      <div className="label mt-2">{label}</div>
      <div className="mono mt-1 break-words text-2xl font-bold">{value}</div>
      {note && <div className="mt-1 text-xs text-muted">{note}</div>}
    </div>
  );
}

export default async function Stats({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: raw } = await searchParams;
  const tab = TABS.find(([k]) => k === raw)?.[0] ?? "overview";
  const s = readStats();
  const x = s.indexed;
  const mixed = x ? "all wallets, team included" : "not indexed yet";
  return (
    <>
      <div className="page space-y-4">
        <h1 className="text-4xl">Stats</h1>
        <p className="subtitle">Solana devnet. Our own activity is counted separately from outside users.</p>
        <nav aria-label="Stats sections" className="flex w-full gap-1 rounded-2xl border border-ink/10 bg-surface p-1 sm:w-fit">
          {TABS.map(([k, t]) => <Link key={k} href={`/stats?tab=${k}`} scroll={false} aria-current={tab === k ? "page" : undefined} className={`flex min-h-11 flex-1 items-center justify-center rounded-xl px-2.5 text-sm font-semibold sm:flex-none sm:px-4 ${tab === k ? "bg-ink text-surface" : "text-muted"}`}>{t}</Link>)}
        </nav>

        {tab === "overview" && (
          <>
            {!x && <p className="card text-sm" role="status">Sales figures haven&apos;t been indexed yet. Market and resolution counts come from the product records.</p>}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Stat icon={Layers} label="Markets created" value={s.markets} note={`${s.products} lock product${s.products === 1 ? "" : "s"}`} />
              <Stat icon={Activity} label="Rungs resolved" value={s.rungsResolved} />
              <Stat icon={Lock} label="Locks sold" value={x ? x.locksSold : "—"} note={mixed} />
              <Stat icon={Coins} label="Premium" value={x ? money(x.premiumCollected) : "—"} note={mixed} />
              <Stat icon={HandCoins} label="Claims paid" value={x ? money(x.claimsPaid) : "—"} note={mixed} />
              <Stat icon={Scale} label="Loss ratio" value={x?.lossRatio != null ? x.lossRatio.toFixed(2) : "—"} note="claims ÷ premium" />
            </div>
            <section className="card space-y-3">
              <h2 className="flex items-center gap-2 text-xl"><Users size={18} className="text-lock" aria-hidden />Wallets</h2>
              {x ? (
                <dl className="grid grid-cols-3 gap-2 text-center">
                  {([["Outside", x.wallets.outside], ["Team", x.wallets.team], ["Total", x.wallets.total]] as const).map(([k, v]) => <div key={k} className="rounded-xl bg-white/60 p-3"><dt className="text-xs text-muted">{k}</dt><dd className="mono text-xl font-bold">{v}</dd></div>)}
                </dl>
              ) : <p className="text-sm text-muted">The outside and team split appears after indexing.</p>}
              <div>
                <div className="label">Team wallets (not organic)</div>
                {s.teamWallets.length ? <ul className="flex flex-wrap gap-x-4">{s.teamWallets.map((w) => <li key={w}><Account a={w} /></li>)}</ul> : <p className="text-sm text-muted">None listed.</p>}
              </div>
              {x && <p className="text-xs text-muted">Indexed {utc(x.updatedAt)}.</p>}
            </section>
            {x && Object.keys(x.byCorridor).length > 0 && (
              <section className="card overflow-x-auto">
                <h2 className="mb-2 text-xl">By corridor</h2>
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-muted"><tr><th scope="col" className="py-2">Corridor</th><th scope="col">Locks</th><th scope="col">Premium</th><th scope="col">Claims</th></tr></thead>
                  <tbody className="mono text-xs">{Object.entries(x.byCorridor).map(([id, v]) => <tr key={id} className="border-t border-ink/10"><th scope="row" className="py-2 text-left font-normal uppercase">{id}</th><td>{v.locks}</td><td>{money(v.premium)}</td><td>{money(v.claims)}</td></tr>)}</tbody>
                </table>
              </section>
            )}
          </>
        )}

        {tab === "resolutions" && (
          <section className="space-y-3">
            <p className="text-sm text-muted">The latest prices the keeper accepted or rejected. <a className="font-semibold text-lock underline" href="/api/resolution-log">Full log (JSON)</a></p>
            {s.recentLog.length === 0 && <p className="card">Nothing has been resolved yet.</p>}
            <ul className="space-y-3">
              {s.recentLog.map((e, i) => (
                <li key={`${e.ts}-${i}`} className="card space-y-1 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={`rounded-lg px-2 py-1 text-xs font-bold ${e.accepted ? "bg-moss-soft text-moss" : "bg-danger-soft text-danger"}`}>{e.accepted ? "Accepted" : "Rejected"}</span>
                    <time className="mono text-xs text-muted">{utc(e.ts)}</time>
                  </div>
                  <div className="mono break-all text-xs">{e.productId}</div>
                  {e.obs && <div className="break-words text-sm">Print <span className="mono font-bold">{e.obs.price}</span> from {e.obs.sourceName ?? e.obs.sourceKind}</div>}
                  {e.reason && <div className="break-words text-sm text-danger">{e.reason}</div>}
                  {e.txs && e.txs.length > 0 && <ul className="flex flex-wrap gap-x-4">{e.txs.map((t) => <li key={t}><TxLink hash={t} /></li>)}</ul>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {tab === "markets" && (
          <section className="card overflow-x-auto p-4">
            {s.marketsList.length === 0 ? <p>No markets yet.</p> : (
              <table className="w-full text-sm">
                <caption className="sr-only">Every pm-AMM market created</caption>
                <thead className="text-left text-xs text-muted"><tr><th scope="col" className="py-2 pr-2">Product</th><th scope="col" className="pr-2">Step</th><th scope="col" className="pr-2 max-sm:hidden">Level</th><th scope="col">Market</th></tr></thead>
                <tbody>{s.marketsList.map((m) => <tr key={m.market} className="border-t border-ink/10"><td className="mono break-all pr-2 text-xs">{m.productId}</td><td className="mono pr-2">{m.rung + 1}</td><td className="mono pr-2 text-xs max-sm:hidden">{m.strike.toPrecision(6)}</td><td><Account a={m.market} /></td></tr>)}</tbody>
              </table>
            )}
          </section>
        )}
      </div>
      <Footer />
    </>
  );
}
