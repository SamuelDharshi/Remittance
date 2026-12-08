// Remittance World: fourteen places on their own islands. You walk on an island and fly between them.
export type V = [number, number]; // x, z
export type PlaceId = "mexico" | "manila" | "chennai" | "singapore" | "malaysia" | "tokyo" | "china" | "istanbul" | "portugal" | "taiwan" | "vietnam" | "rio" | "lagos" | "zug";

export const SIZE: V = [18, 16];
const SPOT: V = [0, 4.5];

type Place = { c: V; ground: string; accent: string; name: string; country: string; title: string; text: string; cta: string };
/** A corridor island: short plain words for the money that arrives. */
const send = (country: string, title: string, text: string) => ({ country, title, text, cta: "See locks" });

export const PLACES: Record<PlaceId, Place> = {
  // home: Zug, where the Solana Foundation is based (we are not affiliated with it)
  zug: { c: [44, 40], ground: "#b8c99a", accent: "#d52b1e", name: "Zug", country: "Switzerland", title: "Home: Zug", text: "The Solana Foundation is based here. We are not affiliated with it. Fly anywhere from home.", cta: "Fly" },
  portugal: { c: [-130, 5], ground: "#e8c48f", accent: "#1f6fb2", name: "Lisbon", country: "Portugal", title: "About Remittance", text: "Pays in steps. Stops at the cap. We don't send your money.", cta: "About" },
  istanbul: { c: [-84, -40], ground: "#f1d6a4", accent: "#d5372f", name: "Istanbul", ...send("Türkiye", "Lira to Türkiye", "Guarantee the lira your family receives.") },
  manila: { c: [-40, -84], ground: "#edc27c", accent: "#0f8a6e", name: "Manila", ...send("Philippines", "Pesos to the Philippines", "Guarantee the pesos your family receives.") },
  chennai: { c: [5, -130], ground: "#e6b273", accent: "#e2562b", name: "Chennai", ...send("India", "Rupees to India", "Guarantee the rupees your family in India receives.") },
  rio: { c: [-44, 44], ground: "#e9cf94", accent: "#1c8c8c", name: "Rio de Janeiro", ...send("Brazil", "Reais to Brazil", "Guarantee the reais your family receives.") },
  lagos: { c: [-89, 89], ground: "#d3bd7c", accent: "#2e8b57", name: "Lagos", country: "Nigeria", title: "Naira to Nigeria", text: "Needs a verified official-rate feed. It would settle through a trusted operator. Roadmap.", cta: "See status" },
  mexico: { c: [0, 0], ground: "#dcbb92", accent: "#d63a7c", name: "Mexico City", ...send("Mexico", "Pesos to Mexico", "Guarantee the pesos your family receives.") },
  singapore: { c: [44, -44], ground: "#b9cf9a", accent: "#d64541", name: "Singapore", ...send("Singapore", "Money to Singapore", "Guarantee the Singapore dollars that arrive.") },
  malaysia: { c: [89, -89], ground: "#c3c98c", accent: "#e8a020", name: "Kuala Lumpur", ...send("Malaysia", "Ringgit to Malaysia", "Guarantee the ringgit your family receives.") },
  vietnam: { c: [-5, 130], ground: "#a8c581", accent: "#c8372d", name: "Vietnam", ...send("Vietnam", "Dong to Vietnam", "Guarantee the dong your family receives.") },
  taiwan: { c: [40, 84], ground: "#c2c9a6", accent: "#12877f", name: "Taipei", ...send("Taiwan", "Money to Taiwan", "Guarantee the Taiwan dollars that arrive.") },
  china: { c: [84, 40], ground: "#e2c296", accent: "#c2431f", name: "Shanghai", ...send("China", "Yuan to China", "Guarantee the yuan your family receives.") },
  tokyo: { c: [130, -5], ground: "#d8c8b8", accent: "#ee6a5f", name: "Tokyo", ...send("Japan", "Yen to Japan", "Guarantee the yen your family receives.") },
};

const CODES: Record<PlaceId, string> = { mexico: "mx", manila: "ph", chennai: "in", singapore: "sg", malaysia: "my", tokyo: "jp", china: "cn", istanbul: "tr", portugal: "pt", taiwan: "tw", vietnam: "vn", rio: "br", lagos: "ng", zug: "ch" };
export const flagOf = (id: PlaceId) => `/flags/${CODES[id]}.svg`;

/** Corridor ids sold on each island. Zug is home; Portugal is the about page. */
export const MARKETS: Record<PlaceId, string[]> = {
  mexico: ["usdmxn"], manila: ["usdphp"], chennai: ["usdinr"], singapore: ["usdsgd"], malaysia: ["usdmyr"], tokyo: ["usdjpy"],
  china: ["usdcny"], istanbul: ["usdtry"], portugal: [], taiwan: ["usdtwd"], vietnam: ["usdvnd"], rio: ["usdbrl"], lagos: ["usdngn"], zug: [],
};
export const HOME: PlaceId = "zug";

export const IDS = Object.keys(PLACES) as PlaceId[];
export const spotOf = (id: PlaceId): V => [PLACES[id].c[0] + SPOT[0], PLACES[id].c[1] + SPOT[1]];

export function islandAt([x, z]: V): PlaceId | null {
  return IDS.find((id) => Math.abs(x - PLACES[id].c[0]) <= SIZE[0] / 2 && Math.abs(z - PLACES[id].c[1]) <= SIZE[1] / 2) ?? null;
}
const nearest = ([x, z]: V) => [...IDS].sort((a, b) => Math.hypot(x - PLACES[a].c[0], z - PLACES[a].c[1]) - Math.hypot(x - PLACES[b].c[0], z - PLACES[b].c[1]))[0];

/** Walking only works within one island; anywhere else is a flight. */
export function route(from: V, to: V): V[] {
  const b = islandAt(to);
  return b && b === (islandAt(from) ?? nearest(from)) ? [to] : [];
}
export const cityAt = (p: V) => islandAt(p) ?? nearest(p);
