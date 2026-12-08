/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { ArrowLeftRight, ArrowRight, Ban, Briefcase, Clock, Coins, Droplets, FileCheck2, Footprints, HandCoins, Hourglass, Lock, Map, PencilLine, Plane, Send, Zap } from "lucide-react";
import { Hero } from "@/components/Hero";
import { PayoutDemo } from "@/components/PayoutDemo";
import { Reveal } from "@/components/Reveal";
import { Footer } from "@/components/Footer";

const problem = [
  [ArrowLeftRight, "The rate won't wait", "You decide to send today and get paid later. In between, the same amount can get more expensive."],
  [Clock, "Free locks run out fast", "Wise holds a rate for 2 to 48 hours, and won't quote the most volatile currencies."],
  [Briefcase, "Forwards are for big deals", "Locking further ahead means a specialist broker, built for property and school fees."],
] as const;

const steps = [
  [PencilLine, "Type what must arrive", "In the currency your family receives. That's the only number that matters."],
  [Lock, "Pay a small premium", "You see it in dollars and in their currency. It's the most you can lose."],
  [HandCoins, "Send as usual", "At expiry we pay the shortfall in steps. You send with whoever you already use."],
] as const;

const why = [
  [Zap, "Solana", "Every step of a lock is its own transaction, and you can open each one on Solscan."],
  [Droplets, "pm-AMM", "No desk will quote a two-week forward on $500. A curve can seed that market instantly."],
  [Hourglass, "Fixed term", "pm-AMM liquidity thins as expiry nears, matching a lock whose option value fades to zero."],
] as const;

const limits = [
  [Footprints, "It pays in steps", "A small move may pay nothing."],
  [Ban, "It stops at the cap", "Nothing beyond it is covered."],
  [Send, "We don't move money", "We pay the shortfall. You still send it."],
  [Coins, "No real money yet", "Runs on Solana devnet. Not insurance."],
  [FileCheck2, "Trusted operator", "Our keeper resolves the markets, and every price it accepts or rejects is logged."],
] as const;

const more = [
  [Plane, "Lock a flight fare", "Chennai to Dubai. If the cheapest fare rises, we pay the difference in steps. It doesn't book a ticket or hold a seat.", "/flights", "See the fare"],
  [Map, "Walk the currency islands", "Fly from Chennai to Istanbul, Manila, Rio or Mexico City, each with its own live rate and locks.", "/world", "Explore the world"],
] as const;

function Heading({ eyebrow, title, text }: { eyebrow: string; title: string; text?: string }) {
  return (
    <Reveal className="max-w-2xl">
      <p className="label">{eyebrow}</p>
      <h2 className="mt-2 text-3xl sm:text-5xl">{title}</h2>
      {text && <p className="subtitle mt-3">{text}</p>}
    </Reveal>
  );
}

function Cards({ items, tone = "", numbered = false }: { items: readonly (readonly [typeof Lock, string, string])[]; tone?: string; numbered?: boolean }) {
  return (
    <ul className="mt-10 grid gap-4 md:grid-cols-3">
      {items.map(([Icon, title, text], i) => (
        <li key={title}>
          <Reveal delay={i * 0.1} className="h-full">
            <div className="card lift h-full p-6">
              <div className="flex items-center justify-between">
                <span className={`icon-chip ${tone}`}><Icon size={22} aria-hidden /></span>
                {numbered && <span className="font-hero text-6xl leading-none text-coral" aria-hidden>{i + 1}</span>}
              </div>
              <h3 className="mt-5 text-xl">{title}</h3>
              <p className="mt-2 text-muted">{text}</p>
            </div>
          </Reveal>
        </li>
      ))}
    </ul>
  );
}

