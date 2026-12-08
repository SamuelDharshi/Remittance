// Which product serves "corridor + tenor"? Shared by the partner API and the widget. Pure and client-safe.
import { isSellable } from "./status";

type Pickable = { expiryTs: number; closesAt: number; status: "open" | "closed" | "expired" | "resolved"; tenorDays: number; demo?: boolean };

/** Sellable products of that tenor, longest-dated first. The short demo tenor only matches when asked for exactly (e.g. 4/24). */
export function pickProduct<T extends Pickable>(products: T[], corridorOf: (p: T) => string, corridorId: string, tenorDays: number, nowTs: number): T | null {
  const match = (p: T) => (p.demo ? Math.abs(p.tenorDays - tenorDays) < 0.001 : Math.round(p.tenorDays) === tenorDays);
  return products.filter((p) => corridorOf(p) === corridorId && match(p) && isSellable(p, nowTs)).sort((a, b) => b.expiryTs - a.expiryTs)[0] ?? null;
}
