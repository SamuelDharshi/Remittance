// Corridor table (PRD §3.2). σ and rateDiff are INDICATIVE — refresh them weekly (§4.4).
// Settlement kind is a product decision (§5.4): pyth = free-floating, read from a public oracle;
// attested = official published rate, archived + signed by the keeper (trusted operator).

export type Settlement = { kind: "pyth"; feedId: string } | { kind: "attested"; adapter: string; sourceName: string };

export type Corridor = {
  id: string; // "usdmxn"
  base: "USD";
  quote: string; // "MXN"
  label: string; // "Pesos your family receives"
  quoteSymbol: string; // "MX$"
  locale: string; // for number formatting
  sigma: number; // annualised, decimal
  rateDiff: number; // r_quote − r_usd, annualised decimal
  managed: boolean;
  settlement: Settlement;
  tenorsDays: number[];
  minDelivered: number; // in quote currency
  maxDelivered: number;
  enabled: boolean;
  note?: string;
};

// Pyth Hermes feed ids — verified 2026-12-08 via /v2/price_feeds?asset_type=fx (docs/VERIFIED.md §2).
const PYTH = {
  usdmxn: "e13b1c1ffb32f34e1be9545583f01ef385fde7f42ee66049d30570dc866b77ca",
  usdinr: "0ac0f9a2886fc2dd708bc66cc2cea359052ce89d324f45d95fadbc6c4fcf1809",
  usdphp: "2bda7f268b52bfbc3f2e124c31445247647350db313caadc6771e6299e0a68c9",
  usdbrl: "d2db4dbf1aea74e0f666b0e8f73b9580d407f5e5cf931940b06dc633d7a95906",
  usdtry: "032a2eba1c2635bf973e95fb62b2c0705c1be2603b9572cc8d5edeaf8744e058",
} as const;

const attested = (adapter: string, sourceName: string): Settlement => ({ kind: "attested", adapter, sourceName });

