// Remittance pricing engine (PRD §4). Pure functions: no network, no chain, no randomness.
//
// One direction only (§4.1): the sender is exposed to the foreign currency STRENGTHENING,
// i.e. fewer quote-currency units per USD. There is no "up" side in this product.
//
//   S  = spot, quote currency per 1 USD
//   F  = forward (covered-interest parity), what the digitals are PRICED off
//   K  = strike, set off SPOT because that's the number the user sees
//   T  = years to expiry

export const DAYS_PER_YEAR = 365;
export const SECONDS_PER_YEAR = 31_536_000;
export const DEFAULT_LOAD_BPS = 2500; // §4.5: 15% risk + 5% operating + 5% adverse selection
export const PM_AMM_FEE = 0.02; // 2% on the USDC leg of every pm-AMM swap

// ───────────────────────── normal distribution ─────────────────────────

/**
 * erf to ~1e-15. The PRD suggests Abramowitz–Stegun 7.1.26 (1.5e-7 error); across a $500 ladder
 * that still passes the 1e-6 digital tolerance, but an exact Φ keeps `dig_down === 1 − Φ(d2)`
 * clean and removes a class of "off by a cent" disputes, so we use a series + continued fraction.
 * |x| < 3 → Maclaurin series. Otherwise → erfc continued fraction (Lentz).
 */
export function erf(x: number): number {
  const ax = Math.abs(x);
  if (ax < 3) {
    let sum = 0,
      term = x,
      n = 0;
    while (Math.abs(term) > 1e-17 * Math.max(1, Math.abs(sum)) && n < 300) {
      sum += term / (2 * n + 1);
      n++;
      term *= (-x * x) / n;
    }
    return (2 / Math.sqrt(Math.PI)) * sum;
  }
  const z = ax;
  let f = z,
    C = z,
    D = 0;
  for (let i = 1; i < 200; i++) {
    const a = i / 2;
    D = z + a * D;
    D = D === 0 ? 1e-300 : D;
    D = 1 / D;
    C = z + a / C;
    C = C === 0 ? 1e-300 : C;
    const delta = C * D;
    f *= delta;
    if (Math.abs(delta - 1) < 1e-16) break;
  }
  const erfc = Math.exp(-z * z) / Math.sqrt(Math.PI) / f;
  return x < 0 ? erfc - 1 : 1 - erfc;
}

/** Standard normal CDF. */
export function Phi(x: number): number {
  return 0.5 * (1 + erf(x / Math.SQRT2));
}

// ───────────────────────── time ─────────────────────────

export const yearsFromDays = (days: number): number => days / DAYS_PER_YEAR;
export const yearsFromSecs = (secs: number): number => secs / SECONDS_PER_YEAR;

// ───────────────────────── digital + forward (§4.2, §4.4) ─────────────────────────

/** d2 of Black–Scholes, evaluated at the forward F. */
export function d2(F: number, K: number, sigma: number, T: number): number {
  return (Math.log(F / K) - 0.5 * sigma * sigma * T) / (sigma * Math.sqrt(T));
}

/** P(S_T < K), priced off the forward. `T <= 0` collapses to the indicator. */
export function digDown(F: number, K: number, sigma: number, T: number): number {
  if (T <= 0) return F < K ? 1 : 0;
  return Phi(-d2(F, K, sigma, T));
}

/**
 * Covered-interest parity, simple form (§4.4):  F = S · (1 + (r_quote − r_usd) · T).
 * High-rate currencies trade at a forward discount, so F sits above S and a lock struck below
 * spot is further out of the money. Ignoring this overprices the best corridors into unsellable.
 */
export function forward(S: number, rateDiff: number, T: number): number {
  return S * (1 + rateDiff * T);
}

// ───────────────────────── cap rule (§3.1, §3.4) ─────────────────────────

export type CapInput = { sigma: number; T: number; managed: boolean };

export const MANAGED_VOL_FLOOR = 0.15;
export const MANAGED_CAP_FLOOR = 0.2;
export const MANAGED_MAX_TENOR_DAYS = 30;

/** σ actually used: managed corridors never price below the vol floor (§3.4). */
export function sigmaFor(sigma: number, managed: boolean): number {
  return managed ? Math.max(sigma, MANAGED_VOL_FLOOR) : sigma;
}

