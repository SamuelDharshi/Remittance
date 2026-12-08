// GET /api/v1/corridors   (PRD §11.1)
import { loadCorridorData } from "@/lib/corridorData";
import { json, withPartner } from "@/lib/partnerHttp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = (req: Request) => withPartner(req, async () => json(await loadCorridorData()));
