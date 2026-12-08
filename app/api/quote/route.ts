import { NextResponse } from "next/server";
import { z } from "zod";
import { quoteFor } from "@/lib/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ productId: z.string().min(1), deliveredAmount: z.number().positive().finite() });

// An exact quote simulates every step on devnet and takes several seconds. Visitors asking for the same thing share
// one calculation, and a result is reused for 20 s (inside the 30 s a quote stays valid). Errors are never cached.
const cache = new Map<string, { at: number; result: ReturnType<typeof quoteFor> }>();
function sharedQuote(productId: string, amount: number): ReturnType<typeof quoteFor> {
  const key = `${productId}:${amount}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 20_000) return hit.result;
  const result = quoteFor(productId, amount);
  const entry = { at: Date.now(), result };
  cache.set(key, entry);
  if (cache.size > 200) cache.delete(cache.keys().next().value!);
  result.then((q) => { if ("error" in q) cache.delete(key); else entry.at = Date.now(); }).catch(() => cache.delete(key));
  return result;
}

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ code: "BadRequest", error: "expected { productId, deliveredAmount }" }, { status: 400 });
  const q = await sharedQuote(parsed.data.productId, parsed.data.deliveredAmount);
  return NextResponse.json(q, { status: "error" in q ? 422 : 200 });
}