/**
 * cap = 3·σ·√T rounded UP to a whole percent; managed corridors take max(3σ√T, 20%).
 * Returned as a decimal (0.08 = 8%).
 */
export function capFor({ sigma, T, managed }: CapInput): number {
  const raw = 3 * sigmaFor(sigma, managed) * Math.sqrt(T);
  const rounded = Math.ceil(raw * 100 - 1e-9) / 100;
  return managed ? Math.max(rounded, MANAGED_CAP_FLOOR) : rounded;
}

/** 5 rungs above a 5% cap, otherwise 4. */
export const rungCountFor = (cap: number): number => (cap > 0.05 + 1e-12 ? 5 : 4);

// ───────────────────────── convex ladder (§4.3) ─────────────────────────

/** Fraction of today's USD cost lost if the rate falls by fraction x:  1/(1−x) − 1. Convex. */
export const lossFraction = (x: number): number => 1 / (1 - x) - 1;

/** True USD loss on a lock of `notional` USD if the rate falls by x. */
export const trueLoss = (notional: number, x: number): number => notional * lossFraction(x);

export type RungSpec = {
  index: number;
  lo: number; // fraction fallen at the top of the band
  hi: number; // fraction fallen at the bottom of the band
  strike: number; // S · (1 − (lo+hi)/2), off SPOT
  rungNotionalPerUnit: number; // per $1 of notional
};

/**
 * Size each rung to the INCREMENTAL true loss across its band, not uniformly (§4.3).
 * Uniform rungs under-pay by ~17% at the cap on a 17% naira lock. Rung notionals increase outward;
 * their sum equals lossFraction(cap) exactly (telescoping), which closes the gap at the cap to zero.
 */
export function convexRungs(S: number, cap: number, n: number): RungSpec[] {
  const step = cap / n;
  return Array.from({ length: n }, (_, i) => {
    const lo = step * i;
    const hi = step * (i + 1);
    return {
      index: i,
      lo,
      hi,
      strike: S * (1 - (lo + hi) / 2),
      rungNotionalPerUnit: lossFraction(hi) - lossFraction(lo),
    };
  });
}

// ───────────────────────── premium (§4.5) ─────────────────────────

export type LadderInput = {
  S: number;
  rateDiff: number;
  sigma: number; // already floored if managed — use sigmaFor()
  T: number; // years
  notional: number; // USD
  cap: number;
  n: number;
  loadBps?: number;
};

export type PricedRung = RungSpec & {
  rungNotional: number; // USD for this notional
  digital: number; // fair P(S_T < K)
  cost: number; // rungNotional · digital
};

export type Ladder = {
  S: number;
  F: number;
  rungs: PricedRung[];
  fair: number;
  loaded: number;
  premium: number; // quoted: fair · (1+load) · (1+fee)
  premiumPct: number;
  loadBps: number;
  maxPayout: number; // = trueLoss(notional, cap)
};

export function priceLadder(inp: LadderInput): Ladder {
  const loadBps = inp.loadBps ?? DEFAULT_LOAD_BPS;
  if (loadBps < DEFAULT_LOAD_BPS) throw new Error(`load ${loadBps}bps is below the ${DEFAULT_LOAD_BPS}bps floor`);
  if (!(inp.S > 0) || !(inp.sigma > 0) || !(inp.T > 0) || !(inp.notional > 0)) throw new Error("bad ladder input");
  const F = forward(inp.S, inp.rateDiff, inp.T);
  const rungs: PricedRung[] = convexRungs(inp.S, inp.cap, inp.n).map((r) => {
    const rungNotional = r.rungNotionalPerUnit * inp.notional;
    const digital = digDown(F, r.strike, inp.sigma, inp.T);
    return { ...r, rungNotional, digital, cost: rungNotional * digital };
  });
  const fair = rungs.reduce((a, r) => a + r.cost, 0);
  const loaded = fair * (1 + loadBps / 10_000);
  const premium = loaded * (1 + PM_AMM_FEE);
  return {
    S: inp.S,
    F,
    rungs,
    fair,
    loaded,
    premium,
    premiumPct: premium / inp.notional,
    loadBps,
    maxPayout: trueLoss(inp.notional, inp.cap),
  };
}

