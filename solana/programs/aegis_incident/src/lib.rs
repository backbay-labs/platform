//! Aegis Incident Program
//!
//! Security incident reporting, verification, and bounty payouts.
//!
//! ## Features
//! - `incident_report`: Report a security incident with IOC hashes
//! - `incident_verify`: Verifier confirms or rejects incident
//! - `incident_finalize`: Finalize incident status after verification
//! - `incident_grant_decrypt`: Grant decrypt access to incident bundle
//!
//! ## Incident Categories (per spec)
//! - DataExfil: Unauthorized data exfiltration
//! - PolicyViolation: Security policy breach
//! - MaliciousPatch: Tampered code artifacts
//! - SupplyChainCompromise: Compromised dependencies
//! - JailbreakAttempt: Attempted sandbox escape

use anchor_lang::prelude::*;

declare_id!("Fg6PaFpoGXkYsidMpWTK6W2BeZ7FEfcYkg476zPFsLnV");

const MAX_URI_LEN: usize = 200;
const MAX_IOC_HASHES: usize = 10;
const MAX_VERIFICATIONS: usize = 5;
const MAX_DECRYPT_GRANTS: usize = 5;

#[program]
pub mod aegis_incident {
    use super::*;

    /// Report a security incident.
    ///
    /// Creates an IncidentReportAccount with IOC hashes and optional bounty.
    pub fn incident_report(
        ctx: Context<IncidentReport>,
        ioc_hashes: Vec<[u8; 32]>,
        severity: IncidentSeverity,
        category: IncidentCategory,
        policy_hash: [u8; 32],
        bundle_hash: [u8; 32],
        bundle_uri: String,
        bounty: u64,
    ) -> Result<()> {
        require!(
            ioc_hashes.len() <= MAX_IOC_HASHES,
            IncidentError::TooManyIOCs
        );
        require!(
            bundle_uri.len() <= MAX_URI_LEN,
            IncidentError::UriTooLong
        );

        let incident = &mut ctx.accounts.incident;
        incident.incident_id = incident.key();
        incident.reporter = ctx.accounts.reporter.key();
        incident.severity = severity;
        incident.category = category;
        incident.policy_hash = policy_hash;
        incident.bundle_hash = bundle_hash;
        incident.bundle_uri = bundle_uri.clone();
        incident.bounty = bounty;
        incident.status = IncidentStatus::Reported;
        incident.verification_count = 0;
        incident.decrypt_grant_count = 0;
        incident.created_at = Clock::get()?.unix_timestamp;
        incident.updated_at = incident.created_at;
        incident.bump = ctx.bumps.incident;

        // Copy IOC hashes
        for (i, hash) in ioc_hashes.iter().enumerate() {
            if i < MAX_IOC_HASHES {
                incident.ioc_hashes[i] = *hash;
            }
        }
        incident.ioc_count = ioc_hashes.len() as u8;

        // Transfer bounty to escrow if provided
        if bounty > 0 {
            let cpi_context = CpiContext::new(
                ctx.accounts.system_program.to_account_info(),
                anchor_lang::system_program::Transfer {
                    from: ctx.accounts.reporter.to_account_info(),
                    to: ctx.accounts.escrow.to_account_info(),
                },
            );
            anchor_lang::system_program::transfer(cpi_context, bounty)?;
        }

        emit!(IncidentReported {
            incident_id: incident.incident_id,
            reporter: incident.reporter,
            severity,
            category,
            bundle_hash,
            bounty,
        });

        Ok(())
    }

    /// Verify an incident report.
    ///
    /// Verifiers can confirm or reject the incident.
    pub fn incident_verify(
        ctx: Context<IncidentVerify>,
        verdict: IncidentVerdict,
    ) -> Result<()> {
        let incident = &mut ctx.accounts.incident;

        require!(
            incident.status == IncidentStatus::Reported ||
            incident.status == IncidentStatus::Triaged,
            IncidentError::InvalidStatus
        );
        require!(
            incident.verification_count < MAX_VERIFICATIONS as u8,
            IncidentError::TooManyVerifications
        );

        // Check verifier hasn't already verified
        for i in 0..incident.verification_count as usize {
            require!(
                incident.verifications[i].verifier != ctx.accounts.verifier.key(),
                IncidentError::AlreadyVerified
            );
        }

        // Record verification
        let idx = incident.verification_count as usize;
        incident.verifications[idx] = VerificationRef {
            verifier: ctx.accounts.verifier.key(),
            verdict,
            timestamp: Clock::get()?.unix_timestamp,
        };
        incident.verification_count += 1;
        incident.updated_at = Clock::get()?.unix_timestamp;

        // Auto-progress status
        if incident.status == IncidentStatus::Reported {
            incident.status = IncidentStatus::Triaged;
        }

        emit!(IncidentVerified {
            incident_id: incident.incident_id,
            verifier: ctx.accounts.verifier.key(),
            verdict,
        });

        Ok(())
    }

