import { PublicKey } from "@solana/web3.js";
import { z } from "zod";
import { CONFIG } from "@/config";
import { farePayoutTable } from "@/lib/fare";
import { flightStatus, liveFare, loadFlights } from "@/lib/flights";
import { newConnection, quoteRungsLive, readClient } from "@/lib/pmamm";
import { simPayer } from "@/lib/server";
import { readBook } from "@/lib/exposure";
import { loadProducts } from "@/lib/products";
import { checkNewLock } from "@/lib/risk";
import { lossFraction } from "@/lib/pricing";
import type { FlightQuote } from "@/lib/flightTypes";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ productId: z.string(), travellers: z.number().int().min(1).max(4) });
const fail = (error: string, status = 422) => Response.json({ error }, { status });

export async function POST(req: Request) {
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) return fail("expected { productId, travellers 1-4 }", 400);
  const p = loadFlights().find((x) => x.id === b.data.productId);
  if (!p) return fail("unknown flight lock", 404);
  if (flightStatus(p, Math.floor(Date.now() / 1000)) !== "open") return fail("this lock is no longer on sale");
  try {
    const fare = (await liveFare(p)).price;
    // strikes were fixed when the product was created: don't sell once the fare has already moved far from them
    if (Math.abs(fare / p.fareAtCreation.price - 1) > p.cap / p.rungs.length) return fail("the fare has moved too far since this lock was opened");
    const notional = fare * b.data.travellers;
    if (notional > 1000) return fail("this lock covers up to $1,000 of fares");
    // the same §9.4 limits as currency locks; a fare is operator-settled, so it takes the tighter ("managed") cap
    const now = Math.floor(Date.now() / 1000);
    const book = await readBook(newConnection(), loadProducts(), simPayer(), now, loadFlights());
    // checkNewLock measures exposure as notional·lossFraction(cap); convert so that equals this lock's maximum payout
    const limit = checkNewLock({
      lock: { corridorId: `fare-${p.from}-${p.to}`.toLowerCase(), managed: true, notional: (notional * p.cap) / lossFraction(p.cap), cap: p.cap, expiryTs: p.expiryTs, createdTs: now },
      open: book.open, navUsd: book.navUsd, nowTs: now,
    });
    if (!limit.ok) return fail(`new locks are paused: ${limit.reason}`);
    const quotes = await quoteRungsLive(readClient(newConnection()), p.rungs.map((r) => ({ index: r.index, market: new PublicKey(r.market), yesMint: new PublicKey(r.yesMint), noMint: new PublicKey(r.noMint), rungNotionalUsd: r.rungNotionalPerUnit * notional })), simPayer());
    if (quotes.some((q) => !q)) return fail("the pool is too thin for this size, try fewer travellers");
    const premiumUsd = quotes.reduce((a, q) => a + q!.usdcIn, 0);
    if (premiumUsd > notional * CONFIG.maxPremiumPct) return fail("the price is above the 15% ceiling right now");
    const quote: FlightQuote = {
      productId: p.id, travellers: b.data.travellers, fare, notional, premiumUsd, maxPayout: notional * p.cap,
      rungs: quotes.map((q) => ({ index: q!.index, usdcInRaw: q!.usdcInRaw, minOutRaw: q!.minOutRaw })),
      payoutTable: farePayoutTable(fare, p.rungs, notional, p.cap),
    };
    return Response.json(quote);
  } catch (e) {
    return fail(`quote unavailable: ${(e as Error).message.slice(0, 160)}`, 502);
  }
}
