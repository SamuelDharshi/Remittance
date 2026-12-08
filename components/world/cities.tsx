"use client";
// Original low-poly takes on each city's landmarks. Coordinates are local to the island centre.
import { useFrame } from "@react-three/fiber";
import { useContext, useRef } from "react";
import * as THREE from "three";
import { Still } from "./night";
import { Box, Cyl, Lamp, M, Palm, Pyramid, Ball, Road, Tower, Tree, type P3 } from "./props";

const Torus = ({ p, a, c, ry = 0 }: { p: P3; a: [number, number, number]; c: string; ry?: number }) => <mesh position={p} rotation={[0, ry, 0]} castShadow><torusGeometry args={[a[0], a[1], 10, 48, a[2]]} /><M c={c} /></mesh>;

export function Chennai() {
  const bands = ["#e8734a", "#f2b84b", "#4aa89a", "#d9547a", "#5b86c9", "#e8734a", "#f2b84b"];
  return <group>
    <group position={[-2.5, 0, -3]}>
      <Box p={[0, 0.9, 0]} s={[5.4, 1.8, 3.4]} c="#d9c6a3" /><Box p={[0, 0.7, 1.72]} s={[1.1, 1.4, 0.1]} c="#5a3826" />
      {bands.map((c, i) => { const w = 4.6 - i * 0.48, y = 2.15 + i * 0.78; return <group key={i}><Box p={[0, y, 0]} s={[w, 0.56, 2.7 - i * 0.24]} c={c} /><Box p={[0, y + 0.34, 0]} s={[w + 0.3, 0.14, 2.95 - i * 0.24]} c="#f4ead2" />{Array.from({ length: 6 - Math.floor(i / 2) }, (_, k) => <Box key={k} p={[-w / 2 + 0.4 + k * (w / (6 - Math.floor(i / 2))), y, (2.7 - i * 0.24) / 2 + 0.05]} s={[0.22, 0.36, 0.1]} c={bands[(i + k + 2) % 7]} />)}</group>; })}
      {[-0.55, -0.18, 0.18, 0.55].map((x) => <group key={x}><Ball p={[x, 7.8, 0]} r={0.17} c="#e8b730" m={0.7} /><Cyl p={[x, 8.1, 0]} a={[0.01, 0.07, 0.35]} c="#e8b730" m={0.7} /></group>)}
    </group>
    <group position={[5.5, 0, -3.5]}>{[0, 1, 2, 3].map((i) => <Cyl key={i} p={[0, 0.8 + i * 1.5, 0]} a={[0.6 - i * 0.07, 0.67 - i * 0.07, 1.5]} c={i % 2 ? "#f4efe4" : "#c4443a"} />)}<Cyl p={[0, 6.7, 0]} a={[0.35, 0.35, 0.7]} c="#ffd766" /></group>
    <group position={[3, 0.5, 2]}><Box p={[0, 0, 0]} s={[1.1, 0.5, 0.8]} c="#f2c01f" /><Box p={[0, 0.5, 0]} s={[1, 0.45, 0.8]} c="#2f7d4f" />{[[-0.35, 0.42], [0.35, 0.42], [-0.35, -0.42]].map(([x, z]) => <mesh key={`${x}${z}`} position={[x, -0.3, z]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.18, 0.18, 0.1, 12]} /><M c="#222" /></mesh>)}</group>
    <Palm p={[-7.5, 0, -4]} /><Palm p={[-7, 0, 1.5]} s={0.85} /><Palm p={[7.5, 0, 1]} /><Palm p={[1.8, 0, -6.4]} s={0.9} /><Tower p={[7, 0, -6.4]} s={[2, 3, 2]} wall="#e3a38a" />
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

