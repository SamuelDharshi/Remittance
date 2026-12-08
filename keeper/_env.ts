// Shared keeper bootstrap. DEVNET ONLY: throws if the RPC isn't devnet, and the hot key lives in a gitignored file.
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { Keypair } from "@solana/web3.js";
import { AnchorProvider, Wallet } from "@anchor-lang/core";
import bs58 from "bs58";
import { PmAmmClient } from "@pm-amm/sdk";
import { assertDevnet, CONFIG } from "@/config";
import { newConnection, PROGRAM_ID, USDC_MINT } from "@/lib/pmamm";

assertDevnet();

const KEY_FILE = path.join(__dirname, ".keypair.json");

export function loadKeeper(): Keypair {
  if (process.env.KEEPER_SECRET_KEY) return Keypair.fromSecretKey(bs58.decode(process.env.KEEPER_SECRET_KEY));
  if (fs.existsSync(KEY_FILE)) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(KEY_FILE, "utf8"))));
  const kp = Keypair.generate();
  fs.writeFileSync(KEY_FILE, JSON.stringify(Array.from(kp.secretKey)));
  console.log(`generated a new DEVNET keeper key → ${KEY_FILE} (gitignored). Fund it: npm run keeper:whoami -- fund`);
  return kp;
}

export function keeperClient(kp = loadKeeper()) {
  const connection = newConnection();
  const provider = new AnchorProvider(connection, new Wallet(kp), { commitment: "confirmed" });
  const client = PmAmmClient.fromProvider(provider, PROGRAM_ID, USDC_MINT);
  return { kp, connection, provider, client };
}

export const nowSecs = (): number => Math.floor(Date.now() / 1000);
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export { CONFIG };
