// pm-AMM SDK wrapper (PRD §6). Verified against https://pm-amm-devnet.vercel.app/llms.txt — see docs/VERIFIED.md.
// Units: send.swap / send.redeemPair take RAW 6-dp ints; every other send.* takes HUMAN numbers. toRaw()/toHuman() at every boundary.

import { ComputeBudgetProgram, Connection, PublicKey, Transaction, type TransactionInstruction } from "@solana/web3.js";
import { createAssociatedTokenAddressInstructionIdempotent } from "./ata";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { PmAmmClient, SWAP_FEE_BPS, type MarketAccount } from "@pm-amm/sdk";
import { estimateSwapOutput, i80f48ToNumber, priceFromReserves } from "@pm-amm/sdk/math";
import { CONFIG } from "@/config";
import { toRaw } from "./units";

export const PROGRAM_ID = new PublicKey(CONFIG.pmAmmProgramId);
export const USDC_MINT = new PublicKey(CONFIG.usdcMint);

export const readClient = (connection: Connection): PmAmmClient => PmAmmClient.readOnly(connection, PROGRAM_ID, USDC_MINT);
export const newConnection = (): Connection => new Connection(CONFIG.rpcUrl, "confirmed");

/**
 * The pm-AMM pool shrinks with √(time left), but the account stores reserves as of `lastAccrualTs`. Pairing those stored
 * reserves with today's L_eff misprices swaps (see FEEDBACK.md). This rolls the reserves forward to `nowSecs`.
 */
export function accrueReserves(reserveYes: number, reserveNo: number, endTs: number, lastAccrualTs: number, nowSecs: number): { reserveYes: number; reserveNo: number } {
  const then = endTs - lastAccrualTs;
  const k = lastAccrualTs > 0 && then > 0 ? Math.min(1, Math.sqrt(Math.max(endTs - nowSecs, 0) / then)) : 1;
  return { reserveYes: reserveYes * k, reserveNo: reserveNo * k };
}

/** Live curve state of one rung market. */
export type CurveState = { price: number; lEff: number; reserveYes: number; reserveNo: number; resolved: boolean; endTs: number };

export function curveOf(m: MarketAccount, nowSecs = Math.floor(Date.now() / 1000)): CurveState {
  const endTs = m.endTs.toNumber();
  // §6.3  L_eff = L_0 · √(T − t);   floor the remaining time at 1s so a just-expired market doesn't divide by zero
  const lEff = i80f48ToNumber(m.lZero) * Math.sqrt(Math.max(endTs - nowSecs, 1));
  const { reserveYes, reserveNo } = accrueReserves(i80f48ToNumber(m.reserveYes), i80f48ToNumber(m.reserveNo), endTs, m.lastAccrualTs?.toNumber() ?? 0, nowSecs);
  return { price: priceFromReserves(reserveYes, reserveNo, lEff), lEff, reserveYes, reserveNo, resolved: m.resolved, endTs };
}

export type RungQuote = { index: number; curvePrice: number; usdcIn: number; usdcInRaw: number; minOutRaw: number; expectedYesRaw: number };

/** YES (raw) received for `usdcInRaw` of USDC: the 2% fee comes off the USDC leg BEFORE the curve (§6.2 trap 2). */
export function yesOut(curve: CurveState, usdcInRaw: number): number {
  return estimateSwapOutput(curve.reserveYes, curve.reserveNo, curve.lEff, usdcInRaw * (1 - SWAP_FEE_BPS / 10_000), "yes").output;
}

/**
 * The USDC input (raw) that buys `targetYesRaw` YES, by bisection on the (monotone) swap-output function.
 * §7.5's `rungNotional · curvePrice` is only the marginal price: it ignores the 2% fee and price impact,
 * so it would deliver slightly LESS YES than the rung notional the ladder was sized for. We solve instead.
 * Returns null when the pool cannot deliver the target at any sane price (input would exceed the target itself).
 */
export function solveUsdcIn(curve: CurveState, targetYesRaw: number): number | null {
  if (targetYesRaw <= 0) return 0;
  let lo = 0;
  let hi = targetYesRaw; // 1 USDC buys at most 1 YES, so more than `target` USDC in is never rational
  if (yesOut(curve, hi) < targetYesRaw) return null;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (yesOut(curve, mid) >= targetYesRaw) hi = mid;
    else lo = mid;
  }
  return Math.ceil(hi);
}

/**
 * Quote one rung: the user pays what the POOL quotes, not fair value, sized so that the YES received equals the
 * rung notional. minOut = target · (1 − slippage).
 */
export function quoteRung(curve: CurveState, rungNotionalUsd: number, index: number, slippage = CONFIG.slippage): RungQuote | null {
  const targetYesRaw = toRaw(rungNotionalUsd);
  const usdcInRaw = solveUsdcIn(curve, targetYesRaw);
  if (usdcInRaw === null) return null;
  return { index, curvePrice: curve.price, usdcIn: usdcInRaw / 1e6, usdcInRaw, expectedYesRaw: targetYesRaw, minOutRaw: Math.floor(targetYesRaw * (1 - slippage)) };
}

