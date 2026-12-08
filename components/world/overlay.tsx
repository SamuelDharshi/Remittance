"use client";
// DOM labels pinned to points in the 3D scene. The labels are ordinary React elements outside the canvas
// (no second React root, unlike drei's <Html>); only their transform is updated each frame.
import { useFrame } from "@react-three/fiber";
import { useCallback, useMemo, useRef, type MutableRefObject, type ReactNode } from "react";
import * as THREE from "three";

export type Anchors = MutableRefObject<Map<string, HTMLElement>>;
export type Point = readonly [key: string, x: number, y: number, z: number];

export const useAnchors = (): Anchors => useRef(new Map<string, HTMLElement>());

/** Inside the canvas, after whatever moves the camera. */
export function Projector({ anchors, points }: { anchors: Anchors; points: Point[] }) {
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    camera.updateMatrixWorld();
    for (const [key, x, y, z] of points) {
      const el = anchors.current.get(key);
      if (!el) continue;
      v.set(x, y, z).project(camera);
      const px = Math.round(((v.x + 1) / 2) * size.width), py = Math.round(((1 - v.y) / 2) * size.height);
      el.style.transform = `translate3d(${px}px,${py}px,0) translate(-50%,-50%)`;
      el.style.visibility = px > -80 && px < size.width + 80 && py > -60 && py < size.height + 60 ? "visible" : "hidden";
    }
  });
  return null;
}

/** Outside the canvas. */
export function Pin({ anchors, id, children }: { anchors: Anchors; id: string; children: ReactNode }) {
  const ref = useCallback((el: HTMLDivElement | null) => { if (el) anchors.current.set(id, el); else anchors.current.delete(id); }, [anchors, id]);
  return <div ref={ref} className="pointer-events-auto invisible absolute left-0 top-0">{children}</div>;
}

export const PinLayer = ({ children }: { children: ReactNode }) => <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">{children}</div>;
