"use client";
// The animated pitch: arrow keys or the buttons move, "Play" runs it by itself, full screen for recording.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Maximize, Pause, Play } from "lucide-react";

const SECONDS = 9;

/** Each child enters a beat after the one before. */
const In = ({ n = 0, className = "", children }: { n?: number; className?: string; children: React.ReactNode }) => (
  <div className={`pitch-in ${className}`} style={{ animationDelay: `${n * 0.35}s` }}>{children}</div>
);
const Box = ({ n, title, text }: { n: number; title: string; text: string }) => (
  <In n={n} className="rounded-2xl border border-white/15 bg-white/[0.07] p-4 md:p-5">
    <p className="font-title text-lg font-bold md:text-2xl">{title}</p>
    <p className="mt-1 text-sm text-white/75 md:text-base">{text}</p>
  </In>
);
const Bar = ({ n, label, value, w, tone }: { n: number; label: string; value: string; w: string; tone: string }) => (
  <In n={n}>
    <div className="mb-1 flex justify-between gap-3 text-sm md:text-lg"><span>{label}</span><span className="mono font-bold">{value}</span></div>
    <div className="h-4 overflow-hidden rounded-full bg-white/10 md:h-6"><div className={`pitch-grow h-full rounded-full ${tone}`} style={{ width: w, animationDelay: `${n * 0.35 + 0.2}s` }} /></div>
  </In>
);

