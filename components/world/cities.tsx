"use client";
// Original low-poly takes on each city's landmarks. Coordinates are local to the island centre.
import { useMemo } from "react";
import { Box, Cyl, Lamp, M, Palm, Pyramid, Ball, Tower, Tree } from "./props";
import { signTexture } from "./sign";

/** Central station: red brick with a clock. */
function ClockTower() {
  const face = useMemo(() => signTexture([""], "#f8f4e8", "#2b2b2b", { w: 128, h: 128, round: true }), []);
  return <group position={[2.3, 0, -4.6]}>
    <Box p={[0, 0.8, 0]} s={[2.6, 1.6, 1.8]} c="#b0402f" />{[-0.8, 0, 0.8].map((x) => <Box key={x} p={[x, 0.7, 0.92]} s={[0.45, 0.9, 0.06]} c="#f4ead2" />)}
    <Box p={[0, 3.2, 0]} s={[1.25, 3.4, 1.25]} c="#b0402f" />{[1.75, 3.6, 4.95].map((y) => <Box key={y} p={[0, y, 0]} s={[1.5, 0.18, 1.5]} c="#f4ead2" />)}
    {[0, Math.PI / 2].map((a) => <group key={a} rotation={[0, a, 0]}><mesh position={[0, 4.25, 0.64]}><planeGeometry args={[1.05, 1.05]} /><meshBasicMaterial map={face} transparent toneMapped={false} /></mesh><Box p={[0, 4.42, 0.66]} s={[0.08, 0.38, 0.02]} c="#2b2b2b" /><Box p={[0.14, 4.25, 0.66]} s={[0.3, 0.07, 0.02]} c="#2b2b2b" /></group>)}
    <Pyramid p={[0, 5.75, 0]} w={1.05} h={1.4} c="#7c2f24" /><Cyl p={[0, 6.75, 0]} a={[0.03, 0.05, 0.7]} c="#e8b730" m={0.7} />
  </group>;
}

/** A painted fishing boat. */
const FishingBoat = ({ x, z, c }: { x: number; z: number; c: string }) => <group position={[x, -1.15, z]}>
  <mesh rotation={[Math.PI / 2, 0, 0]} scale={[1, 1, 0.6]} castShadow><capsuleGeometry args={[0.45, 1.8, 6, 12]} /><M c={c} /></mesh>
  <Box p={[0, 0.3, 0]} s={[0.7, 0.1, 1.7]} c="#f4ead2" />{[1.35, -1.35].map((k) => <mesh key={k} position={[0, 0.45, k]} rotation={[Math.sign(k) * 0.8, 0, 0]} castShadow><coneGeometry args={[0.16, 0.8, 8]} /><M c="#f2b84b" /></mesh>)}
</group>;

/** San Thome Basilica: white neo-gothic church with a tall steeple. */
function Church() {
  return <group position={[-2.8, 0, -3.5]} scale={1.15}>
    <Box p={[0, 1.1, -0.2]} s={[2.4, 2.2, 3.4]} c="#f4f2ec" />
    {[-1, 1].map((k) => <mesh key={k} position={[k * 0.62, 2.62, -0.2]} rotation={[0, 0, -k * 0.7]} castShadow><boxGeometry args={[1.65, 0.14, 3.5]} /><M c="#8b4a3a" /></mesh>)}
    <Box p={[0, 2.4, 1.46]} s={[1.5, 0.7, 0.08]} c="#f4f2ec" />
    <Box p={[0, 0.65, 1.52]} s={[0.7, 1.3, 0.08]} c="#5a3826" />
    {[-0.82, 0.82].map((x) => <Box key={x} p={[x, 1.2, 1.52]} s={[0.3, 0.9, 0.08]} c="#5b86c9" />)}
    <Box p={[0, 3.4, 1.0]} s={[1.05, 2.4, 1.05]} c="#f4f2ec" />
    {[2.4, 4.65].map((y) => <Box key={y} p={[0, y, 1.0]} s={[1.25, 0.14, 1.25]} c="#c9c2b4" />)}
    <Box p={[0, 3.8, 1.55]} s={[0.3, 0.7, 0.06]} c="#5b86c9" />
    <Pyramid p={[0, 5.9, 1.0]} w={0.85} h={2.4} c="#d8d3c8" />
    <Box p={[0, 7.45, 1.0]} s={[0.09, 0.75, 0.09]} c="#e8b730" /><Box p={[0, 7.55, 1.0]} s={[0.42, 0.09, 0.09]} c="#e8b730" />
    {[-1.05, 1.05].map((x) => <group key={x}><Box p={[x, 2.45, 1.4]} s={[0.35, 0.6, 0.35]} c="#f4f2ec" /><Pyramid p={[x, 3.2, 1.4]} w={0.28} h={0.85} c="#d8d3c8" /></group>)}
  </group>;
}

