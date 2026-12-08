"use client";
// The home island: original clay-style models, three districts, the lock mascot and its safe.
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import { useContext, useMemo, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { Coins, Lock, LockOpen } from "lucide-react";
import { DISTRICTS, IDS, type DistrictId, type Marks } from "./districts";
import { Atmosphere, Sea } from "../world/atmosphere";
import { Birds, Clouds, groundTexture, Lantern, Sailboat, Scatter, slab } from "../world/ground";
import { Still } from "../world/night";
import { Pin, PinLayer, Projector, useAnchors, type Point } from "../world/overlay";
import { ART } from "../world/palette";
import { Person, type PersonHandle } from "../world/Person";
import { Palm } from "../world/props";

export type Cam = { x: number; z: number; zoom: number };
type P3 = [number, number, number];
const C = { cream: ART.paper, terra: "#dd5a2e", olive: ART.teal, clay: ART.wood, ink: ART.ink, sky: "#7fd0c8", stone: "#e3c59a", leaf: "#3f9a6a", gold: ART.gold, ground: "#e9c690" };

const Mat = ({ c }: { c: string }) => <meshStandardMaterial color={c} roughness={0.92} metalness={0} />;
const B = ({ p, s, c, r = 0.12, ry = 0 }: { p: P3; s: P3; c: string; r?: number; ry?: number }) => <RoundedBox args={s} radius={Math.max(0.004, Math.min(r, Math.min(...s) / 2 - 0.002))} smoothness={3} position={p} rotation={[0, ry, 0]} castShadow receiveShadow><Mat c={c} /></RoundedBox>;
const Cy = ({ p, a, c }: { p: P3; a: [number, number, number]; c: string }) => <mesh position={p} castShadow receiveShadow><cylinderGeometry args={[a[0], a[1], a[2], 22]} /><Mat c={c} /></mesh>;
const S = ({ p, r, c, sc }: { p: P3; r: number; c: string; sc?: P3 }) => <mesh position={p} scale={sc} castShadow><sphereGeometry args={[r, 22, 18]} /><Mat c={c} /></mesh>;
const Tree = ({ p, s = 1 }: { p: P3; s?: number }) => <group position={p} scale={s}><Cy p={[0, 0.35, 0]} a={[0.1, 0.14, 0.7]} c={C.clay} /><S p={[0, 1.05, 0]} r={0.55} c={C.olive} /><S p={[0.32, 0.8, 0.15]} r={0.32} c={C.leaf} /></group>;
const House = ({ p, c = C.cream, ry = 0 }: { p: P3; c?: string; ry?: number }) => <group position={p} rotation={[0, ry, 0]}><B p={[0, 0.5, 0]} s={[1.2, 1, 1.1]} c={c} /><mesh position={[0, 1.34, 0]} rotation={[0, Math.PI / 4, 0]} castShadow><coneGeometry args={[1, 0.75, 4]} /><Mat c={C.terra} /></mesh><B p={[0, 0.3, 0.57]} s={[0.32, 0.56, 0.08]} c={C.clay} r={0.03} /></group>;

function Airport({ low }: { low: boolean }) {
  const plane = useRef<THREE.Group>(null), still = useContext(Still);
  useFrame(({ clock }) => { if (plane.current && !still) plane.current.position.x = Math.sin(clock.elapsedTime * 0.22) * 1.6; });
  return <group>
    <B p={[0, 0.06, 2]} s={[6.4, 0.12, 1.5]} c="#8d8177" r={0.05} />
    {[-2.4, -1.2, 0, 1.2, 2.4].map((x) => <B key={x} p={[x, 0.13, 2]} s={[0.55, 0.04, 0.09]} c={C.cream} r={0.01} />)}
    <B p={[-1.2, 0.7, -1]} s={[3.4, 1.4, 1.8]} c={C.cream} r={0.25} /><B p={[-1.2, 1.52, -1]} s={[3.7, 0.3, 2.1]} c={C.terra} r={0.14} />
    {[-2.3, -1.55, -0.8, -0.05].map((x) => <B key={x} p={[x, 0.7, -0.07]} s={[0.46, 0.55, 0.08]} c={C.sky} r={0.03} />)}
    <Cy p={[1.7, 1.2, -1.4]} a={[0.3, 0.42, 2.4]} c={C.cream} /><B p={[1.7, 2.65, -1.4]} s={[1.05, 0.62, 1.05]} c={C.ink} r={0.28} /><B p={[1.7, 3.05, -1.4]} s={[1.2, 0.2, 1.2]} c={C.terra} r={0.09} />
    <group ref={plane} position={[0, 0.62, 1.9]}><mesh rotation={[0, 0, -Math.PI / 2]} castShadow><capsuleGeometry args={[0.3, 1.3, 8, 18]} /><Mat c="#fbf6ee" /></mesh><B p={[0, -0.06, 0]} s={[0.55, 0.1, 2.5]} c={C.terra} r={0.05} /><B p={[-0.82, 0.4, 0]} s={[0.34, 0.55, 0.1]} c={C.olive} r={0.05} /><B p={[-0.86, 0.06, 0]} s={[0.3, 0.08, 0.95]} c={C.olive} r={0.03} />{[-0.35, 0.35].map((z) => <Cy key={z} p={[0.2, -0.36, z]} a={[0.1, 0.1, 0.12]} c={C.ink} />)}</group>
    {!low && <><Tree p={[-3.2, 0, 0.2]} s={0.8} /><B p={[0.9, 0.2, 0.4]} s={[0.55, 0.36, 0.4]} c={C.gold} /><B p={[1.45, 0.15, 0.5]} s={[0.35, 0.26, 0.35]} c={C.clay} /></>}
  </group>;
}

// The river runs through this district (local x = 1.5); the road crosses it to the houses.
function MoneyHome({ low }: { low: boolean }) {
  return <group>
    <B p={[-1.4, 0.75, -0.6]} s={[2.1, 1.5, 1.7]} c={C.cream} r={0.22} /><B p={[-1.4, 1.62, -0.6]} s={[2.4, 0.3, 2]} c={C.olive} r={0.14} />
    <B p={[-1.4, 0.55, 0.28]} s={[0.55, 1, 0.08]} c={C.clay} r={0.03} /><B p={[-1.4, 1.27, 0.34]} s={[1.5, 0.3, 0.12]} c={C.terra} r={0.06} />
    <B p={[-2.8, 0.45, 0.7]} s={[0.42, 0.66, 0.36]} c={C.terra} r={0.18} /><Cy p={[-2.8, 0.06, 0.7]} a={[0.06, 0.06, 0.2]} c={C.ink} />
    <B p={[-0.4, 0.05, 0.9]} s={[2.3, 0.08, 0.7]} c={C.stone} r={0.03} /><B p={[1.5, 0.24, 0.9]} s={[1.9, 0.16, 0.8]} c={C.clay} r={0.07} /><B p={[3, 0.05, 0.9]} s={[1.2, 0.08, 0.7]} c={C.stone} r={0.03} />
    <House p={[3.4, 0, -0.6]} ry={-0.2} /><House p={[3.5, 0, 2.3]} c="#ecd9bd" ry={0.25} />{!low && <><House p={[3.2, 0, -2.6]} c="#e6cdb3" /><Tree p={[-3.2, 0, -1.6]} /><Tree p={[-0.4, 0, -2.2]} s={0.75} /></>}
    {[0, 1, 2].map((i) => <Cy key={i} p={[-0.2, 0.08 + i * 0.12, -0.1]} a={[0.22, 0.22, 0.1]} c={C.gold} />)}
  </group>;
}

function Demo({ low }: { low: boolean }) {
  const hand = useRef<THREE.Group>(null);
  useFrame(({ clock }) => { if (hand.current) hand.current.rotation.z = -Math.floor(clock.elapsedTime) * (Math.PI / 30); });
  return <group>
    <B p={[-1.5, 0.65, 0.3]} s={[1.9, 1.3, 1.5]} c={C.cream} r={0.22} /><B p={[-1.5, 1.45, 0.3]} s={[2.2, 0.28, 1.8]} c={C.terra} r={0.13} /><B p={[-1.5, 0.62, 1.07]} s={[1.2, 0.55, 0.08]} c={C.ink} r={0.04} /><B p={[-1.5, 0.28, 1.2]} s={[1.5, 0.12, 0.35]} c={C.clay} r={0.05} />
    <B p={[1.1, 1.5, -0.4]} s={[1.25, 3, 1.25]} c={C.stone} r={0.2} /><B p={[1.1, 3.35, -0.4]} s={[1.55, 1, 1.55]} c={C.cream} r={0.24} /><mesh position={[1.1, 4.25, -0.4]} rotation={[0, Math.PI / 4, 0]} castShadow><coneGeometry args={[1.15, 0.85, 4]} /><Mat c={C.clay} /></mesh>
    <mesh position={[1.1, 3.35, 0.4]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.42, 0.42, 0.06, 30]} /><Mat c="#fffaf0" /></mesh>
    <group position={[1.1, 3.35, 0.46]}><group ref={hand}><B p={[0, 0.15, 0]} s={[0.06, 0.34, 0.03]} c={C.terra} r={0.01} /></group><B p={[0.1, 0, 0]} s={[0.22, 0.06, 0.03]} c={C.ink} r={0.01} /></group>
    {!low && <><Tree p={[2.8, 0, 0.8]} s={0.85} /><Tree p={[-3.2, 0, -0.8]} s={0.7} /></>}
  </group>;
}

