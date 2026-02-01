//! Aegis Fee Market Program
//!
//! Marketplace for builder offers, verification tasks, and settlement.
//!
//! ## Features
//! ### Offers
//! - `offer_create`: Create a builder/verifier/responder offer
//! - `offer_update`: Update offer parameters
//! - `offer_retire`: Retire an offer
//!
//! ### Tasks
//! - `task_create`: Create a task referencing an offer
//! - `task_claim`: Claim a task for execution
//! - `task_complete`: Mark task as completed with receipt
//! - `task_finalize`: Finalize after verification quorum
//!
//! ## Settlement
//! Uses native SOL for bounties (production will use USDC via SPL).

use anchor_lang::prelude::*;

declare_id!("Fg6PaFpoGXkYsidMpWTK6W2BeZ7FEfcYkg476zPFsLnU");

const MAX_VERIFIERS: usize = 10;
const MAX_POLICY_HASHES: usize = 5;
const DEFAULT_QUORUM: u8 = 2;
const DEADLINE_EXTENSION: i64 = 60 * 60;
const BUILDER_SHARE_BPS: u64 = 7000;

#[program]
pub mod aegis_fee_market {
    use super::*;

    // ========================================================================
    // Initialization
    // ========================================================================

    pub fn initialize(
        ctx: Context<Initialize>,
        default_quorum: u8,
        min_bounty: u64,
    ) -> Result<()> {
        let config = &mut ctx.accounts.config;
        config.authority = ctx.accounts.authority.key();
        config.default_quorum = default_quorum;
        config.min_bounty = min_bounty;
        config.total_offers = 0;
        config.total_tasks = 0;
        config.total_bounties_paid = 0;
        config.bump = ctx.bumps.config;
        Ok(())
    }

    // ========================================================================
    // Offer Management (per spec)
    // ========================================================================

    /// Create a new offer (Builder, Verifier, or Responder).
    pub fn offer_create(
        ctx: Context<OfferCreate>,
        offer_type: OfferType,
        capabilities_hash: [u8; 32],
        price_model: PriceModel,
        price: u64,
        min_stake: u64,
        sla_latency_seconds: u64,
        max_runtime_seconds: u64,
        policy_hashes_allowed: Vec<[u8; 32]>,
    ) -> Result<()> {
        require!(
            policy_hashes_allowed.len() <= MAX_POLICY_HASHES,
            FeeMarketError::TooManyPolicies
        );

        let config = &mut ctx.accounts.config;
        let offer = &mut ctx.accounts.offer;

        offer.offer_id = offer.key();
        offer.owner = ctx.accounts.owner.key();
        offer.offer_type = offer_type;
        offer.capabilities_hash = capabilities_hash;
        offer.price_model = price_model;
        offer.price = price;
        offer.min_stake = min_stake;
        offer.sla_latency_seconds = sla_latency_seconds;
        offer.max_runtime_seconds = max_runtime_seconds;
        offer.status = OfferStatus::Active;
        offer.created_at = Clock::get()?.unix_timestamp;
        offer.updated_at = offer.created_at;
        offer.bump = ctx.bumps.offer;

        // Copy policy hashes
        for (i, hash) in policy_hashes_allowed.iter().enumerate() {
            if i < MAX_POLICY_HASHES {
                offer.policy_hashes_allowed[i] = *hash;
            }
        }
        offer.policy_hash_count = policy_hashes_allowed.len() as u8;

        config.total_offers += 1;

        emit!(OfferCreated {
            offer_id: offer.offer_id,
            owner: offer.owner,
            offer_type,
            price_model,
            price,
        });

        Ok(())
    }

