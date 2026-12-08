// The app-facing wallet: a devnet burner keypair in localStorage, funded by the pm-AMM faucet (PRD §6.5).
// DEVNET ONLY. Built on the pm-AMM burner kit (lib/burnerKit.ts).
import { Connection, PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { createBurnerClient, exportBurner, fundBurner, getBalances, importBurner, loadOrCreateBurner, resetBurner, type FundResult } from "./burnerKit";
import { buyLockTx } from "./pmamm";
import { settlementSide } from "./pricing";
import { fareSide } from "./fare";
import { CONFIG } from "@/config";
import type { P } from "./view";
import type { Quote } from "./quote";

const KEY = "latch-burner";
const conn = () => new Connection(CONFIG.rpcUrl, "confirmed");
const keypair = () => loadOrCreateBurner(KEY);

export const burnerAddress = (): string => keypair().publicKey.toBase58();
export const exportKey = () => exportBurner(KEY);
export const importKey = (secret: string) => importBurner(secret, KEY);
export const newWallet = () => resetBurner(KEY);
export const balances = () => getBalances(conn(), keypair().publicKey);
/** The pm-AMM faucet first; if it refuses (it has a daily cap), our own small backup faucet. */
export async function requestFunds(): Promise<FundResult> {
  const c = conn(), kp = keypair();
  const first = await fundBurner(c, kp.publicKey);
  if (first.funded) return first;
  try {
    const res = await fetch("/api/faucet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: kp.publicKey.toBase58() }) });
    const j = await res.json();
    if (!res.ok) return { funded: false, reason: j.error ?? first.reason };
    return { funded: true, signature: j.signature, usdc: j.usdc, sol: j.sol };
  } catch {
    return first;
  }
}

/** Buy: fund if low, then one swap per rung (one transaction each, see lib/pmamm.ts). */
export async function buyWithBurner(p: P, q: Quote, onStatus: (s: string) => void): Promise<{ signatures: string[] }> {
  const c = conn(), kp = keypair();
  onStatus("Funding your wallet…");
  let b = await getBalances(c, kp.publicKey);
  let fund: FundResult | null = null;
  if (b.sol < 0.01 || b.usdc < q.premiumUsd) {
    fund = await requestFunds();
    if (fund.funded) b = await getBalances(c, kp.publicKey);
  }
  if (b.usdc < q.premiumUsd || b.sol < 0.01) throw new Error(fund && !fund.funded ? `Not enough funds. Faucet: ${fund.reason}` : "Not enough funds in this wallet.");
  const res = await buyLockTx(
    createBurnerClient(c, kp),
    q.rungs.map((r) => ({ market: new PublicKey(p.rungs[r.index].market), yesMint: new PublicKey(p.rungs[r.index].yesMint), noMint: new PublicKey(p.rungs[r.index].noMint), usdcInRaw: r.usdcInRaw, minOutRaw: r.minOutRaw })),
    (done, total) => onStatus(done < total ? `Confirming ${done + 1} of ${total}…` : "Locked"),
  );
  return { signatures: res.signatures };
}

async function yesHeld(c: Connection, owner: PublicKey, mint: string): Promise<number> {
  return c.getTokenAccountBalance(getAssociatedTokenAddressSync(new PublicKey(mint), owner)).then((x) => Number(x.value.amount)).catch(() => 0);
}

/** After settlement: claim every rung that resolved YES. */
export async function claimWithBurner(p: P, onStatus: (s: string) => void = () => {}): Promise<string[]> {
  const c = conn(), kp = keypair(), client = createBurnerClient(c, kp);
  const out: string[] = [];
  for (const r of p.rungs) {
    const market = new PublicKey(r.market);
    const m = await client.fetchMarket(market);
    // the winning side is derived from the published settlement price (the market's u8 encoding is undocumented)
    if (!m?.resolved || p.settlementPrice == null || settlementSide(p.settlementPrice, r.strike) !== "yes" || (await yesHeld(c, kp.publicKey, r.yesMint)) === 0) continue;
    onStatus(`Claiming step ${r.index + 1}…`);
    out.push(await client.send.claimWinnings(market));
  }
  return out;
}

/** Early exit (PRD §10.4): sell YES back at the current curve price, minus the 2% fee. May be less than you paid. */
export async function unlockWithBurner(p: P, onStatus: (s: string) => void = () => {}): Promise<string[]> {
  const c = conn(), kp = keypair(), client = createBurnerClient(c, kp);
  const out: string[] = [];
  for (const r of p.rungs) {
    const raw = await yesHeld(c, kp.publicKey, r.yesMint);
    if (raw === 0) continue;
    onStatus(`Unlocking step ${r.index + 1}…`);
    out.push(await client.send.swap(new PublicKey(r.market), "yesToUsdc", raw, 1));
  }
  return out;
}

// ───────────── flight fare locks ─────────────
type FareRungRef = { index: number; strike: number; market: string; yesMint: string; noMint: string };

export async function buyFareWithBurner(rungs: FareRungRef[], quote: { premiumUsd: number; rungs: { index: number; usdcInRaw: number; minOutRaw: number }[] }, onStatus: (s: string) => void): Promise<{ signatures: string[] }> {
  const c = conn(), kp = keypair();
  onStatus("Funding your wallet…");
  let b = await getBalances(c, kp.publicKey);
  if (b.sol < 0.01 || b.usdc < quote.premiumUsd) {
    const f = await requestFunds();
    if (f.funded) b = await getBalances(c, kp.publicKey);
    if (b.sol < 0.01 || b.usdc < quote.premiumUsd) throw new Error(f.funded ? "Not enough funds in this wallet." : `Not enough funds. Faucet: ${f.reason}`);
  }
  const res = await buyLockTx(
    createBurnerClient(c, kp),
    quote.rungs.map((q) => ({ market: new PublicKey(rungs[q.index].market), yesMint: new PublicKey(rungs[q.index].yesMint), noMint: new PublicKey(rungs[q.index].noMint), usdcInRaw: q.usdcInRaw, minOutRaw: q.minOutRaw })),
    (done, total) => onStatus(done < total ? `Confirming ${done + 1} of ${total}…` : "Locked"),
  );
  return { signatures: res.signatures };
}

/** Claim every step whose settled fare ended ABOVE the strike (the fare direction, not the rate direction). */
export async function claimFareWithBurner(rungs: FareRungRef[], settledFare: number): Promise<string[]> {
  const c = conn(), kp = keypair(), client = createBurnerClient(c, kp);
  const out: string[] = [];
  for (const r of rungs) {
    if (fareSide(settledFare, r.strike) !== "yes" || (await yesHeld(c, kp.publicKey, r.yesMint)) === 0) continue;
    out.push(await client.send.claimWinnings(new PublicKey(r.market)));
  }
  return out;
}
