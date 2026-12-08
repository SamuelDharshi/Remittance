"use client";
// The buy flow without site chrome, for an iframe. The purchase is signed by a devnet burner wallet in this frame.
import { LockFlow } from "./LockFlow";
import { useCatalogue } from "./useProducts";
import { WalletButton } from "./WalletButton";
import { pickProduct } from "@/lib/pick";

export function Widget({ corridor, amount, tenor, partnerRef }: { corridor: string; amount?: number; tenor: number; partnerRef: string | null }) {
  const { data, error } = useCatalogue();
  const p = data ? pickProduct(data.products, (x) => x.assetId, corridor, tenor, data.now) : null;
  return (
    <div className="mx-auto max-w-md space-y-3 px-3 pb-6 pt-9">
      <div className="flex items-center justify-between gap-2">
        <span className="font-title font-bold">Remittance</span>
        <WalletButton />
      </div>
      {error && !data && <p className="card" role="alert">Could not load. Reload to try again.</p>}
      {!data && !error && <div className="card h-96 animate-pulse" aria-busy="true"><span className="sr-only">Loading</span></div>}
      {data && !p && <p className="card" role="status">No lock is on sale for this currency and period right now.</p>}
      {p && (
        <LockFlow
          key={p.productId}
          p={p}
          initial={amount}
          onLocked={({ tx }) => {
            // Only public data, plus the reference the embedding page itself supplied.
            if (window.parent !== window) window.parent.postMessage({ type: "remittance:locked", partnerRef, productId: p.productId, signature: tx, cluster: "devnet" }, "*");
          }}
        />
      )}
      <p className="text-xs text-muted">The lock is held by a test wallet kept by your browser for this page. Browsers may keep it separate for each site that embeds this, so copy its secret key if you want to keep it.</p>
    </div>
  );
}
