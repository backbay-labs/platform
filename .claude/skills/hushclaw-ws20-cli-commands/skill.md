---
name: hushclaw-ws20-cli-commands
description: Add utility CLI commands (hash, sign, merkle) to hush-cli
---

# WS20: CLI Commands

Add missing CLI commands: `hush hash`, `hush sign`, `hush merkle`.

## Priority: P2 (Nice-to-Have)

## Working Directory
`/Users/connor/Medica/hushclaw`

## Branch
`hushclaw/ws20-cli-commands`

## Context

The current CLI has:
- `hush check` - Check actions against policy
- `hush verify` - Verify signed receipts
- `hush keygen` - Generate keypairs
- `hush policy` - Policy management
- `hush daemon` - Daemon control
- `hush completions` - Shell completions

Missing utility commands that would be useful:
- `hush hash` - Hash files or stdin
- `hush sign` - Sign files with a keypair
- `hush merkle` - Compute Merkle roots

## Deliverables

### 1. Hash Command

```rust
/// Hash files or stdin
Hash {
    /// Algorithm to use (sha256, keccak256)
    #[arg(short, long, default_value = "sha256")]
    algorithm: String,

    /// Files to hash (use - for stdin)
    files: Vec<String>,

    /// Output format (hex, base64)
    #[arg(short, long, default_value = "hex")]
    format: String,
}
```

**Usage:**
```bash
# Hash a file
hush hash file.txt

# Hash multiple files
hush hash file1.txt file2.txt

# Hash stdin
echo "hello" | hush hash -

# Use Keccak-256
hush hash --algorithm keccak256 file.txt

# Output as base64
hush hash --format base64 file.txt
```

**Output:**
```
sha256:b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9  file.txt
```

### 2. Sign Command

```rust
/// Sign files with a keypair
Sign {
    /// Path to private key file
    #[arg(short, long)]
    key: String,

    /// Files to sign
    files: Vec<String>,

    /// Output signature to file (default: <file>.sig)
    #[arg(short, long)]
    output: Option<String>,

    /// Also verify after signing
    #[arg(long)]
    verify: bool,
}
```

**Usage:**
```bash
# Sign a file
hush sign --key hush.key document.txt

# Sign and verify
hush sign --key hush.key --verify document.txt

# Custom output
hush sign --key hush.key --output doc.signature document.txt
```

**Output:**
```
Signed: document.txt
  Signature: document.txt.sig
  Public key: abc123...
```

### 3. Merkle Command

```rust
/// Merkle tree operations
Merkle {
    #[command(subcommand)]
    command: MerkleCommands,
}

#[derive(Subcommand, Debug)]
enum MerkleCommands {
    /// Compute root hash from files
    Root {
        /// Files to include as leaves
        files: Vec<String>,

        /// Read file list from stdin (one per line)
        #[arg(long)]
        stdin: bool,
    },

    /// Generate inclusion proof
    Proof {
        /// Index of leaf to prove
        #[arg(short, long)]
        index: usize,

        /// Files (leaves)
        files: Vec<String>,
    },

    /// Verify an inclusion proof
    Verify {
        /// Expected root hash (hex)
        #[arg(short, long)]
        root: String,

        /// Leaf data file
        #[arg(short, long)]
        leaf: String,

        /// Proof file (JSON)
        #[arg(short, long)]
        proof: String,
    },
}
```

**Usage:**
```bash
# Compute Merkle root
hush merkle root file1.txt file2.txt file3.txt

# Generate inclusion proof for index 1
hush merkle proof --index 1 file1.txt file2.txt file3.txt > proof.json

# Verify inclusion proof
hush merkle verify --root abc123... --leaf file2.txt --proof proof.json
```

**Output:**
```
Merkle root: 7d865e959b2466918c9863afca942d0fb89d7c9ac0c99bafc3749504ded97730
  Leaves: 3
  Algorithm: sha256 (RFC 6962)
```

### 4. Implementation

Add to `crates/hush-cli/src/main.rs`:

```rust
use hush_core::{sha256, keccak256, Keypair, MerkleTree};
use std::io::{self, Read};

// In Commands enum:
Hash { algorithm: String, files: Vec<String>, format: String },
Sign { key: String, files: Vec<String>, output: Option<String>, verify: bool },
Merkle { command: MerkleCommands },

// Handler:
Commands::Hash { algorithm, files, format } => {
    for file in &files {
        let data = if file == "-" {
            let mut buf = Vec::new();
            io::stdin().read_to_end(&mut buf)?;
            buf
        } else {
            std::fs::read(file)?
        };

        let hash = match algorithm.as_str() {
            "sha256" => sha256(&data),
            "keccak256" => keccak256(&data),
            _ => anyhow::bail!("Unknown algorithm: {}", algorithm),
        };

        let output = match format.as_str() {
            "hex" => hash.to_hex(),
            "base64" => base64::encode(hash.as_bytes()),
            _ => anyhow::bail!("Unknown format: {}", format),
        };

        println!("{}:{}  {}", algorithm, output, file);
    }
}
```

### 5. Tests

Add tests in `crates/hush-cli/tests/commands.rs` (or `src/tests.rs` if that pattern is already used):

**Note:** May need to add `base64` crate to `Cargo.toml` if not already present.

```rust
#[test]
fn test_hash_command_sha256() {
    // Test hush hash with sha256
}

#[test]
fn test_hash_command_keccak256() {
    // Test hush hash with keccak256
}

#[test]
fn test_sign_command() {
    // Test hush sign
}

#[test]
fn test_merkle_root() {
    // Test hush merkle root
}

#[test]
fn test_merkle_proof_verify() {
    // Test hush merkle proof and verify
}
```

### 6. Documentation

Update `docs/src/reference/api/cli.md`:

```markdown
## Utility Commands

### hush hash

Hash files using SHA-256 or Keccak-256.

### hush sign

Sign files with an Ed25519 keypair.

### hush merkle

Merkle tree operations (root, proof, verify).
```

Update shell completions if needed.

## Required Workflow

Follow these superpowers skills in order:

1. **`/superpowers:writing-plans`** - Create detailed implementation plan
2. **`/superpowers:subagent-driven-development`** - Execute with fast iteration + review stages
3. **`/superpowers:verification-before-completion`** - Verify commands work and tests pass

## Acceptance Criteria

- [ ] `hush hash` works with SHA-256 and Keccak-256
- [ ] `hush hash` supports stdin (`-`)
- [ ] `hush sign` creates valid signatures
- [ ] `hush sign --verify` verifies after signing
- [ ] `hush merkle root` computes correct roots
- [ ] `hush merkle proof` generates valid proofs
- [ ] `hush merkle verify` validates proofs
- [ ] 5+ new tests pass
- [ ] `hush --help` shows new commands
- [ ] Documentation updated

## Estimated Effort
2-3 hours

## Dependencies
None - can run immediately

## Source References

- `crates/hush-core/src/hashing.rs` (hash implementations)
- `crates/hush-core/src/signing.rs` (Ed25519)
- `crates/hush-core/src/merkle.rs` (Merkle tree)
- `crates/hush-cli/src/main.rs` (existing CLI structure)
