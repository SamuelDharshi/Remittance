// Server-only: positions are reconstructed from a wallet's YES balances (PRD §7.7). Read-only.
import { PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { newConnection } from "./pmamm";
import type { Position } from "./positionTypes";
import { payoutFor, trueLoss } from "./pricing";
import { loadProducts, type LockProduct } from "./products";
import { sourceFor } from "./sources";
import { toView } from "./view";

export async function positionsFor(owner: PublicKey, products: LockProduct[] = loadProducts()): Promise<Position[]> {
  const now = Math.floor(Date.now() / 1000);
  const atas = products.flatMap((p) => p.rungs.map((r) => getAssociatedTokenAddressSync(new PublicKey(r.yesMint), owner)));
  const conn = newConnection();
  const infos: ({ data: Buffer } | null)[] = [];
  for (let i = 0; i < atas.length; i += 100) infos.push(...(await conn.getMultipleAccountsInfo(atas.slice(i, i + 100))));
  let k = 0;
  const positions: Position[] = [];
  for (const p of products) {
    const bals = p.rungs.map(() => { const a = infos[k++]; return a ? Number(a.data.readBigUInt64LE(64)) / 1e6 : 0; });
    if (!bals.some((b) => b > 0)) continue;
    // size from the first rung still held (1 YES pays $1, so YES held = that rung's USD notional)
    const i = bals.findIndex((b) => b > 0);
    const notional = bals[i] / p.rungs[i].rungNotionalPerUnit;
    const view = toView(p, now);
    const live = p.settlement?.price ?? (await sourceFor(p.corridorId).getSpot(p.corridorId).then((o) => o.price).catch(() => null));
    positions.push({
      id: p.id, productId: p.id, notional, guaranteed: notional * p.spotAtCreation, maxPayout: trueLoss(notional, p.cap), claimed: false,
      live, payoutIfNow: live == null ? null : payoutFor(live, p.rungs, notional), product: view,
    });
  }
  return positions;
}
