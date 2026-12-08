// Partner API and Solana Action against DEVNET, calling the route handlers directly.
// Skipped unless REMITTANCE_DEVNET=1. Read-only: builds and simulates transactions, never signs or sends.
import { describe, it, expect, vi, afterEach } from "vitest";
import { Keypair, Transaction } from "@solana/web3.js";
import { getCorridor } from "@/config/corridors";
import { loadProducts } from "@/lib/products";
import { simPayer } from "@/lib/server";
import { statusAt } from "@/lib/status";
import { POST as quote } from "@/app/api/v1/quote/route";
import { GET as lock } from "@/app/api/v1/locks/[id]/route";
import { GET as actionGet, POST as actionPost } from "@/app/api/actions/lock/[productId]/route";

const KEY = "integration-test-key-not-a-secret";
const open = () => loadProducts().find((p) => statusAt(p, Math.floor(Date.now() / 1000)) === "open");
const auth = { authorization: `Bearer ${KEY}` };
afterEach(() => vi.unstubAllEnvs());

describe.skipIf(process.env.REMITTANCE_DEVNET !== "1")("devnet API surfaces", { timeout: 180_000 }, () => {
  it("partner quote answers for an open product and replays on the same Idempotency-Key", async (ctx) => {
    const p = open();
    if (!p) return ctx.skip();
    vi.stubEnv("PARTNER_API_KEYS", `test:${KEY}`);
    const body = JSON.stringify({ corridor: p.corridorId, deliveredAmount: getCorridor(p.corridorId)!.minDelivered, tenorDays: p.demo ? p.tenorDays : Math.round(p.tenorDays) });
    const call = () => quote(new Request("http://x/api/v1/quote", { method: "POST", headers: { ...auth, "idempotency-key": "integration-1" }, body }));
    const first = await call();
    const a = await first.json();
    expect(first.status, JSON.stringify(a)).toBe(200);
    expect(a.productId).toBe(p.id);
    const second = await call();
    expect(second.headers.get("idempotent-replayed")).toBe("true");
    expect((await second.json()).quoteId).toBe(a.quoteId);
  });

  it("a wallet with nothing reads as not found", async (ctx) => {
    const p = open();
    if (!p) return ctx.skip();
    vi.stubEnv("PARTNER_API_KEYS", `test:${KEY}`);
    const id = `${p.id}.${Keypair.generate().publicKey.toBase58()}`;
    expect((await lock(new Request("http://x", { headers: auth }), { params: Promise.resolve({ id }) })).status).toBe(404);
  });

  it("the Action returns an unsigned one-swap transaction and the next step", async (ctx) => {
    const p = open();
    if (!p) return ctx.skip();
    const ctxOf = { params: Promise.resolve({ productId: p.id }) };
    const meta = await (await actionGet(new Request("http://x/api/actions/lock/x"), ctxOf)).json();
    expect(meta.disabled).toBe(false);
    const href: string = meta.links.actions[0].href.replace("{amount}", String(getCorridor(p.corridorId)!.minDelivered));
    const account = simPayer(); // a funded devnet wallet, so the pre-flight simulation passes; we hold nothing that could sign here
    const res = await actionPost(new Request(`http://x${href}`, { method: "POST", body: JSON.stringify({ account: account.toBase58() }) }), ctxOf);
    const j = await res.json();
    expect(res.status, JSON.stringify(j)).toBe(200);
    const tx = Transaction.from(Buffer.from(j.transaction, "base64"));
    expect(tx.feePayer!.equals(account)).toBe(true);
    expect(tx.signatures.every((s) => s.signature === null)).toBe(true);
    expect(tx.instructions).toHaveLength(4);
    expect(j.links.next.action.links.actions[0].href).toContain("step=1");

    const broke = await actionPost(new Request(`http://x${href}`, { method: "POST", body: JSON.stringify({ account: Keypair.generate().publicKey.toBase58() }) }), ctxOf);
    expect(broke.status).toBe(422);
    expect((await broke.json()).message).toMatch(/devnet/);
  });
});
