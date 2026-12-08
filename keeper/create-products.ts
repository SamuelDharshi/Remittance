// Keeper: create products (PRD §7.2).
//   npm run keeper:create                 → every enabled corridor × its tenors
//   npm run keeper:create -- --demo       → ONLY the 2–6h demo tenor on the lead corridor (resolves before you submit)
//   npm run keeper:create -- usdmxn       → one corridor
//
// For each product: spot from the corridor's source (guarded), plan the convex ladder, then create one pm-AMM market
// per rung from the KEEPER wallet — never a visitor's burner. Ladders are shared across all users.
import { PublicKey } from "@solana/web3.js";
import { byteTruncate } from "@/lib/units";
import { CORRIDORS, enabledCorridors, formatQuote } from "@/config/corridors";
import { planProduct, productId, loadProducts, saveProducts, type LockProduct } from "@/lib/products";
import { checkObservation } from "@/lib/sources/guards";
import { sourceFor } from "@/lib/sources";
import { closesAtFor } from "@/lib/pricing";
import { keeperClient, nowSecs, CONFIG } from "./_env";

async function createProduct(corridorId: string, tenorSecs: number, demo: boolean): Promise<LockProduct> {
  const seedArg = process.argv.find((a) => a.startsWith("--seed="));
  const seedBudget = seedArg ? Number(seedArg.slice(7)) : CONFIG.seedBudgetUsdc;
  // --min=N: smallest deposit per step. Thin far steps make every buy move the price a lot.
  const minArg = process.argv.find((a) => a.startsWith("--min="));
  // --replace: open a new lock even if one is fresh, and stop selling the older ones (holders keep theirs)
  const replace = process.argv.includes("--replace");
  const c = CORRIDORS.find((x) => x.id === corridorId)!;
  const { client } = keeperClient();
  const now = nowSecs();

  const obs = await sourceFor(corridorId).getSpot(corridorId);
  const verdict = checkObservation(obs, { maxLagSecs: 600 });
  if (!verdict.ok) throw new Error(`refusing to create ${corridorId}: spot rejected — ${verdict.reason}`);

  const plan = planProduct(c, obs.price, tenorSecs, now, seedBudget, minArg ? Number(minArg.slice(6)) : CONFIG.minSeedPerRung);
  console.log(`\n${corridorId} ${tenorSecs / 86400 >= 1 ? tenorSecs / 86400 + "d" : tenorSecs / 3600 + "h"}  spot ${obs.price}  cap ${(plan.cap * 100).toFixed(0)}%  ${plan.n} rungs`);

  const rungs: LockProduct["rungs"] = [];
  let expiryTs = 0;
  for (const r of plan.rungs) {
    const name = byteTruncate(`${corridorId} ${demo ? "demo" : Math.round(tenorSecs / 86400) + "d"} K=${r.strike.toFixed(4)}`, 64);
    // createMarket takes HUMAN units for depositUsdc.
    const res = await client.send.createMarket({ name, durationSecs: tenorSecs, initialPriceBps: r.seedBps, depositUsdc: r.seedUsdc });
    const marketPda = new PublicKey(res.marketPda);
    const m = await client.fetchMarket(marketPda);
    if (!m) throw new Error(`market ${res.marketPda} not found after creation`);
    expiryTs = Math.max(expiryTs, m.endTs.toNumber());
    console.log(`  rung ${r.index}  K=${r.strike.toFixed(4)}  seed ${(r.seedBps / 100).toFixed(1)}%  $${r.seedUsdc.toFixed(2)}  market ${res.marketPda}`);
    rungs.push({
      index: r.index,
      strike: r.strike,
      rungNotionalPerUnit: r.rungNotionalPerUnit,
      market: res.marketPda,
      marketId: res.marketId,
      yesMint: m.yesMint.toBase58(),
      noMint: m.noMint.toBase58(),
      seededPriceBps: r.seedBps,
      fairDigitalAtCreation: r.fairDigital,
      seedUsdc: r.seedUsdc,
    });
  }

  const product: LockProduct = {
    id: productId(corridorId, tenorSecs, now),
    corridorId,
    label: c.label,
    tenorDays: tenorSecs / 86_400,
    expiryTs, // the LATEST rung market end, so every rung can be resolved at/after it
    createdTs: now,
    spotAtCreation: obs.price,
    forwardAtCreation: plan.forward,
    spotObservation: obs,
    sigma: plan.sigma,
    rateDiff: c.rateDiff,
    cap: plan.cap,
    demo: demo || undefined,
    rungs,
    status: "open",
    closesAt: closesAtFor(expiryTs, tenorSecs, tenorSecs < 86_400 ? Math.max(900, tenorSecs * 0.1) : 86_400),
  };
  // never overwrite an existing product: someone may be holding it
  if (loadProducts().some((x) => x.id === product.id)) product.id = `${product.id}-${now}`;
  const older = loadProducts().map((x) =>
    replace && x.corridorId === corridorId && !x.demo && x.status !== "resolved" && Math.round(x.tenorDays) === Math.round(product.tenorDays) ? { ...x, closesAt: Math.min(x.closesAt, now) } : x,
  );
  saveProducts([...older, product]);
  console.log(`  → saved ${product.id}  (expires ${new Date(expiryTs * 1000).toISOString()}, min lock ${formatQuote(c, c.minDelivered)})`);
  return product;
}

async function main() {
  const args = process.argv.slice(2);
  const demo = args.includes("--demo");
  const only = args.find((a) => !a.startsWith("--"));
  const corridors = only ? enabledCorridors().filter((c) => c.id === only) : demo ? enabledCorridors().slice(0, 1) : enabledCorridors();
  if (!corridors.length) throw new Error("no matching enabled corridor");

  const existing = loadProducts();
  for (const c of corridors) {
    if (demo) {
      await createProduct(c.id, CONFIG.demoTenorSecs, true);
      continue;
    }
    const only14 = args.find((a) => a.startsWith("--tenor="));
    for (const d of only14 ? c.tenorsDays.filter((t) => t === Number(only14.slice(8))) : c.tenorsDays) {
      // skip if there's already an open product of this corridor+tenor expiring later than the tenor/2 mark (roll when it nears expiry)
      const live = existing.find((p) => p.corridorId === c.id && !p.demo && Math.round(p.tenorDays) === d && p.status !== "resolved" && p.closesAt > nowSecs() + d * 86_400 * 0.25);
      if (live && !args.includes("--replace")) {
        console.log(`${c.id} ${d}d: ${live.id} is still fresh, skipping`);
        continue;
      }
      await createProduct(c.id, d * 86_400, false);
    }
  }
}
main().catch((e) => (console.error(e), process.exit(1)));
