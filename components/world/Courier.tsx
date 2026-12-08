"use client";
// Moves the courier (walking and flights), drives its animation, and eases the camera after it.
import { useFrame, useThree } from "@react-three/fiber";
import { useContext, useMemo, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { flightPoint, type Trip } from "./Flight";
import { spotOf, type PlaceId, type V } from "./map";
import { Still } from "./night";
import { ART } from "./palette";
import { Person, type PersonHandle } from "./Person";

export type WorldState = { path: V[]; pos: V; goal: PlaceId | null; trip: Trip | null; pan: V; turn: number };

const UP = new THREE.Vector3(0, 1, 0);
const EYE: [number, number, number] = [60, 56, 60];
const SPEED = 9;
const SCALE = 1.6;

type Props = { state: MutableRefObject<WorldState>; focus: MutableRefObject<THREE.Vector3>; onArrive: (p: PlaceId) => void; zoom: number; overview: boolean };

export function Courier({ state, focus, onArrive, zoom, overview }: Props) {
  const body = useRef<THREE.Group>(null), person = useRef<PersonHandle>(null), ripple = useRef<THREE.Mesh>(null), shadow = useRef<THREE.Mesh>(null);
  const still = useContext(Still);
  const { camera, size } = useThree();
  const anim = useRef({ heading: Math.PI / 4, walk: 0, wave: 0, waveFor: 2.2, phase: 0, drop: 0, turn: 0, moving: false, flying: false });
  const tmp = useMemo(() => ({ base: new THREE.Vector3(), offset: new THREE.Vector3() }), []);

  useFrame(({ clock }, delta) => {
    const s = state.current, node = body.current, a = anim.current;
    if (!node) return;
    const dt = Math.min(delta, 0.1);
    const trip = s.trip;
    if (trip) {
      a.flying = true;
      trip.t = Math.min(1, trip.t + Math.min(delta, 0.5) / trip.dur);
      if (trip.t >= 1) {
        s.trip = null; s.path = []; s.goal = null; s.pos = spotOf(trip.to);
        onArrive(trip.to);
      }
    }
    if (a.flying && !s.trip) { a.flying = false; a.drop = still ? 0 : 1; a.waveFor = 2.4; a.heading = Math.PI / 4 + a.turn; }
    node.visible = !s.trip;

    const next = s.path[0];
    if (next) {
      const dx = next[0] - s.pos[0], dz = next[1] - s.pos[1], d = Math.hypot(dx, dz), step = Math.min(d, dt * SPEED);
      if (d > 0.001) { s.pos = [s.pos[0] + (dx / d) * step, s.pos[1] + (dz / d) * step]; a.heading = Math.atan2(dx, dz); a.phase += step * 2.6; }
      if (d - step < 0.05) { s.path.shift(); if (!s.path.length && s.goal) { const g0 = s.goal; s.goal = null; onArrive(g0); } }
    }
    if (a.moving && !s.path.length) { a.waveFor = 1.7; }
    a.moving = !!s.path.length;
    a.turn = THREE.MathUtils.damp(a.turn, s.turn * (Math.PI / 2), 5, dt);

    // standing still, the courier turns to face you
    const face = a.moving ? a.heading : Math.PI / 4 + a.turn;
    node.rotation.y += Math.atan2(Math.sin(face - node.rotation.y), Math.cos(face - node.rotation.y)) * (1 - Math.exp(-dt * 12));
    a.walk = THREE.MathUtils.damp(a.walk, a.moving ? 1 : 0, 12, dt);
    if (a.moving || s.trip) a.waveFor = s.trip ? 2.4 : 0;
    else a.waveFor = Math.max(0, a.waveFor - dt);
    a.wave = THREE.MathUtils.damp(a.wave, !still && !a.moving && a.drop < 0.1 && a.waveFor > 0 ? 1 : 0, 10, dt);
    person.current?.pose({ time: clock.elapsedTime, phase: a.phase, walk: a.walk, wave: a.wave, still });

    // landing: drop in from above with a squash and a ring on the ground
    a.drop = Math.max(0, a.drop - dt * 1.8);
    const fall = Math.max(0, (a.drop - 0.35) / 0.65), squash = a.drop > 0 && a.drop < 0.35 ? Math.sin((a.drop / 0.35) * Math.PI) * 0.16 : 0;
    node.position.set(s.pos[0], fall * fall * 4, s.pos[1]);
    node.scale.set(SCALE * (1 + squash), SCALE * (1 - squash), SCALE * (1 + squash));
    const r = ripple.current;
    if (r) {
      r.visible = a.drop > 0 && a.drop < 0.35;
      r.position.set(s.pos[0], 0.07, s.pos[1]);
      r.scale.setScalar(1 + (0.35 - a.drop) * 6);
      (r.material as THREE.MeshBasicMaterial).opacity = a.drop * 2.4;
    }
    if (shadow.current) { shadow.current.visible = !s.trip; shadow.current.position.set(s.pos[0], 0.035, s.pos[1]); }

    if (a.moving || s.trip) { s.pan[0] *= Math.exp(-dt * 4); s.pan[1] *= Math.exp(-dt * 4); }
    const look = focus.current;
    if (s.trip) flightPoint(s.trip, s.trip.t, tmp.base);
    else if (overview) tmp.base.set(0, 0, 0);
    else tmp.base.set(s.pos[0], 0.5, s.pos[1] - 2);
    tmp.base.x += s.pan[0]; tmp.base.z += s.pan[1];
    look.lerp(tmp.base, still ? 1 : 1 - Math.exp(-dt * (s.trip ? 6 : 3.2)));
    camera.position.copy(look).add(tmp.offset.set(...EYE).applyAxisAngle(UP, a.turn));
    camera.lookAt(look);
    const o = camera as THREE.OrthographicCamera;
    // pull back mid-flight, settle in again for the landing
    const cruise = Math.min(size.width / 90, 15);
    const target = s.trip ? THREE.MathUtils.lerp(cruise * 1.7, cruise, Math.sin(Math.PI * s.trip.t)) : overview ? Math.min(size.width / 320, size.height / 186) : zoom * Math.min(1, size.width / 900 + 0.35);
    o.zoom = still ? target : THREE.MathUtils.damp(o.zoom, target, s.trip ? 3 : 2.6, dt);
    o.updateProjectionMatrix();
  });

  return <>
    <group ref={body} scale={SCALE}><Person ref={person} /></group>
    <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[0.62, 28]} /><meshBasicMaterial color={ART.ink} transparent opacity={0.22} depthWrite={false} /></mesh>
    <mesh ref={ripple} rotation={[-Math.PI / 2, 0, 0]} visible={false}><ringGeometry args={[0.5, 0.64, 36]} /><meshBasicMaterial color={ART.paper} transparent depthWrite={false} /></mesh>
  </>;
}
