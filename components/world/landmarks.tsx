"use client";
// Landmarks for Istanbul, Manila, Rio de Janeiro, Mexico City, the Lisbon museum and Lagos.
// Coordinates are local to the island centre: back is -z / -x, the arrival plaza is at [0, 4.5].
// The sea lies at about y = -1.3.
import { useFrame } from "@react-three/fiber";
import { useContext, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import { Scatter } from "./ground";
import { Still } from "./night";
import { Ball, Box, Cyl, Lamp, M, Palm, Pyramid, Tower, Tree, type P3 } from "./props";
import { signTexture } from "./sign";

const UP = new THREE.Vector3(0, 1, 0);
/** A rod from one point to another: cables, struts, strings. */
function Beam({ a, b, r = 0.04, c }: { a: P3; b: P3; r?: number; c: string }) {
  const from = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(from), len = d.length();
  const mid = from.addScaledVector(d, 0.5), q = new THREE.Quaternion().setFromUnitVectors(UP, d.normalize());
  return <mesh position={mid} quaternion={q} castShadow><cylinderGeometry args={[r, r, len, 6]} /><M c={c} /></mesh>;
}

const Dome = ({ p, r, c, m = 0 }: { p: P3; r: number; c: string; m?: number }) => <mesh position={p} castShadow><sphereGeometry args={[r, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2]} /><M c={c} r={m ? 0.35 : 0.75} m={m} /></mesh>;
const Wheel = ({ p, r = 0.28 }: { p: P3; r?: number }) => <mesh position={p} rotation={[Math.PI / 2, 0, 0]} castShadow><cylinderGeometry args={[r, r, 0.16, 12]} /><M c="#222" /></mesh>;

/** Something afloat: bobs and drifts back and forth along z. */
function Afloat({ p, drift = 0, children }: { p: P3; drift?: number; children: ReactNode }) {
  const g = useRef<THREE.Group>(null), still = useContext(Still);
  useFrame(({ clock }) => {
    const n = g.current;
    if (!n || still) return;
    const t = clock.elapsedTime;
    n.position.set(p[0], p[1] + Math.sin(t * 1.7 + p[0]) * 0.07, p[2] + Math.sin(t * 0.18) * drift);
    n.rotation.z = Math.sin(t * 1.3) * 0.03;
  });
  return <group ref={g} position={p}>{children}</group>;
}

/* ---------- Istanbul ---------- */

function GalataTower({ p }: { p: P3 }) {
  const stone = "#cdb391", trim = "#efe0c2";
  const openings = useMemo(() => {
    const ring = (y: number, n: number, r: number, s: P3, turn = 0) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + turn; return { p: [Math.cos(a) * r, y, Math.sin(a) * r] as P3, s, r: -a, c: "#3d2f28" }; });
    return [...ring(5.5, 14, 1.44, [0.12, 0.6, 0.34]), ...ring(6.85, 12, 1.14, [0.12, 0.7, 0.34]), ...ring(1.4, 7, 1.57, [0.1, 0.42, 0.18]), ...ring(2.8, 7, 1.54, [0.1, 0.42, 0.18], 0.4), ...ring(4.1, 7, 1.5, [0.1, 0.42, 0.18], 0.8)];
  }, []);
  return <group position={p}>
    <Cyl p={[0, 0.25, 0]} a={[1.85, 2, 0.5]} c="#a89477" />
    <Cyl p={[0, 2.6, 0]} a={[1.48, 1.62, 4.7]} c={stone} />
    <Cyl p={[0, 5, 0]} a={[1.7, 1.52, 0.3]} c={trim} />
    <Cyl p={[0, 5.5, 0]} a={[1.42, 1.42, 0.8]} c={stone} />
    <Cyl p={[0, 6.1, 0]} a={[1.85, 1.6, 0.36]} c={trim} />
    <mesh position={[0, 6.62, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[1.72, 0.07, 6, 28]} /><M c="#5a4637" /></mesh>
    <Cyl p={[0, 6.85, 0]} a={[1.12, 1.12, 1.2]} c={stone} />
    <Cyl p={[0, 7.55, 0]} a={[1.5, 1.35, 0.22]} c={trim} />
    <Scatter items={openings} cast={false}><boxGeometry /></Scatter>
    <mesh position={[0, 9.05, 0]} castShadow><coneGeometry args={[1.55, 2.8, 24]} /><M c="#4f6272" /></mesh>
    <Ball p={[0, 10.55, 0]} r={0.2} c="#e8b730" m={0.6} /><Cyl p={[0, 10.95, 0]} a={[0.02, 0.05, 0.7]} c="#e8b730" m={0.6} />
  </group>;
}

const Minaret = ({ p }: { p: P3 }) => <group position={p}>
  <Cyl p={[0, 3.4, 0]} a={[0.22, 0.3, 6.8]} c="#f1e8d6" seg={10} />
  {[4.4, 6.1].map((y) => <Cyl key={y} p={[0, y, 0]} a={[0.46, 0.28, 0.26]} c="#d8c9ac" seg={10} />)}
  <mesh position={[0, 7.55, 0]} castShadow><coneGeometry args={[0.28, 1.5, 10]} /><M c="#4f6272" /></mesh>
  <Ball p={[0, 8.38, 0]} r={0.09} c="#e8b730" m={0.6} />