export function Chennai() {
  return <group>
    <Church />
    <group position={[5.5, 0, -3.5]}>{[0, 1, 2, 3].map((i) => <Cyl key={i} p={[0, 0.8 + i * 1.5, 0]} a={[0.6 - i * 0.07, 0.67 - i * 0.07, 1.5]} c={i % 2 ? "#f4efe4" : "#c4443a"} />)}<Cyl p={[0, 6.7, 0]} a={[0.35, 0.35, 0.7]} c="#ffd766" /></group>
    <group position={[3, 0.5, 2]}><Box p={[0, 0, 0]} s={[1.1, 0.5, 0.8]} c="#f2c01f" /><Box p={[0, 0.5, 0]} s={[1, 0.45, 0.8]} c="#2f7d4f" />{[[-0.35, 0.42], [0.35, 0.42], [-0.35, -0.42]].map(([x, z]) => <mesh key={`${x}${z}`} position={[x, -0.3, z]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.18, 0.18, 0.1, 12]} /><M c="#222" /></mesh>)}</group>
    <ClockTower /><FishingBoat x={-12.6} z={0} c="#2f78b7" /><FishingBoat x={-13.4} z={4.4} c="#c4443a" />
    <Palm p={[-7.5, 0, -4]} /><Palm p={[-7, 0, 1.5]} s={0.85} /><Palm p={[7.5, 0, 1]} /><Palm p={[0.2, 0, -6.8]} s={0.9} /><Tower p={[7, 0, -6.4]} s={[2, 3, 2]} wall="#e3a38a" />
  </group>;
}

export function Singapore() {
  return <group>
    <group position={[-1.5, 0, -3.5]}>
      {[-3, 0, 3].map((x) => <Tower key={x} p={[x, 0, 0]} s={[1.7, 7.5, 2]} wall="#a9bcc6" glass="#5f8ea6" />)}
      <mesh position={[0.4, 8, 0]} scale={[1, 0.35, 0.8]} rotation={[0, 0, Math.PI / 2]} castShadow><capsuleGeometry args={[1.2, 7.6, 8, 20]} /><M c="#eceae4" /></mesh>
      {[-3, -1, 1, 3].map((x) => <Tree key={x} p={[x, 8.3, 0]} s={0.35} />)}
    </group>
    {[[5.4, -1, 1], [7, -4, 1.35], [6.2, 2, 0.8]].map(([x, z, s]) => <group key={x} position={[x, 0, z]} scale={s}><Cyl p={[0, 1.6, 0]} a={[0.22, 0.4, 3.2]} c="#0f6e6e" seg={10} /><Cyl p={[0, 3.5, 0]} a={[1.15, 0.2, 0.7]} c="#f26b3a" seg={12} /><Cyl p={[0, 3.9, 0]} a={[1.15, 1.15, 0.1]} c="#4f8a52" seg={12} /></group>)}
    <group position={[-6.6, 0, 2.6]}><Cyl p={[0, 0.3, 0]} a={[0.9, 1, 0.6]} c="#b9ab93" /><Cyl p={[0, 1.3, 0]} a={[0.35, 0.6, 1.5]} c="#f4f2ec" /><Ball p={[0, 2.35, 0]} r={0.55} c="#f4f2ec" /><mesh position={[1, 1.5, 0]} rotation={[0, 0, 1.15]}><cylinderGeometry args={[0.06, 0.14, 2, 8]} /><meshStandardMaterial color="#bfeef5" transparent opacity={0.8} /></mesh></group>
    <Tree p={[-7.5, 0, -6]} /><Tree p={[7.5, 0, 6]} s={0.7} />
  </group>;
}

