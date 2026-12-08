import { loadProducts } from "@/lib/products";
import { toView } from "@/lib/view";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** `?all=1` includes closed, expired and resolved products. */
export function GET(req: Request) {
  const now = Math.floor(Date.now() / 1000);
  const all = new URL(req.url).searchParams.has("all");
  const products = loadProducts().map((p) => toView(p, now)).filter((p) => all || p.status === "open");
  return Response.json({ now, products });
}
