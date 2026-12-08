import type { P } from "./view";

export type Position = {
  id: string; // product id
  productId: string;
  notional: number; // USD
  guaranteed: number; // quote currency at the product's reference rate
  maxPayout: number; // USD
  claimed: boolean;
  live: number | null; // current (or settlement) rate
  payoutIfNow: number | null; // USD
  product: P;
};