</group>;

function Mosque({ p }: { p: P3 }) {
  const wall = "#e9dec8", lead = "#7690a6";
  return <group position={p}>
    <Box p={[0, 0.9, 0]} s={[5, 1.8, 3.8]} c={wall} />
    <Box p={[0, 1.85, 0]} s={[5.2, 0.14, 4]} c="#cdbb99" />
    {[-1.8, -0.9, 0, 0.9, 1.8].map((x) => <group key={x}><Box p={[x, 0.65, 1.92]} s={[0.42, 0.9, 0.06]} c="#5b4636" /><Dome p={[x, 1.92, 1.55]} r={0.4} c={lead} /></group>)}
    {[[-1.5, 0], [1.5, 0], [0, 1], [0, -1]].map(([x, z]) => <group key={`${x}${z}`}><Cyl p={[x, 2.3, z]} a={[0.9, 0.9, 0.8]} c={wall} seg={12} /><Dome p={[x, 2.7, z]} r={0.95} c={lead} /></group>)}
    <Cyl p={[0, 2.8, 0]} a={[1.55, 1.6, 1.8]} c={wall} seg={16} />
    <Dome p={[0, 3.7, 0]} r={1.65} c={lead} />
    <Ball p={[0, 5.4, 0]} r={0.16} c="#e8b730" m={0.6} /><Cyl p={[0, 5.75, 0]} a={[0.03, 0.07, 0.6]} c="#e8b730" m={0.6} />
    <Minaret p={[-2.9, 0, 1.6]} /><Minaret p={[2.9, 0, 1.6]} /><Minaret p={[-2.9, 0, -1.7]} /><Minaret p={[2.9, 0, -1.7]} />
  </group>;
}

/** A white Bosphorus ferry. */
const Ferry = () => <group>
  <Box p={[0, 0.3, 0]} s={[1.5, 0.6, 3.8]} c="#2f4a5c" />
  <mesh position={[0, 0.3, 1.9]} rotation={[0, Math.PI / 4, 0]} castShadow><boxGeometry args={[1.05, 0.6, 1.05]} /><M c="#2f4a5c" /></mesh>
  <Box p={[0, 0.66, 0]} s={[1.6, 0.14, 4]} c="#c4443a" />
  <Box p={[0, 1.1, -0.15]} s={[1.35, 0.75, 3]} c="#f6f3ea" />
  <Box p={[0, 1.15, -0.15]} s={[1.38, 0.26, 2.7]} c="#37536a" />
  <Box p={[0, 1.75, -0.35]} s={[1.05, 0.55, 1.7]} c="#f6f3ea" />
  <Cyl p={[0, 2.4, -0.7]} a={[0.26, 0.3, 0.8]} c="#f2b134" seg={10} /><Cyl p={[0, 2.84, -0.7]} a={[0.28, 0.28, 0.14]} c="#222" seg={10} />
  <Beam a={[0, 2, 0.3]} b={[0, 3, 0.3]} c="#7a5236" /><Box p={[0, 2.82, 0.52]} s={[0.04, 0.28, 0.42]} c="#d5372f" />
</group>;

export function Istanbul() {
  const tulips = useMemo(() => Array.from({ length: 36 }, (_, i) => ({ p: [4.6 + (i % 9) * 0.45, 0.42, 1.1 + Math.floor(i / 9) * 0.5] as P3, s: [0.14, 0.2, 0.14] as P3, c: ["#d5372f", "#f2b134", "#d9547a", "#d5372f"][Math.floor(i / 9)] })), []);
  return <group>
    <GalataTower p={[-5.9, 0, -1.4]} />
    <Mosque p={[1.2, 0, -4.4]} />
    <Afloat p={[-13, -1.3, 5.5]} drift={2.5}><Ferry /></Afloat>
    <Box p={[6.4, 0.14, 1.85]} s={[4.4, 0.28, 2.1]} c="#8a5a3b" /><Scatter items={tulips}><sphereGeometry args={[1, 8, 6]} /></Scatter>
    <Tower p={[-7.4, 0, -6]} s={[2, 2.6, 2]} wall="#c96f56" roof="#8d4636" />
    {/* simit cart */}
    <group position={[-6, 0, 3]}><Box p={[0, 0.65, 0]} s={[1.4, 0.7, 0.8]} c="#c4443a" />{[-0.5, 0.5].map((x) => <Wheel key={x} p={[x, 0.28, 0.46]} />)}{[-0.6, 0.6].map((x) => <Beam key={x} a={[x, 1, 0]} b={[x, 1.9, 0]} c="#7a5236" />)}<Box p={[0, 1.95, 0]} s={[1.6, 0.16, 1]} c="#f6f3ea" />{[-0.35, 0, 0.35].map((x) => <mesh key={x} position={[x, 1.1, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.15, 0.06, 8, 16]} /><M c="#b9772f" /></mesh>)}</group>
    <Tree p={[7.6, 0, -2]} s={0.8} c="#3f7a4a" /><Tree p={[-2.8, 0, -6.6]} s={1.1} c="#3f7a4a" /><Lamp p={[3, 0, 3]} />
  </group>;
}

