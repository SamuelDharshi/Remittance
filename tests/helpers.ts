import { Phi, } from "@/lib/pricing";
import { phi, phiInv } from "@pm-amm/sdk/math";
import type { CurveState } from "@/lib/pmamm";

/** Reserves satisfying the pm-AMM invariant at a given price: y−x = L·z, y = (y−x)Φ(z) + Lφ(z), z = Φ⁻¹(p). */
export function curveAt(price: number, lEff: number): CurveState {
  const z = phiInv(price);
  const y = lEff * z * Phi(z) + lEff * phi(z);
  const x = y - lEff * z;
  return { price, lEff, reserveYes: x, reserveNo: y, resolved: false, endTs: 0 };
}
