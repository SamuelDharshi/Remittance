// Multi-source median with deviation rejection (PRD §5.4). Pure.
// NOT CONNECTED to the resolver: attested corridors are disabled and no second source adapter exists.
//
// §5.5 / §19.2: an official fix and a parallel-market rate can differ by 10–60%, so they are never blended.
// The caller states which `basis` the contract settles on; quotes of any other basis are rejected by name.

export type Basis = "official" | "parallel";
export type SourceQuote = { source: string; basis: Basis; price: number; publishTime: number };

export type MedianOpts = {
  basis: Basis;
  atTs: number; // settlement time
  maxAgeSecs: number; // how old a print may be at settlement
  maxDeviationPct?: number; // from the median of the usable quotes
  minUsable?: number; // independent quotes needed before looking for outliers
  minAgreeing?: number; // quotes that must survive
};

export type Rejected = { source: string; reason: string };
export type MedianResult =
  | { ok: true; price: number; spreadPct: number; used: SourceQuote[]; rejected: Rejected[] }
  | { ok: false; reason: string; rejected: Rejected[] };

export function median(values: number[]): number {
  if (!values.length) throw new Error("median of nothing");
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function medianSettlement(quotes: SourceQuote[], o: MedianOpts): MedianResult {
  const maxDev = o.maxDeviationPct ?? 0.02;
  const minUsable = Math.max(2, o.minUsable ?? 3);
  const minAgreeing = Math.max(2, o.minAgreeing ?? 2);
  const rejected: Rejected[] = [];
  const drop = (q: SourceQuote, reason: string) => void rejected.push({ source: q.source, reason });

  const names = quotes.map((q) => q.source.trim().toLowerCase());
  const usable = quotes.filter((q, i) => {
    // one source submitting twice must not get two votes, and we cannot know which of its numbers is right
    if (names.indexOf(names[i]) !== names.lastIndexOf(names[i])) drop(q, "same source supplied more than once");
    else if (q.basis !== o.basis) drop(q, `measures the ${q.basis} rate, not the ${o.basis} rate`);
    else if (!Number.isFinite(q.price) || q.price <= 0) drop(q, "non-positive or non-finite price");
    else if (!Number.isFinite(q.publishTime) || q.publishTime > o.atTs) drop(q, "published after the settlement time");
    else if (o.atTs - q.publishTime > o.maxAgeSecs) drop(q, "too old");
    else return true;
    return false;
  });
  if (usable.length < minUsable) return { ok: false, reason: `only ${usable.length} usable source(s), need ${minUsable}`, rejected };

  const mid = median(usable.map((q) => q.price));
  const used = usable.filter((q) => {
    const dev = Math.abs(q.price - mid) / mid;
    if (dev <= maxDev) return true;
    drop(q, `deviates ${(dev * 100).toFixed(2)}% from the median`);
    return false;
  });
  // the survivors must be a majority of what was usable, or there is no consensus to speak of
  if (used.length < minAgreeing || used.length * 2 <= usable.length) return { ok: false, reason: `sources disagree: ${used.length} of ${usable.length} within ${(maxDev * 100).toFixed(2)}%`, rejected };

  const prices = used.map((q) => q.price);
  const price = median(prices);
  return { ok: true, price, spreadPct: (Math.max(...prices) - Math.min(...prices)) / price, used, rejected };
}
