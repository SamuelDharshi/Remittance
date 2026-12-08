# rate_lock (Phase B/C source)

**Deployed on devnet** on 9 December 2026 as [`EuAVe3pYgSMQj3tHzWL6MpB5aD79c4JUb5GPvuGCiBT4`](https://explorer.solana.com/address/EuAVe3pYgSMQj3tHzWL6MpB5aD79c4JUb5GPvuGCiBT4?cluster=devnet), built with `cargo-build-sbf` (Solana tools 4.3.2). Only `initialize` has been run. The other instructions, including the pm-AMM calls, have never been exercised on-chain, no IDL is generated, and the web app does not use this program. Do not use it with anything of value.

## What was checked
Only the host compiler, from this folder:

```bash
cargo +stable check     # type-checks
cargo +stable test      # unit tests of the integer rules in src/math.rs only
```

Result on 2026-12-08 (rustc 1.94 stable, anchor-lang/anchor-spl 1.2.2): `check` finished with no errors or warnings, and the 5 math tests passed.

A host build says nothing about stack frame limits, compute units, transaction size, account validation at run time, or whether the pm-AMM calls succeed.

`idls/pm_amm.json` is copied from `@pm-amm/sdk@0.2.0`. Deploy: [transaction](https://explorer.solana.com/tx/5XcqqoeqBVA3ar4zfUsZDwYxA6qTbKEsNLynQ8wTTrL4S5B6BYuL2m9DYkaKQ9zgKCL62p9CpeFkFwHVAe84rgW1?cluster=devnet). Initialise (`npx tsx keeper/init-program.ts`): [transaction](https://explorer.solana.com/tx/4g81wMZHdUKiq15dw44KBVnxo9rtXbiL6NcrhYgprPzqVmtu7mpHxpYhBoMXmcvrAUikFTiNA1s98qGaUF1V1p4?cluster=devnet).

## Instructions
`initialize`, `upsert_corridor`, `set_paused`, `create_product`, `attach_rung`, `seed_rung`, `submit_attestation`, `dispute_attestation`, `resolve_dispute`, `resolve_product`, `buy_lock`, `buy_rung`, `unlock_rung`, `unlock`, `claim_rung`, `claim_lock`, `release_position`, `deposit_lp`, `withdraw_lp`, `accrue_all`.

## Differences from PRD §8
- Buying, selling and claiming are one transaction per rung (compute limit). `buy_lock` only opens the position and reserves exposure. Reserved exposure stays reserved even if the buyer never buys the rungs, so someone could fill the caps for free: it needs an expiry or a deposit.
- Added `resolve_product`, `release_position`, `buy_rung`, `unlock_rung`, `claim_rung`, a `Dispute` account, and a few fields and errors.
- Pyth products settle on a price the keeper passes in. No Pyth account is read.
- Locks are not transferable: the position account owns the tokens.

## Known gaps
- No instruction takes liquidity back out of a market, so seeded capital cannot return to the vault.
- NAV counts seeded capital at cost, not at market value.
- Per-expiry and 24-hour limits, and most §9.5 circuit breakers, are not enforced.
- `initialize` makes the first caller admin.
- LP share inflation by a first depositor is not mitigated.
- Position token accounts are not closed, so their rent is not returned.
- None of the §8 invariants has an on-chain test.
