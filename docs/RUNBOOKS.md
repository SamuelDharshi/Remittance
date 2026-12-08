# Runbooks (PRD §15)

Solana **devnet**, play money. These describe what the code can and cannot do today. None of these procedures has been rehearsed.

## Monitoring

```bash
npm run keeper:monitor            # read-only; exit 0 = quiet, 1 = alerts, 2 = the check failed
npm run keeper:monitor -- --json
```

It sends nothing by itself. Run it from cron or a CI schedule and alert on a non-zero exit.

| Alert | Meaning | Go to |
|---|---|---|
| `ExpiredUnresolved`, `FailedResolution` | a product is past expiry and not fully settled | Oracle outage at expiry |
| `RejectedPrints` | the guards refused a price; three in a row pauses new sales on that corridor | Oracle outage at expiry |
| `ExposureHigh` | more than 80% of a corridor, global or single-expiry limit is used | Vault underwater |
| `ExposureUnknown`, `KeeperSolUnknown` | devnet could not be read; treat as unhealthy | check the RPC, run again |
| `KeeperSolLow` | below 0.1 SOL (`MONITOR_MIN_SOL`) | `npm run keeper:whoami -- fund` (faucet: once per hour) |

## Stopping new sales (used by several runbooks)

1. Set `enabled: false` on the corridor in `config/corridors.ts` (all of them if unsure) and restart or redeploy the app.
2. Stop running `keeper:create`.
3. Existing locks still show in **My locks** and can still be claimed.

This stops quotes from **our app and API** only. The pm-AMM markets are public: anyone can still trade them directly. There is no on-chain pause in Phase A.

## 1. Oracle outage at expiry

**Signs:** `FailedResolution` or `ExpiredUnresolved`; rejected entries in `/api/resolution-log`.

1. Read the rejection reason. Do **not** loosen `maxLagSecs`, `maxConfPct` or `maxJumpPct` to force a print through.
2. If `keeper:resolve` is not running, start it: `npm run keeper:resolve -- --watch`. The watcher stops retrying a product about 15 minutes after expiry; restart it to try again. Run only one resolver at a time: they share `data/products.json`.
3. With `PYTH_API_KEY` set, the settlement request asks Hermes for the price at the expiry time, so a retry after the outage can still pass the lag guard. **Not verified:** no keyed Hermes read has been done.
4. **Without a key (the Coinbase fallback) only the latest rate exists.** More than 120 s after expiry every print is rejected, and the product **cannot be settled by any script in this repo**. Do not hand-edit `data/products.json`. Tell affected holders their lock did not settle. Manual resolution would need a new, reviewed tool that records its evidence in the public log.
5. A jump over 10% is rejected unless corroborated, and nothing in the resolver supplies corroboration yet. A real devaluation or snapback of that size therefore blocks settlement until a human decides.
6. Partial resolution (print accepted, some rungs unresolved): leave the watcher running, or run the resolver again. It reuses the accepted print and skips finished rungs. The price source must still answer, because the resolver fetches before it looks at the stored print.

## 2. Disputed attestation

Attested corridors are **disabled**, so this should not occur today. `lib/sources/dispute.ts` models the dispute window and `lib/sources/median.ts` the multi-source median. They are pure logic: **no script, endpoint or on-chain instruction is connected to them**, and no bond is collected.

If an archived attestation is challenged:
1. Stop new sales on the corridor.
2. Do not run `keeper:resolve` while a product on that corridor is due: the resolver does not know about disputes.
3. Keep the original file in `data/attestations/<corridor>/`. Never edit it. Collect the challenger's evidence and the other sources.
4. Check it: `verifyAttestation()` in `lib/sources/attested.ts` (hash, signature, signer = `ATTESTOR_PUBKEY`). With `ATTESTOR_PUBKEY` unset, no attestation is trusted at all.
5. If it was wrong, archive a corrected attestation as a new file and publish why.

Note: the resolver's 120 s lag guard applies to attested prints too, so a once-a-day fix published well before expiry would be rejected. This must be redesigned before any attested corridor is enabled.

## 3. Vault underwater

Phase A has no vault. "Capital" is the keeper wallet's mUSDC plus what it seeded into unresolved ladders, **carried at cost**, so the NAV shown on `/corridors` overstates reality once the pools have lost value to arbitrage.

pm-AMM mints YES and NO against mUSDC held by the market, so a settled winning token should be redeemable from the market rather than from the keeper. We have not audited that program. The risk here is that the keeper loses its seed and cannot fund new ladders.

1. Stop new sales.
2. `npm run keeper:monitor` and `npm run keeper:index` to see what is owed and what was collected.
3. Keep resolving expiring products on time; do not delay settlement to protect capital.
4. After settlement, recover what you can with `npm run keeper:maintain` (it only touches unresolved products). There is no script that withdraws liquidity from resolved markets.
5. Reprice before reopening: check σ, rate differentials and the load (`lib/pricing.ts`).

## 4. Keeper key compromise

The keeper key creates markets, holds the seed liquidity, **decides every resolution**, and signs the attestations that `keeper:attest` writes. Treat a leak as: any open product can be resolved to the wrong side.

1. Stop new sales and stop the resolver.
2. Publish a notice listing affected markets (`/stats?tab=markets`). Compare any resolution you did not make against `/api/resolution-log`.
3. Move remaining devnet SOL and mUSDC to a new wallet from a wallet app; there is no script for this.
4. Create a new key outside the repo and set `KEEPER_SECRET_KEY` (or replace `keeper/.keypair.json`). Run `npm run keeper:whoami` so `data/keeper.json` holds the new public key, and add it to `data/team-wallets.json`.
5. If it signed attestations, set `ATTESTOR_PUBKEY` to a new key. Files signed by the old key then stop verifying.
6. Do not reuse old products. As far as we know, existing markets keep the old key as their authority; whether pm-AMM allows changing it is **unverified**.
7. Find how it leaked before issuing the new one. Never commit a key.
