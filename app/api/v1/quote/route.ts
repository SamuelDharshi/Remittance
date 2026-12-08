// POST /api/v1/quote  { corridor, deliveredAmount, tenorDays, partnerRef? }   (PRD §11.1)
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { IdempotencyStore } from "@/lib/partner";
import { json, withPartner } from "@/lib/partnerHttp";
import { pickProduct } from "@/lib/pick";
import { loadProducts } from "@/lib/products";
import { quoteFor } from "@/lib/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ corridor: z.string().min(1).max(16), deliveredAmount: z.number().positive().finite(), tenorDays: z.number().positive().finite(), partnerRef: z.string().max(64).optional() });
const store = new IdempotencyStore();

export const POST = (req: Request) =>
  withPartner(req, async (partnerId) => {
    const raw = await req.text();
    let parsed;
    try { parsed = Body.safeParse(JSON.parse(raw)); } catch { parsed = null; }
    if (!parsed?.success) return json({ code: "BadRequest", error: "expected { corridor, deliveredAmount, tenorDays, partnerRef? }" }, 400);
    const b = parsed.data;
    const key = req.headers.get("idempotency-key");
    if (key !== null && !/^[\w.:-]{8,128}$/.test(key)) return json({ code: "BadRequest", error: "Idempotency-Key must be 8-128 characters of A-Z a-z 0-9 _ . : -" }, 400);

    const work = async () => {
      const product = pickProduct(loadProducts(), (p) => p.corridorId, b.corridor, b.tenorDays, Math.floor(Date.now() / 1000));
      if (!product) return { status: 422, body: { code: "NoProduct", error: "no lock is on sale for that corridor and tenor" } };
      const q = await quoteFor(product.id, b.deliveredAmount);
      if ("error" in q) return { status: 422, body: q };
      return { status: 200, body: { quoteId: randomUUID(), partnerRef: b.partnerRef ?? null, ...q, buy: { page: `/lock/${product.id}?amount=${Math.round(b.deliveredAmount)}`, action: `/api/actions/lock/${product.id}` } } };
    };
    const r = key ? await store.run(partnerId, key, raw, work) : { ...(await work()), replayed: false };
    return json(r.body, r.status, r.replayed ? { "Idempotent-Replayed": "true" } : undefined);
  });
