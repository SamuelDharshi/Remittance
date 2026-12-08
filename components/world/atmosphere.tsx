"use client";
// Sky, sun, haze and the animated sea, shared by the world and the home island.
import { useFrame, useThree } from "@react-three/fiber";
import { useContext, useEffect, useMemo, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { Night, Still } from "./night";
import { SKY, SUN } from "./palette";

function gradient(top: string, bottom: string) {
  const cv = document.createElement("canvas");
  cv.width = 4; cv.height = 256;
  const g = cv.getContext("2d")!;
  const fill = g.createLinearGradient(0, 0, 0, 256);
  fill.addColorStop(0, top); fill.addColorStop(1, bottom);
  g.fillStyle = fill; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Gradient sky, distance haze, a warm low sun with a cool fill. The shadow camera follows `focus`. */
export function Atmosphere({ focus, reach = 30 }: { focus?: MutableRefObject<THREE.Vector3>; reach?: number }) {
  const night = useContext(Night);
  const k = night ? SKY.night : SKY.day;
  const sky = useMemo(() => gradient(k.top, k.bottom), [k]);
  const sun = useRef<THREE.DirectionalLight>(null);
  const scene = useThree((s) => s.scene);
  useEffect(() => () => sky.dispose(), [sky]);
  useEffect(() => { const t = sun.current?.target; if (t) scene.add(t); return () => { if (t) scene.remove(t); }; }, [scene]);
  useFrame(({ camera, size, scene: sc }) => {
    const f = focus?.current, l = sun.current;
    if (l && f) { l.position.set(f.x + SUN[0], SUN[1], f.z + SUN[2]); l.target.position.set(f.x, 0, f.z); }
    // haze scales with how much ground is on screen, so zooming out never swallows the islands
    const fog = sc.fog as THREE.Fog | null;
    if (!fog) return;
    const half = (size.height / 2 / (camera as THREE.OrthographicCamera).zoom) * 1.5;
    const eye = f ? camera.position.distanceTo(f) : 50;
    fog.near = eye + half * 0.25; fog.far = eye + half * 3.2;
  });
  return <>
    <primitive object={sky} attach="background" />
    <fog attach="fog" args={[k.fog, 120, 300]} />
    <hemisphereLight args={[k.fillSky, k.fillGround, k.fill]} />
    {/* soft light from the viewer's side so faces and shaded walls stay readable */}
    <directionalLight position={[20, 14, 30]} intensity={k.bounce} color="#ffe3cc" />
    <directionalLight ref={sun} position={SUN} intensity={k.sunPower} color={k.sun} castShadow shadow-mapSize={[2048, 2048]} shadow-radius={3.5} shadow-bias={-0.0004} shadow-normalBias={0.03}
      shadow-camera-left={-reach} shadow-camera-right={reach} shadow-camera-top={reach} shadow-camera-bottom={-reach} shadow-camera-near={1} shadow-camera-far={140} />
  </>;
}

const vertex = /* glsl */ `
varying vec3 vWorld;
#include <fog_pars_vertex>
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const fragment = /* glsl */ `
uniform float uTime;
uniform vec3 uDeep, uShallow, uFoam, uGlint;
uniform vec2 uIsles[ISLES];
uniform vec2 uHalf;
uniform float uRadius;
varying vec3 vWorld;
#include <common>
#include <fog_pars_fragment>
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main() {
  vec2 p = vWorld.xz;
  float t = uTime, d = 1e4, shade = 1e4;
  for (int i = 0; i < ISLES; i++) {
    vec2 q = p - uIsles[i];
    d = min(d, box(q, uHalf, uRadius));
    shade = min(shade, box(q - vec2(2.2, -1.6), uHalf, uRadius));
  }
  float w = vnoise(p * 0.14 + vec2(t * 0.12, t * 0.07)) + 0.5 * vnoise(p * 0.42 - vec2(t * 0.17, -t * 0.1));
  float shallow = 1.0 - smoothstep(0.0, 6.5, d + (w - 0.75) * 2.4);
  vec3 col = mix(uDeep, uShallow, shallow);
  col *= 0.86 + w * 0.2;
  // long rolling wave crests
  float crest = smoothstep(0.05, 0.0, abs(vnoise(p * vec2(0.24, 0.62) + vec2(t * 0.09, t * 0.2)) - 0.56)) * smoothstep(0.42, 0.75, vnoise(p * 0.11 - t * 0.04));
  col = mix(col, uFoam, crest * 0.22);
  // foam where water meets sand, and a ring that rolls outward
  float edge = d + (vnoise(p * 1.4 + t * 0.45) - 0.5) * 0.7;
  float roll = fract(t * 0.16 + vnoise(p * 0.07) * 0.6);
  float ring = smoothstep(0.17, 0.0, abs(edge - (0.7 + roll * 2.2))) * (1.0 - roll);
  col = mix(col, uFoam, max(1.0 - smoothstep(0.1, 0.5, edge), ring * 0.75));
  col *= 1.0 - 0.28 * (1.0 - smoothstep(-0.8, 1.6, shade)) * smoothstep(0.5, 1.2, d);
  // sun glints
  vec2 cell = p * vec2(1.7, 3.4);
  float seed = h21(floor(cell));
  float dot_ = 1.0 - smoothstep(0.12, 0.42, length(fract(cell) - 0.5));
  float glint = step(0.975, seed) * dot_ * pow(max(0.0, sin(t * 1.7 + seed * 90.0)), 8.0) * smoothstep(0.35, 0.7, vnoise(p * 0.06 + 3.0));
  col += uGlint * glint * 1.6;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/** One big sea plane. `isles` are island centres, `half` their shoreline half-size: foam and shallows follow them. */
export function Sea({ isles, half, radius = 4.2, y = -1.35 }: { isles: [number, number][]; half: [number, number]; radius?: number; y?: number }) {
  const night = useContext(Night), still = useContext(Still);
  const mat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: vertex, fragmentShader: fragment, fog: true, defines: { ISLES: isles.length },
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uTime: { value: 0 }, uDeep: { value: new THREE.Color() }, uShallow: { value: new THREE.Color() }, uFoam: { value: new THREE.Color() }, uGlint: { value: new THREE.Color() },
      uIsles: { value: isles.map(([x, z]) => new THREE.Vector2(x, z)) }, uHalf: { value: new THREE.Vector2(...half) }, uRadius: { value: radius },
    },
    // isles / half are module constants, so the material is built once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);
  useEffect(() => () => mat.dispose(), [mat]);
  useEffect(() => {
    const k = night ? SKY.night : SKY.day;
    mat.uniforms.uDeep.value.set(k.deep); mat.uniforms.uShallow.value.set(k.shallow); mat.uniforms.uFoam.value.set(k.foam); mat.uniforms.uGlint.value.set(k.glint);
  }, [mat, night]);
  useFrame(({ clock }) => { mat.uniforms.uTime.value = still ? 4 : clock.elapsedTime; });
  return <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, y, 0]} material={mat}><planeGeometry args={[1600, 1600]} /></mesh>;
}
