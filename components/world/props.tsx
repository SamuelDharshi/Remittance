"use client";
import { useFrame } from "@react-three/fiber";
import { useContext, useMemo, useRef } from "react";
import { Night, Still } from "./night";
import * as THREE from "three";

export type P3 = [number, number, number];
export const M = ({ c, r = 0.85, m = 0 }: { c: string; r?: number; m?: number }) => <meshStandardMaterial color={c} roughness={r} metalness={m} />;
export const Box = ({ p, s, c, ry = 0 }: { p: P3; s: P3; c: string; ry?: number }) => <mesh position={p} rotation={[0, ry, 0]} castShadow receiveShadow><boxGeometry args={s} /><M c={c} /></mesh>;
export const Cyl = ({ p, a, c, seg = 24, m = 0 }: { p: P3; a: [number, number, number]; c: string; seg?: number; m?: number }) => <mesh position={p} castShadow receiveShadow><cylinderGeometry args={[a[0], a[1], a[2], seg]} /><M c={c} r={m ? 0.3 : 0.85} m={m} /></mesh>;
export const Ball = ({ p, r, c, m = 0 }: { p: P3; r: number; c: string; m?: number }) => <mesh position={p} castShadow><sphereGeometry args={[r, 24, 18]} /><M c={c} r={m ? 0.3 : 0.8} m={m} /></mesh>;
export const Pyramid = ({ p, w, h, c, seg = 4 }: { p: P3; w: number; h: number; c: string; seg?: number }) => <mesh position={p} rotation={[0, Math.PI / 4, 0]} castShadow><coneGeometry args={[w, h, seg]} /><M c={c} /></mesh>;

function windowTexture(wall: string, glass: string, lit: string) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 64;
  const g = cv.getContext("2d")!;
  g.fillStyle = wall; g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x * 7 + y * 5) % 11 === 0 ? lit : glass; g.fillRect(x * 16 + 4, y * 16 + 3, 8, 10); }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Only the lit windows, used as the glow map after dark. */
function glowTexture(seed: number) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 64;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#000"; g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if ((x * 5 + y * 3 + seed) % 7 < 4) { g.fillStyle = "#ffffff"; g.fillRect(x * 16 + 4, y * 16 + 3, 8, 10); }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** A building block with a real window grid. */
export function Tower({ p, s, wall, glass = "#2f4a5c", lit = "#ffd983", roof }: { p: P3; s: P3; wall: string; glass?: string; lit?: string; roof?: string }) {
  const [w, h, d] = s;
  const night = useContext(Night);
  const [mx, mz, gx, gz] = useMemo(() => {
    const fit = (t: THREE.CanvasTexture, wide: number) => { t.repeat.set(Math.max(1, Math.round(wide / 1.4)), Math.max(1, Math.round(h / 1.6))); return t; };
    const seed = Math.round(w * 7 + h * 3);
    return [fit(windowTexture(wall, glass, lit), d), fit(windowTexture(wall, glass, lit), w), fit(glowTexture(seed), d), fit(glowTexture(seed + 2), w)];
  }, [w, h, d, wall, glass, lit]);
  return <group position={p}>
    <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
      <boxGeometry args={s} />
      {[mx, mx, null, null, mz, mz].map((t, i) => <meshStandardMaterial key={`${i}${night}`} attach={`material-${i}`} map={t ?? undefined} color={t ? "#ffffff" : roof ?? wall} roughness={0.7} emissive={night && t ? lit : "#000000"} emissiveMap={night && t ? (i < 2 ? gx : gz) : null} emissiveIntensity={1.15} />)}
    </mesh>
    <Box p={[0, h + 0.1, 0]} s={[w * 0.5, 0.2, d * 0.5]} c={roof ?? "#6c6a66"} />
  </group>;
}

