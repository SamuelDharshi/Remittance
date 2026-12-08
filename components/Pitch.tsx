"use client";
// The full-screen animated pitch, built from the app's own pieces. Arrow keys or the buttons move,
// "Play" runs it by itself, and the corner button goes full screen for recording.
/* eslint-disable @next/next/no-img-element */
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Maximize, Pause, Play } from "lucide-react";
import { HarbourArt } from "./HarbourArt";
import { Logo } from "./Logo";
import { HOME, spotOf } from "./world/map";
import type { WorldState } from "./world/Courier";
import { getCorridor } from "@/config/corridors";
import { money, pct } from "@/lib/format";
import { priceLadder, yearsFromDays } from "@/lib/pricing";

const World = dynamic(() => import("./world/World"), { ssr: false, loading: () => <div className="grid h-full place-items-center"><HarbourArt className="w-full max-w-lg" /></div> });
const noop = () => {};
const SECONDS = 10;

/** Each child enters a beat after the one before. */
const In = ({ n = 0, className = "", children }: { n?: number; className?: string; children: React.ReactNode }) => (
  <div className={`pitch-in ${className}`} style={{ animationDelay: `${n * 0.3}s` }}>{children}</div>
);
const Point = ({ n, title, text }: { n: number; title: string; text: string }) => (
  <In n={n} className="card !p-4">
    <p className="font-title text-base font-bold text-ink md:text-lg">{title}</p>
    <p className="mt-0.5 text-sm text-muted md:text-[15px]">{text}</p>
  </In>
);
const Points = ({ items }: { items: [string, string][] }) => <div className="space-y-2.5">{items.map(([t, d], i) => <Point key={t} n={i + 1} title={t} text={d} />)}</div>;
const Say = ({ n, children }: { n: number; children: React.ReactNode }) => <In n={n}><p className="mt-4 text-base text-muted md:text-lg">{children}</p></In>;

/** A real page of the app in a window frame. */
const Screen = ({ name, path, alt }: { name: string; path: string; alt: string }) => (
  <figure className="pitch-screen overflow-hidden rounded-2xl border border-ink/10 bg-surface shadow-2xl">
    <figcaption className="flex items-center gap-1.5 border-b border-ink/10 px-3 py-2">
      {["bg-rose-400", "bg-amber-400", "bg-emerald-400"].map((c) => <span key={c} className={`h-2.5 w-2.5 rounded-full ${c}`} />)}
      <span className="mono ml-2 truncate text-xs text-muted">remittance-mocha.vercel.app{path}</span>
    </figcaption>
    <div className="overflow-hidden"><img src={`/pitch/${name}.jpg`} alt={alt} className="pitch-pan block w-full" /></div>
  </figure>
);

