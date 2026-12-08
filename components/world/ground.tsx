"use client";
// Island land: beach, rocky shelf, a coloured lip and the ground, plus the life around it
// (planting, lanterns, a jetty, boats, birds, clouds) and the cloud bank over hidden countries.
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useContext, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import * as THREE from "three";
import type { V } from "./map";
import { Night, Still } from "./night";
import { ART } from "./palette";
import { Box, Cyl, Palm } from "./props";

const rnd = (n: number) => { const x = Math.sin(n * 127.1 + 11.3) * 43758.5453; return x - Math.floor(x); };

/** A rounded rectangle with a wavy edge that only ever bulges outward, so the walkable area stays covered. */
function outline(w: number, d: number, r: number, wobble: number, seed: number) {
  const shape = new THREE.Shape();
  const hw = w / 2 - r, hd = d / 2 - r;
  const corners: [number, number, number][] = [[hw, hd, 0], [-hw, hd, 0.5], [-hw, -hd, 1], [hw, -hd, 1.5]];
  const pts: [number, number, number, number][] = []; // x, y, nx, ny
  corners.forEach(([cx, cy, start], c) => {
    for (let i = 0; i <= 8; i++) { const a = (start + (i / 8) * 0.5) * Math.PI; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.cos(a), Math.sin(a)]); }
    const [nx, ny] = corners[(c + 1) % 4], a = (start + 0.5) * Math.PI, ex = Math.cos(a), ey = Math.sin(a);
    for (let i = 1; i < 9; i++) pts.push([cx + (nx - cx) * (i / 9) + ex * r, cy + (ny - cy) * (i / 9) + ey * r, ex, ey]);
  });
  pts.forEach(([x, y, nx, ny], i) => {
    const t = (i / pts.length) * Math.PI * 2;
    const k = wobble * (0.5 + 0.3 * Math.sin(t * 7 + seed) + 0.2 * Math.sin(t * 17 + seed * 2.3));
    if (i) shape.lineTo(x + nx * k, y + ny * k); else shape.moveTo(x + nx * k, y + ny * k);
  });
  shape.closePath();
  return shape;
}

const geometries = new Map<string, THREE.ExtrudeGeometry>();
/** A bevelled slab from y0 to y1, cached: islands are built and dropped as clouds open and close. */
export function slab(w: number, d: number, r: number, wobble: number, seed: number, y0: number, y1: number, bevel = 0.12) {
  const key = [w, d, r, wobble, seed, y0, y1, bevel].join();
  let g = geometries.get(key);
  if (!g) {
    g = new THREE.ExtrudeGeometry(outline(w, d, r, wobble, seed), { depth: Math.max(0.01, y1 - y0 - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2 });
    g.rotateX(-Math.PI / 2);
    g.translate(0, y0 + bevel, 0);
    geometries.set(key, g);
  }
  return g;
}

const textures = new Map<string, THREE.CanvasTexture>();
/** Mottled ground with soft, hand-laid stones. Cap UVs are in world units, so the repeat is 1 / tile size. */
export function groundTexture(base: string) {
  let t = textures.get(base);
  if (t) return t;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 512;
  const g = cv.getContext("2d")!;
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  const dab = (x: number, y: number, r: number, c: string) => { g.fillStyle = c; for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) { g.beginPath(); g.ellipse(x + ox, y + oy, r, r * 0.8, rnd(r) * 3, 0, Math.PI * 2); g.fill(); } };
  for (let i = 0; i < 90; i++) dab(rnd(i) * 512, rnd(i + 200) * 512, 14 + rnd(i + 400) * 42, rnd(i + 600) > 0.5 ? "rgba(255,244,214,0.10)" : "rgba(110,60,30,0.07)");
  for (let i = 0; i < 520; i++) dab(rnd(i + 900) * 512, rnd(i + 1500) * 512, 1.5 + rnd(i + 2100) * 3, rnd(i + 2700) > 0.5 ? "rgba(255,255,255,0.22)" : "rgba(90,55,30,0.2)");
  t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / 9, 1 / 9);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  textures.set(base, t);
  return t;
}

