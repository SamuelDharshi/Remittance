import { FileCheck2, Radio } from "lucide-react";

/** Names the settlement source honestly, including the keyless Coinbase fallback. */
export function SourceBadge({ source, sourceName, evidenceHref }: { source: "pyth" | "attested"; sourceName: string; evidenceHref?: string }) {
  const fallback = /fallback/i.test(sourceName);
  const text = source === "attested" ? `${sourceName} (attested, trusted operator)` : fallback ? "Coinbase reference rate (fallback)" : "Pyth oracle";
  const warn = source === "attested" || fallback;
  const Icon = source === "attested" ? FileCheck2 : Radio;
  const cls = `inline-flex max-w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${warn ? "bg-warn-soft text-warn" : "bg-moss-soft text-moss"}`;
  const body = <><Icon size={13} className="shrink-0" aria-hidden /><span>{text}</span></>;
  return evidenceHref ? <a href={evidenceHref} target="_blank" rel="noreferrer" className={`${cls} min-h-11 underline underline-offset-2`}>{body}</a> : <span className={cls}>{body}</span>;
}
