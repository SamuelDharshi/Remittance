/** Flat version of the hero scene: shown while loading and where WebGL isn't available. */
export function HarbourArt({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 300" className={className} aria-hidden>
      <ellipse cx="200" cy="225" rx="180" ry="55" className="fill-sea" />
      <ellipse cx="95" cy="220" rx="55" ry="18" className="fill-horizon" />
      <ellipse cx="275" cy="228" rx="78" ry="24" className="fill-horizon" />
      <rect x="68" y="148" width="22" height="70" rx="3" className="fill-ink" />
      <rect x="96" y="170" width="20" height="48" rx="3" className="fill-surface" />
      <rect x="216" y="188" width="42" height="34" rx="3" className="fill-surface" />
      <path d="M210 190 237 166 264 190Z" className="fill-coral" />
      {Array.from({ length: 12 }, (_, i) => <ellipse key={i} cx="305" cy={224 - i * 8} rx="24" ry="8" className={i > 6 ? "fill-coral-bright" : "fill-gold"} />)}
      <ellipse cx="305" cy="132" rx="34" ry="11" fill="none" strokeWidth="3" className="stroke-ink" />
      <path d="M92 140Q190 20 305 115" fill="none" strokeWidth="5" strokeDasharray="1 12" strokeLinecap="round" className="stroke-coral" />
    </svg>
  );
}
