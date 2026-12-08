"use client";
// The same kit on every island: a floating currency sign, a rate beacon, step buoys offshore, and a sea
// and cloud that get rougher the more the currency moves (the corridor's sigma).
import { useFrame } from "@react-three/fiber";
import { useContext, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { getCorridor } from "@/config/corridors";
import { fmtRate, shortName, useFeed } from "../useFeed";
import { Scatter } from "./ground";
import { MARKETS, PLACES, type PlaceId } from "./map";
import { Night, Still } from "./night";
import { ART } from "./palette";
import { Cyl, type P3 } from "./props";
import { signTexture } from "./sign";

const rnd = (n: number) => { const x = Math.sin(n * 91.7 + 4.1) * 43758.5453; return x - Math.floor(x); };
/** 0 for a calm currency, 1 for the most volatile ones. */
export const roughness = (sigma: number) => Math.min(1, Math.max(0, (sigma - 0.035) / 0.215));

/** The money of the place, turning gently above the island. */
function CurrencySign({ symbol, accent }: { symbol: string; accent: string }) {
  const g = useRef<THREE.Group>(null), still = useContext(Still);
  const tex = useMemo(() => signTexture([symbol], "#fff8ea", accent, { w: 256, h: 256, round: true }), [symbol, accent]);
  useFrame(({ clock }) => { if (g.current && !still) g.current.position.y = 7.6 + Math.sin(clock.elapsedTime * 1.3) * 0.25; });
  return <group ref={g} position={[-8, 7.6, 3]}><sprite scale={[2.7, 2.7, 1]}><spriteMaterial map={tex} toneMapped={false} fog={false} /></sprite></group>;
}

/** A post at the water's edge showing today's rate. */
function RateBeacon({ lines, accent }: { lines: string[]; accent: string }) {
  const lamp = useRef<THREE.Mesh>(null), still = useContext(Still);
  const tex = useMemo(() => signTexture(lines, "#0e1b2c", "#f6f1e8"), [lines]);
  useFrame(({ clock }) => { if (lamp.current && !still) lamp.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 3) * 0.18); });
  return <group position={[-3.6, 0, 7.5]}>
    <Cyl p={[0, 0.9, 0]} a={[0.09, 0.16, 1.8]} c={ART.paper} seg={8} />
    <Cyl p={[0, 0.7, 0]} a={[0.15, 0.15, 0.3]} c={accent} seg={8} />
    <mesh ref={lamp} position={[0, 2, 0]}><sphereGeometry args={[0.22, 14, 12]} /><meshStandardMaterial color="#ffd766" emissive="#ffb120" emissiveIntensity={1.4} /></mesh>
    <sprite position={[0, 3.05, 0]} scale={[2.7, 1.35, 1]}><spriteMaterial map={tex} toneMapped={false} fog={false} /></sprite>
  </group>;
}

/** One buoy per payout step, each a little taller than the last. Grey when no lock is open. */
function Buoys({ count, open }: { count: number; open: boolean }) {
  const g = useRef<THREE.Group>(null), still = useContext(Still);
  const parts = useMemo(() => {
    const at = (i: number): [number, number] => [-0.4 + i * 2, 11.8 + i * 0.15];
    const each = <T,>(f: (i: number, x: number, z: number) => T) => Array.from({ length: count }, (_, i) => f(i, ...at(i)));
    const height = (i: number) => 0.8 + i * 0.35;
    return {
      floats: each((_, x, z) => ({ p: [x, -1.12, z] as P3, s: [0.55, 0.45, 0.55] as P3, c: open ? ART.coralDeep : "#8b929c" })),
      poles: each((i, x, z) => ({ p: [x, -0.9 + height(i) / 2, z] as P3, s: [0.09, height(i), 0.09] as P3, c: ART.paper })),
      tops: each((i, x, z) => ({ p: [x, -0.8 + height(i), z] as P3, s: [0.26, 0.26, 0.26] as P3, c: open ? ART.gold : "#b9bec6" })),
    };
  }, [count, open]);
  useFrame(({ clock }) => { if (g.current && !still) g.current.position.y = Math.sin(clock.elapsedTime * 1.6) * 0.09; });
  // keyed on count: an instanced mesh cannot grow after it is made
  return <group ref={g} key={count}>
    <Scatter items={parts.floats}><cylinderGeometry args={[0.7, 1, 1, 10]} /></Scatter>
    <Scatter items={parts.poles}><cylinderGeometry args={[1, 1, 1, 6]} /></Scatter>
    <Scatter items={parts.tops}><icosahedronGeometry args={[1, 1]} /></Scatter>
  </group>;
}

