// Read-only evidence for FEEDBACK.md: the program's own answer (simulation) against two off-chain estimates.
//   npx tsx keeper/accrual-check.ts        (nothing is signed or sent)
import { PublicKey } from "@solana/web3.js";
import { SWAP_FEE_BPS } from "@pm-amm/sdk";
import { estimateSwapOutput, i80f48ToNumber } from "@pm-amm/sdk/math";
import { loadProducts } from "@/lib/products";
import { accrueReserves, newConnection, readClient, simulateYesOut } from "@/lib/pmamm";
import { simPayer } from "@/lib/server";

const INPUT = 200_000; // 0.2 mUSDC, raw
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const client = readClient(newConnection()), payer = simPayer();
  const open = loadProducts().filter((p) => p.status !== "resolved" && p.expiryTs > Date.now() / 1000 + 3600);
  console.log("product | step | hours since accrual | program | SDK estimate error | corrected error");
  let rows = 0;
  for (const p of open) {
    for (const r of [p.rungs[0], p.rungs[p.rungs.length - 1]]) {
      if (rows >= 14) return;
      await sleep(700); // the public devnet RPC rate-limits
      const market = new PublicKey(r.market);
      const m = await client.fetchMarket(market);
      if (!m || m.resolved) continue;
      const now = Math.floor(Date.now() / 1000), end = m.endTs.toNumber(), last = m.lastAccrualTs.toNumber();
      const x = i80f48ToNumber(m.reserveYes), y = i80f48ToNumber(m.reserveNo);
      const lEff = i80f48ToNumber(m.lZero) * Math.sqrt(end - now);
      const net = INPUT * (1 - SWAP_FEE_BPS / 10_000);
      const a = accrueReserves(x, y, end, last, now);
      const real = await simulateYesOut(client, { market, yesMint: new PublicKey(r.yesMint), noMint: new PublicKey(r.noMint) }, INPUT, payer);
      if (!real) continue;
      const err = (v: number) => `${(((v - real) / real) * 100).toFixed(2)}%`;
      console.log(`${p.id} | ${r.index + 1} | ${((now - last) / 3600).toFixed(1)} | ${real} | ${err(estimateSwapOutput(x, y, lEff, net, "yes").output)} | ${err(estimateSwapOutput(a.reserveYes, a.reserveNo, lEff, net, "yes").output)}`);
      rows++;
    }
  }
}
main().catch((e) => (console.error((e as Error).message), process.exit(1)));