type Item = { p: [number, number, number]; s: [number, number, number]; r?: number; t?: number; c?: string }; // r: turn, t: lean
/** Many copies of one shape in a single draw call. */
export function Scatter({ items, color = "#ffffff", cast = true, children }: { items: Item[]; color?: string; cast?: boolean; children: ReactNode }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new THREE.Object3D(), c = new THREE.Color();
    items.forEach((it, i) => {
      o.position.set(...it.p); o.scale.set(...it.s); o.rotation.set(0, it.r ?? 0, it.t ?? 0); o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, c.set(it.c ?? color));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [items, color]);
  return <instancedMesh ref={ref} args={[undefined, undefined, items.length]} castShadow={cast} receiveShadow>{children}<meshStandardMaterial roughness={0.85} flatShading /></instancedMesh>;
}

/** A harbour lantern; it glows after dark. */
export function Lantern({ p, c = ART.gold }: { p: [number, number, number]; c?: string }) {
  const night = useContext(Night);
  return <group position={p}>
    <Cyl p={[0, 0.65, 0]} a={[0.05, 0.08, 1.3]} c={ART.ink} seg={8} />
    <mesh position={[0, 1.42, 0]}><octahedronGeometry args={[0.2, 0]} /><meshStandardMaterial color={c} emissive={c} emissiveIntensity={night ? 2.4 : 0.35} /></mesh>
    <mesh position={[0, 1.66, 0]} castShadow><coneGeometry args={[0.2, 0.16, 8]} /><meshStandardMaterial color={ART.ink} /></mesh>
    {night && <mesh position={[0, 1.42, 0]}><sphereGeometry args={[0.55, 12, 10]} /><meshBasicMaterial color={c} transparent opacity={0.16} depthWrite={false} blending={THREE.AdditiveBlending} /></mesh>}
  </group>;
}

/** A little sailing boat that rocks on the water. */
export function Sailboat({ hull = ART.coral, sail = ART.paper }: { hull?: string; sail?: string }) {
  const g = useRef<THREE.Group>(null), still = useContext(Still);
  const sailShape = useMemo(() => { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(1.05, 0); s.quadraticCurveTo(0.55, 0.9, 0, 1.8); s.closePath(); return s; }, []);
  useFrame(({ clock }) => { if (g.current && !still) { g.current.rotation.z = Math.sin(clock.elapsedTime * 1.4) * 0.07; g.current.position.y = Math.sin(clock.elapsedTime * 1.9) * 0.05; } });
  return <group ref={g}>
    <mesh position={[0, 0.1, 0]} rotation={[0, 0, Math.PI / 2]} scale={[0.55, 1, 1]} castShadow><capsuleGeometry args={[0.36, 1.2, 6, 14]} /><meshStandardMaterial color={hull} roughness={0.6} /></mesh>
    <Box p={[0, 0.32, 0]} s={[1.5, 0.07, 0.52]} c={ART.wood} />
    <Cyl p={[0.05, 1.3, 0]} a={[0.03, 0.04, 2]} c={ART.wood} seg={6} />
    <mesh position={[0.1, 0.5, 0]} castShadow><shapeGeometry args={[sailShape]} /><meshStandardMaterial color={sail} side={THREE.DoubleSide} /></mesh>
    <mesh position={[0, 0.5, 0]} rotation={[0, Math.PI, 0]} scale={[0.65, 0.8, 1]}><shapeGeometry args={[sailShape]} /><meshStandardMaterial color={ART.gold} side={THREE.DoubleSide} /></mesh>
  </group>;
}

type IslandProps = { c: V; size: V; ground: string; accent: string; onWalk: (e: ThreeEvent<MouseEvent>) => void };