/** The lock mascot: a round clay body with a padlock motif, standing by its safe. */
export function Mascot({ onClick }: { onClick: () => void }) {
  const body = useRef<THREE.Group>(null), eyes = useRef<THREE.Group>(null), still = useContext(Still);
  useFrame(({ clock }) => {
    const t = still ? 0 : clock.elapsedTime;
    if (body.current) { body.current.position.y = Math.sin(t * 1.6) * 0.06; body.current.rotation.y = Math.sin(t * 0.5) * 0.25 + 0.7; }
    if (eyes.current) eyes.current.scale.y = t % 4 > 3.85 ? 0.15 : 1;
  });
  return <group position={[0, 0, 0.6]} onClick={(e) => { e.stopPropagation(); onClick(); }}>
    <B p={[-1.45, 0.62, -0.5]} s={[1.2, 1.24, 1]} c={C.clay} r={0.22} /><mesh position={[-1.45, 0.65, 0.02]}><torusGeometry args={[0.24, 0.06, 12, 28]} /><Mat c={C.gold} /></mesh>
    <group ref={body}>
      <S p={[0, 0.85, 0]} r={0.75} c={C.cream} sc={[1, 1.05, 0.95]} />
      <group ref={eyes} position={[0, 1.17, 0.66]}>{[-0.21, 0.21].map((x) => <S key={x} p={[x, 0, 0]} r={0.075} c={C.ink} />)}</group>
      <B p={[0, 0.62, 0.7]} s={[0.42, 0.34, 0.14]} c={C.terra} r={0.06} /><mesh position={[0, 0.8, 0.72]}><torusGeometry args={[0.13, 0.045, 10, 24, Math.PI]} /><Mat c={C.ink} /></mesh>
      {[-0.78, 0.78].map((x) => <S key={x} p={[x, 0.65, 0.1]} r={0.17} c={C.cream} />)}
    </group>
    {[-0.3, 0.3].map((x) => <S key={x} p={[x, 0.1, 0.1]} r={0.2} c={C.clay} sc={[1, 0.6, 1.25]} />)}
  </group>;
}

