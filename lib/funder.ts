// Backup devnet faucet, used ONLY when the shared pm-AMM faucet refuses (it has a global daily cap).
// Sends a little devnet SOL + mUSDC from the keeper wallet. Server only, devnet only, hard limits. Play tokens, no value.
import fs from "node:fs";
import path from "node:path";
import { Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import { createTransferInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import bs58 from "bs58";
import { assertDevnet } from "@/config";
import { createAssociatedTokenAddressInstructionIdempotent } from "./ata";
import { newConnection, USDC_MINT } from "./pmamm";
import { toRaw } from "./units";

export const GRANT = { usdc: 25, sol: 0.025 };
const LIMIT = { perDay: 30, perIpPerDay: 3, keepSol: 0.5 };

function funder(): Keypair | null {
  if (process.env.KEEPER_SECRET_KEY) return Keypair.fromSecretKey(bs58.decode(process.env.KEEPER_SECRET_KEY));
  const f = path.join(process.cwd(), "keeper", ".keypair.json");
  return fs.existsSync(f) ? Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(f, "utf8")))) : null;
}

// In memory: resets when the server restarts. Enough for a devnet event, not for anything of value.
let day = 0;
const wallets = new Set<string>();
const ips = new Map<string, number>();

export type Grant = { ok: true; signature: string; usdc: number; sol: number } | { ok: false; status: number; reason: string };

export async function grant(wallet: string, ip: string): Promise<Grant> {
  assertDevnet();
  const key = funder();
  if (!key) return { ok: false, status: 503, reason: "backup faucet is not configured" };
  let to: PublicKey;
  try { to = new PublicKey(wallet); } catch { return { ok: false, status: 400, reason: "bad wallet address" }; }

  const today = Math.floor(Date.now() / 86_400_000);
  if (today !== day) { day = today; wallets.clear(); ips.clear(); }
  if (wallets.has(wallet)) return { ok: false, status: 429, reason: "this wallet was already funded today" };
  if (wallets.size >= LIMIT.perDay) return { ok: false, status: 429, reason: "backup faucet reached its daily limit" };
  if ((ips.get(ip) ?? 0) >= LIMIT.perIpPerDay) return { ok: false, status: 429, reason: "too many wallets from this connection today" };

  // reserve before awaiting, so parallel requests cannot pass the checks twice
  wallets.add(wallet);
  ips.set(ip, (ips.get(ip) ?? 0) + 1);
  try {
    const conn = newConnection();
    if ((await conn.getBalance(key.publicKey)) / LAMPORTS_PER_SOL < LIMIT.keepSol) throw new Error("backup faucet is low on SOL");
    const tx = new Transaction().add(
      SystemProgram.transfer({ fromPubkey: key.publicKey, toPubkey: to, lamports: Math.round(GRANT.sol * LAMPORTS_PER_SOL) }),
      createAssociatedTokenAddressInstructionIdempotent(key.publicKey, to, USDC_MINT),
      createTransferInstruction(getAssociatedTokenAddressSync(USDC_MINT, key.publicKey), getAssociatedTokenAddressSync(USDC_MINT, to), key.publicKey, toRaw(GRANT.usdc)),
    );
    const signature = await sendAndConfirmTransaction(conn, tx, [key]);
    return { ok: true, signature, ...GRANT };
  } catch (e) {
    wallets.delete(wallet);
    ips.set(ip, Math.max(0, (ips.get(ip) ?? 1) - 1));
    return { ok: false, status: 502, reason: (e as Error).message.slice(0, 160) };
  }
}