export function Tree({ p, s = 1, c = "#5f8a3f" }: { p: P3; s?: number; c?: string }) {
  return <group position={p} scale={s}><Cyl p={[0, 0.5, 0]} a={[0.12, 0.18, 1]} c="#7a5236" seg={8} />{([[0, 1.35, 0, 0.7], [0.4, 1.1, 0.2, 0.45], [-0.35, 1.15, -0.2, 0.5]] as const).map(([x, y, z, r], i) => <mesh key={i} position={[x, y, z]} castShadow><icosahedronGeometry args={[r, 1]} /><meshStandardMaterial color={c} flatShading /></mesh>)}</group>;
}
export function Palm({ p, s = 1 }: { p: P3; s?: number }) {
  const crown = useRef<THREE.Group>(null), still = useContext(Still);
  useFrame(({ clock }) => { if (crown.current && !still) { const t = clock.elapsedTime * 1.2 + p[0] * 0.7 + p[2]; crown.current.rotation.z = Math.sin(t) * 0.09; crown.current.rotation.x = Math.cos(t * 0.8) * 0.05; } });
  return <group position={p} scale={s}>
    <mesh position={[0.04, 0.55, 0]} rotation={[0, 0, -0.05]} castShadow><cylinderGeometry args={[0.12, 0.18, 1.15, 8]} /><M c="#a8744a" /></mesh>
    <mesh position={[0.13, 1.6, 0]} rotation={[0, 0, -0.12]} castShadow><cylinderGeometry args={[0.09, 0.12, 1.1, 8]} /><M c="#a8744a" /></mesh>
    <group ref={crown} position={[0.22, 2.15, 0]}>
      {[0, 1, 2, 3, 4, 5, 6].map((i) => <group key={i} rotation={[0, (i * Math.PI * 2) / 7, 0]}>
        <mesh position={[0.4, 0.08, 0]} rotation={[0, 0, -0.12]} scale={[1, 0.1, 0.38]} castShadow><sphereGeometry args={[0.48, 10, 8]} /><M c={i % 2 ? "#2f9a66" : "#1f7f57"} /></mesh>
        <mesh position={[1.05, -0.17, 0]} rotation={[0, 0, -0.55]} scale={[1, 0.1, 0.27]} castShadow><sphereGeometry args={[0.45, 10, 8]} /><M c={i % 2 ? "#43ad70" : "#2f9a66"} /></mesh>
      </group>)}
      {[[0.12, 0.1], [-0.1, 0.08], [0, -0.13]].map(([x, z]) => <mesh key={`${x}${z}`} position={[x, -0.08, z]} castShadow><sphereGeometry args={[0.11, 10, 8]} /><M c="#8a5a3b" /></mesh>)}
    </group>
  </group>;
}
export const Lamp = ({ p }: { p: P3 }) => <group position={p}><Cyl p={[0, 0.8, 0]} a={[0.05, 0.07, 1.6]} c="#3a3f45" seg={8} /><mesh position={[0, 1.7, 0]}><sphereGeometry args={[0.16, 12, 12]} /><meshStandardMaterial color="#ffe7a8" emissive="#ffcf5a" emissiveIntensity={0.9} /></mesh></group>;
export const Road = ({ p, s }: { p: V2; s: V2 }) => <group><Box p={[p[0], 0.03, p[1]]} s={[s[0], 0.04, s[1]]} c="#4c4f55" />{Array.from({ length: Math.floor(Math.max(...s) / 2) }, (_, i) => { const along = s[0] > s[1]; const k = -Math.max(...s) / 2 + 1 + i * 2; return <Box key={i} p={[p[0] + (along ? k : 0), 0.06, p[1] + (along ? 0 : k)]} s={along ? [0.8, 0.02, 0.1] : [0.1, 0.02, 0.8]} c="#f2d65c" />; })}</group>;
type V2 = [number, number];

