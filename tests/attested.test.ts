import { describe, it, expect } from "vitest";
import nacl from "tweetnacl";
import bs58 from "bs58";
import { signAttestation, verifyAttestation } from "@/lib/sources/attested";

const kp = nacl.sign.keyPair();
const base = { corridorId: "usdngn", price: 1500.25, publishTime: 1_800_000_000, sourceName: "CBN NFEM close", raw: '{"rate":1500.25}' };

describe("attested path: archive, hash, sign, verify", () => {
  it("a freshly signed attestation verifies", () => expect(verifyAttestation(signAttestation(kp.secretKey, base)).ok).toBe(true));
  it("pins the trusted signer", () => {
    const a = signAttestation(kp.secretKey, base);
    expect(verifyAttestation(a, bs58.encode(kp.publicKey)).ok).toBe(true);
    expect(verifyAttestation(a, bs58.encode(nacl.sign.keyPair().publicKey)).ok).toBe(false);
  });
  it("detects a tampered raw payload (hash mismatch)", () => expect(verifyAttestation({ ...signAttestation(kp.secretKey, base), raw: '{"rate":1.0}' }).ok).toBe(false));
  it("detects a tampered price (bad signature)", () => expect(verifyAttestation({ ...signAttestation(kp.secretKey, base), price: 1 }).ok).toBe(false));
  it("rejects malformed input", () => expect(verifyAttestation({ ...signAttestation(kp.secretKey, base), signature: "nope" }).ok).toBe(false));
});
