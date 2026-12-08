import { NextResponse } from "next/server";
import { z } from "zod";
import { quoteFor } from "@/lib/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ productId: z.string().min(1), deliveredAmount: z.number().positive().finite() });

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ code: "BadRequest", error: "expected { productId, deliveredAmount }" }, { status: 400 });
  const q = await quoteFor(parsed.data.productId, parsed.data.deliveredAmount);
  return NextResponse.json(q, { status: "error" in q ? 422 : 200 });
}