function Pagoda({ p, tiers = 5 }: { p: P3; tiers?: number }) {
  return <group position={p}><Box p={[0, 0.3, 0]} s={[4.2, 0.6, 4.2]} c="#b9ab93" />
    {Array.from({ length: tiers }, (_, i) => { const w = 2.6 - i * 0.34, y = 0.6 + i * 1.45; return <group key={i}><Box p={[0, y + 0.5, 0]} s={[w, 1, w]} c="#b5332a" /><Box p={[0, y + 0.5, w / 2 + 0.01]} s={[w * 0.35, 0.65, 0.05]} c="#f2c56b" /><Pyramid p={[0, y + 1.22, 0]} w={w * 1.12} h={0.5} c="#2f4a45" />{[-1, 1].flatMap((sx) => [-1, 1].map((sz) => <Box key={`${sx}${sz}`} p={[sx * w * 0.76, y + 1.12, sz * w * 0.76]} s={[0.18, 0.18, 0.18]} c="#e8b730" />))}</group>; })}
    <Cyl p={[0, 0.6 + tiers * 1.45 + 0.5, 0]} a={[0.05, 0.12, 1]} c="#e8b730" m={0.8} /></group>;
}
const PearlTower = ({ p }: { p: P3 }) => <group position={p}>{[0, 1, 2].map((k) => { const a = (k * Math.PI * 2) / 3; return <mesh key={k} position={[Math.cos(a) * 0.9, 1.5, Math.sin(a) * 0.9]} rotation={[Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3]} castShadow><cylinderGeometry args={[0.18, 0.22, 3.4, 10]} /><M c="#d9d2c8" /></mesh>; })}<Cyl p={[0, 4.4, 0]} a={[0.3, 0.3, 9]} c="#d9d2c8" /><Ball p={[0, 3.2, 0]} r={1.35} c="#d9532c" m={0.45} /><Ball p={[0, 7.6, 0]} r={0.95} c="#d9532c" m={0.45} /><Ball p={[0, 9.7, 0]} r={0.45} c="#d9532c" m={0.45} /><Cyl p={[0, 11.4, 0]} a={[0.03, 0.1, 3]} c="#e9e4da" m={0.7} /></group>;
const Gate = ({ p }: { p: P3 }) => <group position={p}>{[-1.4, 1.4].map((x) => <Cyl key={x} p={[x, 1.3, 0]} a={[0.18, 0.2, 2.6]} c="#b5332a" seg={12} />)}<Box p={[0, 2.5, 0]} s={[3.8, 0.28, 0.4]} c="#b5332a" /><Box p={[0, 2.95, 0]} s={[4.4, 0.2, 0.75]} c="#2f4a45" /><Box p={[0, 2.18, 0]} s={[1.3, 0.34, 0.16]} c="#e8b730" />{[-0.8, 0.8].map((x) => <mesh key={x} position={[x, 1.85, 0]}><sphereGeometry args={[0.24, 16, 12]} /><meshStandardMaterial color="#e4442f" emissive="#c8301c" emissiveIntensity={0.8} /></mesh>)}</group>;

export function MoneyQuarter() {
  return <group>
    <Pagoda p={[22.5, 0, -2.5]} /><PearlTower p={[31.5, 0, -3.5]} />
    <Tower p={[27, 0, -5.4]} s={[2.4, 10, 2.4]} wall="#56788c" glass="#b5dbe6" roof="#354d5c" /><Tower p={[33.8, 0, 2.4]} s={[2.4, 4.5, 2.4]} wall="#a8433a" glass="#f2c56b" /><Tower p={[19.6, 0, -6]} s={[1.8, 5, 1.8]} wall="#d6c19a" />
    <Gate p={[22, 0, 3.5]} /><Road p={[28, 7]} s={[15, 1.8]} />
    {([[29.4, 2.4], [30.1, 2.9], [29.5, 3.5]] as const).map(([x, z], i) => <Cyl key={i} p={[x, 0.12 + i * 0.01, z]} a={[0.36, 0.36, 0.24]} c="#e8b730" m={0.6} />)}
    <Tree p={[34.5, 0, -6]} c="#d97a8e" /><Tree p={[19.5, 0, 0.5]} c="#d97a8e" s={0.85} /><Tree p={[32, 0, 5]} c="#d97a8e" s={0.7} />
  </group>;
}
