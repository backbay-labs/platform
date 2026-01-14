//! Aegis Registry Program
//!
//! Stores RunReceipt commitments and verifier attestations on Solana.
//!
//! ## Features
//! - `post_receipt`: Anchor a receipt with full cryptographic commitment chain
//! - `submit_attestation`: Verifier attests to a receipt with verdict
//! - `finalize_receipt`: Finalize after quorum reached
//!
//! ## Commitment Fields (per spec)
//! - `receipt_hash`: SHA-256 of canonical receipt JSON
//! - `manifest_hash`: SHA-256 of RunManifest
//! - `policy_hash`: SHA-256 of SecurityPolicy
//! - `bundle_hash`: SHA-256 of proof bundle contents
//! - `ledger_root`: Merkle root of anchored ledger events

use anchor_lang::prelude::*;

declare_id!("Fg6PaFpoGXkYsidMpWTK6W2BeZ7FEfcYkg476zPFsLnS");

const MAX_URI_LEN: usize = 200;
const MAX_ATTESTATIONS: usize = 10;

#[program]
pub mod aegis_registry {
    use super::*;

    /// Post a new receipt commitment to the registry.
    ///
    /// Creates a ReceiptAccount PDA derived from the receipt hash.
    /// All hash fields form a cryptographic commitment chain for verification.
    pub fn post_receipt(
        ctx: Context<PostReceipt>,
        receipt_hash: [u8; 32],
        manifest_hash: [u8; 32],
        policy_hash: [u8; 32],
        bundle_hash: [u8; 32],
        bundle_uri: String,
        ledger_root: [u8; 32],
    ) -> Result<()> {
        require!(bundle_uri.len() <= MAX_URI_LEN, RegistryError::UriTooLong);

        let receipt = &mut ctx.accounts.receipt;
        receipt.submitter = ctx.accounts.submitter.key();
        receipt.receipt_hash = receipt_hash;
        receipt.manifest_hash = manifest_hash;
        receipt.policy_hash = policy_hash;
        receipt.bundle_hash = bundle_hash;
        receipt.bundle_uri = bundle_uri;
        receipt.ledger_root = ledger_root;
        receipt.status = ReceiptStatus::Pending;
        receipt.attestation_count = 0;
        receipt.created_at = Clock::get()?.unix_timestamp;
        receipt.updated_at = receipt.created_at;
        receipt.bump = ctx.bumps.receipt;

        emit!(ReceiptPosted {
            receipt_hash,
            manifest_hash,
            policy_hash,
            bundle_hash,
            ledger_root,
            submitter: ctx.accounts.submitter.key(),
            bundle_uri: receipt.bundle_uri.clone(),
        });

        Ok(())
    }

    /// Submit an attestation for a receipt.
    ///
    /// Verifiers submit Approve/Reject verdicts with optional proof pointer.
    pub fn submit_attestation(
        ctx: Context<SubmitAttestation>,
        receipt_hash: [u8; 32],
        verdict: AttestationVerdict,
        signature: Vec<u8>,
        proof_pointer: String,
    ) -> Result<()> {
        let receipt = &mut ctx.accounts.receipt;
        
        require!(
            receipt.status == ReceiptStatus::Pending,
            RegistryError::NotPending
        );
        require!(
            receipt.attestation_count < MAX_ATTESTATIONS as u8,
            RegistryError::TooManyAttestations
        );
        require!(
            signature.len() <= 64,
            RegistryError::SignatureTooLong
        );
        require!(
            proof_pointer.len() <= MAX_URI_LEN,
            RegistryError::UriTooLong
        );

        // Check verifier hasn't already attested
        for att in receipt.attestations.iter().take(receipt.attestation_count as usize) {
            require!(
                att.verifier != ctx.accounts.verifier.key(),
                RegistryError::AlreadyAttested
            );
        }

        let attestation = &mut ctx.accounts.attestation;
        attestation.receipt_id = receipt.key();
        attestation.verifier = ctx.accounts.verifier.key();
        attestation.verdict = verdict;
        attestation.signature = signature.clone();
        attestation.proof_pointer = proof_pointer.clone();
        attestation.timestamp = Clock::get()?.unix_timestamp;
        attestation.bump = ctx.bumps.attestation;

        // Record attestation reference in receipt
        let idx = receipt.attestation_count as usize;
        receipt.attestations[idx] = AttestationRef {
            verifier: ctx.accounts.verifier.key(),
            verdict,
        };
        receipt.attestation_count += 1;
        receipt.updated_at = Clock::get()?.unix_timestamp;

        emit!(AttestationSubmitted {
            receipt_hash,
            verifier: ctx.accounts.verifier.key(),
            verdict,
            proof_pointer: Some(proof_pointer),
        });

        Ok(())
    }

