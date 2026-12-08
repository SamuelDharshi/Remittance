//! Underwriting vault (PRD §9): seed_rung, deposit_lp, withdraw_lp, accrue_all.
//!
//! NAV = vault USDC + USDC seeded into markets, CARRIED AT COST. That is not a mark: it ignores what arbitrage has
//! taken from the pools (§6.4), so late LPs would be overcharged and early ones could exit at too high a price.
//!
//! MISSING: nothing here withdraws liquidity from a market (pm-AMM `withdraw_liquidity`, `claim_lp_residuals`,
//! `redeem_pair`). Seeded capital cannot come back to the vault. This must be written before any deployment.
use crate::{errors::LockError, math, pm_amm, state::*};
use anchor_lang::prelude::*;
use anchor_spl::token::{self, Burn, Mint, MintTo, Token, TokenAccount, Transfer};

#[derive(Accounts)]
pub struct SeedRung<'info> {
    pub keeper: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump, has_one = keeper @ LockError::Unauthorized)]
    pub config: Box<Account<'info, Config>>,
    pub product: Box<Account<'info, LockProduct>>,
    #[account(mut, seeds = [b"vault"], bump = vault.bump)]
    pub vault: Box<Account<'info, Vault>>,
    /// CHECK: the data-less PDA; it must hold lamports to pay for the LP position account.
    #[account(mut, seeds = [b"vault_authority"], bump = vault.authority_bump)]
    pub vault_authority: UncheckedAccount<'info>,
    #[account(mut, address = vault.usdc_account)]
    pub vault_usdc: Box<Account<'info, TokenAccount>>,
    #[account(mut)]
    pub market: Box<Account<'info, pm_amm::accounts::Market>>,
    #[account(address = config.usdc_mint)]
    pub usdc_mint: Box<Account<'info, Mint>>,
    #[account(mut, address = market.vault)]
    pub market_vault: Box<Account<'info, TokenAccount>>,
    /// CHECK: pm-AMM creates and validates this PDA.
    #[account(mut)]
    pub lp_position: UncheckedAccount<'info>,
    pub pm_amm_program: Program<'info, pm_amm::program::PmAmm>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn seed_rung_handler(ctx: Context<SeedRung>, index: u8, amount: u64) -> Result<()> {
    let a = ctx.accounts;
    let i = index as usize;
    require!(i < a.product.rung_count as usize, LockError::RungIndexOutOfBounds);
    require!(a.product.rung_markets[i] == a.market.key(), LockError::AccountMismatch);
    require!(a.product.status == ProductStatus::Open && amount > 0, LockError::ProductNotOpen);

    let bump = [a.vault.authority_bump];
    let seeds: &[&[u8]] = &[b"vault_authority", &bump];
    pm_amm::cpi::deposit_liquidity(
        CpiContext::new_with_signer(
            a.pm_amm_program.key(),
            pm_amm::cpi::accounts::DepositLiquidity {
                signer: a.vault_authority.to_account_info(),
                market: a.market.to_account_info(),
                collateral_mint: a.usdc_mint.to_account_info(),
                vault: a.market_vault.to_account_info(),
                user_collateral: a.vault_usdc.to_account_info(),
                lp_position: a.lp_position.to_account_info(),
                system_program: a.system_program.to_account_info(),
                token_program: a.token_program.to_account_info(),
            },
            &[seeds],
        ),
        amount,
    )?;
    a.vault.deployed = a.vault.deployed.checked_add(amount).ok_or(LockError::MathOverflow)?;
    Ok(())
}

/// Used for both deposit and withdrawal.
#[derive(Accounts)]
pub struct LpMove<'info> {
    pub provider: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(mut, seeds = [b"vault"], bump = vault.bump)]
    pub vault: Account<'info, Vault>,
    /// CHECK: the data-less PDA that signs for the vault.
    #[account(seeds = [b"vault_authority"], bump = vault.authority_bump)]
    pub vault_authority: UncheckedAccount<'info>,
    #[account(mut, address = vault.usdc_account)]
    pub vault_usdc: Account<'info, TokenAccount>,
    #[account(mut, address = vault.lp_mint)]
    pub lp_mint: Account<'info, Mint>,
    #[account(mut, token::mint = config.usdc_mint, token::authority = provider)]
    pub provider_usdc: Account<'info, TokenAccount>,
    #[account(mut, token::mint = lp_mint, token::authority = provider)]
    pub provider_lp: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