// ───────────────────────── payout + settlement (§4.6) ─────────────────────────

/**
 * THE comparison. One flipped operator inverts every payout in the system, so it lives here,
 * named, and is tested in isolation.   S_T < strike → the rung pays → "yes".
 */
export function settlementSide(settle: number, strike: number): "yes" | "no" {
  return settle < strike ? "yes" : "no";
}

export function rungsPaid(settle: number, strikes: number[]): number[] {
  return strikes.map((k, i) => (settlementSide(settle, k) === "yes" ? i : -1)).filter((i) => i >= 0);
}

/** USD paid for a lock of `notional` given the settlement print. */
export function payoutFor(settle: number, rungs: Pick<RungSpec, "strike" | "rungNotionalPerUnit">[], notional: number): number {
  return rungs.reduce((a, r) => a + (settlementSide(settle, r.strike) === "yes" ? r.rungNotionalPerUnit * notional : 0), 0);
}

export type PayoutRow = { fallPct: number; payout: number; trueLoss: number; gap: number };

/** The §4.8 disclosure table for the buy screen. `gap = payout − trueLoss`. */
export function payoutTable(S: number, rungs: Pick<RungSpec, "strike" | "rungNotionalPerUnit">[], notional: number, cap: number): PayoutRow[] {
  const falls = [0.1, 0.25, 0.5, 0.75, 1, 1.4].map((k) => Math.min(cap * k, 0.95)); // the §4.8 rows
  return falls.map((x) => {
    const payout = payoutFor(S * (1 - x), rungs, notional);
    const loss = trueLoss(notional, x);
    return { fallPct: x, payout, trueLoss: loss, gap: payout - loss };
  });
}

// ───────────────────────── volatility (§4.7) ─────────────────────────

/** σ_used = max(σ_realised · 1.1, floor). Needs ≥ 3 prices, otherwise just the floor. */
export function realisedVol(prices: number[], periodsPerYear: number, floor: number): number {
  if (prices.length < 3) return floor;
  const r = prices.slice(1).map((p, i) => Math.log(p / prices[i]));
  const m = r.reduce((a, b) => a + b, 0) / r.length;
  const v = r.reduce((a, b) => a + (b - m) ** 2, 0) / (r.length - 1);
  return Math.max(floor, Math.sqrt(v * periodsPerYear) * 1.1);
}

// ───────────────────────── pm-AMM seeding helpers (§7.2) ─────────────────────────

export const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

/** pm-AMM `initialPriceBps` must lie in [100, 9900] — far rungs price under 1% and are clamped. */
export const clampSeedBps = (bps: number): number => clamp(Math.round(bps), 100, 9900);

/** Seed price for a rung: fair · (1 + load), in bps, clamped. */
export const seedBpsFor = (fairDigital: number, loadBps = DEFAULT_LOAD_BPS): number => clampSeedBps(fairDigital * (1 + loadBps / 10_000) * 10_000);

/** Split a seed budget across rungs proportional to fair value, so capital isn't stranded on rungs that never trade. */
export function seedDeposits(fairs: number[], budgetUsdc: number, minPerRung: number): number[] {
  const total = fairs.reduce((a, b) => a + b, 0);
  if (total <= 0) return fairs.map(() => minPerRung);
  return fairs.map((f) => Math.max(minPerRung, (budgetUsdc * f) / total));
}

/** Product sales cutoff (§7.4): expiry − max(1 day, 10% of tenor). */
export function closesAtFor(expiryTs: number, tenorSecs: number, minLeadSecs = 86_400): number {
  return Math.floor(expiryTs - Math.max(minLeadSecs, tenorSecs * 0.1));
}

/** Premium as a % of notional for a corridor, convenient for the regression table. */
export function corridorPremiumPct(c: { sigma: number; rateDiff: number; managed: boolean }, days: number, loadBps = DEFAULT_LOAD_BPS): number {
  const T = yearsFromDays(days);
  const sigma = sigmaFor(c.sigma, c.managed);
  const cap = capFor({ sigma: c.sigma, T, managed: c.managed });
  const n = rungCountFor(cap);
  return priceLadder({ S: 1, rateDiff: c.rateDiff, sigma, T, notional: 1, cap, n, loadBps }).premiumPct;
}
