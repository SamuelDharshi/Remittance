// §14 adversarial and invariant tests that need no network.
// Not covered here: "two users claim the same position" is enforced by the SPL token / pm-AMM programs, not by our code.
import { describe, it, expect, vi, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import nacl from "tweetnacl";
import bs58 from "bs58";
import { Keypair, type Connection } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { assertDevnet, CONFIG } from "@/config";
import { CORRIDORS, enabledCorridors, tenorAllowed } from "@/config/corridors";
import { convexRungs, lossFraction, payoutFor, priceLadder, settlementSide } from "@/lib/pricing";
import { planProduct, type LockProduct } from "@/lib/products";
import { checkNewLock, exposureOf, type OpenLock } from "@/lib/risk";
import { readBook } from "@/lib/exposure";
import { USDC_MINT } from "@/lib/pmamm";
import { statusAt } from "@/lib/status";
import { PythSource } from "@/lib/sources/pyth";
import { checkObservation } from "@/lib/sources/guards";

const NOW = 1_800_000_000;

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("devnet guard", () => {
  it("refuses any RPC that is not devnet", () => {
    for (const url of ["https://api.mainnet-beta.solana.com", "http://localhost:8899", ""]) expect(() => assertDevnet(url)).toThrow(/not devnet/);
    expect(() => assertDevnet("https://api.devnet.solana.com")).not.toThrow();
  });
});

describe("every corridor and tenor", () => {
  const ladders = CORRIDORS.flatMap((c) => c.tenorsDays.map((d) => ({ c, d, plan: planProduct(c, 100, d * 86_400, NOW) })));

  it("rung notionals sum to the true loss at the cap (§8 invariant 2)", () => {
    for (const { plan } of ladders) expect(plan.rungs.reduce((a, r) => a + r.rungNotionalPerUnit, 0)).toBeCloseTo(lossFraction(plan.cap), 12);
  });
  it("a print just below each strike pays exactly that rung more than a print at or above it", () => {
    for (const { plan } of ladders) {
      for (const r of plan.rungs) {
        const eps = r.strike * 1e-9;
        expect(settlementSide(r.strike - eps, r.strike)).toBe("yes");
        expect(settlementSide(r.strike, r.strike)).toBe("no");
        expect(settlementSide(r.strike + eps, r.strike)).toBe("no");
        expect(payoutFor(r.strike - eps, plan.rungs, 1000) - payoutFor(r.strike + eps, plan.rungs, 1000)).toBeCloseTo(r.rungNotionalPerUnit * 1000, 9);
      }
    }
  });
  it("managed corridors never offer more than 30 days", () => {
    for (const c of CORRIDORS.filter((c) => c.managed)) expect(tenorAllowed({ ...c, tenorsDays: [14, 30, 60] }, 60)).toBe(false);
  });
});

describe("buying the maximum at every corridor at once", () => {
  it("the global cap binds before the per-corridor limits add up past it", () => {
    const navUsd = 100_000;
    const open: OpenLock[] = [];
    const codes = new Set<string>();
    for (let round = 0; round < 400; round++) {
      for (const [k, c] of enabledCorridors().entries()) {
        // spread expiries and creation dates so the date and 24h limits stay out of the way
        const i = round * enabledCorridors().length + k;
        const lock: OpenLock = { corridorId: c.id, managed: c.managed, notional: CONFIG.limits.maxNotionalPerLock, cap: planProduct(c, 100, 30 * 86_400, NOW).cap, expiryTs: NOW + (i + 1) * 86_400, createdTs: NOW - (i + 2) * 86_400 };
        const r = checkNewLock({ lock, open, navUsd, nowTs: NOW });
        if (r.ok) open.push(lock); else codes.add(r.code);
      }
    }
    expect(codes).toContain("GlobalExposureCapReached");
    expect(open.reduce((a, o) => a + exposureOf(o), 0)).toBeLessThanOrEqual(navUsd * CONFIG.limits.global + 1e-6);
  });
});

describe("status boundaries", () => {
  const p = { status: "open" as const, closesAt: NOW, expiryTs: NOW + 100 };
  it("changes exactly at closesAt and at expiry", () => {
    expect(statusAt(p, NOW - 1)).toBe("open");
    expect(statusAt(p, NOW)).toBe("closed");
    expect(statusAt(p, NOW + 99)).toBe("closed");
    expect(statusAt(p, NOW + 100)).toBe("expired");
  });
});

describe("pricing refuses bad input", () => {
  const base = { S: 18.5, rateDiff: 0, sigma: 0.13, T: 0.04, notional: 500, cap: 0.08, n: 5 };
  it("rejects zero, negative and NaN inputs, and a load below the floor", () => {
    for (const bad of [{ S: 0 }, { S: -1 }, { S: NaN }, { sigma: 0 }, { T: 0 }, { notional: -5 }]) expect(() => priceLadder({ ...base, ...bad })).toThrow();
    expect(() => priceLadder({ ...base, loadBps: 100 })).toThrow(/floor/);
  });
  it("a zero print would pay every rung, which is why the guards must reject it first", () => {
    const rungs = convexRungs(18.5, 0.08, 5);
    expect(payoutFor(0, rungs, 500)).toBeCloseTo(500 * lossFraction(0.08), 9);
    expect(checkObservation({ price: 0, conf: 0, publishTime: NOW, sourceKind: "pyth" }).ok).toBe(false);
  });
});

describe("price source returning garbage (mocked fetch)", () => {
  const reply = (body: unknown, status = 200) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));
  it("the fallback throws on a zero, negative, missing or non-numeric rate", async () => {
    vi.stubEnv("PYTH_API_KEY", "");
    for (const MXN of ["0", "-3", "abc", undefined]) {
      reply({ data: { rates: { MXN } } });
      await expect(new PythSource().getSpot("usdmxn")).rejects.toThrow(/no MXN rate/);
    }
    reply({}, 500);
    await expect(new PythSource().getSpot("usdmxn")).rejects.toThrow(/500/);
  });
  it("a keyed source with an absurd or empty answer never gets through", async () => {
    vi.stubEnv("PYTH_API_KEY", "test-only");
    reply({ parsed: [] });
    await expect(new PythSource().getSpot("usdmxn")).rejects.toThrow(/no parsed price/);
    reply({ parsed: [{ id: "x", price: { price: "999999999999", conf: "1", expo: -5, publish_time: NOW } }] });
    const obs = await new PythSource().getSpot("usdmxn");
    expect(checkObservation(obs, { prevPrice: 18.5 }).ok).toBe(false);
  });
});

