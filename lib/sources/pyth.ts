// PythSource (PRD §5.2) — reads Pyth Hermes (REST), no client package needed.
// FX feeds are read from Pyth's production Hermes read-only while all TRADING stays on devnet (§5.6 option 1).

import { CONFIG } from "@/config";
import { getCorridor } from "@/config/corridors";
import type { Observation, PriceSource } from "./types";

type HermesParsed = { id: string; price: { price: string; conf: string; expo: number; publish_time: number } };

function toObservation(p: HermesParsed): Observation {
  const scale = 10 ** p.price.expo;
  return {
    price: Number(p.price.price) * scale,
    conf: Number(p.price.conf) * scale,
    publishTime: p.price.publish_time,
    sourceKind: "pyth",
    feedId: p.id,
    sourceName: "Pyth Network",
  };
}

async function hermes(path: string, feedId: string): Promise<Observation> {
  const url = `${CONFIG.hermesUrl}${path}?ids[]=${feedId}&parsed=true&encoding=hex`;
  const res = await fetch(url, { cache: "no-store", headers: { authorization: `Bearer ${process.env.PYTH_API_KEY}` } });
  if (!res.ok) throw new Error(`hermes ${res.status} for ${feedId}`);
  const body = (await res.json()) as { parsed?: HermesParsed[] };
  const p = body.parsed?.[0];
  if (!p) throw new Error(`hermes returned no parsed price for ${feedId}`);
  return toObservation(p);
}

function feedOf(corridorId: string): string {
  const c = getCorridor(corridorId);
  if (!c || c.settlement.kind !== "pyth") throw new Error(`${corridorId} is not a Pyth corridor`);
  return c.settlement.feedId;
}

const hasKey = (): boolean => !!process.env.PYTH_API_KEY;

/**
 * Keyless fallback. Pyth Hermes has required an API key since Aug 2026 (docs.pyth.network/price-feeds/core/upgrade),
 * so without PYTH_API_KEY we read Coinbase's public exchange-rates endpoint and SAY SO in sourceName.
 * It only serves the latest rate, so "settlement" is only valid when the keeper runs within maxLagSecs of expiry
 * (run `keeper:resolve -- --watch`); the §5.3 lag guard rejects anything later.
 */
async function coinbase(corridorId: string): Promise<Observation> {
  const c = getCorridor(corridorId);
  if (!c) throw new Error(`unknown corridor ${corridorId}`);
  const res = await fetch("https://api.coinbase.com/v2/exchange-rates?currency=USD", { cache: "no-store" });
  if (!res.ok) throw new Error(`coinbase ${res.status}`);
  const rate = Number(((await res.json()) as { data: { rates: Record<string, string> } }).data.rates[c.quote]);
  if (!(rate > 0)) throw new Error(`coinbase has no ${c.quote} rate`);
  return { price: rate, conf: rate * 0.0005, publishTime: Math.floor(Date.now() / 1000), sourceKind: "pyth", sourceName: "Coinbase exchange rates (reference fallback: PYTH_API_KEY not set)" };
}

export class PythSource implements PriceSource {
  readonly kind = "pyth" as const;
  getSpot(corridorId: string) {
    return hasKey() ? hermes("/v2/updates/price/latest", feedOf(corridorId)) : coinbase(corridorId);
  }
  /** The print published at (or the first after) `atTs`. The caller still runs the §5.3 lag guard. */
  getSettlement(corridorId: string, atTs: number) {
    return hasKey() ? hermes(`/v2/updates/price/${Math.floor(atTs)}`, feedOf(corridorId)) : coinbase(corridorId);
  }
}