/** The signature moment: a clay padlock drops, squashes and snaps shut. */
export function DropLock({ at, born }: { at: [number, number]; born: number }) {
  const g = useRef<THREE.Group>(null), shackle = useRef<THREE.Group>(null);
  useFrame(() => {
    const t = (performance.now() - born) / 1000;
    if (!g.current || !shackle.current) return;
    const fall = Math.min(1, t / 0.5), landed = Math.max(0, t - 0.5);
    const squash = t > 0.5 ? Math.exp(-landed * 7) * Math.cos(landed * 22) * 0.35 : 0;
    g.current.position.y = 5.4 + (1 - fall * fall) * 9;
    g.current.scale.set(1.4 * (1 + squash), 1.4 * (1 - squash), 1.4 * (1 + squash));
    shackle.current.position.y = 0.5 + Math.max(0, 1 - Math.max(0, t - 0.55) * 7) * 0.35;
    g.current.visible = t < 4;
  });
  return <group position={[at[0], 0, at[1]]}><group ref={g} rotation={[0, Math.PI / 4, 0]}><B p={[0, 0, 0]} s={[1.1, 0.9, 0.55]} c={C.terra} r={0.2} /><group ref={shackle}><mesh castShadow><torusGeometry args={[0.34, 0.11, 14, 30, Math.PI]} /><Mat c={C.ink} /></mesh>{[-0.34, 0.34].map((x) => <Cy key={x} p={[x, -0.12, 0]} a={[0.11, 0.11, 0.26]} c={C.ink} />)}</group></group></group>;
}

