// AttestedSource (PRD §5.4) — official published rate, archived verbatim, hashed, signed, public.
// This is a TRUSTED OPERATOR, not a trustless oracle. Say so everywhere.
//
// Each per-corridor adapter needs its exact URL, field and publication schedule verified against the central
// bank (§5.4 step 1, "never invent an API"). Only a CBN reader exists (adapters/usdngn.ts), and it is not
// connected. Those corridors are `enabled: false` and the only path in use is `manual`, where an operator
// supplies the number plus the evidence file it came from.

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import nacl from "tweetnacl";
import bs58 from "bs58";
import { getCorridor } from "@/config/corridors";
import type { Observation, PriceSource } from "./types";

export const ATTESTATION_DIR = path.join(process.cwd(), "data", "attestations");

export type AttestationFile = {
  corridorId: string;
  price: number;
  conf: number;
  publishTime: number;
  sourceName: string;
  rawHash: string; // sha256 hex of `raw`
  raw: string; // the source payload, VERBATIM
  signer: string; // base58 ed25519 public key of the keeper/attestor
  signature: string; // base58 ed25519 signature over canonicalDigest()
};

export const sha256 = (s: string): string => createHash("sha256").update(s).digest("hex");

/** Canonical digest: sorted-key JSON of the fields the PRD names plus `conf` (the guards read it, so it must be signed). */
export function canonicalDigest(a: { corridorId: string; price: number; conf: number; publishTime: number; sourceName: string; rawHash: string }): Uint8Array {
  const canon = JSON.stringify({ conf: a.conf, corridorId: a.corridorId, price: a.price, publishTime: a.publishTime, rawHash: a.rawHash, sourceName: a.sourceName });
  return createHash("sha256").update(canon).digest();
}

export function signAttestation(
  secretKey: Uint8Array,
  input: { corridorId: string; price: number; conf?: number; publishTime: number; sourceName: string; raw: string },
): AttestationFile {
  const rawHash = sha256(input.raw);
  const kp = nacl.sign.keyPair.fromSecretKey(secretKey);
  const sig = nacl.sign.detached(canonicalDigest({ ...input, conf: input.conf ?? 0, rawHash }), kp.secretKey);
  return {
    corridorId: input.corridorId,
    price: input.price,
    conf: input.conf ?? 0,
    publishTime: input.publishTime,
    sourceName: input.sourceName,
    rawHash,
    raw: input.raw,
    signer: bs58.encode(kp.publicKey),
    signature: bs58.encode(sig),
  };
}

/** Schema + hash + signature check. `trustedSigner` pins the attestor key (base58). */
export function verifyAttestation(a: AttestationFile, trustedSigner?: string): { ok: boolean; reason?: string } {
  if (!a || !(a.price > 0) || !Number.isFinite(a.price) || !(a.conf >= 0) || typeof a.publishTime !== "number" || typeof a.raw !== "string") return { ok: false, reason: "schema" };
  if (sha256(a.raw) !== a.rawHash) return { ok: false, reason: "raw payload does not match its hash" };
  if (trustedSigner && a.signer !== trustedSigner) return { ok: false, reason: "signed by an untrusted key" };
  try {
    const good = nacl.sign.detached.verify(canonicalDigest(a), bs58.decode(a.signature), bs58.decode(a.signer));
    return good ? { ok: true } : { ok: false, reason: "bad signature" };
  } catch {
    return { ok: false, reason: "malformed signature or key" };
  }
}

export function archivePath(corridorId: string, publishTime: number): string {
  return path.join(ATTESTATION_DIR, corridorId, `${publishTime}.json`);
}

export function archiveAttestation(a: AttestationFile): string {
  const p = archivePath(a.corridorId, a.publishTime);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(a, null, 2));
  return p;
}

export function listAttestations(corridorId: string): AttestationFile[] {
  const dir = path.join(ATTESTATION_DIR, corridorId);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as AttestationFile)
    .sort((a, b) => a.publishTime - b.publishTime);
}

function toObservation(a: AttestationFile): Observation {
  return { price: a.price, conf: a.conf, publishTime: a.publishTime, sourceKind: "attested", sourceName: a.sourceName, rawHash: a.rawHash, signature: a.signature, query: { corridor: a.corridorId } };
}

/** Fails closed: without a pinned signer anyone could sign a file, and a file copied from another corridor never counts. */
export class AttestedSource implements PriceSource {
  readonly kind = "attested" as const;
  constructor(private trustedSigner?: string) {}

  private assertAttested(corridorId: string) {
    const c = getCorridor(corridorId);
    if (!c || c.settlement.kind !== "attested") throw new Error(`${corridorId} is not an attested corridor`);
    if (!this.trustedSigner) throw new Error("ATTESTOR_PUBKEY is not set: refusing to trust any attestation");
  }
  private verified(corridorId: string) {
    return listAttestations(corridorId).filter((a) => a.corridorId === corridorId && verifyAttestation(a, this.trustedSigner).ok);
  }
  async getSpot(corridorId: string): Promise<Observation> {
    this.assertAttested(corridorId);
    const all = this.verified(corridorId);
    const last = all[all.length - 1];
    if (!last) throw new Error(`no verified attestation archived for ${corridorId}`);
    return toObservation(last);
  }
  /** The latest verified attestation published at or before `atTs`. */
  async getSettlement(corridorId: string, atTs: number): Promise<Observation> {
    this.assertAttested(corridorId);
    const ok = this.verified(corridorId).filter((a) => a.publishTime <= atTs);
    const last = ok[ok.length - 1];
    if (!last) throw new Error(`no verified attestation for ${corridorId} at or before ${atTs}`);
    return toObservation(last);
  }
}
