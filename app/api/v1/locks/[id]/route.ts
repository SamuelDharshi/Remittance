// GET /api/v1/locks/<productId>.<owner>
import { json, withPartner } from "@/lib/partnerHttp";
import { locksOf, parseOwner } from "@/lib/partnerLocks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  withPartner(req, async () => {
    const [productId, address, ...rest] = decodeURIComponent((await params).id).split(".");
    const owner = parseOwner(address ?? "");
    if (!productId || !owner || rest.length) return json({ code: "BadRequest", error: "lock id is <productId>.<wallet address>" }, 400);
    const [lock] = await locksOf(owner, productId);
    return lock ? json(lock) : json({ code: "NotFound", error: "that wallet holds nothing in that product (never bought, unlocked or already claimed)" }, 404);
  });
