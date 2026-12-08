"use client";
import { useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { solscanTx } from "@/lib/format";

export function TxLink({ hash }: { hash: string }) {
  const [done, setDone] = useState(false);
  return (
    <span className="mono inline-flex max-w-full items-center text-xs">
      <a className="inline-flex min-h-11 items-center gap-1 text-lock underline underline-offset-2" target="_blank" rel="noreferrer" href={solscanTx(hash)} aria-label={`Transaction ${hash.slice(0, 8)} on Solscan devnet`}>{hash.slice(0, 8)}…{hash.slice(-4)} <ExternalLink size={12} aria-hidden /></a>
      <button type="button" aria-label="Copy transaction signature" onClick={() => { navigator.clipboard.writeText(hash).then(() => { setDone(true); setTimeout(() => setDone(false), 1200); }).catch(() => {}); }} className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-muted hover:text-lock">{done ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}</button>
    </span>
  );
}
