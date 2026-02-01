//! Aegis Staking Program
//!
//! Manages verifier staking, unbonding, slashing, and jailing.
//! Uses native SOL for staking (production will use SPL tokens).

use anchor_lang::prelude::*;

declare_id!("Fg6PaFpoGXkYsidMpWTK6W2BeZ7FEfcYkg476zPFsLnT");

/// Unbonding period in seconds (7 days)
const UNBONDING_PERIOD: i64 = 7 * 24 * 60 * 60;

/// Minimum stake in lamports (0.1 SOL)
const MIN_STAKE: u64 = 100_000_000;

/// Slash percentage for double-signing (10%)
const DOUBLE_SIGN_SLASH_BPS: u64 = 1000;

/// Jail duration in seconds (24 hours)
const JAIL_DURATION: i64 = 24 * 60 * 60;

#[program]
pub mod aegis_staking {
    use super::*;

    pub fn initialize(
        ctx: Context<Initialize>,
        min_stake: u64,
        unbonding_period: i64,
    ) -> Result<()> {
        let config = &mut ctx.accounts.config;
        config.authority = ctx.accounts.authority.key();
        config.min_stake = min_stake;
        config.unbonding_period = unbonding_period;
        config.total_staked = 0;
        config.bump = ctx.bumps.config;
        Ok(())
    }

    pub fn stake(ctx: Context<Stake>, amount: u64) -> Result<()> {
        let config = &ctx.accounts.config;
        let stake_account = &mut ctx.accounts.stake_account;

        let new_total = stake_account.amount.checked_add(amount)
            .ok_or(StakingError::Overflow)?;
        require!(new_total >= config.min_stake, StakingError::BelowMinimumStake);

        // Transfer SOL to vault
        let cpi_context = CpiContext::new(
            ctx.accounts.system_program.to_account_info(),
            anchor_lang::system_program::Transfer {
                from: ctx.accounts.user.to_account_info(),
                to: ctx.accounts.vault.to_account_info(),
            },
        );
        anchor_lang::system_program::transfer(cpi_context, amount)?;

        stake_account.owner = ctx.accounts.user.key();
        stake_account.amount = new_total;
        stake_account.staked_at = Clock::get()?.unix_timestamp;
        stake_account.status = StakeStatus::Active;
        stake_account.bump = ctx.bumps.stake_account;

        let config = &mut ctx.accounts.config;
        config.total_staked = config.total_staked.checked_add(amount)
            .ok_or(StakingError::Overflow)?;

        emit!(Staked {
            verifier: ctx.accounts.user.key(),
            amount,
            total_staked: stake_account.amount,
        });

        Ok(())
    }

    pub fn begin_unbond(ctx: Context<BeginUnbond>, amount: u64) -> Result<()> {
        let stake_account = &mut ctx.accounts.stake_account;
        
        require!(
            matches!(stake_account.status, StakeStatus::Active),
            StakingError::NotActive
        );
        require!(stake_account.amount >= amount, StakingError::InsufficientStake);

        let remaining = stake_account.amount.checked_sub(amount)
            .ok_or(StakingError::Overflow)?;
        require!(
            remaining == 0 || remaining >= ctx.accounts.config.min_stake,
            StakingError::BelowMinimumStake
        );

        let unbond = &mut ctx.accounts.unbond_account;
        unbond.stake_account = stake_account.key();
        unbond.amount = amount;
        unbond.start_time = Clock::get()?.unix_timestamp;
        unbond.end_time = unbond.start_time + ctx.accounts.config.unbonding_period;
        unbond.bump = ctx.bumps.unbond_account;

        stake_account.amount = remaining;
        stake_account.unbonding_amount = stake_account.unbonding_amount
            .checked_add(amount)
            .ok_or(StakingError::Overflow)?;
        stake_account.unbond_nonce += 1;

        if remaining == 0 {
            stake_account.status = StakeStatus::Unbonding;
        }

        emit!(UnbondStarted {
            verifier: stake_account.owner,
            amount,
            end_time: unbond.end_time,
        });

        Ok(())
    }

