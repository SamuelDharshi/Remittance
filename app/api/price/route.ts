import { NextResponse } from "next/server";
import { getCorridor } from "@/config/corridors";
import { sourceFor } from "@/lib/sources";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("corridorId") ?? "";
  if (!getCorridor(id)) return NextResponse.json({ error: "unknown corridor" }, { status: 404 });
  try {
    return NextResponse.json(await sourceFor(id).getSpot(id));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