const SLIDES: { tag: string; title: string; body: React.ReactNode }[] = [
  {
    tag: "Remittance",
    title: "Rates move. Home shouldn't pay.",
    body: (
      <>
        <In n={2}><p className="max-w-2xl text-lg text-white/80 md:text-2xl">Capped protection for money you are about to send home, built on Solana with the pm-AMM.</p></In>
        <In n={4}><p className="mono mt-6 inline-block rounded-full border border-white/20 px-4 py-2 text-xs md:text-sm">Running on Solana devnet · test money</p></In>
      </>
    ),
  },
  {
    tag: "The problem",
    title: "You decide today. You send on payday.",
    body: (
      <>
        <div className="grid items-center gap-3 md:grid-cols-[1fr_auto_1fr]">
          <Box n={1} title="Today" text="₹20,000 must reach home. It costs about $216." />
          <In n={2} className="text-center"><ArrowRight className="pitch-nudge mx-auto max-md:rotate-90" size={36} aria-hidden /></In>
          <Box n={3} title="Payday" text="The rate has moved. The same ₹20,000 may cost more." />
        </div>
        <In n={5}><p className="mt-6 text-lg text-white/80">Free rate locks tend to last hours, not weeks. Forward contracts are made for large sums.</p></In>
      </>
    ),
  },
  {
    tag: "The solution",
    title: "Type the amount that must arrive.",
    body: (
      <>
        <div className="grid gap-3 md:grid-cols-3">
          <Box n={1} title="1. Say it" text="₹20,000 must arrive in 14 days." />
          <Box n={2} title="2. Lock it" text="Pay a small fee once: about $1 in our devnet quote." />
          <Box n={3} title="3. Send as usual" text="If the rate moved against you, you are paid back in steps, up to a cap." />
        </div>
        <In n={5}><p className="mt-6 text-lg text-white/80">We never touch the money you send.</p></In>
      </>
    ),
  },
  {
    tag: "How it pays",
    title: "A ladder of yes or no markets.",
    body: (
      <>
        <div className="flex h-44 items-end gap-2 md:h-56 md:gap-4">
          {[34, 50, 66, 82, 100].map((h, i) => (
            <div key={h} className="pitch-rise flex-1 rounded-t-xl bg-gradient-to-t from-blue-600 to-sky-300" style={{ height: `${h}%`, animationDelay: `${0.5 + i * 0.35}s` }}>
              <p className="pt-2 text-center text-xs font-bold text-ink md:text-sm">Step {i + 1}</p>
            </div>
          ))}
        </div>
        <In n={7}><p className="mt-5 text-lg text-white/80">The further the rate falls, the more steps pay. A tiny move may pay nothing, and it stops at the cap.</p></In>
      </>
    ),
  },
  {
    tag: "Built on Solana",
    title: "From your wallet to the payout.",
    body: (
      <>
        <ol className="grid gap-3 md:grid-cols-5">
          {[["Rate", "Live exchange rate is read"], ["Markets", "One pm-AMM market per step, funded up front"], ["Your wallet", "Phantom or Solflare buys YES on each step"], ["Settle", "Our keeper resolves each market at expiry"], ["Claim", "Winning steps redeem for test USDC"]].map(([t, d], i) => (
            <li key={t} className="pitch-in pitch-glow rounded-2xl border border-white/15 bg-white/[0.07] p-4" style={{ animationDelay: `${i * 0.5}s, ${2.5 + i * 0.6}s` }}>
              <p className="mono text-xs text-sky-300">0{i + 1}</p>
              <p className="font-title text-lg font-bold">{t}</p>
              <p className="mt-1 text-sm text-white/75">{d}</p>
            </li>
          ))}
        </ol>
        <In n={9}><p className="mt-5 text-lg text-white/80">The site never holds your keys. Every purchase is a transaction you can open on Solscan.</p></In>
      </>
    ),
  },
  {
    tag: "Why pm-AMM and Solana",
    title: "A market too small for anyone else.",
    body: (
      <div className="grid gap-3 md:grid-cols-3">
        <Box n={1} title="Instant market" text="No order book will host a two-week bet on one family's rupees. A curve can price it as soon as it is funded." />
        <Box n={2} title="Fades with time" text="pm-AMM liquidity shrinks towards expiry, like the value of the protection itself." />
        <Box n={3} title="Small tickets" text="Solana's low transaction fees suit small locks. Token account rent is a cost still to solve before real money." />
      </div>
    ),
  },
  {
    tag: "Also: flight fares",
    title: "The same engine, pointed upwards.",
    body: (
      <>
        <div className="grid gap-3 md:grid-cols-3">
          <Box n={1} title="Search" text="Any two airports and a date: the real current fare from Google Flights." />
          <Box n={2} title="Lock" text="Where we have opened and funded a route, pay a fee against a price rise." />
          <Box n={3} title="Get paid" text="If the fare climbs, you are paid in steps, up to 25%. No ticket is booked." />
        </div>
      </>
    ),
  },
  {
    tag: "What we found in the pm-AMM SDK",
    title: "We found a pricing gap, and a fix.",
    body: (
      <>
        <div className="space-y-5">
          <Bar n={1} label="SDK estimate, worst error" value="+164%" w="100%" tone="bg-rose-400" />
          <Bar n={3} label="With our correction" value="under 0.005%" w="1.5%" tone="bg-emerald-400" />
        </div>
        <In n={5}><p className="mono mt-6 inline-block rounded-xl bg-white/10 px-4 py-3 text-sm md:text-base">reserves × √( time left now ÷ time left at last update )</p></In>
        <In n={6}><p className="mt-4 text-white/75">14 of 14 devnet comparisons, buying side, markets idle about 6 hours. Details in FEEDBACK.md.</p></In>
      </>
    ),
  },
  {
    tag: "How it earns",
    title: "A fee for carrying a capped risk.",
    body: (
      <>
        <div className="grid gap-3 md:grid-cols-3">
          <Box n={1} title="25% markup" text="On the estimated fair price: 15% risk, 5% running costs, 5% better-informed buyers." />
          <Box n={2} title="2% pool fee" text="Charged on trades in the pm-AMM." />
          <Box n={3} title="Known worst case" text="The most that can be owed is fixed and funded before a lock is sold." />
        </div>
        <In n={5}><p className="mt-6 text-lg text-white/80">It earns only if the estimates hold across many locks. No profit has been shown yet.</p></In>
      </>
    ),
  },
  {
    tag: "Where we are",
    title: "Working today, honestly.",
    body: (
      <>
        <div className="grid gap-3 md:grid-cols-2">
          <Box n={1} title="Done" text="Buying on devnet, two currency locks settled, one fare settlement test, risk limits, 170+ automated tests." />
          <Box n={2} title="Not yet" text="No outside users, no payout shown, test money only, and we settle the results ourselves." />
        </div>
        <In n={4}><p className="mt-6 text-lg text-white/80">Next: real testers, an independent price oracle, a security audit and legal advice before any real money.</p></In>
      </>
    ),
  },
  {
    tag: "Try it",
    title: "Lock a rate in a minute.",
    body: (
      <>
        <In n={1}><p className="text-lg text-white/80 md:text-2xl">Set Phantom or Solflare to devnet, connect, and pick a currency.</p></In>
        <In n={3}>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/market" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-white px-6 font-bold text-ink">Open the market <ArrowRight size={18} aria-hidden /></Link>
            <Link href="/flights" className="inline-flex min-h-12 items-center rounded-xl border border-white/30 px-6 font-bold">Search flights</Link>
          </div>
        </In>
      </>
    ),
  },
];

