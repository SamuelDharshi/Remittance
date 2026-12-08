import type { P } from "../useProducts";

export type DistrictId = "airport" | "money" | "demo";
const WEST = ["usdmxn", "usdbrl", "usdtry"];

export const DISTRICTS: Record<DistrictId, { label: string; title: string; blurb: string; pos: [number, number]; has: (p: P) => boolean; empty: string }> = {
  airport: { label: "Mexico, Brazil, Türkiye", title: "Send west", blurb: "Guarantee the pesos, reais or lira that arrive.", pos: [-6.2, 1.6], has: (p) => !p.demo && WEST.includes(p.assetId), empty: "No lock on sale here right now." },
  money: { label: "India, Philippines and Asia", title: "Send to Asia", blurb: "Guarantee what your family receives.", pos: [6, 0.8], has: (p) => !p.demo && !WEST.includes(p.assetId), empty: "No lock on sale here right now." },
  demo: { label: "Quick demo: short locks", title: "Quick demo", blurb: "Short locks, so you can see one settle.", pos: [0.4, -6.4], has: (p) => p.demo, empty: "No demo lock is open right now." },
};
export const IDS = Object.keys(DISTRICTS) as DistrictId[];
export const districtOf = (p: P) => IDS.find((d) => DISTRICTS[d].has(p));
export const productsIn = (d: DistrictId, products: P[]) => products.filter(DISTRICTS[d].has);
export type Marks = Partial<Record<DistrictId, { open: number; paid: boolean }>>;
