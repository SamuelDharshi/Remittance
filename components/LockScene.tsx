"use client";
// The hero diorama: money leaves one harbour for another. Scrolling shows the arriving stack falling short,
// then being topped back up to the guaranteed line, one step at a time.
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import { useMemo, useRef } from "react";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import { PAL } from "./palette";

type V3 = [number, number, number];
const COINS = 12, SHORT = 5, STEP = 0.17, BASE = 0.42;
const STACK: V3 = [1.75, 0, 1.25];
const TOP = BASE + COINS * STEP;
const jitter = (i: number) => Math.sin(i * 2.4) * 0.028;
const smooth = (a: number, b: number, v: number) => THREE.MathUtils.smoothstep(v, a, b);

function Mat({ c, r = 0.65, m = 0.05 }: { c: string; r?: number; m?: number }) {
  return <meshStandardMaterial color={c} roughness={r} metalness={m} />;
}

function Coin({ color }: { color: string }) {
  return (
    <>
      <mesh><cylinderGeometry args={[0.46, 0.46, 0.12, 40]} /><Mat c={color} r={0.4} m={0.1} /></mesh>
      <mesh position={[0, 0.062, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[0.28, 0.34, 40]} /><Mat c={PAL.surface} r={0.5} /></mesh>
    </>
  );
}

function Islet({ position, radius, children }: { position: V3; radius: number; children: React.ReactNode }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.06, 0]}><cylinderGeometry args={[radius + 0.18, radius + 0.26, 0.12, 40]} /><Mat c={PAL.mint} /></mesh>
      <mesh position={[0, 0.2, 0]}><cylinderGeometry args={[radius, radius + 0.1, 0.28, 40]} /><Mat c={PAL.sand} r={0.9} /></mesh>
      {children}
    </group>
  );
}

function Tower({ position, size, color }: { position: V3; size: V3; color: string }) {
  const [w, h, d] = size;
  return (
    <group position={position}>
      <RoundedBox args={size} radius={0.05} position={[0, h / 2, 0]}><Mat c={color} /></RoundedBox>
      {Array.from({ length: Math.floor(h / 0.28) }, (_, i) => (
        <mesh key={i} position={[0, 0.2 + i * 0.28, d / 2 + 0.004]}><planeGeometry args={[w * 0.62, 0.09]} /><meshBasicMaterial color={PAL.gold} /></mesh>
      ))}
    </group>
  );
}

function Palm({ position }: { position: V3 }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.35, 0]} rotation={[0, 0, 0.1]}><cylinderGeometry args={[0.05, 0.08, 0.7, 8]} /><Mat c={PAL.coral} /></mesh>
      <mesh position={[-0.04, 0.8, 0]}><coneGeometry args={[0.36, 0.34, 7]} /><meshStandardMaterial color={PAL.teal} flatShading /></mesh>
    </group>
  );
}

