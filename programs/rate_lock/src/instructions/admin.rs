//! initialize, upsert_corridor, set_paused, create_product, attach_rung.
use crate::{errors::LockError, math, pm_amm, state::*};
use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, Token, TokenAccount};

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct InitParams {
    pub keeper: Pubkey,
    pub attestor: Pubkey,
    pub treasury: Pubkey,
    pub load_bps: u16,
    pub max_notional_per_lock: u64,
    pub max_total_exposure: u64,
}

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(init, payer = admin, space = 8 + Config::INIT_SPACE, seeds = [b"config"], bump)]
    pub config: Account<'info, Config>,
    #[account(init, payer = admin, space = 8 + Vault::INIT_SPACE, seeds = [b"vault"], bump)]
    pub vault: Account<'info, Vault>,
    /// CHECK: data-less PDA that owns the vault's tokens and pays pm-AMM rent; never initialised.
    #[account(seeds = [b"vault_authority"], bump)]
    pub vault_authority: UncheckedAccount<'info>,
    pub usdc_mint: Account<'info, Mint>,
    #[account(init, payer = admin, seeds = [b"vault_usdc"], bump, token::mint = usdc_mint, token::authority = vault_authority)]
    pub vault_usdc: Account<'info, TokenAccount>,
    #[account(init, payer = admin, seeds = [b"lp_mint"], bump, mint::decimals = 6, mint::authority = vault_authority)]
    pub lp_mint: Account<'info, Mint>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

// NOTE: the first caller becomes admin. A real deployment must tie this to the program's upgrade authority.
pub fn initialize_handler(ctx: Context<Initialize>, p: InitParams) -> Result<()> {
    require!(p.load_bps >= 2_500, LockError::InvalidArgument);
    ctx.accounts.config.set_inner(Config {
        admin: ctx.accounts.admin.key(),
        keeper: p.keeper,
        attestor: p.attestor,
        treasury: p.treasury,
        usdc_mint: ctx.accounts.usdc_mint.key(),
        load_bps: p.load_bps,
        max_notional_per_lock: p.max_notional_per_lock,
        max_total_exposure: p.max_total_exposure,
        paused: false,
        bump: ctx.bumps.config,
    });
    ctx.accounts.vault.set_inner(Vault {
        usdc_account: ctx.accounts.vault_usdc.key(),
        lp_mint: ctx.accounts.lp_mint.key(),
        total_shares: 0,
        total_premiums: 0,
        total_claims: 0,
        outstanding_exposure: 0,
        high_water_nav: 0,
        deployed: 0,
        authority_bump: ctx.bumps.vault_authority,
        bump: ctx.bumps.vault,
    });
    Ok(())
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct CorridorParams {
    pub settlement_kind: u8,
    pub price_source: Pubkey,
    pub managed: bool,
    pub max_corridor_exposure: u64,
    pub enabled: bool,
}

#[derive(Accounts)]
#[instruction(corridor_id: [u8; 16])]
pub struct UpsertCorridor<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump, has_one = admin @ LockError::Unauthorized)]
    pub config: Account<'info, Config>,
    #[account(init_if_needed, payer = admin, space = 8 + CorridorState::INIT_SPACE, seeds = [b"corridor", corridor_id.as_ref()], bump)]
    pub corridor: Account<'info, CorridorState>,
    pub system_program: Program<'info, System>,
}

pub fn upsert_corridor_handler(ctx: Context<UpsertCorridor>, corridor_id: [u8; 16], p: CorridorParams) -> Result<()> {
    require!(p.settlement_kind == KIND_PYTH || p.settlement_kind == KIND_ATTESTED, LockError::InvalidArgument);
    let c = &mut ctx.accounts.corridor;
    // the settlement kind of an existing corridor must not change under open products
    require!(c.corridor_id == [0; 16] || c.settlement_kind == p.settlement_kind, LockError::InvalidArgument);
    c.corridor_id = corridor_id;
    c.settlement_kind = p.settlement_kind;
    c.price_source = p.price_source;
    c.managed = p.managed;
    c.max_corridor_exposure = p.max_corridor_exposure;
    c.enabled = p.enabled; // current_exposure is deliberately untouched
    c.bump = ctx.bumps.corridor;
    Ok(())
}

