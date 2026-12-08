import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Calculator, Droplets, FileCheck2, Gauge, Layers, Radio, ShieldAlert, TrendingUp, TriangleAlert } from "lucide-react";
import { Footer } from "@/components/Footer";
import { Vignette } from "@/components/island/StaticIsland";
import { getCorridor } from "@/config/corridors";
import { money, pct } from "@/lib/format";
import { priceLadder, yearsFromDays } from "@/lib/pricing";

export const metadata: Metadata = { title: "How it works" };

const TABS = [["ladder", "The ladder"], ["price", "Price"], ["settle", "Settlement"], ["limits", "Limits"]] as const;

function Card({ icon: Icon, title, children }: { icon: typeof Layers; title: string; children: React.ReactNode }) {
  return (
    <section className="card space-y-3">
      <span className="grid h-11 w-11 place-items-center rounded-xl bg-lock-soft text-lock"><Icon size={22} aria-hidden /></span>
      <h2 className="text-xl">{title}</h2>
      {children}
    </section>
  );
}

/** Worked example, computed by the same pricing code the app uses. */
function Example() {
  const c = getCorridor("usdmxn")!;
  const l = priceLadder({ S: 18.5, rateDiff: c.rateDiff, sigma: c.sigma, T: yearsFromDays(14), notional: 500, cap: 0.08, n: 5 });
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <caption className="pb-2 text-left text-xs text-muted">Illustration: $500 of pesos, 14 days, 18.50 per dollar, 8% cap.</caption>
        <thead className="text-left text-xs text-muted"><tr><th scope="col" className="py-2">Step</th><th scope="col">Level</th><th scope="col">Pays</th><th scope="col">Chance</th></tr></thead>
        <tbody className="mono text-xs">{l.rungs.map((r) => <tr key={r.index} className="border-t border-ink/10"><th scope="row" className="py-2 text-left font-normal">{r.index + 1}</th><td>{r.strike.toFixed(3)}</td><td>{money(r.rungNotional)}</td><td>{pct(r.digital, 1)}</td></tr>)}</tbody>
      </table>
      <p className="mt-2 text-sm">Model premium: <b className="mono">{money(l.premium)}</b> ({pct(l.premiumPct)}). The live price comes from the pools.</p>
    </div>
  );
}

