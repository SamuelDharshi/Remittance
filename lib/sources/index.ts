import { getCorridor } from "@/config/corridors";
import { PythSource } from "./pyth";
import { AttestedSource } from "./attested";
import type { PriceSource } from "./types";

export * from "./types";

const pyth = new PythSource();

export function sourceFor(corridorId: string): PriceSource {
  const c = getCorridor(corridorId);
  if (!c) throw new Error(`unknown corridor ${corridorId}`);
  return c.settlement.kind === "pyth" ? pyth : new AttestedSource(process.env.ATTESTOR_PUBKEY);
}

export function settlementLabel(corridorId: string): { kind: "pyth" | "attested"; name: string } {
  const c = getCorridor(corridorId);
  if (!c) throw new Error(`unknown corridor ${corridorId}`);
  return c.settlement.kind === "pyth" ? { kind: "pyth", name: "Pyth oracle" } : { kind: "attested", name: c.settlement.sourceName };
}
