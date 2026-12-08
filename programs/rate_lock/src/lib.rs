//! rate_lock: PRD §8 (position object, caps, attestations) and §9 (underwriting vault).
//!
//! SOURCE ONLY. Never built for SBF, never deployed, never run against pm-AMM. Do not trust it with anything.
//!
//! Where it departs from the PRD, and why:
//!  * `buy_lock` opens the position and reserves exposure; each rung is bought by its own `buy_rung`. One pm-AMM swap
//!    measured about 600k-750k compute units on devnet, so 4-5 CPI swaps cannot fit in one 1.4M transaction.
//!    Claiming and unlocking are per rung for the same reason (and for transaction size).
//!  * `resolve_product` and `release_position` are added: the PRD's table has no instruction that records the
//!    settlement price, or that frees exposure for a lock that expires worthless.
//!  * Notional uses the product's `spot_at_creation`: there is no on-chain price at purchase time.
//!  * Pyth-settled products take the keeper's price (trusted operator); no Pyth account is read.

use anchor_lang::prelude::*;

pub mod errors;
pub mod instructions;
pub mod math;
pub mod state;

pub use instructions::*;

declare_program!(pm_amm);

// PLACEHOLDER id (no keypair was kept). Replace with your own before any build that you intend to deploy.
declare_id!("6Beee8BetcG9TNbP2HqibU2w4HTgjgX5bgeq8eX8Ug2p");

#[program]
pub mod rate_lock {
    use super::*;

    pub fn initialize(ctx: Context<Initialize>, params: InitParams) -> Result<()> {
        instructions::admin::initialize_handler(ctx, params)
    }

    pub fn upsert_corridor(ctx: Context<UpsertCorridor>, corridor_id: [u8; 16], params: CorridorParams) -> Result<()> {
        instructions::admin::upsert_corridor_handler(ctx, corridor_id, params)
    }

    pub fn set_paused(ctx: Context<SetPaused>, paused: bool) -> Result<()> {
        instructions::admin::set_paused_handler(ctx, paused)
    }

    pub fn create_product(
        ctx: Context<CreateProduct>,
        corridor_id: [u8; 16],
        expiry_ts: i64,
        closes_at: i64,
        spot: u64,
        cap_bps: u16,
        rung_count: u8,
    ) -> Result<()> {
        instructions::admin::create_product_handler(ctx, corridor_id, expiry_ts, closes_at, spot, cap_bps, rung_count)
    }

    pub fn attach_rung(ctx: Context<AttachRung>, index: u8, strike: u64, notional_per_unit: u64) -> Result<()> {
        instructions::admin::attach_rung_handler(ctx, index, strike, notional_per_unit)
    }

    pub fn seed_rung(ctx: Context<SeedRung>, index: u8, amount: u64) -> Result<()> {
        instructions::vault::seed_rung_handler(ctx, index, amount)
    }

    pub fn submit_attestation(
        ctx: Context<SubmitAttestation>,
        corridor_id: [u8; 16],
        price: u64,
        conf: u64,
        publish_time: i64,
        payload_hash: [u8; 32],
        source_name: [u8; 32],
    ) -> Result<()> {
        instructions::settle::submit_attestation_handler(ctx, corridor_id, price, conf, publish_time, payload_hash, source_name)
    }

    pub fn dispute_attestation(ctx: Context<DisputeAttestation>, bond: u64) -> Result<()> {
        instructions::settle::dispute_attestation_handler(ctx, bond)
    }

    /// `uphold` = the original attestation stands. Otherwise it stays disputed for good.
    pub fn resolve_dispute(ctx: Context<ResolveDispute>, uphold: bool) -> Result<()> {
        instructions::settle::resolve_dispute_handler(ctx, uphold)
    }

    pub fn resolve_product(ctx: Context<ResolveProduct>, pyth_price: u64) -> Result<()> {
        instructions::settle::resolve_product_handler(ctx, pyth_price)
    }

    pub fn buy_lock(ctx: Context<BuyLock>, delivered_amount: u64, max_premium: u64, nonce: u64) -> Result<()> {
        instructions::lock::buy_lock_handler(ctx, delivered_amount, max_premium, nonce)
    }

    pub fn buy_rung<'info>(ctx: Context<'info, TradeRung<'info>>, index: u8, usdc_in: u64, min_out: u64) -> Result<()> {
        instructions::lock::buy_rung_handler(ctx, index, usdc_in, min_out)
    }

    pub fn unlock_rung<'info>(ctx: Context<'info, TradeRung<'info>>, index: u8, min_out: u64) -> Result<()> {
        instructions::lock::unlock_rung_handler(ctx, index, min_out)
    }

    pub fn unlock(ctx: Context<Unlock>) -> Result<()> {
        instructions::lock::unlock_handler(ctx)
    }

    pub fn claim_rung(ctx: Context<ClaimRung>, index: u8) -> Result<()> {
        instructions::lock::claim_rung_handler(ctx, index)
    }

    pub fn claim_lock(ctx: Context<ClaimLock>) -> Result<()> {
        instructions::lock::claim_lock_handler(ctx)
    }

    pub fn release_position(ctx: Context<ReleasePosition>) -> Result<()> {
        instructions::lock::release_position_handler(ctx)
    }

    pub fn deposit_lp(ctx: Context<LpMove>, amount: u64) -> Result<()> {
        instructions::vault::deposit_lp_handler(ctx, amount)
    }

    pub fn withdraw_lp(ctx: Context<LpMove>, shares: u64) -> Result<()> {
        instructions::vault::withdraw_lp_handler(ctx, shares)
    }

    /// Permissionless. Pass any of the product's rung markets as remaining accounts.
    pub fn accrue_all<'info>(ctx: Context<'info, AccrueAll<'info>>) -> Result<()> {
        instructions::vault::accrue_all_handler(ctx)
    }
}
