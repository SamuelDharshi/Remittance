"use client";
import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import { useContext, useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import * as THREE from "three";
import { IDS, islandAt, cityAt, MARKETS, PLACES, SIZE, route, spotOf, type PlaceId, type V } from "./map";
import { MoneyQuarter } from "./props";
import { Night, prefersStill, Still } from "./night";
import { Flag } from "./Flag";
import { useFeed, fmtRate, shortName } from "../useFeed";
import { useCatalogue } from "../useProducts";
import { IslandKit } from "./kit";
import { Birds, CloudCover, Clouds, FogIsland, Island, Sailboat, WalkMarker } from "./ground";
import { Atmosphere, Sea } from "./atmosphere";
import { FlightPlane } from "./Flight";
import { Courier, type WorldState } from "./Courier";
import { Pin, PinLayer, Projector, useAnchors, type Point } from "./overlay";
import { ART } from "./palette";
import { Mascot, DropLock, SmallLock } from "../island/IslandWorld";
import { Chennai, Malaysia, Singapore, Taiwan, Tokyo, Vietnam, Zug } from "./cities";
import { Istanbul, Lagos, Manila, MexicoCity, Museum, Rio } from "./landmarks";

export type { WorldState };
type Props = { visible: Set<PlaceId> | null; paused: boolean; counts: Partial<Record<PlaceId, number>>; drop: { city: PlaceId; born: number } | null; onGuide: () => void; night: boolean; state: MutableRefObject<WorldState>; zoom: number; overview: boolean; onArrive: (p: PlaceId) => void; onGo: (p: PlaceId) => void; seen: Set<PlaceId> };

// the Shanghai scene was authored around its first position
const SCENES: Record<PlaceId, React.ReactNode> = {
  mexico: <MexicoCity />, manila: <Manila />, istanbul: <Istanbul />, rio: <Rio />, portugal: <Museum />, lagos: <Lagos />,
  zug: <Zug />, chennai: <Chennai />, singapore: <Singapore />, malaysia: <Malaysia />, tokyo: <Tokyo />, taiwan: <Taiwan />, vietnam: <Vietnam />, china: <group position={[-27, 0, -1]}><MoneyQuarter /></group>,
};
const CENTRES = IDS.map((id) => PLACES[id].c);
const SHORE: V = [(SIZE[0] + 4.6) / 2, (SIZE[1] + 4.6) / 2];

function PinRate({ id }: { id: PlaceId }) {
  const { rows } = useFeed();
  const r = rows.find((x) => MARKETS[id].includes(x.id));
  const line = r?.price != null ? `${shortName(r)} ${fmtRate(r.price)}` : r && !r.enabled ? "Coming soon" : null;
  return line ? <span className="mono block text-[10px] font-normal text-muted">{line}</span> : null;
}

/** One country: built when visible; when covered, the clouds close first and then the buildings are dropped. */
function Slot({ id, covered, onWalk, rungs }: { id: PlaceId; covered: boolean; onWalk: (e: ThreeEvent<MouseEvent>) => void; rungs: number | null }) {
  const [built, setBuilt] = useState(!covered);
  useEffect(() => {
    if (!covered) { setBuilt(true); return; }
    const t = setTimeout(() => setBuilt(false), 1500);
    return () => clearTimeout(t);
  }, [covered]);
  const { c, ground, accent } = PLACES[id];
  return <>
    {built
      ? <group><Island c={c} size={SIZE} ground={ground} accent={accent} onWalk={onWalk} /><group position={[c[0], 0, c[1]]}>{SCENES[id]}<IslandKit id={id} rungs={rungs} /></group></group>
      : <FogIsland c={c} size={SIZE} />}
    <CloudCover id={id} c={c} size={SIZE} covered={covered} />
  </>;
}

/** Boats crossing the open water near home waters. */
function Fleet() {
  const boats = useRef<(THREE.Group | null)[]>([]), still = useContext(Still);
  useFrame(({ clock }) => {
    boats.current.forEach((b, i) => {
      if (!b) return;
      const [r, speed, phase] = FLEET[i], t = (still ? 0 : clock.elapsedTime * speed) + phase;
      const c = PLACES[IDS[i % IDS.length]].c;
      b.position.set(c[0] + Math.cos(t) * r, -1.3, c[1] + Math.sin(t) * r * 0.85);
      b.rotation.y = -t - (speed > 0 ? Math.PI / 2 : -Math.PI / 2);
    });
  });
  return <>{IDS.map((id, i) => <group key={id} ref={(el) => { boats.current[i] = el; }}><Sailboat hull={PLACES[id].accent} /></group>)}</>;
}
const FLEET = IDS.map((_, i): [number, number, number] => [17 + (i % 3) * 2.5, (i % 2 ? -1 : 1) * (0.045 + (i % 4) * 0.008), i * 1.9]);

function Scene({ visible, counts, drop, onGuide, state, zoom, overview, onArrive, walk, steps }: Omit<Props, "paused" | "night" | "onGo" | "seen"> & { walk: (e: ThreeEvent<MouseEvent>) => void; steps: Partial<Record<string, number>> }) {
  const focus = useRef(new THREE.Vector3(state.current.pos[0], 0.5, state.current.pos[1] - 2));
  const open = IDS.filter((id) => !visible || visible.has(id));
  return <>
    {/* the courier moves the camera, so it runs before anything that reads it */}
    <Courier state={state} focus={focus} onArrive={onArrive} zoom={zoom} overview={overview} />
    <Atmosphere focus={focus} />
    <Sea isles={CENTRES} half={SHORE} />
    <Fleet />
    {IDS.map((id) => <Slot key={id} id={id} covered={!!visible && !visible.has(id)} onWalk={walk} rungs={steps[MARKETS[id][0]] ?? null} />)}
    {/* the lock mascot stands in Mexico City: it explains how a lock works */}
    {(!visible || visible.has("mexico")) && <group position={[PLACES.mexico.c[0] + 4.8, 0, PLACES.mexico.c[1] + 2.6]} scale={1.25}><Mascot onClick={onGuide} /></group>}
    {open.flatMap((id) => Array.from({ length: Math.min(3, counts[id] ?? 0) }, (_, i) => <group key={`${id}${i}`} position={[PLACES[id].c[0] - 4 + i * 1.2, 0, PLACES[id].c[1] + 6.4]} scale={1.5}><SmallLock p={[0, 0, 0]} open={false} /></group>))}
    {drop && <DropLock key={drop.born} at={PLACES[drop.city].c} born={drop.born} />}
    <FlightPlane state={state} />
    <WalkMarker target={() => (state.current.trip ? undefined : state.current.path.at(-1))} />
    <Birds around={focus} />
    <Clouds />
  </>;
}

export default function World({ visible, paused, night, onGo, seen, ...rest }: Props) {
  const { state } = rest;
  const [still] = useState(prefersStill);
  const anchors = useAnchors();
  // step count of the open lock in each corridor (a longer lock wins over a short one), for the buoys
  const { data } = useCatalogue();
  const steps = useMemo(() => Object.fromEntries([...(data?.products ?? [])].filter((p) => p.status === "open").sort((a, b) => a.tenorDays - b.tenorDays).map((p) => [p.assetId, p.rungCount])), [data]);
  const walk = (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (state.current.trip || e.delta > 6) return; const to: V = [e.point.x, e.point.z], island = islandAt(to); if (island && island !== cityAt(state.current.pos)) { onGo(island); return; } state.current.goal = null; state.current.path = route(state.current.pos, to); };
  const open = IDS.filter((id) => !visible || visible.has(id));
  const points = useMemo(() => IDS.map((id): Point => [id, PLACES[id].c[0] + 4, 5.2, PLACES[id].c[1] + 2]), []);
  return <>
    <Canvas frameloop={paused ? "demand" : "always"} orthographic shadows="percentage" dpr={[1, 1.5]} gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.08 }} camera={{ position: [60, 56, 60], zoom: 17, near: -200, far: 600 }}>
      <Night.Provider value={night}>
        <Still.Provider value={still}>
          <Scene {...rest} visible={visible} walk={walk} steps={steps} />
          <Projector anchors={anchors} points={points} />
        </Still.Provider>
      </Night.Provider>
    </Canvas>
    <PinLayer>
      {open.map((id) => (
        <Pin key={id} anchors={anchors} id={id}>
          <button aria-label={`Go to ${PLACES[id].name}, ${PLACES[id].country}`} onClick={() => onGo(id)} className="flex min-h-11 w-max items-center gap-1.5 whitespace-nowrap rounded-xl border-b-4 bg-surface px-3.5 py-2 text-sm font-bold text-ink shadow-lg transition-transform hover:-translate-y-1" style={{ borderColor: PLACES[id].accent || ART.teal }}>
            <Flag id={id} /><span className="text-left">{PLACES[id].name}<PinRate id={id} /></span>{seen.has(id) && <span className="h-1.5 w-1.5 rounded-full bg-lock" />}
          </button>
        </Pin>))}
    </PinLayer>
  </>;
}
