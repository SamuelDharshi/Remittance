"use client";
import { useEffect, useState } from "react";
import type { Catalogue, P } from "@/lib/view";
export type { Catalogue, P };

export function useCatalogue(all = false) {
  const [data, setData] = useState<Catalogue | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let dead = false;
    (async () => {
      // a slow or dropped request is retried, never left as a blank page
      for (let i = 0; i < 4 && !dead; i++) {
        try {
          const r = await fetch(`/api/products${all ? "?all=1" : ""}`, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
          if (!r.ok) throw new Error(`status ${r.status}`);
          const j = await r.json();
          if (!dead) { setData(j); setError(null); }
          return;
        } catch (e) {
          if (i === 3 && !dead) setError(String(e));
          else await new Promise((res) => setTimeout(res, 1500 * (i + 1)));
        }
      }
    })();
    return () => { dead = true; };
  }, [all]);
  return { data, error };
}

export function timeLeft(ts: number) {
  const s = Math.max(0, Math.floor(ts - Date.now() / 1000));
  if (s >= 86400) return `${Math.round(s / 86400)} days`;
  if (s >= 3600) return `${Math.round(s / 3600)} h`;
  return `${Math.floor(s / 60)}m ${s % 60}s`;
}
