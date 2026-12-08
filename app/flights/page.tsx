"use client";
import { useCallback, useEffect, useState } from "react";
import { Plane, Search } from "lucide-react";
import { TxLink } from "@/components/TxLink";
import { buyFareWithWallet, walletAddress, claimFareWithWallet } from "@/lib/burner";
import { farePayout } from "@/lib/fare";
import { money, pct } from "@/lib/format";
import type { FlightQuote, FlightView } from "@/lib/flightTypes";

const CITY: Record<string, string> = { MAA: "Chennai", DXB: "Dubai", ZRH: "Zurich" };
// suggestions only: any 3-letter airport code can be typed
const AIRPORTS: [string, string][] = [["MAA", "Chennai"], ["ZRH", "Zurich"], ["DXB", "Dubai"], ["CMB", "Colombo, Sri Lanka"], ["KEF", "Reykjavik, Iceland"], ["SVO", "Moscow"], ["SIN", "Singapore"], ["KUL", "Kuala Lumpur"], ["MNL", "Manila"], ["IST", "Istanbul"], ["LHR", "London"], ["JFK", "New York"], ["MEX", "Mexico City"], ["GIG", "Rio de Janeiro"], ["NRT", "Tokyo"]];
const day = (s: string) => new Date(`${s}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const until = (ts: number) => new Date(ts * 1000).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function FlightCard({ p, reload, party = 1 }: { p: FlightView; reload: () => void; party?: number }) {
  const [travellers, setTravellers] = useState(party);
  const [quote, setQuote] = useState<FlightQuote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [sigs, setSigs] = useState<string[]>([]);
  const f = p.live;

  useEffect(() => {
    if (p.status !== "open") return;
    let dead = false;
    setQuote(null);
    setError(null);
    fetch("/api/flights/quote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ productId: p.id, travellers }) })
      .then(async (r) => { const j = await r.json(); if (dead) return; if (r.ok) setQuote(j); else setError(j.error); })
      .catch(() => !dead && setError("Could not get a price."));
    return () => { dead = true; };
  }, [p.id, p.status, travellers]);

  const act = async (run: () => Promise<string[]>) => {
    setError(null);
    try { setSigs(await run()); reload(); } catch (e) { setError((e as Error).message.split("\n")[0].slice(0, 200)); } finally { setStatus(null); }
  };
  const buy = () => act(async () => (await buyFareWithWallet(p.rungs, quote!, setStatus)).signatures);
  const claim = () => act(async () => { setStatus("Claiming…"); return claimFareWithWallet(p.rungs, p.settlement!.price); });
  const owed = p.settlement && p.held ? farePayout(p.settlement.price, p.rungs, p.held) : 0;

  return (
    <article className="card space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-2xl">{CITY[p.from] ?? p.from} <Plane size={18} aria-hidden className="text-lock" /> {CITY[p.to] ?? p.to}</h2>
          <p className="subtitle">{day(p.date)} · economy · {f.airline} {f.flights} · {f.stops ? `${f.stops} stop${f.stops > 1 ? "s" : ""}` : "non-stop"}</p>
        </div>
        <div>
          <div className="label">{p.settlement ? "Settled fare" : "Cheapest fare now"}</div>
          <div className="mono text-3xl font-bold">{money(f.price, 0)}</div>
          <div className="text-xs text-muted">Google Flights via SerpApi · {until(f.fetchedAt)}</div>
        </div>
      </div>

      <p className="rounded-xl bg-warn-soft p-3 text-sm text-warn">This does not book a ticket or hold a seat. If the cheapest fare goes up, we pay you the difference in steps, up to {pct(p.cap, 0)}. Book your flight wherever you like.</p>

      {p.held > 0 && <p className="font-semibold">You have a lock covering {money(p.held)} of fares{p.settlement ? `. It pays ${money(owed)}.` : "."}</p>}

      {p.status === "open" && (
        <>
          <label className="block"><span className="label">Travellers</span>
            <select className="input mt-1" value={travellers} onChange={(e) => setTravellers(Number(e.target.value))}>{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}</select>
          </label>
          <dl className="grid grid-cols-2 gap-2">
            <dt className="text-muted">Fare covered</dt><dd className="mono text-right">{quote ? money(quote.notional) : "…"}</dd>
            <dt className="text-muted">Lock fee</dt><dd className="mono text-right text-xl font-bold text-lock">{quote ? money(quote.premiumUsd) : "…"}</dd>
            <dt className="text-muted">Most we pay</dt><dd className="mono text-right">{quote ? money(quote.maxPayout) : "…"}</dd>
            <dt className="text-muted">Covered until</dt><dd className="text-right">{until(p.expiryTs)}</dd>
          </dl>
          <button type="button" className="btn-primary w-full" disabled={!quote || !!status} onClick={buy}>{status ?? (quote ? `Lock this fare for ${money(quote.premiumUsd)}` : error ? "Unavailable" : "Getting price…")}</button>
          {quote && (
            <table className="w-full text-sm">
              <caption className="label mb-1 text-left">If the fare rises (it pays in steps)</caption>
              <thead><tr className="text-left text-muted"><th className="py-1">Rise</th><th>It costs you</th><th>We pay</th></tr></thead>
              <tbody>{quote.payoutTable.map((r) => <tr key={r.risePct} className="border-t border-ink/10"><td className="mono py-1">{pct(r.risePct, 1)}</td><td className="mono">{money(r.extraCost)}</td><td className="mono font-bold">{money(r.payout)}</td></tr>)}</tbody>
            </table>
          )}
        </>
      )}
      {p.status === "closed" && <p>Sales have closed. Settles {until(p.expiryTs)}.</p>}
      {p.status === "expired" && <p>Waiting for settlement.</p>}
      {p.status === "resolved" && owed > 0 && <button type="button" className="btn-primary w-full" disabled={!!status} onClick={claim}>{status ?? `Claim ${money(owed)}`}</button>}

      {error && <p role="alert" className="text-sm text-lock">{error}</p>}
      {sigs.length > 0 && <ul className="space-y-1">{sigs.map((s) => <li key={s}><TxLink hash={s} /></li>)}</ul>}
      <p className="text-xs text-muted">Settled by our operator from the same search (this route, date, economy, 1 adult, cheapest), signed and archived. Runs on Solana devnet, no real money.</p>
    </article>
  );
}

type Wanted = { from: string; to: string; date: string; travellers: number };
type Found = Wanted & { fare?: { price: number; airline: string; flights: string; stops: number } | null; error?: string };

export default function Flights() {
  const [list, setList] = useState<FlightView[] | null>(null);
  const [want, setWant] = useState<Wanted>({ from: "", to: "", date: "", travellers: 1 });
  const [found, setFound] = useState<Found | null>(null);
  const [searching, setSearching] = useState(false);
  const load = useCallback(() => {
    fetch(`/api/flights?owner=${walletAddress()}`, { cache: "no-store" }).then((r) => r.json()).then((j) => setList(j.flights ?? [])).catch(() => setList([]));
  }, []);
  useEffect(load, [load]);

  const onSale = (list ?? []).filter((p) => p.status === "open");
  const match = found && onSale.find((p) => p.from === found.from && p.to === found.to && p.date === found.date);
  const otherDates = found && !match ? onSale.filter((p) => p.from === found.from && p.to === found.to) : [];
  const mine = (list ?? []).filter((p) => p.held > 0 && p.id !== match?.id);

  // a route with a lock needs no paid search: its card already carries the live fare
  async function search(w: Wanted) {
    setWant(w);
    if (onSale.some((p) => p.from === w.from && p.to === w.to && p.date === w.date)) { setFound(w); return; }
    setSearching(true);
    setFound(null);
    try {
      const r = await fetch(`/api/flights/search?${new URLSearchParams({ from: w.from, to: w.to, date: w.date })}`);
      const j = await r.json();
      setFound(r.ok ? { ...w, fare: j.fare } : { ...w, error: j.error });
    } catch { setFound({ ...w, error: "Could not search. Try again." }); }
    setSearching(false);
  }
  const set = (k: keyof Wanted, v: string | number) => setWant((w) => ({ ...w, [k]: v }));
  const airport = (k: "from" | "to", label: string) => (
    <label className="block"><span className="label">{label}</span>
      <input className="input mt-1 uppercase" list="airports" required maxLength={3} pattern="[A-Za-z]{3}" title="3-letter airport code" placeholder={k === "from" ? "ZRH" : "MAA"} value={want[k]} onChange={(e) => set(k, e.target.value.toUpperCase())} />
    </label>
  );

  return (
    <div className="page space-y-4">
      <h1 className="font-hero text-5xl font-normal">Lock a flight fare.</h1>
      <p className="subtitle">Not ready to book? Pay a small fee, and we cover the rise.</p>

      <form className="card grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); search(want); }}>
        {airport("from", "From")}
        {airport("to", "To")}
        <datalist id="airports">{AIRPORTS.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</datalist>
        <label className="block"><span className="label">Travel date</span>
          <input type="date" className="input mt-1" required value={want.date} onChange={(e) => set("date", e.target.value)} />
        </label>
        <label className="block"><span className="label">Travellers</span>
          <select className="input mt-1" value={want.travellers} onChange={(e) => set("travellers", Number(e.target.value))}>{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}</select>
        </label>
        <button type="submit" className="btn-primary sm:col-span-2" disabled={searching || !list}><Search size={16} aria-hidden />{searching ? "Searching…" : "Search fares"}</button>
      </form>

      {onSale.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">Routes with a lock:</span>
          {onSale.map((p) => <button key={p.id} type="button" className="btn-ghost rounded-xl px-3 py-2" onClick={() => search({ from: p.from, to: p.to, date: p.date, travellers: want.travellers })}>{CITY[p.from] ?? p.from} to {CITY[p.to] ?? p.to}, {day(p.date)}</button>)}
        </div>
      )}

      <div aria-live="polite" className="space-y-4">
        {match && <FlightCard key={`${match.id}-${found!.travellers}`} p={match} reload={load} party={found!.travellers} />}
        {found && !match && (
          <div className="card space-y-2">
            {found.error ? <p>{found.error}</p> : found.fare ? (
              <>
                <div className="label">Cheapest fare now · {found.from} to {found.to} · {day(found.date)}</div>
                <p className="mono text-3xl font-bold">{money(found.fare.price, 0)}</p>
                <p className="subtitle">{found.fare.airline} {found.fare.flights} · {found.fare.stops ? `${found.fare.stops} stop${found.fare.stops > 1 ? "s" : ""}` : "non-stop"} · economy, 1 adult · Google Flights via SerpApi</p>
                <p className="font-semibold">No lock for this {otherDates.length ? "date" : "route"} yet. You can see the fare, but not lock it.</p>
              </>
            ) : <p>No flights were found from {found.from} to {found.to} on {day(found.date)}.</p>}
            {otherDates.map((p) => <button key={p.id} type="button" className="btn-ghost" onClick={() => search({ ...found, date: p.date })}>Lock available for {day(p.date)}</button>)}
          </div>
        )}
      </div>

      {!list && <div className="card animate-pulse">Loading fares…</div>}
      {mine.length > 0 && <h2 className="text-2xl">Your fare locks</h2>}
      {mine.map((p) => <FlightCard key={p.id} p={p} reload={load} />)}
    </div>
  );
}
