// The §16 gate: a SHORT-TENOR product that is bought, resolved and claimed before you submit.
//   npm run keeper:demo -- create          → create the 4h demo product (alias of keeper:create -- --demo)
//   npm run keeper:demo -- buy [productId] [deliveredAmount]
//                                          → buy a lock from a separate DEMO BUYER wallet (funded by the faucet)
//   npm run keeper:demo -- claim [productId]
//                                          → after keeper:resolve has run, claim the winnings for the demo buyer
// The demo buyer is a team wallet: list it in data/team-wallets.json so /stats never shows it as organic traffic.
import fs from "node:fs";
import path from "node:path";
import { Keypair, PublicKey } from "@solana/web3.js";
import { AnchorProvider, Wallet } from "@anchor-lang/core";
import { PmAmmClient } from "@pm-amm/sdk";
import { getCorridor } from "@/config/corridors";
import { loadProducts } from "@/lib/products";
import { buildQuote } from "@/lib/quote";
import { buyLockTx, quoteRungsLive, newConnection, PROGRAM_ID, USDC_MINT } from "@/lib/pmamm";
import { sourceFor, settlementLabel } from "@/lib/sources";
import { nowSecs, CONFIG } from "./_env";
import { execFileSync } from "node:child_process";

const FILE = path.join(__dirname, ".demo-buyer.json");
function buyer(): Keypair {
  if (fs.existsSync(FILE)) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(FILE, "utf8"))));
  const kp = Keypair.generate();
  fs.writeFileSync(FILE, JSON.stringify(Array.from(kp.secretKey)));
  return kp;
}
function client(kp: Keypair) {
  const connection = newConnection();
  return { connection, client: PmAmmClient.fromProvider(new AnchorProvider(connection, new Wallet(kp), { commitment: "confirmed" }), PROGRAM_ID, USDC_MINT) };
}

async function main() {
  const [cmd, productArg, amountArg] = process.argv.slice(2);
  if (cmd === "create") {
    execFileSync(process.execPath, [require.resolve("tsx/cli"), path.join(__dirname, "create-products.ts"), "--demo"], { stdio: "inherit" });
    return;
  }
  const kp = buyer();
  const { connection, client: c } = client(kp);
  const p = loadProducts().filter((x) => x.demo).sort((a, b) => b.createdTs - a.createdTs).find((x) => !productArg || x.id === productArg);
  if (!p) throw new Error("no demo product — run `keeper:demo -- create` first");

  if (cmd === "buy") {
    console.log("demo buyer:", kp.publicKey.toBase58(), "(add to data/team-wallets.json)");
    const f = await fetch(CONFIG.faucetUrl, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: kp.publicKey.toBase58(), role: "player" }) });
    console.log("faucet:", f.status);
    const corridor = getCorridor(p.corridorId)!;
    const spotObs = await sourceFor(p.corridorId).getSpot(p.corridorId);
    const delivered = Number(amountArg ?? corridor.minDelivered * 2);
    const notional = delivered / spotObs.price;
    const rungQuotes = await quoteRungsLive(c, p.rungs.map((r) => ({ index: r.index, market: new PublicKey(r.market), yesMint: new PublicKey(r.yesMint), noMint: new PublicKey(r.noMint), rungNotionalUsd: r.rungNotionalPerUnit * notional })), kp.publicKey);
    const q = buildQuote({ corridor, product: p, deliveredAmount: delivered, spotObs, rungQuotes, settlement: settlementLabel(p.corridorId), nowTs: nowSecs() });
    if ("error" in q) throw new Error(`${q.code}: ${q.error}`);
    console.log(`cost today $${q.costTodayUsd.toFixed(2)}  premium $${q.premiumUsd.toFixed(2)} (${(q.premiumPct * 100).toFixed(2)}%)`);
    const res = await buyLockTx(c, q.rungs.map((r) => ({ market: new PublicKey(p.rungs[r.index].market), yesMint: new PublicKey(p.rungs[r.index].yesMint), noMint: new PublicKey(p.rungs[r.index].noMint), usdcInRaw: r.usdcInRaw, minOutRaw: r.minOutRaw })));
    console.log(`bought in ${res.txCount} tx(s): ${res.signatures.join(", ")}
  measured compute units per tx: ${res.unitsConsumed.join(", ")}  ← record in the README`);
  } else if (cmd === "claim") {
    for (const r of p.rungs) {
      const m = await c.fetchMarket(new PublicKey(r.market));
      if (!m?.resolved) { console.log(`rung ${r.index}: not resolved yet`); continue; }
      try { console.log(`rung ${r.index}: claimed`, await c.send.claimWinnings(new PublicKey(r.market))); } catch (e) { console.log(`rung ${r.index}: nothing to claim (${(e as Error).message.slice(0, 80)})`); }
    }
    void connection;
  } else console.log("usage: keeper:demo -- create | buy [productId] [amount] | claim [productId]");
}
main().catch((e) => (console.error(e), process.exit(1)));
