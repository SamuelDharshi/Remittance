// Server-only: partner API keys and idempotency (PRD §11.1).
// Keys come from PARTNER_API_KEYS="partnerId:key,otherId:key". Unset means the partner API is switched off.
import { createHash, timingSafeEqual } from "node:crypto";

export const MIN_KEY_LENGTH = 24;
const digest = (s: string) => createHash("sha256").update(s).digest();

export function parseApiKeys(env: string | undefined): { partnerId: string; key: string }[] {
  return (env ?? "").split(",").flatMap((entry) => {
    const i = entry.indexOf(":");
    const partnerId = entry.slice(0, i).trim(), key = entry.slice(i + 1).trim();
    return i > 0 && /^[\w-]{1,32}$/.test(partnerId) && key.length >= MIN_KEY_LENGTH ? [{ partnerId, key }] : [];
  });
}

export type AuthResult = { partnerId: string } | { status: 401 | 503; code: string; error: string };

export function authenticate(authorization: string | null, env: string | undefined): AuthResult {
  const keys = parseApiKeys(env);
  if (!keys.length) return { status: 503, code: "PartnerApiDisabled", error: "no partner API keys are configured on this server" };
  const given = /^Bearer (\S+)$/.exec(authorization ?? "")?.[1];
  // compare against every key, in constant time per key
  let found: string | null = null;
  for (const k of keys) if (timingSafeEqual(digest(given ?? ""), digest(k.key))) found = k.partnerId;
  return given && found ? { partnerId: found } : { status: 401, code: "Unauthorized", error: "send Authorization: Bearer <api key>" };
}

export type Reply = { status: number; body: unknown };

/**
 * Same partner + same Idempotency-Key → the same successful reply, even for requests still in flight.
 * Same key with a different body is refused. Failures are forgotten so they can be retried.
 * IN MEMORY: lost on restart and not shared between instances. Good enough for quotes, NOT for creating locks.
 */
export class IdempotencyStore {
  private entries = new Map<string, { hash: string; at: number; reply: Promise<Reply> }>();
  constructor(private ttlMs = 24 * 3_600_000, private maxEntries = 5_000, private now: () => number = Date.now) {}

  async run(partnerId: string, key: string, body: string, work: () => Promise<Reply>): Promise<Reply & { replayed: boolean }> {
    const id = `${partnerId}|${key}`;
    const hash = digest(body).toString("hex");
    const hit = this.entries.get(id);
    if (hit && this.now() - hit.at < this.ttlMs) {
      if (hit.hash !== hash) return { status: 422, body: { code: "IdempotencyKeyReused", error: "this Idempotency-Key was used with a different body" }, replayed: false };
      return { ...(await hit.reply), replayed: true };
    }
    if (this.entries.size >= this.maxEntries) this.entries.delete(this.entries.keys().next().value!);
    const reply = work();
    const entry = { hash, at: this.now(), reply };
    this.entries.set(id, entry);
    const forget = () => { if (this.entries.get(id) === entry) this.entries.delete(id); };
    try {
      const r = await reply;
      if (r.status >= 300) forget();
      return { ...r, replayed: false };
    } catch (e) {
      forget();
      throw e;
    }
  }
}

export const NOT_IMPLEMENTED = {
  code: "NotImplemented",
  error: "Custodial lock creation and unlocking are not implemented. This server holds no user funds or keys and cannot buy or sell a lock for you. The holder buys with their own wallet: use /widget or the Solana Action at /api/actions/lock/{productId}.",
};