    pub fn complete_unbond(ctx: Context<CompleteUnbond>) -> Result<()> {
        let unbond = &ctx.accounts.unbond_account;
        let stake_account = &mut ctx.accounts.stake_account;

        let now = Clock::get()?.unix_timestamp;
        require!(now >= unbond.end_time, StakingError::UnbondingNotComplete);

        let vault_lamports = ctx.accounts.vault.lamports();
        require!(vault_lamports >= unbond.amount, StakingError::InsufficientFunds);

        **ctx.accounts.vault.to_account_info().try_borrow_mut_lamports()? -= unbond.amount;
        **ctx.accounts.user.to_account_info().try_borrow_mut_lamports()? += unbond.amount;

        stake_account.unbonding_amount = stake_account.unbonding_amount
            .checked_sub(unbond.amount)
            .ok_or(StakingError::Overflow)?;

        if stake_account.amount == 0 && stake_account.unbonding_amount == 0 {
            stake_account.status = StakeStatus::Withdrawn;
        }

        let config = &mut ctx.accounts.config;
        config.total_staked = config.total_staked.checked_sub(unbond.amount)
            .ok_or(StakingError::Overflow)?;

        emit!(UnbondCompleted {
            verifier: stake_account.owner,
            amount: unbond.amount,
        });

        Ok(())
    }

    pub fn slash_double_sign(
        ctx: Context<SlashDoubleSign>,
        _receipt_hash: [u8; 32],
        attestation_1: AttestationProof,
        attestation_2: AttestationProof,
    ) -> Result<()> {
        let stake_account = &mut ctx.accounts.stake_account;

        require!(
            attestation_1.receipt_hash == attestation_2.receipt_hash,
            StakingError::InvalidProof
        );
        require!(
            attestation_1.verdict != attestation_2.verdict,
            StakingError::NotConflicting
        );

        let slash_amount = stake_account.amount
            .checked_mul(DOUBLE_SIGN_SLASH_BPS)
            .ok_or(StakingError::Overflow)?
            .checked_div(10000)
            .ok_or(StakingError::Overflow)?;

        stake_account.amount = stake_account.amount
            .checked_sub(slash_amount)
            .ok_or(StakingError::Overflow)?;
        stake_account.total_slashed = stake_account.total_slashed
            .checked_add(slash_amount)
            .ok_or(StakingError::Overflow)?;

        stake_account.status = StakeStatus::Jailed;
        stake_account.jailed_until = Some(Clock::get()?.unix_timestamp + JAIL_DURATION);

        **ctx.accounts.vault.to_account_info().try_borrow_mut_lamports()? -= slash_amount;
        **ctx.accounts.slash_treasury.to_account_info().try_borrow_mut_lamports()? += slash_amount;

        emit!(Slashed {
            verifier: stake_account.owner,
            amount: slash_amount,
            reason: SlashReason::DoubleSigning,
        });

        Ok(())
    }

    pub fn unjail(ctx: Context<Unjail>) -> Result<()> {
        let stake_account = &mut ctx.accounts.stake_account;
        let config = &ctx.accounts.config;

        require!(
            matches!(stake_account.status, StakeStatus::Jailed),
            StakingError::NotJailed
        );

        let now = Clock::get()?.unix_timestamp;
        require!(
            stake_account.jailed_until.map_or(true, |t| now >= t),
            StakingError::StillJailed
        );

        require!(
            stake_account.amount >= config.min_stake,
            StakingError::BelowMinimumStake
        );

        stake_account.status = StakeStatus::Active;
        stake_account.jailed_until = None;

        emit!(Unjailed {
            verifier: stake_account.owner,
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
        space = StakingConfig::LEN,
        seeds = [b"config"],
        bump
    )]
    pub config: Account<'info, StakingConfig>,

    #[account(mut)]
    pub authority: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Stake<'info> {
    #[account(
        mut,
        seeds = [b"config"],
        bump = config.bump
    )]
    pub config: Account<'info, StakingConfig>,

    #[account(
        init_if_needed,
        payer = user,
        space = StakeAccount::LEN,
        seeds = [b"stake", user.key().as_ref()],
        bump
    )]
    pub stake_account: Account<'info, StakeAccount>,

    /// CHECK: Vault PDA to hold staked SOL
    #[account(
        mut,
        seeds = [b"vault"],
        bump,
    )]
    pub vault: AccountInfo<'info>,

    #[account(mut)]
    pub user: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct BeginUnbond<'info> {
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, StakingConfig>,

    #[account(
        mut,
        seeds = [b"stake", user.key().as_ref()],
        bump = stake_account.bump,
        constraint = stake_account.owner == user.key() @ StakingError::NotOwner
    )]
    pub stake_account: Account<'info, StakeAccount>,

    #[account(
        init,
        payer = user,
        space = UnbondAccount::LEN,
        seeds = [b"unbond", stake_account.key().as_ref(), &stake_account.unbond_nonce.to_le_bytes()],
        bump
    )]
    pub unbond_account: Account<'info, UnbondAccount>,

    #[account(mut)]
    pub user: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct CompleteUnbond<'info> {
    #[account(
        mut,
        seeds = [b"config"],
        bump = config.bump
    )]
    pub config: Account<'info, StakingConfig>,

    #[account(
        mut,
        constraint = stake_account.key() == unbond_account.stake_account
    )]
    pub stake_account: Account<'info, StakeAccount>,

    #[account(
        mut,
        close = user
    )]
    pub unbond_account: Account<'info, UnbondAccount>,

    /// CHECK: Vault PDA holding staked SOL
    #[account(
        mut,
        seeds = [b"vault"],
        bump,
    )]
    pub vault: AccountInfo<'info>,

    #[account(mut, address = stake_account.owner)]
    pub user: Signer<'info>,
}