    /// Update an existing offer.
    pub fn offer_update(
        ctx: Context<OfferUpdate>,
        status: Option<OfferStatus>,
        price: Option<u64>,
        sla_latency_seconds: Option<u64>,
        max_runtime_seconds: Option<u64>,
    ) -> Result<()> {
        let offer = &mut ctx.accounts.offer;

        require!(
            offer.status != OfferStatus::Retired,
            FeeMarketError::OfferRetired
        );

        if let Some(s) = status {
            require!(
                s != OfferStatus::Retired,
                FeeMarketError::UseRetireInstruction
            );
            offer.status = s;
        }
        if let Some(p) = price {
            offer.price = p;
        }
        if let Some(s) = sla_latency_seconds {
            offer.sla_latency_seconds = s;
        }
        if let Some(m) = max_runtime_seconds {
            offer.max_runtime_seconds = m;
        }

        offer.updated_at = Clock::get()?.unix_timestamp;

        emit!(OfferUpdated {
            offer_id: offer.offer_id,
            status: offer.status,
            price: offer.price,
        });

        Ok(())
    }

    /// Retire an offer permanently.
    pub fn offer_retire(ctx: Context<OfferRetire>) -> Result<()> {
        let offer = &mut ctx.accounts.offer;

        require!(
            offer.status != OfferStatus::Retired,
            FeeMarketError::OfferRetired
        );

        offer.status = OfferStatus::Retired;
        offer.updated_at = Clock::get()?.unix_timestamp;

        emit!(OfferRetired {
            offer_id: offer.offer_id,
        });

        Ok(())
    }

    // ========================================================================
    // Task Management (per spec)
    // ========================================================================

    /// Create a task referencing an offer.
    pub fn task_create(
        ctx: Context<TaskCreate>,
        manifest_hash: [u8; 32],
        policy_hash: [u8; 32],
        bundle_requirements_hash: [u8; 32],
        deadline_ts: i64,
        escrow_amount: u64,
        verifier_quorum: u8,
    ) -> Result<()> {
        let config = &mut ctx.accounts.config;
        let offer = &ctx.accounts.offer;

        require!(
            offer.status == OfferStatus::Active,
            FeeMarketError::OfferNotActive
        );
        require!(
            escrow_amount >= config.min_bounty,
            FeeMarketError::BountyTooLow
        );
        require!(
            escrow_amount >= offer.price,
            FeeMarketError::BountyBelowOfferPrice
        );

        // Verify policy is allowed by offer
        let mut policy_allowed = offer.policy_hash_count == 0; // Empty = any policy
        for i in 0..offer.policy_hash_count as usize {
            if offer.policy_hashes_allowed[i] == policy_hash {
                policy_allowed = true;
                break;
            }
        }
        require!(policy_allowed, FeeMarketError::PolicyNotAllowed);

        // Transfer escrow
        let cpi_context = CpiContext::new(
            ctx.accounts.system_program.to_account_info(),
            anchor_lang::system_program::Transfer {
                from: ctx.accounts.requester.to_account_info(),
                to: ctx.accounts.escrow_vault.to_account_info(),
            },
        );
        anchor_lang::system_program::transfer(cpi_context, escrow_amount)?;

        let task = &mut ctx.accounts.task;
        task.task_id = task.key();
        task.offer_id = offer.offer_id;
        task.requester = ctx.accounts.requester.key();
        task.manifest_hash = manifest_hash;
        task.policy_hash = policy_hash;
        task.bundle_requirements_hash = bundle_requirements_hash;
        task.deadline_ts = deadline_ts;
        task.status = TaskStatus::Open;
        task.escrow_amount = escrow_amount;
        task.verifier_quorum = verifier_quorum;
        task.created_at = Clock::get()?.unix_timestamp;
        task.updated_at = task.created_at;
        task.bump = ctx.bumps.task;

        config.total_tasks += 1;

        emit!(TaskCreated {
            task_id: task.task_id,
            offer_id: task.offer_id,
            requester: task.requester,
            manifest_hash,
            policy_hash,
            escrow_amount,
            deadline_ts,
        });

        Ok(())
    }

