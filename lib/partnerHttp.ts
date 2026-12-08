import { authenticate, NOT_IMPLEMENTED } from "./partner";

const headers = { "Cache-Control": "no-store" };
export const json = (body: unknown, status = 200, extra: Record<string, string> = {}) => Response.json(body, { status, headers: { ...headers, ...extra } });

/** Runs `handler` only for a valid partner key. */
export async function withPartner(req: Request, handler: (partnerId: string) => Promise<Response> | Response): Promise<Response> {
  const auth = authenticate(req.headers.get("authorization"), process.env.PARTNER_API_KEYS);
  if ("status" in auth) return json({ code: auth.code, error: auth.error }, auth.status);
  try {
    return await handler(auth.partnerId);
  } catch (e) {
    console.error("partner api:", e);
    return json({ code: "Upstream", error: "could not complete the request; try again" }, 502);
  }
}

export const notImplemented = (req: Request) => withPartner(req, () => json(NOT_IMPLEMENTED, 501));
