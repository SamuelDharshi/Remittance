"use client";
import { useId } from "react";
import { motion } from "motion/react";

/** Segmented tabs. Arrow keys move between them. */
export function Tabs<K extends string>({ tabs, value, onChange, label, className = "" }: { tabs: readonly (readonly [K, string])[]; value: K; onChange: (k: K) => void; label: string; className?: string }) {
  const id = useId();
  const move = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const i = (tabs.findIndex(([k]) => k === value) + d + tabs.length) % tabs.length;
    onChange(tabs[i][0]);
    (e.currentTarget.children[i] as HTMLElement).focus();
  };
  return (
    <div role="tablist" aria-label={label} onKeyDown={move} className={`flex w-full max-w-full gap-1 overflow-x-auto rounded-2xl border border-ink/10 bg-surface p-1 sm:w-fit ${className}`}>
      {tabs.map(([k, text]) => (
        <button key={k} type="button" role="tab" aria-selected={value === k} tabIndex={value === k ? 0 : -1} onClick={() => onChange(k)} className="relative min-h-11 flex-1 whitespace-nowrap rounded-xl px-2.5 text-sm font-semibold -outline-offset-2 sm:flex-none sm:px-4">
          {value === k && <motion.span layoutId={`tab-${id}`} className="absolute inset-0 rounded-xl bg-ink" transition={{ type: "spring", stiffness: 380, damping: 32 }} />}
          <span className={`relative ${value === k ? "text-surface" : "text-muted"}`}>{text}</span>
        </button>
      ))}
    </div>
  );
}