    /// Claim a task for execution.
    pub fn task_claim(ctx: Context<TaskClaim>) -> Result<()> {
        let task = &mut ctx.accounts.task;
        let now = Clock::get()?.unix_timestamp;

        require!(
            task.status == TaskStatus::Open,
            FeeMarketError::TaskNotOpen
        );
        require!(now < task.deadline_ts, FeeMarketError::DeadlinePassed);
        require!(task.claimer.is_none(), FeeMarketError::AlreadyClaimed);

        task.claimer = Some(ctx.accounts.claimer.key());
        task.status = TaskStatus::Claimed;
        task.claimed_at = Some(now);
        task.updated_at = now;

        emit!(TaskClaimed {
            task_id: task.task_id,
            claimer: ctx.accounts.claimer.key(),
        });

        Ok(())
    }

    /// Complete a task with receipt hash.
    pub fn task_complete(
        ctx: Context<TaskComplete>,
        receipt_hash: [u8; 32],
    ) -> Result<()> {
        let task = &mut ctx.accounts.task;
        let now = Clock::get()?.unix_timestamp;

        require!(
            task.status == TaskStatus::Claimed ||
            task.status == TaskStatus::Running,
            FeeMarketError::TaskNotClaimable
        );
        require!(
            task.claimer == Some(ctx.accounts.claimer.key()),
            FeeMarketError::NotClaimer
        );

        task.receipt_hash = Some(receipt_hash);
        task.status = TaskStatus::Completed;
        task.completed_at = Some(now);
        task.updated_at = now;

        emit!(TaskCompleted {
            task_id: task.task_id,
            claimer: ctx.accounts.claimer.key(),
            receipt_hash,
        });

        Ok(())
    }

    /// Submit verification attestation for a task.
    pub fn task_attest(
        ctx: Context<TaskAttest>,
        verdict: TaskVerdict,
    ) -> Result<()> {
        let task = &mut ctx.accounts.task;
        let now = Clock::get()?.unix_timestamp;

        require!(
            task.status == TaskStatus::Completed,
            FeeMarketError::TaskNotCompleted
        );
        require!(
            task.attestation_count < MAX_VERIFIERS as u8,
            FeeMarketError::TooManyVerifiers
        );

        // Check verifier hasn't already attested
        for att in task.attestations.iter().take(task.attestation_count as usize) {
            require!(
                att.verifier != ctx.accounts.verifier.key(),
                FeeMarketError::AlreadyAttested
            );
        }

        let idx = task.attestation_count as usize;
        task.attestations[idx] = TaskAttestation {
            verifier: ctx.accounts.verifier.key(),
            verdict,
            timestamp: now,
        };
        task.attestation_count += 1;
        task.updated_at = now;

        emit!(TaskAttested {
            task_id: task.task_id,
            verifier: ctx.accounts.verifier.key(),
            verdict,
        });

        Ok(())
    }

    /// Finalize task after verification quorum.
    pub fn task_finalize(
        ctx: Context<TaskFinalize>,
        quorum: u8,
    ) -> Result<()> {
        let task = &mut ctx.accounts.task;
        let config = &mut ctx.accounts.config;
        let now = Clock::get()?.unix_timestamp;

        require!(
            task.status == TaskStatus::Completed,
            FeeMarketError::TaskNotCompleted
        );
        require!(
            task.attestation_count >= quorum,
            FeeMarketError::QuorumNotReached
        );

        // Count verdicts
        let mut approve_count = 0u8;
        let mut reject_count = 0u8;
        for att in task.attestations.iter().take(task.attestation_count as usize) {
            match att.verdict {
                TaskVerdict::Approve => approve_count += 1,
                TaskVerdict::Reject => reject_count += 1,
            }
        }

        let passed = approve_count > reject_count;
        task.status = if passed {
            TaskStatus::Verified
        } else {
            TaskStatus::Rejected
        };

        // Calculate payouts
        let builder_payout = if passed {
            task.escrow_amount * BUILDER_SHARE_BPS / 10000
        } else {
            0
        };
        let verifier_pool = task.escrow_amount - builder_payout;
        let per_verifier = if task.attestation_count > 0 {
            verifier_pool / task.attestation_count as u64
        } else {
            0
        };

        task.builder_payout = builder_payout;
        task.verifier_payout_each = per_verifier;
        task.finalized_at = Some(now);
        task.updated_at = now;

        config.total_bounties_paid = config.total_bounties_paid
            .saturating_add(task.escrow_amount);

        emit!(TaskFinalized {
            task_id: task.task_id,
            passed,
            approve_count,
            reject_count,
            builder_payout,
            verifier_payout_each: per_verifier,
        });

        Ok(())
    }

