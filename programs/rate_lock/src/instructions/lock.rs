//! buy_lock, buy_rung, unlock_rung, unlock, claim_rung, claim_lock, release_position.
//!
//! The position PDA owns the YES tokens, so only its `owner` can claim or sell them (§10.5: not transferable).
//! The client creates the position's USDC, YES and NO associated token accounts before `buy_rung`.
use crate::{errors::LockError, math, pm_amm, state::*};
use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, Transfer};

#[derive(Accounts)]
#[instruction(delivered_amount: u64, max_premium: u64, nonce: u64)]
pub struct BuyLock<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(mut, seeds = [b"corridor", product.corridor_id.as_ref()], bump = corridor.bump)]
    pub corridor: Account<'info, CorridorState>,
    #[account(mut)]
    pub product: Box<Account<'info, LockProduct>>,
    #[account(mut, seeds = [b"vault"], bump = vault.bump)]
    pub vault: Account<'info, Vault>,
    #[account(init, payer = owner, space = 8 + LockPosition::INIT_SPACE, seeds = [b"position", product.key().as_ref(), owner.key().as_ref(), &nonce.to_le_bytes()], bump)]
    pub position: Box<Account<'info, LockPosition>>,
    pub system_program: Program<'info, System>,
}

pub fn buy_lock_handler(ctx: Context<BuyLock>, delivered_amount: u64, max_premium: u64, nonce: u64) -> Result<()> {
    let config = &ctx.accounts.config;
    let corridor = &mut ctx.accounts.corridor;
    let product = &mut ctx.accounts.product;
    let vault = &mut ctx.accounts.vault;
    let now = Clock::get()?.unix_timestamp;

    require!(!config.paused, LockError::Paused);
    require!(corridor.enabled, LockError::CorridorDisabled);
    require!(product.status == ProductStatus::Open && product.fully_attached(), LockError::ProductNotOpen);
    require!(now < product.closes_at, LockError::SalesClosed);

    let notional = math::notional_for(delivered_amount, product.spot_at_creation)?;
    require!(notional > 0, LockError::InvalidArgument);
    require!(notional <= config.max_notional_per_lock, LockError::NotionalAboveCap);

    // exposure = the most this lock can pay (§9.3)
    let mut exposure = 0u64;
    for i in 0..product.rung_count as usize {
        let rung = math::mul_div(notional, product.rung_notional_per_unit[i], math::ONE as u64)?;
        exposure = exposure.checked_add(rung).ok_or(LockError::MathOverflow)?;
    }
    corridor.current_exposure = corridor.current_exposure.checked_add(exposure).ok_or(LockError::MathOverflow)?;
    require!(corridor.current_exposure <= corridor.max_corridor_exposure, LockError::CorridorExposureCapReached);
    vault.outstanding_exposure = vault.outstanding_exposure.checked_add(exposure).ok_or(LockError::MathOverflow)?;
    require!(vault.outstanding_exposure <= config.max_total_exposure, LockError::GlobalExposureCapReached);
    // NOT enforced here: the §9.4 per-expiry and 24-hour limits, and the §9.5 breakers other than pause/disable.
    product.total_notional_sold = product.total_notional_sold.checked_add(notional).ok_or(LockError::MathOverflow)?;

    ctx.accounts.position.set_inner(LockPosition {
        owner: ctx.accounts.owner.key(),
        product: product.key(),
        nonce,
        delivered_amount,
        notional,
        premium_paid: 0,
        rung_amounts: [0; MAX_RUNGS],
        created_ts: now,
        claimed: false,
        max_premium,
        exposure,
        bump: ctx.bumps.position,
    });
    Ok(())
}