    /// Finalize an incident after verification.
    ///
    /// Sets final status based on verifier verdicts.
    pub fn incident_finalize(
        ctx: Context<IncidentFinalize>,
        status: IncidentStatus,
    ) -> Result<()> {
        let incident = &mut ctx.accounts.incident;

        require!(
            incident.status == IncidentStatus::Triaged ||
            incident.status == IncidentStatus::Verified,
            IncidentError::InvalidStatus
        );
        require!(
            status == IncidentStatus::Verified ||
            status == IncidentStatus::Resolved ||
            status == IncidentStatus::Paid,
            IncidentError::InvalidFinalStatus
        );

        // Count verdicts
        let mut confirm_count = 0u8;
        let mut reject_count = 0u8;
        for v in incident.verifications.iter().take(incident.verification_count as usize) {
            match v.verdict {
                IncidentVerdict::Confirm => confirm_count += 1,
                IncidentVerdict::Reject => reject_count += 1,
            }
        }

        // Require majority confirmation for Verified status
        if status == IncidentStatus::Verified {
            require!(
                confirm_count > reject_count,
                IncidentError::NotConfirmed
            );
        }

        incident.status = status;
        incident.updated_at = Clock::get()?.unix_timestamp;

        emit!(IncidentFinalized {
            incident_id: incident.incident_id,
            status,
            confirm_count,
            reject_count,
        });

        Ok(())
    }

    /// Grant decrypt access to an incident bundle.
    ///
    /// Allows authorized parties to access encrypted incident data.
    pub fn incident_grant_decrypt(
        ctx: Context<IncidentGrantDecrypt>,
        recipient: String,
        expires_at: i64,
    ) -> Result<()> {
        let incident = &mut ctx.accounts.incident;

        require!(
            recipient.len() <= 64,
            IncidentError::RecipientTooLong
        );
        require!(
            incident.decrypt_grant_count < MAX_DECRYPT_GRANTS as u8,
            IncidentError::TooManyGrants
        );

        // Only reporter or authority can grant decrypt access
        require!(
            ctx.accounts.authority.key() == incident.reporter ||
            ctx.accounts.authority.key() == ctx.accounts.config.authority,
            IncidentError::Unauthorized
        );

        // Record grant
        let idx = incident.decrypt_grant_count as usize;
        incident.decrypt_grants[idx] = DecryptGrant {
            recipient: recipient.clone(),
            granted_at: Clock::get()?.unix_timestamp,
            expires_at,
        };
        incident.decrypt_grant_count += 1;
        incident.updated_at = Clock::get()?.unix_timestamp;

        emit!(DecryptAccessGranted {
            incident_id: incident.incident_id,
            recipient,
            expires_at,
        });

        Ok(())
    }

    /// Pay out the bounty for a verified incident.
    pub fn incident_payout(ctx: Context<IncidentPayout>) -> Result<()> {
        let incident = &mut ctx.accounts.incident;

        require!(
            incident.status == IncidentStatus::Verified ||
            incident.status == IncidentStatus::Resolved,
            IncidentError::InvalidStatus
        );
        require!(incident.bounty > 0, IncidentError::NoBounty);

        // Transfer bounty from escrow to reporter
        let escrow_balance = ctx.accounts.escrow.lamports();
        require!(
            escrow_balance >= incident.bounty,
            IncidentError::InsufficientEscrow
        );

        **ctx.accounts.escrow.try_borrow_mut_lamports()? -= incident.bounty;
        **ctx.accounts.reporter.try_borrow_mut_lamports()? += incident.bounty;

        incident.status = IncidentStatus::Paid;
        incident.updated_at = Clock::get()?.unix_timestamp;

        emit!(BountyPaid {
            incident_id: incident.incident_id,
            reporter: incident.reporter,
            amount: incident.bounty,
        });

        Ok(())
    }