    /// Settle task - release escrow to builder.
    pub fn task_settle_builder(ctx: Context<TaskSettleBuilder>) -> Result<()> {
        let task = &mut ctx.accounts.task;

        require!(
            task.status == TaskStatus::Verified ||
            task.status == TaskStatus::Settled,
            FeeMarketError::TaskNotVerified
        );
        require!(task.builder_payout > 0, FeeMarketError::NoPayout);
        require!(!task.builder_paid, FeeMarketError::AlreadyPaid);

        // Transfer from escrow to builder (claimer)
        let claimer = task.claimer.ok_or(FeeMarketError::NoClaimer)?;
        require!(
            ctx.accounts.builder.key() == claimer,
            FeeMarketError::NotClaimer
        );

        **ctx.accounts.escrow_vault.try_borrow_mut_lamports()? -= task.builder_payout;
        **ctx.accounts.builder.try_borrow_mut_lamports()? += task.builder_payout;

        task.builder_paid = true;
        task.updated_at = Clock::get()?.unix_timestamp;

        if task.verifier_paid_count == task.attestation_count {
            task.status = TaskStatus::Settled;
        }

        emit!(BuilderSettled {
            task_id: task.task_id,
            builder: claimer,
            amount: task.builder_payout,
        });

        Ok(())
    }

    /// Settle task - release escrow share to verifier.
    pub fn task_settle_verifier(ctx: Context<TaskSettleVerifier>) -> Result<()> {
        let task = &mut ctx.accounts.task;

        require!(
            task.status == TaskStatus::Verified ||
            task.status == TaskStatus::Settled,
            FeeMarketError::TaskNotVerified
        );
        require!(task.verifier_payout_each > 0, FeeMarketError::NoPayout);

        // Find verifier's attestation
        let verifier_key = ctx.accounts.verifier.key();
        let mut found = false;
        let mut att_idx = 0usize;
        for (i, att) in task.attestations.iter().enumerate().take(task.attestation_count as usize) {
            if att.verifier == verifier_key {
                found = true;
                att_idx = i;
                break;
            }
        }
        require!(found, FeeMarketError::NotParticipant);
        require!(!task.verifier_paid[att_idx], FeeMarketError::AlreadyPaid);

        **ctx.accounts.escrow_vault.try_borrow_mut_lamports()? -= task.verifier_payout_each;
        **ctx.accounts.verifier.try_borrow_mut_lamports()? += task.verifier_payout_each;

        task.verifier_paid[att_idx] = true;
        task.verifier_paid_count += 1;
        task.updated_at = Clock::get()?.unix_timestamp;

        if task.builder_paid && task.verifier_paid_count == task.attestation_count {
            task.status = TaskStatus::Settled;
        }

        emit!(VerifierSettled {
            task_id: task.task_id,
            verifier: verifier_key,
            amount: task.verifier_payout_each,
        });

        Ok(())
    }
}

// ============================================================================
// Accounts
// ============================================================================

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(
        init,
        payer = authority,
        space = FeeMarketConfig::LEN,
        seeds = [b"config"],
        bump
    )]
    pub config: Account<'info, FeeMarketConfig>,

    #[account(mut)]
    pub authority: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct OfferCreate<'info> {
    #[account(
        mut,
        seeds = [b"config"],
        bump = config.bump
    )]
    pub config: Account<'info, FeeMarketConfig>,

    #[account(
        init,
        payer = owner,
        space = OfferAccount::LEN,
        seeds = [b"offer", owner.key().as_ref(), &config.total_offers.to_le_bytes()],
        bump
    )]
    pub offer: Account<'info, OfferAccount>,

    #[account(mut)]
    pub owner: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct OfferUpdate<'info> {
    #[account(
        mut,
        has_one = owner
    )]
    pub offer: Account<'info, OfferAccount>,

    pub owner: Signer<'info>,
}