export const CORRIDORS: Corridor[] = [
  { id: "usdmxn", base: "USD", quote: "MXN", label: "Pesos your family receives", quoteSymbol: "MX$", locale: "es-MX", sigma: 0.13, rateDiff: 0.035, managed: false, settlement: { kind: "pyth", feedId: PYTH.usdmxn }, tenorsDays: [14, 30], minDelivered: 1_000, maxDelivered: 100_000, enabled: true, note: "Largest flow, meaningful premium. Lead corridor." },
  { id: "usdinr", base: "USD", quote: "INR", label: "Rupees your family receives", quoteSymbol: "₹", locale: "en-IN", sigma: 0.05, rateDiff: 0.025, managed: false, settlement: { kind: "pyth", feedId: PYTH.usdinr }, tenorsDays: [14, 30], minDelivered: 5_000, maxDelivered: 400_000, enabled: true, note: "Nearly free — the rupee barely moves. Don't oversell." },
  { id: "usdphp", base: "USD", quote: "PHP", label: "Pesos your family receives", quoteSymbol: "₱", locale: "en-PH", sigma: 0.07, rateDiff: 0.02, managed: false, settlement: { kind: "pyth", feedId: PYTH.usdphp }, tenorsDays: [14, 30], minDelivered: 2_000, maxDelivered: 300_000, enabled: true },
  { id: "usdbrl", base: "USD", quote: "BRL", label: "Reais your family receives", quoteSymbol: "R$", locale: "pt-BR", sigma: 0.16, rateDiff: 0.07, managed: false, settlement: { kind: "pyth", feedId: PYTH.usdbrl }, tenorsDays: [14, 30], minDelivered: 500, maxDelivered: 50_000, enabled: true },
  { id: "usdtry", base: "USD", quote: "TRY", label: "Lira your family receives", quoteSymbol: "₺", locale: "tr-TR", sigma: 0.25, rateDiff: 0.36, managed: false, settlement: { kind: "pyth", feedId: PYTH.usdtry }, tenorsDays: [14, 30], minDelivered: 5_000, maxDelivered: 500_000, enabled: true },

  // One corridor per island on the world map. σ and rateDiff are indicative assumptions (not in PRD §3.2).
  { id: "usdsgd", base: "USD", quote: "SGD", label: "Singapore dollars received", quoteSymbol: "S$", locale: "en-SG", sigma: 0.05, rateDiff: -0.02, managed: false, settlement: { kind: "pyth", feedId: "396a969a9c1480fa15ed50bc59149e2c0075a72fe8f458ed941ddec48bdb4918" }, tenorsDays: [14, 30], minDelivered: 50, maxDelivered: 20000, enabled: true },
  { id: "usdmyr", base: "USD", quote: "MYR", label: "Ringgit your family receives", quoteSymbol: "RM", locale: "ms-MY", sigma: 0.07, rateDiff: -0.01, managed: false, settlement: { kind: "pyth", feedId: "6049eac22964b1ac2119e54c98f3caa165817d84273a121ee122fafb664a8094" }, tenorsDays: [14, 30], minDelivered: 100, maxDelivered: 50000, enabled: true },
  { id: "usdjpy", base: "USD", quote: "JPY", label: "Yen your family receives", quoteSymbol: "¥", locale: "ja-JP", sigma: 0.1, rateDiff: -0.035, managed: false, settlement: { kind: "pyth", feedId: "ef2c98c804ba503c6a707e38be4dfbb16683775f195b091252bf24693042fd52" }, tenorsDays: [14, 30], minDelivered: 5000, maxDelivered: 2000000, enabled: true },
  { id: "usdcny", base: "USD", quote: "CNY", label: "Yuan your family receives", quoteSymbol: "CN¥", locale: "zh-CN", sigma: 0.035, rateDiff: -0.02, managed: false, settlement: { kind: "pyth", feedId: "4a134870158ad1ea98bc4e4eb8e4ca824a32e69d4f3da380377c09936ba23954" }, tenorsDays: [14, 30], minDelivered: 300, maxDelivered: 100000, enabled: true },
  { id: "usdtwd", base: "USD", quote: "TWD", label: "Taiwan dollars received", quoteSymbol: "NT$", locale: "zh-TW", sigma: 0.06, rateDiff: -0.025, managed: false, settlement: { kind: "pyth", feedId: "489f02f2f13584026d63fd397c80ed3b414a2820c4d43da0306fc007fcd5a8e0" }, tenorsDays: [14, 30], minDelivered: 1000, maxDelivered: 400000, enabled: true },
  { id: "usdvnd", base: "USD", quote: "VND", label: "Dong your family receives", quoteSymbol: "₫", locale: "vi-VN", sigma: 0.035, rateDiff: 0.005, managed: false, settlement: { kind: "pyth", feedId: "325e6af848703dacd63f82091d119a3ec8669bb9441b337e821e749f3edd5381" }, tenorsDays: [14, 30], minDelivered: 1000000, maxDelivered: 300000000, enabled: true },

  // Attested corridors: the highest-pain pairs, which Pyth does not carry. Disabled until a per-corridor
  // adapter has been verified against the central bank's actual publication (§5.4 — never invent an API).
  { id: "usdbdt", base: "USD", quote: "BDT", label: "Taka your family receives", quoteSymbol: "৳", locale: "bn-BD", sigma: 0.07, rateDiff: 0.05, managed: true, settlement: attested("manual", "Bangladesh Bank reference rate"), tenorsDays: [14, 30], minDelivered: 5_000, maxDelivered: 500_000, enabled: false },
  { id: "usdkes", base: "USD", quote: "KES", label: "Shillings your family receives", quoteSymbol: "KSh", locale: "en-KE", sigma: 0.08, rateDiff: 0.06, managed: false, settlement: attested("manual", "CBK indicative rate"), tenorsDays: [14, 30], minDelivered: 5_000, maxDelivered: 500_000, enabled: false },
  { id: "usdpkr", base: "USD", quote: "PKR", label: "Rupees your family receives", quoteSymbol: "Rs", locale: "ur-PK", sigma: 0.1, rateDiff: 0.07, managed: true, settlement: attested("manual", "SBP interbank closing rate"), tenorsDays: [14, 30], minDelivered: 10_000, maxDelivered: 1_000_000, enabled: false },
  { id: "usdghs", base: "USD", quote: "GHS", label: "Cedis your family receives", quoteSymbol: "GH₵", locale: "en-GH", sigma: 0.25, rateDiff: 0.21, managed: false, settlement: attested("manual", "Bank of Ghana reference rate"), tenorsDays: [14, 30], minDelivered: 500, maxDelivered: 50_000, enabled: false },
  { id: "usdngn", base: "USD", quote: "NGN", label: "Naira your family receives", quoteSymbol: "₦", locale: "en-NG", sigma: 0.28, rateDiff: 0.18, managed: true, settlement: attested("manual", "CBN NFEM closing rate"), tenorsDays: [14, 30], minDelivered: 50_000, maxDelivered: 5_000_000, enabled: false, note: "Official fix vs parallel rate is an open product decision (§5.5, §19.2)." },
  { id: "usdegp", base: "USD", quote: "EGP", label: "Pounds your family receives", quoteSymbol: "E£", locale: "ar-EG", sigma: 0.3, rateDiff: 0.2, managed: true, settlement: attested("manual", "CBE closing rate"), tenorsDays: [14, 30], minDelivered: 2_000, maxDelivered: 200_000, enabled: false },
];

export const getCorridor = (id: string): Corridor | undefined => CORRIDORS.find((c) => c.id === id);
export const enabledCorridors = (): Corridor[] => CORRIDORS.filter((c) => c.enabled);

/** Managed corridors never lock a tenor longer than 30 days in v1 (§3.4). */
export function tenorAllowed(c: Corridor, days: number): boolean {
  return c.tenorsDays.includes(days) && (!c.managed || days <= 30);
}

export function formatQuote(c: Corridor, amount: number): string {
  return `${c.quoteSymbol}${amount.toLocaleString(c.locale, { maximumFractionDigits: 0 })}`;
}