/* ---------- Manila ---------- */

/** A long, bright jeepney, nose towards +x. */
const Jeepney = () => <group>
  <Box p={[-0.3, 0.75, 0]} s={[2.7, 0.62, 1.2]} c="#d9dde0" />
  <Box p={[-0.3, 0.62, 0]} s={[2.74, 0.14, 1.24]} c="#d5372f" /><Box p={[-0.3, 0.82, 0]} s={[2.74, 0.1, 1.24]} c="#1f6fb2" />
  <Box p={[-0.4, 1.3, 0]} s={[2.4, 0.5, 1.12]} c="#33535c" />
  {[-1.6, -1, -0.4, 0.2, 0.8].map((x) => <Box key={x} p={[x, 1.3, 0]} s={[0.1, 0.52, 1.18]} c="#d9dde0" />)}
  <Box p={[-0.35, 1.66, 0]} s={[2.75, 0.24, 1.32]} c="#f2b134" /><Box p={[-0.35, 1.83, 0]} s={[2.3, 0.1, 1]} c="#d5372f" />
  <Box p={[1.45, 0.66, 0]} s={[0.85, 0.44, 0.9]} c="#d5372f" /><Box p={[1.9, 0.66, 0]} s={[0.08, 0.36, 0.7]} c="#eef2f4" />
  {[-0.26, -0.09, 0.08, 0.25].map((z) => <Box key={z} p={[1.95, 0.66, z]} s={[0.04, 0.34, 0.05]} c="#4c4f55" />)}
  {[-0.5, 0.5].map((z) => <group key={z}><Box p={[1.45, 0.72, z]} s={[0.9, 0.12, 0.2]} c="#f2b134" /><Ball p={[1.9, 0.8, z * 0.8]} r={0.09} c="#ffe7a8" /></group>)}
  <Ball p={[1.5, 1.02, 0]} r={0.11} c="#e8b730" m={0.7} />
  {[-1.2, 1.35].flatMap((x) => [-0.66, 0.66].map((z) => <Wheel key={`${x}${z}`} p={[x, 0.34, z]} r={0.34} />))}
</group>;

function RizalMonument({ p }: { p: P3 }) {
  const granite = "#e7e1d4";
  return <group position={p}>
    {[5, 3.8, 2.8].map((w, i) => <Box key={w} p={[0, 0.18 + i * 0.35, 0]} s={[w, 0.35, w * 0.75]} c={i % 2 ? granite : "#cfc6b4"} />)}
    <Box p={[0, 1.9, 0]} s={[1.8, 1.7, 1.4]} c="#b9a58c" /><Box p={[0, 2.8, 0]} s={[2.1, 0.18, 1.6]} c={granite} />
    <mesh position={[0, 5.4, -0.35]} rotation={[0, Math.PI / 4, 0]} castShadow><cylinderGeometry args={[0.28, 0.6, 5.2, 4]} /><M c={granite} /></mesh>
    <mesh position={[0, 8.3, -0.35]} rotation={[0, Math.PI / 4, 0]} castShadow><coneGeometry args={[0.28, 0.6, 4]} /><M c={granite} /></mesh>
    {[5.6, 6.3, 7].map((y) => <Ball key={y} p={[0, y, 0.12]} r={0.14} c="#e8b730" m={0.6} />)}
    {/* the figure in a long coat */}
    <Cyl p={[0, 3.55, 0.35]} a={[0.22, 0.46, 1.4]} c="#5c4a35" seg={10} /><Ball p={[0, 4.46, 0.35]} r={0.25} c="#5c4a35" /><Box p={[0.3, 3.8, 0.55]} s={[0.3, 0.38, 0.12]} c="#4a3a29" />
    {[-2.8, 2.8].map((x) => <group key={x}><Cyl p={[x, 1.6, 0.6]} a={[0.05, 0.06, 3.2]} c="#d9dde0" seg={8} /><Box p={[x + 0.45, 3, 0.6]} s={[0.85, 0.26, 0.04]} c="#0038a8" /><Box p={[x + 0.45, 2.74, 0.6]} s={[0.85, 0.26, 0.04]} c="#ce1126" /></group>)}
  </group>;
}

