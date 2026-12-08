"use client";
import { useEffect, useState } from "react";
import type { FeedRow } from "@/lib/feedTypes";
export type { FeedRow };

type State = { at: number; rows: FeedRow[]; history: Record<string, number[]> };
let state: State = { at: 0, rows: [], history: {} };
const subs = new Set<(s: State) => void>();
let timer: ReturnType<typeof setInterval> | null = null;

async function pull() {
  try {
    const j = (await (await fetch("/api/feed", { cache: "no-store" })).json()) as { at: number; rows: FeedRow[] };
    const history = { ...state.history };
    for (const r of j.rows) if (r.price != null) history[r.id] = [...(history[r.id] ?? []), r.price].slice(-40);
    state = { at: j.at, rows: j.rows, history };
    subs.forEach((f) => f(state));
  } catch { /* keep the last good data */ }
}

/** One shared poller for every component that shows live rates. */
export function useFeed(): State {
  const [s, set] = useState<State>(state);
  useEffect(() => {
    subs.add(set);
    if (!timer) { pull(); timer = setInterval(pull, 20_000); } else set(state);
    return () => { subs.delete(set); if (!subs.size && timer) { clearInterval(timer); timer = null; } };
  }, []);
  return s;
}

export const fmtRate = (n: number) => (n >= 1000 ? Math.round(n).toLocaleString("en-US") : n.toFixed(n >= 100 ? 2 : 3));
export const shortName = (r: Pick<FeedRow, "quote">) => `USD/${r.quote}`;
