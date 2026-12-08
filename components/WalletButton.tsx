"use client";
// Connects the visitor's own Phantom or Solflare wallet (devnet).
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, Coins, ExternalLink, LogOut, PlugZap, Wallet } from "lucide-react";
import { balances, connectExtension, disconnectExtension, hasExtension, requestFunds, WALLET_EVENT, walletAddress } from "@/lib/burner";
import { solscanAcct } from "@/lib/format";

export function WalletButton({ className = "" }: { className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const [addr, setAddr] = useState("");
  const [open, setOpen] = useState(false);
  const [bal, setBal] = useState<{ sol: number; usdc: number } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(() => { if (walletAddress()) balances().then(setBal).catch(() => setMsg("Could not read balances. Devnet may be busy.")); }, []);
  useEffect(() => {
    const read = () => { try { setAddr(walletAddress()); } catch { /* storage blocked */ } };
    read();
    window.addEventListener(WALLET_EVENT, read);
    return () => window.removeEventListener(WALLET_EVENT, read);
  }, []);
  useEffect(() => {
    if (!open) { setMsg(null); return; }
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
    setMsg(r.funded ? "Funds added." : `Faucet: ${r.reason}`);
    setBusy(false);
    refresh();
  }
  // every page reads the address when it loads, so switching wallets reloads
  async function connect() {
    if (!hasExtension()) { setOpen(true); return; }
    try { await connectExtension(); window.location.reload(); }
    catch (e) { setOpen(true); setMsg(e instanceof Error ? e.message : "The wallet did not connect."); }
  }
  async function disconnect() {
    await disconnectExtension();
    window.location.reload();
  }

  const item = "btn-ghost w-full justify-start rounded-xl px-3 py-2 text-sm";
  const short = addr ? `${addr.slice(0, 4)}…${addr.slice(-4)}` : "";
  return (
    <div ref={root} className={`relative ${className}`}>
      <button type="button" onClick={() => (addr ? setOpen((v) => !v) : connect())} aria-expanded={open} aria-haspopup="dialog" aria-label={addr ? `Wallet ${short}` : "Connect wallet"} className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-xl bg-ink px-3 text-xs font-semibold text-surface">
        <Wallet size={15} aria-hidden />
        {addr ? <><span className="mono max-sm:hidden">{short}</span><ChevronDown size={13} aria-hidden /></> : <span>Connect<span className="max-sm:hidden"> wallet</span></span>}
      </button>
      {open && (
        <div role="dialog" aria-label="Wallet" className="absolute right-0 top-full z-[70] mt-2 w-[min(18rem,calc(100vw-2rem))] space-y-2 rounded-xl border border-ink/10 bg-surface p-4 text-left font-sans text-sm font-normal text-ink shadow-2xl">
          {addr ? (
            <>
              <div className="label">Your wallet</div>
              <a className="mono inline-flex min-h-11 items-center gap-1.5 text-xs underline underline-offset-2" target="_blank" rel="noreferrer" href={solscanAcct(addr)}>{addr.slice(0, 8)}…{addr.slice(-8)} <ExternalLink size={12} aria-hidden /><span className="sr-only">on Solscan devnet</span></a>
              <dl className="grid grid-cols-2 gap-2">
                {([["SOL", bal?.sol.toFixed(3)], ["mUSDC", bal?.usdc.toFixed(2)]] as const).map(([k, v]) => <div key={k} className="rounded-xl bg-white/70 p-2"><dt className="text-xs text-muted">{k}</dt><dd className="mono font-bold">{v ?? "…"}</dd></div>)}
              </dl>
              <button type="button" disabled={busy} onClick={funds} className={item}><Coins size={15} aria-hidden />Add test funds</button>
              <button type="button" onClick={disconnect} className={item}><LogOut size={15} aria-hidden />Disconnect</button>
            </>
          ) : (
            <>
              <p>No Phantom or Solflare wallet was found. Install one, switch it to Solana devnet, then reload.</p>
              <a className={item} target="_blank" rel="noreferrer" href="https://phantom.com/download"><PlugZap size={15} aria-hidden />Get Phantom</a>
            </>
          )}
          {msg && <p role="status" className="break-words rounded-lg bg-white/70 p-2 text-xs">{msg}</p>}
          <p className="text-xs text-muted">Solana devnet only. Never send real funds here.</p>
        </div>
      )}
    </div>
  );
}
