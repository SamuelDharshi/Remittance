// Server-only: what /stats and /api/stats show. Indexed figures come from `npm run keeper:index`.
import { loadProducts, loadResolutionLog, loadStatsFile, loadTeamWallets } from "./products";

export type Indexed = {
  updatedAt: number; locksSold: number; notionalUsd: number; premiumCollected: number; claimsPaid: number; lossRatio: number | null;
  wallets: { total: number; team: number; outside: number }; byCorridor: Record<string, { locks: number; premium: number; claims: number }>;
};

export function readStats() {
  const products = loadProducts();
  const log = loadResolutionLog();
  return {
    indexed: loadStatsFile() as unknown as Indexed | null,
    products: products.length,
    markets: products.reduce((a, p) => a + p.rungs.length, 0),
    rungsResolved: products.reduce((a, p) => a + (p.resolutionLog?.length ?? 0), 0),
    teamWallets: loadTeamWallets(),
    recentLog: log.slice(-20).reverse(),
    marketsList: products.flatMap((p) => p.rungs.map((r) => ({ productId: p.id, rung: r.index, strike: r.strike, market: r.market }))),
  };
}