/// Accounts for one CPI swap, used both ways (buy and unlock).
#[derive(Accounts)]
pub struct TradeRung<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    pub product: Box<Account<'info, LockProduct>>,
    #[account(mut, seeds = [b"vault"], bump = vault.bump)]
    pub vault: Box<Account<'info, Vault>>,
    #[account(mut, has_one = owner @ LockError::NotOwner, has_one = product @ LockError::AccountMismatch)]
    pub position: Box<Account<'info, LockPosition>>,
    #[account(mut, token::mint = config.usdc_mint, token::authority = owner)]
    pub owner_usdc: Box<Account<'info, TokenAccount>>,
    #[account(mut, associated_token::mint = config.usdc_mint, associated_token::authority = position)]
    pub position_usdc: Box<Account<'info, TokenAccount>>,
    #[account(mut, associated_token::mint = yes_mint, associated_token::authority = position)]
    pub position_yes: Box<Account<'info, TokenAccount>>,
    #[account(mut, associated_token::mint = no_mint, associated_token::authority = position)]
    pub position_no: Box<Account<'info, TokenAccount>>,
    #[account(mut)]
    pub market: Box<Account<'info, pm_amm::accounts::Market>>,
    #[account(address = config.usdc_mint)]
    pub usdc_mint: Box<Account<'info, Mint>>,
    #[account(mut, address = market.yes_mint)]
    pub yes_mint: Box<Account<'info, Mint>>,
    #[account(mut, address = market.no_mint)]
    pub no_mint: Box<Account<'info, Mint>>,
    #[account(mut, address = market.vault)]
    pub market_vault: Box<Account<'info, TokenAccount>>,
    /// CHECK: pm-AMM's fee account; validated by pm-AMM.
    #[account(mut)]
    pub dao_usdc: UncheckedAccount<'info>,
    /// CHECK: pm-AMM's optional creator fee account; validated by pm-AMM.
    #[account(mut)]
    pub creator_usdc: Option<UncheckedAccount<'info>>,
    pub pm_amm_program: Program<'info, pm_amm::program::PmAmm>,
    pub token_program: Program<'info, Token>,
}

fn check_rung(product: &LockProduct, index: u8, market: Pubkey) -> Result<usize> {
    let i = index as usize;
    require!(i < product.rung_count as usize, LockError::RungIndexOutOfBounds);
    require!(product.rung_markets[i] == market, LockError::AccountMismatch);
    Ok(i)
}

fn swap<'info>(a: &TradeRung<'info>, direction: pm_amm::types::SwapDirection, amount_in: u64, min_out: u64) -> Result<()> {
    let nonce = a.position.nonce.to_le_bytes();
    let bump = [a.position.bump];
    let seeds: &[&[u8]] = &[b"position", a.position.product.as_ref(), a.position.owner.as_ref(), &nonce, &bump];
    let accounts = pm_amm::cpi::accounts::Swap {
        signer: a.position.to_account_info(),
        market: a.market.to_account_info(),
        collateral_mint: a.usdc_mint.to_account_info(),
        yes_mint: a.yes_mint.to_account_info(),
        no_mint: a.no_mint.to_account_info(),
        vault: a.market_vault.to_account_info(),
        user_collateral: a.position_usdc.to_account_info(),
        user_yes: a.position_yes.to_account_info(),
        user_no: a.position_no.to_account_info(),
        dao_usdc: a.dao_usdc.to_account_info(),
        creator_usdc: a.creator_usdc.as_ref().map(|x| x.to_account_info()),
        token_program: a.token_program.to_account_info(),
    };
    pm_amm::cpi::swap(
        CpiContext::new_with_signer(a.pm_amm_program.key(), accounts, &[seeds]),
        direction,
        amount_in,
        min_out,
    )
}

