//! Integer versions of the rules in lib/pricing.ts and lib/sources/guards.ts. All amounts are 6-dp fixed point.
use crate::errors::LockError;
use anchor_lang::prelude::*;

pub const ONE: u128 = 1_000_000;
pub const MAX_CONF_BPS: u128 = 50; // 0.5%
pub const MAX_LAG_SECS: i64 = 120;
pub const MAX_JUMP_BPS: u128 = 1_000; // 10%

/// a * b / c, rounding down, refusing overflow and division by zero.
pub fn mul_div(a: u64, b: u64, c: u64) -> Result<u64> {
    let v = (a as u128)
        .checked_mul(b as u128)
        .and_then(|x| x.checked_div(c as u128))
        .ok_or(LockError::MathOverflow)?;
    u64::try_from(v).map_err(|_| error!(LockError::MathOverflow))
}

/// USD owed today for `delivered` quote units at `spot` quote per USD.
pub fn notional_for(delivered: u64, spot: u64) -> Result<u64> {
    mul_div(delivered, ONE as u64, spot)
}

/// A rung pays when the settlement price is strictly below its strike. One flipped operator inverts every payout.
pub fn rung_pays(settlement_price: u64, strike: u64) -> bool {
    settlement_price < strike
}

/// trueLoss(cap) per $1 = cap / (1 - cap), 6-dp.
pub fn loss_per_unit(cap_bps: u16) -> Result<u64> {
    require!(cap_bps > 0 && cap_bps < 10_000, LockError::InvalidArgument);
    mul_div(cap_bps as u64, ONE as u64, 10_000 - cap_bps as u64)
}

/// Rung sizes are rounded individually, so their sum may differ from the total by at most one unit each.
pub fn rungs_sum_to_cap(per_unit: &[u64], cap_bps: u16) -> Result<bool> {
    let sum = per_unit
        .iter()
        .try_fold(0u64, |a, &b| a.checked_add(b))
        .ok_or(LockError::MathOverflow)?;
    Ok(sum.abs_diff(loss_per_unit(cap_bps)?) <= per_unit.len() as u64)
}

pub fn confidence_ok(price: u64, conf: u64) -> bool {
    price > 0 && (conf as u128) * 10_000 <= (price as u128) * MAX_CONF_BPS
}

pub fn jump_ok(price: u64, reference: u64) -> bool {
    (price.abs_diff(reference) as u128) * 10_000 <= (reference as u128) * MAX_JUMP_BPS
}

/// LP shares for a deposit at the current NAV.
pub fn shares_for_deposit(amount: u64, total_shares: u64, nav: u64) -> Result<u64> {
    if total_shares == 0 {
        return Ok(amount);
    }
    mul_div(amount, total_shares, nav)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn strictly_below_the_strike_pays() {
        assert!(rung_pays(17_999_999, 18_000_000));
        assert!(!rung_pays(18_000_000, 18_000_000));
        assert!(!rung_pays(18_000_001, 18_000_000));
    }

    #[test]
    fn notional_and_overflow() {
        assert_eq!(notional_for(9_250_000_000, 18_500_000).unwrap(), 500_000_000);
        assert!(notional_for(1, 0).is_err());
        assert!(mul_div(u64::MAX, u64::MAX, 1).is_err());
    }

    #[test]
    fn convex_rungs_sum_to_the_true_loss() {
        // 8% cap, 5 rungs, rounded individually
        let per_unit = [16_260, 16_798, 17_362, 17_956, 18_580];
        assert_eq!(loss_per_unit(800).unwrap(), 86_956);
        assert!(rungs_sum_to_cap(&per_unit, 800).unwrap());
        assert!(!rungs_sum_to_cap(&[16_000; 5], 800).unwrap());
    }

    #[test]
    fn guards() {
        assert!(confidence_ok(18_500_000, 92_500));
        assert!(!confidence_ok(18_500_000, 92_501));
        assert!(!confidence_ok(0, 0));
        assert!(jump_ok(20_350_000, 18_500_000));
        assert!(!jump_ok(20_350_001, 18_500_000));
    }

    #[test]
    fn shares() {
        assert_eq!(shares_for_deposit(100, 0, 0).unwrap(), 100);
        assert_eq!(shares_for_deposit(100, 1_000, 2_000).unwrap(), 50);
        assert!(shares_for_deposit(100, 1_000, 0).is_err());
    }
}
