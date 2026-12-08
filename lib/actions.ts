// Solana Actions helpers (PRD §11.3). Written against the @solana/actions-spec 2.4.2 README and the header constants in
// @solana/actions 1.6.6 (see docs/VERIFIED.md). DEVNET ONLY.
export const DEVNET_CHAIN_ID = "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1";

export const ACTION_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids",
  "Access-Control-Expose-Headers": "X-Action-Version, X-Blockchain-Ids",
  "Content-Type": "application/json",
  "X-Action-Version": "2.4",
  "X-Blockchain-Ids": DEVNET_CHAIN_ID,
};

export const actionJson = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: ACTION_HEADERS });
/** The spec's ActionError. */
export const actionError = (message: string, status: number) => actionJson({ message }, status);
export const preflight = () => new Response(null, { status: 204, headers: ACTION_HEADERS });

const stepHref = (productId: string, amount: number, step: number) => `/api/actions/lock/${encodeURIComponent(productId)}?amount=${amount}&step=${step}`;

/**
 * A lock is one transaction per rung, so the POSTs are chained with inline next actions (spec: "Action Chaining").
 * `step` is zero-based and names the rung this response's transaction buys.
 */
export function nextAction(i: { productId: string; amount: number; step: number; steps: number; icon: string }) {
  const done = i.step + 1 >= i.steps;
  const base = { icon: i.icon, title: "Remittance (devnet)" };
  return {
    type: "inline" as const,
    action: done
      ? { ...base, type: "completed" as const, label: "Locked", description: `All ${i.steps} steps bought. Claim after settlement with the same wallet.` }
      : {
          ...base,
          type: "action" as const,
          label: `Buy step ${i.step + 2}`,
          description: `Step ${i.step + 1} of ${i.steps} is done. Until all are bought you hold a partial lock with a lower cap.`,
          links: { actions: [{ type: "transaction" as const, label: `Buy step ${i.step + 2} of ${i.steps}`, href: stepHref(i.productId, i.amount, i.step + 1) }] },
        },
  };
}
