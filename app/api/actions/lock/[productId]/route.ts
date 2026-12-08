// Solana Action: buy a lock from a link (PRD §11.3). Builds UNSIGNED devnet transactions; this server never signs or sends.
import { ComputeBudgetProgram, PublicKey, Transaction } from "@solana/web3.js";
import { CONFIG } from "@/config";
import { formatQuote, getCorridor } from "@/config/corridors";
import { actionError, actionJson, nextAction, preflight } from "@/lib/actions";
import { createAssociatedTokenAddressInstructionIdempotent } from "@/lib/ata";
import { newConnection, readClient } from "@/lib/pmamm";
import { getProduct } from "@/lib/products";
import { quoteFor } from "@/lib/server";
import { isSellable } from "@/lib/status";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ productId: string }> };

export const OPTIONS = preflight;

const iconUrl = (req: Request) => new URL("/pwa-icon/512", req.url).toString();

export async function GET(req: Request, { params }: Ctx) {
  const p = getProduct((await params).productId);
  if (!p) return actionError("unknown lock product", 404);
  const c = getCorridor(p.corridorId)!;
  const open = c.enabled && isSellable(p, Math.floor(Date.now() / 1000));
  const expires = new Date(p.expiryTs * 1000).toISOString().slice(0, 16).replace("T", " ");
  return actionJson({
    type: "action",
    icon: iconUrl(req),
    title: `Remittance (devnet): guarantee ${c.quote}`,
    description: `Solana DEVNET play money; set your wallet to devnet and hold test mUSDC. Enter the ${c.quote} that must arrive. We pay the shortfall in steps up to a ${(p.cap * 100).toFixed(0)}% cap until ${expires} UTC. Buying takes ${p.rungs.length} signatures. We do not send your money. Not insurance.`,
    label: open ? "Buy step 1" : "Sales closed",
    disabled: !open,
    links: {
      actions: [{
        type: "transaction",
        label: `Buy step 1 of ${p.rungs.length}`,
        href: `/api/actions/lock/${encodeURIComponent(p.id)}?amount={amount}&step=0`,
        parameters: [{ type: "number", name: "amount", label: `${c.quote} that must arrive (${formatQuote(c, c.minDelivered)} to ${formatQuote(c, c.maxDelivered)})`, required: true, min: c.minDelivered, max: c.maxDelivered }],
      }],
    },
  });
}

export async function POST(req: Request, { params }: Ctx) {
  const p = getProduct((await params).productId);
  if (!p) return actionError("unknown lock product", 404);
  const url = new URL(req.url);
  const amount = Number(url.searchParams.get("amount"));
  const step = Number(url.searchParams.get("step") ?? "0");
  if (!(amount > 0) || !Number.isFinite(amount)) return actionError("enter the amount that must arrive", 400);
  if (!Number.isInteger(step) || step < 0 || step >= p.rungs.length) return actionError("no such step", 400);
  let account: PublicKey;
  try {
    account = new PublicKey(((await req.json()) as { account: string }).account);
  } catch {
    return actionError("body must be { account: <base58 wallet address> }", 400);
  }

  try {
    const q = await quoteFor(p.id, amount); // amount range, sales window, breakers and exposure limits all apply
    if ("error" in q) return actionError(q.error, 422);
    const quoted = q.rungs[step];
    const rung = p.rungs[quoted.index];
    const connection = newConnection();
    const [market, yesMint, noMint] = [rung.market, rung.yesMint, rung.noMint].map((k) => new PublicKey(k));
    const tx = new Transaction().add(
      ComputeBudgetProgram.setComputeUnitLimit({ units: CONFIG.computeUnitLimit }),
      createAssociatedTokenAddressInstructionIdempotent(account, account, yesMint),
      createAssociatedTokenAddressInstructionIdempotent(account, account, noMint),
      await readClient(connection).ix.swap({ signer: account, market, direction: "usdcToYes", amountIn: quoted.usdcInRaw, minOutput: quoted.minOutRaw }),
    );
    tx.feePayer = account;
    tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
    const sim = await connection.simulateTransaction(tx); // so the user gets a reason instead of a failed signature
    if (sim.value.err) return actionError("This wallet cannot make that purchase on devnet. It needs devnet SOL for fees and enough test mUSDC.", 422);

    return actionJson({
      type: "transaction",
      transaction: tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64"),
      message: `Devnet step ${step + 1} of ${p.rungs.length}: $${quoted.usdcIn.toFixed(4)} of test mUSDC. All steps together are about $${q.premiumUsd.toFixed(2)}.`,
      links: { next: nextAction({ productId: p.id, amount, step, steps: p.rungs.length, icon: iconUrl(req) }) },
    });
  } catch (e) {
    console.error("action:", e);
    return actionError("devnet did not answer; try again", 502);
  }
}
