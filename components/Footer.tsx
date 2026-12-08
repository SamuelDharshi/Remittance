/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { Logo } from "./Logo";

const links = [["/market", "Market"], ["/flights", "Flights"], ["/positions", "My locks"], ["/recurring", "Recurring"], ["/corridors", "Corridors"], ["/how-it-works", "How it works"], ["/stats", "Stats"], ["/about", "About"], ["/world", "World"]] as const;

export function Footer() {
  return (
    <footer className="overflow-hidden border-t border-ink/10 pt-8">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 text-sm">
        <span className="flex items-center gap-2 font-title font-bold"><Logo className="h-5 w-5 text-lock" />Remittance</span>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-1">
          {links.map(([h, t]) => <Link key={h} href={h} className="flex min-h-11 items-center px-2 text-muted hover:text-lock">{t}</Link>)}
        </nav>
        <span className="flex items-center gap-2 text-xs text-muted"><img src="/logos/solana.png" alt="Solana" className="h-5 w-5 object-contain" />Solana devnet</span>
      </div>
      <div aria-hidden className="mt-4 select-none text-center font-title text-[16vw] font-bold leading-[0.8] text-ink/[0.05] lg:text-[12rem]">Remittance</div>
    </footer>
  );
}
