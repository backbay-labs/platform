#!/bin/bash
# Deploy Aegis programs to Solana devnet
#
# Prerequisites:
#   1. Install Solana CLI: sh -c "$(curl -sSfL https://release.solana.com/v1.18.18/install)"
#   2. Install Anchor: cargo install --git https://github.com/coral-xyz/anchor avm --locked
#   3. avm install 0.30.1 && avm use 0.30.1
#   4. Configure wallet: solana-keygen new -o ~/.config/solana/id.json
#   5. Get devnet SOL: solana airdrop 2 --url devnet

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

cd "$PROJECT_DIR"

echo "=== Aegis Program Deployment ==="

# Check prerequisites
command -v solana >/dev/null 2>&1 || { echo "Error: solana CLI not found. Install with: sh -c \"\$(curl -sSfL https://release.solana.com/v1.18.18/install)\""; exit 1; }
command -v anchor >/dev/null 2>&1 || { echo "Error: anchor CLI not found. Install with: cargo install --git https://github.com/coral-xyz/anchor avm --locked && avm install 0.30.1"; exit 1; }

# Configure for devnet
echo "Configuring for devnet..."
solana config set --url devnet

# Check wallet balance
BALANCE=$(solana balance | awk '{print $1}')
if (( $(echo "$BALANCE < 1" | bc -l) )); then
    echo "Requesting airdrop..."
    solana airdrop 2
    sleep 5
fi

echo "Wallet balance: $(solana balance)"

# Build programs
echo "Building programs..."
anchor build

# Deploy programs
echo "Deploying AegisRegistry..."
REGISTRY_ID=$(anchor deploy --program-name aegis_registry --provider.cluster devnet 2>&1 | grep "Program Id:" | awk '{print $3}')
echo "AegisRegistry deployed: $REGISTRY_ID"

echo "Deploying AegisStaking..."
STAKING_ID=$(anchor deploy --program-name aegis_staking --provider.cluster devnet 2>&1 | grep "Program Id:" | awk '{print $3}')
echo "AegisStaking deployed: $STAKING_ID"

echo "Deploying AegisFeeMarket..."
FEE_MARKET_ID=$(anchor deploy --program-name aegis_fee_market --provider.cluster devnet 2>&1 | grep "Program Id:" | awk '{print $3}')
echo "AegisFeeMarket deployed: $FEE_MARKET_ID"

# Update Anchor.toml
echo "Updating Anchor.toml with new program IDs..."
cat > Anchor.toml << EOF
[features]
seeds = false
skip-lint = false

[programs.localnet]
aegis_registry = "$REGISTRY_ID"
aegis_staking = "$STAKING_ID"
aegis_fee_market = "$FEE_MARKET_ID"

[programs.devnet]
aegis_registry = "$REGISTRY_ID"
aegis_staking = "$STAKING_ID"
aegis_fee_market = "$FEE_MARKET_ID"

[registry]
url = "https://api.apr.dev"

[provider]
cluster = "devnet"
wallet = "~/.config/solana/id.json"

[scripts]
test = "yarn run ts-mocha -p ./tsconfig.json -t 1000000 tests/**/*.ts"
EOF

# Save program IDs for Python
echo "Saving program IDs for Python..."
cat > program_ids.json << EOF
{
  "network": "devnet",
  "programs": {
    "aegis_registry": "$REGISTRY_ID",
    "aegis_staking": "$STAKING_ID",
    "aegis_fee_market": "$FEE_MARKET_ID"
  },
  "deployed_at": "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
}
EOF

echo ""
echo "=== Deployment Complete ==="
echo "AegisRegistry:  $REGISTRY_ID"
echo "AegisStaking:   $STAKING_ID"
echo "AegisFeeMarket: $FEE_MARKET_ID"
echo ""
echo "Program IDs saved to: program_ids.json"
echo "Update kernel/src/cyntra/settlement/solana.py with these IDs"
