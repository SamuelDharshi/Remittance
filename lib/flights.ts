// Flight fare products: fare source (SerpApi, Google Flights), evidence, and the file store. Server only.
import fs from "node:fs";
import path from "node:path";
import { sha256 } from "./sources/attested";

export type Itinerary = { price: number; airline: string; flights: string; stops: number; departs: string; arrives: string; durationMin: number };
export type Fare = Itinerary & { from: string; to: string; date: string; fetchedAt: number; rawHash: string };

export type FlightProduct = {
  id: string;
  from: string;
  to: string;
  date: string; // travel date, YYYY-MM-DD
  createdTs: number;
  expiryTs: number;
  closesAt: number;
  fareAtCreation: Fare;
  cap: number;
  sigma: number;
  rungs: { index: number; strike: number; rungNotionalPerUnit: number; market: string; yesMint: string; noMint: string; seedUsdc: number }[];
  settlement?: Fare;
  resolutionLog?: { rung: number; side: "yes" | "no"; tx: string }[];
  status: "open" | "resolved";
  internal?: boolean; // team settlement test, shown only to a wallet that holds it
};

export const CITIES: Record<string, string> = { MAA: "Chennai", DXB: "Dubai" };

const DATA = path.join(process.cwd(), "data");
const FILE = path.join(DATA, "flights.json");

export const loadFlights = (): FlightProduct[] => {
  try { return JSON.parse(fs.readFileSync(FILE, "utf8")) as FlightProduct[]; } catch { return []; }
};
export const saveFlights = (f: FlightProduct[]): void => { fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(f, null, 2)); };

export const flightStatus = (p: FlightProduct, now: number) => (p.status === "resolved" ? "resolved" : now >= p.expiryTs ? "expired" : now >= p.closesAt ? "closed" : "open") as "open" | "closed" | "expired" | "resolved";

type SerpLeg = { airline: string; flight_number: string; departure_airport: { id: string; time: string }; arrival_airport: { id: string; time: string } };
type SerpOption = { price?: number; total_duration: number; flights: SerpLeg[] };

/** Cheapest one-way economy fare for 1 adult. The pinned query is: route, date, economy, 1 adult, cheapest. */
export async function fetchFare(from: string, to: string, date: string): Promise<{ fare: Fare; evidence: string }> {
  if (!process.env.SERPAPI_KEY) throw new Error("SERPAPI_KEY is not set");
  const query = { engine: "google_flights", departure_id: from, arrival_id: to, outbound_date: date, type: "2", adults: "1", travel_class: "1", currency: "USD", hl: "en" };
  const res = await fetch(`https://serpapi.com/search.json?${new URLSearchParams({ ...query, api_key: process.env.SERPAPI_KEY })}`, { cache: "no-store" });
  const body = (await res.json()) as { error?: string; best_flights?: SerpOption[]; other_flights?: SerpOption[] };
  if (!res.ok || body.error) throw new Error(`fare search failed: ${body.error ?? res.status}`);
  const options = [...(body.best_flights ?? []), ...(body.other_flights ?? [])].filter((o) => (o.price ?? 0) > 0).sort((a, b) => a.price! - b.price!);
  const o = options[0];
  if (!o) throw new Error("no priced flights for this route and date");
  const fetchedAt = Math.floor(Date.now() / 1000);
  // evidence = the query (never the key) and the priced options exactly as returned
  const evidence = JSON.stringify({ query, fetchedAt, options: options.slice(0, 5) });
  const first = o.flights[0], last = o.flights[o.flights.length - 1];
  return {
    evidence,
    fare: {
      from, to, date, fetchedAt, rawHash: sha256(evidence), price: o.price!, airline: first.airline,
      flights: o.flights.map((f) => f.flight_number).join(", "), stops: o.flights.length - 1,
      departs: first.departure_airport.time, arrives: last.arrival_airport.time, durationMin: o.total_duration,
    },
  };
}

// Searches cost money, so the live fare shown on the page is cached for 30 minutes.
const cache = new Map<string, Fare>();
export async function liveFare(p: FlightProduct): Promise<Fare> {
  const key = `${p.from}-${p.to}-${p.date}`;
  const hit = cache.get(key);
  const now = Math.floor(Date.now() / 1000);
  if (hit && now - hit.fetchedAt < 1800) return hit;
  if (now - p.fareAtCreation.fetchedAt < 1800) return p.fareAtCreation;
  const { fare } = await fetchFare(p.from, p.to, p.date);
  cache.set(key, fare);
  return fare;
}
