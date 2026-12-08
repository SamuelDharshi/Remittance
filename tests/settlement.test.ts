// Attested-path hardening (PRD §5.4, Phase D). All numbers here are test fixtures, not market rates.
import { describe, it, expect, vi, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import nacl from "tweetnacl";
import bs58 from "bs58";
import { median, medianSettlement, type SourceQuote } from "@/lib/sources/median";
import { DISPUTE_WINDOW_SECS, finalPrice, propose, transition, type DisputeRules, type Settlement, type SettlementEvent } from "@/lib/sources/dispute";
import { signAttestation, verifyAttestation } from "@/lib/sources/attested";

const AT = 1_800_000_000;

afterEach(() => vi.restoreAllMocks());

describe("multi-source median", () => {
  const q = (source: string, price: number, o: Partial<SourceQuote> = {}): SourceQuote => ({ source, price, basis: "official", publishTime: AT - 100, ...o });
  const run = (quotes: SourceQuote[]) => medianSettlement(quotes, { basis: "official", atTs: AT, maxAgeSecs: 3600 });

  it("median of odd and even counts", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    expect(() => median([])).toThrow();
  });
  it("takes the median of three that agree", () => {
    const r = run([q("fix", 1500), q("vendor", 1502), q("other", 1498)]);
    expect(r).toMatchObject({ ok: true, price: 1500 });
  });
  it("drops an outlier and settles on the rest", () => {
    const r = run([q("fix", 1500), q("vendor", 1502), q("bad", 15)]);
    expect(r).toMatchObject({ ok: true, price: 1501 });
    expect(r.rejected).toEqual([{ source: "bad", reason: expect.stringMatching(/deviates/) }]);
  });
  it("never blends the parallel rate into an official settlement", () => {
    const r = run([q("fix", 1500), q("vendor", 1501), q("third", 1499), q("p2p", 2100, { basis: "parallel" })]);
    expect(r).toMatchObject({ ok: true, price: 1500 });
    expect(r.rejected[0].reason).toMatch(/parallel/);
  });
  it("refuses with fewer than three usable sources", () => {
    expect(run([q("a", 1500), q("b", 1500)]).ok).toBe(false);
    for (const bad of [q("c", 0), q("c", NaN), q("c", -1), q("c", 1500, { publishTime: AT + 1 }), q("c", 1500, { publishTime: AT - 3601 })]) {
      expect(run([q("a", 1500), q("b", 1500), bad]).ok).toBe(false);
    }
  });
  it("gives one source no extra votes", () => {
    const r = run([q("fix", 1500), q("Fix ", 1500), q("vendor", 1600), q("other", 1601), q("third", 1602)]);
    expect(r.ok).toBe(true);
    expect(r.rejected.map((x) => x.reason)).toEqual(["same source supplied more than once", "same source supplied more than once"]);
  });
  it("refuses when there is no majority", () => {
    expect(run([q("a", 100), q("b", 100), q("c", 200), q("d", 200)]).ok).toBe(false);
    expect(run([q("a", 100), q("b", 150), q("c", 200)]).ok).toBe(false);
  });
});