export function Island({ c, size, ground, accent, onWalk }: IslandProps) {
  const [w, d] = size;
  const [hover, setHover] = useState(false);
  const rim = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => { const m = rim.current?.material as THREE.MeshBasicMaterial | undefined; if (m) m.opacity = THREE.MathUtils.damp(m.opacity, hover ? 0.5 : 0, 8, dt); });
  const seed = Math.abs(c[0] * 7 + c[1] * 13) % 97;
  const tex = useMemo(() => groundTexture(ground), [ground]);
  const decor = useMemo(() => {
    // planting hugs the back and side edges; the front stays open
    const spot = (i: number): [number, number] => {
      const k = rnd(seed + i), edge = i % 3;
      return edge === 0 ? [-w / 2 + 0.1 + rnd(seed + i + 5) * 0.7, (k - 0.5) * (d - 2)] : edge === 1 ? [(k - 0.5) * (w - 2), -d / 2 + 0.1 + rnd(seed + i + 6) * 0.7] : [w / 2 - 0.1 - rnd(seed + i + 7) * 0.5, (k - 0.5) * (d - 3)];
    };
    const tufts: Item[] = Array.from({ length: 90 }, (_, i) => { const [x, z] = spot(i); const s = 0.16 + rnd(seed + i + 9) * 0.22; return { p: [x, s * 0.6, z], s: [s, s * (0.9 + rnd(i) * 0.8), s], r: rnd(i + 3) * 6, c: ["#4f8f5a", "#6fae63", "#2f7a5f", "#93bf6a"][i % 4] }; });
    const flowers: Item[] = Array.from({ length: 48 }, (_, i) => { const [x, z] = spot(i * 5 + 1); return { p: [x + (rnd(i + 40) - 0.5) * 0.5, 0.3 + rnd(i + 41) * 0.18, z + (rnd(i + 42) - 0.5) * 0.5], s: [0.09, 0.09, 0.09], c: [accent, ART.gold, ART.paper][i % 3] }; });
    const rocks: Item[] = Array.from({ length: 34 }, (_, i) => {
      const a = (i / 34) * Math.PI * 2 + rnd(i + seed) * 0.15, cos = Math.cos(a), sin = Math.sin(a);
      const k = Math.min((w / 2 + 1.5) / Math.max(0.001, Math.abs(cos)), (d / 2 + 1.5) / Math.max(0.001, Math.abs(sin)), Math.hypot(w, d) / 2 - 0.4);
      const s = 0.18 + rnd(seed + i + 70) ** 2 * 0.6;
      return { p: [cos * k, -1.12, sin * k], s: [s, s * 0.75, s], r: rnd(i + 8) * 6, c: ["#a8795a", "#8f6a55", "#c2966f"][i % 3] };
    });
    return { tufts, flowers, rocks };
  }, [w, d, seed, accent]);
  return <group position={[c[0], 0, c[1]]} onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = "pointer"; }} onPointerOut={() => { setHover(false); document.body.style.cursor = ""; }}>
    <mesh ref={rim} geometry={slab(w + 5.6, d + 5.6, 5, 0.9, seed, -1.34, -1.3, 0)}><meshBasicMaterial color="#fff1c4" transparent opacity={0} depthWrite={false} /></mesh>
    {/* beach, wet sand, rock shelf, coloured lip, ground */}
    <mesh geometry={slab(w + 3.4, d + 3.4, 4.2, 1.1, seed + 1, -1.7, -1.24, 0.2)} receiveShadow><meshStandardMaterial color={ART.sand} roughness={0.95} /></mesh>
    <mesh geometry={slab(w + 2.8, d + 2.8, 3.8, 0.8, seed + 2, -1.35, -1.08, 0.12)} receiveShadow><meshStandardMaterial color="#f7dfae" roughness={0.95} /></mesh>
    <mesh geometry={slab(w + 1.8, d + 1.8, 2.8, 0.65, seed + 3, -1.2, -0.22, 0.28)} castShadow receiveShadow><meshStandardMaterial color={ART.rock} roughness={0.95} flatShading /></mesh>
    <mesh geometry={slab(w + 1.9, d + 1.9, 2.6, 0.3, seed + 4, -0.32, -0.05, 0.1)} castShadow receiveShadow><meshStandardMaterial color={accent} roughness={0.8} /></mesh>
    <mesh geometry={slab(w + 1.5, d + 1.5, 2.4, 0.2, seed + 5, -0.16, 0, 0.05)} receiveShadow onClick={onWalk}>
      <meshStandardMaterial attach="material-0" map={tex} roughness={0.95} />
      <meshStandardMaterial attach="material-1" color={ground} roughness={0.95} />
    </mesh>
    <Scatter items={decor.tufts}><coneGeometry args={[1, 2, 5]} /></Scatter>
    <Scatter items={decor.flowers} cast={false}><icosahedronGeometry args={[1, 0]} /></Scatter>
    <Scatter items={decor.rocks}><dodecahedronGeometry args={[1, 0]} /></Scatter>
    {/* the plaza where you arrive */}
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 4.5]} receiveShadow><circleGeometry args={[2.1, 40]} /><meshStandardMaterial color="#ffe9c4" roughness={0.9} /></mesh>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 4.5]} receiveShadow><ringGeometry args={[1.72, 1.98, 40]} /><meshStandardMaterial color={accent} roughness={0.8} /></mesh>
    {/* jetty with a moored boat */}
    <group position={[-5.5, -0.95, d / 2 + 2.6]}>
      <Box p={[0, 0, 0]} s={[1.5, 0.14, 3.6]} c={ART.wood} />
      {[-1.4, -0.7, 0, 0.7, 1.4].map((z) => <Box key={z} p={[0, 0.09, z]} s={[1.6, 0.04, 0.5]} c="#b98556" />)}
      {[-0.65, 0.65].flatMap((x) => [0.2, 1.6].map((z) => <Cyl key={`${x}${z}`} p={[x, -0.15, z]} a={[0.11, 0.11, 0.9]} c={ART.wood} seg={8} />))}
      <Lantern p={[0.65, 0.05, 1.6]} />
      <group position={[1.9, -0.42, 0.9]} rotation={[0, Math.PI / 2, 0]}><Sailboat hull={accent} /></group>
    </group>
    {[-w / 2 + 0.3, -1.8, 2.6, w / 2 - 0.3].map((x) => <Lantern key={x} p={[x, 0, d / 2 + 0.25]} />)}
    <group position={[w / 2 + 0.9, -1.15, d / 2 + 0.2]}><Palm p={[0, 0, 0]} s={1.1} /></group>
    <group position={[-w / 2 - 1, -1.15, -d / 2 + 2]}><Palm p={[0, 0, 0]} s={0.95} /></group>
  </group>;
}