describe("exposure read from account bytes (§9.3)", () => {
  const keeper = Keypair.generate().publicKey;
  const mint = Keypair.generate().publicKey;
  const product = (o: Partial<LockProduct> = {}) => ({ id: "p", corridorId: "usdmxn", status: "open", closesAt: NOW + 10, expiryTs: NOW + 20, createdTs: NOW, cap: 0.08, rungs: [{ yesMint: mint.toBase58(), seedUsdc: 40 }], ...o }) as unknown as LockProduct;
  const account = (offset: number, human: number) => { const data = Buffer.alloc(165); data.writeBigUInt64LE(BigInt(Math.round(human * 1e6)), offset); return { data }; };
  const chain = (supply: number, held: number, free: number) => ({
    getMultipleAccountsInfo: async (keys: { toBase58(): string }[]) => keys.map((k) => {
      if (k.toBase58() === mint.toBase58()) return account(36, supply);
      if (k.toBase58() === getAssociatedTokenAddressSync(mint, keeper).toBase58()) return account(64, held);
      if (k.toBase58() === getAssociatedTokenAddressSync(USDC_MINT, keeper).toBase58()) return account(64, free);
      return null;
    }),
  }) as unknown as Connection;

  it("owes supply minus what the keeper holds, and NAV is free USDC plus seeds", async () => {
    const book = await readBook(chain(130, 100, 500), [product()], keeper, NOW);
    expect(book.byProduct.p).toBeCloseTo(30, 6);
    expect(exposureOf(book.open[0])).toBeCloseTo(30, 6);
    expect(book.navUsd).toBeCloseTo(540, 6);
  });
  it("goes back down when YES is sold back, and drops resolved products", async () => {
    expect((await readBook(chain(100, 100, 500), [product()], keeper, NOW)).open).toEqual([]);
    const done = await readBook(chain(130, 100, 500), [product({ status: "resolved" })], keeper, NOW);
    expect(done.open).toEqual([]);
    expect(done.navUsd).toBeCloseTo(500, 6);
  });
});

describe("attested path end to end, offline: archive, hash, sign, verify, settle", () => {
  it("ignores tampered and untrusted files and settles on the verified one", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "remittance-attest-"));
    vi.spyOn(process, "cwd").mockReturnValue(dir); // the archive path is fixed at import time
    vi.resetModules();
    const a = await import("@/lib/sources/attested");
    const trusted = nacl.sign.keyPair();
    const base = { corridorId: "usdngn", sourceName: "test fixture, not a real rate", raw: '{"fixture":true}' };
    a.archiveAttestation(a.signAttestation(trusted.secretKey, { ...base, price: 1500, publishTime: NOW - 30 }));
    a.archiveAttestation(a.signAttestation(nacl.sign.keyPair().secretKey, { ...base, price: 1, publishTime: NOW - 20 }));
    a.archiveAttestation({ ...a.signAttestation(trusted.secretKey, { ...base, price: 1500, publishTime: NOW - 10 }), price: 2 });
    const obs = await new a.AttestedSource(bs58.encode(trusted.publicKey)).getSettlement("usdngn", NOW);
    expect(obs.price).toBe(1500);
    expect(a.archivePath("usdngn", NOW).startsWith(dir)).toBe(true);
    expect(checkObservation(obs, { expiryTs: NOW, prevPrice: 1480, attestationValid: true })).toEqual({ ok: true });
    expect(settlementSide(obs.price, 1520)).toBe("yes");
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
