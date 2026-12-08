// Every unit conversion goes through here (PRD §6.2 trap 1).
// pm-AMM: send.swap and send.redeemPair take RAW 6-dp integers (5_000_000 = 5 USDC).
// Every other send.* takes HUMAN numbers (50 = 50 USDC).

export const USDC_DECIMALS = 6;
const SCALE = 10 ** USDC_DECIMALS;

/** human USDC → raw 6-dp integer. Rounds half up; rejects NaN/negative. */
export function toRaw(human: number): number {
  if (!Number.isFinite(human)) throw new Error(`non-finite amount: ${human}`);
  if (human < 0) throw new Error(`negative amount: ${human}`);
  return Math.round(human * SCALE);
}

/** raw 6-dp integer (number | bigint | BN-like) → human USDC. */
export function toHuman(raw: number | bigint | { toString(): string }): number {
  const n = typeof raw === "number" ? raw : Number(raw.toString());
  return n / SCALE;
}

/** Truncate a string to at most `maxBytes` UTF-8 bytes without splitting a code point. pm-AMM names are ≤ 64 BYTES. */
export function byteTruncate(s: string, maxBytes = 64): string {
  const enc = new TextEncoder();
  if (enc.encode(s).length <= maxBytes) return s;
  let out = "";
  for (const ch of s) {
    if (enc.encode(out + ch).length > maxBytes) break;
    out += ch;
  }
  return out;
}

export const fmtUsd = (n: number, dp = 2): string => `$${n.toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp })}`;
export const fmtPct = (f: number, dp = 2): string => `${(f * 100).toFixed(dp)}%`;
