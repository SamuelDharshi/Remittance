"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { Loader2 } from "lucide-react";
import { Vignette } from "@/components/island/StaticIsland";
import { Footer } from "@/components/Footer";
import { Tabs } from "@/components/Tabs";
import { FarePositions } from "@/components/FarePositions";
import { TxLink } from "@/components/TxLink";
import { SourceBadge } from "@/components/SourceBadge";
import { walletAddress, claimWithWallet, unlockWithWallet } from "@/lib/burner";
import { inQuote, money } from "@/lib/format";
import type { Position } from "@/lib/positionTypes";

const TABS = [["active", "Active"], ["settled", "Settled"]] as const;

function countdown(ts: number, now: number) {
  const s = Math.max(0, Math.floor(ts - now / 1000));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d}d ${h}h ${m}m left` : h ? `${h}h ${m}m ${s % 60}s left` : `${m}m ${s % 60}s left`;
}

function premiumPaid(productId: string): number | null {
  try { return Number(localStorage.getItem(`latch.premium.${productId}`)) || null; } catch { return null; }
}

type Note = { text: string; error?: boolean; txs?: string[] };

function Lock({ pos, now, busy, disabled, status, onClaim, onUnlock }: { pos: Position; now: number; busy: boolean; disabled: boolean; status: string; onClaim: () => void; onUnlock: () => void }) {
  const p = pos.product;
  const [confirming, setConfirming] = useState(false);
  const costNow = pos.live ? pos.guaranteed / pos.live : null;
  const paid = premiumPaid(pos.productId);
  const payout = pos.payoutIfNow;
  const expired = now / 1000 >= p.expiryTs;
  const both = (usd: number) => `${money(usd)}${pos.live ? ` (${inQuote(p, usd * pos.live)})` : ""}`;
  const stats: [string, string][] = [
    ["Cost at lock", money(pos.notional)],
    [p.settled ? "Cost at settlement" : "Cost today", costNow == null ? "—" : money(costNow)],
    ["Premium paid", paid == null ? "Not recorded in this browser" : both(paid)],
    [p.settled ? "Payout" : "Payout if settled now", payout == null ? "—" : both(payout)],
  ];
  return (
    <motion.li initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="card space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-2xl leading-tight">{inQuote(p, pos.guaranteed)} arrives, guaranteed</h2>
          <p className="text-sm text-muted">{p.label} · up to {money(pos.maxPayout)} paid in steps</p>
        </div>
        <span className={`mono rounded-lg px-2.5 py-1.5 text-xs font-bold ${p.settled ? "bg-moss-soft text-moss" : "bg-lock-soft text-lock-deep"}`}>{p.settled ? "Settled" : expired ? "Awaiting settlement" : countdown(p.expiryTs, now)}</span>
      </div>
      <dl className="grid grid-cols-2 gap-2">
        {stats.map(([k, v]) => <div key={k} className="rounded-xl bg-white/60 p-3"><dt className="text-xs text-muted">{k}</dt><dd className="mono mt-0.5 break-words text-sm font-bold">{v}</dd></div>)}
      </dl>
      <SourceBadge source={p.source} sourceName={p.sourceName} evidenceHref="/api/resolution-log" />

      {busy && <p role="status" className="flex items-center gap-2 text-sm font-semibold"><Loader2 size={16} className="animate-spin" aria-hidden />{status || "Working…"}</p>}

      {p.settled && (payout != null && payout > 0
        ? <button type="button" className="btn-primary w-full" disabled={disabled} onClick={onClaim}>Claim {money(payout)}</button>
        : <p className="text-sm text-muted">Nothing owed: the move never reached the first step.</p>)}

      {!p.settled && now / 1000 < p.closesAt && (
        <div className="space-y-2">
          {confirming ? (
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-primary flex-1" disabled={disabled} onClick={() => { setConfirming(false); onUnlock(); }}>Yes, unlock</button>
              <button type="button" className="btn-ghost flex-1" onClick={() => setConfirming(false)}>Keep lock</button>
            </div>
          ) : <button type="button" className="btn-ghost w-full" disabled={disabled} onClick={() => setConfirming(true)}>Unlock early</button>}
          <p className="text-xs text-muted">Sells your lock back at today&apos;s pool price, minus a 2% fee. It may return less than you paid.</p>
        </div>
      )}
    </motion.li>
  );
}

export default function Positions() {
  const [list, setList] = useState<Position[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("active");
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [note, setNote] = useState<Note | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [fares, setFares] = useState(0);

  const load = useCallback(async () => {
    if (!walletAddress()) { setList([]); return; }
    try {
      const r = await fetch(`/api/positions?owner=${walletAddress()}`, { cache: "no-store" });
      if (!r.ok) throw new Error();
      setList(((await r.json()) as { positions: Position[] }).positions);
      setFailed(false);
    } catch { setFailed(true); }
  }, []);
  useEffect(() => {
    load();
    const a = setInterval(load, 20_000), b = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearInterval(a); clearInterval(b); };
  }, [load]);

  async function act(pos: Position, kind: "claim" | "unlock") {
    setBusy(pos.id);
    setStatus("");
    setNote(null);
    try {
      const txs = await (kind === "claim" ? claimWithWallet : unlockWithWallet)(pos.product, setStatus);
      if (txs.length) {
        try { localStorage.removeItem(`latch.premium.${pos.productId}`); } catch { /* storage blocked */ }
        setNote({ text: kind === "claim" ? "Claimed. The payout is in your wallet." : "Unlocked. The proceeds are in your wallet.", txs });
      } else setNote({ text: kind === "claim" ? "Nothing to claim yet. The markets may still be resolving." : "Nothing to unlock." });
    } catch (e) {
      setNote({ text: (e as Error).message.split("\n")[0].slice(0, 220), error: true });
    } finally {
      await load();
      setBusy(null);
    }
  }

  const shown = (list ?? []).filter((p) => (tab === "settled") === p.product.settled);

  return (
    <>
      <div className="page space-y-4">
        <h1 className="text-4xl">My locks</h1>
        {list && !walletAddress() && <p className="card text-sm">Connect your wallet (top right) to see your locks.</p>}
        <Tabs label="Locks by state" tabs={TABS} value={tab} onChange={setTab} />
        {note && (
          <div role={note.error ? "alert" : "status"} className={`card text-sm ${note.error ? "text-danger" : ""}`}>
            <p className="break-words font-semibold">{note.text}</p>
            {note.txs && <ul className="mt-1 flex flex-wrap gap-x-4">{note.txs.map((t) => <li key={t}><TxLink hash={t} /></li>)}</ul>}
          </div>
        )}
        {failed && <p className="card text-sm" role="alert">Could not read your locks from devnet. Retrying. <button type="button" className="min-h-11 font-semibold underline" onClick={load}>Retry now</button></p>}
        {!list && !failed && <div className="card h-52 animate-pulse" aria-busy="true"><span className="sr-only">Loading your locks</span></div>}
        {list && shown.length === 0 && fares === 0 && (
          <div className="card space-y-3 text-center">
            <Vignette show={["airport", "money"]} />
            <p>{tab === "active" ? "No active locks." : "Nothing has settled yet."}</p>
            {tab === "active" && <Link href="/market" className="btn-primary">Open the market</Link>}
          </div>
        )}
        <ul className="space-y-3">{shown.map((p) => <Lock key={p.id} pos={p} now={now} busy={busy === p.id} disabled={busy !== null} status={status} onClaim={() => act(p, "claim")} onUnlock={() => act(p, "unlock")} />)}</ul>
        <FarePositions settled={tab === "settled"} onCount={setFares} />
      </div>
      <Footer />
    </>
  );
}
