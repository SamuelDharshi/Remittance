"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Home, Minus, Plane, Plus, RotateCcw, Timer, Volume2, VolumeX, X } from "lucide-react";
import { Logo } from "../Logo";
import { LockFlow } from "../LockFlow";
import { WalletButton } from "../WalletButton";
import { timeLeft, useCatalogue } from "../useProducts";
import { walletAddress } from "@/lib/burner";
import type { Position } from "@/lib/positionTypes";
import { DISTRICTS, IDS, districtOf, productsIn, type DistrictId, type Marks } from "./districts";
import { IslandArt } from "./StaticIsland";
import { click, clunk, setSound } from "./sound";
import type { Cam } from "./IslandWorld";

const World = dynamic(() => import("./IslandWorld"), { ssr: false, loading: () => <div className="grid h-full place-items-center"><IslandArt className="w-full max-w-3xl animate-pulse px-6" /></div> });
const ICON = { airport: Plane, money: Home, demo: Timer };
const HOME_VIEW: Cam = { x: 0, z: -0.6, zoom: 38 };
const NAV = [["/market", "Market"], ["/positions", "My locks"], ["/how-it-works", "How it works"], ["/stats", "Stats"], ["/about", "About"], ["/world", "World"], ["/", "Home"]] as const;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const card = "rounded-xl border border-ink/10 bg-surface shadow-xl";

function Panel({ d, onClose, onLocked }: { d: DistrictId; onClose: () => void; onLocked: () => void }) {
  const { data, error } = useCatalogue();
  const list = productsIn(d, data?.products ?? []);
  const [id, setId] = useState("");
  const p = list.find((x) => x.productId === id) ?? list[0];
  return (
    <motion.aside role="dialog" aria-label={DISTRICTS[d].title} initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 40 }} transition={{ type: "spring", stiffness: 240, damping: 28 }}
      className="fixed inset-x-0 bottom-0 z-40 flex max-h-[82dvh] flex-col rounded-t-[20px] border border-ink/10 bg-surface shadow-2xl md:inset-x-auto md:bottom-4 md:right-4 md:top-10 md:max-h-none md:w-[420px] md:rounded-xl">
      <header className="flex items-start justify-between gap-3 p-5 pb-3">
        <div><h2 className="text-2xl">{DISTRICTS[d].title}</h2><p className="mt-1 text-sm">{DISTRICTS[d].blurb}</p></div>
        <button aria-label="Close panel" onClick={onClose} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl hover:bg-ink/5"><X size={18} /></button>
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto px-5 pb-6">
        {!data && !error && <div className="h-40 animate-pulse rounded-2xl bg-ink/5" />}
        {error && <p role="alert">Could not load locks.</p>}
        {data && !p && <p className="card">{DISTRICTS[d].empty}</p>}
        {list.length > 1 && <div className="flex flex-wrap gap-2" role="tablist">{list.map((x) => <button key={x.productId} role="tab" aria-selected={x.productId === p?.productId} onClick={() => { click(); setId(x.productId); }} className={`min-h-11 rounded-xl border border-ink/10 px-3 py-1.5 text-sm font-semibold ${x.productId === p?.productId ? "bg-ink text-surface" : "bg-white/60"}`}>{x.quoteCcy} · {timeLeft(x.expiryTs)}</button>)}</div>}
        {p && <><div className="font-semibold">{p.label} <span className="text-clay">({p.quoteCcy})</span></div><LockFlow key={p.productId} p={p} onLocked={onLocked} /></>}
      </div>
    </motion.aside>
  );
}

