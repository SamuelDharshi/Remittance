"use client";
// All thirteen places, always in reach. One click flies you there.
import { useState } from "react";
import { EyeOff, Home, MapPinned, Plane, X } from "lucide-react";
import { useFeed, fmtRate, shortName } from "../useFeed";
import { Flag } from "./Flag";
import { HOME, IDS, MARKETS, PLACES, type PlaceId } from "./map";

export function PlacesBar({ here, flyingTo, seen, onPick, visible, onReveal }: { here: PlaceId; flyingTo: PlaceId | null; seen: Set<PlaceId>; onPick: (id: PlaceId) => void; visible: Set<PlaceId> | null; onReveal: () => void }) {
  const { rows } = useFeed();
  const [open, setOpen] = useState(true);
  const order = [HOME, ...IDS.filter((i) => i !== HOME)];
  if (!open) return <button aria-label="Show places" onClick={() => setOpen(true)} className="absolute z-30 flex min-h-11 items-center gap-2 rounded-2xl border border-ink/10 bg-surface px-4 py-2.5 text-sm font-semibold shadow-xl max-md:bottom-2 max-md:left-2 md:left-4 md:top-36 lg:top-20"><MapPinned size={16} />Places</button>;
  return (
    <nav aria-label="Places" className="absolute z-30 flex touch-auto border border-ink/10 bg-surface shadow-xl max-md:inset-x-2 max-md:bottom-2 max-md:rounded-2xl md:bottom-4 md:left-4 md:top-36 md:w-64 md:flex-col md:rounded-[20px] lg:top-20">
      <div className="hidden items-center justify-between py-1 pl-4 pr-2 md:flex">
        <h2 className="text-base">Places</h2>
        <span className="mono ml-auto mr-1 text-xs text-clay">{seen.size}/{IDS.length} visited</span>
        <button aria-label="Close places" onClick={() => setOpen(false)} className="grid h-11 w-11 place-items-center rounded-lg text-clay hover:bg-white"><X size={16} /></button>
      </div>
      {visible && <button onClick={onReveal} className="mx-2 mb-1 hidden min-h-11 items-center gap-2 rounded-xl bg-white px-3 py-2 text-left text-xs font-semibold md:flex"><EyeOff size={14} className="shrink-0" />Other countries are hidden while a lock is live. Show all</button>}
      <ul className="flex min-w-0 flex-1 gap-1 overflow-auto p-2 md:flex-col">
        {visible && <li className="shrink-0 md:hidden"><button aria-label="Show all countries" onClick={onReveal} className="flex h-full min-h-11 items-center gap-2 rounded-2xl bg-white px-3 text-xs font-semibold"><EyeOff size={14} />Show all</button></li>}
        {order.map((id) => {
          const row = rows.find((r) => MARKETS[id].includes(r.id));
          const current = id === here && !flyingTo;
          const covered = !!visible && !visible.has(id);
          const line = covered ? "Hidden" : current ? "You are here" : row?.price != null ? `${shortName(row)} ${fmtRate(row.price)}` : row && !row.enabled ? "Coming soon" : MARKETS[id].length ? "Fly here" : "About";
          return (
            <li key={id} className="shrink-0">
              <button disabled={covered} onClick={() => onPick(id)} aria-label={`${PLACES[id].name}, ${PLACES[id].country}: ${line}`} aria-current={current ? "location" : undefined} className={`flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 py-2 text-left hover:bg-white disabled:opacity-40 disabled:hover:bg-transparent ${current ? "bg-lock-soft" : ""} ${flyingTo === id ? "animate-pulse bg-lock-soft motion-reduce:animate-none" : ""}`}>
                <Flag id={id} className="h-5 w-7 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block whitespace-nowrap text-sm font-semibold">{PLACES[id].name}</span>
                  <span className="mono block whitespace-nowrap text-[10px] text-clay">{line}</span>
                </span>
                {covered ? <EyeOff size={15} className="shrink-0 text-clay/60" /> : id === HOME ? <Home size={15} className="shrink-0 text-lock" /> : <Plane size={15} className={`shrink-0 ${seen.has(id) ? "text-lock" : "text-clay/60"}`} />}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
