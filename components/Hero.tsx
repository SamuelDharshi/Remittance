"use client";
// The landing hero: the live island world as the backdrop, with the tagline in front of it.
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { HarbourArt } from "./HarbourArt";
import { HOME, spotOf } from "./world/map";
import type { WorldState } from "./world/Courier";

const art = <div className="grid h-full place-items-center px-6"><HarbourArt className="max-h-full w-full max-w-lg" /></div>;
const World = dynamic(() => import("./world/World"), { ssr: false, loading: () => art });
const noop = () => {};

export function Hero() {
  const stage = useRef<HTMLDivElement>(null);
  const state = useRef<WorldState>({ path: [], pos: spotOf(HOME), goal: null, trip: null, pan: [0, 0], turn: 0 });
  const [webgl, setWebgl] = useState(false);
  const [active, setActive] = useState(true);
  const [still, setStill] = useState(false);
  const [wide, setWide] = useState(true);

  useEffect(() => {
    const c = document.createElement("canvas");
    setWebgl(!!c.getContext("webgl2"));
    setStill(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const md = window.matchMedia("(min-width: 768px)");
    const size = () => setWide(md.matches);
    size();
    md.addEventListener("change", size);
    // stop drawing once the hero has scrolled away
    const io = new IntersectionObserver(([e]) => setActive(e.isIntersecting));
    if (stage.current) io.observe(stage.current);
    return () => { io.disconnect(); md.removeEventListener("change", size); };
  }, []);

  return (
    <section data-hero className="relative">
      <div ref={stage} className="relative min-h-[100svh] overflow-hidden">
        {/* decoration only: not clickable or focusable, so scrolling the page always works */}
        <div inert aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[60svh] md:inset-y-0 md:left-[30%] md:right-0 md:h-auto">
          {webgl ? <World visible={null} paused={still || !active} counts={{}} drop={null} onGuide={noop} night={false} state={state} zoom={wide ? 30 : 17} overview={false} onArrive={noop} onGo={noop} seen={new Set()} /> : art}
        </div>
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 hidden h-36 bg-[linear-gradient(180deg,var(--color-paper)_55%,transparent)] md:block" />
        <div aria-hidden className="pointer-events-none absolute inset-0 hidden bg-[linear-gradient(90deg,var(--color-paper)_31%,transparent_56%)] md:block" />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-[60svh] h-24 -translate-y-0 bg-[linear-gradient(180deg,transparent,var(--color-paper))] md:hidden" style={{ transform: "translateY(100%) scaleY(-1)" }} />

        <div className="relative z-10 px-5 pb-[60svh] pt-24 md:flex md:min-h-[100svh] md:w-[min(34rem,46vw)] md:flex-col md:justify-center md:px-0 md:pb-10 md:pl-[6%]">
          <p className="label">Rate locks for money sent home</p>
          <h1 className="mt-3 font-hero text-[2.6rem] leading-[0.96] md:text-[4rem]">Rates move. Home shouldn&apos;t pay.</h1>
          <p className="subtitle mt-4">Pay a small fee now. If the rate falls before you send, we pay back the drop in steps, up to a cap.</p>
          <div className="mt-6 flex flex-wrap gap-4 text-sm font-semibold">
            <Link href="/market" className="inline-flex min-h-11 items-center gap-1 underline">All currencies <ArrowRight size={16} aria-hidden /></Link>
            <Link href="/world" className="inline-flex min-h-11 items-center underline">Walk the world</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
