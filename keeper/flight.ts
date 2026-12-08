// Keeper for flight fare locks.
//   tsx keeper/flight.ts create [FROM TO YYYY-MM-DD tenorDays]   (default MAA DXB, travel in 14 days, lock for 7)
//   tsx keeper/flight.ts resolve [--watch]
// Settlement is a TRUSTED OPERATOR: the keeper reads the fare again, signs and archives it, then resolves.
import fs from "node:fs";
import path from "node:path";
import { Keypair, LAMPORTS_PER_SOL, PublicKey, sendAndConfirmTransaction, SystemProgram, Transaction } from "@solana/web3.js";
import { AnchorProvider, Wallet } from "@anchor-lang/core";
import { PmAmmClient } from "@pm-amm/sdk";
import { buyLockTx, newConnection, PROGRAM_ID, quoteRungsLive, USDC_MINT } from "@/lib/pmamm";
import { byteTruncate } from "@/lib/units";
import { FARE, checkFareSettlement, fareLadder, fareSide } from "@/lib/fare";
import { seedDeposits } from "@/lib/pricing";
import { fetchFare, loadFlights, saveFlights, type FlightProduct } from "@/lib/flights";
import { archiveAttestation, signAttestation } from "@/lib/sources/attested";
import { keeperClient, nowSecs, sleep } from "./_env";

async function create(from = "MAA", to = "DXB", date?: string, tenorDays = 7) {
  // --internal: a short, shallow lock used to prove settlement end to end; hidden from visitors who don't hold it
  const internal = process.argv.includes("--internal");
  const { client, kp } = keeperClient();
  const travel = date ?? new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
  const tenor = Math.round(tenorDays * 86_400);
  const { fare, evidence } = await fetchFare(from, to, travel);
  archiveAttestation(signAttestation(kp.secretKey, { corridorId: `fare-${from}-${to}`.toLowerCase(), price: fare.price, publishTime: fare.fetchedAt, sourceName: "Google Flights via SerpApi", raw: evidence }));
  console.log(`${from}→${to} ${travel}: $${fare.price} ${fare.airline} ${fare.flights}`);
  const ladder = fareLadder(fare.price, tenor);
  // far steps need real depth: with a $2 pool a $11 buy cost $9, and depositing later exceeds the compute limit
  const seeds = seedDeposits(ladder.map((r) => r.digital), internal ? 20 : 180, internal ? 5 : 25);
  const rungs: FlightProduct["rungs"] = [];
  let expiryTs = 0;
  for (const r of ladder) {
    const res = await client.send.createMarket({ name: byteTruncate(`fare ${from}-${to} ${travel} >$${r.strike.toFixed(0)}`, 64), durationSecs: tenor, initialPriceBps: r.seedBps, depositUsdc: seeds[r.index] });
    const m = await client.fetchMarket(new PublicKey(res.marketPda));
    if (!m) throw new Error("market not found after creation");
    expiryTs = Math.max(expiryTs, m.endTs.toNumber());
    console.log(`  step ${r.index + 1}: above $${r.strike.toFixed(2)}  market ${res.marketPda}`);
    rungs.push({ index: r.index, strike: r.strike, rungNotionalPerUnit: r.rungNotionalPerUnit, market: res.marketPda, yesMint: m.yesMint.toBase58(), noMint: m.noMint.toBase58(), seedUsdc: seeds[r.index] });
  }
  const now = nowSecs();
  const product: FlightProduct = {
    id: `${from}-${to}-${travel}-${now}`.toLowerCase(), from, to, date: travel, createdTs: now, expiryTs,
    closesAt: Math.floor(expiryTs - Math.max(Math.min(86_400, tenor * 0.25), tenor * 0.1)),
    ...(internal ? { internal: true } : {}),
    fareAtCreation: fare, cap: FARE.cap, sigma: FARE.sigma, rungs, status: "open",
  };
  saveFlights([...loadFlights(), product]);
  console.log("saved", product.id, "expires", new Date(expiryTs * 1000).toISOString());
}