export function Pitch() {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const box = useRef<HTMLElement>(null);
  const last = SLIDES.length - 1;
  const go = useCallback((n: number) => setI(Math.max(0, Math.min(SLIDES.length - 1, n))), []);

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => (i === last ? setPlaying(false) : go(i + 1)), SECONDS * 1000);
    return () => clearTimeout(t);
  }, [playing, i, last, go]);

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, select, textarea")) return;
      if (e.key === "ArrowRight") go(i + 1);
      if (e.key === "ArrowLeft") go(i - 1);
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [i, go]);

  const s = SLIDES[i];
  const btn = "grid h-11 min-w-11 place-items-center rounded-xl border border-white/20 px-3 disabled:opacity-30";
  return (
    <section ref={box} aria-roledescription="slide deck" aria-label="Remittance pitch" className="relative flex min-h-[78svh] flex-col overflow-hidden rounded-3xl bg-[#0b1220] text-white [&:fullscreen]:rounded-none">
      <style>{`
        @keyframes pitch-in { from { opacity: 0; transform: translateY(24px) scale(.98) } to { opacity: 1; transform: none } }
        @keyframes pitch-grow { from { transform: scaleX(0) } to { transform: scaleX(1) } }
        @keyframes pitch-rise { from { transform: scaleY(0) } to { transform: scaleY(1) } }
        @keyframes pitch-nudge { 50% { translate: 8px 0 } }
        @keyframes pitch-glow { 50% { border-color: #7dd3fc; background: rgb(125 211 252 / .18) } }
        @keyframes pitch-drift { to { transform: translate(-12%, 10%) } }
        .pitch-in { animation: pitch-in .7s cubic-bezier(.2,.8,.2,1) both }
        .pitch-grow { transform-origin: left; animation: pitch-grow 1.2s cubic-bezier(.2,.8,.2,1) both }
        .pitch-rise { transform-origin: bottom; animation: pitch-rise .8s cubic-bezier(.2,.8,.2,1) both }
        .pitch-nudge { animation: pitch-nudge 1.4s ease-in-out infinite }
        .pitch-glow { animation: pitch-in .7s cubic-bezier(.2,.8,.2,1) both, pitch-glow 3s ease-in-out infinite }
        .pitch-sky { animation: pitch-drift 14s ease-in-out infinite alternate }
        @media (prefers-reduced-motion: reduce) { .pitch-in, .pitch-grow, .pitch-rise, .pitch-nudge, .pitch-glow, .pitch-sky { animation: none } }
      `}</style>
      <div aria-hidden className="pitch-sky pointer-events-none absolute -right-24 -top-32 h-[34rem] w-[34rem] rounded-full bg-[radial-gradient(circle,rgba(37,99,235,.55),transparent_65%)]" />

      {/* keyed by slide so every animation replays */}
      <div key={i} aria-live="polite" className="relative flex flex-1 flex-col justify-center gap-6 px-5 py-10 md:px-16">
        <In><p className="text-xs font-bold uppercase tracking-[0.2em] text-sky-300 md:text-sm">{s.tag}</p></In>
        <In n={0.5}><h2 className="max-w-4xl font-title text-3xl font-bold leading-[1.05] text-white md:text-6xl">{s.title}</h2></In>
        <div className="max-w-5xl">{s.body}</div>
      </div>

      <div className="relative flex flex-wrap items-center gap-2 px-4 pb-4 md:px-8">
        <button type="button" className={btn} onClick={() => go(i - 1)} disabled={i === 0} aria-label="Previous slide"><ChevronLeft size={20} aria-hidden /></button>
        <button type="button" className={btn} onClick={() => go(i + 1)} disabled={i === last} aria-label="Next slide"><ChevronRight size={20} aria-hidden /></button>
        <button type="button" className={btn} onClick={() => { if (!playing && i === last) go(0); setPlaying((p) => !p); }} aria-label={playing ? "Pause" : "Play"}>
          <span className="flex items-center gap-2 text-sm font-semibold">{playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}{playing ? "Pause" : "Play"}</span>
        </button>
        <button type="button" className={btn} onClick={() => (document.fullscreenElement ? document.exitFullscreen() : box.current?.requestFullscreen())} aria-label="Full screen"><Maximize size={18} aria-hidden /></button>
        <div className="ml-auto flex items-center gap-1">
          {SLIDES.map((x, n) => <button key={x.tag} type="button" onClick={() => go(n)} aria-label={`Slide ${n + 1}: ${x.tag}`} aria-current={n === i} className="grid h-8 place-items-center px-0.5"><span className={`block h-2 rounded-full transition-all ${n === i ? "w-6 bg-white" : "w-2 bg-white/35"}`} /></button>)}
        </div>
        <span className="mono text-xs text-white/60">{i + 1}/{SLIDES.length}</span>
      </div>
    </section>
  );
}