pub fn buy_rung_handler<'info>(ctx: Context<'info, TradeRung<'info>>, index: u8, usdc_in: u64, min_out: u64) -> Result<()> {
    let a = ctx.accounts;
    let i = check_rung(&a.product, index, a.market.key())?;
    require!(!a.config.paused, LockError::Paused);
    require!(Clock::get()?.unix_timestamp < a.product.closes_at, LockError::SalesClosed);
    require!(a.position.rung_amounts[i] == 0, LockError::RungAlreadyAttached);
    let premium = a.position.premium_paid.checked_add(usdc_in).ok_or(LockError::MathOverflow)?;
    require!(premium <= a.position.max_premium, LockError::PremiumAboveMax);
    // the buyer must get at least the YES this rung owes, less 1% slippage, so reserved exposure stays honest
    let owed = math::mul_div(a.position.notional, a.product.rung_notional_per_unit[i], math::ONE as u64)?;
    require!(min_out >= math::mul_div(owed, 99, 100)? && min_out <= owed, LockError::InvalidArgument);

    token::transfer(
        CpiContext::new(
            a.token_program.key(),
            Transfer {
                from: a.owner_usdc.to_account_info(),
                to: a.position_usdc.to_account_info(),
                authority: a.owner.to_account_info(),
            },
        ),
        usdc_in,
    )?;
    let before = a.position_yes.amount;
    swap(a, pm_amm::types::SwapDirection::UsdcToYes, usdc_in, min_out)?;
    a.position_yes.reload()?;
    let received = a.position_yes.amount.checked_sub(before).ok_or(LockError::MathOverflow)?;
    // a size above `owed` would pay more than the exposure reserved for it
    require!(received <= math::mul_div(owed, 101, 100)?, LockError::NotionalAboveCap);

    a.position.rung_amounts[i] = received;
    a.position.premium_paid = premium;
    a.vault.total_premiums = a.vault.total_premiums.checked_add(usdc_in).ok_or(LockError::MathOverflow)?;
    Ok(())
}

/// Early exit (§10.4): sell this rung's YES back at the curve price and pay the owner.
pub fn unlock_rung_handler<'info>(ctx: Context<'info, TradeRung<'info>>, index: u8, min_out: u64) -> Result<()> {
    let a = ctx.accounts;
    let i = check_rung(&a.product, index, a.market.key())?;
    require!(Clock::get()?.unix_timestamp < a.product.closes_at, LockError::SalesClosed);
    let amount = a.position.rung_amounts[i];
    require!(amount > 0, LockError::AlreadyClaimed);
    let before = a.position_usdc.amount;
    swap(a, pm_amm::types::SwapDirection::YesToUsdc, amount, min_out)?;
    a.position_usdc.reload()?;
    let proceeds = a.position_usdc.amount.checked_sub(before).ok_or(LockError::MathOverflow)?;
    pay_owner(&a.position, &a.position_usdc, &a.owner_usdc, &a.token_program, proceeds)?;
    a.position.rung_amounts[i] = 0;
    Ok(())
}

fn pay_owner<'info>(
    position: &Account<'info, LockPosition>,
    from: &Account<'info, TokenAccount>,
    to: &Account<'info, TokenAccount>,
    token_program: &Program<'info, Token>,
    amount: u64,
) -> Result<()> {
    let nonce = position.nonce.to_le_bytes();
    let bump = [position.bump];
    let seeds: &[&[u8]] = &[b"position", position.product.as_ref(), position.owner.as_ref(), &nonce, &bump];
    token::transfer(
        CpiContext::new_with_signer(
            token_program.key(),
            Transfer {
                from: from.to_account_info(),
                to: to.to_account_info(),
                authority: position.to_account_info(),
            },
            &[seeds],
        ),
        amount,
    )
}

fn release(position: &LockPosition, corridor: &mut CorridorState, vault: &mut Vault) {
    corridor.current_exposure = corridor.current_exposure.saturating_sub(position.exposure);
    vault.outstanding_exposure = vault.outstanding_exposure.saturating_sub(position.exposure);
}

