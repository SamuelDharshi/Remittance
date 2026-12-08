import { CORRIDORS } from "@/config/corridors";
import { sourceFor } from "@/lib/sources";
import { loadProducts } from "@/lib/products";
import { statusAt } from "@/lib/status";
import { capFor, corridorPremiumPct, yearsFromDays } from "@/lib/pricing";
import type { FeedRow } from "@/lib/feedTypes";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let cache: { at: number; rows: FeedRow[] } | null = null;

export async function GET() {
  if (cache && Date.now() / 1000 - cache.at < 15) return Response.json(cache);
  const now = Math.floor(Date.now() / 1000);
  const open = loadProducts().filter((p) => statusAt(p, now) === "open");
  const rows = await Promise.all(
    CORRIDORS.map(async (c): Promise<FeedRow> => {
      const obs = c.enabled ? await sourceFor(c.id).getSpot(c.id).catch(() => null) : null;
      const mine = open.filter((p) => p.corridorId === c.id).sort((a, b) => a.expiryTs - b.expiryTs);
      return {
        id: c.id, label: c.label, quote: c.quote, quoteSymbol: c.quoteSymbol, locale: c.locale, enabled: c.enabled, managed: c.managed,
        price: obs?.price ?? null, sourceName: obs?.sourceName ?? (c.settlement.kind === "pyth" ? "Pyth oracle" : c.settlement.sourceName),
        premiumPct: corridorPremiumPct(c, 14), capPct: capFor({ sigma: c.sigma, T: yearsFromDays(14), managed: c.managed }),
        products: mine.map((p) => ({ productId: p.id, expiryTs: p.expiryTs, tenorDays: p.tenorDays, demo: !!p.demo })),
      };
    }),
  );
  cache = { at: now, rows };
  return Response.json(cache);
}
