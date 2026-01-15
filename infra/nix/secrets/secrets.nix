# Agenix Secrets Configuration
#
# This file declares which secrets exist and who can decrypt them.
# The actual encrypted secrets are stored in *.age files.
#
# Usage:
#   1. Generate host keys: ssh-keygen -t ed25519 -f /etc/ssh/ssh_host_ed25519_key
#   2. Get public key: ssh-keyscan localhost | grep ed25519
#   3. Add public key below
#   4. Create secret: agenix -e secrets/openai.age
#   5. Rebuild: nixos-rebuild switch

let
  # Host public keys (replace with actual keys after installation)
  # Get with: ssh-keyscan <host> 2>/dev/null | grep ed25519 | cut -d' ' -f2,3
  workbench = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5PLACEHOLDER_WORKBENCH";
  tournament = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5PLACEHOLDER_TOURNAMENT";
  cleanroom = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5PLACEHOLDER_CLEANROOM";

  # User public keys (for decryption during development)
  # Get with: cat ~/.ssh/id_ed25519.pub
  operator = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5PLACEHOLDER_OPERATOR";

  # CI/CD key
  ci = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5PLACEHOLDER_CI";

  # Host groups
  allHosts = [ workbench tournament cleanroom ];
  devHosts = [ workbench ];
  adminKeys = [ operator ci ];

in {
  # =========================================================================
  # AI API Keys
  # =========================================================================

  # OpenAI API key
  "openai.age".publicKeys = devHosts ++ adminKeys;

  # Anthropic API key
  "anthropic.age".publicKeys = devHosts ++ adminKeys;

  # Together AI key (for open models)
  "together.age".publicKeys = devHosts ++ adminKeys;

  # =========================================================================
  # Solana Keys
  # =========================================================================

  # Solana wallet keypair (for Aegis Net transactions)
  "solana-keypair.age".publicKeys = [ workbench ] ++ adminKeys;

  # Verifier signing key
  "verifier-key.age".publicKeys = allHosts ++ adminKeys;

  # =========================================================================
  # Infrastructure
  # =========================================================================

  # GitHub token (for CI, package fetching)
  "github-token.age".publicKeys = allHosts ++ adminKeys;

  # S3/R2 credentials (for proof bundle storage)
  "s3-credentials.age".publicKeys = allHosts ++ adminKeys;

  # Database credentials
  "postgres-password.age".publicKeys = devHosts ++ adminKeys;

  # =========================================================================
  # Cyntra Kernel
  # =========================================================================

  # Kernel signing key (for RunReceipt signatures)
  "kernel-signing-key.age".publicKeys = allHosts ++ adminKeys;

  # Attestation private key
  "attestation-key.age".publicKeys = allHosts ++ adminKeys;
}
