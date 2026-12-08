import { grant } from "@/lib/funder";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { wallet?: unknown } | null;
  if (typeof body?.wallet !== "string") return Response.json({ error: "wallet required" }, { status: 400 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const r = await grant(body.wallet, ip);
  return r.ok ? Response.json(r) : Response.json({ error: r.reason }, { status: r.status });
}