export function Malaysia() {
  return <group>
    {[-3.2, 1.2].map((x) => <group key={x} position={[x, 0, -3]}>
      {[[1.5, 5], [1.25, 2.8], [1, 1.9], [0.7, 1.2]].reduce<{ y: number; el: React.ReactNode[] }>((acc, [r, h], i) => { acc.el.push(<group key={i}><Cyl p={[0, acc.y + h / 2, 0]} a={[r, r, h]} c="#c4d0d8" seg={8} m={0.35} />{Array.from({ length: Math.floor(h / 0.55) }, (_, k) => <Cyl key={k} p={[0, acc.y + 0.3 + k * 0.55, 0]} a={[r + 0.04, r + 0.04, 0.1]} c="#6f8595" seg={8} />)}</group>); acc.y += h; return acc; }, { y: 0, el: [] }).el}
      <Cyl p={[0, 11.7, 0]} a={[0.1, 0.5, 1.6]} c="#dbe4ea" seg={8} m={0.5} /><Cyl p={[0, 13.3, 0]} a={[0.02, 0.08, 1.7]} c="#dbe4ea" m={0.5} />
    </group>)}
    <Box p={[-1, 6.3, -3]} s={[2.4, 0.5, 0.7]} c="#9fb2bf" />
    <Tower p={[6, 0, -4]} s={[2.4, 4.5, 2.4]} wall="#cfa96f" /><Tower p={[-7, 0, -4.5]} s={[2.2, 3.4, 2.2]} wall="#7fa58f" />
    <Palm p={[-6.5, 0, 1.5]} /><Palm p={[5, 0, 1]} s={0.9} /><Tree p={[7.5, 0, 3]} /><Tree p={[-1, 0, 0]} s={0.7} /><Lamp p={[3, 0, 3]} />
  </group>;
}

export function Tokyo() {
  const legs: [number, number, string][] = [[2.1, 2.6, "#e0492f"], [1.45, 2, "#f4efe4"], [1.05, 2.4, "#e0492f"], [0.68, 2, "#f4efe4"], [0.45, 2.4, "#e0492f"]];
  let y = 0;
  return <group>
    <group position={[-2, 0, -3]}>{legs.map(([r, h, c], i) => { const at = y; y += h; return <group key={i}><mesh position={[0, at + h / 2, 0]} rotation={[0, Math.PI / 4, 0]} castShadow><cylinderGeometry args={[r * 0.7, r, h, 4]} /><M c={c} /></mesh><Box p={[0, at + h, 0]} s={[r * 1.25, 0.16, r * 1.25]} c="#f4efe4" /></group>; })}<Cyl p={[0, 12.8, 0]} a={[0.03, 0.14, 3]} c="#e0492f" /></group>
    <group position={[6, 0, -4.5]}><mesh position={[0, 2.3, 0]} castShadow><coneGeometry args={[3.6, 4.6, 28]} /><M c="#6d7f9c" /></mesh><mesh position={[0, 3.9, 0]}><coneGeometry args={[1.15, 1.46, 28]} /><M c="#fbfbf8" /></mesh></group>
    <group position={[-6, 0, 2.5]}>{[-0.9, 0.9].map((x) => <Cyl key={x} p={[x, 1, 0]} a={[0.13, 0.15, 2]} c="#d63a2a" seg={10} />)}<Box p={[0, 2.1, 0]} s={[2.8, 0.22, 0.34]} c="#2b2b2b" /><Box p={[0, 1.7, 0]} s={[2.2, 0.16, 0.2]} c="#d63a2a" /></group>
    <Tower p={[-7.2, 0, -4.5]} s={[2.4, 5, 2.4]} wall="#6c7384" glass="#ffa27a" lit="#8ff0ff" /><Tower p={[1.8, 0, -6.4]} s={[2, 3.6, 2]} wall="#8c8f99" />
    <Tree p={[3, 0, 1]} c="#f2a9c0" /><Tree p={[7, 0, 2.5]} c="#f2a9c0" s={0.85} /><Tree p={[-3, 0, 0.5]} c="#f2a9c0" s={0.7} /><Tree p={[7.5, 0, -0.5]} c="#f2a9c0" s={0.6} />
  </group>;
}