/** Team test purchase of `usd` of fare cover from the team buyer wallet. */
async function buy(productId: string | undefined, usd: number) {
  const buyer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(path.join(__dirname, ".demo-buyer.json"), "utf8"))));
  const connection = newConnection();
  const client = PmAmmClient.fromProvider(new AnchorProvider(connection, new Wallet(buyer), { commitment: "confirmed" }), PROGRAM_ID, USDC_MINT);
  // a buy needs rent for ten token accounts: top the team buyer up from the keeper if it has run low
  if ((await connection.getBalance(buyer.publicKey)) < 0.05 * LAMPORTS_PER_SOL) {
    const keeper = keeperClient().kp;
    await sendAndConfirmTransaction(connection, new Transaction().add(SystemProgram.transfer({ fromPubkey: keeper.publicKey, toPubkey: buyer.publicKey, lamports: 0.05 * LAMPORTS_PER_SOL })), [keeper]);
  }
  const p = loadFlights().find((x) => x.id === productId) ?? loadFlights().at(-1)!;
  const quotes = await quoteRungsLive(client, p.rungs.map((r) => ({ index: r.index, market: new PublicKey(r.market), yesMint: new PublicKey(r.yesMint), noMint: new PublicKey(r.noMint), rungNotionalUsd: r.rungNotionalPerUnit * usd })), buyer.publicKey);
  if (quotes.some((q) => !q)) throw new Error("pool too thin");
  const res = await buyLockTx(client, quotes.map((q) => { const r = p.rungs[q!.index]; return { market: new PublicKey(r.market), yesMint: new PublicKey(r.yesMint), noMint: new PublicKey(r.noMint), usdcInRaw: q!.usdcInRaw, minOutRaw: q!.minOutRaw }; }));
  console.log(`bought $${usd} of cover on ${p.id}: ${res.signatures.join(" ")}`);
}

async function resolveDue() {
  const { client, kp } = keeperClient();
  const now = nowSecs();
  for (const p of loadFlights().filter((x) => x.status !== "resolved" && x.expiryTs <= now)) {
    let fare = p.settlement;
    if (!fare) {
      const got = await fetchFare(p.from, p.to, p.date);
      const verdict = checkFareSettlement({ expiryTs: p.expiryTs, nowTs: now, fareAtCreation: p.fareAtCreation.price, fare: got.fare.price });
      if (!verdict.ok) { console.log(`${p.id}: REJECTED fare $${got.fare.price}: ${verdict.reason}`); continue; }
      archiveAttestation(signAttestation(kp.secretKey, { corridorId: `fare-${p.from}-${p.to}`.toLowerCase(), price: got.fare.price, publishTime: got.fare.fetchedAt, sourceName: "Google Flights via SerpApi", raw: got.evidence }));
      fare = got.fare;
    }
    const log = [...(p.resolutionLog ?? [])];
    for (const r of p.rungs) {
      if (log.some((l) => l.rung === r.index)) continue;
      const side = fareSide(fare.price, r.strike);
      const tx = await client.send.resolveMarket(new PublicKey(r.market), side);
      log.push({ rung: r.index, side, tx });
      console.log(`${p.id} step ${r.index + 1}: $${fare.price} vs $${r.strike.toFixed(2)} → ${side} ${tx}`);
    }
    const done: FlightProduct = { ...p, settlement: fare, resolutionLog: log, status: log.length === p.rungs.length ? "resolved" : "open" };
    saveFlights(loadFlights().map((x) => (x.id === p.id ? done : x)));
  }
}

async function main() {
  const [cmd, ...a] = process.argv.slice(2);
  const args = a.filter((x) => !x.startsWith("--"));
  if (cmd === "create") return create(args[0], args[1], args[2], args[3] ? Number(args[3]) : undefined);
  if (cmd === "buy") return buy(args[0], args[1] ? Number(args[1]) : 20);
  if (cmd === "resolve") {
    do { await resolveDue().catch((e) => console.error((e as Error).message)); if (a.includes("--watch")) await sleep(60_000); } while (a.includes("--watch"));
    return;
  }
  console.log("usage: keeper/flight.ts create [FROM TO DATE tenorDays] | resolve [--watch]");
}
main().catch((e) => (console.error(e), process.exit(1)));
