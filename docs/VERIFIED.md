# What was verified (2026-12-07/08)

## 1. pm-AMM SDK
- Read `https://pm-amm-devnet.vercel.app/llms.txt`; `@pm-amm/sdk@0.2.0` installed with a single `@solana/web3.js`.
- `swap` needs BOTH the user's YES and NO token accounts (else `AccountNotInitialized` 3012). `ix.*` creates neither.
- **Compute:** one swap used 590k–750k CU on devnet. Two do not reliably fit in 1.4M, so each rung is its own transaction. A 4-rung buy also exceeded the 1232-byte size limit in one transaction.
- **Quoting:** `math.estimateSwapOutput` on stored reserves was off by up to ~2x on a short-tenor market (accrual changes reserves on-chain). Quotes are therefore solved by simulating the real swap and reading the YES balance change.
- `suggestLZero` is not used yet: it is view-only and returns its result through an event.
- The meaning of `MarketAccount.winningSide` is undocumented, so the app derives the winning side from the settlement price.

## 2. Pyth FX feeds
- Hermes lists FX feeds without a key; price updates return 401 without one (`Authorization: Bearer <key>`).
- Feed ids in `config/corridors.ts` came from `/v2/price_feeds?asset_type=fx`.
- **Not verified:** a keyed Hermes price read (no key was available). The keyless fallback is Coinbase `/v2/exchange-rates`.

## 3. Settlement choice
PRD §5.6 option 1 (read oracle read-only, trade on devnet) with the fallback above. The fallback only has the latest rate, so `keeper:resolve` must run within 120 s of expiry or the lag guard rejects the print.

## 4. Rates and volatility
σ and rate differentials are indicative values, not refreshed from a source. SGD, MYR, JPY, CNY, TWD and VND are assumptions that are not in the PRD table.

## 5. Differences from the PRD
- Managed corridors get a 20% cap floor, so NGN/EGP premiums differ slightly from the §3.2 table.
- Keeper scripts are TypeScript run with `tsx`, not `.cjs`.
- Attested corridors are disabled. A CBN (naira) reader exists but is not connected to settlement; every other corridor has only manual attestation.
- The attestation signature also covers `conf` (the PRD lists the other fields only), and an unset `ATTESTOR_PUBKEY` now means nothing is trusted.

## 6. Faucet
`POST /api/faucet` gave 1000 USDC + 0.2 SOL; a second claim within the hour returned 429.

## 7. Solana Actions
- Read the specification README inside `@solana/actions-spec@2.4.2` (npm): GET/POST bodies, OPTIONS headers, errors, action chaining, `actions.json`.
- Header constants and the devnet id `solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1` came from `@solana/actions@1.6.6` `src/constants.ts`. solana.com's own pages returned HTTP 429.
- **Not verified:** the exact format expected in `X-Action-Version` (we send `2.4`). No blink client, wallet or inspector has opened the Action, and no signed chain has been sent.
- Checked on devnet by calling the route handlers: the POST returns an unsigned one-swap transaction that passes simulation; a wallet without funds gets a 422.

## 8. Central bank of Nigeria
- `GET https://www.cbn.gov.ng/api/GetAllNFEM_Rates` returns JSON; the bank's own page https://www.cbn.gov.ng/rates/ExchRateByCurrency.html (`script1.js`) builds its NFEM table from it.
- Columns: `ratedate` ("December-07-2026"), `weightedAvgRate` (shown as "NFEM Rate"; the footnote calls it the official rate), `closingrate` ("Closing Rate").
- Fetched and parsed once on 2026-12-08. **Not verified:** publication time or schedule, terms of use, stability. Rows have no time of day.
- Bangladesh Bank's exchange-rate page was also read (HTML table, USD bid/ask/WAR); no adapter was written. The SBP host tried did not resolve. CBE, BoG and CBK were not checked.

## 9. Integration tests on devnet (read-only, 2026-12-08)
- Every rung in `data/products.json` matched its on-chain market.
- One swap per rung simulated at 597k, 679k, 689k and 687k compute units.
- Server quote, partner quote with idempotent replay, and the Action POST all answered.
- **Never run:** the write test (buy, then unlock). The resolved-product check skipped: nothing had resolved yet.

## 10. Anchor program (`programs/rate_lock`)
Host `cargo check` passed and 5 unit tests of its integer math passed. On 9 December 2026 it was built with `cargo-build-sbf`, deployed to devnet as `EuAVe3pYgSMQj3tHzWL6MpB5aD79c4JUb5GPvuGCiBT4` and initialised. **Not verified:** any other instruction on chain, compute units, or any pm-AMM CPI.