    /// Initialize the incident config.
    pub fn initialize_config(
        ctx: Context<InitializeConfig>,
        min_bounty: u64,
    ) -> Result<()> {
        let config = &mut ctx.accounts.config;
        config.authority = ctx.accounts.authority.key();
        config.min_bounty = min_bounty;
        config.total_incidents = 0;
        config.total_bounties_paid = 0;
        config.bump = ctx.bumps.config;

        Ok(())
    }
}

// ============================================================================
// Accounts
// ============================================================================

#[derive(Accounts)]
pub struct IncidentReport<'info> {
    #[account(
        init,
        payer = reporter,
        space = IncidentReportAccount::LEN,
        seeds = [b"incident", reporter.key().as_ref(), &Clock::get()?.unix_timestamp.to_le_bytes()],
        bump
    )]
    pub incident: Account<'info, IncidentReportAccount>,

    /// CHECK: Escrow account for bounty
    #[account(
        mut,
        seeds = [b"escrow", incident.key().as_ref()],
        bump
    )]
    pub escrow: UncheckedAccount<'info>,

    #[account(mut)]
    pub reporter: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct IncidentVerify<'info> {
    #[account(mut)]
    pub incident: Account<'info, IncidentReportAccount>,

    #[account(mut)]
    pub verifier: Signer<'info>,
}

#[derive(Accounts)]
pub struct IncidentFinalize<'info> {
    #[account(mut)]
    pub incident: Account<'info, IncidentReportAccount>,

    pub authority: Signer<'info>,
}

#[derive(Accounts)]
pub struct IncidentGrantDecrypt<'info> {
    #[account(mut)]
    pub incident: Account<'info, IncidentReportAccount>,

    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, IncidentConfig>,

    pub authority: Signer<'info>,
}

#[derive(Accounts)]
pub struct IncidentPayout<'info> {
    #[account(mut)]
    pub incident: Account<'info, IncidentReportAccount>,

    /// CHECK: Escrow account
    #[account(
        mut,
        seeds = [b"escrow", incident.key().as_ref()],
        bump
    )]
    pub escrow: UncheckedAccount<'info>,

    /// CHECK: Reporter receives bounty
    #[account(mut, address = incident.reporter)]
    pub reporter: UncheckedAccount<'info>,

    pub authority: Signer<'info>,
}

#[derive(Accounts)]
pub struct InitializeConfig<'info> {
    #[account(
        init,
        payer = authority,
        space = IncidentConfig::LEN,
        seeds = [b"config"],
        bump
    )]
    pub config: Account<'info, IncidentConfig>,

    #[account(mut)]
    pub authority: Signer<'info>,

    pub system_program: Program<'info, System>,
}

// ============================================================================
// State Accounts
// ============================================================================

#[account]
pub struct IncidentReportAccount {
    /// Unique incident identifier (account pubkey)
    pub incident_id: Pubkey,
    /// Reporter who submitted the incident
    pub reporter: Pubkey,
    /// IOC (Indicator of Compromise) hashes
    pub ioc_hashes: [[u8; 32]; MAX_IOC_HASHES],
    /// Number of IOC hashes
    pub ioc_count: u8,
    /// Severity level
    pub severity: IncidentSeverity,
    /// Category of incident
    pub category: IncidentCategory,
    /// Policy hash that was violated
    pub policy_hash: [u8; 32],
    /// Hash of the encrypted incident bundle
    pub bundle_hash: [u8; 32],
    /// URI to the encrypted incident bundle
    pub bundle_uri: String,
    /// Bounty amount in lamports
    pub bounty: u64,
    /// Current status
    pub status: IncidentStatus,
    /// Verifications received
    pub verifications: [VerificationRef; MAX_VERIFICATIONS],
    /// Number of verifications
    pub verification_count: u8,
    /// Decrypt grants issued
    pub decrypt_grants: [DecryptGrant; MAX_DECRYPT_GRANTS],
    /// Number of decrypt grants
    pub decrypt_grant_count: u8,
    /// Creation timestamp
    pub created_at: i64,
    /// Last update timestamp
    pub updated_at: i64,
    /// PDA bump
    pub bump: u8,
}

