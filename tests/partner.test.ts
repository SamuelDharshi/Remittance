import { describe, it, expect, vi, afterEach } from "vitest";
import { authenticate, IdempotencyStore, parseApiKeys } from "@/lib/partner";
import { pickProduct } from "@/lib/pick";
import { ACTION_HEADERS, DEVNET_CHAIN_ID, nextAction } from "@/lib/actions";
import { POST as createLock } from "@/app/api/v1/locks/route";
import { POST as unlock } from "@/app/api/v1/locks/[id]/unlock/route";
import { POST as quote } from "@/app/api/v1/quote/route";

const KEY = "k".repeat(32);
const ENV = `acme:${KEY},other:${"o".repeat(32)}`;
afterEach(() => vi.unstubAllEnvs());

describe("API keys", () => {
  it("ignores short, malformed and empty entries", () => expect(parseApiKeys(`a:short, :${KEY},bad id:${KEY},nocolon,ok:${KEY}`)).toEqual([{ partnerId: "ok", key: KEY }]));
  it("is switched off without keys, and identifies the partner with one", () => {
    expect(authenticate(`Bearer ${KEY}`, "")).toMatchObject({ status: 503 });
    expect(authenticate(`Bearer ${KEY}`, ENV)).toEqual({ partnerId: "acme" });
    for (const bad of [null, "", KEY, "Bearer ", `Bearer ${KEY}x`, `Basic ${KEY}`]) expect(authenticate(bad, ENV)).toMatchObject({ status: 401 });
  });
});

describe("idempotency", () => {
  const ok = (n: number) => async () => ({ status: 200, body: { n } });
  it("replays the first successful reply, per partner", async () => {
    const s = new IdempotencyStore();
    expect(await s.run("a", "key-1", "{}", ok(1))).toMatchObject({ body: { n: 1 }, replayed: false });
    expect(await s.run("a", "key-1", "{}", ok(2))).toMatchObject({ body: { n: 1 }, replayed: true });
    expect(await s.run("b", "key-1", "{}", ok(3))).toMatchObject({ body: { n: 3 }, replayed: false });
  });
  it("refuses the same key with a different body", async () => {
    const s = new IdempotencyStore();
    await s.run("a", "key-1", "{}", ok(1));
    expect((await s.run("a", "key-1", '{"x":1}', ok(2))).status).toBe(422);
  });
  it("runs concurrent duplicates once", async () => {
    const s = new IdempotencyStore();
    const work = vi.fn(async () => { await new Promise((r) => setTimeout(r, 10)); return { status: 200, body: {} }; });
    await Promise.all([s.run("a", "key-1", "{}", work), s.run("a", "key-1", "{}", work)]);
    expect(work).toHaveBeenCalledTimes(1);
  });
  it("forgets failures and thrown errors so they can be retried, and expires entries", async () => {
    let t = 0;
    const s = new IdempotencyStore(100, 10, () => t);
    await s.run("a", "key-1", "{}", async () => ({ status: 502, body: {} }));
    await expect(s.run("a", "key-1", "{}", async () => { throw new Error("boom"); })).rejects.toThrow("boom");
    expect(await s.run("a", "key-1", "{}", ok(1))).toMatchObject({ replayed: false, body: { n: 1 } });
    t = 101;
    expect(await s.run("a", "key-1", "{}", ok(2))).toMatchObject({ replayed: false, body: { n: 2 } });
  });
});

describe("routes that need no network", () => {
  const req = (auth?: string, body?: string) => new Request("http://x/api/v1", { method: "POST", headers: auth ? { authorization: auth } : {}, body });
  it("lock creation and unlock say they are not implemented, after authenticating", async () => {
    vi.stubEnv("PARTNER_API_KEYS", ENV);
    for (const handler of [createLock, unlock]) {
      expect((await handler(req())).status).toBe(401);
      const r = await handler(req(`Bearer ${KEY}`));
      expect(r.status).toBe(501);
      expect((await r.json()).error).toMatch(/not implemented/);
    }
  });
  it("quote validates its body before doing any work", async () => {
    vi.stubEnv("PARTNER_API_KEYS", ENV);
    for (const body of ["", "nope", "{}", '{"corridor":"usdmxn","deliveredAmount":-1,"tenorDays":14}']) expect((await quote(req(`Bearer ${KEY}`, body))).status).toBe(400);
  });
});

describe("product choice", () => {
  const NOW = 1000;
  const p = (id: string, o = {}) => ({ id, c: "usdmxn", tenorDays: 14, expiryTs: 5000, closesAt: 4000, status: "open" as const, demo: false, ...o });
  const pick = (list: ReturnType<typeof p>[], tenor: number) => pickProduct(list, (x) => x.c, "usdmxn", tenor, NOW)?.id ?? null;
  it("takes the longest-dated sellable product of that tenor", () => expect(pick([p("a"), p("b", { expiryTs: 6000 }), p("closed", { expiryTs: 9000, closesAt: 500 })], 14)).toBe("b"));
  it("never returns a demo product for a normal tenor, only for its own", () => {
    const demo = p("demo", { tenorDays: 4 / 24, demo: true });
    expect(pick([demo], 14)).toBeNull();
    expect(pick([demo], 0)).toBeNull();
    expect(pick([demo], 4 / 24)).toBe("demo");
  });
});

describe("Solana Action shapes", () => {
  it("announces devnet only and exposes the headers clients read", () => {
    expect(ACTION_HEADERS["X-Blockchain-Ids"]).toBe(DEVNET_CHAIN_ID);
    expect(ACTION_HEADERS["Access-Control-Allow-Origin"]).toBe("*");
    expect(ACTION_HEADERS["Access-Control-Expose-Headers"]).toContain("X-Blockchain-Ids");
  });
  it("chains one transaction per rung and ends in a completed action", () => {
    const mid = nextAction({ productId: "p", amount: 9000, step: 0, steps: 4, icon: "i" });
    expect(mid.type).toBe("inline");
    expect(mid.action).toMatchObject({ type: "action", links: { actions: [{ type: "transaction", href: "/api/actions/lock/p?amount=9000&step=1" }] } });
    const last = nextAction({ productId: "p", amount: 9000, step: 3, steps: 4, icon: "i" });
    expect(last.action.type).toBe("completed");
    expect(last.action).not.toHaveProperty("links");
  });
});
