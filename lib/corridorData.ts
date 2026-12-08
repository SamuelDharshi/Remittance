// Server-only: gathers the inputs for corridorRows(). Reads the chain (read-only) at most every 30s.
import { CENTRAL_BANK_EVENTS } from "@/config/calendar";
import { CORRIDORS } from "@/config/corridors";
import { corridorRows, type CorridorRow } from "./corridorStatus";
import { readBook, type Book } from "./exposure";
import { loadFlights } from "./flights";
import { newConnection } from "./pmamm";
import { loadProducts, loadResolutionLog } from "./products";
import { simPayer } from "./server";

export type CorridorData = { at: number; navUsd: number | null; rows: CorridorRow[] };

let cache: { at: number; book: Book } | null = null;

export async function loadCorridorData(): Promise<CorridorData> {
  const now = Math.floor(Date.now() / 1000);
  const products = loadProducts();
  let book: Book | null = cache && now - cache.at < 30 ? cache.book : null;
  if (!book) {
    try {
      book = await readBook(newConnection(), products, simPayer(), now, loadFlights());
      cache = { at: now, book };
    } catch {
      book = null; // shown as "unavailable", never as zero exposure
    }
  }
  const rows = corridorRows({ corridors: CORRIDORS, products, log: loadResolutionLog(), book, nowTs: now, events: CENTRAL_BANK_EVENTS, pythKey: !!process.env.PYTH_API_KEY });
  return { at: now, navUsd: book?.navUsd ?? null, rows };
}
