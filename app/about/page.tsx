import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarClock, HandCoins, Send, Wallet } from "lucide-react";
import { Reveal } from "@/components/Reveal";
import { Footer } from "@/components/Footer";

export const metadata: Metadata = { title: "About" };

const cards = [
  [Send, "Say what must arrive", "One number, in the currency your family receives."],
  [CalendarClock, "Hold it until payday", "Weeks, not hours. Pay a small premium once."],
  [HandCoins, "We pay the shortfall", "In steps, up to a cap. You send as you always do."],
  [Wallet, "No wallet to install", "This browser makes a devnet wallet and funds it with play money."],
] as const;

const prior = [
  ["Wise", "Free rate lock for 2 to 48 hours; won't quote the most volatile pairs", "Locks for weeks. The most volatile pairs are planned with attested settlement, not live yet."],
  ["FX forwards", "Lock a future rate through specialist brokers, with large tickets", "Retail sizes, no broker relationship."],
  ["Remitly / Xe", "Xe offers forward contracts for larger amounts", "Retail sizes, on-chain, no account to open."],
  ["jenzylove/freeze", "PayBox plugin on Arbitrum locking BTC/ETH prices for a fee through Hegic's options pool", "Different chain and mechanism; currencies, not crypto. Why we aren't called Freeze."],
  ["Hopper", "Price Freeze on flights", "Off-chain, travel only, holds inventory."],
  ["NairaCast", "Solana prediction markets on Nigerian life, including the naira, resolved off the CBN NFEM closing rate", "A market on the rate, not a lock on it. We credit them and borrow their settlement pattern."],
  ["Indian jewellers", "Gold rate protection with a 10 to 25% advance, uncapped", "Why gold isn't here: you can't beat free."],
] as const;

export default function About() {
  return (
    <>

      <section className="mx-auto max-w-5xl px-4 pb-20 pt-32">
        <h1 className="text-4xl sm:text-5xl">The days before you send are unprotected.</h1>
        <p className="subtitle mt-2 max-w-2xl">You decide to send on one day and get paid on another. Remittance covers the gap.</p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {cards.map(([Icon, title, text], i) => (
            <Reveal key={title} delay={i * 0.08}>
              <div className="card h-full transition duration-200 hover:-translate-y-0.5">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-lock-soft text-lock"><Icon size={22} aria-hidden /></span>
                <h3 className="mt-4 text-xl">{title}</h3>
                <p className="mt-1 text-muted">{text}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>
      <Reveal className="mx-auto max-w-5xl px-4 pb-20">
        <h2 className="text-3xl">Prior art</h2>
        <p className="subtitle mt-2 max-w-2xl">Price locking is not new. Here is who came before and how Remittance differs.</p>
        <div className="card mt-6 p-0">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted max-md:sr-only"><tr><th scope="col" className="p-4">Who</th><th scope="col" className="p-4">What</th><th scope="col" className="p-4">How we differ</th></tr></thead>
            <tbody>
              {prior.map(([who, what, differ]) => (
                <tr key={who} className="border-t border-ink/10 align-top max-md:block max-md:p-4">
                  <th scope="row" className="text-left font-title text-base max-md:block md:p-4">{who}</th>
                  <td className="text-muted max-md:mt-1 max-md:block md:p-4">{what}</td>
                  <td className="max-md:mt-1 max-md:block md:p-4">{differ}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Reveal>
      <Reveal className="px-4 pb-16 text-center">
        <h2 className="font-hero text-5xl font-normal">Pick where it lands.</h2>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/market" className="btn-primary">Open market <ArrowRight size={18} aria-hidden /></Link>
          <Link href="/how-it-works" className="btn-ghost">How it works</Link>
        </div>
        <p className="mt-4 text-xs text-muted">Built on pm-AMM. Solana devnet, play money.</p>
      </Reveal>
      <Footer />
    </>
  );
}