export function Taiwan() {
  return <group>
    <group position={[-2.5, 0, -3]}><Tower p={[0, 0, 0]} s={[3.2, 2.4, 3.2]} wall="#4f8f8a" glass="#bfe8e0" />
      {Array.from({ length: 8 }, (_, i) => <group key={i} position={[0, 2.5 + i * 1.12, 0]}><mesh position={[0, 0.5, 0]} rotation={[0, Math.PI / 4, 0]} castShadow><cylinderGeometry args={[1.6, 1.22, 1, 4]} /><M c={i % 2 ? "#5fa59d" : "#6fb4aa"} r={0.35} /></mesh><Box p={[0, 1.04, 0]} s={[2.4, 0.12, 2.4]} c="#d9efe9" /></group>)}
      <Box p={[0, 11.8, 0]} s={[1.1, 0.8, 1.1]} c="#5fa59d" /><Cyl p={[0, 13.4, 0]} a={[0.03, 0.2, 2.6]} c="#d9efe9" m={0.4} /></group>
    <Tower p={[5, 0, -4]} s={[2.4, 3.8, 2.4]} wall="#b7a08c" /><Tower p={[-7.2, 0, -5]} s={[2, 2.8, 2]} wall="#c97b62" /><Tower p={[2, 0, -6.4]} s={[1.8, 2.2, 1.8]} wall="#8d9aa6" />
    {[3, 4.2, 5.4, 6.6].map((x) => <mesh key={x} position={[x, 1.9, 0]}><sphereGeometry args={[0.28, 14, 12]} /><meshStandardMaterial color="#ef5a36" emissive="#d8401f" emissiveIntensity={0.8} /></mesh>)}<Box p={[4.8, 2.25, 0]} s={[4.4, 0.06, 0.06]} c="#3a3f45" />{[2.6, 7].map((x) => <Cyl key={x} p={[x, 1.1, 0]} a={[0.07, 0.07, 2.3]} c="#7a5236" seg={8} />)}
    <Tree p={[-7, 0, 1]} /><Tree p={[6.8, 0, -6.4]} s={0.9} /><Tree p={[-4.5, 0, 2]} s={0.7} c="#f2a9c0" />
  </group>;
}

export function Vietnam() {
  return <group>
    {[[-6.5, -4.5, 1.7, 6], [-3.8, -6, 1.1, 4], [6.6, -4.8, 1.5, 5], [4.6, -6.2, 0.9, 3.2]].map(([x, z, r, h]) => <group key={x} position={[x, 0, z]}><mesh position={[0, h / 2, 0]} castShadow><cylinderGeometry args={[r * 0.55, r, h, 7]} /><meshStandardMaterial color="#8d9488" flatShading /></mesh><mesh position={[0, h, 0]} castShadow><icosahedronGeometry args={[r * 0.75, 1]} /><meshStandardMaterial color="#4f8648" flatShading /></mesh></group>)}
    <group position={[0, 0, -2.5]}><Cyl p={[0, 0.06, 0]} a={[2.6, 2.6, 0.1]} c="#5f9fa6" /><Cyl p={[0, 1.1, 0]} a={[0.4, 0.45, 2.2]} c="#b9ab93" /><Box p={[0, 2.9, 0]} s={[2.3, 1.2, 2.3]} c="#a8432f" /><Pyramid p={[0, 4.1, 0]} w={2.35} h={1.2} c="#6e3b2c" /><Pyramid p={[0, 4.95, 0]} w={1.05} h={0.7} c="#6e3b2c" /></group>
    {[[-4.5, 1.5], [-3.6, 2.4], [4.2, 1.8]].map(([x, z]) => <group key={x} position={[x, 0, z]}><Cyl p={[0, 0.45, 0]} a={[0.18, 0.24, 0.9]} c="#3f6f86" seg={10} /><Ball p={[0, 1.05, 0]} r={0.2} c="#e9bd93" /><Pyramid p={[0, 1.36, 0]} w={0.5} h={0.32} c="#e6cf93" seg={18} /></group>)}
    <Palm p={[-7.6, 0, 0]} /><Palm p={[7.6, 0, 1]} s={0.9} /><Tree p={[2.8, 0, -6]} /><Tree p={[7, 0, 4]} s={0.7} />
  </group>;
}

