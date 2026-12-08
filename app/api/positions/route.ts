import { PublicKey } from "@solana/web3.js";
import { positionsFor } from "@/lib/positions";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  let owner: PublicKey;
  try { owner = new PublicKey(new URL(req.url).searchParams.get("owner") ?? ""); } catch { return Response.json({ error: "owner required" }, { status: 400 }); }
  try {
    return Response.json({ positions: await positionsFor(owner) });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}
