"use client";
// All thirteen places, always in reach. One click flies you there. Home first, then places with an open lock.
import { useState } from "react";
import { EyeOff, Home, MapPin, MapPinned, X } from "lucide-react";
import { getCorridor } from "@/config/corridors";
import { useFeed, fmtRate, shortName, type FeedRow } from "../useFeed";
import { Flag } from "./Flag";
import { HOME, IDS, MARKETS, PLACES, type PlaceId } from "./map";

const CHIP = { "Open now": "bg-emerald-100 text-emerald-900", "Between locks": "bg-amber-100 text-amber-900", "Coming soon": "bg-slate-200 text-slate-800", About: "bg-sky-100 text-sky-900", Home: "bg-red-100 text-red-900" };

/** Null until the feed has answered. */
function statusOf(id: PlaceId, row: FeedRow | undefined): keyof typeof CHIP | null {
  const corridor = getCorridor(MARKETS[id][0] ?? "");
  if (id === HOME) return "Home";
  if (!corridor) return "About";
  if (!corridor.enabled) return "Coming soon";
  return row ? (row.products.length ? "Open now" : "Between locks") : null;
}

export function PlacesBar({ here, flyingTo, seen, onPick, visible, onReveal }: { here: PlaceId; flyingTo: PlaceId | null; seen: Set<PlaceId>; onPick: (id: PlaceId) => void; visible: Set<PlaceId> | null; onReveal: () => void }) {
  const { rows } = useFeed();
  const [open, setOpen] = useState(true);
  const rowOf = (id: PlaceId) => rows.find((r) => MARKETS[id].includes(r.id));
  const rank = (id: PlaceId) => (id === HOME ? 0 : statusOf(id, rowOf(id)) === "Open now" ? 1 : 2);
  const order = [...IDS].sort((a, b) => rank(a) - rank(b));
  if (!open) return <button aria-label="Show places" onClick={() => setOpen(true)} className="absolute z-30 flex min-h-11 items-center gap-2 rounded-2xl border border-ink/10 bg-surface px-4 py-2.5 text-sm font-semibold shadow-xl max-md:bottom-2 max-md:left-2 md:left-4 md:top-36 lg:top-20"><MapPinned size={16} />Places</button>;
  return (
    <nav aria-label="Places" className="absolute z-30 flex touch-auto border border-ink/10 bg-surface shadow-xl max-md:inset-x-2 max-md:bottom-2 max-md:rounded-2xl md:bottom-4 md:left-4 md:top-36 md:w-64 md:flex-col md:rounded-xl lg:top-20">
      <div className="hidden items-center justify-between py-1 pl-4 pr-2 md:flex">
        <h2 className="text-base">Places</h2>
        <span className="mono ml-auto mr-1 text-xs text-clay">{seen.size}/{IDS.length} visited</span>
        <button aria-label="Close places" onClick={() => setOpen(false)} className="grid h-11 w-11 place-items-center rounded-lg text-clay hover:bg-white"><X size={16} /></button>
      </div>
      {visible && <button onClick={onReveal} className="mx-2 mb-1 hidden min-h-11 items-center gap-2 rounded-xl bg-white px-3 py-2 text-left text-xs font-semibold md:flex"><EyeOff size={14} className="shrink-0" />Other countries are hidden while a lock is live. Show all</button>}
      <ul className="flex min-w-0 flex-1 gap-1 overflow-auto p-2 md:flex-col">
        {visible && <li className="shrink-0 md:hidden"><button aria-label="Show all countries" onClick={onReveal} className="flex h-full min-h-11 items-center gap-2 rounded-2xl bg-white px-3 text-xs font-semibold"><EyeOff size={14} />Show all</button></li>}
        {order.map((id) => {
          const row = rowOf(id);
          const status = statusOf(id, row);
          const current = id === here && !flyingTo;
          const covered = !!visible && !visible.has(id);
          const rate = row?.price != null ? `${shortName(row)} ${fmtRate(row.price)}` : null;
          const label = [`${PLACES[id].name}, ${PLACES[id].country}`, rate, covered ? "Hidden" : status, current ? "You are here" : null, seen.has(id) ? "Visited" : null].filter(Boolean).join(". ");
          return (
            <li key={id} className="shrink-0">
              <button disabled={covered} onClick={() => onPick(id)} aria-label={label} aria-current={current ? "location" : undefined} className={`flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 py-2 text-left hover:bg-white disabled:opacity-40 disabled:hover:bg-transparent ${current ? "bg-lock-soft" : ""} ${flyingTo === id ? "animate-pulse bg-lock-soft motion-reduce:animate-none" : ""}`}>
                <Flag id={id} className="h-5 w-7 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-1.5 whitespace-nowrap">
                    <span className="text-sm font-semibold">{PLACES[id].name}</span>
                    {PLACES[id].country !== PLACES[id].name && <span className="truncate text-[11px] text-clay">{PLACES[id].country}</span>}
                    {covered ? <EyeOff size={13} className="ml-auto shrink-0 self-center text-clay/60" /> : current ? <MapPin size={13} className="ml-auto shrink-0 self-center text-lock" /> : id === HOME ? <Home size={13} className="ml-auto shrink-0 self-center text-lock" /> : null}
                  </span>
                  <span className="mt-0.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 whitespace-nowrap">
                    {rate && <span className="mono text-[10px] text-clay">{rate}</span>}
                    {status && <span className={`rounded-full px-1.5 py-px text-[10px] font-semibold ${CHIP[status]}`}>{status}</span>}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
