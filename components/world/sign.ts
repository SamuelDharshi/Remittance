// Small canvas textures with words on them, for signs and labels in the 3D world.
import * as THREE from "three";

const cache = new Map<string, THREE.CanvasTexture>();
/** Centred lines of bold text on a flat or round plate. Text shrinks to fit. */
export function signTexture(lines: string[], bg: string, fg: string, { w = 256, h = 128, round = false } = {}) {
  const key = [lines.join("|"), bg, fg, w, h, round].join();
  let t = cache.get(key);
  if (t) return t;
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const g = cv.getContext("2d")!;
  g.fillStyle = bg;
  g.beginPath();
  if (round) g.arc(w / 2, h / 2, Math.min(w, h) / 2 - 6, 0, Math.PI * 2); else g.roundRect(4, 4, w - 8, h - 8, 18);
  g.fill();
  g.lineWidth = 8; g.strokeStyle = fg; g.stroke();
  g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle";
  const row = (h * (round ? 0.56 : 0.82)) / lines.length;
  lines.forEach((line, i) => {
    let size = Math.floor(row * 0.9);
    const font = () => { g.font = `700 ${size}px system-ui, "Segoe UI", sans-serif`; };
    font();
    while (size > 10 && g.measureText(line).width > w * (round ? 0.68 : 0.86)) { size -= 4; font(); }
    g.fillText(line, w / 2, h / 2 + (i - (lines.length - 1) / 2) * row);
  });
  t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  cache.set(key, t);
  return t;
}
