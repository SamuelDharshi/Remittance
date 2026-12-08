// Keeper: resolve (PRD §7.8).
//   npm run keeper:resolve                       → one pass over expired products
//   npm run keeper:resolve -- --watch            → stay running and settle each product as it expires
//   npm run keeper:resolve -- --watch <product>  → exit once that product is resolved
// For each product past expiry: fetch the settlement observation, run the §5.3 guards, and ONLY IF it passes resolve every
// rung with side = settlementSide(price, strike). Every verdict — accepted or rejected, with the reason — goes in the public log.
import { PublicKey } from "@solana/web3.js";
import { appendResolutionLog, loadProducts, saveProducts, type LockProduct, type ResolutionEntry } from "@/lib/products";
import { settlementSide } from "@/lib/pricing";
import { checkObservation } from "@/lib/sources/guards";
import { verifyAttestation, listAttestations } from "@/lib/sources/attested";
import { sourceFor } from "@/lib/sources";
import { keeperClient, nowSecs, sleep } from "./_env";

async function resolveProduct(p: LockProduct): Promise<LockProduct> {
  const { client } = keeperClient();
  const now = nowSecs();
  let obs;
  try {
    obs = await sourceFor(p.corridorId).getSettlement(p.corridorId, p.expiryTs);
  } catch (e) {
    appendResolutionLog({ ts: now, productId: p.id, corridorId: p.corridorId, accepted: false, reason: `fetch failed: ${(e as Error).message}` });
    console.log(`${p.id}: no observation yet (${(e as Error).message}) — will retry`);
    return p;
  }

  // A previously accepted print for this product is reused, so a partial pass finishes at the same price.
  if (p.settlement) obs = p.settlement;
  else {
    const attestationValid = obs.sourceKind === "attested" ? listAttestations(p.corridorId).some((a) => a.rawHash === obs!.rawHash && verifyAttestation(a, process.env.ATTESTOR_PUBKEY).ok) : undefined;
    const verdict = checkObservation(obs, { expiryTs: p.expiryTs, prevPrice: p.spotAtCreation, attestationValid, corroborated: false });
    if (!verdict.ok) {
      appendResolutionLog({ ts: now, productId: p.id, corridorId: p.corridorId, accepted: false, reason: verdict.reason, obs });
      console.log(`${p.id}: REJECTED print ${obs.price} — ${verdict.reason}`);
      return p;
    }
  }

  const log: ResolutionEntry[] = [...(p.resolutionLog ?? [])];
  for (const r of p.rungs) {
    if (log.some((e) => e.rung === r.index)) continue; // already resolved on a previous pass
    const market = new PublicKey(r.market);
    const side = settlementSide(obs.price, r.strike);
    try {
      const m = await client.fetchMarket(market);
      const tx = m?.resolved ? "already-resolved" : await client.send.resolveMarket(market, side);
      log.push({ rung: r.index, obs, side, tx });
      console.log(`${p.id} rung ${r.index}: K=${r.strike.toFixed(4)} S_T=${obs.price} → ${side}  ${tx}`);
    } catch (e) {
      console.log(`${p.id} rung ${r.index}: resolve failed, will retry — ${String((e as Error)?.message ?? e).slice(0, 160)}`);
    }
  }

  const done = log.length === p.rungs.length;
  if (done) appendResolutionLog({ ts: nowSecs(), productId: p.id, corridorId: p.corridorId, accepted: true, obs, txs: log.map((l) => l.tx) });
  return { ...p, settlement: obs, resolutionLog: log, status: done ? "resolved" : p.status };
}

/** One pass. A product whose print was already rejected as stale cannot succeed later, so --watch logs it once. */
async function pass(givenUp: Set<string>) {
  const now = nowSecs();
  const due = loadProducts().filter((p) => p.status !== "resolved" && p.expiryTs <= now && !givenUp.has(p.id));
  for (const p of due) {
    const next = await resolveProduct(p).catch((e) => (console.error(`${p.id}: ${(e as Error).message}`), p));
    if (next !== p) saveProducts(loadProducts().map((x) => (x.id === next.id ? next : x))); // re-read: never clobber new products
    if (next.status !== "resolved" && !next.settlement && now > p.expiryTs + 900) givenUp.add(p.id);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const watch = args.includes("--watch");
  const target = args.find((a) => !a.startsWith("--"));
  const givenUp = new Set<string>();
  do {
    await pass(givenUp);
    if (!watch) return;
    if (target) {
      const p = loadProducts().find((x) => x.id === target);
      if (!p) throw new Error(`unknown product ${target}`);
      if (p.status === "resolved") return;
      if (givenUp.has(target)) throw new Error(`${target}: could not be settled within 15 minutes of expiry`);
    }
    const next = loadProducts().filter((p) => p.status !== "resolved" && !givenUp.has(p.id)).map((p) => p.expiryTs);
    const wait = next.length ? Math.min(...next) - nowSecs() : 60;
    await sleep(wait > 60 ? 60_000 : Math.max(3, wait + 2) * 1000);
  } while (true);
}
main().catch((e) => (console.error(e), process.exit(1)));