impl IncidentReportAccount {
    pub const LEN: usize = 8  // discriminator
        + 32  // incident_id
        + 32  // reporter
        + MAX_IOC_HASHES * 32  // ioc_hashes
        + 1   // ioc_count
        + 1   // severity
        + 1   // category
        + 32  // policy_hash
        + 32  // bundle_hash
        + 4 + MAX_URI_LEN  // bundle_uri
        + 8   // bounty
        + 1   // status
        + MAX_VERIFICATIONS * VerificationRef::LEN  // verifications
        + 1   // verification_count
        + MAX_DECRYPT_GRANTS * DecryptGrant::LEN  // decrypt_grants
        + 1   // decrypt_grant_count
        + 8   // created_at
        + 8   // updated_at
        + 1;  // bump
}

#[account]
pub struct IncidentConfig {
    pub authority: Pubkey,
    pub min_bounty: u64,
    pub total_incidents: u64,
    pub total_bounties_paid: u64,
    pub bump: u8,
}

impl IncidentConfig {
    pub const LEN: usize = 8 + 32 + 8 + 8 + 8 + 1;
}

// ============================================================================
// Types
// ============================================================================

/// Incident status (per spec)
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Default)]
pub enum IncidentStatus {
    /// Initial report submitted
    #[default]
    Reported,
    /// Under triage/review
    Triaged,
    /// Verified by quorum
    Verified,
    /// Resolved/addressed
    Resolved,
    /// Bounty paid out
    Paid,
}

/// Incident severity (per spec)
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Default)]
pub enum IncidentSeverity {
    #[default]
    Low,
    Medium,
    High,
    Critical,
}

/// Incident category (per spec)
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Default)]
pub enum IncidentCategory {
    /// Unauthorized data exfiltration
    #[default]
    DataExfil,
    /// Security policy violation
    PolicyViolation,
    /// Tampered code artifacts
    MaliciousPatch,
    /// Compromised dependencies
    SupplyChainCompromise,
    /// Attempted sandbox escape
    JailbreakAttempt,
}

/// Verifier verdict on incident
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Default)]
pub enum IncidentVerdict {
    /// Reject the incident report
    #[default]
    Reject,
    /// Confirm the incident is valid
    Confirm,
}

/// Inline verification reference
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Default)]
pub struct VerificationRef {
    pub verifier: Pubkey,
    pub verdict: IncidentVerdict,
    pub timestamp: i64,
}

impl VerificationRef {
    pub const LEN: usize = 32 + 1 + 8;
}

/// Decrypt access grant
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Default)]
pub struct DecryptGrant {
    /// Recipient DID or wallet
    pub recipient: String,
    /// Grant timestamp
    pub granted_at: i64,
    /// Expiration timestamp
    pub expires_at: i64,
}

impl DecryptGrant {
    pub const LEN: usize = 4 + 64 + 8 + 8;  // String prefix + max len + timestamps
}

// ============================================================================
// Events
// ============================================================================

#[event]
pub struct IncidentReported {
    pub incident_id: Pubkey,
    pub reporter: Pubkey,
    pub severity: IncidentSeverity,
    pub category: IncidentCategory,
    pub bundle_hash: [u8; 32],
    pub bounty: u64,
}

#[event]
pub struct IncidentVerified {
    pub incident_id: Pubkey,
    pub verifier: Pubkey,
    pub verdict: IncidentVerdict,
}

#[event]
pub struct IncidentFinalized {
    pub incident_id: Pubkey,
    pub status: IncidentStatus,
    pub confirm_count: u8,
    pub reject_count: u8,
}

#[event]
pub struct DecryptAccessGranted {
    pub incident_id: Pubkey,
    pub recipient: String,
    pub expires_at: i64,
}

#[event]
pub struct BountyPaid {
    pub incident_id: Pubkey,
    pub reporter: Pubkey,
    pub amount: u64,
}

// ============================================================================
// Errors
// ============================================================================

#[error_code]
pub enum IncidentError {
    #[msg("Too many IOC hashes (max 10)")]
    TooManyIOCs,
    #[msg("URI too long")]
    UriTooLong,
    #[msg("Invalid incident status for this operation")]
    InvalidStatus,
    #[msg("Invalid final status")]
    InvalidFinalStatus,
    #[msg("Too many verifications")]
    TooManyVerifications,
    #[msg("Verifier already verified this incident")]
    AlreadyVerified,
    #[msg("Incident not confirmed by majority")]
    NotConfirmed,
    #[msg("Recipient string too long")]
    RecipientTooLong,
    #[msg("Too many decrypt grants")]
    TooManyGrants,
    #[msg("Unauthorized")]
    Unauthorized,
    #[msg("No bounty to pay")]
    NoBounty,
    #[msg("Insufficient escrow balance")]
    InsufficientEscrow,
}
