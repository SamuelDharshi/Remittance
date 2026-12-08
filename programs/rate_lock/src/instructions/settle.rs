//! submit_attestation, dispute_attestation, resolve_dispute, resolve_product (PRD §5.3, §5.4).
use crate::{errors::LockError, math, state::*};
use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, Transfer};

pub const MIN_BOND: u64 = 10_000_000; // 10 USDC

#[derive(Accounts)]
#[instruction(corridor_id: [u8; 16], price: u64, conf: u64, publish_time: i64)]
pub struct SubmitAttestation<'info> {
    #[account(mut)]
    pub attestor: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump, has_one = attestor @ LockError::BadAttestationSignature)]
    pub config: Account<'info, Config>,
    #[account(seeds = [b"corridor", corridor_id.as_ref()], bump = corridor.bump)]
    pub corridor: Account<'info, CorridorState>,
    #[account(init, payer = attestor, space = 8 + Attestation::INIT_SPACE, seeds = [b"attestation", corridor_id.as_ref(), &publish_time.to_le_bytes()], bump)]
    pub attestation: Account<'info, Attestation>,
    pub system_program: Program<'info, System>,
}

pub fn submit_attestation_handler(
    ctx: Context<SubmitAttestation>,
    corridor_id: [u8; 16],
    price: u64,
    conf: u64,
    publish_time: i64,
    payload_hash: [u8; 32],
    source_name: [u8; 32],
) -> Result<()> {
    require!(ctx.accounts.corridor.settlement_kind == KIND_ATTESTED, LockError::InvalidArgument);
    let now = Clock::get()?.unix_timestamp;
    require!(publish_time <= now, LockError::StaleOracle);
    require!(math::confidence_ok(price, conf), LockError::OracleConfidenceTooWide);
    ctx.accounts.attestation.set_inner(Attestation {
        corridor_id,
        price,
        conf,
        publish_time,
        payload_hash,
        source_name,
        attestor: ctx.accounts.attestor.key(),
        finalized_at: now.checked_add(DISPUTE_WINDOW_SECS).ok_or(LockError::MathOverflow)?,
        disputed: false,
        bump: ctx.bumps.attestation,
    });
    Ok(())
}

#[derive(Accounts)]
pub struct DisputeAttestation<'info> {
    #[account(mut)]
    pub challenger: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(mut)]
    pub attestation: Account<'info, Attestation>,
    // `init` means an attestation can be disputed once
    #[account(init, payer = challenger, space = 8 + Dispute::INIT_SPACE, seeds = [b"dispute", attestation.key().as_ref()], bump)]
    pub dispute: Account<'info, Dispute>,
    #[account(address = config.usdc_mint)]
    pub usdc_mint: Account<'info, Mint>,
    #[account(init, payer = challenger, seeds = [b"bond", attestation.key().as_ref()], bump, token::mint = usdc_mint, token::authority = dispute)]
    pub bond_escrow: Account<'info, TokenAccount>,
    #[account(mut, token::mint = usdc_mint, token::authority = challenger)]
    pub challenger_usdc: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn dispute_attestation_handler(ctx: Context<DisputeAttestation>, bond: u64) -> Result<()> {
    require!(Clock::get()?.unix_timestamp < ctx.accounts.attestation.finalized_at, LockError::InvalidArgument);
    require!(!ctx.accounts.attestation.disputed, LockError::AttestationDisputed);
    require!(bond >= MIN_BOND, LockError::InvalidArgument);
    token::transfer(
        CpiContext::new(
            ctx.accounts.token_program.key(),
            Transfer {
                from: ctx.accounts.challenger_usdc.to_account_info(),
                to: ctx.accounts.bond_escrow.to_account_info(),
                authority: ctx.accounts.challenger.to_account_info(),
            },
        ),
        bond,
    )?;
    ctx.accounts.attestation.disputed = true;
    ctx.accounts.dispute.set_inner(Dispute {
        attestation: ctx.accounts.attestation.key(),
        challenger: ctx.accounts.challenger.key(),
        bond,
        decided: false,
        bump: ctx.bumps.dispute,
    });
    Ok(())
}