function Scene({ progress, still }: { progress: MotionValue<number>; still: boolean }) {
  const world = useRef<THREE.Group>(null);
  const yours = useRef<(THREE.Group | null)[]>([]);
  const ours = useRef<(THREE.Group | null)[]>([]);
  const flyers = useRef<(THREE.Group | null)[]>([]);
  const shackle = useRef<THREE.Group>(null);
  const width = useThree((s) => s.viewport.width);
  const scale = Math.min(1, width / 9.1);

  const route = useMemo(() => new THREE.QuadraticBezierCurve3(new THREE.Vector3(-2.35, 1.8, -0.5), new THREE.Vector3(-0.3, 4.4, 0.3), new THREE.Vector3(STACK[0], TOP + 0.35, STACK[2])), []);
  const dots = useMemo(() => Array.from({ length: 30 }, (_, i) => route.getPoint((i + 0.5) / 30).toArray() as V3), [route]);

  useFrame((state, dt) => {
    const p = still ? 1 : progress.get();
    const t = still ? 0 : state.clock.elapsedTime;
    const g = world.current;
    if (!g) return;
    const turn = still ? -0.12 : -0.28 + p * 0.5 + state.pointer.x * 0.08;
    g.rotation.y = still ? turn : THREE.MathUtils.damp(g.rotation.y, turn, 4, dt);

    // the arriving stack falls short: the top coins drift away
    const lost = smooth(0.24, 0.44, p);
    for (let i = 0; i < SHORT; i++) {
      const c = yours.current[COINS - SHORT + i];
      if (!c) continue;
      const k = THREE.MathUtils.clamp(lost * 1.6 - (SHORT - 1 - i) * 0.14, 0, 1);
      c.position.set(jitter(COINS - SHORT + i) + k * 0.9, BASE + (COINS - SHORT + i) * STEP + k * 0.9, 0);
      c.rotation.z = -k * 1.2;
      c.scale.setScalar(1 - k);
      c.visible = k < 0.98;
    }
    // ...and the shortfall is paid back, one step at a time
    let filled = 0;
    ours.current.forEach((c, i) => {
      if (!c) return;
      const k = smooth(0.56 + i * 0.06, 0.66 + i * 0.06, p);
      filled += k;
      c.position.y = BASE + (COINS - SHORT + i) * STEP + (1 - k) * 1.5;
      c.scale.setScalar(Math.min(1, k * 2.5));
      c.visible = k > 0.01;
    });
    // the latch is shut while the promise is whole
    if (shackle.current) shackle.current.position.y = 0.15 + Math.max(0, lost - filled / SHORT) * 0.14;

    flyers.current.forEach((c, i) => {
      if (!c) return;
      const u = (t * 0.12 + i / 3) % 1;
      route.getPoint(u, c.position);
      c.rotation.set(Math.PI / 2.3, 0, t * 2.4 + i);
      c.scale.setScalar(0.34 * Math.min(1, Math.min(u, 1 - u) * 8));
      c.visible = !still;
    });
  });

  return (
    <group scale={scale} position={[0, -0.55 * scale, 0]}>
      <group ref={world} rotation={[0, -0.28, 0]}>
        <mesh position={[0, -0.2, 0]}><cylinderGeometry args={[3.9, 3.55, 0.4, 72]} /><Mat c={PAL.sea} r={0.25} m={0.15} /></mesh>
        <mesh position={[0, -0.52, 0]}><cylinderGeometry args={[3.55, 2.7, 0.28, 72]} /><Mat c={PAL.teal} /></mesh>
        <mesh position={[0, -0.76, 0]}><cylinderGeometry args={[2.7, 1.5, 0.24, 72]} /><Mat c={PAL.ink} /></mesh>
        {([[-0.5, 2.3, 0.45], [0.2, -2.4, 0.6], [-2.4, 1.9, 0.3], [3.0, -0.9, 0.35]] as const).map(([x, z, r], i) => (
          <mesh key={i} position={[x, 0.006, z]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[r, r + 0.035, 48, 1, 0.4, 4.2]} /><meshBasicMaterial color={PAL.mint} /></mesh>
        ))}

        <Islet position={[-2.35, 0, -0.5]} radius={1.05}>
          <Tower position={[-0.35, 0.34, -0.1]} size={[0.44, 1.35, 0.44]} color={PAL.ink} />
          <Tower position={[0.18, 0.34, -0.35]} size={[0.4, 0.95, 0.4]} color={PAL.surface} />
          <Tower position={[0.3, 0.34, 0.28]} size={[0.36, 0.62, 0.36]} color={PAL.coral} />
          <Palm position={[-0.55, 0.34, 0.5]} />
        </Islet>

        <Islet position={[1.5, 0, 0.45]} radius={1.45}>
          <group position={[-0.8, 0.34, -0.35]}>
            <RoundedBox args={[0.9, 0.62, 0.7]} radius={0.05} position={[0, 0.31, 0]}><Mat c={PAL.surface} /></RoundedBox>
            <mesh position={[0, 0.86, 0]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[0.72, 0.5, 4]} /><meshStandardMaterial color={PAL.coral} flatShading /></mesh>
            <mesh position={[0.16, 0.2, 0.355]}><planeGeometry args={[0.2, 0.38]} /><Mat c={PAL.teal} /></mesh>
            <mesh position={[-0.2, 0.36, 0.355]}><planeGeometry args={[0.2, 0.18]} /><meshBasicMaterial color={PAL.gold} /></mesh>
          </group>
          <Palm position={[0.85, 0.34, -0.5]} />
          <Palm position={[-0.85, 0.34, 0.65]} />
        </Islet>

        {/* the stack that arrives */}
        <group position={STACK}>
          {Array.from({ length: COINS }, (_, i) => (
            <group key={i} ref={(el) => { yours.current[i] = el; }} position={[jitter(i), BASE + i * STEP, 0]}><Coin color={PAL.gold} /></group>
          ))}
          {Array.from({ length: SHORT }, (_, i) => (
            <group key={i} ref={(el) => { ours.current[i] = el; }} position={[0, BASE + (COINS - SHORT + i) * STEP, 0]} visible={false}><Coin color={PAL.coralBright} /></group>
          ))}
          {/* the guaranteed line, with its latch */}
          <mesh position={[0, TOP - 0.06, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.68, 0.03, 12, 64]} /><Mat c={PAL.ink} /></mesh>
          <group position={[0.84, TOP - 0.12, 0]}>
            <group ref={shackle} position={[0, 0.15, 0]}><mesh><torusGeometry args={[0.13, 0.042, 12, 32, Math.PI]} /><Mat c={PAL.ink} r={0.3} m={0.6} /></mesh></group>
            <RoundedBox args={[0.4, 0.32, 0.2]} radius={0.05}><Mat c={PAL.coral} r={0.35} m={0.3} /></RoundedBox>
          </group>
        </group>

        {dots.map((d, i) => <mesh key={i} position={d}><sphereGeometry args={[0.035, 10, 10]} /><Mat c={PAL.coral} /></mesh>)}
        {[0, 1, 2].map((i) => <group key={i} ref={(el) => { flyers.current[i] = el; }} visible={false}><Coin color={PAL.gold} /></group>)}
      </group>
    </group>
  );
}

export default function LockScene({ progress, still, active }: { progress: MotionValue<number>; still: boolean; active: boolean }) {
  return (
    <Canvas flat frameloop={!active ? "never" : still ? "demand" : "always"} camera={{ position: [0, 5, 9.4], fov: 35 }} onCreated={({ camera }) => camera.lookAt(0, 0.55, 0)} dpr={[1, 1.5]} gl={{ antialias: true, alpha: true }}>
      <hemisphereLight args={[PAL.surface, PAL.teal, 2]} />
      <directionalLight position={[6, 5, 4]} intensity={1.4} color={PAL.sunlight} />
      <directionalLight position={[-6, 3, -2]} intensity={0.6} color={PAL.mint} />
      <Scene progress={progress} still={still} />
    </Canvas>
  );
}