describe("dispute window", () => {
  const rules: DisputeRules = { windowSecs: DISPUTE_WINDOW_SECS, minBond: 10, arbiters: ["admin", "mallory"] };
  const hash = "ab".repeat(32);
  const dispute = (o = {}): SettlementEvent => ({ type: "dispute", challenger: "mallory", price: 1400, evidenceHash: hash, bond: 10, at: AT + 60, ...o });
  const apply = (s: Settlement, e: SettlementEvent) => {
    const r = transition(s, e, rules);
    if (!r.ok) throw new Error(r.error);
    return r.state;
  };
  const start = propose(1500, AT, rules);

  it("gives no price until the window has passed", () => {
    expect(finalPrice(start, AT + DISPUTE_WINDOW_SECS - 1)).toBeNull();
    expect(finalPrice(start, AT + DISPUTE_WINDOW_SECS)).toBe(1500);
    expect(apply(start, { type: "tick", at: AT + DISPUTE_WINDOW_SECS }).status).toBe("final");
    expect(apply(start, { type: "tick", at: AT + 1 }).status).toBe("proposed");
  });
  it("a dispute blocks finalisation however long it waits", () => {
    const d = apply(start, dispute());
    expect(d.status).toBe("disputed");
    expect(apply(d, { type: "tick", at: AT + 10 * DISPUTE_WINDOW_SECS }).status).toBe("disputed");
    expect(finalPrice(d, AT + 10 * DISPUTE_WINDOW_SECS)).toBeNull();
  });
  it("an arbiter upholds or voids", () => {
    const d = apply(start, dispute());
    const upheld = apply(d, { type: "decide", at: AT + 120, arbiter: "admin", upholdProposal: true });
    expect(finalPrice(upheld, AT + 120)).toBe(1500);
    const voided = apply(d, { type: "decide", at: AT + 120, arbiter: "admin", upholdProposal: false });
    expect(voided.status).toBe("void");
    expect(finalPrice(voided, AT + 10 * DISPUTE_WINDOW_SECS)).toBeNull();
  });
  it("rejects late, cheap, empty and repeated disputes", () => {
    for (const bad of [{ at: AT + DISPUTE_WINDOW_SECS }, { at: AT - 1 }, { bond: 9 }, { bond: NaN }, { price: 1500 }, { price: 0 }, { evidenceHash: "x" }, { challenger: "" }]) {
      expect(transition(start, dispute(bad), rules).ok).toBe(false);
    }
    expect(transition(apply(start, dispute()), dispute(), rules).ok).toBe(false);
  });
  it("only a disinterested arbiter decides, and only an open dispute", () => {
    const d = apply(start, dispute());
    const decide = { type: "decide" as const, at: AT + 120, upholdProposal: false };
    expect(transition(d, { ...decide, arbiter: "stranger" }, rules).ok).toBe(false);
    expect(transition(d, { ...decide, arbiter: "mallory" }, rules).ok).toBe(false);
    expect(transition(start, { ...decide, arbiter: "admin" }, rules).ok).toBe(false);
  });
  it("refuses a proposal without a price or an arbiter", () => {
    expect(() => propose(0, AT, rules)).toThrow();
    expect(() => propose(1, AT, { ...rules, arbiters: [] })).toThrow();
  });
});

describe("attestation trust", () => {
  const trusted = nacl.sign.keyPair();
  const signer = bs58.encode(trusted.publicKey);
  const base = { corridorId: "usdngn", price: 1500, publishTime: AT - 30, sourceName: "test fixture", raw: "{}" };

  it("the confidence value is covered by the signature", () => expect(verifyAttestation({ ...signAttestation(trusted.secretKey, base), conf: 5 }, signer).ok).toBe(false));
  it("a signed non-positive price is still refused", () => expect(verifyAttestation(signAttestation(trusted.secretKey, { ...base, price: 0 }), signer).ok).toBe(false));
  it("fails closed without a pinned signer, and ignores a file copied from another corridor", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "remittance-attest-"));
    vi.spyOn(process, "cwd").mockReturnValue(dir);
    vi.resetModules();
    const a = await import("@/lib/sources/attested");
    const foreign = a.signAttestation(trusted.secretKey, { ...base, corridorId: "usdpkr" });
    fs.mkdirSync(path.join(a.ATTESTATION_DIR, "usdngn"), { recursive: true });
    fs.writeFileSync(path.join(a.ATTESTATION_DIR, "usdngn", `${base.publishTime}.json`), JSON.stringify(foreign));
    await expect(new a.AttestedSource(signer).getSpot("usdngn")).rejects.toThrow(/no verified attestation/);
    await expect(new a.AttestedSource(undefined).getSpot("usdngn")).rejects.toThrow(/ATTESTOR_PUBKEY/);
    await expect(new a.AttestedSource("").getSettlement("usdngn", AT)).rejects.toThrow(/ATTESTOR_PUBKEY/);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
