// Outstanding exposure read from chain (PRD §9.3). Every YES token a user holds pays $1, and the keeper holds none
// of the sold ones, so (mint supply − keeper balance) summed over rungs IS the maximum payout still owed.
import { Connection, PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { getCorridor } from "@/config/corridors";
import type { FlightProduct } from "./flights";
import { USDC_MINT } from "./pmamm";
import { lossFraction } from "./pricing";
import type { LockProduct } from "./products";
import type { OpenLock } from "./risk";
import { statusAt } from "./status";

const u64 = (a: { data: Buffer } | null, offset: number): number => (a ? Number(a.data.readBigUInt64LE(offset)) / 1e6 : 0);

export type Book = { open: OpenLock[]; navUsd: number; byProduct: Record<string, number> };

export async function readBook(conn: Connection, products: LockProduct[], keeper: PublicKey, nowTs: number, flights: FlightProduct[] = []): Promise<Book> {
  // currency locks and flight fare locks share one book: both are paid from the same capital
  const fares = flights.map((f) => ({ ...f, corridorId: `fare-${f.from}-${f.to}`.toLowerCase(), managed: true, status: f.status as LockProduct["status"] }));
  const currency = products.map((p) => ({ ...p, managed: getCorridor(p.corridorId)!.managed }));
  const live = [...currency.filter((p) => statusAt(p, nowTs) !== "resolved"), ...fares.filter((f) => f.status !== "resolved")];
  const mints = live.flatMap((p) => p.rungs.map((r) => new PublicKey(r.yesMint)));
  const keys = [...mints, ...mints.map((m) => getAssociatedTokenAddressSync(m, keeper)), getAssociatedTokenAddressSync(USDC_MINT, keeper)];
  const infos: ({ data: Buffer } | null)[] = [];
  for (let i = 0; i < keys.length; i += 100) infos.push(...(await conn.getMultipleAccountsInfo(keys.slice(i, i + 100))));

  let k = 0;
  const open: OpenLock[] = [];
  const byProduct: Record<string, number> = {};
  for (const p of live) {
    let owed = 0;
    for (let j = 0; j < p.rungs.length; j++, k++) owed += Math.max(0, u64(infos[k], 36) - u64(infos[mints.length + k], 64)); // mint supply @36, token amount @64
    byProduct[p.id] = owed;
    if (owed > 0) {
      open.push({ corridorId: p.corridorId, managed: p.managed, notional: owed / lossFraction(p.cap), cap: p.cap, expiryTs: p.expiryTs, createdTs: p.createdTs });
    }
  }
  // NAV in Phase A = the keeper's free mUSDC plus what it has seeded into unresolved ladders (carried at cost).
  const navUsd = u64(infos[infos.length - 1], 64) + live.reduce((a, p) => a + p.rungs.reduce((s: number, r: { seedUsdc: number }) => s + r.seedUsdc, 0), 0);
  return { open, navUsd, byProduct };
}