export const SmallLock = ({ p, open }: { p: P3; open: boolean }) => <group position={p} rotation={[0, Math.PI / 4, 0]}><B p={[0, 0.22, 0]} s={[0.46, 0.38, 0.26]} c={C.terra} r={0.09} /><mesh position={[open ? 0.16 : 0, open ? 0.55 : 0.42, 0]} rotation={[0, 0, open ? -0.5 : 0]} castShadow><torusGeometry args={[0.14, 0.05, 10, 22, Math.PI]} /><Mat c={C.ink} /></mesh>{open && <Cy p={[0.5, 0.1, 0.2]} a={[0.18, 0.18, 0.09]} c={C.gold} />}</group>;

function River({ low }: { low: boolean }) {
  const boat = useRef<THREE.Group>(null), water = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (boat.current) { boat.current.position.z = Math.sin(t * 0.16) * 5.4; boat.current.position.y = 0.16 + Math.sin(t * 2) * 0.025; boat.current.rotation.y = Math.cos(t * 0.16) > 0 ? 0 : Math.PI; }
    water.current?.color.setHSL(0.535, 0.24, 0.69 + Math.sin(t * 1.3) * 0.015);
  });
  return <group position={[7.5, 0, -0.8]}>
    <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[1.5, 14]} /><meshStandardMaterial ref={water} color={C.sky} roughness={0.9} /></mesh>
    <group ref={boat}><B p={[0, 0, 0]} s={[0.55, 0.24, 1]} c={C.clay} r={0.11} /><B p={[0, 0.2, -0.1]} s={[0.3, 0.24, 0.36]} c={C.cream} r={0.07} /></group>
    {!low && [-5.5, -2.6, 3.4, 5.6].map((z) => <B key={z} p={[0.2, 0.04, z]} s={[0.5, 0.02, 0.06]} c="#eef5f5" r={0.005} />)}
  </group>;
}

const SHORE: [number, number][] = [[0.8, -1.2]];
const TREES = [[-9, -5, 1], [-7.6, -6.8, 0.75], [-4.5, -8.6, 0.9], [5.4, -8, 1.1], [10.4, -7, 0.8], [-9.2, 5.8, 0.85], [2.6, 6.2, 0.7], [-1.4, 6.6, 0.9], [10.6, 6, 0.75]] as const;

