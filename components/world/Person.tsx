"use client";
// The courier, built from capsules and rounded shapes with real joints, so it can walk, breathe, blink and wave.
// Front of the body faces +z. Feet rest on y = 0.
import { RoundedBox } from "@react-three/drei";
import { forwardRef, useImperativeHandle, useMemo, useRef } from "react";
import * as THREE from "three";
import { ART } from "./palette";

const SKIN = "#c98a5e", SKIN_DARK = "#a96c46", HAIR = "#2b1a14", PANTS = "#1e3a5c", SHIRT = ART.paper, JACKET = ART.coral, HIP = 0.84;

export type Pose = { time: number; phase: number; walk: number; wave: number; still: boolean };
export type PersonHandle = { pose: (p: Pose) => void };

type P3 = [number, number, number];
const Mat = ({ c, r = 0.72 }: { c: string; r?: number }) => <meshStandardMaterial color={c} roughness={r} />;
const Capsule = ({ p, r, l, c, rot }: { p: P3; r: number; l: number; c: string; rot?: P3 }) => <mesh position={p} rotation={rot} castShadow><capsuleGeometry args={[r, l, 6, 14]} /><Mat c={c} /></mesh>;
const Ball = ({ p, r, c, s, rough }: { p: P3; r: number; c: string; s?: P3; rough?: number }) => <mesh position={p} scale={s} castShadow><sphereGeometry args={[r, 22, 18]} /><Mat c={c} r={rough} /></mesh>;