fn nav(vault: &Vault, usdc: u64) -> Result<u64> {
    usdc.checked_add(vault.deployed).ok_or_else(|| error!(LockError::MathOverflow))
}

// Shares use vault.total_shares, which only these two instructions change. Tokens donated straight to the vault
// raise the share price; the first-depositor inflation attack is NOT mitigated beyond refusing zero shares.
pub fn deposit_lp_handler(ctx: Context<LpMove>, amount: u64) -> Result<()> {
    require!(!ctx.accounts.config.paused, LockError::Paused);
    let a = ctx.accounts;
    let current = nav(&a.vault, a.vault_usdc.amount)?;
    let shares = math::shares_for_deposit(amount, a.vault.total_shares, current)?;
    require!(shares > 0, LockError::InvalidArgument);
    token::transfer(
        CpiContext::new(
            a.token_program.key(),
            Transfer { from: a.provider_usdc.to_account_info(), to: a.vault_usdc.to_account_info(), authority: a.provider.to_account_info() },
        ),
        amount,
    )?;
    let bump = [a.vault.authority_bump];
    let seeds: &[&[u8]] = &[b"vault_authority", &bump];
    token::mint_to(
        CpiContext::new_with_signer(
            a.token_program.key(),
            MintTo { mint: a.lp_mint.to_account_info(), to: a.provider_lp.to_account_info(), authority: a.vault_authority.to_account_info() },
            &[seeds],
        ),
        shares,
    )?;
    a.vault.total_shares = a.vault.total_shares.checked_add(shares).ok_or(LockError::MathOverflow)?;
    a.vault.high_water_nav = a.vault.high_water_nav.max(nav(&a.vault, a.vault_usdc.amount.saturating_add(amount))?);
    Ok(())
}

pub fn withdraw_lp_handler(ctx: Context<LpMove>, shares: u64) -> Result<()> {
    let a = ctx.accounts;
    require!(shares > 0 && shares <= a.vault.total_shares, LockError::InvalidArgument);
    let current = nav(&a.vault, a.vault_usdc.amount)?;
    let amount = math::mul_div(shares, current, a.vault.total_shares)?;
    require!(amount <= a.vault_usdc.amount, LockError::WithdrawBreachesCover);
    // §8 invariant 4: what stays behind still covers everything outstanding
    require!(current - amount >= a.vault.outstanding_exposure, LockError::WithdrawBreachesCover);

    token::burn(
        CpiContext::new(
            a.token_program.key(),
            Burn { mint: a.lp_mint.to_account_info(), from: a.provider_lp.to_account_info(), authority: a.provider.to_account_info() },
        ),
        shares,
    )?;
    let bump = [a.vault.authority_bump];
    let seeds: &[&[u8]] = &[b"vault_authority", &bump];
    token::transfer(
        CpiContext::new_with_signer(
            a.token_program.key(),
            Transfer { from: a.vault_usdc.to_account_info(), to: a.provider_usdc.to_account_info(), authority: a.vault_authority.to_account_info() },
            &[seeds],
        ),
        amount,
    )?;
    a.vault.total_shares -= shares;
    Ok(())
}

#[derive(Accounts)]
pub struct AccrueAll<'info> {
    pub product: Box<Account<'info, LockProduct>>,
    pub pm_amm_program: Program<'info, pm_amm::program::PmAmm>,
    // remaining accounts: rung markets of this product (writable)
}

pub fn accrue_all_handler<'info>(ctx: Context<'info, AccrueAll<'info>>) -> Result<()> {
    for market in ctx.remaining_accounts {
        require!(
            *market.key != Pubkey::default() && ctx.accounts.product.rung_markets.contains(market.key),
            LockError::AccountMismatch
        );
        pm_amm::cpi::accrue(CpiContext::new(
            ctx.accounts.pm_amm_program.key(),
            pm_amm::cpi::accounts::Accrue { market: market.clone() },
        ))?;
    }
    Ok(())
}
