// Indexer (PRD §13): scan the rung markets' transactions and write data/stats.json.
// Locks sold = non-keeper wallets that swapped USDC→YES; premium = their USDC outflow in that tx;
// claims = their USDC INFLOW in non-swap pm-AMM txs. Loss ratio = claims / premiums — the number that tells you if pricing works.
import { PublicKey } from "@solana/web3.js";
import { loadProducts, loadTeamWallets, saveStatsFile, loadResolutionLog } from "@/lib/products";
import { USDC_MINT, PROGRAM_ID } from "@/lib/pmamm";
import { keeperClient } from "./_env";

async function main() {
  const { connection, kp } = keeperClient();
  const team = new Set([kp.publicKey.toBase58(), ...loadTeamWallets()]);
  const products = loadProducts();
  const seen = new Set<string>();
  const wallets = new Map<string, { team: boolean; premium: number; claims: number; locks: number }>();
  let locks = 0, premium = 0, claims = 0, notionalUsd = 0;
  const byCorridor: Record<string, { locks: number; premium: number; claims: number }> = {};

  for (const p of products) {
    const rung0 = p.rungs[0];
    for (const r of p.rungs) {
      const sigs = await connection.getSignaturesForAddress(new PublicKey(r.market), { limit: 200 }).catch(() => []);
      for (const s of sigs) {
        if (seen.has(s.signature) || s.err) continue;
        seen.add(s.signature);
        const tx = await connection.getParsedTransaction(s.signature, { maxSupportedTransactionVersion: 0, commitment: "confirmed" }).catch(() => null);
        if (!tx?.meta) continue;
        const signer = tx.transaction.message.accountKeys.find((k) => k.signer)?.pubkey.toBase58();
        if (!signer || signer === kp.publicKey.toBase58()) continue;
        if (!tx.transaction.message.instructions.some((i) => "programId" in i && i.programId.equals(PROGRAM_ID))) continue;
        const usdc = (arr: typeof tx.meta.preTokenBalances) => Number((arr ?? []).find((b) => b.owner === signer && b.mint === USDC_MINT.toBase58())?.uiTokenAmount.uiAmount ?? 0);
        const delta = usdc(tx.meta.postTokenBalances) - usdc(tx.meta.preTokenBalances);
        const w = wallets.get(signer) ?? { team: team.has(signer), premium: 0, claims: 0, locks: 0 };
        const c = (byCorridor[p.corridorId] ??= { locks: 0, premium: 0, claims: 0 });
        if (delta < 0) {
          w.premium += -delta; premium += -delta; c.premium += -delta;
          if (r === rung0) { w.locks++; locks++; c.locks++; const y0 = (tx.meta.postTokenBalances ?? []).find((b) => b.owner === signer && b.mint === rung0.yesMint)?.uiTokenAmount.uiAmount ?? 0; notionalUsd += Number(y0) / rung0.rungNotionalPerUnit; }
        } else if (delta > 0) { w.claims += delta; claims += delta; c.claims += delta; }
        wallets.set(signer, w);
      }
    }
  }

  const list = [...wallets.entries()];
  const log = loadResolutionLog();
  saveStatsFile({
    updatedAt: Math.floor(Date.now() / 1000),
    marketsCreated: products.reduce((a, p) => a + p.rungs.length, 0),
    products: products.length,
    rungsResolved: products.reduce((a, p) => a + (p.resolutionLog?.length ?? 0), 0),
    locksSold: locks, notionalUsd, premiumCollected: premium, claimsPaid: claims,
    lossRatio: premium > 0 ? claims / premium : null,
    outstandingExposure: null,
    wallets: { total: list.length, team: list.filter(([, w]) => w.team).length, outside: list.filter(([, w]) => !w.team).length },
    byCorridor,
    printsRejected: log.filter((l) => !l.accepted).length,
    printsAccepted: log.filter((l) => l.accepted).length,
  });
  console.log(`indexed ${seen.size} txs: ${locks} locks, $${premium.toFixed(2)} premium, $${claims.toFixed(2)} claims, ${list.length} wallets`);
}
main().catch((e) => (console.error(e), process.exit(1)));
