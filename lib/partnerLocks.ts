// Server-only. In Phase A there is no lock object: a "lock" is one wallet's holding in one product,
// so its id is "<productId>.<owner>".
import { PublicKey } from "@solana/web3.js";
import { positionsFor } from "./positions";
import type { Position } from "./positionTypes";
import { loadProducts } from "./products";

export function lockView(owner: string, p: Position) {
  const c = p.product;
  return {
    id: `${p.productId}.${owner}`, owner, productId: p.productId, corridor: c.assetId, status: c.status,
    notionalUsd: p.notional, guaranteedAmount: p.guaranteed, quoteCurrency: c.quoteCcy, maxPayoutUsd: p.maxPayout,
    expiryTs: c.expiryTs, settlementPrice: c.settlementPrice, referencePrice: p.live, payoutIfSettledAtReferenceUsd: p.payoutIfNow,
    source: { kind: c.source, name: c.sourceName, evidence: "/api/resolution-log" },
  };
}

export const parseOwner = (s: string): PublicKey | null => {
  try { return new PublicKey(s); } catch { return null; }
};

export async function locksOf(owner: PublicKey, productId?: string) {
  const products = loadProducts().filter((p) => !productId || p.id === productId);
  return (await positionsFor(owner, products)).map((p) => lockView(owner.toBase58(), p));
}
