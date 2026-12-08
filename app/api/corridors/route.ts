import { NextResponse } from "next/server";
import { CORRIDORS } from "@/config/corridors";
import { corridorPremiumPct, capFor, sigmaFor, yearsFromDays } from "@/lib/pricing";
import { CONFIG } from "@/config";

export const runtime = "nodejs";

export function GET() {
  return NextResponse.json({
    corridors: CORRIDORS.map((c) => ({
      id: c.id, base: c.base, quote: c.quote, label: c.label, quoteSymbol: c.quoteSymbol, sigma: c.sigma, sigmaUsed: sigmaFor(c.sigma, c.managed), rateDiff: c.rateDiff, managed: c.managed, enabled: c.enabled, note: c.note ?? null,
      settlement: c.settlement.kind === "pyth" ? { kind: "pyth", name: "Pyth oracle" } : { kind: "attested", name: c.settlement.sourceName },
      tenors: c.tenorsDays.map((d) => ({ days: d, capPct: capFor({ sigma: c.sigma, T: yearsFromDays(d), managed: c.managed }), premiumPct: corridorPremiumPct(c, d) })),
      exposureCapFraction: c.managed ? CONFIG.limits.corridorManaged : CONFIG.limits.corridorFreeFloat,
    })),
  });
}