// ───────────── simulation-based quoting ─────────────
// estimateSwapOutput on the STORED reserves can be off by 2×+ because pm-AMM accrues over time (FEEDBACK.md).
// curveOf now corrects for that, but quotes still come from the program itself: simulate and read the YES balance delta.

export type RungRef = { market: PublicKey; yesMint: PublicKey; noMint: PublicKey };

const tokenAmount = (data: Buffer): number => Number(data.readBigUInt64LE(64));

let hashCache: { at: number; value: string } | null = null;
async function recentBlockhash(conn: Connection): Promise<string> {
  if (!hashCache || Date.now() - hashCache.at > 20_000) hashCache = { at: Date.now(), value: (await conn.getLatestBlockhash()).blockhash };
  return hashCache.value;
}

/** Exact YES (raw) the program would deliver for `usdcInRaw`, via simulation signed-for by `payer` (needs USDC + SOL; nothing is sent). */
export async function simulateYesOut(client: PmAmmClient, r: RungRef, usdcInRaw: number, payer: PublicKey, preBalance?: number): Promise<number | null> {
  const conn = client.connection;
  const yesAta = getAssociatedTokenAddressSync(r.yesMint, payer);
  const tx = new Transaction().add(
    ComputeBudgetProgram.setComputeUnitLimit({ units: CONFIG.computeUnitLimit }),
    createAssociatedTokenAddressInstructionIdempotent(payer, payer, r.yesMint),
    createAssociatedTokenAddressInstructionIdempotent(payer, payer, r.noMint),
    await client.ix.swap({ signer: payer, market: r.market, direction: "usdcToYes", amountIn: usdcInRaw, minOutput: 0 }),
  );
  tx.feePayer = payer;
  tx.recentBlockhash = await recentBlockhash(conn);
  const [pre, sim] = await Promise.all([
    preBalance ?? conn.getTokenAccountBalance(yesAta).then((b) => Number(b.value.amount)).catch(() => 0),
    conn.simulateTransaction(tx, undefined, [yesAta]),
  ]);
  const acc = sim.value.accounts?.[0];
  if (sim.value.err || !acc) return null;
  return tokenAmount(Buffer.from(acc.data[0], "base64")) - pre;
}

/**
 * Find the USDC input that buys `targetYesRaw`, by simulating the swap and rescaling (output is ~linear for these small
 * trades; a few iterations converge). Seeded from the marginal price. Returns null if the pool can't deliver.
 */
export async function solveBySimulation(client: PmAmmClient, r: RungRef, targetYesRaw: number, curvePrice: number, payer: PublicKey, iters = 7): Promise<{ usdcInRaw: number; outRaw: number } | null> {
  let input = Math.max(1, Math.ceil((targetYesRaw * curvePrice) / (1 - SWAP_FEE_BPS / 10_000)));
  let lo: { i: number; o: number } | null = null; // largest input that still under-delivers
  let hi: { i: number; o: number } | null = null; // smallest input that delivers ≥ target
  const pre = await client.connection.getTokenAccountBalance(getAssociatedTokenAddressSync(r.yesMint, payer)).then((b) => Number(b.value.amount)).catch(() => 0);
  for (let n = 0; n < iters; n++) {
    if (n > 0) await new Promise((res) => setTimeout(res, 150)); // be gentle with the public devnet RPC
    const out = await simulateYesOut(client, r, input, payer, pre);
    if (out === null || out <= 0) {
      if (hi) break;
      input = Math.ceil(input * 1.5); // swap rejected or dust: try a bigger trade
      continue;
    }
    if (out >= targetYesRaw) { if (!hi || input < hi.i) hi = { i: input, o: out }; }
    else if (!lo || input > lo.i) lo = { i: input, o: out };
    if (hi && (hi.o - targetYesRaw) / targetYesRaw < 0.01) break; // within 1% over target: good enough, and far fewer RPC calls
    const aim = targetYesRaw * 1.004;
    // Output is concave in input (price impact). With a bracket, interpolate; without one, over-scale to jump across.
    input = lo && hi ? Math.ceil(lo.i + ((hi.i - lo.i) * (aim - lo.o)) / (hi.o - lo.o)) : Math.ceil(input * (aim / out) * (out >= targetYesRaw ? 1 : 1.15));
    if (hi && lo && (input <= lo.i || input >= hi.i)) break;
  }
  return hi ? { usdcInRaw: hi.i, outRaw: hi.o } : null;
}