#[derive(Accounts)]
pub struct Unlock<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    pub product: Box<Account<'info, LockProduct>>,
    #[account(mut, seeds = [b"corridor", product.corridor_id.as_ref()], bump = corridor.bump)]
    pub corridor: Account<'info, CorridorState>,
    #[account(mut, seeds = [b"vault"], bump = vault.bump)]
    pub vault: Account<'info, Vault>,
    #[account(mut, close = owner, has_one = owner @ LockError::NotOwner, has_one = product @ LockError::AccountMismatch)]
    pub position: Box<Account<'info, LockPosition>>,
}

/// After every rung has been sold with `unlock_rung`: free the exposure and close the position.
pub fn unlock_handler(ctx: Context<Unlock>) -> Result<()> {
    require!(Clock::get()?.unix_timestamp < ctx.accounts.product.closes_at, LockError::SalesClosed);
    require!(!ctx.accounts.position.claimed, LockError::AlreadyClaimed);
    require!(ctx.accounts.position.rung_amounts.iter().all(|&x| x == 0), LockError::RungNotSettled);
    release(&ctx.accounts.position, &mut ctx.accounts.corridor, &mut ctx.accounts.vault);
    Ok(())
}

#[derive(Accounts)]
pub struct ClaimRung<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    pub product: Box<Account<'info, LockProduct>>,
    #[account(mut, seeds = [b"vault"], bump = vault.bump)]
    pub vault: Box<Account<'info, Vault>>,
    #[account(mut, has_one = owner @ LockError::NotOwner, has_one = product @ LockError::AccountMismatch)]
    pub position: Box<Account<'info, LockPosition>>,
    #[account(mut, token::mint = config.usdc_mint, token::authority = owner)]
    pub owner_usdc: Box<Account<'info, TokenAccount>>,
    #[account(mut, associated_token::mint = config.usdc_mint, associated_token::authority = position)]
    pub position_usdc: Box<Account<'info, TokenAccount>>,
    #[account(mut, associated_token::mint = yes_mint, associated_token::authority = position)]
    pub position_yes: Box<Account<'info, TokenAccount>>,
    #[account(mut, associated_token::mint = no_mint, associated_token::authority = position)]
    pub position_no: Box<Account<'info, TokenAccount>>,
    pub market: Box<Account<'info, pm_amm::accounts::Market>>,
    #[account(address = config.usdc_mint)]
    pub usdc_mint: Box<Account<'info, Mint>>,
    #[account(mut, address = market.yes_mint)]
    pub yes_mint: Box<Account<'info, Mint>>,
    #[account(mut, address = market.no_mint)]
    pub no_mint: Box<Account<'info, Mint>>,
    #[account(mut, address = market.vault)]
    pub market_vault: Box<Account<'info, TokenAccount>>,
    pub pm_amm_program: Program<'info, pm_amm::program::PmAmm>,
    pub token_program: Program<'info, Token>,
}

pub fn claim_rung_handler(ctx: Context<ClaimRung>, index: u8) -> Result<()> {
    let a = ctx.accounts;
    let i = check_rung(&a.product, index, a.market.key())?;
    require!(a.product.status == ProductStatus::Resolved, LockError::ProductNotResolved);
    require!(math::rung_pays(a.product.settlement_price, a.product.rung_strikes[i]), LockError::InvalidArgument);
    let amount = a.position.rung_amounts[i];
    require!(amount > 0, LockError::AlreadyClaimed);

    let nonce = a.position.nonce.to_le_bytes();
    let bump = [a.position.bump];
    let seeds: &[&[u8]] = &[b"position", a.position.product.as_ref(), a.position.owner.as_ref(), &nonce, &bump];
    let before = a.position_usdc.amount;
    // pm-AMM pays only the side its authority resolved; if that disagrees with our price this fails.
    pm_amm::cpi::claim_winnings(
        CpiContext::new_with_signer(
            a.pm_amm_program.key(),
            pm_amm::cpi::accounts::ClaimWinnings {
                signer: a.position.to_account_info(),
                market: a.market.to_account_info(),
                collateral_mint: a.usdc_mint.to_account_info(),
                yes_mint: a.yes_mint.to_account_info(),
                no_mint: a.no_mint.to_account_info(),
                vault: a.market_vault.to_account_info(),
                user_yes: a.position_yes.to_account_info(),
                user_no: a.position_no.to_account_info(),
                user_collateral: a.position_usdc.to_account_info(),
                token_program: a.token_program.to_account_info(),
            },
            &[seeds],
        ),
        amount,
    )?;
    a.position_usdc.reload()?;
    let paid = a.position_usdc.amount.checked_sub(before).ok_or(LockError::MathOverflow)?;
    require!(paid > 0, LockError::RungNotSettled);
    pay_owner(&a.position, &a.position_usdc, &a.owner_usdc, &a.token_program, paid)?;
    a.position.rung_amounts[i] = 0;
    a.vault.total_claims = a.vault.total_claims.checked_add(paid).ok_or(LockError::MathOverflow)?;
    Ok(())
}