#[derive(Accounts)]
pub struct SetPaused<'info> {
    pub admin: Signer<'info>,
    #[account(mut, seeds = [b"config"], bump = config.bump, has_one = admin @ LockError::Unauthorized)]
    pub config: Account<'info, Config>,
}

/// Stops new purchases only. Claiming and unlocking always stay open.
pub fn set_paused_handler(ctx: Context<SetPaused>, paused: bool) -> Result<()> {
    ctx.accounts.config.paused = paused;
    Ok(())
}

#[derive(Accounts)]
#[instruction(corridor_id: [u8; 16], expiry_ts: i64)]
pub struct CreateProduct<'info> {
    #[account(mut)]
    pub keeper: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump, has_one = keeper @ LockError::Unauthorized)]
    pub config: Account<'info, Config>,
    #[account(seeds = [b"corridor", corridor_id.as_ref()], bump = corridor.bump)]
    pub corridor: Account<'info, CorridorState>,
    #[account(init, payer = keeper, space = 8 + LockProduct::INIT_SPACE, seeds = [b"product", corridor_id.as_ref(), &expiry_ts.to_le_bytes()], bump)]
    pub product: Box<Account<'info, LockProduct>>,
    pub system_program: Program<'info, System>,
}

pub fn create_product_handler(
    ctx: Context<CreateProduct>,
    corridor_id: [u8; 16],
    expiry_ts: i64,
    closes_at: i64,
    spot: u64,
    cap_bps: u16,
    rung_count: u8,
) -> Result<()> {
    require!(ctx.accounts.corridor.enabled, LockError::CorridorDisabled);
    let now = Clock::get()?.unix_timestamp;
    require!(expiry_ts > now && closes_at > now, LockError::ExpiryInPast);
    require!(closes_at < expiry_ts && spot > 0, LockError::InvalidArgument);
    require!(rung_count > 0 && rung_count as usize <= MAX_RUNGS, LockError::RungCountMismatch);
    math::loss_per_unit(cap_bps)?;
    ctx.accounts.product.set_inner(LockProduct {
        corridor_id,
        expiry_ts,
        closes_at,
        spot_at_creation: spot,
        cap_bps,
        rung_count,
        rung_markets: [Pubkey::default(); MAX_RUNGS],
        rung_strikes: [0; MAX_RUNGS],
        rung_notional_per_unit: [0; MAX_RUNGS],
        status: ProductStatus::Open, // not sellable until every rung is attached
        settlement_price: 0,
        total_notional_sold: 0,
        bump: ctx.bumps.product,
    });
    Ok(())
}

#[derive(Accounts)]
pub struct AttachRung<'info> {
    pub keeper: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump, has_one = keeper @ LockError::Unauthorized)]
    pub config: Account<'info, Config>,
    #[account(mut)]
    pub product: Box<Account<'info, LockProduct>>,
    pub market: Box<Account<'info, pm_amm::accounts::Market>>,
}

pub fn attach_rung_handler(ctx: Context<AttachRung>, index: u8, strike: u64, notional_per_unit: u64) -> Result<()> {
    let market_key = ctx.accounts.market.key();
    let market = &ctx.accounts.market;
    let product = &mut ctx.accounts.product;
    let i = index as usize;
    require!(i < product.rung_count as usize, LockError::RungIndexOutOfBounds);
    require!(product.rung_markets[i] == Pubkey::default(), LockError::RungAlreadyAttached);
    require!(!product.rung_markets.contains(&market_key), LockError::RungAlreadyAttached);
    require!(market.collateral_mint == ctx.accounts.config.usdc_mint, LockError::AccountMismatch);
    require!(market.authority == ctx.accounts.keeper.key(), LockError::Unauthorized);
    require!(!market.resolved && market.end_ts <= product.expiry_ts, LockError::InvalidArgument);
    require!(strike > 0 && strike < product.spot_at_creation && notional_per_unit > 0, LockError::InvalidArgument);
    product.rung_markets[i] = market_key;
    product.rung_strikes[i] = strike;
    product.rung_notional_per_unit[i] = notional_per_unit;
    if product.fully_attached() {
        // §8 invariant 2: the rungs add up to the true loss at the cap
        let n = product.rung_count as usize;
        require!(math::rungs_sum_to_cap(&product.rung_notional_per_unit[..n], product.cap_bps)?, LockError::RungCountMismatch);
    }
    Ok(())
}