export function Cannes() {
  return <group>
    <Box p={[-2, 1.3, -4.5]} s={[8, 2.6, 3]} c="#f4efe2" /><Box p={[-2, 3.1, -4.5]} s={[5, 1, 2.4]} c="#f4efe2" /><Box p={[-2, 3.75, -4.5]} s={[5.4, 0.2, 2.8]} c="#c9a24a" />
    {[-5, -3.5, -2, -0.5, 1].map((x) => <Cyl key={x} p={[x, 1.2, -2.85]} a={[0.14, 0.14, 2.4]} c="#c9a24a" seg={10} />)}
    <Box p={[-2, 0.06, 0]} s={[1.8, 0.05, 6]} c="#c0202f" />{[-1.5, 0, 1.5].flatMap((z) => [-3.2, -0.8].map((x) => <group key={`${x}${z}`}><Cyl p={[x, 0.4, z]} a={[0.05, 0.08, 0.8]} c="#c9a24a" seg={8} /><Ball p={[x, 0.85, z]} r={0.1} c="#e8c35a" m={0.7} /></group>))}
    {[[4, 1, "#e4574a"], [6.4, -1, "#2f78b7"], [6, 3, "#f2b84b"], [-6.5, 2.5, "#e4574a"]].map(([x, z, c]) => <group key={`${x}${z}`} position={[x as number, 0, z as number]}><Cyl p={[0, 0.65, 0]} a={[0.04, 0.04, 1.3]} c="#f4efe4" seg={6} /><Pyramid p={[0, 1.45, 0]} w={0.95} h={0.45} c={c as string} seg={10} /></group>)}
    <Tower p={[5.5, 0, -5]} s={[3.4, 3.2, 2.4]} wall="#f0d2b6" roof="#b8644a" /><Palm p={[-7.5, 0, -2]} /><Palm p={[2.8, 0, -2]} s={0.85} /><Palm p={[7.8, 0, -2.5]} /><Palm p={[-7.6, 0, -6]} s={0.8} />
  </group>;
}