/// No winning rung may still be waiting to be claimed.
fn nothing_left(product: &LockProduct, position: &LockPosition) -> bool {
    (0..product.rung_count as usize)
        .all(|i| position.rung_amounts[i] == 0 || !math::rung_pays(product.settlement_price, product.rung_strikes[i]))
}

#[derive(Accounts)]
pub struct ClaimLock<'info> {
    pub owner: Signer<'info>,
    pub product: Box<Account<'info, LockProduct>>,
    #[account(mut, seeds = [b"corridor", product.corridor_id.as_ref()], bump = corridor.bump)]
    pub corridor: Account<'info, CorridorState>,
    #[account(mut, seeds = [b"vault"], bump = vault.bump)]
    pub vault: Account<'info, Vault>,
    #[account(mut, has_one = owner @ LockError::NotOwner, has_one = product @ LockError::AccountMismatch)]
    pub position: Box<Account<'info, LockPosition>>,
}

/// Marks the lock claimed once every winning rung is paid. A second call fails: `claimed` is checked.
pub fn claim_lock_handler(ctx: Context<ClaimLock>) -> Result<()> {
    require!(ctx.accounts.product.status == ProductStatus::Resolved, LockError::ProductNotResolved);
    require!(!ctx.accounts.position.claimed, LockError::AlreadyClaimed);
    require!(nothing_left(&ctx.accounts.product, &ctx.accounts.position), LockError::RungNotSettled);
    ctx.accounts.position.claimed = true;
    release(&ctx.accounts.position, &mut ctx.accounts.corridor, &mut ctx.accounts.vault);
    Ok(())
}

#[derive(Accounts)]
pub struct ReleasePosition<'info> {
    pub product: Box<Account<'info, LockProduct>>,
    #[account(mut, seeds = [b"corridor", product.corridor_id.as_ref()], bump = corridor.bump)]
    pub corridor: Account<'info, CorridorState>,
    #[account(mut, seeds = [b"vault"], bump = vault.bump)]
    pub vault: Account<'info, Vault>,
    #[account(mut, has_one = product @ LockError::AccountMismatch)]
    pub position: Box<Account<'info, LockPosition>>,
}

/// Permissionless: a lock that expired worthless stops counting against the caps.
pub fn release_position_handler(ctx: Context<ReleasePosition>) -> Result<()> {
    claim_state_check(&ctx.accounts.product, &ctx.accounts.position)?;
    ctx.accounts.position.claimed = true;
    release(&ctx.accounts.position, &mut ctx.accounts.corridor, &mut ctx.accounts.vault);
    Ok(())
}

fn claim_state_check(product: &LockProduct, position: &LockPosition) -> Result<()> {
    require!(product.status == ProductStatus::Resolved, LockError::ProductNotResolved);
    require!(!position.claimed, LockError::AlreadyClaimed);
    require!(nothing_left(product, position), LockError::RungNotSettled);
    Ok(())
}
