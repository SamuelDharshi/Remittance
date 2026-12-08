import { PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { flightStatus, liveFare, loadFlights } from "@/lib/flights";
import { newConnection } from "@/lib/pmamm";
import type { FlightView } from "@/lib/flightTypes";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Fare products with the current fare; `?owner=` adds what that wallet holds (`held` = USD of fare covered). */
export async function GET(req: Request) {
  const now = Math.floor(Date.now() / 1000);
  let owner: PublicKey | null = null;
  try { const o = new URL(req.url).searchParams.get("owner"); owner = o ? new PublicKey(o) : null; } catch { owner = null; }
  const conn = newConnection();
  const flights: FlightView[] = await Promise.all(
    loadFlights().map(async (p) => {
      const live = p.settlement ?? (await liveFare(p).catch(() => p.fareAtCreation));
      let held = 0;
      if (owner) {
        const infos = await conn.getMultipleAccountsInfo(p.rungs.map((r) => getAssociatedTokenAddressSync(new PublicKey(r.yesMint), owner!))).catch(() => []);
        const i = infos.findIndex((a) => a && a.data.readBigUInt64LE(64) > 0n);
        if (i >= 0) held = Number(infos[i]!.data.readBigUInt64LE(64)) / 1e6 / p.rungs[i].rungNotionalPerUnit;
      }
      return { ...p, status: flightStatus(p, now), live, held };
    }),
  );
  return Response.json({ flights: flights.filter((f) => !f.internal || f.held > 0).sort((a, b) => b.createdTs - a.createdTs) });
}