#[derive(Accounts)]
pub struct OfferRetire<'info> {
    #[account(
        mut,
        has_one = owner
    )]
    pub offer: Account<'info, OfferAccount>,

    pub owner: Signer<'info>,
}

#[derive(Accounts)]
#[instruction(manifest_hash: [u8; 32])]
pub struct TaskCreate<'info> {
    #[account(
        mut,
        seeds = [b"config"],
        bump = config.bump
    )]
    pub config: Account<'info, FeeMarketConfig>,

    pub offer: Account<'info, OfferAccount>,

    #[account(
        init,
        payer = requester,
        space = TaskAccount::LEN,
        seeds = [b"task", manifest_hash.as_ref()],
        bump
    )]
    pub task: Account<'info, TaskAccount>,

    /// CHECK: Escrow vault PDA
    #[account(
        mut,
        seeds = [b"escrow", task.key().as_ref()],
        bump
    )]
    pub escrow_vault: UncheckedAccount<'info>,

    #[account(mut)]
    pub requester: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct TaskClaim<'info> {
    #[account(mut)]
    pub task: Account<'info, TaskAccount>,

    pub claimer: Signer<'info>,
}

#[derive(Accounts)]
pub struct TaskComplete<'info> {
    #[account(mut)]
    pub task: Account<'info, TaskAccount>,

    pub claimer: Signer<'info>,
}

#[derive(Accounts)]
pub struct TaskAttest<'info> {
    #[account(mut)]
    pub task: Account<'info, TaskAccount>,

    pub verifier: Signer<'info>,
}

#[derive(Accounts)]
pub struct TaskFinalize<'info> {
    #[account(
        mut,
        seeds = [b"config"],
        bump = config.bump
    )]
    pub config: Account<'info, FeeMarketConfig>,

    #[account(mut)]
    pub task: Account<'info, TaskAccount>,

    pub authority: Signer<'info>,
}

#[derive(Accounts)]
pub struct TaskSettleBuilder<'info> {
    #[account(mut)]
    pub task: Account<'info, TaskAccount>,

    /// CHECK: Escrow vault
    #[account(
        mut,
        seeds = [b"escrow", task.key().as_ref()],
        bump
    )]
    pub escrow_vault: UncheckedAccount<'info>,

    #[account(mut)]
    pub builder: Signer<'info>,
}

#[derive(Accounts)]
pub struct TaskSettleVerifier<'info> {
    #[account(mut)]
    pub task: Account<'info, TaskAccount>,

    /// CHECK: Escrow vault
    #[account(
        mut,
        seeds = [b"escrow", task.key().as_ref()],
        bump
    )]
    pub escrow_vault: UncheckedAccount<'info>,

    #[account(mut)]
    pub verifier: Signer<'info>,
}

// ============================================================================
// State Accounts
// ============================================================================

#[account]
pub struct FeeMarketConfig {
    pub authority: Pubkey,
    pub default_quorum: u8,
    pub min_bounty: u64,
    pub total_offers: u64,
    pub total_tasks: u64,
    pub total_bounties_paid: u64,
    pub bump: u8,
}

impl FeeMarketConfig {
    pub const LEN: usize = 8 + 32 + 1 + 8 + 8 + 8 + 8 + 1;
}

/// Offer account (per spec)
#[account]
pub struct OfferAccount {
    /// Unique offer identifier
    pub offer_id: Pubkey,
    /// Owner of the offer
    pub owner: Pubkey,
    /// Type: Builder, Verifier, or Responder
    pub offer_type: OfferType,
    /// Hash of capabilities manifest
    pub capabilities_hash: [u8; 32],
    /// Pricing model
    pub price_model: PriceModel,
    /// Price in lamports (per unit based on model)
    pub price: u64,
    /// Minimum stake required to use this offer
    pub min_stake: u64,
    /// SLA latency in seconds
    pub sla_latency_seconds: u64,
    /// Maximum runtime in seconds
    pub max_runtime_seconds: u64,
    /// Allowed policy hashes (empty = any)
    pub policy_hashes_allowed: [[u8; 32]; MAX_POLICY_HASHES],
    /// Count of policy hashes
    pub policy_hash_count: u8,
    /// Current status
    pub status: OfferStatus,
    /// Creation timestamp
    pub created_at: i64,
    /// Last update timestamp
    pub updated_at: i64,
    /// PDA bump
    pub bump: u8,
}