#[derive(Accounts)]
pub struct SlashDoubleSign<'info> {
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, StakingConfig>,

    #[account(mut)]
    pub stake_account: Account<'info, StakeAccount>,

    /// CHECK: Vault PDA holding staked SOL
    #[account(
        mut,
        seeds = [b"vault"],
        bump,
    )]
    pub vault: AccountInfo<'info>,

    /// CHECK: Treasury that receives slashed SOL
    #[account(mut)]
    pub slash_treasury: AccountInfo<'info>,

    pub reporter: Signer<'info>,
}

#[derive(Accounts)]
pub struct Unjail<'info> {
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, StakingConfig>,

    #[account(
        mut,
        seeds = [b"stake", user.key().as_ref()],
        bump = stake_account.bump,
    )]
    pub stake_account: Account<'info, StakeAccount>,

    #[account(mut, address = stake_account.owner)]
    pub user: Signer<'info>,
}

// ============================================================================
// State Accounts
// ============================================================================

#[account]
pub struct StakingConfig {
    pub authority: Pubkey,
    pub min_stake: u64,
    pub unbonding_period: i64,
    pub total_staked: u64,
    pub bump: u8,
}

impl StakingConfig {
    pub const LEN: usize = 8 + 32 + 8 + 8 + 8 + 1;
}

#[account]
pub struct StakeAccount {
    pub owner: Pubkey,
    pub amount: u64,
    pub unbonding_amount: u64,
    pub staked_at: i64,
    pub status: StakeStatus,
    pub jailed_until: Option<i64>,
    pub total_slashed: u64,
    pub unbond_nonce: u64,
    pub bump: u8,
}

impl StakeAccount {
    pub const LEN: usize = 8 + 32 + 8 + 8 + 8 + 1 + 1 + 8 + 8 + 8 + 1;
}

#[account]
pub struct UnbondAccount {
    pub stake_account: Pubkey,
    pub amount: u64,
    pub start_time: i64,
    pub end_time: i64,
    pub bump: u8,
}

impl UnbondAccount {
    pub const LEN: usize = 8 + 32 + 8 + 8 + 8 + 1;
}

// ============================================================================
// Types
// ============================================================================

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Default)]
pub enum StakeStatus {
    #[default]
    Active,
    Unbonding,
    Jailed,
    Withdrawn,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct AttestationProof {
    pub receipt_hash: [u8; 32],
    pub verdict: u8,
    pub signature: [u8; 64],
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy)]
pub enum SlashReason {
    DoubleSigning,
    InvalidAttestation,
    Inactivity,
}

// ============================================================================
// Events
// ============================================================================

#[event]
pub struct Staked {
    pub verifier: Pubkey,
    pub amount: u64,
    pub total_staked: u64,
}

#[event]
pub struct UnbondStarted {
    pub verifier: Pubkey,
    pub amount: u64,
    pub end_time: i64,
}

#[event]
pub struct UnbondCompleted {
    pub verifier: Pubkey,
    pub amount: u64,
}

#[event]
pub struct Slashed {
    pub verifier: Pubkey,
    pub amount: u64,
    pub reason: SlashReason,
}

#[event]
pub struct Unjailed {
    pub verifier: Pubkey,
}

// ============================================================================
// Errors
// ============================================================================

#[error_code]
pub enum StakingError {
    #[msg("Stake amount is below minimum")]
    BelowMinimumStake,
    #[msg("Arithmetic overflow")]
    Overflow,
    #[msg("Stake is not active")]
    NotActive,
    #[msg("Insufficient stake")]
    InsufficientStake,
    #[msg("Insufficient funds in vault")]
    InsufficientFunds,
    #[msg("Unbonding period not complete")]
    UnbondingNotComplete,
    #[msg("Invalid slash proof")]
    InvalidProof,
    #[msg("Attestations are not conflicting")]
    NotConflicting,
    #[msg("Verifier is not jailed")]
    NotJailed,
    #[msg("Verifier is still jailed")]
    StillJailed,
    #[msg("Not the stake owner")]
    NotOwner,
}
