// Product record (PRD §7.1), ladder planning, and the file-backed store (Phase A: data/*.json).

import fs from "node:fs";
import path from "node:path";
import { CONFIG } from "@/config";
import type { Corridor } from "@/config/corridors";
import { capFor, closesAtFor, convexRungs, priceLadder, rungCountFor, seedBpsFor, seedDeposits, sigmaFor, yearsFromSecs } from "./pricing";
import type { Observation } from "./sources/types";

export type ProductRung = {
  index: number;
  strike: number;
  rungNotionalPerUnit: number; // per $1 of notional — one product serves any size
  market: string; // pm-AMM market PDA
  marketId: number;
  yesMint: string;
  noMint: string;
  seededPriceBps: number;
  fairDigitalAtCreation: number;
  seedUsdc: number;
};

export type ResolutionEntry = { rung: number; obs: Observation; side: "yes" | "no"; tx: string };

export type LockProduct = {
  id: string; // "usdmxn-14d-2026-12-08"
  corridorId: string;
  label: string;
  tenorDays: number; // fractional for the demo tenor
  expiryTs: number;
  createdTs: number;
  spotAtCreation: number;
  forwardAtCreation: number;
  spotObservation: Observation;
  sigma: number;
  rateDiff: number;
  cap: number;
  demo?: boolean;
  rungs: ProductRung[];
  status: "open" | "closed" | "expired" | "resolved";
  closesAt: number;
  settlement?: Observation;
  resolutionLog?: ResolutionEntry[];
};

export type RungPlan = { index: number; strike: number; rungNotionalPerUnit: number; fairDigital: number; seedBps: number; seedUsdc: number };
export type ProductPlan = { cap: number; n: number; sigma: number; forward: number; closesAt: number; rungs: RungPlan[] };

/** Pure planning step of the keeper (§7.2): everything except the on-chain calls. */
export function planProduct(c: Corridor, spot: number, tenorSecs: number, nowTs: number, seedBudgetUsdc: number = CONFIG.seedBudgetUsdc, minPerRung: number = CONFIG.minSeedPerRung): ProductPlan {
  const T = yearsFromSecs(tenorSecs);
  const sigma = sigmaFor(c.sigma, c.managed);
  const cap = capFor({ sigma: c.sigma, T, managed: c.managed });
  const n = rungCountFor(cap);
  const priced = priceLadder({ S: spot, rateDiff: c.rateDiff, sigma, T, notional: 1, cap, n });
  const fairs = priced.rungs.map((r) => r.digital);
  const deposits = seedDeposits(fairs, seedBudgetUsdc, minPerRung);
  const specs = convexRungs(spot, cap, n);
  const expiryTs = nowTs + tenorSecs;
  return {
    cap,
    n,
    sigma,
    forward: priced.F,
    closesAt: closesAtFor(expiryTs, tenorSecs, tenorSecs < 86_400 ? Math.max(900, tenorSecs * 0.1) : 86_400),
    rungs: specs.map((s, i) => ({ index: i, strike: s.strike, rungNotionalPerUnit: s.rungNotionalPerUnit, fairDigital: fairs[i], seedBps: seedBpsFor(fairs[i]), seedUsdc: deposits[i] })),
  };
}

export function productId(corridorId: string, tenorSecs: number, nowTs: number): string {
  const d = new Date(nowTs * 1000).toISOString().slice(0, 10);
  const days = tenorSecs / 86_400;
  const tag = days >= 1 ? `${Math.round(days)}d` : `${Math.round(tenorSecs / 3600)}h`;
  return `${corridorId}-${tag}-${d}${tenorSecs < 86_400 ? `-${nowTs}` : ""}`;
}

export { statusAt, isSellable } from "./status";

// ───────────────────────── file store ─────────────────────────

const DATA = path.join(process.cwd(), "data");
const file = (name: string) => path.join(DATA, name);

function readJson<T>(name: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(file(name), "utf8")) as T;
  } catch {
    return fallback;
  }
}
function writeJson(name: string, v: unknown): void {
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(file(name), JSON.stringify(v, null, 2));
}

export const loadProducts = (): LockProduct[] => readJson<LockProduct[]>("products.json", []);
export const saveProducts = (ps: LockProduct[]): void => writeJson("products.json", ps);
export const getProduct = (id: string): LockProduct | undefined => loadProducts().find((p) => p.id === id);

export type ResolutionLogEntry = { ts: number; productId: string; corridorId: string; accepted: boolean; reason?: string; obs?: Observation; txs?: string[] };
export const loadResolutionLog = (): ResolutionLogEntry[] => readJson<ResolutionLogEntry[]>("resolution-log.json", []);
export const appendResolutionLog = (e: ResolutionLogEntry): void => writeJson("resolution-log.json", [...loadResolutionLog(), e]);

export type TeamWallets = { wallets: string[] };
export const loadTeamWallets = (): string[] => readJson<TeamWallets>("team-wallets.json", { wallets: [] }).wallets;

export type StatsFile = { updatedAt: number; [k: string]: unknown };
export const loadStatsFile = (): StatsFile | null => readJson<StatsFile | null>("stats.json", null);
export const saveStatsFile = (s: StatsFile): void => writeJson("stats.json", s);
