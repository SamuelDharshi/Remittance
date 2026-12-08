// Pure status helpers (no fs), safe to import from client components.
import type { LockProduct } from "./products";

/** Live status from the clock — products are never trusted to have been flipped by a cron. */
export function statusAt(p: Pick<LockProduct, "status" | "expiryTs" | "closesAt">, nowTs: number): LockProduct["status"] {
  if (p.status === "resolved") return "resolved";
  if (nowTs >= p.expiryTs) return "expired";
  if (nowTs >= p.closesAt) return "closed";
  return "open";
}

export const isSellable = (p: Pick<LockProduct, "status" | "expiryTs" | "closesAt">, nowTs: number): boolean => statusAt(p, nowTs) === "open";
