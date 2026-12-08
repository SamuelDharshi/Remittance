// §14 integration tests against Solana DEVNET. Skipped unless a flag is set:
//   REMITTANCE_DEVNET=1        read-only: reads accounts and SIMULATES swaps. Sends nothing.
//   REMITTANCE_DEVNET_WRITE=1  SENDS devnet transactions from a throwaway wallet funded by the faucet (once per hour).
// Neither touches the keeper key. Both read data/products.json and never write it.
import { describe, it, expect } from "vitest";
import { ComputeBudgetProgram, Keypair, PublicKey, Transaction } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { CONFIG } from "@/config";
import { getCorridor } from "@/config/corridors";
import { createAssociatedTokenAddressInstructionIdempotent } from "@/lib/ata";
import { buyLockTx, newConnection, readClient } from "@/lib/pmamm";
import { settlementSide } from "@/lib/pricing";
import { loadProducts } from "@/lib/products";
import { quoteFor, simPayer } from "@/lib/server";
import { statusAt } from "@/lib/status";
import { createBurnerClient, fundBurner, getBalances } from "@/lib/burnerKit";

const READ = process.env.REMITTANCE_DEVNET === "1";
const WRITE = process.env.REMITTANCE_DEVNET_WRITE === "1";
const now = () => Math.floor(Date.now() / 1000);
const openProducts = () => loadProducts().filter((p) => statusAt(p, now()) === "open").sort((a, b) => b.closesAt - a.closesAt);

describe.skipIf(!READ)("devnet, read-only", { timeout: 180_000 }, () => {
  it("every rung in data/products.json is a real market with the recorded mints", async () => {
    const client = readClient(newConnection());
    for (const p of loadProducts()) {
      for (const r of p.rungs) {
        const m = await client.fetchMarket(new PublicKey(r.market));
        expect(m, `${p.id} rung ${r.index}`).toBeTruthy();
        expect(m!.yesMint.toBase58()).toBe(r.yesMint);
        expect(m!.noMint.toBase58()).toBe(r.noMint);
        expect(m!.endTs.toNumber()).toBeLessThanOrEqual(p.expiryTs);
      }
    }
  });

  it("resolved products: chain says resolved and each logged side matches the published price", async (ctx) => {
    const resolved = loadProducts().filter((p) => p.status === "resolved");
    if (!resolved.length) return ctx.skip();
    const client = readClient(newConnection());
    for (const p of resolved) {
      expect(p.resolutionLog).toHaveLength(p.rungs.length);
      for (const e of p.resolutionLog!) {
        expect(e.side).toBe(settlementSide(p.settlement!.price, p.rungs[e.rung].strike));
        expect((await client.fetchMarket(new PublicKey(p.rungs[e.rung].market)))!.resolved).toBe(true);
      }
    }
  });

  it("a swap on each open rung simulates under the compute limit (prints the measured units)", async (ctx) => {
    const p = openProducts()[0];
    if (!p) return ctx.skip();
    const connection = newConnection();
    const client = readClient(connection);
    const payer = simPayer();
    const units: number[] = [];
    for (const r of p.rungs) {
      const tx = new Transaction().add(
        ComputeBudgetProgram.setComputeUnitLimit({ units: CONFIG.computeUnitLimit }),
        createAssociatedTokenAddressInstructionIdempotent(payer, payer, new PublicKey(r.yesMint)),
        createAssociatedTokenAddressInstructionIdempotent(payer, payer, new PublicKey(r.noMint)),
        await client.ix.swap({ signer: payer, market: new PublicKey(r.market), direction: "usdcToYes", amountIn: 100_000, minOutput: 0 }),
      );
      tx.feePayer = payer;
      tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
      const sim = await connection.simulateTransaction(tx); // never sent, never signed
      expect(sim.value.err, (sim.value.logs ?? []).slice(-5).join("\n")).toBeNull();
      units.push(sim.value.unitsConsumed!);
    }
    console.log(`${p.id}: compute units per rung ${units.join(", ")}`);
    expect(Math.max(...units)).toBeLessThanOrEqual(CONFIG.computeUnitLimit);
  });

  it("the server quote for an open product is coherent, or refuses with a code", async (ctx) => {
    const p = openProducts()[0];
    if (!p) return ctx.skip();
    const amount = getCorridor(p.corridorId)!.minDelivered;
    const q = await quoteFor(p.id, amount);
    if ("error" in q) {
      console.log(`quote refused: ${q.code}: ${q.error}`);
      expect(q.code).toBeTruthy();
      return;
    }
    expect(q.costTodayUsd * q.spot).toBeCloseTo(amount, 6);
    expect(q.rungs).toHaveLength(p.rungs.length);
    expect(q.premiumUsd).toBeGreaterThan(0);
    expect(q.premiumPct).toBeLessThanOrEqual(CONFIG.maxPremiumPct);
  });
});

// NEVER RUN as of 2026-12-08: written and type-checked only. It needs an open product and a faucet claim.
describe.skipIf(!WRITE)("devnet, sends transactions", { timeout: 300_000 }, () => {
  it("buy, hold the quoted YES, then unlock for a sane amount", async () => {
    const p = openProducts()[0];
    expect(p, "needs an open product").toBeTruthy();
    const connection = newConnection();
    const kp = Keypair.generate(); // throwaway, never saved
    const fund = await fundBurner(connection, kp.publicKey);
    expect(fund.funded, "reason" in fund ? fund.reason : "").toBe(true);
    const client = createBurnerClient(connection, kp);
    const q = await quoteFor(p.id, getCorridor(p.corridorId)!.minDelivered);
    if ("error" in q) throw new Error(`${q.code}: ${q.error}`);
    const bought = await buyLockTx(client, q.rungs.map((r) => ({ market: new PublicKey(p.rungs[r.index].market), yesMint: new PublicKey(p.rungs[r.index].yesMint), noMint: new PublicKey(p.rungs[r.index].noMint), usdcInRaw: r.usdcInRaw, minOutRaw: r.minOutRaw })));
    console.log(`compute units per tx: ${bought.unitsConsumed.join(", ")}`);
    const held = async (mint: string) => Number((await connection.getTokenAccountBalance(getAssociatedTokenAddressSync(new PublicKey(mint), kp.publicKey))).value.amount);
    for (const r of q.rungs) expect(await held(p.rungs[r.index].yesMint)).toBeGreaterThanOrEqual(r.minOutRaw);

    const before = (await getBalances(connection, kp.publicKey)).usdc;
    for (const r of p.rungs) await client.send.swap(new PublicKey(r.market), "yesToUsdc", await held(r.yesMint), 1);
    const returned = (await getBalances(connection, kp.publicKey)).usdc - before;
    expect(returned).toBeGreaterThan(0);
    expect(returned).toBeLessThanOrEqual(q.premiumUsd * 1.05);
    for (const r of p.rungs) expect(await held(r.yesMint)).toBe(0);
  });

  it.todo("create-products builds correct ladders with seeded prices within 1 bp (needs the keeper key and SOL)");
  it.todo("a short-tenor product resolves and claims the exact expected payout (takes hours)");
});
