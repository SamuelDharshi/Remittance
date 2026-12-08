"use client";
// Flight fare locks inside "My locks".
import { useCallback, useEffect, useState } from "react";
import { Plane } from "lucide-react";
import { TxLink } from "./TxLink";
import { walletAddress, claimFareWithWallet } from "@/lib/burner";
import { farePayout } from "@/lib/fare";
import { money } from "@/lib/format";
import type { FlightView } from "@/lib/flightTypes";

const when = (ts: number) => new Date(ts * 1000).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function FarePositions({ settled, onCount }: { settled: boolean; onCount: (n: number) => void }) {
  const [list, setList] = useState<FlightView[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [txs, setTxs] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch(`/api/flights?owner=${walletAddress()}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setList((j.flights ?? []).filter((f: FlightView) => f.held > 0)))
      .catch(() => {});
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 20_000);
    return () => clearInterval(t);
  }, [load]);

  const shown = list.filter((f) => (f.status === "resolved") === settled);
  useEffect(() => onCount(shown.length), [shown.length, onCount]);

  async function claim(f: FlightView) {
    setBusy(f.id);
    setError(null);
    try {
      setTxs(await claimFareWithWallet(f.rungs, f.settlement!.price));
    } catch (e) {
      setError((e as Error).message.split("\n")[0].slice(0, 200));
    } finally {
      setBusy(null);
      load();
    }
  }

  if (!shown.length) return null;
  return (
    <ul className="space-y-3">
      {shown.map((f) => {
        const payout = farePayout((f.settlement ?? f.live).price, f.rungs, f.held);
        return (
          <li key={f.id} className="card space-y-3">
            <div>
              <h2 className="flex items-center gap-2 text-2xl leading-tight"><Plane size={18} aria-hidden className="text-lock" />{f.from} to {f.to}, fare locked</h2>
              <p className="text-sm text-muted">Travel {f.date} · covers {money(f.held)} of fares · up to {money(f.held * f.cap)} paid in steps</p>
            </div>
            <dl className="grid grid-cols-2 gap-2">
              {[
                ["Fare at lock", money(f.fareAtCreation.price, 0)],
                [settled ? "Fare at settlement" : "Fare now", money((f.settlement ?? f.live).price, 0)],
                [settled ? "Payout" : "Payout if settled now", money(payout)],
                [settled ? "Status" : "Settles", settled ? "Settled" : when(f.expiryTs)],
              ].map(([k, v]) => <div key={k} className="rounded-xl bg-white/60 p-3"><dt className="text-xs text-muted">{k}</dt><dd className="mono mt-0.5 text-sm font-bold">{v}</dd></div>)}
            </dl>
            {settled && (payout > 0
              ? <button type="button" className="btn-primary w-full" disabled={busy !== null} onClick={() => claim(f)}>{busy === f.id ? "Claiming…" : `Claim ${money(payout)}`}</button>
              : <p className="text-sm text-muted">Nothing owed: the fare never reached the first step.</p>)}
            <p className="text-xs text-muted">This is not a ticket or a seat. Settled by our operator from Google Flights prices.</p>
          </li>
        );
      })}
      {error && <li role="alert" className="card text-sm text-lock">{error}</li>}
      {txs.length > 0 && <li className="card"><ul>{txs.map((t) => <li key={t}><TxLink hash={t} /></li>)}</ul></li>}
    </ul>
  );
}
