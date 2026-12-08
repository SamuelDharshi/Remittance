"use client";
// A flight between two islands: a banked, curving arc with a puffy contrail. The camera rides along.
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { spotOf, type PlaceId } from "./map";
import { prefersStill } from "./night";
import { ART } from "./palette";
import { Box, M } from "./props";

export type Trip = { from: PlaceId; to: PlaceId; t: number; dur: number };

export const tripSeconds = (from: PlaceId, to: PlaceId) => {
  if (prefersStill()) return 0.01; // land at once
  const a = spotOf(from), b = spotOf(to);
  return Math.min(6.5, 2.8 + Math.hypot(b[0] - a[0], b[1] - a[1]) / 32);
};

/** Position along the route: ease out, climb, swing a little wide, descend, ease in. Writes into `out`. */
export function flightPoint(trip: Trip, t: number, out: THREE.Vector3) {
  const a = spotOf(trip.from), b = spotOf(trip.to);
  const k = t * t * (3 - 2 * t), dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz) || 1;
  const arc = Math.sin(Math.PI * k), swing = arc * Math.min(10, len * 0.09);
  return out.set(a[0] + dx * k - (dz / len) * swing, 1.4 + arc * 19, a[1] + dz * k + (dx / len) * swing);
}

const PUFFS = 46;

export function FlightPlane({ state }: { state: MutableRefObject<{ trip: Trip | null }> }) {
  const g = useRef<THREE.Group>(null), body = useRef<THREE.Group>(null), prop = useRef<THREE.Group>(null), trail = useRef<THREE.InstancedMesh>(null);
  const tmp = useMemo(() => ({ p: new THREE.Vector3(), q: new THREE.Vector3(), o: new THREE.Object3D() }), []);
  const wing = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0.55, 0); s.lineTo(0.05, 2.7); s.quadraticCurveTo(-0.2, 2.95, -0.42, 2.7); s.lineTo(-0.55, 0); s.lineTo(-0.42, -2.7); s.quadraticCurveTo(-0.2, -2.95, 0.05, -2.7); s.closePath();
    return s;
  }, []);
  useFrame(({ clock }) => {
    const trip = state.current.trip, plane = g.current, smoke = trail.current;
    if (!plane || !smoke) return;
    plane.visible = smoke.visible = !!trip;
    if (!trip) return;
    const p = flightPoint(trip, trip.t, tmp.p), q = flightPoint(trip, Math.min(1, trip.t + 0.012), tmp.q);
    plane.position.copy(p);
    const dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z;
    if (dx * dx + dy * dy + dz * dz > 1e-6) {
      plane.rotation.y = Math.atan2(-dz, dx);
      if (body.current) {
        body.current.rotation.z = Math.atan2(dy, Math.hypot(dx, dz)) * 0.7; // climb and descend
        body.current.rotation.x = Math.sin(trip.t * Math.PI * 2) * 0.42; // bank into the turn and out again
      }
    }
    if (prop.current) prop.current.rotation.x = clock.elapsedTime * 30;
    for (let i = 0; i < PUFFS; i++) {
      const at = trip.t - 0.014 - i * 0.0085, age = i / PUFFS;
      flightPoint(trip, Math.max(0, at), tmp.o.position);
      tmp.o.scale.setScalar(at > 0 ? (0.16 + age * 0.55) * (1 - age * age) : 0);
      tmp.o.updateMatrix();
      smoke.setMatrixAt(i, tmp.o.matrix);
    }
    smoke.instanceMatrix.needsUpdate = true;
  });
  return <>
    <instancedMesh ref={trail} args={[undefined, undefined, PUFFS]} visible={false} frustumCulled={false}><icosahedronGeometry args={[1, 1]} /><meshBasicMaterial color={ART.paper} transparent opacity={0.72} depthWrite={false} /></instancedMesh>
    <group ref={g} visible={false} scale={1.7}><group ref={body}>
      <mesh rotation={[0, 0, -Math.PI / 2]} castShadow><capsuleGeometry args={[0.52, 2.5, 10, 24]} /><M c={ART.paper} r={0.35} /></mesh>
      <mesh position={[1.7, 0, 0]} rotation={[0, 0, -Math.PI / 2]} castShadow><sphereGeometry args={[0.4, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2]} /><M c={ART.coral} r={0.35} /></mesh>
      <group ref={prop} position={[2.14, 0, 0]}><Box p={[0, 0, 0]} s={[0.05, 1.2, 0.13]} c={ART.ink} /></group>
      <mesh position={[0.15, -0.08, 0]} rotation={[-Math.PI / 2, 0, 0]} castShadow><extrudeGeometry args={[wing, { depth: 0.1, bevelEnabled: false }]} /><M c={ART.teal} r={0.45} /></mesh>
      <mesh position={[-1.55, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.55, 0.38, 1]} castShadow><extrudeGeometry args={[wing, { depth: 0.08, bevelEnabled: false }]} /><M c={ART.teal} r={0.45} /></mesh>
      <mesh position={[-1.62, 0.7, 0]} rotation={[0, 0, 0.5]} scale={[1, 1, 0.14]} castShadow><capsuleGeometry args={[0.32, 0.7, 6, 12]} /><M c={ART.coral} /></mesh>
      <Box p={[0, -0.02, 0]} s={[2.5, 0.09, 1.06]} c={ART.gold} />
      {[-0.8, -0.35, 0.1, 0.55, 1].flatMap((x) => [0.5, -0.5].map((z) => <mesh key={`${x}${z}`} position={[x, 0.2, z]}><sphereGeometry args={[0.11, 10, 8]} /><M c={ART.ink} r={0.2} /></mesh>))}
      {[-1.35, 1.35].map((z) => <mesh key={z} position={[0.25, -0.3, z]} rotation={[0, 0, -Math.PI / 2]} castShadow><capsuleGeometry args={[0.21, 0.45, 6, 14]} /><M c={ART.gold} r={0.3} m={0.4} /></mesh>)}
    </group></group>
  </>;
}
