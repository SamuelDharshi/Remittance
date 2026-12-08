// Server-only helpers shared by the API routes.
import fs from "node:fs";
import path from "node:path";
import { PublicKey } from "@solana/web3.js";
import { getCorridor } from "@/config/corridors";
import { buildQuote, type Quote, type QuoteError } from "./quote";
import { getProduct, loadProducts, loadResolutionLog } from "./products";
import { readBook } from "./exposure";
import { loadFlights } from "./flights";
import { consecutiveRejections } from "./corridorStatus";
import { circuitBreakers } from "./risk";
import { CONFIG } from "@/config";
import { CENTRAL_BANK_EVENTS } from "@/config/calendar";
import { newConnection, quoteRungsLive, readClient } from "./pmamm";
import { sourceFor, settlementLabel } from "./sources";
import { trueLoss } from "./pricing";
import { checkObservation } from "./sources/guards";

/** Any devnet wallet holding mUSDC + SOL; used ONLY as the simulation payer so quotes are exact. Nothing is ever signed or sent. */
export function simPayer(): PublicKey {
  if (process.env.KEEPER_PUBKEY) return new PublicKey(process.env.KEEPER_PUBKEY);
  const f = path.join(process.cwd(), "data", "keeper.json");
  if (fs.existsSync(f)) return new PublicKey(JSON.parse(fs.readFileSync(f, "utf8")).pubkey);
  throw new Error("set KEEPER_PUBKEY (or run `npm run keeper:whoami`, which writes data/keeper.json)");
}

export async function quoteFor(productId: string, deliveredAmount: number): Promise<Quote | QuoteError> {
  const p = getProduct(productId);
  if (!p) return { code: "NoProduct", error: "unknown product" };
  const c = getCorridor(p.corridorId)!;
  let spotObs;
  try {
    spotObs = await sourceFor(p.corridorId).getSpot(p.corridorId);
  } catch (e) {
    return { code: "NoPrice", error: `price unavailable: ${(e as Error).message}` };
  }
  const v = checkObservation(spotObs, { maxLagSecs: 600, prevPrice: p.spotAtCreation });
  if (!v.ok) return { code: "BadPrint", error: `refusing to quote on a bad print: ${v.reason}` };

  const now = Math.floor(Date.now() / 1000);
  const connection = newConnection();
  const book = await readBook(connection, loadProducts(), simPayer(), now, loadFlights());

  // §9.5 circuit breakers: pause NEW sales on this corridor
  const rejected = consecutiveRejections(loadResolutionLog(), c.id);
  const corridorCap = book.navUsd * (c.managed ? CONFIG.limits.corridorManaged : CONFIG.limits.corridorFreeFloat);
  const tripped = circuitBreakers({
    configuredSigma: c.sigma, consecutiveRejectedPrints: rejected, corridorExposureCap: corridorCap,
    corridorExposure: book.open.filter((o) => o.corridorId === c.id).reduce((a, o) => a + trueLoss(o.notional, o.cap), 0),
    eventTimes: CENTRAL_BANK_EVENTS[c.id], nowTs: now, tenorSecs: Math.max(0, p.expiryTs - now),
  });
  if (tripped.length) return { code: "CorridorPaused", error: `new locks are paused: ${tripped.join("; ")}` };

  const notional = deliveredAmount / spotObs.price;
  const client = readClient(connection);
  const rungQuotes = await quoteRungsLive(client, p.rungs.map((r) => ({ index: r.index, market: new PublicKey(r.market), yesMint: new PublicKey(r.yesMint), noMint: new PublicKey(r.noMint), rungNotionalUsd: r.rungNotionalPerUnit * notional })), simPayer());
  return buildQuote({ corridor: c, product: p, deliveredAmount, spotObs, rungQuotes, settlement: { ...settlementLabel(p.corridorId), name: spotObs.sourceName ?? settlementLabel(p.corridorId).name }, nowTs: now, open: book.open, navUsd: book.navUsd });
}