/** Worked example from the same pricing code the app sells with. */
function Example() {
  const c = getCorridor("usdmxn")!;
  const l = priceLadder({ S: 18.5, rateDiff: c.rateDiff, sigma: c.sigma, T: yearsFromDays(14), notional: 500, cap: 0.08, n: 5 });
  const most = Math.max(...l.rungs.map((r) => r.rungNotional));
  return (
    <In n={2} className="card">
      <p className="label">$500 of pesos, 14 days, 18.50 per dollar, 8% cap</p>
      <table className="mt-2 w-full text-sm md:text-base">
        <thead className="text-left text-xs text-muted"><tr><th scope="col" className="py-2">Step</th><th scope="col">Level</th><th scope="col">Pays</th><th scope="col" className="w-1/3" /><th scope="col" className="text-right">Chance</th></tr></thead>
        <tbody className="mono">
          {l.rungs.map((r, i) => (
            <tr key={r.index} className="border-t border-ink/10">
              <th scope="row" className="py-2.5 text-left font-normal">{r.index + 1}</th><td>{r.strike.toFixed(3)}</td><td>{money(r.rungNotional)}</td>
              <td className="pr-3"><div className="pitch-grow h-3 rounded-full bg-lock" style={{ width: `${(r.rungNotional / most) ** 4 * 100}%`, animationDelay: `${0.9 + i * 0.2}s` }} /></td>
              <td className="text-right">{pct(r.digital, 1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-sm md:text-base">Model premium <b className="mono text-lock">{money(l.premium)}</b> ({pct(l.premiumPct)}). The live price comes from the pools.</p>
    </In>
  );
}

const Bar = ({ n, label, value, w, tone }: { n: number; label: string; value: string; w: string; tone: string }) => (
  <In n={n}>
    <div className="mb-1 flex justify-between gap-3 text-sm md:text-base"><span>{label}</span><span className="mono font-bold">{value}</span></div>
    <div className="h-5 overflow-hidden rounded-full bg-paper"><div className={`pitch-grow h-full rounded-full ${tone}`} style={{ width: w, animationDelay: `${n * 0.3 + 0.2}s` }} /></div>
  </In>
);

type Slide = { tag: string; title: string; body: React.ReactNode; side?: React.ReactNode }; // no `side` = the live 3D world

const SLIDES: Slide[] = [
  {
    tag: "Remittance",
    title: "Rates move. Home shouldn't pay.",
    body: (
      <>
        <Say n={2}>Capped protection for money you are about to send home, built on Solana with the pm-AMM.</Say>
        <In n={4}><p className="mono mt-5 inline-block rounded-full border border-ink/15 bg-surface px-4 py-2 text-xs">Running on Solana devnet</p></In>
      </>
    ),
  },
  {
    tag: "The problem",
    title: "You decide today. You send on payday.",
    body: (
      <>
        <Points items={[["Today", "₹46,000 must reach home. It costs about $497."], ["Payday", "The rate has moved. The same ₹46,000 may cost more."], ["No cover", "Free rate locks tend to last hours, not weeks. Forward contracts are made for large sums."]]} />
      </>
    ),
    side: <Screen name="market" path="/market" alt="The market page listing currencies" />,
  },
  {
    tag: "The solution",
    title: "Type the amount that must arrive.",
    body: (
      <>
        <Points items={[["1. Say it", "₹46,000 must arrive in 14 days."], ["2. Lock it", "Pay a small fee once: $3.08 in the quote shown here."], ["3. Send as usual", "If the rate moved against you, you are paid back in steps, up to a cap."]]} />
        <Say n={5}>We never touch the money you send.</Say>
      </>
    ),
    side: <Screen name="lock" path="/lock" alt="Buying a rupee lock" />,
  },
  {
    tag: "The ladder",
    title: "A ladder of yes or no markets.",
    body: (
      <Points items={[["Four or five markets", "Each has a level a little further below today's rate and pays $1 per YES token if the rate ends below it."], ["Where the levels sit", "Today's rate × (1 − (i + ½) × step), at the middle of each step."], ["The cap", "Three standard deviations of movement over the term, rounded up. Managed currencies get a wider one."]]} />
    ),
    side: (
      <div className="card">
        <div className="flex h-56 items-end gap-3 md:h-72">
          {[34, 50, 66, 82, 100].map((h, i) => (
            <div key={h} className="pitch-rise flex-1 rounded-t-xl bg-lock" style={{ height: `${h}%`, animationDelay: `${0.5 + i * 0.3}s` }}>
              <p className="pt-2 text-center text-xs font-bold text-white md:text-sm">Step {i + 1}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-center text-sm text-muted">The further the rate falls, the more steps pay.</p>
      </div>
    ),
  },
  {
    tag: "Sizing",
    title: "Sized to a curve, not a line.",
    body: (
      <Points items={[["The cost curves", "A fall of x costs you 1/(1 − x) − 1 extra, which grows faster than the move."], ["So outer steps are bigger", "Each step is sized to the added loss across its band."], ["At the cap", "The payout equals the true loss at exactly that point."]]} />
    ),
    side: <Example />,
  },
  {
    tag: "Price",
    title: "Priced off the forward.",
    body: (
      <>
        <Points items={[["The forward, not today's rate", "Today's rate × (1 + rate difference × time). Ignoring it would overcharge the currencies that need cover most."], ["Seed price", "Chance of each step × its size, plus a 25% load and the 2% pool fee."], ["What you pay", "What each pool quotes right now, found by simulating the real swap on Solana."]]} />
      </>
    ),
    side: <Screen name="payout" path="/lock" alt="The price and payout breakdown" />,
  },
  {
    tag: "Built on Solana",
    title: "From your wallet to the payout.",
    body: (
      <>
        <ol className="space-y-2">
          {[["Rate", "The live exchange rate is read"], ["Markets", "One pm-AMM market per step, funded up front"], ["Your wallet", "Phantom or Solflare buys YES on each step"], ["Settle", "Our keeper resolves each market at expiry"], ["Claim", "Winning steps redeem for USDC"]].map(([t, d], i) => (
            <li key={t} className="card pitch-in pitch-glow flex items-center gap-3 !p-3" style={{ animationDelay: `${i * 0.35}s, ${2.4 + i * 0.6}s` }}>
              <span className="mono grid h-9 w-9 shrink-0 place-items-center rounded-full bg-lock-soft text-xs font-bold text-lock">{i + 1}</span>
              <span className="text-sm"><b className="block text-ink">{t}</b><span className="text-muted">{d}</span></span>
            </li>
          ))}
        </ol>
        <Say n={7}>The site never holds your keys.</Say>
      </>
    ),
    side: <Screen name="island" path="/island" alt="The island view of the app" />,
  },
  {
    tag: "Why pm-AMM and Solana",
    title: "A market too small for anyone else.",
    body: (
      <Points items={[["Instant market", "No order book will host a two-week trade on one family's rupees. A curve prices it as soon as it is funded."], ["Fades with time", "Liquidity shrinks with the square root of the time left, like the value of the protection."], ["Small tickets", "Low transaction fees suit small locks."]]} />
    ),
    side: <Screen name="corridors" path="/corridors" alt="The currency corridors page" />,
  },
  {
    tag: "Settlement",
    title: "We refuse bad prices.",
    body: (
      <>
        <Points items={[["Too uncertain", "A confidence band wider than 0.5% of the price is rejected."], ["Too late or early", "More than 120 seconds from expiry is rejected."], ["Suspicious jump", "More than 10% from the last accepted price, with nothing to back it."]]} />
        <Say n={5}>Today the rate comes from Coinbase and is labelled so. Every verdict goes into a public log.</Say>
      </>
    ),
    side: <Screen name="stats" path="/stats" alt="The statistics page" />,
  },
  {
    tag: "Also: flight fares",
    title: "The same engine, pointed upwards.",
    body: (
      <Points items={[["Search", "Any two airports and a date: the current fare from Google Flights."], ["Lock", "Where a route is opened and funded, pay a fee against a price rise."], ["Get paid", "If the fare climbs, you are paid in steps, up to 25%. No ticket is booked."]]} />
    ),
    side: <Screen name="flights" path="/flights" alt="The flight fare search" />,
  },
  {
    tag: "What we found in the pm-AMM SDK",
    title: "We found a pricing gap, and a fix.",
    body: (
      <Points items={[["The gap", "The estimate pairs stored pool balances with today's pool depth."], ["The fix", "Scale the balances by √(time left now ÷ time left at the last update)."], ["The proof", "14 of 14 devnet comparisons, buying side, markets idle about 6 hours."]]} />
    ),
    side: (
      <div className="card space-y-5">
        <Bar n={2} label="SDK estimate, worst error" value="+164%" w="100%" tone="bg-rose-500" />
        <Bar n={4} label="With our correction" value="under 0.005%" w="1.5%" tone="bg-emerald-500" />
        <In n={6}><p className="mono rounded-xl bg-paper p-3 text-xs md:text-sm">npx tsx keeper/accrual-check.ts</p></In>
        <In n={7}><p className="text-sm text-muted">Full write-up in FEEDBACK.md.</p></In>
      </div>
    ),
  },
  {
    tag: "How it earns",
    title: "A fee for carrying a capped risk.",
    body: (
      <>
        <Points items={[["25% markup", "On the estimated fair price: 15% risk, 5% running costs, 5% better-informed buyers."], ["2% pool fee", "Charged on trades in the pm-AMM."], ["Known worst case", "The most that can be owed is fixed and funded before a lock is sold."]]} />
      </>
    ),
    side: <Screen name="world" path="/world" alt="The 3D world with live rates" />,
  },
  {
    tag: "Where we are",
    title: "Working today.",
    body: (
      <>
        <Points items={[["Done", "Buying on devnet, two currency locks settled, risk limits, 170+ automated checks."], ["Next", "Outside users, an independent price oracle, a security audit and legal advice."]]} />
      </>
    ),
    side: <Screen name="stats" path="/stats" alt="Live statistics, team wallets counted separately" />,
  },
  {
    tag: "Try it",
    title: "Lock a rate in a minute.",
    body: (
      <>
        <Say n={1}>Set Phantom or Solflare to devnet, connect, and pick a currency.</Say>
        <In n={3}>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/market" className="btn-primary">Open the market <ArrowRight size={18} aria-hidden /></Link>
            <Link href="/flights" className="btn-ghost">Search flights</Link>
          </div>
        </In>
      </>
    ),
  },
];

export function Pitch() {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [webgl, setWebgl] = useState(false);
  const world = useRef<WorldState>({ path: [], pos: spotOf(HOME), goal: null, trip: null, pan: [0, 0], turn: 0 });
  const last = SLIDES.length - 1;
  const go = useCallback((n: number) => setI(Math.max(0, Math.min(SLIDES.length - 1, n))), []);

  useEffect(() => { setWebgl(!!document.createElement("canvas").getContext("webgl2")); }, []);
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => (i === last ? setPlaying(false) : go(i + 1)), SECONDS * 1000);
    return () => clearTimeout(t);
  }, [playing, i, last, go]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "PageDown") go(i + 1);
      if (e.key === "ArrowLeft" || e.key === "PageUp") go(i - 1);
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [i, go]);

  const s = SLIDES[i];
  const live = !s.side;
  const btn = "grid h-11 min-w-11 place-items-center rounded-xl border border-ink/15 bg-surface px-3 text-ink disabled:opacity-35";
  return (
    <main aria-roledescription="slide deck" aria-label="Remittance pitch" className="fixed inset-0 z-[100] flex flex-col overflow-hidden bg-paper text-ink">
      <style>{`
        @keyframes pitch-in { from { opacity: 0; transform: translateY(26px) scale(.97) } to { opacity: 1; transform: none } }
        @keyframes pitch-grow { from { transform: scaleX(0) } to { transform: scaleX(1) } }
        @keyframes pitch-rise { from { transform: scaleY(0) } to { transform: scaleY(1) } }
        @keyframes pitch-screen { from { opacity: 0; transform: perspective(1400px) translateX(90px) rotateY(-16deg) scale(.94) } to { opacity: 1; transform: none } }
        @keyframes pitch-float { 50% { translate: 0 -10px } }
        @keyframes pitch-pan { to { transform: scale(1.07) } }
        @keyframes pitch-glow { 50% { border-color: var(--color-lock); translate: 8px 0 } }
        @keyframes pitch-wipe { from { transform: scaleX(1) } to { transform: scaleX(0) } }
        @keyframes pitch-bar { from { transform: scaleX(0) } to { transform: scaleX(1) } }
        .pitch-in { animation: pitch-in .7s cubic-bezier(.2,.8,.2,1) both }
        .pitch-grow { transform-origin: left; animation: pitch-grow 1.2s cubic-bezier(.2,.8,.2,1) both }
        .pitch-rise { transform-origin: bottom; animation: pitch-rise .8s cubic-bezier(.2,.8,.2,1) both }
        .pitch-screen { animation: pitch-screen 1s cubic-bezier(.2,.8,.2,1) .25s both, pitch-float 6s ease-in-out 1.3s infinite }
        .pitch-pan { transform-origin: 50% 0; animation: pitch-pan ${SECONDS}s ease-out both }
        .pitch-glow { animation: pitch-in .7s cubic-bezier(.2,.8,.2,1) both, pitch-glow 3s ease-in-out infinite }
        .pitch-wipe { transform-origin: right; animation: pitch-wipe .55s cubic-bezier(.7,0,.2,1) both }
        .pitch-bar { transform-origin: left; animation: pitch-bar ${SECONDS}s linear both }
        @media (prefers-reduced-motion: reduce) { .pitch-in, .pitch-grow, .pitch-rise, .pitch-screen, .pitch-pan, .pitch-glow, .pitch-bar { animation: none } .pitch-wipe { display: none } }
      `}</style>

      {/* the live island world sits behind the opening and closing slides */}
      <div inert aria-hidden className={`pointer-events-none absolute inset-y-0 right-0 w-full transition-opacity duration-700 max-lg:top-1/2 lg:w-[68%] ${live ? "opacity-100" : "opacity-0"}`}>
        {webgl ? <World visible={null} paused={!live} counts={{}} drop={null} onGuide={noop} night={false} state={world} zoom={30} overview={false} onArrive={noop} onGo={noop} seen={new Set()} /> : <div className="grid h-full place-items-center"><HarbourArt className="w-full max-w-lg" /></div>}
        <div className="absolute inset-0 bg-[linear-gradient(90deg,var(--color-paper)_2%,transparent_38%)] max-lg:bg-[linear-gradient(180deg,var(--color-paper),transparent_40%)]" />
      </div>

      <header className="relative z-10 flex items-center justify-between gap-3 px-4 py-3 md:px-10">
        <Link href="/" className="flex min-h-11 items-center gap-2 font-title text-lg font-bold"><Logo className="h-6 w-6 text-lock" />Remittance</Link>
        <nav aria-label="Main" className="flex items-center gap-1 rounded-xl bg-surface/85 px-2 text-sm">
          {[["/market", "Market"], ["/flights", "Flights"], ["/positions", "My locks"], ["/world", "World"]].map(([h, t]) => <Link key={h} href={h} className="flex min-h-11 items-center rounded-lg px-2.5 hover:text-lock max-md:hidden">{t}</Link>)}
          <span className="mono rounded-full bg-ink px-3 py-1.5 text-xs text-surface">Solana devnet</span>
        </nav>
      </header>
      <div aria-hidden className="relative z-10 h-1 bg-ink/10">
        <div key={playing ? i : "still"} className={`h-full bg-lock ${playing ? "pitch-bar" : ""}`} style={playing ? undefined : { width: `${((i + 1) / SLIDES.length) * 100}%` }} />
      </div>

      {/* keyed by slide so every animation replays */}
      <div key={i} aria-live="polite" className="relative z-10 min-h-0 flex-1 overflow-y-auto">
        <div className={`mx-auto grid min-h-full max-w-[1500px] content-center items-center gap-6 px-5 py-5 md:px-10 lg:gap-12 ${live ? "lg:grid-cols-[2fr_3fr]" : "lg:grid-cols-[5fr_6fr]"}`}>
          <div>
            <In><p className="label">{s.tag}</p></In>
            <In n={0.5}><h1 className={`mt-2 font-hero leading-[1.02] ${live ? "text-4xl md:text-6xl" : "text-3xl md:text-5xl"}`}>{s.title}</h1></In>
            <div className="mt-4">{s.body}</div>
          </div>
          {s.side && <div className="min-w-0">{s.side}</div>}
        </div>
        <div aria-hidden className="pitch-wipe pointer-events-none absolute inset-0 bg-lock" />
      </div>

      <footer className="relative z-10 flex flex-wrap items-center gap-2 px-4 py-3 md:px-10">
        <button type="button" className={btn} onClick={() => go(i - 1)} disabled={i === 0} aria-label="Previous slide"><ChevronLeft size={20} aria-hidden /></button>
        <button type="button" className={btn} onClick={() => go(i + 1)} disabled={i === last} aria-label="Next slide"><ChevronRight size={20} aria-hidden /></button>
        <button type="button" className={btn} onClick={() => { if (!playing && i === last) go(0); setPlaying((p) => !p); }}>
          <span className="flex items-center gap-2 text-sm font-semibold">{playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}{playing ? "Pause" : "Play"}</span>
        </button>
        <button type="button" className={btn} onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())} aria-label="Full screen"><Maximize size={18} aria-hidden /></button>
        <div className="ml-auto flex flex-wrap items-center rounded-xl bg-surface/90 px-2">
          {SLIDES.map((x, n) => <button key={n} type="button" onClick={() => go(n)} aria-label={`Slide ${n + 1}: ${x.tag}`} aria-current={n === i} className="grid h-8 place-items-center px-0.5"><span className={`block h-2 rounded-full transition-all ${n === i ? "w-6 bg-lock" : "w-2 bg-ink/25"}`} /></button>)}
        </div>
        <span className="mono rounded-xl bg-surface/90 px-2 py-2 text-xs text-muted">{i + 1}/{SLIDES.length}</span>
      </footer>
    </main>
  );
}