export function WalkMarker({ target }: { target: () => V | undefined }) {
  const g = useRef<THREE.Group>(null), still = useContext(Still);
  useFrame(({ clock }) => {
    const t = target(), n = g.current;
    if (!n) return;
    n.visible = !!t;
    if (t) { n.position.set(t[0], 0.06, t[1]); n.scale.setScalar(still ? 1 : 1 + Math.sin(clock.elapsedTime * 7) * 0.14); }
  });
  return <group ref={g} visible={false}><mesh rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[0.38, 0.56, 32]} /><meshBasicMaterial color={ART.coralDeep} transparent opacity={0.9} /></mesh></group>;
}

const PUFFS: [number, number, number, number][] = [[0, 0, 0, 1.5], [1.6, -0.2, 0.3, 1.1], [-1.5, -0.3, -0.2, 1], [0.5, 0.5, -0.4, 1]];

/** Drifting clouds, one draw call. */
export function Clouds() {
  const ref = useRef<THREE.InstancedMesh>(null), still = useContext(Still), night = useContext(Night);
  const o = useMemo(() => new THREE.Object3D(), []);
  const sky = useMemo(() => Array.from({ length: 11 }, (_, i) => ({ x: (rnd(i) - 0.5) * 300, y: 30 + rnd(i + 3) * 10, z: (rnd(i + 7) - 0.5) * 300, s: 0.6 + rnd(i + 11) * 0.6 })), []);
  const place = (time: number) => {
    const m = ref.current;
    if (!m) return;
    for (let i = 0; i < sky.length; i++) {
      const cl = sky[i], x = ((((cl.x + time * 0.9 + 150) % 300) + 300) % 300) - 150;
      for (let k = 0; k < PUFFS.length; k++) {
        const [px, py, pz, r] = PUFFS[k];
        o.position.set(x + px * cl.s, cl.y + py * cl.s, cl.z + pz * cl.s); o.scale.set(r * cl.s, r * cl.s * 0.55, r * cl.s); o.updateMatrix();
        m.setMatrixAt(i * PUFFS.length + k, o.matrix);
      }
    }
    m.instanceMatrix.needsUpdate = true;
  };
  useLayoutEffect(() => place(0));
  useFrame(({ clock }) => { if (!still) place(clock.elapsedTime); });
  return <instancedMesh ref={ref} args={[undefined, undefined, sky.length * PUFFS.length]} frustumCulled={false}><icosahedronGeometry args={[1, 1]} /><meshStandardMaterial color={night ? "#6d86a8" : "#fff4e2"} transparent opacity={0.42} flatShading depthWrite={false} /></instancedMesh>;
}