function Land({ low }: { low: boolean }) {
  const tex = useMemo(() => groundTexture(C.ground), []);
  const decor = useMemo(() => {
    const rnd = (n: number) => { const x = Math.sin(n * 91.7) * 43758.5453; return x - Math.floor(x); };
    const ring = (i: number, n: number, a: number, b: number): [number, number] => { const t = (i / n) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), k = Math.min(a / Math.max(0.001, Math.abs(c)), b / Math.max(0.001, Math.abs(s)), Math.hypot(a, b) - 2); return [c * k, s * k]; };
    return {
      rocks: Array.from({ length: 44 }, (_, i) => { const [x, z] = ring(i, 44, 12, 10.2), s = 0.15 + rnd(i) ** 2 * 0.55; return { p: [0.8 + x, -1.35, -1.2 + z] as [number, number, number], s: [s, s * 0.75, s] as [number, number, number], r: rnd(i + 9) * 6, c: ["#a8795a", "#8f6a55", "#c2966f"][i % 3] }; }),
      tufts: Array.from({ length: 110 }, (_, i) => { const [x, z] = ring(i, 110, 10.4 - rnd(i) * 0.9, 8.7 - rnd(i + 1) * 0.9), s = 0.12 + rnd(i + 2) * 0.18; return { p: [0.8 + x, s * 0.6, -1.2 + z] as [number, number, number], s: [s, s * 1.4, s] as [number, number, number], r: rnd(i) * 6, c: ["#4f8f5a", "#6fae63", "#2f7a5f", ART.gold, ART.coral][i % 9 === 0 ? 3 : i % 13 === 0 ? 4 : i % 3] }; }),
    };
  }, []);
  return <group>
    <group position={[0.8, 0, -1.2]}>
      <mesh geometry={slab(25.4, 22, 6, 1.2, 21, -2, -1.5, 0.22)} receiveShadow><Mat c={ART.sand} /></mesh>
      <mesh geometry={slab(24.4, 21, 5.6, 0.9, 22, -1.62, -1.3, 0.14)} receiveShadow><Mat c="#f7dfae" /></mesh>
      <mesh geometry={slab(22.9, 19.4, 4.6, 0.7, 23, -1.45, -0.28, 0.3)} castShadow receiveShadow><meshStandardMaterial color={ART.rock} roughness={0.95} flatShading /></mesh>
      <mesh geometry={slab(22.9, 19.4, 4.4, 0.35, 24, -0.4, -0.07, 0.12)} castShadow receiveShadow><Mat c="#4f9a6c" /></mesh>
      <mesh geometry={slab(22.4, 18.9, 4.2, 0.2, 25, -0.2, 0, 0.06)} receiveShadow>
        <meshStandardMaterial attach="material-0" map={tex} roughness={0.95} />
        <meshStandardMaterial attach="material-1" color={C.ground} roughness={0.95} />
      </mesh>
    </group>
    <Scatter items={decor.rocks}><dodecahedronGeometry args={[1, 0]} /></Scatter>
    <Scatter items={decor.tufts}><coneGeometry args={[1, 2, 5]} /></Scatter>
    <B p={[0, 0.03, 0.8]} s={[4.6, 0.08, 4]} c="#ffe9c4" r={0.03} />
    <B p={[-3, 0.03, 1.2]} s={[2, 0.07, 0.6]} c={C.stone} r={0.02} /><B p={[3, 0.03, 1.5]} s={[2, 0.07, 0.6]} c={C.stone} r={0.02} /><B p={[0.2, 0.03, -2.6]} s={[0.6, 0.07, 3.4]} c={C.stone} r={0.02} />
    {!low && TREES.map(([x, z, s]) => <Tree key={`${x}${z}`} p={[x, 0, z]} s={s} />)}
    {[[-2.5, 2.9], [2.5, 2.9], [-2.5, -1.3], [2.5, -1.3], [-6, 6.6], [6, 6.6]].map(([x, z]) => <Lantern key={`${x}${z}`} p={[x, 0, z]} />)}
    <Palm p={[12.6, -1.35, 4]} s={1.3} /><Palm p={[-11.2, -1.35, 2]} s={1.15} /><Palm p={[-6, -1.35, 8.8]} s={0.9} />
    {/* jetty and boats */}
    <group position={[3.8, -1.2, 10.4]}><B p={[0, 0, 0]} s={[1.5, 0.16, 3.8]} c={C.clay} r={0.05} /><Lantern p={[0.6, 0.05, 1.6]} /><group position={[2.2, -0.38, 0.8]} rotation={[0, Math.PI / 2, 0]}><Sailboat /></group></group>
    <group position={[-13.5, -1.55, 6]} rotation={[0, 0.7, 0]}><Sailboat hull={ART.teal} /></group>
  </group>;
}

/** The courier waits in the square and waves now and then. */
function Waiting() {
  const person = useRef<PersonHandle>(null), wave = useRef(0), still = useContext(Still);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    wave.current = THREE.MathUtils.damp(wave.current, !still && t % 9 < 2 ? 1 : 0, 9, Math.min(dt, 0.1));
    person.current?.pose({ time: t, phase: 0, walk: 0, wave: wave.current, still });
  });
  return <group position={[1.7, 0.07, 2.1]} rotation={[0, Math.PI / 4, 0]} scale={1.15}><Person ref={person} /></group>;
}

