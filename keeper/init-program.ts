// One-time setup of the rate_lock program on devnet: creates its config and vault with the keeper as admin.
//   npx tsx keeper/init-program.ts
import { createHash } from "node:crypto";
import { PublicKey, sendAndConfirmTransaction, SystemProgram, Transaction, TransactionInstruction } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { USDC_MINT } from "@/lib/pmamm";
import { keeperClient } from "./_env";

const PROGRAM = new PublicKey("EuAVe3pYgSMQj3tHzWL6MpB5aD79c4JUb5GPvuGCiBT4");
const pda = (seed: string) => PublicKey.findProgramAddressSync([Buffer.from(seed)], PROGRAM)[0];
const u64 = (n: bigint) => { const b = Buffer.alloc(8); b.writeBigUInt64LE(n); return b; };
const u16 = (n: number) => { const b = Buffer.alloc(2); b.writeUInt16LE(n); return b; };

async function main() {
  const { kp, connection } = keeperClient();
  const config = pda("config");
  if (await connection.getAccountInfo(config)) return console.log("already initialised:", config.toBase58());
  const data = Buffer.concat([
    createHash("sha256").update("global:initialize").digest().subarray(0, 8),
    kp.publicKey.toBuffer(), // keeper
    kp.publicKey.toBuffer(), // attestor
    kp.publicKey.toBuffer(), // treasury
    u16(2_500), // load, basis points
    u64(5_000_000_000n), // largest lock: $5,000
    u64(1_000_000_000n), // total exposure: $1,000
  ]);
  const key = (pubkey: PublicKey, isWritable = false, isSigner = false) => ({ pubkey, isWritable, isSigner });
  const ix = new TransactionInstruction({
    programId: PROGRAM,
    data,
    keys: [
      key(kp.publicKey, true, true), key(config, true), key(pda("vault"), true), key(pda("vault_authority")), key(USDC_MINT),
      key(pda("vault_usdc"), true), key(pda("lp_mint"), true), key(TOKEN_PROGRAM_ID), key(SystemProgram.programId),
    ],
  });
  console.log("initialize:", await sendAndConfirmTransaction(connection, new Transaction().add(ix), [kp]));
  console.log("config:", config.toBase58());
}
main().catch((e) => (console.error(String((e as Error).message).slice(0, 600)), process.exit(1)));
