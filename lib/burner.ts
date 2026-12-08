// The app-facing wallet: the visitor's own Phantom or Solflare wallet. The site never holds a key for them.
// DEVNET ONLY. Built on lib/burnerKit.ts.
import { Connection, PublicKey, type Transaction, type VersionedTransaction } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { createWalletClient, fundBurner, getBalances, type FundResult } from "./burnerKit";
import { buyLockTx } from "./pmamm";
import { settlementSide } from "./pricing";
import { fareSide } from "./fare";
import { CONFIG } from "@/config";
import type { P } from "./view";
import type { Quote } from "./quote";

const conn = () => new Connection(CONFIG.rpcUrl, "confirmed");

// ───────────── browser extension wallet ─────────────
type Extension = {
  publicKey: { toString(): string } | null;
  connect(): Promise<unknown>;
  disconnect(): Promise<void>;
  signTransaction<T extends Transaction | VersionedTransaction>(tx: T): Promise<T>;
  signAllTransactions<T extends Transaction | VersionedTransaction>(txs: T[]): Promise<T[]>;
};
const EXT_KEY = "latch.wallet"; // address of the connected extension wallet
export const WALLET_EVENT = "latch.wallet-change";
function extension(): Extension | null {
  const w = window as unknown as { phantom?: { solana?: Extension }; solflare?: Extension };
  return w.phantom?.solana ?? w.solflare ?? null;
}
export const hasExtension = () => extension() !== null;
export const connectedAddress = () => localStorage.getItem(EXT_KEY);
export async function connectExtension(): Promise<void> {
  const w = extension();
  if (!w) throw new Error("No Phantom or Solflare wallet found in this browser.");
  await w.connect();
  if (!w.publicKey) throw new Error("The wallet did not share an address.");
  localStorage.setItem(EXT_KEY, w.publicKey.toString());
  window.dispatchEvent(new Event(WALLET_EVENT));
}
export async function disconnectExtension(): Promise<void> {
  localStorage.removeItem(EXT_KEY);
  await extension()?.disconnect().catch(() => {});
}

/** The connected wallet's address, or "" when none is connected. */
export const walletAddress = (): string => connectedAddress() ?? "";
export const balances = () => getBalances(conn(), new PublicKey(walletAddress()));