impl OfferAccount {
    pub const LEN: usize = 8  // discriminator
        + 32  // offer_id
        + 32  // owner
        + 1   // offer_type
        + 32  // capabilities_hash
        + 1   // price_model
        + 8   // price
        + 8   // min_stake
        + 8   // sla_latency_seconds
        + 8   // max_runtime_seconds
        + MAX_POLICY_HASHES * 32  // policy_hashes_allowed
        + 1   // policy_hash_count
        + 1   // status
        + 8   // created_at
        + 8   // updated_at
        + 1;  // bump
}

/// Task account (per spec)
#[account]
pub struct TaskAccount {
    /// Unique task identifier
    pub task_id: Pubkey,
    /// Reference to offer
    pub offer_id: Pubkey,
    /// Requester who created the task
    pub requester: Pubkey,
    /// Hash of the manifest to execute
    pub manifest_hash: [u8; 32],
    /// Hash of the security policy
    pub policy_hash: [u8; 32],
    /// Hash of bundle requirements
    pub bundle_requirements_hash: [u8; 32],
    /// Deadline timestamp
    pub deadline_ts: i64,
    /// Current status
    pub status: TaskStatus,
    /// Escrowed amount in lamports
    pub escrow_amount: u64,
    /// Required verifier quorum
    pub verifier_quorum: u8,
    /// Claimer (builder) who claimed the task
    pub claimer: Option<Pubkey>,
    /// Receipt hash after completion
    pub receipt_hash: Option<[u8; 32]>,
    /// Attestations received
    pub attestations: [TaskAttestation; MAX_VERIFIERS],
    /// Count of attestations
    pub attestation_count: u8,
    /// Builder payout amount
    pub builder_payout: u64,
    /// Per-verifier payout amount
    pub verifier_payout_each: u64,
    /// Builder paid flag
    pub builder_paid: bool,
    /// Verifier paid flags
    pub verifier_paid: [bool; MAX_VERIFIERS],
    /// Count of verifiers paid
    pub verifier_paid_count: u8,
    /// Creation timestamp
    pub created_at: i64,
    /// Claim timestamp
    pub claimed_at: Option<i64>,
    /// Completion timestamp
    pub completed_at: Option<i64>,
    /// Finalization timestamp
    pub finalized_at: Option<i64>,
    /// Last update timestamp
    pub updated_at: i64,
    /// PDA bump
    pub bump: u8,
}

impl TaskAccount {
    pub const LEN: usize = 8  // discriminator
        + 32  // task_id
        + 32  // offer_id
        + 32  // requester
        + 32  // manifest_hash
        + 32  // policy_hash
        + 32  // bundle_requirements_hash
        + 8   // deadline_ts
        + 1   // status
        + 8   // escrow_amount
        + 1   // verifier_quorum
        + 1 + 32  // claimer (Option<Pubkey>)
        + 1 + 32  // receipt_hash (Option<[u8; 32]>)
        + MAX_VERIFIERS * TaskAttestation::LEN  // attestations
        + 1   // attestation_count
        + 8   // builder_payout
        + 8   // verifier_payout_each
        + 1   // builder_paid
        + MAX_VERIFIERS  // verifier_paid
        + 1   // verifier_paid_count
        + 8   // created_at
        + 1 + 8  // claimed_at
        + 1 + 8  // completed_at
        + 1 + 8  // finalized_at
        + 8   // updated_at
        + 1;  // bump
}

// ============================================================================
// Types
// ============================================================================

/// Offer type (per spec)
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Default)]
pub enum OfferType {
    #[default]
    Builder,
    Verifier,
    Responder,
}

/// Price model (per spec)
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Default)]
pub enum PriceModel {
    #[default]
    Fixed,
    PerMinute,
    PerArtifact,
}