export default function Landing() {
  return (
    <>
      <Hero />

      <section className="mx-auto max-w-6xl px-4 py-20 sm:py-28">
        <Heading eyebrow="The problem" title="Deciding and sending happen on different days." text="For retail senders that gap is usually unprotected. An estimated $700bn+ a year passes through it." />
        <Cards items={problem} tone="bg-lock-soft text-lock-deep" />
      </section>

      <section className="bg-ink text-paper">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 py-20 sm:py-28 lg:grid-cols-2">
          <Reveal>
            <p className="text-xs font-semibold uppercase tracking-wide text-gold">The solution</p>
            <h2 className="mt-2 text-3xl sm:text-5xl">Lock the amount that arrives.</h2>
            <p className="mt-4 text-lg text-mint">Say what has to arrive and by when. Pay once. If it gets more expensive to send, we pay you the difference, in steps up to a cap.</p>
          </Reveal>
          <Reveal delay={0.15}>
            <figure className="rounded-[24px] bg-surface p-6 text-ink sm:p-8">
              <figcaption className="label">Illustration</figcaption>
              <p className="mt-3 font-hero text-4xl leading-tight sm:text-5xl">&ldquo;₹85,000 needs to reach my mother on the 20th.&rdquo;</p>
              <dl className="mt-6 grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-ink/[0.05] p-4"><dt className="text-sm text-muted">Costs today</dt><dd className="mono text-2xl font-bold">$966</dd></div>
                <div className="rounded-2xl bg-lock-soft p-4"><dt className="text-sm text-lock-deep">Guarantee it for</dt><dd className="mono text-2xl font-bold text-lock-deep">$4.15</dd></div>
              </dl>
            </figure>
          </Reveal>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-20 sm:py-28">
        <Heading eyebrow="How it works" title="Three steps." />
        <Cards items={steps} numbered />
        <Link href="/how-it-works" className="mt-4 inline-flex min-h-11 items-center gap-1.5 font-semibold text-lock underline underline-offset-4">The full mechanism <ArrowRight size={16} aria-hidden /></Link>
      </section>

      <section className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 pb-20 sm:pb-28 lg:grid-cols-[2fr_3fr]">
        <Heading eyebrow="What it pays" title="Drag the rate. Watch the steps." text="Each step is sized to the extra cost across its band, so at the cap the payout matches the loss." />
        <Reveal delay={0.1} className="min-w-0"><PayoutDemo /></Reveal>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-20 sm:pb-28">
        <Heading eyebrow="Also here" title="More to try." />
        <ul className="mt-10 grid gap-4 md:grid-cols-2">
          {more.map(([Icon, title, text, href, cta], i) => (
            <li key={title}>
              <Reveal delay={i * 0.1} className="h-full">
                <div className="card lift flex h-full flex-col p-6">
                  <span className="icon-chip"><Icon size={22} aria-hidden /></span>
                  <h3 className="mt-5 text-xl">{title}</h3>
                  <p className="mt-2 flex-1 text-muted">{text}</p>
                  <Link href={href} className="mt-4 inline-flex min-h-11 items-center gap-1.5 font-semibold text-lock underline underline-offset-4">{cta} <ArrowRight size={16} aria-hidden /></Link>
                </div>
              </Reveal>
            </li>
          ))}
        </ul>
      </section>

      <section className="border-y border-ink/10 bg-surface/60">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:py-28">
          <Heading eyebrow="Built on" title="Why Solana and pm-AMM." />
          <Cards items={why} />
          <ul className="mt-10 flex flex-wrap items-center gap-x-10 gap-y-4 font-title text-lg font-semibold">
            <li className="flex items-center gap-2"><img src="/logos/solana.png" alt="" className="h-7 w-7 object-contain" />Solana devnet</li>
            <li className="flex items-center gap-2"><img src="/logos/usdc.svg" alt="" className="h-7 w-7 object-contain" />USDC <span className="font-sans text-sm font-normal text-muted">(devnet token)</span></li>
            <li>pm-AMM</li>
            <li>Coinbase rates</li>
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-20 sm:py-28">
        <Heading eyebrow="Honest limits" title="Know this before you lock." />
        <ul className="mt-10 grid gap-x-8 sm:grid-cols-2">
          {limits.map(([Icon, title, text], i) => (
            <li key={title} className="border-t border-ink/15">
              <Reveal delay={(i % 2) * 0.08} className="flex gap-4 py-5">
                <span className="icon-chip bg-warn-soft text-warn"><Icon size={20} aria-hidden /></span>
                <div><h3 className="text-lg">{title}</h3><p className="text-muted">{text}</p></div>
              </Reveal>
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-20">
        <Reveal>
          <div className="rounded-[28px] bg-[linear-gradient(135deg,var(--color-ink)_35%,var(--color-teal)_100%)] px-6 py-16 text-center text-paper sm:py-24">
            <h2 className="font-hero text-5xl font-normal sm:text-7xl">Pick where it lands.</h2>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/market" className="btn-primary">Open market <ArrowRight size={18} aria-hidden /></Link>
              <Link href="/world" className="btn-ghost text-ink">Explore the world</Link>
            </div>
          </div>
        </Reveal>
      </section>
      <Footer />
    </>
  );
}
