"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform, type MotionValue } from "motion/react";
import { ArrowDown, ArrowRight } from "lucide-react";
import { HarbourArt } from "./HarbourArt";
import { HomeCalculator } from "./HomeCalculator";

const art = <div className="grid h-full place-items-center px-6"><HarbourArt className="max-h-full w-full max-w-lg" /></div>;
const LockScene = dynamic(() => import("./LockScene"), { ssr: false, loading: () => art });

const BEATS = [
  ["Payday is days away.", "The rate can move before you send, and less would arrive."],
  ["We pay the shortfall.", "In steps, up to a cap. What you promised can still arrive."],
] as const;
const RANGES: [number, number, number, number][] = [[0.15, 0.22, 0.52, 0.58], [0.54, 0.6, 0.99, 1]]; // overlapping, so the copy column is never empty
const COPY = "absolute inset-x-0 top-24 px-5 md:left-[6%] md:right-auto md:top-1/2 md:w-[min(30rem,40vw)] md:-translate-y-1/2 md:px-0";

function Beat({ p, i }: { p: MotionValue<number>; i: number }) {
  const opacity = useTransform(p, RANGES[i], [0, 1, 1, i ? 1 : 0]);
  const y = useTransform(p, RANGES[i], [28, 0, 0, i ? 0 : -28]);
  return (
    <div className={`pointer-events-none ${COPY}`}>
      <motion.div style={{ opacity, y }}>
        <p className="font-hero text-5xl leading-none md:text-6xl">{BEATS[i][0]}</p>
        <p className="subtitle mt-4 max-w-md">{BEATS[i][1]}</p>
      </motion.div>
    </div>
  );
}

export function Hero() {
  const ref = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  // read after mount so the server and the first client render match
  const reduced = useReducedMotion();
  const [still, setStill] = useState(false);
  const [webgl, setWebgl] = useState(false);
  const [active, setActive] = useState(true);
  const [away, setAway] = useState(false);
  useEffect(() => setStill(!!reduced), [reduced]);
  useEffect(() => {
    const c = document.createElement("canvas");
    setWebgl(!!(c.getContext("webgl2") || c.getContext("webgl")));
    const el = stage.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setActive(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const intro = useTransform(p, [0.08, 0.2], [1, 0]);
  const introY = useTransform(p, [0.08, 0.2], [0, -36]);
  const hint = useTransform(p, [0, 0.06], [1, 0]);
  useMotionValueEvent(p, "change", (v) => setAway(v > 0.2));

  return (
    <section ref={ref} data-hero className={`relative ${still ? "" : "h-[320vh]"}`}>
      <div ref={stage} className="sticky top-0 h-[100svh] min-h-[720px] overflow-hidden bg-[linear-gradient(180deg,transparent_30%,var(--color-horizon)_100%)]">
        <div aria-hidden className="absolute right-[8%] top-[16%] h-56 w-56 rounded-full bg-[radial-gradient(circle,var(--color-gold)_0%,transparent_68%)] opacity-70 md:h-96 md:w-96" />
        <div className="absolute inset-x-0 bottom-0 top-[68%] md:left-[44%] md:top-16" role="img" aria-label="Coins travel between two harbours. The arriving stack is kept at the guaranteed line.">
          {webgl ? <LockScene progress={p} still={still} active={active} /> : art}
        </div>
        <div className={COPY}>
          <motion.div style={still ? undefined : { opacity: intro, y: introY }} inert={!still && away}>
            <p className="label">Rate locks for money sent home</p>
            <h1 className="mt-3 font-hero text-[2.6rem] font-normal leading-[0.94] md:text-[4rem]">Guarantee what arrives.</h1>
            <HomeCalculator />
            <div className="mt-3 flex flex-wrap gap-4 text-sm font-semibold">
              <Link href="/market" className="inline-flex min-h-11 items-center gap-1 underline">All currencies <ArrowRight size={16} aria-hidden /></Link>
              <Link href="/world" className="inline-flex min-h-11 items-center underline">Explore the world</Link>
            </div>
          </motion.div>
        </div>
        {!still && BEATS.map((_, i) => <Beat key={i} p={p} i={i} />)}
        {!still && <motion.p style={{ opacity: hint }} aria-hidden className="absolute bottom-4 left-[6%] hidden items-center gap-2 text-sm font-semibold text-ink md:flex"><ArrowDown size={16} />Scroll to see it work</motion.p>}
        <ul className="absolute bottom-4 right-4 hidden gap-3 rounded-2xl border border-ink/10 bg-surface/90 px-4 py-2 text-xs font-semibold lg:flex">
          {([["bg-gold", "You send"], ["bg-coral-bright", "We pay"], ["bg-ink", "Guaranteed line"]] as const).map(([c, t]) => <li key={t} className="flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-full ${c}`} aria-hidden />{t}</li>)}
        </ul>
      </div>
      {still && (
        <ul className="mx-auto grid max-w-5xl gap-4 px-4 py-8 sm:grid-cols-2">
          {BEATS.map(([h, t]) => <li key={h} className="card"><h2 className="text-xl">{h}</h2><p className="mt-1 text-muted">{t}</p></li>)}
        </ul>
      )}
    </section>
  );
}
