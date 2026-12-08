// Tiny synthesised UI sounds. Off unless the visitor turns them on.
let ctx: AudioContext | null = null;
let on = false;
export function setSound(v: boolean) { on = v; if (v) ctx ??= new AudioContext(); }
function tone(freq: number, to: number, secs: number, gain: number, type: OscillatorType, delay = 0) {
  if (!on || !ctx) return;
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + secs);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + secs);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + secs);
}
export const click = () => tone(520, 340, 0.07, 0.07, "sine");
export const clunk = () => { tone(180, 55, 0.22, 0.25, "triangle", 0.45); tone(900, 500, 0.05, 0.08, "square", 0.47); };