export default async function How({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: raw } = await searchParams;
  const tab = TABS.find(([k]) => k === raw)?.[0] ?? "ladder";
  const next = TABS[TABS.findIndex(([k]) => k === tab) + 1];
  return (
    <>
      <article className="page space-y-4">
        <Vignette show={["airport", "demo", "money"]} />
        <h1 className="font-hero text-5xl font-normal sm:text-6xl">How Remittance works</h1>
        <p className="subtitle">You say how much must arrive. If it gets more expensive to send, we pay the shortfall. You still send the money yourself.</p>
        <nav aria-label="Sections" className="flex w-full gap-1 overflow-x-auto rounded-2xl border border-ink/10 bg-surface p-1">
          {TABS.map(([k, t]) => <Link key={k} href={`/how-it-works?tab=${k}`} scroll={false} aria-current={tab === k ? "page" : undefined} className={`flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-xl px-2.5 text-sm font-semibold ${tab === k ? "bg-ink text-surface" : "text-muted"}`}>{t}</Link>)}
        </nav>

        {tab === "ladder" && (
          <>
            <Card icon={Layers} title="A ladder of yes or no markets">
              <p>A lock is four or five binary markets on pm-AMM. Each has a level a little further below today&apos;s rate, counted in the receiving currency per dollar. A market pays $1 per YES token if the rate at expiry ends below its level. Buying a lock buys YES on every step.</p>
              <p>Levels sit at the middle of each step: today&apos;s rate × (1 − (i + ½) × step). The cap is three standard deviations of movement over the tenor, rounded up to a whole percent. Above a 5% cap there are five steps, otherwise four. Managed currencies get a wider cap.</p>
            </Card>
            <Card icon={TrendingUp} title="Sized to a curve, not a line">
              <p>The extra dollars you need grow faster than the move itself: a fall of x costs 1/(1 − x) − 1. So the outer steps are bigger than the inner ones, each sized to the added loss across its band. At exactly the cap the payout equals the true loss.</p>
              <Example />
            </Card>
          </>
        )}

        {tab === "price" && (
          <>
            <Card icon={Calculator} title="Priced off the forward">
              <p>High interest rate currencies trade at a forward discount. We price each step from the forward, today&apos;s rate × (1 + rate difference × time), not from today&apos;s rate. Ignoring this would overcharge exactly the corridors that need cover most.</p>
              <p className="mono break-words rounded-xl bg-white/60 p-3 text-xs">step price = N(−d2) at the forward; premium ≈ sum of (step size × step price) × 1.25 load × 1.02 pool fee</p>
              <p>That formula seeds the markets. What you pay is what each pool quotes at that moment, found by simulating the real swap on Solana, so a quote takes a few seconds. It is shown in dollars and in the receiving currency.</p>
            </Card>
            <Card icon={Droplets} title="Why only a curve will quote it">
              <p>No bank desk will quote a two-week forward on $500 of pesos, and no order book will ever host it: too small, too specific. A curve seeds that market instantly at a fair price.</p>
              <p>pm-AMM&apos;s effective liquidity shrinks with the square root of the time left, which matches a fixed-term lock whose value as an option fades to nothing at expiry.</p>
            </Card>
          </>
        )}

        {tab === "settle" && (
          <>
            <Card icon={ShieldAlert} title="We refuse bad prints">
              <p>The keeper does not resolve, logs why, and tries again if:</p>
              <ul className="list-disc space-y-1 pl-5">
                <li>the confidence band is wider than 0.5% of the price;</li>
                <li>the print is more than 120 seconds from expiry;</li>
                <li>it jumps more than 10% from the last accepted price with nothing to back it up;</li>
                <li>an attested file fails its schema, or its hash doesn&apos;t match the archive.</li>
              </ul>
              <p>Every observation, accepted or rejected, goes into a <a className="font-semibold text-lock underline" href="/api/resolution-log">public log</a>. pm-AMM markets are resolved by their authority, which is our keeper.</p>
            </Card>
            <Card icon={Radio} title="Where the rate comes from">
              <p>Free-floating corridors use a public Pyth oracle, read from Pyth while all trading stays on Solana devnet. Without a Pyth API key the rate comes from a Coinbase reference fallback, and it is labelled that way.</p>
            </Card>
            <Card icon={FileCheck2} title="Trusted operator">
              <p className="rounded-xl bg-warn-soft p-3 text-warn">Free-floating corridors settle from a public Pyth oracle. Other corridors settle from an official published rate, archived and signed, with the raw evidence public so anyone can check our work. That is a trusted operator, not a trustless oracle.</p>
              <p>Those attested corridors are marked coming soon. Where a country has capital controls, the official rate can differ a lot from the rate you actually get.</p>
            </Card>
          </>
        )}

        {tab === "limits" && (
          <>
            <Card icon={TriangleAlert} title="What it doesn't do">
              <ul className="list-disc space-y-2 pl-5">
                <li>It pays in steps, so a small move may pay nothing.</li>
                <li>It stops at the cap. Nothing beyond it is covered.</li>
                <li>It does not move your money. It pays the shortfall.</li>
                <li>Sales stop before expiry.</li>
                <li>Unlocking early sells back at the pool price, minus 2%, and may return less than you paid.</li>
                <li>Devnet play money. Not insurance, not compliant, not production-ready.</li>
              </ul>
            </Card>
            <Card icon={Gauge} title="Measured on devnet">
              <ul className="list-disc space-y-2 pl-5">
                <li>Each swap costs about 590k to 750k compute units, so each step is its own transaction. If a later one fails you hold a smaller lock with a lower cap.</li>
                <li>Without <span className="mono text-sm">PYTH_API_KEY</span>, rates come from a Coinbase reference fallback and are labelled so.</li>
              </ul>
            </Card>
          </>
        )}

        {next
          ? <Link href={`/how-it-works?tab=${next[0]}`} className="btn-ghost w-full">Next: {next[1]} <ArrowRight size={16} aria-hidden /></Link>
          : <Link href="/market" className="btn-primary w-full">Open the market <ArrowRight size={16} aria-hidden /></Link>}
      </article>
      <Footer />
    </>
  );
}
