// Settlement price sources (PRD §5.1).

export type Observation = {
  price: number;
  conf: number; // confidence half-width, same units as price
  publishTime: number; // unix seconds
  sourceKind: "pyth" | "attested";
  feedId?: string;
  sourceName?: string; // "CBN NFEM close"
  query?: Record<string, string | number>;
  rawHash?: string; // sha256 of the archived payload
  signature?: string; // operator signature over the canonical digest
};

export interface PriceSource {
  readonly kind: "pyth" | "attested";
  getSpot(corridorId: string): Promise<Observation>;
  getSettlement(corridorId: string, atTs: number): Promise<Observation>;
}