    /// Finalize a receipt after quorum is reached.
    ///
    /// Sets status to Verified or Quarantined based on attestation verdicts.
    pub fn finalize_receipt(ctx: Context<FinalizeReceipt>, quorum: u8) -> Result<()> {
        let receipt = &mut ctx.accounts.receipt;
        
        require!(
            receipt.status == ReceiptStatus::Pending,
            RegistryError::NotPending
        );
        require!(
            receipt.attestation_count >= quorum,
            RegistryError::QuorumNotReached
        );

        // Count verdicts
        let mut approve_count = 0u8;
        let mut reject_count = 0u8;

        for att in receipt.attestations.iter().take(receipt.attestation_count as usize) {
            match att.verdict {
                AttestationVerdict::Approve => approve_count += 1,
                AttestationVerdict::Reject => reject_count += 1,
            }
        }

        // Determine final status
        if reject_count > 0 && reject_count >= approve_count {
            receipt.status = ReceiptStatus::Quarantined;
        } else {
            receipt.status = ReceiptStatus::Verified;
        }
        
        receipt.updated_at = Clock::get()?.unix_timestamp;

        emit!(ReceiptFinalized {
            receipt_hash: receipt.receipt_hash,
            status: receipt.status,
            approve_count,
            reject_count,
        });

        Ok(())
    }

    /// Initialize the global policy configuration.
    pub fn initialize_config(
        ctx: Context<InitializeConfig>,
        default_policy_hash: [u8; 32],
        min_attestations: u8,
    ) -> Result<()> {
        let config = &mut ctx.accounts.config;
        config.authority = ctx.accounts.authority.key();
        config.default_policy_hash = default_policy_hash;
        config.min_attestations = min_attestations;
        config.total_receipts = 0;
        config.created_at = Clock::get()?.unix_timestamp;
        config.updated_at = config.created_at;
        config.bump = ctx.bumps.config;

        emit!(ConfigInitialized {
            authority: config.authority,
            default_policy_hash,
            min_attestations,
        });

        Ok(())
    }

    /// Update the global policy configuration.
    pub fn update_config(
        ctx: Context<UpdateConfig>,
        new_policy_hash: Option<[u8; 32]>,
        new_min_attestations: Option<u8>,
    ) -> Result<()> {
        let config = &mut ctx.accounts.config;

        if let Some(hash) = new_policy_hash {
            config.default_policy_hash = hash;
        }
        if let Some(min) = new_min_attestations {
            config.min_attestations = min;
        }
        config.updated_at = Clock::get()?.unix_timestamp;

        emit!(ConfigUpdated {
            default_policy_hash: config.default_policy_hash,
            min_attestations: config.min_attestations,
        });

        Ok(())
    }
}

// ============================================================================
// Accounts
// ============================================================================

#[derive(Accounts)]
#[instruction(receipt_hash: [u8; 32])]
pub struct PostReceipt<'info> {
    #[account(
        init,
        payer = submitter,
        space = ReceiptAccount::LEN,
        seeds = [b"receipt", receipt_hash.as_ref()],
        bump
    )]
    pub receipt: Account<'info, ReceiptAccount>,

    #[account(mut)]
    pub submitter: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(receipt_hash: [u8; 32])]
pub struct SubmitAttestation<'info> {
    #[account(
        mut,
        seeds = [b"receipt", receipt_hash.as_ref()],
        bump = receipt.bump
    )]
    pub receipt: Account<'info, ReceiptAccount>,

    #[account(
        init,
        payer = verifier,
        space = AttestationAccount::LEN,
        seeds = [b"attestation", receipt.key().as_ref(), verifier.key().as_ref()],
        bump
    )]
    pub attestation: Account<'info, AttestationAccount>,

    #[account(mut)]
    pub verifier: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct FinalizeReceipt<'info> {
    #[account(
        mut,
        seeds = [b"receipt", receipt.receipt_hash.as_ref()],
        bump = receipt.bump
    )]
    pub receipt: Account<'info, ReceiptAccount>,

    pub authority: Signer<'info>,
}

#[derive(Accounts)]
pub struct InitializeConfig<'info> {
    #[account(
        init,
        payer = authority,
        space = RegistryConfig::LEN,
        seeds = [b"config"],
        bump
    )]
    pub config: Account<'info, RegistryConfig>,

    #[account(mut)]
    pub authority: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct UpdateConfig<'info> {
    #[account(
        mut,
        seeds = [b"config"],
        bump = config.bump,
        has_one = authority
    )]
    pub config: Account<'info, RegistryConfig>,

    pub authority: Signer<'info>,
}

// ============================================================================
// State Accounts
// ============================================================================

#[account]
pub struct ReceiptAccount {
    /// Submitter who posted the receipt
    pub submitter: Pubkey,
    /// SHA-256 of canonical receipt JSON
    pub receipt_hash: [u8; 32],
    /// SHA-256 of RunManifest
    pub manifest_hash: [u8; 32],
    /// SHA-256 of SecurityPolicy
    pub policy_hash: [u8; 32],
    /// SHA-256 of proof bundle contents
    pub bundle_hash: [u8; 32],
    /// URI to proof bundle (IPFS, S3, etc.)
    pub bundle_uri: String,
    /// Merkle root of anchored ledger events
    pub ledger_root: [u8; 32],
    /// Current status of the receipt
    pub status: ReceiptStatus,
    /// Number of attestations received
    pub attestation_count: u8,
    /// Inline attestation references
    pub attestations: [AttestationRef; MAX_ATTESTATIONS],
    /// Unix timestamp of creation
    pub created_at: i64,
    /// Unix timestamp of last update
    pub updated_at: i64,
    /// PDA bump seed
    pub bump: u8,
}

