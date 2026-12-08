"use client";
// The burner wallet: a devnet keypair kept in this browser.
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, Coins, ExternalLink, KeyRound, RefreshCw, Wallet } from "lucide-react";
import { balances, burnerAddress, exportKey, newWallet, requestFunds } from "@/lib/burner";
import { solscanAcct } from "@/lib/format";

export function WalletButton({ className = "" }: { className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const [addr, setAddr] = useState("");
  const [open, setOpen] = useState(false);
  const [bal, setBal] = useState<{ sol: number; usdc: number } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);

  const refresh = useCallback(() => balances().then(setBal).catch(() => setMsg("Could not read balances. Devnet may be busy.")), []);
  useEffect(() => { try { setAddr(burnerAddress()); } catch { /* storage blocked */ } }, []);
  useEffect(() => {
    if (!open) { setConfirmNew(false); setMsg(null); return; }
    refresh();
    const out = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", out);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", out); document.removeEventListener("keydown", esc); };
  }, [open, refresh]);

  async function funds() {
    setBusy(true);
    setMsg("Asking the faucet…");
    const r = await requestFunds();
    setMsg(r.funded ? "Test funds added." : `Faucet: ${r.reason}`);
    setBusy(false);
    refresh();
  }
  async function copy() {
    const k = exportKey();
    if (!k) return;
    try { await navigator.clipboard.writeText(k); setMsg("Secret key copied. Anyone with it controls this wallet."); }
    catch { setMsg("Copy was blocked by the browser."); }
  }
  function fresh() {
    if (!confirmNew) { setConfirmNew(true); setMsg("This forgets the current key and its locks. Copy the key first, then press again."); return; }
    newWallet();
    Object.keys(localStorage).filter((k) => k.startsWith("latch.premium.")).forEach((k) => localStorage.removeItem(k));
    window.location.reload();
  }

  if (!addr) return null;
  const item = "btn-ghost w-full justify-start rounded-xl px-3 py-2 text-sm";
  return (
    <div ref={root} className={`relative ${className}`}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="dialog" aria-label={`Wallet ${addr.slice(0, 4)}…${addr.slice(-4)}`} className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-xl bg-ink px-3 text-xs font-semibold text-surface">
        <Wallet size={15} aria-hidden /><span className="mono max-sm:hidden">{addr.slice(0, 4)}…{addr.slice(-4)}</span><ChevronDown size={13} aria-hidden />
      </button>
      {open && (
        <div role="dialog" aria-label="Wallet" className="absolute right-0 top-full z-[70] mt-2 w-[min(18rem,calc(100vw-2rem))] space-y-2 rounded-[18px] border border-ink/10 bg-surface p-4 text-left font-sans text-sm font-normal text-ink shadow-2xl">
          <div className="label">Wallet in this browser</div>
          <a className="mono inline-flex min-h-11 items-center gap-1.5 text-xs underline underline-offset-2" target="_blank" rel="noreferrer" href={solscanAcct(addr)}>{addr.slice(0, 8)}…{addr.slice(-8)} <ExternalLink size={12} aria-hidden /><span className="sr-only">on Solscan devnet</span></a>
          <dl className="grid grid-cols-2 gap-2">
            {([["SOL", bal?.sol.toFixed(3)], ["mUSDC", bal?.usdc.toFixed(2)]] as const).map(([k, v]) => <div key={k} className="rounded-xl bg-white/70 p-2"><dt className="text-xs text-muted">{k}</dt><dd className="mono font-bold">{v ?? "…"}</dd></div>)}
          </dl>
          <button type="button" disabled={busy} onClick={funds} className={item}><Coins size={15} aria-hidden />Get test funds</button>
          <button type="button" onClick={copy} className={item}><KeyRound size={15} aria-hidden />Copy secret key</button>
          <button type="button" onClick={fresh} className={`${item} ${confirmNew ? "text-danger" : ""}`}><RefreshCw size={15} aria-hidden />{confirmNew ? "Yes, make a new wallet" : "New wallet"}</button>
          {msg && <p role="status" className="break-words rounded-lg bg-white/70 p-2 text-xs">{msg}</p>}
          <p className="text-xs text-muted">Solana devnet only. Never send real funds here.</p>
        </div>
      )}
    </div>
  );
}
