// Refuse to settle on a bad print (PRD §5.3). Settling someone's lock off garbage is the worst thing
// this system can do, so every guard here is a pure function and every verdict goes in a public log.

import { CONFIG } from "@/config";
import type { Observation } from "./types";

export type GuardOpts = {
  expiryTs?: number; // settlement only: how close the print must be to expiry
  prevPrice?: number; // last accepted observation, for the jump check
  corroborated?: boolean; // a jump is accepted if a second source agrees
  maxConfPct?: number;
  maxLagSecs?: number;
  maxJumpPct?: number;
  attestationValid?: boolean; // result of verifyAttestation(); undefined for pyth
};

export type Verdict = { ok: true } | { ok: false; reason: string };

export function checkObservation(obs: Observation, o: GuardOpts = {}): Verdict {
  const maxConf = o.maxConfPct ?? CONFIG.maxConfPct;
  const maxLag = o.maxLagSecs ?? CONFIG.maxLagSecs;
  const maxJump = o.maxJumpPct ?? CONFIG.maxJumpPct;

  if (!Number.isFinite(obs.price) || obs.price <= 0) return { ok: false, reason: `non-positive or non-finite price (${obs.price})` };
  if (!Number.isFinite(obs.conf) || obs.conf < 0) return { ok: false, reason: `bad confidence (${obs.conf})` };
  if (obs.conf / obs.price > maxConf) return { ok: false, reason: `confidence too wide: ${((obs.conf / obs.price) * 100).toFixed(3)}% > ${(maxConf * 100).toFixed(3)}%` };
  if (o.expiryTs !== undefined && Math.abs(obs.publishTime - o.expiryTs) > maxLag) {
    return { ok: false, reason: `stale/early print: |publishTime − expiry| = ${Math.abs(obs.publishTime - o.expiryTs)}s > ${maxLag}s` };
  }
  if (o.prevPrice !== undefined && o.prevPrice > 0 && !o.corroborated) {
    const jump = Math.abs(obs.price - o.prevPrice) / o.prevPrice;
    if (jump > maxJump) return { ok: false, reason: `jump ${(jump * 100).toFixed(2)}% > ${(maxJump * 100).toFixed(0)}% without corroboration` };
  }
  if (obs.sourceKind === "attested" && o.attestationValid === false) return { ok: false, reason: "attestation failed schema/hash/signature validation" };
  return { ok: true };
}
