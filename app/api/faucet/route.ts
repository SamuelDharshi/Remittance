import { grant } from "@/lib/funder";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { wallet?: unknown } | null;
  if (typeof body?.wallet !== "string") return Response.json({ error: "wallet required" }, { status: 400 });
  // the LAST entry is the one our proxy appended; earlier entries are whatever the client chose to send
  const ip = req.headers.get("x-forwarded-for")?.split(",").pop()?.trim() || "local";
  const r = await grant(body.wallet, ip);
  return r.ok ? Response.json(r) : Response.json({ error: r.reason }, { status: r.status });
}
