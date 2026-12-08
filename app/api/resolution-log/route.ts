import { NextResponse } from "next/server";
import { loadResolutionLog } from "@/lib/products";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Every observation the keeper accepted OR rejected, with the reason (PRD §5.3). */
export function GET() {
  return NextResponse.json({ log: loadResolutionLog().reverse() });
}
