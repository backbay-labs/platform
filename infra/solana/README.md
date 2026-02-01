# Aegis Solana Programs

On-chain programs for the Aegis Trust Infrastructure.

## Programs

| Program | Description |
|---------|-------------|
| `aegis_registry` | Receipt commitments and verifier attestations |
| `aegis_staking` | Verifier staking, unbonding, slashing, jailing |
| `aegis_fee_market` | Verification tasks, bounties, and payouts |

## Build Status

**✅ RESOLVED:** Use platform-tools v1.52 which includes rustc 1.89.0-dev with edition2024 support.

```bash
cargo build-sbf --tools-version v1.52
```

### Previous Issue (for reference)
The default platform-tools v1.51 uses Cargo 1.84 which doesn't support `edition2024` required by `constant_time_eq v0.4.2`.

## Prerequisites

```bash
# Install Solana CLI
sh -c "$(curl -sSfL https://release.anza.xyz/stable/install)"

# Install Anchor
cargo install --git https://github.com/coral-xyz/anchor avm --locked
avm install 0.32.1 && avm use 0.32.1
```

## Building

```bash
# Native build (for testing logic)
cargo build --release

# BPF build (requires compatible platform-tools)
cargo build-sbf --tools-version 1.52

# With Anchor (when toolchain is fixed)
anchor build
```

## Deployment

```bash
# Configure for devnet
solana config set --url devnet
solana airdrop 2

# Deploy
./scripts/deploy.sh
```

## Architecture

```
                    ┌─────────────────┐
                    │  AegisRegistry  │
                    │                 │
                    │  - post_receipt │
                    │  - attest       │
                    │  - finalize     │
                    └────────┬────────┘
                             │
         ┌───────────────────┼───────────────────┐
         │                   │                   │
         ▼                   ▼                   ▼
┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐
│  AegisStaking   │ │ AegisFeeMarket  │ │    Off-chain    │
│                 │ │                 │ │                 │
│  - stake        │ │  - create_task  │ │  - Proof bundle │
│  - unbond       │ │  - claim        │ │  - Merkle proofs│
│  - slash        │ │  - submit       │ │  - Events       │
│  - unjail       │ │  - finalize     │ │                 │
└─────────────────┘ └─────────────────┘ └─────────────────┘
```

## Program IDs

Deployed to devnet:

```json
{
  "network": "devnet",
  "programs": {
    "aegis_registry": "5612LDBwkX4voFX4PP3mwHnrVigveTEXDxH7tAaxN5P8",
    "aegis_staking": "TBD (need more devnet SOL)",
    "aegis_fee_market": "TBD (need more devnet SOL)"
  }
}
```

**Note:** To deploy remaining programs, request SOL from [Solana Devnet Faucet](https://faucet.solana.com/) or wait for rate limit to reset.

## Testing

```bash
# Run Anchor tests
anchor test

# Run with specific validator
anchor test --skip-local-validator
```

## Security Considerations

1. **Receipt Hashes**: SHA-256 of canonical JSON receipts
2. **Attestation Quorum**: Configurable minimum attestations before finalization
3. **Staking Requirements**: Verifiers must stake to participate
4. **Slashing**: Double-signing detected via conflicting attestations
5. **Unbonding Period**: 7-day delay prevents exit during disputes