/** An outrigger boat. */
const Banca = () => <group>
  <mesh position={[0, 0.22, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 1, 0.6]} castShadow><capsuleGeometry args={[0.4, 2.8, 6, 12]} /><M c="#f4efe4" /></mesh>
  <Box p={[0, 0.46, 0]} s={[0.72, 0.1, 2.8]} c="#1f6fb2" />
  {[2.05, -2.05].map((z) => <mesh key={z} position={[0, 0.6, z]} rotation={[Math.sign(z) * 0.9, 0, 0]} castShadow><coneGeometry args={[0.16, 0.9, 8]} /><M c="#d5372f" /></mesh>)}
  {[-1.45, 1.45].map((x) => <mesh key={x} position={[x, 0.1, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow><cylinderGeometry args={[0.11, 0.11, 3.6, 8]} /><M c="#c99a52" /></mesh>)}
  {[-0.9, 0.9].map((z) => <group key={z}><Beam a={[-1.45, 0.1, z]} b={[0, 0.65, z]} r={0.05} c="#8a5a3b" /><Beam a={[1.45, 0.1, z]} b={[0, 0.65, z]} r={0.05} c="#8a5a3b" /></group>)}
  {[-0.6, 0.6].map((z) => <Beam key={z} a={[0, 0.5, z]} b={[0, 1.4, z]} c="#8a5a3b" />)}
  <Box p={[0, 1.45, 0]} s={[0.9, 0.12, 1.7]} c="#f2b134" />
</group>;

export function Manila() {
  return <group>
    <RizalMonument p={[-2.6, 0, -3.2]} />
    <group position={[4.6, 0, 0.6]} rotation={[0, 0.25, 0]} scale={1.35}><Jeepney /></group>
    <Afloat p={[-13, -1.3, 5.5]} drift={2}><Banca /></Afloat>
    {/* nipa house on stilts */}
    <group position={[5.6, 0, -4.6]}>{[-0.9, 0.9].flatMap((x) => [-0.7, 0.7].map((z) => <Cyl key={`${x}${z}`} p={[x, 0.4, z]} a={[0.08, 0.08, 0.8]} c="#8a5a3b" seg={6} />))}<Box p={[0, 1.4, 0]} s={[2.4, 1.2, 1.9]} c="#d6b074" /><Box p={[0, 1.3, 0.97]} s={[0.5, 0.8, 0.04]} c="#6e4a2c" /><Pyramid p={[0, 2.7, 0]} w={2.1} h={1.4} c="#a97d3f" /></group>
    <Tower p={[-7.6, 0, -6]} s={[1.8, 2.2, 1.8]} wall="#7fb2c4" />
    <Palm p={[-7.6, 0, 0]} /><Palm p={[2.4, 0, -6.4]} /><Palm p={[7.8, 0, -2.2]} s={0.9} /><Palm p={[-6.8, 0, 3.4]} s={0.7} /><Lamp p={[3, 0, 3.6]} />
  </group>;
}

/* ---------- Rio de Janeiro ---------- */

function CableCar({ a, b }: { a: P3; b: P3 }) {
  const g = useRef<THREE.Group>(null), still = useContext(Still);
  useFrame(({ clock }) => {
    if (!g.current) return;
    const k = still ? 0.45 : 0.5 + 0.42 * Math.sin(clock.elapsedTime * 0.35);
    g.current.position.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
  });
  return <>
    <Beam a={a} b={b} r={0.045} c="#33383e" />
    <group ref={g}><Cyl p={[0, -0.22, 0]} a={[0.04, 0.04, 0.44]} c="#33383e" seg={6} /><Box p={[0, -0.72, 0]} s={[0.9, 0.62, 0.7]} c="#d5372f" /><Box p={[0, -0.64, 0]} s={[0.93, 0.24, 0.73]} c="#cfe9f2" /><Box p={[0, -0.38, 0]} s={[1, 0.1, 0.8]} c="#f6f3ea" /></group>
  </>;
}

const SUGAR_TOP: P3 = [-4.8, 7.2, -3], URCA_TOP: P3 = [-0.8, 3, -2.6];

/** The statue on the hill, arms open. */
function HillStatue({ p }: { p: P3 }) {
  const stone = "#f3efe4";
  return <group position={p}>
    <mesh position={[0, 2.2, 0]} castShadow receiveShadow><coneGeometry args={[3, 4.8, 9]} /><meshStandardMaterial color="#3f7d4a" flatShading /></mesh>
    <Box p={[0, 4.55, 0]} s={[0.9, 0.7, 0.9]} c="#b9ab93" />
    {/* turned to face the viewer, so the open arms read */}
    <group position={[0, 4.9, 0]} rotation={[0, Math.PI / 4, 0]} scale={1.15}>
      <Cyl p={[0, 0.9, 0]} a={[0.24, 0.45, 1.8]} c={stone} seg={8} />
      <Box p={[0, 1.52, 0]} s={[2.9, 0.26, 0.28]} c={stone} />
      {[-1.5, 1.5].map((x) => <Ball key={x} p={[x, 1.52, 0]} r={0.15} c={stone} />)}
      <Ball p={[0, 2.08, 0]} r={0.25} c={stone} />
    </group>
  </group>;
}

export function Rio() {
  // black and white waves, like the Copacabana pavement
  const tiles = useMemo(() => Array.from({ length: 80 * 11 }, (_, n) => {
    const x = -7.9 + (n % 80) * 0.2, k = Math.floor(n / 80);
    const band = Math.floor((k * 0.2 + Math.sin(x * 1.9) * 0.32 + 1.2) / 0.55);
    return { p: [x, 0.03, -0.1 + k * 0.2] as P3, s: [0.2, 0.04, 0.2] as P3, c: band % 2 ? "#2e3338" : "#f6f1e4" };
  }), []);
  return <group>
    {/* Sugarloaf, a steep rounded rock, and its lower neighbour */}
    <group position={[-4.8, 0, -3]}>
      <mesh position={[0, 0.6, 0]} rotation={[0, 0.4, -0.06]} scale={[2.3, 6.4, 2]} castShadow receiveShadow><icosahedronGeometry args={[1, 2]} /><meshStandardMaterial color="#a2948a" flatShading /></mesh>
      <mesh position={[0, 0.9, 0]} castShadow><coneGeometry args={[3, 2.4, 10]} /><meshStandardMaterial color="#3f7d4a" flatShading /></mesh>
      <Box p={[0, 7.05, 0]} s={[0.8, 0.35, 0.7]} c="#e6d9bd" />
    </group>
    <group position={[-0.8, 0, -2.6]}><mesh scale={[1.5, 2.8, 1.4]} castShadow receiveShadow><icosahedronGeometry args={[1, 1]} /><meshStandardMaterial color="#5f8a50" flatShading /></mesh><Box p={[0, 2.8, 0]} s={[0.8, 0.4, 0.7]} c="#e6d9bd" /></group>
    <CableCar a={URCA_TOP} b={SUGAR_TOP} />
    <HillStatue p={[2.2, 0, -5.8]} />
    <Scatter items={tiles} cast={false}><boxGeometry /></Scatter>
    <Tower p={[6.6, 0, -5.8]} s={[2, 3.2, 1.8]} wall="#f2d9b3" /><Tower p={[7.9, 0, -2]} s={[1.8, 2.4, 1.8]} wall="#7fb2c4" />
    {([[-6.4, 3, "#f2b134"], [-4.4, 4.2, "#d5372f"], [6.6, 3.6, "#2f78b7"]] as const).map(([x, z, c]) => <group key={c} position={[x, 0, z]}><Cyl p={[0, 0.65, 0]} a={[0.04, 0.04, 1.3]} c="#f4efe4" seg={6} /><Pyramid p={[0, 1.45, 0]} w={0.95} h={0.45} c={c} seg={10} /></group>)}
    <Palm p={[-7.8, 0, -0.8]} s={1.2} /><Palm p={[7.9, 0, 0.8]} s={1.1} /><Palm p={[3, 0, -1.4]} s={0.85} />
  </group>;
}

/* ---------- Mexico City ---------- */

/** The Angel of Independence: a tall column with a golden winged figure. */
function Angel({ p }: { p: P3 }) {
  const stone = "#e8dcc2", gold = "#f0b92b";
  return <group position={p} scale={0.78}>
    {[2.3, 1.8, 1.3].map((r, i) => <Cyl key={r} p={[0, 0.15 + i * 0.3, 0]} a={[r, r + 0.1, 0.3]} c={i % 2 ? stone : "#c9b794"} seg={8} />)}
    <Box p={[0, 1.7, 0]} s={[1.5, 1.6, 1.5]} c={stone} /><Box p={[0, 2.6, 0]} s={[1.75, 0.22, 1.75]} c="#c9b794" />
    {[-0.95, 0.95].flatMap((x) => [-0.95, 0.95].map((z) => <Ball key={`${x}${z}`} p={[x, 1.2, z]} r={0.26} c="#5c4a35" />))}
    <Cyl p={[0, 5.6, 0]} a={[0.36, 0.48, 5.9]} c={stone} seg={16} />
    {[3.4, 5.4, 7.4].map((y) => <Cyl key={y} p={[0, y, 0]} a={[0.5, 0.5, 0.14]} c="#c9b794" seg={16} />)}
    <Box p={[0, 8.75, 0]} s={[1.15, 0.4, 1.15]} c={stone} />
    <group position={[0, 8.95, 0]} rotation={[0, Math.PI / 4, 0]} scale={1.2}>
      <mesh position={[0, 0.65, 0]} castShadow><coneGeometry args={[0.34, 1.3, 10]} /><M c={gold} r={0.3} m={0.55} /></mesh>
      <Ball p={[0, 1.42, 0]} r={0.19} c={gold} m={0.55} />
      {[-1, 1].map((s) => <group key={s} position={[s * 0.18, 1.05, -0.08]} rotation={[0, 0, s * 0.5]}>{[0, 1, 2].map((k) => <mesh key={k} position={[s * (0.45 - k * 0.08), 0.2 - k * 0.2, 0]} castShadow><boxGeometry args={[0.9 - k * 0.18, 0.18, 0.07]} /><M c={gold} r={0.3} m={0.55} /></mesh>)}</group>)}
      <Beam a={[0.18, 1.15, 0.1]} b={[0.62, 1.8, 0.2]} r={0.05} c={gold} />
      <mesh position={[0.66, 1.95, 0.2]}><torusGeometry args={[0.2, 0.05, 8, 18]} /><M c={gold} r={0.3} m={0.55} /></mesh>
    </group>
  </group>;
}

const PAPER = ["#e0387f", "#1fa6a0", "#f2b134", "#7a4fb5", "#e2562b", "#4f9a4a"];
const BANNERS: [P3, P3][] = [[[-8, 3.4, 1], [-1.4, 3.4, -0.4]], [[1.2, 3.4, -0.4], [8, 3.4, 0.8]]];
/** Strings of cut-paper flags between poles. */
function PapelPicado() {
  const { flags, strings } = useMemo(() => {
    const flags: { p: P3; s: P3; r: number; c: string }[] = [], strings: [P3, P3][] = [];
    BANNERS.forEach(([a, b], n) => {
      const at = (k: number): P3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - Math.sin(Math.PI * k) * 0.45, a[2] + (b[2] - a[2]) * k];
      const count = 11, yaw = -Math.atan2(b[2] - a[2], b[0] - a[0]), wide = (Math.hypot(b[0] - a[0], b[2] - a[2]) / count) * 0.82;
      for (let i = 0; i < count; i++) { const p = at((i + 0.5) / count); flags.push({ p: [p[0], p[1] - 0.3, p[2]], s: [wide, 0.55, 0.04], r: yaw, c: PAPER[(i + n * 2) % PAPER.length] }); }
      for (let i = 0; i < 6; i++) strings.push([at(i / 6), at((i + 1) / 6)]);
    });
    return { flags, strings };
  }, []);
  return <>
    <Scatter items={flags}><boxGeometry /></Scatter>
    {strings.map(([a, b], i) => <Beam key={i} a={a} b={b} r={0.02} c="#4a3a30" />)}
    {BANNERS.flat().map((p, i) => <Cyl key={i} p={[p[0], p[1] / 2, p[2]]} a={[0.07, 0.09, p[1]]} c="#7a5236" seg={8} />)}
  </>;
}

const AGAVES: [number, number, number][] = [[-7.4, -1.2, 1.1], [7.2, -1.6, 1.2], [7.6, 5, 0.85], [-2.8, 1.4, 0.8]];
function Agaves() {
  const leaf = useMemo(() => new THREE.ConeGeometry(1, 1, 5).translate(0, 0.5, 0), []);
  const items = useMemo(() => AGAVES.flatMap(([x, z, s]) => Array.from({ length: 13 }, (_, i) => ({ p: [x, 0.05, z] as P3, s: [0.15 * s, (i % 2 ? 1.5 : 1.15) * s, 0.09 * s] as P3, r: (i / 13) * Math.PI * 2, t: i === 0 ? 0 : i % 2 ? 0.55 : 1.05, c: ["#4f8f8a", "#6aa79a", "#3f7d78"][i % 3] }))), []);
  return <Scatter items={items}><primitive object={leaf} attach="geometry" /></Scatter>;
}

const TacoCart = ({ p }: { p: P3 }) => <group position={p}>
  <Box p={[0, 0.8, 0]} s={[2, 0.8, 1]} c="#1fa6a0" /><Box p={[0, 1.24, 0]} s={[2.15, 0.1, 1.15]} c="#f4efe4" />
  {[-0.7, 0.7].map((x) => <Wheel key={x} p={[x, 0.36, 0.56]} r={0.36} />)}
  {[-0.9, 0.9].map((x) => <Beam key={x} a={[x, 1.2, -0.4]} b={[x, 2.35, -0.4]} c="#7a5236" />)}
  {Array.from({ length: 6 }, (_, i) => <Box key={i} p={[-0.9 + i * 0.36, 2.42, 0]} s={[0.36, 0.14, 1.3]} c={i % 2 ? "#f4efe4" : "#e2562b"} />)}
  {[-0.55, 0, 0.55].map((x) => <group key={x} position={[x, 1.34, 0.15]}><mesh><torusGeometry args={[0.2, 0.08, 8, 14, Math.PI]} /><M c="#f2c25b" /></mesh><Box p={[0, 0.1, 0]} s={[0.24, 0.12, 0.1]} c="#4f9a4a" /></group>)}
</group>;

export function MexicoCity() {
  return <group>
    <Angel p={[-1.6, 0, -2.6]} />
    <PapelPicado />
    <TacoCart p={[-5.6, 0, 3]} />
    <Agaves />
    {([[1.4, "#e0387f", 2.6], [3.8, "#f2b134", 3.4], [6.2, "#2f78b7", 2.4]] as const).map(([x, c, h]) => <group key={x} position={[x, 0, -5.6]}><Box p={[0, h / 2, 0]} s={[2.2, h, 2]} c={c} /><Box p={[0, h + 0.12, 0]} s={[2.4, 0.24, 2.2]} c="#f4ead2" /><Box p={[0, 0.55, 1.02]} s={[0.55, 1.1, 0.06]} c="#5a3826" />{[-0.6, 0.6].map((k) => <Box key={k} p={[k, h - 0.7, 1.02]} s={[0.45, 0.55, 0.06]} c="#f4ead2" />)}</group>)}
    <Tower p={[-7.4, 0, -5.8]} s={[2.2, 2.8, 2.2]} wall="#c98a5c" />
    <Tree p={[7.8, 0, -6.4]} s={0.9} c="#8a6fc4" /><Tree p={[-4.8, 0, -3.2]} s={0.9} c="#8a6fc4" /><Lamp p={[3, 0, 3]} />
  </group>;
}

/* ---------- Lisbon: the About museum ---------- */

const Turret = ({ p }: { p: P3 }) => <group position={p}><Cyl p={[0, 0, 0]} a={[0.32, 0.26, 0.8]} c="#ece0c6" seg={10} /><Dome p={[0, 0.4, 0]} r={0.34} c="#cdbb95" /><Ball p={[0, 0.82, 0]} r={0.08} c="#cdbb95" /></group>;

function BelemTower({ p }: { p: P3 }) {
  const stone = "#ece0c6", shade = "#cdbb95";
  const merlons = useMemo(() => {
    const out: { p: P3; s: P3; c: string }[] = [];
    for (let i = 0; i < 11; i++) out.push({ p: [-2.5 + i * 0.5, 1.2, 2.55], s: [0.28, 0.42, 0.2], c: shade });
    for (let i = 0; i < 8; i++) for (const x of [-2.6, 2.6]) out.push({ p: [x, 1.2, -1.2 + i * 0.5], s: [0.2, 0.42, 0.28], c: shade });
    for (let i = 0; i < 6; i++) out.push({ p: [-1.2 + i * 0.48, 5.15, 1.38], s: [0.26, 0.34, 0.16], c: stone }, { p: [1.38, 5.15, -1.2 + i * 0.48], s: [0.16, 0.34, 0.26], c: stone });
    return out;
  }, []);
  return <group position={p}>
    <Box p={[0, 0.5, 0.6]} s={[5.4, 1, 4]} c="#e0d2b2" /><Scatter items={merlons}><boxGeometry /></Scatter>
    <Box p={[0, 2.9, 0]} s={[2.6, 3.9, 2.6]} c={stone} /><Box p={[0, 4.9, 0]} s={[3, 0.22, 3]} c={shade} />
    <Box p={[0, 3.2, 1.38]} s={[2, 0.16, 0.3]} c={shade} />
    {[-0.65, 0, 0.65].map((x) => <group key={x}><Box p={[x, 3.7, 1.32]} s={[0.34, 0.7, 0.06]} c="#54463a" /><Box p={[x, 2.2, 1.32]} s={[0.28, 0.5, 0.06]} c="#54463a" /></group>)}
    <Box p={[0, 5.9, 0]} s={[1.7, 1.4, 1.7]} c={stone} /><Pyramid p={[0, 7, 0]} w={1.35} h={0.8} c={shade} />
    {[-1.35, 1.35].flatMap((x) => [-1.35, 1.35].map((z) => <Turret key={`${x}${z}`} p={[x, 5.25, z]} />))}
    <Turret p={[-2.55, 1.35, 2.5]} /><Turret p={[2.55, 1.35, 2.5]} />
  </group>;
}

/** A wall of blue and white tiles. */
function TiledWall({ p }: { p: P3 }) {
  const tiles = useMemo(() => Array.from({ length: 13 * 5 }, (_, i) => { const x = i % 13, y = Math.floor(i / 13); return { p: [-2.7 + x * 0.45, 0.45 + y * 0.45, 0.22] as P3, s: [0.41, 0.41, 0.08] as P3, c: (x + y) % 2 ? "#f4f6f8" : (x * 3 + y) % 4 === 0 ? "#123f7a" : "#2f78c4" }; }), []);
  return <group position={p}><Box p={[0, 1.4, 0]} s={[6.2, 2.8, 0.4]} c="#f2e8d2" /><Scatter items={tiles} cast={false}><boxGeometry /></Scatter><Box p={[0, 2.92, 0]} s={[6.5, 0.24, 0.6]} c="#b5533a" /></group>;
}

export function Museum() {
  const tram = useRef<THREE.Group>(null), still = useContext(Still);
  useFrame(({ clock }) => { if (tram.current && !still) tram.current.position.x = 2.4 + Math.sin(clock.elapsedTime * 0.35) * 4; });
  const sign = useMemo(() => signTexture(["MUSEUM"], "#f6f1e8", "#123f7a"), []);
  return <group>
    <BelemTower p={[-4.8, 0, -3.5]} />
    <TiledWall p={[3.8, 0, -4.6]} />
    <mesh position={[3.8, 3.75, -4.4]} rotation={[0, 0.5, 0]}><planeGeometry args={[2.8, 1.4]} /><meshBasicMaterial map={sign} transparent toneMapped={false} /></mesh>
    <Box p={[0, 0.05, 1]} s={[17, 0.04, 1.2]} c="#6a625a" />
    <group ref={tram} position={[2.4, 0, 1]}><Box p={[0, 0.7, 0]} s={[2.6, 0.9, 1.1]} c="#f2c01f" /><Box p={[0, 1.42, 0]} s={[2.5, 0.54, 1.06]} c="#f7ecd0" /><Box p={[0, 1.78, 0]} s={[2.75, 0.18, 1.2]} c="#c78c14" />{[-0.75, 0, 0.75].map((k) => <Box key={k} p={[k, 1.42, 0.54]} s={[0.5, 0.36, 0.06]} c="#33535c" />)}{[-0.8, 0.8].map((x) => <Wheel key={x} p={[x, 0.22, 0.5]} r={0.2} />)}<Beam a={[0, 1.85, 0]} b={[-0.6, 2.8, 0]} c="#33383e" /></group>
    <Tree p={[7.6, 0, -1.5]} s={0.8} /><Tree p={[-7.6, 0, 3]} s={0.7} /><Tree p={[7.8, 0, -6]} /><Lamp p={[3, 0, 3]} /><Palm p={[7, 0, 5]} s={0.7} />
  </group>;
}

/* ---------- Lagos: still being built ---------- */

function Crane({ p }: { p: P3 }) {
  const y = "#f2b134";
  const braces = useMemo(() => Array.from({ length: 10 }, (_, i) => ({ p: [0, 0.6 + i * 0.75, 0] as P3, s: [0.58, 0.1, 0.58] as P3, c: "#8a6414" })), []);
  return <group position={p}>
    <Box p={[0, 0.2, 0]} s={[1.6, 0.4, 1.6]} c="#8d9096" />
    {[-0.22, 0.22].flatMap((x) => [-0.22, 0.22].map((z) => <Box key={`${x}${z}`} p={[x, 4, z]} s={[0.12, 7.6, 0.12]} c={y} />))}
    <Scatter items={braces}><boxGeometry /></Scatter>
    <Box p={[0, 7.9, 0]} s={[0.8, 0.5, 0.8]} c={y} />
    <Box p={[2.4, 8.2, 0]} s={[6, 0.24, 0.3]} c={y} /><Box p={[-1.5, 8.2, 0]} s={[1.8, 0.24, 0.3]} c={y} /><Box p={[-2.1, 7.9, 0]} s={[0.8, 0.6, 0.6]} c="#4c4f55" />
    <Box p={[0, 8.8, 0]} s={[0.18, 1.1, 0.18]} c={y} /><Beam a={[0, 9.3, 0]} b={[5.2, 8.3, 0]} c="#33383e" /><Beam a={[0, 9.3, 0]} b={[-2.2, 8.3, 0]} c="#33383e" />
    <Beam a={[4.6, 8.1, 0]} b={[4.6, 4.4, 0]} r={0.03} c="#33383e" /><Box p={[4.6, 4.2, 0]} s={[1.6, 0.3, 0.7]} c="#9a9ea4" />
  </group>;
}

export function Lagos() {
  const sign = useMemo(() => signTexture(["BRIDGE WORKS", "Coming soon"], "#f2b134", "#1c1c1c", { w: 320, h: 160 }), []);
  return <group>
    {/* a bridge that stops half way */}
    {[-6.8, -3.8, -0.8].map((x) => <Box key={x} p={[x, 1.1, -3.4]} s={[0.7, 2.2, 1.2]} c="#c9c2b4" />)}
    {[2.2, 5.2].map((x) => <group key={x}><Box p={[x, 0.7, -3.4]} s={[0.7, 1.4, 1.2]} c="#c9c2b4" />{[-0.2, 0.2].map((k) => <Beam key={k} a={[x + k, 1.4, -3.4]} b={[x + k, 2.2, -3.4]} c="#9a5b3a" />)}</group>)}
    <Box p={[-4.3, 2.4, -3.4]} s={[8.2, 0.42, 1.9]} c="#7d828a" />{[-7, -5.4, -3.8, -2.2, -0.6].map((x) => <Box key={x} p={[x, 2.64, -3.4]} s={[0.8, 0.03, 0.12]} c="#f2d65c" />)}
    {[-0.55, 0, 0.55].map((z) => <Beam key={z} a={[-0.2, 2.4, -3.4 + z]} b={[0.7, 2.45, -3.4 + z]} c="#9a5b3a" />)}
    <Crane p={[2.2, 0, -5.8]} />
    {/* yellow bus */}
    <group position={[4.2, 0, 1.2]} rotation={[0, 0.2, 0]} scale={1.35}><Box p={[0, 0.65, 0]} s={[2.3, 0.7, 1]} c="#f2c01f" /><Box p={[-0.1, 1.2, 0]} s={[2.05, 0.46, 0.98]} c="#f2c01f" /><Box p={[-0.1, 1.2, 0]} s={[1.8, 0.3, 1]} c="#33535c" />{[0.5, 0.78].map((y) => <Box key={y} p={[0, y, 0]} s={[2.32, 0.1, 1.02]} c="#1c1c1c" />)}{[-0.75, 0.75].flatMap((x) => [-0.5, 0.5].map((z) => <Wheel key={`${x}${z}`} p={[x, 0.28, z]} />))}</group>
    <group position={[-5.4, 0, 2.4]} rotation={[0, 0.6, 0]}>{[-1, 1].map((x) => <Cyl key={x} p={[x, 0.8, 0]} a={[0.08, 0.08, 1.6]} c="#4c4f55" seg={8} />)}<Box p={[0, 1.95, -0.06]} s={[2.8, 1.4, 0.1]} c="#c78c14" /><mesh position={[0, 1.95, 0.01]}><planeGeometry args={[2.8, 1.4]} /><meshBasicMaterial map={sign} transparent toneMapped={false} /></mesh></group>
    {[-1.6, -0.6, 0.4].map((x) => <group key={x} position={[x, 0, -0.8]}><mesh position={[0, 0.35, 0]} castShadow><coneGeometry args={[0.22, 0.7, 10]} /><M c="#e2562b" /></mesh><Cyl p={[0, 0.36, 0]} a={[0.13, 0.15, 0.12]} c="#f4efe4" seg={10} /></group>)}
    <Tower p={[7.2, 0, -4.4]} s={[2.2, 4, 2.2]} wall="#7f9a8c" glass="#c6e4d8" /><Tower p={[-7.4, 0, -6.2]} s={[2.2, 3, 2.2]} wall="#b36a55" />
    <Palm p={[-7.4, 0, -0.6]} /><Palm p={[7.4, 0, 1]} /><Tree p={[7, 0, -7]} />
  </group>;
}
