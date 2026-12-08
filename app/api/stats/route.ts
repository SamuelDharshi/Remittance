import { readStats } from "@/lib/statsData";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export function GET() {
  return Response.json(readStats());
}
