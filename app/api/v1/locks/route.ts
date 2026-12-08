// GET /api/v1/locks?owner=<wallet>  (read from chain).   POST: not implemented, and says so.
import { json, notImplemented, withPartner } from "@/lib/partnerHttp";
import { locksOf, parseOwner } from "@/lib/partnerLocks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = (req: Request) =>
  withPartner(req, async () => {
    const owner = parseOwner(new URL(req.url).searchParams.get("owner") ?? "");
    return owner ? json({ locks: await locksOf(owner) }) : json({ code: "BadRequest", error: "owner=<wallet address> is required" }, 400);
  });

export const POST = notImplemented;