impl ReceiptAccount {
    pub const LEN: usize = 8  // discriminator
        + 32  // submitter
        + 32  // receipt_hash
        + 32  // manifest_hash
        + 32  // policy_hash
        + 32  // bundle_hash
        + 4 + MAX_URI_LEN  // bundle_uri (String)
        + 32  // ledger_root
        + 1   // status
        + 1   // attestation_count
        + MAX_ATTESTATIONS * AttestationRef::LEN  // attestations
        + 8   // created_at
        + 8   // updated_at
        + 1;  // bump
}

#[account]
pub struct AttestationAccount {
    /// Receipt this attestation is for
    pub receipt_id: Pubkey,
    /// Verifier who submitted the attestation
    pub verifier: Pubkey,
    /// Verdict (Approve/Reject)
    pub verdict: AttestationVerdict,
    /// Ed25519 signature over receipt hash
    pub signature: Vec<u8>,
    /// Pointer to detailed proof (IPFS, S3)
    pub proof_pointer: String,
    /// Unix timestamp
    pub timestamp: i64,
    /// PDA bump seed
    pub bump: u8,
}

impl AttestationAccount {
    pub const LEN: usize = 8  // discriminator
        + 32  // receipt_id
        + 32  // verifier
        + 1   // verdict
        + 4 + 64  // signature (Vec<u8> with max 64 bytes)
        + 4 + MAX_URI_LEN  // proof_pointer (String)
        + 8   // timestamp
        + 1;  // bump
}

#[account]
pub struct RegistryConfig {
    /// Authority who can update config
    pub authority: Pubkey,
    /// Default policy hash for the network
    pub default_policy_hash: [u8; 32],
    /// Minimum attestations required for finalization
    pub min_attestations: u8,
    /// Total receipts posted (counter)
    pub total_receipts: u64,
    /// Creation timestamp
    pub created_at: i64,
    /// Last update timestamp
    pub updated_at: i64,
    /// PDA bump seed
    pub bump: u8,
}

impl RegistryConfig {
    pub const LEN: usize = 8 + 32 + 32 + 1 + 8 + 8 + 8 + 1;
}

// ============================================================================
// Types
// ============================================================================

/// Status of a receipt in the registry (per spec)
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Default)]
pub enum ReceiptStatus {
    /// Awaiting verifier attestations
    #[default]
    Pending,
    /// Verified by quorum of approvals
    Verified,
    /// Quarantined due to rejections
    Quarantined,
}

/// Verifier attestation verdict (per spec)
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Default)]
pub enum AttestationVerdict {
    /// Reject the receipt
    Reject,
    /// Approve the receipt
    #[default]
    Approve,
}

/// Inline attestation reference stored in receipt
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Default)]
pub struct AttestationRef {
    pub verifier: Pubkey,
    pub verdict: AttestationVerdict,
}

impl AttestationRef {
    pub const LEN: usize = 32 + 1;
}

// ============================================================================
// Events
// ============================================================================

#[event]
pub struct ReceiptPosted {
    pub receipt_hash: [u8; 32],
    pub manifest_hash: [u8; 32],
    pub policy_hash: [u8; 32],
    pub bundle_hash: [u8; 32],
    pub ledger_root: [u8; 32],
    pub submitter: Pubkey,
    pub bundle_uri: String,
}

#[event]
pub struct AttestationSubmitted {
    pub receipt_hash: [u8; 32],
    pub verifier: Pubkey,
    pub verdict: AttestationVerdict,
    pub proof_pointer: Option<String>,
}

#[event]
pub struct ReceiptFinalized {
    pub receipt_hash: [u8; 32],
    pub status: ReceiptStatus,
    pub approve_count: u8,
    pub reject_count: u8,
}

#[event]
pub struct ConfigInitialized {
    pub authority: Pubkey,
    pub default_policy_hash: [u8; 32],
    pub min_attestations: u8,
}

#[event]
pub struct ConfigUpdated {
    pub default_policy_hash: [u8; 32],
    pub min_attestations: u8,
}

// ============================================================================
// Errors
// ============================================================================

#[error_code]
pub enum RegistryError {
    #[msg("Bundle URI exceeds maximum length")]
    UriTooLong,
    #[msg("Receipt is not in pending status")]
    NotPending,
    #[msg("Maximum attestations reached")]
    TooManyAttestations,
    #[msg("Verifier has already attested")]
    AlreadyAttested,
    #[msg("Quorum not reached")]
    QuorumNotReached,
    #[msg("Signature too long (max 64 bytes)")]
    SignatureTooLong,
}