/** Quote all rungs of a product against the live program state. Null entries mean "pool too thin". */
export async function quoteRungsLive(client: PmAmmClient, rungs: (RungRef & { rungNotionalUsd: number; index: number })[], payer: PublicKey, slippage = CONFIG.slippage): Promise<(RungQuote | null)[]> {
  // Sequential on purpose: the public devnet RPC rate-limits bursts of simulations.
  const out: (RungQuote | null)[] = [];
  for (const r of rungs) {
    const m = await client.fetchMarket(r.market);
    if (!m) { out.push(null); continue; }
    const curve = curveOf(m);
    const target = toRaw(r.rungNotionalUsd);
    const sol = await solveBySimulation(client, r, target, curve.price, payer);
    out.push(sol ? { index: r.index, curvePrice: curve.price, usdcIn: sol.usdcInRaw / 1e6, usdcInRaw: sol.usdcInRaw, expectedYesRaw: sol.outRaw, minOutRaw: Math.floor(target * (1 - slippage)) } : null);
  }
  return out;
}

export type BuyResult = { signatures: string[]; unitsConsumed: (number | null)[]; txCount: number };
export type BuyRung = { market: PublicKey; yesMint: PublicKey; noMint: PublicKey; usdcInRaw: number; minOutRaw: number };

const MAX_TX_BYTES = 1232;
/** MEASURED on devnet: one pm-AMM swap costs ~580–720k CU, (up to ~720k observed), so two do NOT reliably fit under the 1.4M per-transaction ceiling: one swap per tx. */
export const MAX_SWAPS_PER_TX = 1;

/** Does this instruction set fit in one legacy transaction? (Measured, not guessed: 4 swaps + ATAs is ~1.4KB.) */
function fits(ixs: TransactionInstruction[], payer: PublicKey): boolean {
  const tx = new Transaction().add(...ixs);
  tx.feePayer = payer;
  tx.recentBlockhash = "11111111111111111111111111111111";
  try {
    return tx.serialize({ requireAllSignatures: false, verifySignatures: false }).length <= MAX_TX_BYTES;
  } catch {
    return false;
  }
}

/** Greedy split: as few transactions as possible, in rung order, each one fitting the packet limit. */
export async function planBuyChunks(client: PmAmmClient, rungs: BuyRung[]): Promise<TransactionInstruction[][]> {
  const signer = client.walletPubkey();
  const head = ComputeBudgetProgram.setComputeUnitLimit({ units: CONFIG.computeUnitLimit });
  const chunks: TransactionInstruction[][] = [];
  let cur: BuyRung[] = [];
  const build = async (rs: BuyRung[]) => {
    // swap requires BOTH the user's YES and NO token accounts to exist (AccountNotInitialized 3012 on user_no otherwise)
    const ixs = [head, ...rs.flatMap((r) => [createAssociatedTokenAddressInstructionIdempotent(signer, signer, r.yesMint), createAssociatedTokenAddressInstructionIdempotent(signer, signer, r.noMint)])];
    for (const r of rs) ixs.push(await client.ix.swap({ signer, market: r.market, direction: "usdcToYes", amountIn: r.usdcInRaw, minOutput: r.minOutRaw }));
    return ixs;
  };
  for (const r of rungs) {
    const trial = await build([...cur, r]);
    if (cur.length && (cur.length >= MAX_SWAPS_PER_TX || !fits(trial, signer))) {
      chunks.push(await build(cur));
      cur = [r];
    } else cur = [...cur, r];
  }
  if (cur.length) chunks.push(await build(cur));
  return chunks;
}

/**
 * Buy a lock (§7.6): compute budget + one swap(usdcToYes) per rung, SIMULATED FIRST, in as few transactions as fit.
 * `ix.*` adds neither the CU budget nor ATAs, so both are composed here. A 4-rung buy measured ~1.4KB → two transactions
 * (the PRD's §6.2 trap-3 fallback), so the UI shows "1 of N". Rungs are independent: if tx 2 fails the user holds a
 * partial (lower-cap) lock, never a wrong one.
 */
export async function buyLockTx(client: PmAmmClient, rungs: BuyRung[], onProgress?: (done: number, total: number) => void): Promise<BuyResult> {
  const provider = client.requireProvider();
  const signer = client.walletPubkey();
  const chunks = await planBuyChunks(client, rungs);
  const signatures: string[] = [];
  const unitsConsumed: (number | null)[] = [];
  onProgress?.(0, chunks.length);
  for (const ixs of chunks) {
    const tx = new Transaction().add(...ixs);
    tx.feePayer = signer;
    tx.recentBlockhash = (await provider.connection.getLatestBlockhash()).blockhash;
    const sim = await provider.connection.simulateTransaction(tx);
    if (sim.value.err) throw new Error(`simulation failed: ${JSON.stringify(sim.value.err)} ${(sim.value.logs ?? []).slice(-6).join(" | ")}`);
    unitsConsumed.push(sim.value.unitsConsumed ?? null);
    signatures.push(await provider.sendAndConfirm(tx, []));
    onProgress?.(signatures.length, chunks.length);
  }
  return { signatures, unitsConsumed, txCount: chunks.length };
}

/** Non-throwing wrapper used by the UI to fetch every rung market in one RPC. */
export async function fetchMarkets(client: PmAmmClient, markets: string[]): Promise<(MarketAccount | null)[]> {
  return Promise.all(markets.map((m) => client.fetchMarket(new PublicKey(m)).catch(() => null)));
}
