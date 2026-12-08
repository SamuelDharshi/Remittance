// Dispute window for attested settlement (PRD §5.4, §8 submit/dispute/resolve_dispute). Pure state machine.
// NOT CONNECTED to the resolver or any chain program, and no bond is actually collected: it only records the amount.
//
//   proposed ──(window passes, no dispute)──► final
//   proposed ──dispute (before finalAt)────► disputed ──arbiter upholds──► final
//                                            disputed ──arbiter rejects──► void   (a new proposal is needed)
// A disputed proposal never finalises on its own.

export const DISPUTE_WINDOW_SECS = 6 * 3600;

export type DisputeRules = { windowSecs: number; minBond: number; arbiters: string[] };
export type Dispute = { challenger: string; price: number; evidenceHash: string; bond: number; at: number };

export type Settlement =
  | { status: "proposed"; price: number; proposedAt: number; finalAt: number }
  | { status: "disputed"; price: number; proposedAt: number; finalAt: number; dispute: Dispute }
  | { status: "final"; price: number; proposedAt: number; finalAt: number; dispute?: Dispute; arbiter?: string }
  | { status: "void"; price: number; proposedAt: number; finalAt: number; dispute: Dispute; arbiter: string };

export type SettlementEvent =
  | ({ type: "dispute" } & Dispute)
  | { type: "decide"; at: number; arbiter: string; upholdProposal: boolean }
  | { type: "tick"; at: number };

export type Transition = { ok: true; state: Settlement } | { ok: false; error: string };

const positive = (n: number) => Number.isFinite(n) && n > 0;

export function propose(price: number, at: number, rules: DisputeRules): Settlement {
  if (!positive(price)) throw new Error("proposed price must be positive");
  if (!positive(rules.windowSecs) || !rules.arbiters.length) throw new Error("a dispute window and at least one arbiter are required");
  return { status: "proposed", price, proposedAt: at, finalAt: at + rules.windowSecs };
}

export function transition(s: Settlement, e: SettlementEvent, rules: DisputeRules): Transition {
  const no = (error: string): Transition => ({ ok: false, error });
  if (!Number.isFinite(e.at) || e.at < s.proposedAt) return no("event is earlier than the proposal");

  switch (e.type) {
    case "tick":
      return { ok: true, state: s.status === "proposed" && e.at >= s.finalAt ? { ...s, status: "final" } : s };
    case "dispute": {
      if (s.status !== "proposed") return no(`cannot dispute a ${s.status} settlement`);
      if (e.at >= s.finalAt) return no("the dispute window has closed");
      if (!Number.isFinite(e.bond) || e.bond < rules.minBond) return no(`bond below the minimum of ${rules.minBond}`);
      if (!positive(e.price) || e.price === s.price) return no("a dispute needs a contradicting observation");
      if (!e.challenger || !/^[0-9a-f]{64}$/.test(e.evidenceHash)) return no("a challenger and a sha256 evidence hash are required");
      const { challenger, price, evidenceHash, bond, at } = e;
      return { ok: true, state: { ...s, status: "disputed", dispute: { challenger, price, evidenceHash, bond, at } } };
    }
    case "decide": {
      if (s.status !== "disputed") return no(`there is no open dispute (status ${s.status})`);
      if (!rules.arbiters.includes(e.arbiter)) return no("not an arbiter");
      if (e.arbiter === s.dispute.challenger) return no("the challenger cannot decide their own dispute");
      if (e.at < s.dispute.at) return no("decision is earlier than the dispute");
      return { ok: true, state: { ...s, status: e.upholdProposal ? "final" : "void", arbiter: e.arbiter } };
    }
  }
}

/** The only way to get a price to settle on: null until final. */
export function finalPrice(s: Settlement, nowTs: number): number | null {
  if (s.status === "final") return s.price;
  return s.status === "proposed" && nowTs >= s.finalAt ? s.price : null;
}
