export type FeedRow = {
  id: string; // corridor id
  label: string;
  quote: string;
  quoteSymbol: string;
  locale: string;
  enabled: boolean;
  managed: boolean;
  price: number | null; // quote currency per USD
  sourceName: string;
  premiumPct: number; // indicative, 14 days
  capPct: number; // 14 days
  products: { productId: string; expiryTs: number; tenorDays: number; demo: boolean }[]; // open now
};
