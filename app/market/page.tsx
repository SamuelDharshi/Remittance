"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence } from "motion/react";
import { MarketCard } from "@/components/MarketCard";
import { Tabs } from "@/components/Tabs";
import { Footer } from "@/components/Footer";
import { useFeed } from "@/components/useFeed";

const TABS = [["all", "All"], ["open", "Open now"], ["soon", "Coming soon"]] as const;

export default function Market() {
  const router = useRouter();
  const { rows, history, at } = useFeed();
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("all");
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setSlow(true), 15_000); return () => clearTimeout(t); }, []);

  const list = rows
    .filter((r) => (tab === "all" ? true : tab === "open" ? r.products.length > 0 : !r.enabled))
    .sort((a, b) => Number(b.products.length > 0) - Number(a.products.length > 0) || Number(b.enabled) - Number(a.enabled));
  const openCount = rows.filter((r) => r.products.length > 0).length;

  return (
    <>
      <div className="mx-auto max-w-6xl px-4 pb-20 pt-32">
        <h1 className="font-hero text-5xl font-normal leading-none sm:text-7xl">Pick where it lands.</h1>
        <p className="subtitle mt-3">Lock the amount that arrives. We pay the shortfall.</p>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <Tabs label="Filter corridors" tabs={TABS} value={tab} onChange={setTab} />
          <p className="mono flex items-center gap-2 text-xs text-muted" role="status">
            {at ? <><span className="h-2 w-2 rounded-full bg-moss" aria-hidden />{openCount} of {rows.length} open · updated {new Date(at * 1000).toLocaleTimeString()}</> : "Connecting…"}
          </p>
        </div>

        {!at && (
          <>
            {slow && <p className="card mt-5" role="alert">Rates are taking a while. <button type="button" className="min-h-11 font-semibold underline" onClick={() => window.location.reload()}>Reload</button></p>}
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="card h-80 animate-pulse" />)}</div>
          </>
        )}
        {at > 0 && list.length === 0 && <p className="card mt-5">{tab === "open" ? "No locks are on sale right now. Check back soon." : "Nothing here yet."}</p>}
        <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <AnimatePresence mode="popLayout">
            {list.map((r, i) => <MarketCard key={r.id} r={r} history={history[r.id] ?? []} i={i} onLock={(id) => router.push(`/lock/${id}`)} />)}
          </AnimatePresence>
        </ul>
        <p className="mt-6 text-xs text-muted">Typical costs are model estimates. Your price comes from the live pool when you enter an amount. Pays in steps, up to the cap.</p>
      </div>
      <Footer />
    </>
  );
}
