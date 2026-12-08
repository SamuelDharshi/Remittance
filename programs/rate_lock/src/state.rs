//! Accounts (PRD §8). Additions are marked "added".
use anchor_lang::prelude::*;

pub const MAX_RUNGS: usize = 8;
pub const DISPUTE_WINDOW_SECS: i64 = 6 * 3600;

pub const KIND_PYTH: u8 = 0;
pub const KIND_ATTESTED: u8 = 1;

#[account]
#[derive(InitSpace)]
pub struct Config {
    pub admin: Pubkey,
    pub keeper: Pubkey,
    pub attestor: Pubkey,
    pub treasury: Pubkey,
    pub usdc_mint: Pubkey, // added
    pub load_bps: u16,
    pub max_notional_per_lock: u64,
    pub max_total_exposure: u64,
    pub paused: bool,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct CorridorState {
    pub corridor_id: [u8; 16],
    pub settlement_kind: u8,
    pub price_source: Pubkey,
    pub managed: bool,
    pub max_corridor_exposure: u64,
    pub current_exposure: u64,
    pub enabled: bool,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum ProductStatus {
    Open,
    Closed,
    Expired,
    Resolved,
}

#[account]
#[derive(InitSpace)]
pub struct LockProduct {
    pub corridor_id: [u8; 16],
    pub expiry_ts: i64,
    pub closes_at: i64,
    pub spot_at_creation: u64,
    pub cap_bps: u16,
    pub rung_count: u8,
    pub rung_markets: [Pubkey; MAX_RUNGS],
    pub rung_strikes: [u64; MAX_RUNGS],
    pub rung_notional_per_unit: [u64; MAX_RUNGS],
    pub status: ProductStatus,
    pub settlement_price: u64,
    pub total_notional_sold: u64,
    pub bump: u8,
}

impl LockProduct {
    pub fn fully_attached(&self) -> bool {
        self.rung_markets[..self.rung_count as usize]
            .iter()
            .all(|m| *m != Pubkey::default())
    }
}

#[account]
#[derive(InitSpace)]
pub struct LockPosition {
    pub owner: Pubkey,
    pub product: Pubkey,
    pub nonce: u64,
    pub delivered_amount: u64,
    pub notional: u64,
    pub premium_paid: u64,
    pub rung_amounts: [u64; MAX_RUNGS],
    pub created_ts: i64,
    pub claimed: bool,
    pub max_premium: u64, // added: enforced across the per-rung buys
    pub exposure: u64,    // added: what was reserved, so exactly that is released
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Attestation {
    pub corridor_id: [u8; 16],
    pub price: u64,
    pub conf: u64,
    pub publish_time: i64,
    pub payload_hash: [u8; 32],
    pub source_name: [u8; 32],
    pub attestor: Pubkey,
    pub finalized_at: i64,
    pub disputed: bool,
    pub bump: u8,
}

/// added: who challenged an attestation and with how much, so the bond can be returned.
#[account]
#[derive(InitSpace)]
pub struct Dispute {
    pub attestation: Pubkey,
    pub challenger: Pubkey,
    pub bond: u64,
    pub decided: bool,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Vault {
    pub usdc_account: Pubkey,
    pub lp_mint: Pubkey,
    pub total_shares: u64,
    pub total_premiums: u64,
    pub total_claims: u64,
    pub outstanding_exposure: u64,
    pub high_water_nav: u64,
    pub deployed: u64, // added: USDC seeded into markets, carried at cost
    pub authority_bump: u8, // added: the system-owned PDA that holds the funds
    pub bump: u8,
}
