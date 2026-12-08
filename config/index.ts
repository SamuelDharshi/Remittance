// Central config (PRD §12). Devnet / play money only. Throws at startup if the RPC isn't devnet.

const rpcUrl = process.env.NEXT_PUBLIC_RPC_URL ?? "https://api.devnet.solana.com";

export function assertDevnet(url: string = rpcUrl): void {
  if (!/devnet/i.test(url)) {
    throw new Error(`Refusing to run: RPC URL "${url}" is not devnet. The pm-AMM program id is the same on mainnet with real USDC — this repo must never touch it.`);
  }
}

export const CONFIG = {
  rpcUrl,
  pmAmmProgramId: "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y",
  usdcMint: "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ", // devnet mUSDC, 6 dp
  faucetUrl: "https://pm-amm-devnet.vercel.app/api/faucet",
  hermesUrl: process.env.HERMES_URL ?? "https://hermes.pyth.network",
  loadBps: 2500,
  maxPremiumPct: 0.15,
  maxConfPct: 0.005,
  maxLagSecs: 120,
  maxJumpPct: 0.1,
  quoteTtlSecs: 30,
  // buy tx
  computeUnitLimit: 1_400_000,
  slippage: 0.01,
  // keeper
  seedBudgetUsdc: 100, // per product
  minSeedPerRung: 2, // UNVERIFIED lower bound for depositUsdc — see docs/VERIFIED.md
  demoTenorSecs: 4 * 3600, // the 2–6h product (§0, §16) so a judge sees a real settled payout
  // risk (§9.4), as fractions of NAV
  limits: {
    maxNotionalPerLock: 5_000,
    corridorFreeFloat: 0.25,
    corridorManaged: 0.1,
    global: 0.6,
    perExpiry: 0.2,
    new24h: 0.15,
  },
} as const;

assertDevnet();