export const Person = forwardRef<PersonHandle>(function Person(_, ref) {
  const hips = useRef<THREE.Group>(null), torso = useRef<THREE.Group>(null), head = useRef<THREE.Group>(null), eyes = useRef<THREE.Group>(null), bag = useRef<THREE.Group>(null);
  const thighs = useRef<(THREE.Group | null)[]>([]), knees = useRef<(THREE.Group | null)[]>([]), shoulders = useRef<(THREE.Group | null)[]>([]), elbows = useRef<(THREE.Group | null)[]>([]);
  // jacket silhouette: narrow waist, broad rounded shoulders
  const jacket = useMemo(() => [[0, -0.02], [0.2, -0.02], [0.215, 0.1], [0.235, 0.24], [0.285, 0.4], [0.28, 0.48], [0.22, 0.56], [0.1, 0.6], [0, 0.61]].map(([x, y]) => new THREE.Vector2(x, y)), []);

  useImperativeHandle(ref, () => ({
    pose({ time, phase, walk, wave, still }) {
      const idle = still ? 0 : 1 - walk, s = Math.sin(phase), c = Math.cos(phase);
      const breathe = Math.sin(time * 2.1) * idle;
      if (hips.current) { hips.current.position.y = HIP + (still ? 0 : Math.abs(c) * 0.085 * walk - 0.04 * walk) + breathe * 0.006; hips.current.rotation.y = s * 0.1 * walk; }
      if (torso.current) { torso.current.rotation.x = 0.13 * walk; torso.current.rotation.y = -s * 0.16 * walk; torso.current.scale.set(1 + breathe * 0.012, 1 + breathe * 0.018, 1 + breathe * 0.03); }
      if (head.current) { head.current.rotation.y = Math.sin(time * 0.55) * 0.28 * idle * (1 - wave); head.current.rotation.x = -0.1 * walk + breathe * 0.02; head.current.rotation.z = wave * 0.16; }
      if (eyes.current) eyes.current.scale.y = !still && time % 3.4 > 3.27 ? 0.12 : 1;
      if (bag.current) bag.current.rotation.x = Math.sin(phase * 2) * 0.12 * walk;
      for (let i = 0; i < 2; i++) {
        const side = i ? 1 : -1, swing = s * side;
        const thigh = thighs.current[i], knee = knees.current[i], arm = shoulders.current[i], elbow = elbows.current[i];
        if (thigh) thigh.rotation.x = -swing * 0.72 * walk;
        if (knee) knee.rotation.x = Math.max(0, c * side) * 1.25 * walk;
        const waving = i === 1 ? wave : 0;
        if (arm) {
          arm.rotation.x = THREE.MathUtils.lerp(swing * 0.75 * walk, -0.15, waving);
          arm.rotation.z = THREE.MathUtils.lerp(side * (0.13 + breathe * 0.02), 2.35, waving);
        }
        if (elbow) {
          elbow.rotation.x = THREE.MathUtils.lerp(-(0.18 + 0.65 * walk), -0.2, waving);
          elbow.rotation.z = waving * (0.45 + Math.sin(time * 13) * 0.5);
        }
      }
    },
  }), []);

  return <group>
    <group ref={hips} position={[0, HIP, 0]}>
      <Capsule p={[0, 0, 0]} r={0.14} l={0.14} c={PANTS} rot={[0, 0, Math.PI / 2]} />
      {[-1, 1].map((side, i) => <group key={side} ref={(el) => { thighs.current[i] = el; }} position={[side * 0.125, -0.02, 0]}>
        <Capsule p={[0, -0.19, 0]} r={0.108} l={0.22} c={PANTS} />
        <group ref={(el) => { knees.current[i] = el; }} position={[0, -0.39, 0]}>
          <Capsule p={[0, -0.17, 0]} r={0.088} l={0.22} c={PANTS} />
          <mesh position={[0, -0.32, 0]} castShadow><cylinderGeometry args={[0.092, 0.092, 0.07, 14]} /><Mat c={ART.gold} /></mesh>
          <RoundedBox args={[0.2, 0.13, 0.33]} radius={0.06} smoothness={4} position={[0, -0.36, 0.055]} castShadow><Mat c={ART.ink} r={0.45} /></RoundedBox>
          <RoundedBox args={[0.21, 0.05, 0.34]} radius={0.02} smoothness={3} position={[0, -0.41, 0.055]}><Mat c={ART.paper} /></RoundedBox>
        </group>
      </group>)}

      <group ref={torso} position={[0, 0.02, 0]}>
        <mesh scale={[1.04, 1, 0.74]} castShadow><latheGeometry args={[jacket, 28]} /><Mat c={JACKET} /></mesh>
        {/* shirt, collar, zip line and hem */}
        <mesh position={[0, 0.48, 0.17]} rotation={[-0.22, 0, Math.PI]} scale={[1, 1, 0.3]}><coneGeometry args={[0.1, 0.24, 4]} /><Mat c={SHIRT} /></mesh>
        {[-1, 1].map((side) => <RoundedBox key={side} args={[0.07, 0.19, 0.03]} radius={0.012} position={[side * 0.085, 0.49, 0.19]} rotation={[-0.2, 0, side * 0.5]}><Mat c={ART.coralDeep} /></RoundedBox>)}
        <mesh position={[0, 0.05, 0]} scale={[1.04, 1, 0.75]}><cylinderGeometry args={[0.215, 0.212, 0.09, 28]} /><Mat c={ART.coralDeep} /></mesh>
        {/* satchel strap across the chest, and the satchel on the hip */}
        <RoundedBox args={[0.06, 0.66, 0.025]} radius={0.01} position={[0.01, 0.3, 0.198]} rotation={[0, 0, 0.7]} castShadow><Mat c={ART.ink} /></RoundedBox>
        <RoundedBox args={[0.06, 0.66, 0.025]} radius={0.01} position={[0.01, 0.3, -0.2]} rotation={[0, 0, 0.7]}><Mat c={ART.ink} /></RoundedBox>
        <group ref={bag} position={[-0.31, 0.1, 0.02]} rotation={[0, 0, -0.08]}>
          <RoundedBox args={[0.17, 0.28, 0.36]} radius={0.06} smoothness={4} position={[-0.04, -0.04, 0]} castShadow><Mat c={ART.teal} /></RoundedBox>
          <RoundedBox args={[0.19, 0.13, 0.38]} radius={0.05} smoothness={4} position={[-0.045, 0.06, 0]} castShadow><Mat c={ART.sea} /></RoundedBox>
          <RoundedBox args={[0.03, 0.07, 0.08]} radius={0.01} position={[-0.145, 0.01, 0]}><meshStandardMaterial color={ART.gold} metalness={0.5} roughness={0.3} /></RoundedBox>
        </group>

        {[-1, 1].map((side, i) => <group key={side} ref={(el) => { shoulders.current[i] = el; }} position={[side * 0.29, 0.45, 0]}>
          <Ball p={[0, 0, 0]} r={0.11} c={JACKET} />
          <Capsule p={[0, -0.13, 0]} r={0.078} l={0.17} c={JACKET} />
          <group ref={(el) => { elbows.current[i] = el; }} position={[0, -0.27, 0]}>
            <Capsule p={[0, -0.07, 0]} r={0.072} l={0.09} c={JACKET} />
            <mesh position={[0, -0.14, 0]} castShadow><cylinderGeometry args={[0.077, 0.077, 0.045, 14]} /><Mat c={ART.coralDeep} /></mesh>
            <Capsule p={[0, -0.2, 0]} r={0.052} l={0.08} c={SKIN} />
            <Ball p={[0, -0.3, 0]} r={0.076} c={SKIN} s={[0.85, 1.1, 0.75]} />
            <Capsule p={[-side * 0.05, -0.28, 0.035]} r={0.024} l={0.04} c={SKIN} rot={[0, 0, -side * 0.7]} />
          </group>
        </group>)}

        <mesh position={[0, 0.63, 0]} castShadow><cylinderGeometry args={[0.075, 0.09, 0.12, 14]} /><Mat c={SKIN_DARK} /></mesh>
        <group ref={head} position={[0, 0.95, 0.01]}>
          <Ball p={[0, 0, 0]} r={0.31} c={SKIN} s={[1, 1.03, 0.96]} />
          {[-1, 1].map((side) => <Ball key={side} p={[side * 0.3, -0.02, 0]} r={0.065} c={SKIN} s={[0.6, 1, 0.8]} />)}
          <group ref={eyes} position={[0, 0.0, 0.274]}>
            {[-1, 1].map((side) => <group key={side} position={[side * 0.108, 0, 0]} rotation={[0, side * 0.3, 0]}>
              <Ball p={[0, 0, 0]} r={0.066} c="#fffdf8" s={[1, 1.18, 0.5]} rough={0.35} />
              <Ball p={[0, -0.006, 0.026]} r={0.041} c={ART.ink} s={[1, 1.15, 0.6]} rough={0.25} />
              <mesh position={[0.014, 0.017, 0.054]}><sphereGeometry args={[0.012, 8, 8]} /><meshBasicMaterial color="#ffffff" /></mesh>
            </group>)}
          </group>
          {[-1, 1].map((side) => <Capsule key={side} p={[side * 0.112, 0.105, 0.285]} r={0.017} l={0.07} c={HAIR} rot={[0, side * 0.3, Math.PI / 2 - side * 0.12]} />)}
          <Ball p={[0, -0.07, 0.3]} r={0.038} c={SKIN_DARK} s={[0.9, 0.9, 0.9]} />
          <mesh position={[0, -0.115, 0.275]} rotation={[0.2, 0, Math.PI]}><torusGeometry args={[0.07, 0.014, 8, 20, Math.PI]} /><Mat c="#6e2b22" /></mesh>
          {[-1, 1].map((side) => <mesh key={side} position={[side * 0.185, -0.085, 0.232]} rotation={[0.2, side * 0.65, 0]}><circleGeometry args={[0.045, 16]} /><meshBasicMaterial color="#e4735c" transparent opacity={0.45} /></mesh>)}
          {/* hair: a cap tilted back to show the forehead, a swept fringe, and volume behind */}
          <mesh position={[0, 0.02, -0.012]} rotation={[-0.42, 0, 0]} castShadow><sphereGeometry args={[0.332, 30, 18, 0, Math.PI * 2, 0, Math.PI * 0.46]} /><Mat c={HAIR} r={0.55} /></mesh>
          <mesh position={[0, 0.0, -0.035]} castShadow><sphereGeometry args={[0.32, 30, 18, Math.PI, Math.PI, 0.25, Math.PI * 0.55]} /><meshStandardMaterial color={HAIR} roughness={0.55} side={THREE.DoubleSide} /></mesh>
          <Ball p={[-0.09, 0.255, 0.19]} r={0.13} c={HAIR} s={[1.25, 0.55, 0.85]} rough={0.55} />
          <Ball p={[0.09, 0.285, 0.15]} r={0.14} c={HAIR} s={[1.15, 0.6, 0.95]} rough={0.55} />
          <Ball p={[0.02, 0.33, 0.04]} r={0.14} c={HAIR} s={[1.2, 0.6, 1.1]} rough={0.55} />
        </group>
      </group>
    </group>
  </group>;
});
