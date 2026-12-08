"use client";
import { use } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useCatalogue } from "@/components/useProducts";
import { LockFlow } from "@/components/LockFlow";
import { tenorLabel } from "@/components/FeedRowCard";
import { setMark } from "@/lib/scheduleStore";

export default function LockPage({ params }: { params: Promise<{ productId: string }> }) {
  const { productId } = use(params);
  const sp = useSearchParams();
  const { data, error } = useCatalogue(true);
  const p = data?.products.find((x) => x.productId === decodeURIComponent(productId));
  return (
    <div className="page max-w-xl space-y-3">
      <Link href="/market" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold"><ArrowLeft size={15} aria-hidden />Market</Link>
      {error && !data && <p className="card" role="alert">Could not load this lock. <button type="button" className="min-h-11 font-semibold underline" onClick={() => window.location.reload()}>Try again</button></p>}
      {!data && !error && <div className="card h-96 animate-pulse" aria-busy="true"><span className="sr-only">Loading</span></div>}
      {data && !p && <p className="card">This lock doesn&apos;t exist. <Link className="font-semibold underline" href="/market">Open the market</Link></p>}
      {p && (
        <>
          <div>
            <h1 className="text-3xl">{p.label}</h1>
            <p className="subtitle">USD to {p.quoteCcy} · {tenorLabel(p)}</p>
          </div>
          <LockFlow
            key={p.productId}
            p={p}
            initial={Number(sp.get("amount")) || undefined}
            onLocked={() => {
              // came from /recurring: tick that cycle off, only after the whole buy succeeded
              const schedule = sp.get("schedule"), cycle = sp.get("cycle");
              if (schedule && cycle) setMark(schedule, cycle, "locked");
            }}
          />
        </>
      )}
    </div>
  );
}
