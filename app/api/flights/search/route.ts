import { z } from "zod";
import { fetchFare, type Fare } from "@/lib/flights";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Every search costs the operator money, so results are cached and new searches are capped.
const CACHE_SECS = 1800, PER_DAY = 40, PER_IP_HOUR = 8;
const cache = new Map<string, { at: number; fare: Fare | null }>();
let day: number[] = [];
const byIp = new Map<string, number[]>();

const code = z.string().regex(/^[A-Z]{3}$/);
const Query = z.object({ from: code, to: code, date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });
const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function GET(req: Request) {
  const q = Query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!q.success) return fail("Enter two 3-letter airport codes and a date.", 400);
  const { from, to, date } = q.data;
  if (from === to) return fail("Choose two different airports.", 400);
  const now = Math.floor(Date.now() / 1000), travel = Date.parse(`${date}T23:59:59Z`) / 1000;
  if (!(travel > now && travel < now + 330 * 86_400)) return fail("Choose a date in the next 11 months.", 400);

  const key = `${from}-${to}-${date}`, hit = cache.get(key);
  if (hit && now - hit.at < CACHE_SECS) return Response.json({ fare: hit.fare });

  const ip = req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "local";
  const mine = (byIp.get(ip) ?? []).filter((t) => now - t < 3600);
  day = day.filter((t) => now - t < 86_400);
  if (mine.length >= PER_IP_HOUR || day.length >= PER_DAY) return fail("Too many fare searches for now. Try again later.", 429);
  byIp.set(ip, [...mine, now]);
  day.push(now);
  if (cache.size > 200) cache.clear();

  try {
    const { fare } = await fetchFare(from, to, date);
    cache.set(key, { at: now, fare });
    return Response.json({ fare });
  } catch (e) {
    // "no flights" is an answer worth caching; anything else is a fault we should not remember
    if (/no priced flights|any results/i.test((e as Error).message)) {
      cache.set(key, { at: now, fare: null });
      return Response.json({ fare: null });
    }
    console.error("fare search:", (e as Error).message);
    return fail("The fare search is not available right now.", 502);
  }
}