const BIRDS = 7;
/** One swept wing pointing along +x, lying flat. */
const wingGeometry = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, 0.45); s.quadraticCurveTo(0.55, 0.62, 1.15, -0.15); s.quadraticCurveTo(0.55, 0.05, 0, -0.45); s.closePath();
  const g = new THREE.ShapeGeometry(s, 6);
  g.rotateX(-Math.PI / 2);
  return g;
})();
/** A small flock circling whoever you are following. */
export function Birds({ around }: { around: MutableRefObject<THREE.Vector3> }) {
  const ref = useRef<THREE.InstancedMesh>(null), still = useContext(Still);
  const o = useMemo(() => { const d = new THREE.Object3D(); d.rotation.order = "YXZ"; return d; }, []);
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    const t = still ? 2 : clock.elapsedTime;
    for (let i = 0; i < BIRDS; i++) {
      const a = t * 0.28 + i * 0.19 + (i % 2) * 0.07, r = 11 + (i % 3) * 1.3;
      const x = around.current.x + Math.cos(a) * r, z = around.current.z + Math.sin(a) * r * 0.75, y = 9.5 + Math.sin(t * 0.7 + i) * 0.5 + (i % 3) * 0.5;
      const flap = Math.sin(t * 9 + i * 1.7) * 0.55, heading = Math.atan2(-Math.sin(a), Math.cos(a) * 0.75);
      for (let side = 0; side < 2; side++) {
        const s = side ? 1 : -1;
        o.position.set(x, y, z);
        o.rotation.set(0, heading, s * flap); o.scale.set(s * 0.55, 0.55, 0.55); o.updateMatrix();
        m.setMatrixAt(i * 2 + side, o.matrix);
      }
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[wingGeometry, undefined, BIRDS * 2]} frustumCulled={false}><meshBasicMaterial color={ART.paper} side={THREE.DoubleSide} /></instancedMesh>;
}

/** A country that is hidden: pale land with nothing built on it. */
export function FogIsland({ c, size }: { c: V; size: V }) {
  const [w, d] = size, night = useContext(Night);
  return <mesh position={[c[0], 0, c[1]]} geometry={slab(w + 2.4, d + 2.4, 3.6, 0.9, 5, -1.6, -0.2, 0.4)}><meshStandardMaterial color={night ? "#3a5672" : "#f3e7d2"} roughness={1} /></mesh>;
}

const hash = (s: string) => { let h = 7; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % 997; };

/** A hidden country sits under a bank of clay clouds. It billows up when covered and sinks away when you arrive. */
export function CloudCover({ id, c, size, covered }: { id: string; c: V; size: V; covered: boolean }) {
  const root = useRef<THREE.Group>(null), level = useRef(0);
  const night = useContext(Night), still = useContext(Still);
  const puffs = useMemo(() => {
    const [w, d] = size, n = hash(id);
    return Array.from({ length: 46 }, (_, i): Item => {
      const x = ((i % 7) / 6 - 0.5) * (w + 0.5) + (rnd(n + i) - 0.5) * 1.8, z = ((Math.floor(i / 7) % 7) / 6 - 0.5) * (d + 0.5) + (rnd(n + i + 60) - 0.5) * 1.8;
      const middle = 1 - Math.min(1, Math.hypot(x / w, z / d) * 1.6);
      const r = 1.5 + rnd(n + i + 120) * 1.1 + middle * 1.2;
      return { p: [x, 0.2 + middle * 2.2 + rnd(n + i + 180) * 0.8, z], s: [r, r * 0.72, r], r: rnd(n + i) * 6, c: night ? ["#53708f", "#47627f", "#60809f"][i % 3] : ["#fff6e6", "#f6e8d0", "#fffaf0"][i % 3] };
    });
  }, [id, size, night]);
  useFrame(({ clock }, dt) => {
    const g = root.current;
    if (!g) return;
    level.current = still ? (covered ? 1 : 0) : THREE.MathUtils.damp(level.current, covered ? 1 : 0, covered ? 2.4 : 3.2, Math.min(dt, 0.1));
    const s = level.current;
    g.visible = s > 0.015;
    g.scale.set(0.8 + 0.2 * s, Math.max(0.001, s), 0.8 + 0.2 * s);
    g.position.y = -(1 - s) * 1.5 + (still ? 0 : Math.sin(clock.elapsedTime * 0.5 + c[0]) * 0.08);
  });
  return <group ref={root} position={[c[0], 0, c[1]]} visible={false}><Scatter items={puffs} cast={false}><icosahedronGeometry args={[1, 1]} /></Scatter></group>;
}
