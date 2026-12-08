// Keeper: maintain (PRD §7.3). Run hourly.
//  - accrue(market) on every open rung (permissionless dC_t accrual)
//  - claimLpResiduals, then redeemPair, so released YES+NO recycle back into USDC instead of sitting in the pool
// Re-seeding is intentionally NOT automatic: a rung whose curve price drifted from fair is left to the market
// (the load covers it); document that choice rather than burn capital chasing fair value. Rolling products is
// `npm run keeper:create` (it skips corridors whose current product is still fresh).
import { PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { loadProducts } from "@/lib/products";
import { statusAt } from "@/lib/products";
import { keeperClient, nowSecs } from "./_env";

async function bal(connection: ReturnType<typeof keeperClient>["connection"], mint: PublicKey, owner: PublicKey): Promise<number> {
  return connection.getTokenAccountBalance(getAssociatedTokenAddressSync(mint, owner)).then((b) => Number(b.value.amount)).catch(() => 0);
}

async function main() {
  const { client, connection, kp } = keeperClient();
  const now = nowSecs();
  for (const p of loadProducts().filter((x) => statusAt(x, now) !== "resolved")) {
    for (const r of p.rungs) {
      const market = new PublicKey(r.market);
      try {
        await client.send.accrue(market);
        const m = await client.fetchMarket(market);
        if (!m) continue;
        await client.send.claimLpResiduals(market).catch(() => undefined); // nothing to claim is not an error
        const yes = await bal(connection, m.yesMint, kp.publicKey);
        const no = await bal(connection, m.noMint, kp.publicKey);
        const pair = Math.min(yes, no);
        if (pair > 0) {
          await client.send.redeemPair(market, pair); // RAW units
          console.log(`${p.id} rung ${r.index}: accrued, recycled ${(pair / 1e6).toFixed(2)} pairs → USDC`);
        } else console.log(`${p.id} rung ${r.index}: accrued`);
      } catch (e) {
        console.error(`${p.id} rung ${r.index}: ${(e as Error).message}`);
      }
    }
  }
}
main().catch((e) => (console.error(e), process.exit(1)));
