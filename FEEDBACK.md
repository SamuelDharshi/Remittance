# Feedback for the pm-AMM: off-chain swap estimates ignore accrual

**Component:** `@pm-amm/sdk` 0.2.0, `math.estimateSwapOutput` · **Network:** devnet, program `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` · **Measured:** 8 December 2026

## Summary

A pm-AMM pool shrinks as expiry approaches, but a market account only stores reserves as of its last on-chain update (`lastAccrualTs`). Integrators naturally pass those stored reserves, with the current `L_eff`, to `estimateSwapOutput`. The two belong to different moments, and in our test the estimate of tokens received was **up to 164% too high**. Rolling the reserves forward with one factor made it match the program **to within 0.005%** in all 14 comparisons.

## The problem

- The curve is parameterised by `L_eff = L_0 · √(T − t)`, which falls every second.
- `reserveYes` and `reserveNo` change only when an instruction accrues the market.
- `estimateSwapOutput(reserveYes, reserveNo, lEff, amountIn, side)` takes the values separately and cannot tell that they disagree.
- `llms.txt` warns that the function ignores the 2% fee. We found no warning there or in the SDK README that stored reserves must first be accrued.

## Why it hurts

| Who | Effect |
|---|---|
| Buyers | A screen shows far more tokens than the swap will give. A `minOutput` based on it makes the swap fail |
| Integrators | The only exact answer we had was to simulate the real swap repeatedly until the output matched the target |
| Speed | That search took 6–22 seconds for a 4–5 step quote on the public devnet RPC, with rate-limit errors |
| Prices | `priceFromReserves` on the same mismatched pair is also off |

It matters most for exactly what the pm-AMM is for: a market that sits idle between trades. A new app has many such markets.

## Evidence

Trade size 0.2 mUSDC, buying YES, after the 2% fee. "Program" is the simulated swap.

| Market | Step | Hours since accrual | SDK estimate error | Corrected error |
|---|---|---|---|---|
| usdinr 14d | 1 | 6.1 | +129.76% | 0.00% |
| usdinr 14d | 4 | 6.1 | +0.07% | 0.00% |
| usdphp 14d | 1 | 6.2 | +137.06% | 0.00% |
| usdphp 14d | 4 | 6.2 | +1.13% | 0.00% |
| usdmxn 14d | 1 | 6.2 | +137.41% | 0.00% |
| usdmxn 14d | 5 | 6.2 | +1.13% | 0.00% |
| usdbrl 14d | 1 | 6.2 | +132.86% | 0.00% |
| usdbrl 14d | 5 | 6.2 | +1.13% | 0.00% |
| usdtry 14d | 1 | 6.2 | +103.53% | 0.00% |
| usdtry 14d | 5 | 6.2 | +1.13% | 0.00% |
| usdsgd 14d | 1 | 6.2 | +164.32% | 0.00% |
| usdsgd 14d | 4 | 6.2 | +1.13% | 0.00% |
| usdmyr 14d | 1 | 6.2 | +153.39% | 0.00% |
| usdmyr 14d | 4 | 6.2 | +1.13% | 0.00% |

Reproduce it (read-only, nothing is signed or sent): `npx tsx keeper/accrual-check.ts`. Figures change as time passes.

**Why such a large error from a small shrink?** After about 6 of 336 hours the pool is under 1% smaller. But the trade is tiny compared with the pool, so a mismatch of under 1% of the reserves can be as large as the trade's whole output. Errors were largest near mid prices and small near 0.01 and 0.99.

## The fix

Scale both stored reserves to the same moment as `L_eff`:

```
k = √( (T − now) / (T − lastAccrualTs) )

reserveYes_now = reserveYes · k
reserveNo_now  = reserveNo  · k
L_eff          = L_0 · √(T − now)
```

Implemented in [`lib/pmamm.ts`](lib/pmamm.ts) (`accrueReserves`), tested in [`tests/accrual.test.ts`](tests/accrual.test.ts).

## What we suggest upstream

**1. In the SDK (small, no program change)**

```ts
// one call that cannot be given mismatched inputs
quoteSwap(market: MarketAccount, nowSecs: number, amountIn: number, side: "yes" | "no")
  : { output: number; fee: number; priceAfter: number; priceImpact: number }
```

It would apply the accrual and the 2% fee itself. Add the exact-output form too (`how much USDC buys N YES?`), which payout products need.

**2. In the docs (minutes)**
State next to `estimateSwapOutput` that stored reserves are as of `lastAccrualTs`, with the formula above.

**3. In the program (larger)**
A view-only `quote_swap` instruction that accrues in memory and returns the output, so off-chain math can never drift from the program. `suggest_l_zero` already shows the view-only pattern.

## Limits of what we proved

- Only USDC → YES was compared. Selling and the NO side were not.
- Samples were 14-day markets idle for about 6 hours. Markets near expiry or idle for days were not measured.
- The formula was found from the curve's definition and checked against the program's behaviour. We did not read the program's source.
- Our app **still takes final quotes from simulation**. The correction is used for the starting price; replacing the search with local math, with one confirming simulation, is the next step and its speed gain is not yet measured.

## Smaller friction found on the way

| Issue | Suggestion |
|---|---|
| `swap` fails unless **both** the YES and NO token accounts exist | Create them in the SDK builder, or document it on `swap` |
| One swap used about 590k–750k compute units, so a 4-step purchase needs 4 transactions | Reduce the on-chain math cost, or offer a multi-market swap |
| `ix.*` adds neither a compute budget nor token accounts | Offer a helper that returns a ready-to-send set |
| The meaning of `winningSide` was not documented where we looked | Document the values |
| The devnet faucet's daily cap blocked new testers | A higher cap during hackathons |