#[derive(Accounts)]
pub struct ResolveDispute<'info> {
    pub admin: Signer<'info>, // may be a multisig
    #[account(seeds = [b"config"], bump = config.bump, has_one = admin @ LockError::Unauthorized)]
    pub config: Account<'info, Config>,
    #[account(mut)]
    pub attestation: Account<'info, Attestation>,
    #[account(mut, seeds = [b"dispute", attestation.key().as_ref()], bump = dispute.bump, has_one = attestation @ LockError::AccountMismatch)]
    pub dispute: Account<'info, Dispute>,
    #[account(mut, seeds = [b"bond", attestation.key().as_ref()], bump)]
    pub bond_escrow: Account<'info, TokenAccount>,
    /// Bond destination: the treasury if the attestation stands, the challenger if not.
    #[account(mut)]
    pub destination: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

pub fn resolve_dispute_handler(ctx: Context<ResolveDispute>, uphold: bool) -> Result<()> {
    require!(!ctx.accounts.dispute.decided, LockError::InvalidArgument);
    let winner = if uphold { ctx.accounts.config.treasury } else { ctx.accounts.dispute.challenger };
    require!(ctx.accounts.destination.owner == winner, LockError::AccountMismatch);

    let key = ctx.accounts.attestation.key();
    let bump = [ctx.accounts.dispute.bump];
    let seeds: &[&[u8]] = &[b"dispute", key.as_ref(), &bump];
    token::transfer(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.key(),
            Transfer {
                from: ctx.accounts.bond_escrow.to_account_info(),
                to: ctx.accounts.destination.to_account_info(),
                authority: ctx.accounts.dispute.to_account_info(),
            },
            &[seeds],
        ),
        ctx.accounts.bond_escrow.amount,
    )?;
    ctx.accounts.dispute.decided = true;
    if uphold {
        ctx.accounts.attestation.disputed = false;
        ctx.accounts.attestation.finalized_at = Clock::get()?.unix_timestamp;
    }
    Ok(())
}

#[derive(Accounts)]
pub struct ResolveProduct<'info> {
    pub keeper: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump, has_one = keeper @ LockError::Unauthorized)]
    pub config: Account<'info, Config>,
    #[account(seeds = [b"corridor", product.corridor_id.as_ref()], bump = corridor.bump)]
    pub corridor: Account<'info, CorridorState>,
    #[account(mut)]
    pub product: Box<Account<'info, LockProduct>>,
    /// Required for attested corridors, omitted for Pyth ones.
    pub attestation: Option<Account<'info, Attestation>>,
}

/// Records the price that decides claims. pm-AMM markets are resolved separately by their authority.
pub fn resolve_product_handler(ctx: Context<ResolveProduct>, pyth_price: u64) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let product = &mut ctx.accounts.product;
    require!(product.status != ProductStatus::Resolved, LockError::ProductNotOpen);
    require!(now >= product.expiry_ts, LockError::ProductNotResolved);

    let price = if ctx.accounts.corridor.settlement_kind == KIND_ATTESTED {
        let a = ctx.accounts.attestation.as_ref().ok_or(LockError::AttestationNotFinalized)?;
        require!(a.corridor_id == product.corridor_id, LockError::AccountMismatch);
        require!(!a.disputed, LockError::AttestationDisputed);
        require!(now >= a.finalized_at, LockError::AttestationNotFinalized);
        // NOTE: the keeper still chooses WHICH finalised attestation within the lag window.
        require!(a.publish_time.abs_diff(product.expiry_ts) <= math::MAX_LAG_SECS as u64, LockError::StaleOracle);
        a.price
    } else {
        pyth_price
    };
    require!(price > 0, LockError::StaleOracle);
    require!(math::jump_ok(price, product.spot_at_creation), LockError::OracleJumpRejected);
    product.settlement_price = price;
    product.status = ProductStatus::Resolved;
    Ok(())
}