/** An old-town house with a steep roof. */
const SwissHouse = ({ p, wall, roof }: { p: [number, number, number]; wall: string; roof: string }) => <group position={p}>
  <Box p={[0, 0.9, 0]} s={[1.5, 1.8, 1.6]} c={wall} />
  <Pyramid p={[0, 2.45, 0]} w={1.15} h={1.3} c={roof} />
  {[-0.38, 0.38].map((x) => <Box key={x} p={[x, 1.15, 0.82]} s={[0.3, 0.42, 0.05]} c="#2f5f8a" />)}
  <Box p={[0, 0.38, 0.82]} s={[0.36, 0.76, 0.05]} c="#5a3826" />
</group>;

/** Zytturm: Zug's medieval clock tower, with its steep tiled roof. */
function Zytturm() {
  const face = useMemo(() => signTexture([""], "#1d3f73", "#e8b730", { w: 128, h: 128, round: true }), []);
  return <group position={[-1.6, 0, -3.8]}>
    <Box p={[0, 2.7, 0]} s={[2.2, 5.4, 2.2]} c="#c9c0ad" />
    <Box p={[0, 0.8, 1.12]} s={[0.9, 1.6, 0.06]} c="#4a4238" />
    <mesh position={[0, 4.4, 1.13]}><planeGeometry args={[1.3, 1.3]} /><meshBasicMaterial map={face} transparent toneMapped={false} /></mesh>
    <Box p={[0, 4.58, 1.16]} s={[0.07, 0.42, 0.02]} c="#e8b730" /><Box p={[0.16, 4.4, 1.16]} s={[0.34, 0.07, 0.02]} c="#e8b730" />
    <Box p={[0, 5.55, 0]} s={[2.5, 0.2, 2.5]} c="#f4ead2" />
    <Pyramid p={[0, 7.2, 0]} w={1.75} h={3.1} c="#2f6db5" />
    <Pyramid p={[0, 8.05, 0]} w={0.82} h={1.5} c="#f4f2ec" />
    <Cyl p={[0, 9.2, 0]} a={[0.03, 0.06, 0.9]} c="#e8b730" m={0.7} />
    {[-1.1, 1.1].map((x) => <group key={x}><Box p={[x, 5.9, 1.1]} s={[0.45, 0.7, 0.45]} c="#c9c0ad" /><Pyramid p={[x, 6.6, 1.1]} w={0.36} h={0.75} c="#c4443a" /></group>)}
  </group>;
}

const Alp = ({ x, z, w, h }: { x: number; z: number; w: number; h: number }) => <group position={[x, 0, z]}>
  <Pyramid p={[0, h / 2, 0]} w={w} h={h} c="#7d8a99" />
  <Pyramid p={[0, h * 0.84, 0]} w={w * 0.33} h={h * 0.33} c="#ffffff" />
</group>;

export function Zug() {
  return <group>
    <Alp x={4.6} z={-5.2} w={3} h={6.4} /><Alp x={7.1} z={-3.4} w={2} h={4.2} /><Alp x={2.2} z={-6.2} w={1.9} h={3.9} />
    <Zytturm />
    <SwissHouse p={[-4.4, 0, -3.4]} wall="#f1e3c6" roof="#a8432f" />
    <SwissHouse p={[-6.5, 0, -2.4]} wall="#e3a38a" roof="#6d3b2f" />
    <SwissHouse p={[1.5, 0, -3.2]} wall="#cfd9c0" roof="#a8432f" />
    <group position={[6, 0, 2.2]}>
      <Cyl p={[0, 2, 0]} a={[0.07, 0.07, 4]} c="#d8d8d8" />
      <Box p={[0.72, 3.45, 0]} s={[1.35, 1, 0.06]} c="#d52b1e" />
      <Box p={[0.72, 3.45, 0.04]} s={[0.62, 0.18, 0.04]} c="#ffffff" /><Box p={[0.72, 3.45, 0.04]} s={[0.18, 0.62, 0.04]} c="#ffffff" />
    </group>
    <FishingBoat x={-12.6} z={0} c="#d52b1e" /><FishingBoat x={-13.4} z={4.4} c="#f4f2ec" />
    <Tree p={[-7.6, 0, 1.6]} /><Tree p={[-7, 0, -5.8]} s={0.9} /><Tree p={[7.6, 0, 0]} s={0.8} /><Tree p={[0.4, 0, -6.6]} s={0.7} />
    <Lamp p={[3, 0, 2.6]} />
  </group>;
}
