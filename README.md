<p align="center">
  <img src="docs/img/logo.svg" alt="Remittance" width="320" />
</p>

<h3 align="center">Rates move. Home shouldn't pay.</h3>

<p align="center">
  <a href="https://remittance-mocha.vercel.app"><b>Live site</b></a> ·
  <a href="FEEDBACK.md"><b>pm-AMM feedback and fix</b></a>
</p>

<p align="center">
  Lock today's exchange rate for money you are about to send home.<br/>
  If the rate moves against you, Remittance pays the shortfall in steps, up to a cap.<br/>
  Built on <b>Solana devnet</b> with <b>pm-AMM</b>.
</p>

<p align="center">
  <img src="docs/img/landing.png" alt="Remittance landing page" width="100%" />
</p>

> Runs on **Solana devnet**. Not insurance. Remittance does not move money.

---

## Contents
- [Overview](#overview)
- [The problem](#the-problem)
- [The idea](#the-idea)
- [How the app flows](#how-the-app-flows)
- [Sequence diagram](#sequence-diagram)
- [How a lock is built](#how-a-lock-is-built)
- [How settlement works](#how-settlement-works)
- [The contracts](#the-contracts)
- [Core code](#core-code)
- [Using the app](#using-the-app)
- [Screens](#screens)
- [Flight fare locks](#flight-fare-locks)
- [Why pm-AMM](#why-pm-amm)
- [A pm-AMM bug we found and fixed](#a-pm-amm-bug-we-found-and-fixed)
- [How it could earn](#how-it-could-earn)
- [On-chain evidence](#on-chain-evidence)
- [Architecture](#architecture)
- [API](#api)
- [Risk rules](#risk-rules)
- [Tech stack](#tech-stack)
- [Run it yourself](#run-it-yourself)
- [What was built when](#what-was-built-when)

---

## Overview

A **remittance** is money sent home, usually by someone working abroad. Remittance, the project, protects the amount that arrives during the days between deciding to send and actually sending.

| | |
|---|---|
| **What you enter** | The amount your family must receive |
| **What you pay** | One small fee, in USDC |
| **What you get** | A payout in steps if the exchange rate moves against you, up to a cap |
| **What you keep doing** | Sending money with whoever you already use |
| **Where it runs** | Solana devnet, on the deployed pm-AMM program |
| **Wallets** | Your own Phantom or Solflare. The site never holds your keys |

**Who it is for:** workers and students who send fixed amounts home, such as rent, school fees or family support, and cannot send the moment they decide to.

---

## The problem

You decide to send money home on one day. You get paid, and actually send it, on another.

```
   TODAY                                          PAYDAY (the 20th)
     │                                                  │
     │  "₹85,000 must reach my mother"                  │
     │                                                  │
     ▼                                                  ▼
  costs $966  ───────── the rate moves ───────────►  costs ?????
                  (and nobody holds it for you)
```

- Free rate locks last hours, not weeks, and often skip the most volatile currencies.
- Forward contracts exist, but through brokers, for large amounts such as property purchases.
- So the window between *deciding* to send and *sending* is unprotected for ordinary senders.

## The idea

Type the one number that matters: **the amount that must arrive**. Pay a small fee. If it gets more expensive to deliver that amount, you are paid the difference, in steps, up to a cap.

```
  ┌──────────────────┐     ┌──────────────────┐     ┌──────────────────┐
  │   1. TYPE IT     │     │   2. LOCK IT     │     │   3. SEND AS     │
  │                  │     │                  │     │      USUAL       │
  │  ₹85,000 must    │ ──► │  pay a small fee │ ──► │  use whoever you │
  │  arrive          │     │  once            │     │  already use     │
  └──────────────────┘     └──────────────────┘     └──────────────────┘
                                                              │
                            rate moved against you? ──────────┤
                              YES ──► we pay the shortfall    │
                              NO  ──► you lose only the fee ◄─┘
```

The figures above are an illustration of the idea, not a live quote.

**What it is not:** it does not send your money, it is not insurance, and the fee is the most you can lose.

## How the app flows

```
                          ┌───────────────────────┐
                          │     LANDING  (/)      │
                          │  problem · solution   │
                          │  3D harbour · slider  │
                          └──────┬─────────┬──────┘
                   "Open market" │         │ "Explore the world"
                                 ▼         ▼
              ┌────────────────────┐     ┌────────────────────────┐
              │  MARKET  (/market) │     │   WORLD  (/world)      │
              │  one card per      │     │   13 islands, walk and │
              │  currency          │     │   fly between them     │
              └─────────┬──────────┘     └───────────┬────────────┘
                        │      pick an open lock     │
                        └─────────────┬──────────────┘
                                      ▼
                          ┌───────────────────────┐
                          │  LOCK (/lock/[id])    │
                          │  amount that arrives  │
                          │  live quote + steps   │
                          │  [ Guarantee for $x ] │
                          └───────────┬───────────┘
                                      │ your wallet signs
                                      ▼
                          ┌───────────────────────┐
                          │  MY LOCKS             │
                          │  countdown · payout   │
                          │  [Claim]  [Unlock]    │
                          └───────────────────────┘
```

## Sequence diagram

```mermaid
sequenceDiagram
    actor U as You
    participant W as Web app
    participant K as Keeper
    participant P as pm-AMM (devnet)
    participant R as Rate source

    K->>R: read today's rate
    K->>P: create and seed one market per step
    U->>W: "this amount must arrive"
    W->>R: read live rate
    W->>P: simulate the swaps (exact price)
    W-->>U: fee, payout table, disclosures
    U->>W: connect your wallet and confirm
    W->>P: buy YES on each step (you approve one transaction per step)
    Note over U,P: time passes until expiry
    K->>R: read settlement rate
    K->>K: guards: confidence, staleness, jump
    K->>P: resolve each market YES or NO
    U->>P: claim winning steps
    P-->>U: shortfall paid in USDC
```

## How a lock is built

A lock is a ladder of small yes/no markets sitting below today's rate. Each asks: *"will the rate end below this level?"*

```
 rate (foreign units per $1)

 18.50  ═══════════════════════════  today's rate
 18.35  ─── step 1 ───  pays $ 8.13   ▲
 18.06  ─── step 2 ───  pays $ 8.40   │  each step is sized to the
 17.76  ─── step 3 ───  pays $ 8.68   │  EXTRA cost across its band,
 17.46  ─── step 4 ───  pays $ 8.98   │  so steps grow as you go down
 17.17  ─── step 5 ───  pays $ 9.29   ▼
 17.02  ┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄  cap (8%): nothing beyond is covered
```
*Example: $500 to Mexican pesos, 14 days.*

What you are paid compared with what it actually costs you:

```
 rate falls   we pay    extra cost    difference
   0.8%       $ 0.00      $ 4.03       -$ 4.03   ◄ small moves can pay nothing
   2.0%       $ 8.13      $10.20       -$ 2.07
   4.0%       $16.53      $20.83       -$ 4.30
   6.0%       $34.19      $31.91       +$ 2.27
   8.0% cap   $43.48      $43.48        $ 0.00   ◄ exact at the cap
  11.2%       $43.48      $63.06       -$19.58   ◄ stops at the cap
```

Pricing (`lib/pricing.ts`):

```
  spot S ──► forward F = S × (1 + rate gap × T)
                │
                ▼
     chance of ending below each level  ×  that step's size
                │
                ▼
      fair value  ×  1.25 load  ×  1.02 pm-AMM fee  =  model price
```

The price you actually pay comes from the live pool, found by simulating the swap.

## How settlement works

```
   expiry
     │
     ▼
  read rate ──► confidence too wide? ───┐
             ─► published too late?  ───┼──► REJECT, log the reason, retry
             ─► jumped over 10%?     ───┘
             │
             ▼ accepted
   for every step:   rate < step level ?  ──► YES (pays)
                                          └─► NO  (pays nothing)
             │
             ▼
   public log (/api/resolution-log)
```

The keeper, our operator script, decides resolution, and every price it accepts or rejects is logged.

## The contracts

| Program | Role | Status |
|---|---|---|
| **pm-AMM** [`GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`](https://explorer.solana.com/address/GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y?cluster=devnet) | Holds every yes/no market the app trades | **Deployed on devnet** (not written by us). The app runs on this |
| **rate_lock** [`EuAVe3pYgSMQj3tHzWL6MpB5aD79c4JUb5GPvuGCiBT4`](https://explorer.solana.com/address/EuAVe3pYgSMQj3tHzWL6MpB5aD79c4JUb5GPvuGCiBT4?cluster=devnet), source in [`programs/rate_lock/`](programs/rate_lock) | Our Anchor design: positions, exposure caps, attestations, LP vault | **Deployed and initialised on devnet.** The web app does not call it yet |

USDC mint used on devnet: `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ`

On 9 December 2026: [deploy transaction](https://explorer.solana.com/tx/5XcqqoeqBVA3ar4zfUsZDwYxA6qTbKEsNLynQ8wTTrL4S5B6BYuL2m9DYkaKQ9zgKCL62p9CpeFkFwHVAe84rgW1?cluster=devnet), [initialize transaction](https://explorer.solana.com/tx/4g81wMZHdUKiq15dw44KBVnxo9rtXbiL6NcrhYgprPzqVmtu7mpHxpYhBoMXmcvrAUikFTiNA1s98qGaUF1V1p4?cluster=devnet). Only `initialize` has been run so far.

### rate_lock instructions

| Group | Instructions |
|---|---|
| Admin | `initialize`, `upsert_corridor`, `set_paused`, `create_product`, `attach_rung` |
| Buyer | `buy_lock`, `buy_rung`, `unlock_rung`, `unlock`, `claim_rung`, `claim_lock`, `release_position` |
| Settlement | `submit_attestation`, `dispute_attestation`, `resolve_dispute`, `resolve_product` |
| Vault | `seed_rung`, `deposit_lp`, `withdraw_lp`, `accrue_all` |

Buying, claiming and unlocking are one transaction per step, because one pm-AMM swap measured about 600k to 750k compute units on devnet.

### Accounts

```rust
#[account]
pub struct LockProduct {
    pub corridor_id: [u8; 16],
    pub expiry_ts: i64,
    pub closes_at: i64,
    pub spot_at_creation: u64,
    pub cap_bps: u16,
    pub rung_count: u8,
    pub rung_markets: [Pubkey; MAX_RUNGS],        // one pm-AMM market per step
    pub rung_strikes: [u64; MAX_RUNGS],
    pub rung_notional_per_unit: [u64; MAX_RUNGS],
    pub status: ProductStatus,
    pub settlement_price: u64,
    pub total_notional_sold: u64,
    pub bump: u8,
}
```

### The payout rule

```rust
/// A rung pays when the settlement price is strictly below its strike.
pub fn rung_pays(settlement_price: u64, strike: u64) -> bool {
    settlement_price < strike
}

pub fn confidence_ok(price: u64, conf: u64) -> bool {
    price > 0 && (conf as u128) * 10_000 <= (price as u128) * MAX_CONF_BPS  // 0.5%
}

pub fn jump_ok(price: u64, reference: u64) -> bool {
    (price.abs_diff(reference) as u128) * 10_000 <= (reference as u128) * MAX_JUMP_BPS  // 10%
}
```

### Exposure caps when a lock is opened

Excerpt from `buy_lock_handler`:

```rust
// exposure = the most this lock can pay
let mut exposure = 0u64;
for i in 0..product.rung_count as usize {
    let rung = math::mul_div(notional, product.rung_notional_per_unit[i], math::ONE as u64)?;
    exposure = exposure.checked_add(rung).ok_or(LockError::MathOverflow)?;
}
corridor.current_exposure = corridor.current_exposure.checked_add(exposure).ok_or(LockError::MathOverflow)?;
require!(corridor.current_exposure <= corridor.max_corridor_exposure, LockError::CorridorExposureCapReached);
vault.outstanding_exposure = vault.outstanding_exposure.checked_add(exposure).ok_or(LockError::MathOverflow)?;
require!(vault.outstanding_exposure <= config.max_total_exposure, LockError::GlobalExposureCapReached);
```

### Calling pm-AMM from the program

The position account owns the tokens, so it signs the swap (excerpt):

```rust
let seeds: &[&[u8]] = &[b"position", a.position.product.as_ref(), a.position.owner.as_ref(), &nonce, &bump];
pm_amm::cpi::swap(
    CpiContext::new_with_signer(a.pm_amm_program.key(), accounts, &[seeds]),
    direction,
    amount_in,
    min_out,
)
```

Check the source with `cargo +stable check` and `cargo +stable test` inside `programs/rate_lock`, and build it with `cargo-build-sbf`.

## Core code

These snippets are what the running app uses.

**Building the ladder** (`lib/pricing.ts`). Each step is sized to the extra loss across its band:

```ts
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

export function forward(S: number, rateDiff: number, T: number): number {
  return S * (1 + rateDiff * T);
}
```

**The one comparison that decides every payout:**

```ts
export function settlementSide(settle: number, strike: number): "yes" | "no" {
  return settle < strike ? "yes" : "no";
}
```

**Refusing a bad price** (`lib/sources/guards.ts`, excerpt):

```ts
if (obs.conf / obs.price > maxConf) return { ok: false, reason: `confidence too wide` };
if (o.expiryTs !== undefined && Math.abs(obs.publishTime - o.expiryTs) > maxLag) {
  return { ok: false, reason: `stale/early print` };
}
if (o.prevPrice !== undefined && o.prevPrice > 0 && !o.corroborated) {
  const jump = Math.abs(obs.price - o.prevPrice) / o.prevPrice;
  if (jump > maxJump) return { ok: false, reason: `jump without corroboration` };
}
```

**Buying, one simulated and signed transaction per step** (`lib/pmamm.ts`, excerpt):

```ts
for (const ixs of chunks) {
  const tx = new Transaction().add(...ixs);
  tx.feePayer = signer;
  tx.recentBlockhash = (await provider.connection.getLatestBlockhash()).blockhash;
  const sim = await provider.connection.simulateTransaction(tx);
  if (sim.value.err) throw new Error(`simulation failed`);
  signatures.push(await provider.sendAndConfirm(tx, []));
  onProgress?.(signatures.length, chunks.length);
}
```

**Our pm-AMM accrual correction** (`lib/pmamm.ts`):

```ts
export function accrueReserves(reserveYes: number, reserveNo: number, endTs: number, lastAccrualTs: number, nowSecs: number) {
  const then = endTs - lastAccrualTs;
  const k = lastAccrualTs > 0 && then > 0 ? Math.min(1, Math.sqrt(Math.max(endTs - nowSecs, 0) / then)) : 1;
  return { reserveYes: reserveYes * k, reserveNo: reserveNo * k };
}
```

## Using the app

No sign-up. Connect your own **Phantom or Solflare** wallet on Solana devnet and approve each step; the site never holds your keys. Your wallet needs devnet SOL for fees and devnet USDC to buy. The app asks the pm-AMM faucet for them, but that faucet was offline on 8 December 2026 (`DEPLOYMENT_DISABLED`). A self-hosted copy can use the backup faucet (`/api/faucet`), which sends from the keeper wallet. SOL is also available at https://faucet.solana.com.

1. Press **Connect wallet** (top right), then open **Market** or **World**.
2. Pick a card marked **Open now**.
3. Type the amount your family must receive.
4. Read the fee, the payout table and the disclosures.
5. Press **Guarantee for $x**. You approve each step in your wallet as its own transaction ("Approve 2 of 4").
6. Open **My locks** to watch the countdown and the payout if it settled now.
7. After settlement, press **Claim**. Before sales close you can **Unlock**, which may return less than you paid.

```
 WALLET MENU (top right)
 ┌──────────────────────────────┐
 │  7Q9K…DUTy  ↗ Solscan        │
 │  SOL balance · USDC balance  │
 │  [ Get devnet funds ]        │
 │  [ Disconnect ]              │
 └──────────────────────────────┘
```

**In the 3D world**

| Action | Control |
|---|---|
| Fly to a country | Click it in the Places list |
| Walk | Arrow keys or WASD |
| Open the island's market | `E` |
| Rotate the view | `[` and `]` |
| Zoom | Mouse wheel, or the + and - buttons |
| Night, clouds, whole map | Buttons on the right |

If every card says **Between locks**, no product is open. Create one with the keeper (see below).

## Screens

| Market | Corridors |
|---|---|
| <img src="docs/img/market.png" alt="Market page" /> | <img src="docs/img/corridors.png" alt="Corridors page" /> |

<p align="center"><img src="docs/img/world.png" alt="The 3D island world" width="100%" /></p>

| Path | What you find |
|---|---|
| `/` | Landing page |
| `/world`, `/island` | 3D views |
| `/market`, `/lock/[productId]` | Choose and buy |
| `/positions` | Your locks, claim and unlock |
| `/flights` | Search a fare for any two airports; lock it where a lock is open |
| `/corridors` | Volatility, cap, model premium, settlement source, exposure room |
| `/recurring` | Monthly or four-part plans with calendar export. You confirm every lock |
| `/stats` | Markets, locks, claims, team wallets kept separate |
| `/how-it-works`, `/about` | The mechanism and prior art |
| `/widget` | Embeddable buy flow |
| `/api/v1/*` | Partner API (quotes and reads) |
| `/api/actions/lock/{productId}` | Solana Action |

## Flight fare locks

A second, smaller product on the same pm-AMM mechanics, in the **opposite direction**: it pays when a fare goes **up** (`lib/fare.ts`). The fare is the cheapest one-way economy result for one route and date from Google Flights through SerpApi.

```
  From ─ To ─ Date ─ Travellers ──► Search
                                      │
                 a lock is open? ─────┴───── no lock for this route
                        │                            │
              price + "Lock this fare"        real fare shown only
```

- **Search** shows the current fare for any two airports. Only routes the operator has opened and funded can be locked; the risk limits can pause a listed one.
- It does **not** book a ticket or hold a seat. It pays cash in steps, up to 25%.
- The operator settles it: the same search is run again, signed and archived in `data/attestations/`. Run `npx tsx keeper/flight.ts resolve` after expiry (there is a 12-hour window).
- Needs `SERPAPI_KEY` in `.env`. Create one with `npx tsx keeper/flight.ts create`.
- Volatility (35%) is an assumption. Fare locks count in the same risk limits as currency locks, show under My locks, and are capped at $1,000 each.

## Why pm-AMM

A two-week forward on $500 of pesos is a trade no bank desk will quote and no order book will host. A curve can open that market immediately.

```
  one lock product
        │
        ├── market: "below level 1?"   ◄ pm-AMM pool, seeded by the keeper
        ├── market: "below level 2?"   ◄ pm-AMM pool
        ├── market: "below level 3?"   ◄ pm-AMM pool
        └── market: "below level 4?"   ◄ pm-AMM pool

  buy      = swap USDC → YES on every step
  unlock   = swap YES → USDC
  settle   = keeper resolves each pool
  claim    = winning YES redeems for 1 USDC each
```

pm-AMM liquidity shrinks as expiry nears, which matches a lock whose value fades to zero at expiry.

## A pm-AMM bug we found and fixed

The SDK's off-chain estimate pairs a market's **stored** reserves with **today's** pool depth. On our devnet markets it overstated the tokens received by up to **164%**. One correction factor brought it to within **0.005%** of the program in 14 of 14 comparisons. Details, evidence and a suggested upstream change: [FEEDBACK.md](FEEDBACK.md).

```bash
npx tsx keeper/accrual-check.ts    # read-only, reproduce it
```

## How it could earn

Each price carries a 25% markup on the estimated fair value (15% for risk, 5% operating, 5% against better-informed buyers), and each pool trade carries a 2% fee.

## On-chain evidence

A real lock was bought on devnet on 7 December 2026 (4-hour USD/MXN product). Program: [`GV1FMGHR…N16y`](https://solscan.io/account/GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y?cluster=devnet)

| Step | Market | Buy transaction |
|---|---|---|
| 1 | [FxdspCUA…XQHa](https://solscan.io/account/FxdspCUA3dS4YWun4R9Ki9bEni556ACvzVeCmRf5XQHa?cluster=devnet) | [58eLMUzA…](https://solscan.io/tx/58eLMUzAkSoacMutYAM9CmNijQ2L3dBDHHpjBTwQVNj1oUXGqu7EG9y69KiRfeB7bkavccvbWHrx34i4ZQt6rkBa?cluster=devnet) |
| 2 | [4K3NTjjV…jPre](https://solscan.io/account/4K3NTjjVNSRFPfQxKBDweL2pyL9kUWGhKQV5qniwPjre?cluster=devnet) | [5tkP8GRT…](https://solscan.io/tx/5tkP8GRTu765w8ouSr1cSgZS4Nv9VoAPxTJg7oP2mGxS6Ze5S3c4FANHzL8fF4aisut7QVc4MS8dw85YSJyayqD7?cluster=devnet) |
| 3 | [D3CwZ4wR…4o8x](https://solscan.io/account/D3CwZ4wRJv2FS3oBK1aeMHghhPPnPRVwVButJh9T4o8x?cluster=devnet) | [32mDjn8U…](https://solscan.io/tx/32mDjn8UdfKGAYV8abEGGE6gguRaU4GTRJfaWwPZ8aC4eMhRJM9gWJoWo4HM5REBYe5aWAnEXrJYdUoPkjauCr7v?cluster=devnet) |
| 4 | [Cv3mEUzD…phHG](https://solscan.io/account/Cv3mEUzD8ZjXB4Y8ET63mi7y3JptZaqudNVjzpRzphHG?cluster=devnet) | [HkN1UF9x…](https://solscan.io/tx/HkN1UF9xfvwx1NXNW558NWy5RWrhCyX9mEs5b7sY7jBsBjZ1orTky8C3XGhfUDdw95ZyPy5xJqnpkoDmKRTkfuB?cluster=devnet) |

That buy came from the team's own wallet.

A second 4-hour USD/MXN product was settled on 8 December 2026 at 19.8965 pesos per dollar (Coinbase rates). The peso did not cross any of the four levels, so every step resolved "no" and nothing was owed. The claim step ran for all four.

| Step | Level | Resolve transaction | Claim transaction |
|---|---|---|---|
| 1 | 19.8021 | [XiJ4mqys…](https://solscan.io/tx/XiJ4mqys7rBWmn6Sc8hSJkNxwoaHRQW5fq7peS33UJW5asKffdYwQn9L8R3foQz4me2iks86sPZbjXN4iksgZMd?cluster=devnet) | [3pYzTZ92…](https://solscan.io/tx/3pYzTZ922PJYVvpNCtcsfveVXx5mgFadzdqdvTvBiGEU64YhJb3sSzrQ6WCvv5YrYqQV7BrMMVCnVYQERrEq2MMn?cluster=devnet) |
| 2 | 19.7525 | [3VbNKCXe…](https://solscan.io/tx/3VbNKCXeWmhdkgdFLWkpYHrpjiJG6PNT6FTY6wD6U6D83B5jJ9T8GTdhv573u7kBuQ3555A4eiEAudJCYDeT7ZBK?cluster=devnet) | [5fX6Dhob…](https://solscan.io/tx/5fX6DhoBqcbiHcvuoeLgsvRa6QiepZeFnGBzFvoiU4QMccM7XqhKBq78auS9aabpWyxYe2qu3LRDPn48AU8rM5Cq?cluster=devnet) |
| 3 | 19.7029 | [5YMX7ybZ…](https://solscan.io/tx/5YMX7ybZKUQ6VQhFveJZncFzyFYKH77UNB5zC3HGJRDiHJUXDSjgU6xPrmeCn7XtinTRxDZMqyadkPEzcDxmwGyo?cluster=devnet) | [42LrmTDp…](https://solscan.io/tx/42LrmTDp1iciwrN6FqKjK1WRqcQQANxgmWa8VTQ4cPwN1e5EnMTFcEBrB2bogBLocaVWhoQJeCUeXmYL85vpCUTQ?cluster=devnet) |
| 4 | 19.6534 | [4ZfN5oVd…](https://solscan.io/tx/4ZfN5oVdPBbP7XSp7zCTfgMF3xdLQtQRbec8qvajJ7jZsbW38k5kBR3hkrKj1PJBaLzBa2zWbqMAinJbqWSY1vSX?cluster=devnet) | [4WV2Gkfy…](https://solscan.io/tx/4WV2Gkfyjrz34crMEERjo3ZMvrMZszy43VaXu1LuxV5QEEt55juSwRFNveE6jhXBpuiQvU5gBvvmThWFzuJi9nbD?cluster=devnet) |

### Payout path, 9 December 2026

To exercise a paying settlement, a 10-minute USD/MXN test market was opened with its level set **above** the rate at that moment (20.3165 against 19.918), so this is a test of the mechanism, not of the peso falling. It settled on the Coinbase rate of 19.9335, resolved "yes", and the team buyer, who paid 1.69 USDC, received 2.01 USDC.

| Step | Transaction |
|---|---|
| Buy | [4KXYxeJA…](https://solscan.io/tx/4KXYxeJAJc11E1gS9HnqecYH3ME3EN6n9QRnp7CMAU9sfmwM1U8vAzzQmBNDz6XLMm8Eq67WPXwc5fZGBqafCBki?cluster=devnet) |
| Resolve | [5TgVGjds…](https://solscan.io/tx/5TgVGjdsBoqZjJrAD8M9NGqHxudhWTyDqCb9ZfnoferGy2u2oe8AdZrUyE6zsFrdcuMKp3UpWXaFWW9eF7aQSm6z?cluster=devnet) |
| Claim | [5QZYZoEN…](https://solscan.io/tx/5QZYZoENCZKc7SitxRVcsNWx8t51HhzqrWaPgVoXjTqP94DEPYfakgc6yyYkS8EPfXxDwhwLdErTs6QnZq7sBova?cluster=devnet) |

A Chennai to Dubai fare lock was also bought by the team wallet on the same day, first step: [5NSXGApd…](https://solscan.io/tx/5NSXGApdoTxj53q9wKW8abvNBiUDocnb5mYLyHRUFSzYSn3BcLhPbhRydD3XcjqHMC8gFw1VqunFzifjXAzoMk1X?cluster=devnet).

## Architecture

```
 ┌───────────────────────── browser ──────────────────────────┐
 │  Next.js pages · react-three-fiber · your wallet           │
 └───────────────┬───────────────────────────┬────────────────┘
                 │ /api/*                    │ signed transactions
                 ▼                           ▼
 ┌──────── Next.js server ───────┐   ┌──── Solana devnet ─────┐
 │ quote · risk limits · feed    │──►│ pm-AMM program         │
 │ positions · partner · actions │   │ USDC mint              │
 └───────┬───────────────────────┘   └──────────▲─────────────┘
         │                                      │
         ▼                                      │
 ┌── rate sources ──┐    ┌──────── keeper scripts ───────────┐
 │ Pyth (with key)  │◄───│ create · maintain · resolve       │
 │ Coinbase fallback│    │ attest · index · monitor · demo   │
 └──────────────────┘    └───────────────────────────────────┘
```

| Folder | Contents |
|---|---|
| `app/`, `components/` | Pages, API routes, 3D scenes |
| `lib/` | Pricing, quote, risk, pm-AMM wrapper, rate sources |
| `config/` | Corridors, limits, event calendar |
| `keeper/` | Operator scripts |
| `programs/rate_lock/` | Anchor program (deployed on devnet, not used by the app yet) |
| `tests/` | Unit, adversarial and devnet tests |
| `docs/` | [VERIFIED.md](docs/VERIFIED.md), [RUNBOOKS.md](docs/RUNBOOKS.md) |

## API

| Method and path | What it does |
|---|---|
| `GET /api/products` | Lock products and their steps |
| `GET /api/corridors` | Currencies, caps, volatility and room for new locks |
| `GET /api/price` | Current reference rate |
| `GET /api/quote` | Live quote from the pools |
| `GET /api/positions` | A wallet's locks |
| `GET /api/resolution-log` | Every settlement price accepted or rejected |
| `GET /api/stats` | Markets, locks and claims, team wallets separate |
| `GET /api/flights/search` | Cheapest fare for any two airports and a date |
| `POST /api/flights/quote` | Quote for an open fare lock |
| `/api/v1/quote`, `/api/v1/corridors`, `/api/v1/locks` | Partner API: quotes and reads |
| `/api/actions/lock/{productId}` | Solana Action |

## Risk rules

Checked when we quote, as shares of the capital behind the locks:

| Rule | Value |
|---|---|
| Largest single lock | $5,000 |
| One free-floating currency | 25% |
| One managed currency | 10% |
| All currencies together | 60% |
| One expiry date | 20% |
| New sales in 24 hours | 15% |
| Settlement price confidence band | at most 0.5% |
| Settlement price timing | within 120 seconds of expiry |
| Unexplained price jump | at most 10% |

## Tech stack

| Layer | Used |
|---|---|
| Chain | Solana devnet, pm-AMM, SPL Token |
| Programs | Anchor (Rust), deployed on devnet |
| Web | Next.js 15, React 19, TypeScript, Tailwind CSS 4 |
| 3D and motion | three.js, react-three-fiber, drei, Motion |
| Data | Coinbase reference rates (Pyth with a key), Google Flights through SerpApi |
| Tests | Vitest |
| Hosting | Vercel |

## Run it yourself

Needs Node.js 22.

```bash
npm install
cp .env.example .env
npm run keeper:whoami -- fund     # keeper wallet + devnet funds
npm run keeper:create             # products for enabled corridors
npm run dev                       # http://localhost:3000
```

Each ladder costs about 0.1 SOL to create. Devnet SOL: https://faucet.solana.com

**A lock that settles the same day**

```bash
npm run keeper:demo -- create                 # 4-hour product
npm run keeper:demo -- buy
npm run keeper:resolve -- --watch <productId> # leave running until expiry
npm run keeper:demo -- claim
npm run keeper:index                          # numbers for /stats
npm run keeper:monitor                        # read-only health check
```

**Checks**

```bash
npm test
npm run typecheck
REMITTANCE_DEVNET=1 npm test        # also reads and simulates on devnet
```
`REMITTANCE_DEVNET_WRITE=1` sends devnet transactions from a throwaway wallet.

## What was built when

The visual starting point (the 3D island world and page layout) came from an earlier project of the author's on a different chain. For this hackathon, on 7–9 December 2026, the product was rebuilt on Solana: the pricing engine, price sources and guards, pm-AMM integration, keeper, risk limits, quote and buy flow, wallet connection, flight fare locks and search, the accrual fix, API routes, landing page, the restyled world, and the Anchor program.

**Open-source components:** [pm-AMM SDK](https://github.com/sparkfun-labs/pm-amm) and its wallet kit (`lib/burnerKit.ts`), `@solana/web3.js`, Anchor, Next.js, React, three.js with react-three-fiber, Tailwind CSS, Motion, Zod, TweetNaCl.

## License

MIT. See [LICENSE](LICENSE).