/// Offer status (per spec)
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Default)]
pub enum OfferStatus {
    #[default]
    Active,
    Paused,
    Retired,
}

/// Task status (per spec)
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Default)]
pub enum TaskStatus {
    #[default]
    Open,
    Claimed,
    Running,
    Completed,
    Verified,
    Rejected,
    Settled,
}

/// Task verdict
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Default)]
pub enum TaskVerdict {
    #[default]
    Reject,
    Approve,
}

/// Task attestation reference
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Default)]
pub struct TaskAttestation {
    pub verifier: Pubkey,
    pub verdict: TaskVerdict,
    pub timestamp: i64,
}

impl TaskAttestation {
    pub const LEN: usize = 32 + 1 + 8;
}

// ============================================================================
// Events
// ============================================================================

#[event]
pub struct OfferCreated {
    pub offer_id: Pubkey,
    pub owner: Pubkey,
    pub offer_type: OfferType,
    pub price_model: PriceModel,
    pub price: u64,
}

#[event]
pub struct OfferUpdated {
    pub offer_id: Pubkey,
    pub status: OfferStatus,
    pub price: u64,
}

#[event]
pub struct OfferRetired {
    pub offer_id: Pubkey,
}

#[event]
pub struct TaskCreated {
    pub task_id: Pubkey,
    pub offer_id: Pubkey,
    pub requester: Pubkey,
    pub manifest_hash: [u8; 32],
    pub policy_hash: [u8; 32],
    pub escrow_amount: u64,
    pub deadline_ts: i64,
}

#[event]
pub struct TaskClaimed {
    pub task_id: Pubkey,
    pub claimer: Pubkey,
}

#[event]
pub struct TaskCompleted {
    pub task_id: Pubkey,
    pub claimer: Pubkey,
    pub receipt_hash: [u8; 32],
}

#[event]
pub struct TaskAttested {
    pub task_id: Pubkey,
    pub verifier: Pubkey,
    pub verdict: TaskVerdict,
}

#[event]
pub struct TaskFinalized {
    pub task_id: Pubkey,
    pub passed: bool,
    pub approve_count: u8,
    pub reject_count: u8,
    pub builder_payout: u64,
    pub verifier_payout_each: u64,
}

#[event]
pub struct BuilderSettled {
    pub task_id: Pubkey,
    pub builder: Pubkey,
    pub amount: u64,
}

#[event]
pub struct VerifierSettled {
    pub task_id: Pubkey,
    pub verifier: Pubkey,
    pub amount: u64,
}

// ============================================================================
// Errors
// ============================================================================

#[error_code]
pub enum FeeMarketError {
    #[msg("Bounty is below minimum")]
    BountyTooLow,
    #[msg("Bounty is below offer price")]
    BountyBelowOfferPrice,
    #[msg("Policy not allowed by offer")]
    PolicyNotAllowed,
    #[msg("Too many policy hashes")]
    TooManyPolicies,
    #[msg("Offer is retired")]
    OfferRetired,
    #[msg("Offer is not active")]
    OfferNotActive,
    #[msg("Use offer_retire instruction")]
    UseRetireInstruction,
    #[msg("Task is not open")]
    TaskNotOpen,
    #[msg("Task is not claimable")]
    TaskNotClaimable,
    #[msg("Task is not completed")]
    TaskNotCompleted,
    #[msg("Task is not verified")]
    TaskNotVerified,
    #[msg("Deadline has passed")]
    DeadlinePassed,
    #[msg("Too many verifiers")]
    TooManyVerifiers,
    #[msg("Already claimed")]
    AlreadyClaimed,
    #[msg("Already attested")]
    AlreadyAttested,
    #[msg("Not the claimer")]
    NotClaimer,
    #[msg("No claimer set")]
    NoClaimer,
    #[msg("Quorum not reached")]
    QuorumNotReached,
    #[msg("No payout available")]
    NoPayout,
    #[msg("Already paid")]
    AlreadyPaid,
    #[msg("Not a participant")]
    NotParticipant,
}
