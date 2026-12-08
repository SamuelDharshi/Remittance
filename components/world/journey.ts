// Where a lock "flies" on the map, which countries stay visible while a lock is live, and when
// the plane takes you automatically.
import { getCorridor } from "@/config/corridors";
import type { Position } from "@/lib/positionTypes";
import { HOME, IDS, MARKETS, type PlaceId } from "./map";

/** Every flight starts at home and lands on the corridor's island. */
export function journeyFor(corridorId: string): { from: PlaceId; to: PlaceId } {
  return { from: HOME, to: IDS.find((id) => MARKETS[id].includes(corridorId)) ?? HOME };
}

export function meaning(corridorId: string) {
  const money = getCorridor(corridorId)?.quote ?? "units";
  return `If a dollar buys fewer ${money} when your lock ends, we pay the shortfall in steps, up to a cap.`;
}

// v2: position ids are product id strings
export const TRAVELLED_KEY = "latch.travelled.v2";
export const readTravelled = (): Set<string> => {
  try { return new Set(JSON.parse(localStorage.getItem(TRAVELLED_KEY) ?? "[]")); } catch { return new Set(); }
};
export const saveTravelled = (s: Set<string>) => { try { localStorage.setItem(TRAVELLED_KEY, JSON.stringify([...s])); } catch { /* storage blocked */ } };

/** A lock whose days are over and whose flight hasn't happened yet. Oldest first. */
export function dueTravel(positions: Position[], travelled: Set<string>, nowSec: number): Position | null {
  return positions
    .filter((p) => !travelled.has(p.id) && p.product.expiryTs <= nowSec)
    .sort((a, b) => a.product.expiryTs - b.product.expiryTs)[0] ?? null;
}

/**
 * While any lock is live (days not over), only its route stays visible and every other country is
 * covered in white. `null` means nothing is hidden.
 */
export function visiblePlaces(positions: Position[], travelled: Set<string>, nowSec: number, revealAll: boolean): Set<PlaceId> | null {
  if (revealAll) return null;
  const live = positions.filter((p) => !p.claimed && !p.product.settled && !travelled.has(p.id) && p.product.expiryTs > nowSec);
  if (!live.length) return null;
  const keep = new Set<PlaceId>();
  for (const p of live) { const j = journeyFor(p.product.assetId); keep.add(j.from); keep.add(j.to); }
  return keep;
}