export function IslandHome() {
  const router = useRouter();
  const cam = useRef<Cam>({ ...HOME_VIEW });
  const [mode, setMode] = useState<"pending" | "world" | "low" | "static">("pending");
  const [panel, setPanel] = useState<DistrictId | null>(null);
  const [sound, setSnd] = useState(false);
  const [marks, setMarks] = useState<Marks>({});
  const [drop, setDrop] = useState<{ d: DistrictId; born: number } | null>(null);
  const touches = useRef(new Map<number, { x: number; y: number }>());

  useEffect(() => {
    const nav = navigator as Navigator & { deviceMemory?: number };
    const weak = (nav.deviceMemory ?? 8) <= 2 || (nav.hardwareConcurrency ?? 8) <= 2;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const small = window.matchMedia("(max-width: 767px)").matches;
    const gl = !!document.createElement("canvas").getContext("webgl2");
    setMode(!gl || still || weak || small || new URLSearchParams(location.search).has("static") ? "static" : window.innerWidth < 1100 ? "low" : "world");
  }, []);

  const loadMarks = useCallback(async () => {
    const j: { positions?: Position[] } | null = await fetch(`/api/positions?owner=${walletAddress()}`).then((r) => r.json()).catch(() => null);
    if (!j?.positions) return;
    const m: Marks = {};
    for (const pos of j.positions) {
      const d = districtOf(pos.product);
      if (!d) continue;
      const cur = (m[d] ??= { open: 0, paid: false });
      if (!pos.product.settled && !pos.claimed) cur.open++;
      if (pos.product.settled && (pos.payoutIfNow ?? 0) > 0) cur.paid = true;
    }
    setMarks(m);
  }, []);
  useEffect(() => { loadMarks(); const t = setInterval(loadMarks, 30_000); return () => clearInterval(t); }, [loadMarks]);

  const focus = useCallback((d: DistrictId) => { const [x, z] = DISTRICTS[d].pos; cam.current = { x: x + 1.8, z: z - 1.8, zoom: 56 }; }, []);
  const open = useCallback((d: DistrictId) => { click(); focus(d); setPanel(d); }, [focus]);
  const reset = () => { cam.current = { ...HOME_VIEW }; setPanel(null); };
  const zoomBy = (k: number) => { cam.current.zoom = clamp(cam.current.zoom * k, 24, 80); };
  const locked = () => { if (!panel) return; clunk(); setDrop({ d: panel, born: performance.now() }); setMarks((m) => ({ ...m, [panel]: { open: (m[panel]?.open ?? 0) + 1, paid: m[panel]?.paid ?? false } })); setTimeout(loadMarks, 8000); };
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") setPanel(null); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, []);

  const move = (e: React.PointerEvent) => {
    const prev = touches.current.get(e.pointerId);
    if (!prev) return;
    const next = { x: e.clientX, y: e.clientY };
    const other = [...touches.current.entries()].find(([k]) => k !== e.pointerId)?.[1];
    if (other) zoomBy(Math.hypot(next.x - other.x, next.y - other.y) / Math.max(1, Math.hypot(prev.x - other.x, prev.y - other.y)));
    else {
      const dx = (next.x - prev.x) / cam.current.zoom, dy = ((next.y - prev.y) / cam.current.zoom) * 1.8, r = Math.SQRT1_2;
      cam.current.x = clamp(cam.current.x - dx * r - dy * r, -10, 10);
      cam.current.z = clamp(cam.current.z + dx * r - dy * r, -10, 8);
    }
    touches.current.set(e.pointerId, next);
  };
  const isStatic = mode === "static" || mode === "pending";
  const controls = [["Zoom in", Plus, () => zoomBy(1.2)], ["Zoom out", Minus, () => zoomBy(0.83)], ["Reset view", RotateCcw, reset], [sound ? "Sound off" : "Sound on", sound ? Volume2 : VolumeX, () => { setSound(!sound); setSnd(!sound); click(); }]] as const;

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-dvh bg-sand text-ink">
      <section className={isStatic ? "relative flex flex-col bg-sky" : "fixed inset-0 overflow-hidden bg-sky"}>
        {!isStatic && (
          <div className="h-full touch-none" onPointerDown={(e) => { if (e.target instanceof HTMLCanvasElement) touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }} onPointerMove={move} onPointerUp={(e) => touches.current.delete(e.pointerId)} onPointerCancel={(e) => touches.current.delete(e.pointerId)} onPointerLeave={() => touches.current.clear()} onWheel={(e) => { if (e.target instanceof HTMLCanvasElement) zoomBy(e.deltaY > 0 ? 0.92 : 1.08); }}>
            <World cam={cam} marks={marks} drop={drop} low={mode === "low"} onPick={open} onFocus={focus} onGuide={() => { click(); router.push("/how-it-works"); }} />
          </div>
        )}
        {isStatic && (
          <div className="relative mx-auto w-full max-w-xl">
            <IslandArt className="w-full" />
            {([["airport", "22%", "60%"], ["money", "77%", "63%"], ["demo", "56%", "31%"]] as const).map(([d, left, top]) => { const I = ICON[d]; return <button key={d} aria-label={`${DISTRICTS[d].label}. Open lock panel`} onClick={() => open(d)} style={{ left, top }} className={`absolute grid h-12 w-12 -translate-x-1/2 place-items-center rounded-full border-2 shadow-lg ${marks[d]?.open ? "border-surface bg-lock text-white" : "border-lock bg-surface text-lock"}`}><I size={20} /></button>; })}
          </div>
        )}
        <header className={`pointer-events-none z-30 flex flex-wrap items-start justify-between gap-2 p-3 md:p-4 ${isStatic ? "relative order-first pt-9 md:pt-10" : "absolute inset-x-0 top-6"}`}>
          <div className={`${card} pointer-events-auto px-4 py-3`}>
            <div className="flex items-center gap-2 text-xl font-semibold"><Logo className="h-6 w-6 text-lock" />Remittance</div>
            <h1 className="mt-0.5 text-sm" style={{ fontWeight: 400 }}>Rates move. Home shouldn&apos;t pay.</h1>
          </div>
          <div className="flex min-w-0 max-w-full flex-col items-end gap-2">
            <div className={`${card} pointer-events-auto p-2`}><WalletButton /></div>
            <nav aria-label="Main" className={`${card} pointer-events-auto flex flex-wrap justify-end gap-0.5 p-1.5 text-sm font-semibold`}>{NAV.map(([href, text]) => <Link key={href} href={href} className="flex min-h-11 items-center rounded-xl px-2.5 hover:bg-ink/5">{text}</Link>)}</nav>
          </div>
        </header>
        {!isStatic && (
          <>
            <div className="absolute bottom-4 right-4 z-20 flex flex-col gap-2">{controls.map(([label, I, act]) => <button key={label} aria-label={label} title={label} onClick={act} className={`${card} p-3 hover:bg-white`}><I size={18} /></button>)}</div>
            <ul className="absolute bottom-4 left-4 z-20 flex gap-2">{IDS.map((d) => { const I = ICON[d]; return <li key={d}><button onClick={() => open(d)} className={`${card} flex items-center gap-2 px-4 py-3 text-sm font-semibold hover:bg-white`}><I size={16} className="text-lock" />{DISTRICTS[d].title}</button></li>; })}</ul>
          </>
        )}
      </section>
      {isStatic && (
        <ul className="mx-auto max-w-xl space-y-3 p-4 pb-16">{IDS.map((d) => { const I = ICON[d]; return <li key={d}><button onClick={() => open(d)} className={`${card} flex w-full items-center gap-4 p-4 text-left`}><span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-lock-soft text-lock"><I size={22} /></span><span><span className="block font-semibold">{DISTRICTS[d].label}</span><span className="block text-sm">{DISTRICTS[d].blurb}</span></span></button></li>; })}</ul>
      )}
      <AnimatePresence>{panel && <Panel key={panel} d={panel} onClose={() => setPanel(null)} onLocked={locked} />}</AnimatePresence>
    </div>
    </MotionConfig>
  );
}
