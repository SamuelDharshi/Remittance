"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { Logo } from "./Logo";
import { WalletButton } from "./WalletButton";

const links = [["/market", "Market"], ["/flights", "Flights"], ["/positions", "My locks"], ["/recurring", "Recurring"], ["/corridors", "Corridors"], ["/stats", "Stats"], ["/how-it-works", "How it works"], ["/about", "About"], ["/world", "World"]] as const;

export function Navbar() {
  const [solid, setSolid] = useState(false);
  const [menu, setMenu] = useState(false);
  const path = usePathname();
  useEffect(() => {
    setMenu(false);
    // no bar while the hero is on screen; pages without a hero get it as soon as they scroll
    const on = () => {
      const hero = document.querySelector("[data-hero]");
      setSolid(hero ? hero.getBoundingClientRect().bottom < 96 : window.scrollY > 24);
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [path]);
  if (path === "/world" || path === "/island" || path === "/widget") return null; // the maps and the embed have their own controls
  const link = (href: string, text: string) => (
    <Link key={href} href={href} aria-current={path === href ? "page" : undefined} className={`flex min-h-11 items-center whitespace-nowrap rounded-lg px-2.5 transition-colors hover:text-lock ${path === href ? "font-bold text-lock underline decoration-2 underline-offset-8" : "text-ink"}`}>{text}</Link>
  );
  const bar = solid || menu;
  return (
    <header className="pointer-events-none fixed inset-x-0 top-9 z-50 flex justify-center">
      <div className={`pointer-events-auto relative w-[min(1100px,calc(100%-1.5rem))] rounded-[14px] border transition-colors duration-300 ${bar ? "border-ink/10 bg-surface/80 shadow-card backdrop-blur-xl" : "border-transparent"}`}>
        <nav aria-label="Main" className="flex items-center justify-between gap-2 px-3 py-1.5">
          <Link href="/" className="flex min-h-11 items-center gap-2 font-title text-lg font-bold"><Logo className="h-6 w-6 text-lock" />Remittance</Link>
          <div className="hidden items-center gap-1 text-sm lg:flex">{links.map(([h, t]) => link(h, t))}</div>
          <div className="flex items-center gap-1">
            <button type="button" className="grid h-11 w-11 place-items-center rounded-xl lg:hidden" aria-label={menu ? "Close menu" : "Open menu"} aria-expanded={menu} onClick={() => setMenu((v) => !v)}>{menu ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}</button>
            <WalletButton />
          </div>
        </nav>
        {menu && <div className="grid grid-cols-2 gap-1 border-t border-ink/10 p-2 text-sm lg:hidden">{links.map(([h, t]) => link(h, t))}</div>}
      </div>
    </header>
  );
}