function Rig({ cam }: { cam: MutableRefObject<Cam> }) {
  const { camera, size } = useThree();
  const look = useRef(new THREE.Vector3());
  useFrame((_, dt) => {
    const k = 1 - Math.exp(-dt * 5); // settles in about 0.8 s
    look.current.lerp(new THREE.Vector3(cam.current.x, 0.4, cam.current.z), k);
    camera.position.copy(look.current).add(new THREE.Vector3(32, 30, 32));
    camera.lookAt(look.current);
    const o = camera as THREE.OrthographicCamera;
    o.zoom += (cam.current.zoom * Math.min(1.2, size.width / 1300) - o.zoom) * k;
    o.updateProjectionMatrix();
  });
  return null;
}

type Props = { cam: MutableRefObject<Cam>; marks: Marks; drop: { d: DistrictId; born: number } | null; low: boolean; onPick: (d: DistrictId) => void; onFocus: (d: DistrictId) => void; onGuide: () => void };

const POINTS: Point[] = [...IDS.map((id): Point => [id, DISTRICTS[id].pos[0], id === "demo" ? 6 : 4.4, DISTRICTS[id].pos[1]]), ["guide", 0, 3, 0.6]];

export default function IslandWorld({ cam, marks, drop, low, onPick, onFocus, onGuide }: Props) {
  const scenes = useMemo(() => ({ airport: <Airport low={low} />, money: <MoneyHome low={low} />, demo: <Demo low={low} /> }), [low]);
  const anchors = useAnchors(), centre = useRef(new THREE.Vector3(0.8, 0, -1.2));
  return (
    <div className="relative h-full">
      <Canvas orthographic shadows={low ? false : "percentage"} dpr={low ? 1 : [1, 1.5]} gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.08 }} camera={{ position: [32, 30, 32], zoom: 38, near: -80, far: 300 }}>
        <Rig cam={cam} />
        <Atmosphere reach={20} />
        <Sea isles={SHORE} half={[13, 11.3]} radius={6} y={-1.65} />
        <Land low={low} />
        <River low={low} />
        <Mascot onClick={onGuide} />
        <Waiting />
        {IDS.map((id) => {
          const d = DISTRICTS[id], m = marks[id];
          return (
            <group key={id} position={[d.pos[0], 0, d.pos[1]]} onClick={(e) => { e.stopPropagation(); if (e.delta < 6) onPick(id); }} onDoubleClick={(e) => { e.stopPropagation(); onFocus(id); }}>
              {scenes[id]}
              {Array.from({ length: Math.min(3, m?.open ?? 0) }, (_, i) => <SmallLock key={i} p={[-0.6 + i * 0.7, 0.05, 3.2]} open={false} />)}
              {m?.paid && <SmallLock p={[1.7, 0.05, 3.2]} open />}
            </group>
          );
        })}
        {drop && <DropLock key={drop.born} at={DISTRICTS[drop.d].pos} born={drop.born} />}
        {!low && <><Birds around={centre} /><Clouds /></>}
        <Projector anchors={anchors} points={POINTS} />
      </Canvas>
      <PinLayer>
        {IDS.map((id) => {
          const d = DISTRICTS[id], m = marks[id];
          return (
            <Pin key={id} anchors={anchors} id={id}>
              <button aria-label={`${d.label}. Open lock panel`} onClick={() => onPick(id)} className="group flex w-max flex-col items-center gap-1 outline-none">
                <span className="pointer-events-none translate-y-1 rounded-2xl border border-ink/10 bg-surface px-3 py-1.5 text-xs font-semibold text-ink opacity-0 shadow-lg transition group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">{d.label}</span>
                <span className="bob block"><span className={`grid h-11 w-11 place-items-center rounded-full border-2 shadow-lg transition-transform group-hover:-translate-y-1.5 group-focus-visible:ring-4 group-focus-visible:ring-ink/40 ${m?.open ? "border-surface bg-lock text-white" : "border-lock bg-surface text-lock"}`}>{m?.paid && !m.open ? <span className="flex"><LockOpen size={16} /><Coins size={13} /></span> : <Lock size={18} />}</span></span>
              </button>
            </Pin>
          );
        })}
        <Pin anchors={anchors} id="guide"><button aria-label="How a lock works" onClick={onGuide} className="min-h-11 w-max rounded-full border border-ink/10 bg-surface/95 px-3 py-1 text-xs font-semibold text-ink shadow-md transition-transform hover:-translate-y-0.5">How it works</button></Pin>
      </PinLayer>
    </div>
  );
}
