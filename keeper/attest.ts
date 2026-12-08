// Keeper: attest (PRD §5.4) — archive + hash + sign an official-rate observation for an ATTESTED corridor.
//   npm run keeper:attest -- usdngn 1523.40 "CBN NFEM close" path/to/raw-response.json [publishTimeUnix]
//
// `raw-response.json` is the source payload VERBATIM (it is hashed and committed to data/attestations/<corridor>/<ts>.json).
// Only the `manual` adapter exists: per-central-bank fetchers must be verified against the real publication first (§5.4).
import fs from "node:fs";
import { getCorridor } from "@/config/corridors";
import { archiveAttestation, signAttestation, verifyAttestation } from "@/lib/sources/attested";
import { loadKeeper, nowSecs } from "./_env";

const [corridorId, priceArg, sourceName, rawPath, tsArg] = process.argv.slice(2);
if (!corridorId || !priceArg || !sourceName || !rawPath) {
  console.error('usage: keeper:attest -- <corridorId> <price> "<source name>" <raw-file> [publishTime]');
  process.exit(1);
}
const c = getCorridor(corridorId);
if (!c || c.settlement.kind !== "attested") throw new Error(`${corridorId} is not an attested corridor`);
const price = Number(priceArg);
if (!(price > 0)) throw new Error("price must be positive");

const a = signAttestation(loadKeeper().secretKey, { corridorId, price, publishTime: tsArg ? Number(tsArg) : nowSecs(), sourceName, raw: fs.readFileSync(rawPath, "utf8") });
console.log("verify:", verifyAttestation(a));
console.log("archived →", archiveAttestation(a));
