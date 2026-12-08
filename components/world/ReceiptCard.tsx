"use client";
import Link from "next/link";
import { motion } from "motion/react";
import { Check, Eye, X } from "lucide-react";
import { TxLink } from "../TxLink";
import { meaning } from "./journey";
import type { Receipt } from "./LocksDrawer";

/** "What just happened", in plain steps. `receipt` is null for a preview flight. */
export type Travel = { label: string; to: string; settled: boolean; payout: number | null };

function landed(t: Travel) {
  if (!t.settled) return "Your lock is waiting to be settled. Check My locks a little later.";
  if (t.payout && t.payout > 0) return `Less would arrive than before, so we owe you ${t.payout.toFixed(2)} mUSDC. Claim it in My locks.`;
  return "The rate did not cross a step, so there is no payout. The fee was the most you could lose.";
}

export function ReceiptCard({ receipt, preview, travel, onClose }: { receipt: Receipt | null; preview: string | null; travel?: Travel | null; onClose: () => void }) {
  const steps = travel
    ? [`The days on your ${travel.label} lock ran out, so the plane took you to ${travel.to}.`, landed(travel), "We don't send your money. Send it the way you usually do."]
    : receipt
    ? [`You paid a $${receipt.fee.toFixed(2)} fee in devnet mUSDC.`, `${meaning(receipt.assetId)} Your cap is $${receipt.maxPayout.toFixed(2)}.`, "We don't send your money. You send it yourself when you are ready.", "Nothing more to pay. The fee is the most you can lose."]
    : ["This was only a preview flight.", "Nothing was bought and no money moved.", "Open the market here to see live locks."];
  return (
    <motion.div role="status" initial={{ opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }} className="absolute left-1/2 top-36 z-50 max-h-[calc(100%-10rem)] w-[min(440px,calc(100%-2rem))] -translate-x-1/2 touch-auto overflow-y-auto rounded-[20px] border border-ink/10 bg-surface p-5 text-ink shadow-2xl lg:top-24 lg:max-h-[calc(100%-7rem)]">
      <button aria-label="Close" onClick={onClose} className="absolute right-2 top-2 grid h-11 w-11 place-items-center rounded-lg hover:bg-ink/5"><X size={16} /></button>
      <h2 className="flex items-center gap-2 pr-10 text-2xl">{receipt || travel ? <Check className="shrink-0 text-emerald-700" /> : <Eye className="shrink-0 text-lock" />}{travel ? `You landed in ${travel.to}` : receipt ? "Locked. Here's what happened" : "Preview only"}</h2>
      <p className="mt-1 text-sm font-semibold">{travel ? travel.label : receipt ? receipt.label : preview}</p>
      <ol className="mt-3 space-y-2 text-sm">{steps.map((s, i) => <li key={i} className="flex gap-2"><span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-lock text-[11px] font-semibold text-white">{i + 1}</span>{s}</li>)}</ol>
      {travel && <div className="mt-3 flex justify-end"><Link href="/positions" className="btn-primary min-h-11 py-2 text-sm">See my locks</Link></div>}
      {receipt && <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><TxLink hash={receipt.tx} /><Link href="/positions" className="btn-primary min-h-11 py-2 text-sm">See my locks</Link></div>}
    </motion.div>
  );
}