/** Wave crests around the shore: more of them, and taller, in rougher water. */
function Waves({ k, seed }: { k: number; seed: number }) {
  const water = useRef<THREE.InstancedMesh>(null), foam = useRef<THREE.InstancedMesh>(null);
  const still = useContext(Still), night = useContext(Night);
  const o = useMemo(() => new THREE.Object3D(), []);
  const waves = useMemo(() => Array.from({ length: 16 + Math.round(k * 22) }, (_, i) => {
    const a = ((i + rnd(seed + i) * 0.6) / (16 + Math.round(k * 22))) * Math.PI * 2, out = rnd(seed + i + 40) * 4;
    return { x: Math.cos(a) * (13.6 + out), z: Math.sin(a) * (12.8 + out), phase: rnd(seed + i + 80) * 6.28, size: 0.7 + rnd(seed + i + 120) * 0.6 };
  }), [k, seed]);
  const place = (t: number) => {
    const w = water.current, f = foam.current;
    if (!w || !f) return;
    const high = 0.08 + k * 0.7;
    waves.forEach((v, i) => {
      const swell = 0.65 + 0.35 * Math.sin(t * (1.2 + k * 1.6) + v.phase), h = high * v.size * swell;
      o.rotation.set(0, Math.PI / 4, 0);
      o.position.set(v.x, -1.38, v.z); o.scale.set(v.size * (1.1 + k * 0.5), h, 0.16 + k * 0.2); o.updateMatrix(); w.setMatrixAt(i, o.matrix);
      o.position.set(v.x, -1.38 + h * 0.95, v.z); o.scale.set(v.size * (0.7 + k * 0.4), 0.04 + h * 0.08, 0.07 + k * 0.08); o.updateMatrix(); f.setMatrixAt(i, o.matrix);
    });
    w.instanceMatrix.needsUpdate = f.instanceMatrix.needsUpdate = true;
  };
  useLayoutEffect(() => place(0));
  useFrame(({ clock }) => { if (!still) place(clock.elapsedTime); });
  return <>
    <instancedMesh key={`w${waves.length}`} ref={water} args={[undefined, undefined, waves.length]} frustumCulled={false}><icosahedronGeometry args={[1, 1]} /><meshStandardMaterial color={night ? "#12394d" : "#17808a"} flatShading roughness={0.7} /></instancedMesh>
    <instancedMesh key={`f${waves.length}`} ref={foam} args={[undefined, undefined, waves.length]} frustumCulled={false}><icosahedronGeometry args={[1, 1]} /><meshStandardMaterial color={night ? "#7fb0b8" : "#fff5df"} flatShading /></instancedMesh>
  </>;
}

const PUFFS: [number, number, number, number][] = [[0, 0, 0, 1.5], [1.7, -0.25, -0.6, 1.1], [-1.6, -0.3, 0.5, 1.05], [0.5, 0.6, -0.3, 1.05], [2.9, -0.5, -1.2, 0.7], [-2.7, -0.55, 1, 0.65]];
/** A cloud behind the island: small and white when calm, big and dark when the rate swings. */
function Weather({ k }: { k: number }) {
  const night = useContext(Night);
  const puffs = useMemo(() => {
    const color = `#${new THREE.Color(night ? "#7d96b8" : "#fff4e2").lerp(new THREE.Color(night ? "#1b2233" : "#4b5266"), k).getHexString()}`;
    const s = 0.7 + k * 0.7;
    return PUFFS.slice(0, 3 + Math.round(k * 3)).map(([x, y, z, r]) => ({ p: [x * s, y * s, z * s] as P3, s: [r * s, r * s * 0.6, r * s] as P3, c: color }));
  }, [k, night]);
  return <group key={puffs.length} position={[6, 8.4, -11]}><Scatter items={puffs} cast={false}><icosahedronGeometry args={[1, 1]} /></Scatter></group>;
}

/** `rungs` is the step count of the open lock here, or null when none is open. */
export function IslandKit({ id, rungs }: { id: PlaceId; rungs: number | null }) {
  const { rows } = useFeed();
  const corridor = getCorridor(MARKETS[id][0] ?? "");
  const row = rows.find((r) => r.id === corridor?.id);
  const price = row?.price != null ? fmtRate(row.price) : null;
  const lines = useMemo(() => (!corridor ? null : !corridor.enabled ? [shortName(corridor), "Soon"] : [shortName(corridor), price ?? "..."]), [corridor, price]);
  const { c, accent } = PLACES[id];
  const k = corridor ? roughness(corridor.sigma) : 0;
  return <>
    <CurrencySign symbol={corridor?.quoteSymbol ?? (id === "zug" ? "CH" : "i")} accent={accent} />
    {lines && <RateBeacon lines={lines} accent={accent} />}
    {corridor && <Buoys count={rungs ?? 4} open={rungs !== null} />}
    <Waves k={k} seed={Math.abs(c[0] + c[1] * 3)} />
    <Weather k={k} />
  </>;
}
