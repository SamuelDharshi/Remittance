// npm run keeper:whoami            → print keeper pubkey + balances
// npm run keeper:whoami -- fund    → ask the pm-AMM devnet faucet for mUSDC + SOL
import fs from "node:fs";
import path from "node:path";
import { LAMPORTS_PER_SOL } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { keeperClient, CONFIG } from "./_env";
import { USDC_MINT } from "@/lib/pmamm";

async function main() {
  const { kp, connection } = keeperClient();
  if (process.argv[2] === "fund") {
    const res = await fetch(CONFIG.faucetUrl, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: kp.publicKey.toBase58() }) });
    console.log("faucet:", res.status, await res.text());
  }
  fs.writeFileSync(path.join(process.cwd(), "data", "keeper.json"), JSON.stringify({ pubkey: kp.publicKey.toBase58() }, null, 2)); // public key only: the quote simulator pays with it
  const sol = (await connection.getBalance(kp.publicKey)) / LAMPORTS_PER_SOL;
  const usdc = await connection.getTokenAccountBalance(getAssociatedTokenAddressSync(USDC_MINT, kp.publicKey)).then((b) => b.value.uiAmount ?? 0).catch(() => 0);
  console.log(`keeper ${kp.publicKey.toBase58()}\n  SOL  ${sol.toFixed(3)}\n  mUSDC ${usdc}`);
}
main().catch((e) => (console.error(e), process.exit(1)));
