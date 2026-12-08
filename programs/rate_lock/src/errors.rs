use anchor_lang::prelude::*;

#[error_code]
pub enum LockError {
    // PRD §8, in its order
    Paused,
    CorridorDisabled,
    ProductNotOpen,
    SalesClosed,
    ProductNotResolved,
    ExpiryInPast,
    RungIndexOutOfBounds,
    RungAlreadyAttached,
    RungCountMismatch,
    NotionalAboveCap,
    CorridorExposureCapReached,
    GlobalExposureCapReached,
    PremiumAboveMax,
    AlreadyClaimed,
    NotOwner,
    StaleOracle,
    OracleConfidenceTooWide,
    OracleJumpRejected,
    AttestationNotFinalized,
    AttestationDisputed,
    BadAttestationSignature,
    WithdrawBreachesCover,
    MathOverflow,
    // additions
    Unauthorized,
    InvalidArgument,
    AccountMismatch,
    RungNotSettled,
}