export function Portugal() {
  const tram = useRef<THREE.Group>(null), still = useContext(Still);
  useFrame(({ clock }) => { if (tram.current && !still) tram.current.position.x = Math.sin(clock.elapsedTime * 0.35) * 6; });
  return <group>
    <group position={[-4.5, 0, -3.5]}><Box p={[0, 0.5, 0.6]} s={[5, 1, 4]} c="#e6d9bd" /><Box p={[0, 2.8, 0]} s={[2.6, 3.8, 2.6]} c="#ece0c6" /><Box p={[0, 4.85, 0]} s={[3, 0.3, 3]} c="#cdbb95" /><Box p={[0, 5.6, 0]} s={[1.8, 1.2, 1.8]} c="#ece0c6" />{[-1.3, 1.3].flatMap((x) => [-1.3, 1.3].map((z) => <group key={`${x}${z}`}><Cyl p={[x, 5.3, z]} a={[0.3, 0.3, 0.7]} c="#ece0c6" seg={10} /><Ball p={[x, 5.75, z]} r={0.3} c="#cdbb95" /></group>))}{[-2, -1, 0, 1, 2].map((x) => <Box key={x} p={[x, 1.2, 2.55]} s={[0.4, 0.45, 0.2]} c="#cdbb95" />)}</group>
    {[[1, "#e8c14a"], [3.4, "#7fb2c4"], [5.8, "#e08a78"]].map(([x, c], i) => <group key={x}><Box p={[x as number, 1 + (i % 2) * 0.35, -5]} s={[2.1, 2 + (i % 2) * 0.7, 2.2]} c={c as string} /><Pyramid p={[x as number, 2.5 + (i % 2) * 0.7, -5]} w={1.65} h={1} c="#b5533a" /></group>)}
    <Box p={[0, 0.05, 1]} s={[17, 0.04, 1.2]} c="#6a625a" />
    <group ref={tram} position={[0, 0, 1]}><Box p={[0, 0.7, 0]} s={[2.4, 0.9, 1]} c="#f2c01f" /><Box p={[0, 1.4, 0]} s={[2.3, 0.5, 0.98]} c="#f7ecd0" /><Box p={[0, 1.73, 0]} s={[2.5, 0.16, 1.1]} c="#c78c14" />{[-0.7, 0, 0.7].map((k) => <Box key={k} p={[k, 1.42, 0.5]} s={[0.46, 0.34, 0.06]} c="#33535c" />)}</group>
    <Tree p={[7.5, 0, -1.5]} s={0.8} /><Tree p={[-7.6, 0, 3]} s={0.7} /><Lamp p={[3, 0, 3]} /><Palm p={[7, 0, 5]} s={0.7} />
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

export function Australia() {
  const shells: [number, number, number][] = [[-3.4, 2.3, 0], [-1.7, 2.9, 0], [0.2, 2.1, 0], [-2.4, 1.5, 1.8], [-0.8, 1.9, 1.8]];
  return <group>
    <Box p={[-1.6, 0.35, -3]} s={[8, 0.7, 5.4]} c="#cbbd9c" />
    {shells.map(([x, r, z]) => <mesh key={`${x}${z}`} position={[x, 0.7, -3.8 + z]} rotation={[0, 0, -0.42]} scale={[0.62, 1.25, 0.8]} castShadow><sphereGeometry args={[r, 24, 18, 0, Math.PI, 0, Math.PI / 2]} /><meshStandardMaterial color="#f7f5ee" side={THREE.DoubleSide} roughness={0.35} /></mesh>)}
    <group position={[5, 0, -2]} rotation={[0, Math.PI / 2, 0]}><Torus p={[0, 0.4, 0]} a={[3.6, 0.18, Math.PI]} c="#6e7780" /><Box p={[0, 1.4, 0]} s={[8.4, 0.2, 0.9]} c="#5a626b" />{[-2.6, -1.3, 0, 1.3, 2.6].map((x) => <Box key={x} p={[x, 1.4 + Math.sqrt(12.96 - x * x) / 2 - 0.5, 0]} s={[0.08, Math.sqrt(12.96 - x * x) - 1, 0.08]} c="#6e7780" />)}{[-4, 4].map((x) => <Box key={x} p={[x, 1.2, 0]} s={[0.8, 2.4, 1.2]} c="#cbbd9c" />)}</group>
    <Tower p={[7.4, 0, -6]} s={[1.8, 5, 1.8]} wall="#8aa5b8" glass="#d6edf5" />
    <group position={[-6, 0, 2.6]}><Ball p={[0, 0.7, 0]} r={0.45} c="#b9814f" /><Ball p={[0.3, 1.35, 0]} r={0.27} c="#b9814f" />{[-0.12, 0.12].map((z) => <Pyramid key={z} p={[0.28, 1.68, z]} w={0.09} h={0.28} c="#8a5c36" />)}<mesh position={[-0.55, 0.3, 0]} rotation={[0, 0, 1.2]}><coneGeometry args={[0.18, 1, 10]} /><M c="#b9814f" /></mesh></group>
    <Palm p={[-7.6, 0, -1]} s={0.8} /><Tree p={[7.6, 0, 2]} s={0.8} /><Road p={[0, 1.4]} s={[10, 1]} />
  </group>;
}

export function Lagos() {
  return <group>
    <Tower p={[-4, 0, -4]} s={[2.4, 6.5, 2.4]} wall="#7f9a8c" glass="#c6e4d8" /><Tower p={[-0.8, 0, -5]} s={[2.2, 4.5, 2.2]} wall="#c9a86a" /><Tower p={[2.4, 0, -3.8]} s={[2.4, 3, 2.4]} wall="#b36a55" />
    <group position={[6.2, 0, -3]}><Cyl p={[0, 2, 0]} a={[0.25, 0.7, 4]} c="#eee6d4" /><Torus p={[0, 4.4, 0]} a={[0.8, 0.14, Math.PI * 2]} c="#2f7d4f" /><Ball p={[0, 4.4, 0]} r={0.45} c="#eee6d4" /></group>
    <group position={[3, 0.45, 2]}><Box p={[0, 0, 0]} s={[1.8, 0.7, 0.9]} c="#f2c01f" /><Box p={[0, 0.55, 0]} s={[1.6, 0.45, 0.88]} c="#f2c01f" /><Box p={[0, 0.2, 0.46]} s={[1.8, 0.12, 0.02]} c="#222" /></group>
    <Palm p={[-7, 0, -1]} /><Palm p={[-6.4, 0, 3]} s={0.85} /><Palm p={[7.4, 0, 1]} /><Tree p={[7, 0, -6]} />
  </group>;
}