/** The connected extension as a signer. Asks to connect first if needed. */
async function session() {
  if (!connectedAddress()) await connectExtension();
  const c = conn(), address = walletAddress(), w = extension();
  if (!w) throw new Error("Your wallet extension is not available. Disconnect it in the wallet menu.");
  if (!w.publicKey) await w.connect();
  if (w.publicKey?.toString() !== address) throw new Error("Your wallet switched accounts. Disconnect and connect again.");
  const owner = new PublicKey(address);
  const client = createWalletClient(c, { publicKey: owner, signTransaction: (t) => w.signTransaction(t), signAllTransactions: (t) => w.signAllTransactions(t) });
  return { c, owner, client };
}
const step = (done: number, total: number) => (done >= total ? "Locked" : `Approve ${done + 1} of ${total} in your wallet…`);
/** The pm-AMM faucet first; if it refuses (it has a daily cap), our own small backup faucet. */
export async function requestFunds(): Promise<FundResult> {
  if (!connectedAddress()) return { funded: false, reason: "connect a wallet first" };
  const c = conn(), owner = new PublicKey(walletAddress());
  const first = await fundBurner(c, owner);
  if (first.funded) return first;
  try {
    const res = await fetch("/api/faucet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: owner.toBase58() }) });
    const j = await res.json();
    if (!res.ok) return { funded: false, reason: j.error ?? first.reason };
    return { funded: true, signature: j.signature, usdc: j.usdc, sol: j.sol };
  } catch {
    return first;
  }
}

/** Buy: fund if low, then one swap per rung (one transaction each, see lib/pmamm.ts). */
export async function buyWithWallet(p: P, q: Quote, onStatus: (s: string) => void): Promise<{ signatures: string[] }> {
  const { c, owner, client } = await session();
  onStatus("Funding your wallet…");
  let b = await getBalances(c, owner);
  let fund: FundResult | null = null;
  if (b.sol < 0.01 || b.usdc < q.premiumUsd) {
    fund = await requestFunds();
    if (fund.funded) b = await getBalances(c, owner);
  }
  if (b.usdc < q.premiumUsd || b.sol < 0.01) throw new Error(fund && !fund.funded ? `Not enough funds. Faucet: ${fund.reason}` : "Not enough funds in this wallet.");
  const res = await buyLockTx(
    client,
    q.rungs.map((r) => ({ market: new PublicKey(p.rungs[r.index].market), yesMint: new PublicKey(p.rungs[r.index].yesMint), noMint: new PublicKey(p.rungs[r.index].noMint), usdcInRaw: r.usdcInRaw, minOutRaw: r.minOutRaw })),
    (done, total) => onStatus(step(done, total)),
  );
  return { signatures: res.signatures };
}

async function yesHeld(c: Connection, owner: PublicKey, mint: string): Promise<number> {
  return c.getTokenAccountBalance(getAssociatedTokenAddressSync(new PublicKey(mint), owner)).then((x) => Number(x.value.amount)).catch(() => 0);
}

/** After settlement: claim every rung that resolved YES. */
export async function claimWithWallet(p: P, onStatus: (s: string) => void = () => {}): Promise<string[]> {
  const { c, owner, client } = await session();
  const out: string[] = [];
  for (const r of p.rungs) {
    const market = new PublicKey(r.market);
    const m = await client.fetchMarket(market);
    // the winning side is derived from the published settlement price (the market's u8 encoding is undocumented)
    if (!m?.resolved || p.settlementPrice == null || settlementSide(p.settlementPrice, r.strike) !== "yes" || (await yesHeld(c, owner, r.yesMint)) === 0) continue;
    onStatus(`Claiming step ${r.index + 1}…`);
    out.push(await client.send.claimWinnings(market));
  }
  return out;
}

/** Early exit (PRD §10.4): sell YES back at the current curve price, minus the 2% fee. May be less than you paid. */
export async function unlockWithWallet(p: P, onStatus: (s: string) => void = () => {}): Promise<string[]> {
  const { c, owner, client } = await session();
  const out: string[] = [];
  for (const r of p.rungs) {
    const raw = await yesHeld(c, owner, r.yesMint);
    if (raw === 0) continue;
    onStatus(`Unlocking step ${r.index + 1}…`);
    out.push(await client.send.swap(new PublicKey(r.market), "yesToUsdc", raw, 1));
  }
  return out;
}

// ───────────── flight fare locks ─────────────
type FareRungRef = { index: number; strike: number; market: string; yesMint: string; noMint: string };

export async function buyFareWithWallet(rungs: FareRungRef[], quote: { premiumUsd: number; rungs: { index: number; usdcInRaw: number; minOutRaw: number }[] }, onStatus: (s: string) => void): Promise<{ signatures: string[] }> {
  const { c, owner, client } = await session();
  onStatus("Funding your wallet…");
  let b = await getBalances(c, owner);
  if (b.sol < 0.01 || b.usdc < quote.premiumUsd) {
    const f = await requestFunds();
    if (f.funded) b = await getBalances(c, owner);
    if (b.sol < 0.01 || b.usdc < quote.premiumUsd) throw new Error(f.funded ? "Not enough funds in this wallet." : `Not enough funds. Faucet: ${f.reason}`);
  }
  const res = await buyLockTx(
    client,
    quote.rungs.map((q) => ({ market: new PublicKey(rungs[q.index].market), yesMint: new PublicKey(rungs[q.index].yesMint), noMint: new PublicKey(rungs[q.index].noMint), usdcInRaw: q.usdcInRaw, minOutRaw: q.minOutRaw })),
    (done, total) => onStatus(step(done, total)),
  );
  return { signatures: res.signatures };
}

/** Claim every step whose settled fare ended ABOVE the strike (the fare direction, not the rate direction). */
export async function claimFareWithWallet(rungs: FareRungRef[], settledFare: number): Promise<string[]> {
  const { c, owner, client } = await session();
  const out: string[] = [];
  for (const r of rungs) {
    if (fareSide(settledFare, r.strike) !== "yes" || (await yesHeld(c, owner, r.yesMint)) === 0) continue;
    out.push(await client.send.claimWinnings(new PublicKey(r.market)));
  }
  return out;
}
