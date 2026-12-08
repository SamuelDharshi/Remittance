import type { Fare, FlightProduct } from "./flights";

export type FlightView = Omit<FlightProduct, "status"> & { status: "open" | "closed" | "expired" | "resolved"; live: Fare; held: number };

export type FlightQuote = {
  productId: string;
  travellers: number;
  fare: number; // per traveller, USD
  notional: number;
  premiumUsd: number;
  maxPayout: number;
  rungs: { index: number; usdcInRaw: number; minOutRaw: number }[];
  payoutTable: { risePct: number; payout: number; extraCost: number }[];
};
