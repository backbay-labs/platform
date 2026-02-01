# WASM Browser-Side Verification Plan

> **Status:** Draft
> **Date:** 2026-01-12
> **Depends on:** cyntra-trust Rust crate (Section 3 of Aegis Trust Spec)

## Overview

Enable browser-side verification of Cyntra attestations without server round-trips. Users can independently verify that:
- RunReceipts are validly signed by kernel/verifier/provider
- Merkle inclusion proofs are correct
- Attestation chains are unbroken
- Bundle hashes match claimed content

This creates a **trustless verification UX** where even Mission Control UI can be untrusted - the browser independently validates cryptographic proofs.

---

## Goals

| Goal | Description |
|------|-------------|
| **G1** | Verify Ed25519 signatures on RunReceipts in <50ms |
| **G2** | Validate Merkle proofs for event inclusion |
| **G3** | Check attestation chains (kernel → verifier → Rekor/EAS) |
| **G4** | Work in all modern browsers (Chrome, Firefox, Safari, Edge) |
| **G5** | Support offline verification with cached public keys |
| **G6** | npm package <500KB gzipped |

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        Browser Environment                       │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │                   @cyntra/verify (npm)                    │   │
│  │  ┌────────────────────────────────────────────────────┐  │   │
│  │  │              TypeScript API Layer                   │  │   │
│  │  │  verifyReceipt(), verifyMerkleProof(),             │  │   │
│  │  │  verifyAttestationChain(), fetchAndVerify()        │  │   │
│  │  └───────────────────────┬────────────────────────────┘  │   │
│  │                          │                                │   │
│  │  ┌───────────────────────▼────────────────────────────┐  │   │
│  │  │           cyntra_trust_wasm (WASM module)          │  │   │
│  │  │  Ed25519 verify | SHA256/Keccak | Merkle proofs    │  │   │
│  │  └────────────────────────────────────────────────────┘  │   │
│  └──────────────────────────────────────────────────────────┘   │
│                                                                  │
│  ┌──────────────────┐  ┌──────────────────┐  ┌───────────────┐  │
│  │  Mission Control │  │  Public Verifier │  │  Audit Portal │  │
│  │       UI         │  │      Page        │  │               │  │
│  └──────────────────┘  └──────────────────┘  └───────────────┘  │
│                                                                  │
└──────────────────────────────────────────────────────────────────┘
                              │
         ┌────────────────────┼────────────────────┐
         ▼                    ▼                    ▼
   ┌──────────┐        ┌──────────┐        ┌──────────┐
   │  Rekor   │        │   EAS    │        │  Solana  │
   │  (logs)  │        │ (Base)   │        │ (Aegis)  │
   └──────────┘        └──────────┘        └──────────┘
```

---

## Rust WASM Crate

### Directory Structure

```
crates/
├── cyntra-trust/              # Core (already planned)
│   └── src/
│       ├── signing.rs         # Ed25519
│       ├── hashing.rs         # SHA256, Keccak256
│       ├── merkle.rs          # Tree + proofs
│       └── receipt.rs         # SignedRunReceipt
│
├── cyntra-trust-py/           # PyO3 bindings (already planned)
│
└── cyntra-trust-wasm/         # NEW: WASM bindings
    ├── Cargo.toml
    ├── src/
    │   └── lib.rs             # wasm-bindgen exports
    ├── pkg/                   # wasm-pack output
    └── tests/
        └── web.rs             # wasm-bindgen-test
```

### Cargo.toml

```toml
[package]
name = "cyntra-trust-wasm"
version = "0.1.0"
edition = "2021"
description = "Browser-side verification of Cyntra attestations"

[lib]
crate-type = ["cdylib", "rlib"]

[dependencies]
cyntra-trust = { path = "../cyntra-trust", default-features = false }
wasm-bindgen = "0.2"
serde = { version = "1", features = ["derive"] }
serde_json = "1"
serde-wasm-bindgen = "0.6"
js-sys = "0.3"
console_error_panic_hook = { version = "0.1", optional = true }

[dependencies.getrandom]
version = "0.2"
features = ["js"]

[dev-dependencies]
wasm-bindgen-test = "0.3"

[features]
default = ["console_error_panic_hook"]

[profile.release]
lto = true
opt-level = "z"      # Optimize for size
```

### WASM Exports (lib.rs)

```rust
use wasm_bindgen::prelude::*;
use cyntra_trust::{
    signing::{PublicKey, Signature, verify_signature},
    hashing::{sha256, keccak256},
    merkle::{MerkleTree, MerkleProof},
    receipt::SignedRunReceipt,
};

#[wasm_bindgen(start)]
pub fn init() {
    #[cfg(feature = "console_error_panic_hook")]
    console_error_panic_hook::set_once();
}

/// Verify an Ed25519 signature over a message.
#[wasm_bindgen]
pub fn verify_ed25519(
    public_key_hex: &str,
    message: &[u8],
    signature_hex: &str,
) -> Result<bool, JsError> {
    let pubkey = PublicKey::from_hex(public_key_hex)?;
    let sig = Signature::from_hex(signature_hex)?;
    Ok(verify_signature(&pubkey, message, &sig))
}

/// Hash data with SHA-256, return hex.
#[wasm_bindgen]
pub fn hash_sha256(data: &[u8]) -> String {
    sha256(data).to_hex()
}

/// Hash data with Keccak-256, return 0x-prefixed hex.
#[wasm_bindgen]
pub fn hash_keccak256(data: &[u8]) -> String {
    format!("0x{}", keccak256(data).to_hex())
}

/// Verify a Merkle inclusion proof.
#[wasm_bindgen]
pub fn verify_merkle_proof(
    leaf_hash_hex: &str,
    proof_json: &str,
    root_hex: &str,
) -> Result<bool, JsError> {
    let proof: MerkleProof = serde_json::from_str(proof_json)?;
    let leaf = Hash::from_hex(leaf_hash_hex)?;
    let root = Hash::from_hex(root_hex)?;
    Ok(proof.verify(&leaf, &root))
}

/// Verify a complete SignedRunReceipt.
/// Returns a VerificationResult with details.
#[wasm_bindgen]
pub fn verify_receipt(
    receipt_json: &str,
    kernel_pubkey_hex: &str,
    verifier_pubkey_hex: Option<String>,
) -> Result<JsValue, JsError> {
    let receipt: SignedRunReceipt = serde_json::from_str(receipt_json)?;
    let kernel_pk = PublicKey::from_hex(kernel_pubkey_hex)?;

    let mut result = VerificationResult {
        valid: true,
        kernel_sig_valid: false,
        verifier_sig_valid: None,
        errors: vec![],
    };

    // Verify kernel signature
    let canonical = receipt.receipt.to_canonical_json();
    result.kernel_sig_valid = verify_signature(
        &kernel_pk,
        canonical.as_bytes(),
        &receipt.signatures.kernel,
    );
    if !result.kernel_sig_valid {
        result.valid = false;
        result.errors.push("Invalid kernel signature".into());
    }

    // Verify verifier signature if present
    if let (Some(verifier_sig), Some(verifier_pk_hex)) =
        (&receipt.signatures.verifier, verifier_pubkey_hex)
    {
        let verifier_pk = PublicKey::from_hex(&verifier_pk_hex)?;
        let valid = verify_signature(&verifier_pk, canonical.as_bytes(), verifier_sig);
        result.verifier_sig_valid = Some(valid);
        if !valid {
            result.valid = false;
            result.errors.push("Invalid verifier signature".into());
        }
    }

    Ok(serde_wasm_bindgen::to_value(&result)?)
}

/// Build a Merkle tree from event hashes and return the root.
#[wasm_bindgen]
pub fn compute_merkle_root(event_hashes_json: &str) -> Result<String, JsError> {
    let hashes: Vec<String> = serde_json::from_str(event_hashes_json)?;
    let tree = MerkleTree::from_hex_leaves(&hashes)?;
    Ok(tree.root().to_hex())
}

#[derive(serde::Serialize)]
struct VerificationResult {
    valid: bool,
    kernel_sig_valid: bool,
    verifier_sig_valid: Option<bool>,
    errors: Vec<String>,
}
```

---

## TypeScript API Layer

### Package Structure

```
packages/verify/
├── package.json
├── tsconfig.json
├── src/
│   ├── index.ts           # Main exports
│   ├── wasm.ts            # WASM loader
│   ├── receipt.ts         # Receipt verification
│   ├── merkle.ts          # Merkle proof helpers
│   ├── chain.ts           # Attestation chain verification
│   ├── fetchers/
│   │   ├── rekor.ts       # Fetch from Rekor
│   │   ├── eas.ts         # Fetch from EAS
│   │   └── solana.ts      # Fetch from Aegis programs
│   └── types.ts           # TypeScript types
├── wasm/
│   └── cyntra_trust_wasm_bg.wasm  # Built WASM
└── tests/
    └── verify.test.ts
```

### package.json

```json
{
  "name": "@cyntra/verify",
  "version": "0.1.0",
  "description": "Browser-side verification of Cyntra attestations",
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "import": "./dist/index.js",
      "types": "./dist/index.d.ts"
    }
  },
  "files": ["dist", "wasm"],
  "scripts": {
    "build": "tsc && cp -r wasm dist/",
    "test": "vitest"
  },
  "dependencies": {
    "@solana/web3.js": "^1.91.0",
    "viem": "^2.0.0"
  },
  "peerDependencies": {},
  "devDependencies": {
    "typescript": "^5.3.0",
    "vitest": "^1.2.0"
  }
}
```

### Core API (src/index.ts)

```typescript
import { initWasm, getWasm } from './wasm';
import type {
  SignedRunReceipt,
  VerificationResult,
  MerkleProof,
  AttestationChain,
  PublicKeySet,
} from './types';

export { initWasm } from './wasm';

/**
 * Verify a signed RunReceipt.
 *
 * @example
 * ```ts
 * import { initWasm, verifyReceipt } from '@cyntra/verify';
 *
 * await initWasm();
 *
 * const result = await verifyReceipt(receipt, {
 *   kernel: '0x...',
 *   verifier: '0x...',
 * });
 *
 * if (result.valid) {
 *   console.log('Receipt verified!');
 * }
 * ```
 */
export async function verifyReceipt(
  receipt: SignedRunReceipt,
  publicKeys: PublicKeySet,
): Promise<VerificationResult> {
  const wasm = getWasm();
  const result = wasm.verify_receipt(
    JSON.stringify(receipt),
    publicKeys.kernel,
    publicKeys.verifier ?? null,
  );
  return result as VerificationResult;
}

/**
 * Verify a Merkle inclusion proof.
 */
export function verifyMerkleProof(
  leafHash: string,
  proof: MerkleProof,
  root: string,
): boolean {
  const wasm = getWasm();
  return wasm.verify_merkle_proof(leafHash, JSON.stringify(proof), root);
}

/**
 * Compute SHA-256 hash of data.
 */
export function sha256(data: Uint8Array): string {
  const wasm = getWasm();
  return wasm.hash_sha256(data);
}

/**
 * Compute Keccak-256 hash of data (Ethereum-compatible).
 */
export function keccak256(data: Uint8Array): string {
  const wasm = getWasm();
  return wasm.hash_keccak256(data);
}

/**
 * Verify an Ed25519 signature.
 */
export function verifySignature(
  publicKey: string,
  message: Uint8Array,
  signature: string,
): boolean {
  const wasm = getWasm();
  return wasm.verify_ed25519(publicKey, message, signature);
}

/**
 * Fetch and verify a complete attestation chain.
 *
 * @example
 * ```ts
 * const chain = await fetchAndVerifyChain(receiptId, {
 *   rekor: true,
 *   eas: { chainId: 8453 },  // Base
 *   solana: { cluster: 'mainnet-beta' },
 * });
 *
 * console.log(chain.rekor.verified);  // true
 * console.log(chain.eas.verified);    // true
 * console.log(chain.solana.verified); // true
 * ```
 */
export async function fetchAndVerifyChain(
  receiptId: string,
  options: ChainVerificationOptions,
): Promise<AttestationChain> {
  // Implementation fetches from each source and verifies
  // See src/chain.ts for full implementation
}

// Re-export types
export * from './types';
```

### WASM Loader (src/wasm.ts)

```typescript
import type { CyntraTrustWasm } from './types';

let wasmInstance: CyntraTrustWasm | null = null;

/**
 * Initialize the WASM module. Must be called before any verification.
 * Safe to call multiple times - subsequent calls are no-ops.
 */
export async function initWasm(): Promise<void> {
  if (wasmInstance) return;

  // Dynamic import for tree-shaking
  const wasm = await import('../wasm/cyntra_trust_wasm.js');
  await wasm.default();  // Initialize WASM
  wasmInstance = wasm;
}

/**
 * Get the initialized WASM instance.
 * Throws if initWasm() hasn't been called.
 */
export function getWasm(): CyntraTrustWasm {
  if (!wasmInstance) {
    throw new Error(
      '@cyntra/verify: WASM not initialized. Call initWasm() first.'
    );
  }
  return wasmInstance;
}
```

### Attestation Chain Verification (src/chain.ts)

```typescript
import { verifyReceipt, verifyMerkleProof } from './index';
import { fetchFromRekor } from './fetchers/rekor';
import { fetchFromEAS } from './fetchers/eas';
import { fetchFromSolana } from './fetchers/solana';
import type { AttestationChain, ChainVerificationOptions } from './types';

export async function fetchAndVerifyChain(
  receiptId: string,
  options: ChainVerificationOptions,
): Promise<AttestationChain> {
  const chain: AttestationChain = {
    receiptId,
    receipt: null,
    rekor: null,
    eas: null,
    solana: null,
    allValid: false,
  };

  const tasks: Promise<void>[] = [];

  // Fetch and verify Rekor entry
  if (options.rekor) {
    tasks.push((async () => {
      const entry = await fetchFromRekor(receiptId);
      chain.rekor = {
        logIndex: entry.logIndex,
        inclusionProof: entry.inclusionProof,
        verified: verifyMerkleProof(
          entry.leafHash,
          entry.inclusionProof,
          entry.treeRoot,
        ),
        timestamp: entry.integratedTime,
      };
    })());
  }

  // Fetch and verify EAS attestation
  if (options.eas) {
    tasks.push((async () => {
      const attestation = await fetchFromEAS(
        receiptId,
        options.eas.chainId,
      );
      chain.eas = {
        uid: attestation.uid,
        attester: attestation.attester,
        verified: verifySignature(
          attestation.attesterPubkey,
          attestation.data,
          attestation.signature,
        ),
        chainId: options.eas.chainId,
        blockNumber: attestation.blockNumber,
      };
    })());
  }

  // Fetch and verify Solana attestation
  if (options.solana) {
    tasks.push((async () => {
      const account = await fetchFromSolana(
        receiptId,
        options.solana.cluster,
      );
      chain.solana = {
        slot: account.slot,
        receiptHash: account.receiptHash,
        verified: account.receiptHash === chain.receipt?.receiptHash,
        quorumMet: account.attestationCount >= account.requiredQuorum,
      };
    })());
  }

  await Promise.all(tasks);

  // Compute overall validity
  chain.allValid = [
    chain.rekor?.verified,
    chain.eas?.verified,
    chain.solana?.verified,
  ].filter(v => v !== null && v !== undefined).every(v => v === true);

  return chain;
}
```

---

## React Integration

### Verification Hook

```typescript
// packages/verify-react/src/useVerification.ts

import { useState, useEffect, useCallback } from 'react';
import {
  initWasm,
  verifyReceipt,
  fetchAndVerifyChain,
  type SignedRunReceipt,
  type VerificationResult,
  type AttestationChain,
} from '@cyntra/verify';

interface UseVerificationResult {
  isLoading: boolean;
  isInitialized: boolean;
  result: VerificationResult | null;
  chain: AttestationChain | null;
  error: Error | null;
  verify: (receipt: SignedRunReceipt) => Promise<void>;
  verifyChain: (receiptId: string) => Promise<void>;
}

export function useVerification(): UseVerificationResult {
  const [isInitialized, setIsInitialized] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [chain, setChain] = useState<AttestationChain | null>(null);
  const [error, setError] = useState<Error | null>(null);

  // Initialize WASM on mount
  useEffect(() => {
    initWasm()
      .then(() => setIsInitialized(true))
      .catch(setError);
  }, []);

  const verify = useCallback(async (receipt: SignedRunReceipt) => {
    if (!isInitialized) {
      throw new Error('WASM not initialized');
    }

    setIsLoading(true);
    setError(null);

    try {
      const publicKeys = await fetchPublicKeys(receipt.universe);
      const verificationResult = await verifyReceipt(receipt, publicKeys);
      setResult(verificationResult);
    } catch (e) {
      setError(e as Error);
    } finally {
      setIsLoading(false);
    }
  }, [isInitialized]);

  const verifyChain = useCallback(async (receiptId: string) => {
    if (!isInitialized) {
      throw new Error('WASM not initialized');
    }

    setIsLoading(true);
    setError(null);

    try {
      const attestationChain = await fetchAndVerifyChain(receiptId, {
        rekor: true,
        eas: { chainId: 8453 },
        solana: { cluster: 'mainnet-beta' },
      });
      setChain(attestationChain);
    } catch (e) {
      setError(e as Error);
    } finally {
      setIsLoading(false);
    }
  }, [isInitialized]);

  return {
    isLoading,
    isInitialized,
    result,
    chain,
    error,
    verify,
    verifyChain,
  };
}
```

### VerificationBadge Component

```typescript
// packages/verify-react/src/VerificationBadge.tsx

import { useVerification } from './useVerification';
import type { SignedRunReceipt } from '@cyntra/verify';

interface VerificationBadgeProps {
  receipt: SignedRunReceipt;
  showDetails?: boolean;
}

export function VerificationBadge({
  receipt,
  showDetails = false
}: VerificationBadgeProps) {
  const { result, chain, verify, verifyChain, isLoading } = useVerification();

  useEffect(() => {
    verify(receipt);
    verifyChain(receipt.receipt_id);
  }, [receipt.receipt_id]);

  if (isLoading) {
    return <span className="badge badge-loading">Verifying...</span>;
  }

  if (result?.valid && chain?.allValid) {
    return (
      <div className="verification-badge verified">
        <CheckIcon />
        <span>Verified</span>
        {showDetails && (
          <div className="verification-details">
            <Detail label="Kernel Sig" valid={result.kernel_sig_valid} />
            <Detail label="Verifier Sig" valid={result.verifier_sig_valid} />
            <Detail label="Rekor" valid={chain.rekor?.verified} />
            <Detail label="EAS" valid={chain.eas?.verified} />
            <Detail label="Solana" valid={chain.solana?.verified} />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="verification-badge failed">
      <XIcon />
      <span>Verification Failed</span>
      {showDetails && result?.errors && (
        <ul className="errors">
          {result.errors.map((err, i) => <li key={i}>{err}</li>)}
        </ul>
      )}
    </div>
  );
}
```

---

## Mission Control Integration

### Trust Panel Component

```typescript
// apps/desktop/src/features/runs/TrustPanel.tsx

import { VerificationBadge } from '@cyntra/verify-react';
import { useRunReceipt } from '../hooks/useRunReceipt';

export function TrustPanel({ runId }: { runId: string }) {
  const { receipt, isLoading } = useRunReceipt(runId);

  if (isLoading || !receipt) {
    return <Skeleton />;
  }

  return (
    <div className="trust-panel">
      <h3>Trust Verification</h3>

      <VerificationBadge receipt={receipt} showDetails />

      <div className="attestation-links">
        <a href={`https://search.sigstore.dev/?logIndex=${receipt.transparency_log?.log_index}`}>
          View in Rekor
        </a>
        <a href={`https://base.easscan.org/attestation/view/${receipt.attestation?.uid}`}>
          View on EAS
        </a>
        <a href={`https://solscan.io/account/${receipt.solana?.account}`}>
          View on Solana
        </a>
      </div>

      <MerkleProofExplorer receipt={receipt} />
    </div>
  );
}
```

---

## Public Verification Portal

### Standalone HTML Page

```html
<!-- public/verify.html -->
<!DOCTYPE html>
<html>
<head>
  <title>Cyntra Attestation Verifier</title>
  <script type="module">
    import { initWasm, fetchAndVerifyChain } from 'https://cdn.cyntra.dev/verify/latest/index.js';

    async function verify() {
      await initWasm();

      const receiptId = document.getElementById('receipt-id').value;
      const result = await fetchAndVerifyChain(receiptId, {
        rekor: true,
        eas: { chainId: 8453 },
        solana: { cluster: 'mainnet-beta' },
      });

      document.getElementById('result').textContent = JSON.stringify(result, null, 2);
      document.getElementById('status').className = result.allValid ? 'valid' : 'invalid';
      document.getElementById('status').textContent = result.allValid ? 'VERIFIED' : 'FAILED';
    }

    window.verify = verify;
  </script>
</head>
<body>
  <h1>Cyntra Attestation Verifier</h1>
  <input id="receipt-id" placeholder="Enter Receipt ID" />
  <button onclick="verify()">Verify</button>
  <div id="status"></div>
  <pre id="result"></pre>
</body>
</html>
```

---

## Build & Distribution

### Build Script

```bash
#!/bin/bash
# scripts/build-wasm.sh

set -e

echo "Building cyntra-trust-wasm..."
cd crates/cyntra-trust-wasm

# Build WASM with wasm-pack
wasm-pack build --target web --release --out-dir pkg

# Optimize WASM size
wasm-opt -Oz pkg/cyntra_trust_wasm_bg.wasm -o pkg/cyntra_trust_wasm_bg.wasm

# Report size
echo "WASM size:"
ls -lh pkg/cyntra_trust_wasm_bg.wasm
gzip -c pkg/cyntra_trust_wasm_bg.wasm | wc -c | xargs -I {} echo "Gzipped: {} bytes"

# Copy to TypeScript package
cp -r pkg/* ../../packages/verify/wasm/

echo "Building TypeScript package..."
cd ../../packages/verify
bun install
bun run build

echo "Done!"
```

### CI Workflow

```yaml
# .github/workflows/wasm.yml
name: Build WASM

on:
  push:
    paths:
      - 'crates/cyntra-trust/**'
      - 'crates/cyntra-trust-wasm/**'
      - 'packages/verify/**'

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Install Rust
        uses: dtolnay/rust-toolchain@stable
        with:
          targets: wasm32-unknown-unknown

      - name: Install wasm-pack
        run: curl https://rustwasm.github.io/wasm-pack/installer/init.sh -sSf | sh

      - name: Install binaryen (wasm-opt)
        run: sudo apt-get install -y binaryen

      - name: Build WASM
        run: ./scripts/build-wasm.sh

      - name: Test in headless browser
        run: |
          cd crates/cyntra-trust-wasm
          wasm-pack test --headless --chrome

      - name: Upload artifact
        uses: actions/upload-artifact@v4
        with:
          name: cyntra-verify
          path: packages/verify/dist
```

---

## Implementation Phases

### Phase 1: Core WASM (Week 1-2)

| Task | Deliverable |
|------|-------------|
| Create `cyntra-trust-wasm` crate | Cargo.toml + lib.rs skeleton |
| Export signature verification | `verify_ed25519()` |
| Export hash functions | `hash_sha256()`, `hash_keccak256()` |
| Export Merkle verification | `verify_merkle_proof()` |
| Add wasm-bindgen-test | Browser test suite |
| Optimize WASM size | < 200KB gzipped |

**Success Criteria:**
- [ ] `wasm-pack test --headless` passes
- [ ] Signature verification in < 5ms
- [ ] WASM bundle < 200KB gzipped

### Phase 2: TypeScript Package (Week 2-3)

| Task | Deliverable |
|------|-------------|
| Create `@cyntra/verify` package | package.json + tsconfig |
| WASM loader with lazy init | `initWasm()` |
| Receipt verification API | `verifyReceipt()` |
| Merkle proof helpers | `verifyMerkleProof()` |
| Types and documentation | TSDoc + README |

**Success Criteria:**
- [ ] npm package publishes
- [ ] Types are complete
- [ ] README has examples

### Phase 3: Chain Fetchers (Week 3-4)

| Task | Deliverable |
|------|-------------|
| Rekor fetcher | `fetchFromRekor()` |
| EAS fetcher (viem) | `fetchFromEAS()` |
| Solana fetcher | `fetchFromSolana()` |
| Chain verification | `fetchAndVerifyChain()` |

**Success Criteria:**
- [ ] Can fetch and verify from all three sources
- [ ] Parallel fetching for performance
- [ ] Graceful handling of missing attestations

### Phase 4: React Integration (Week 4-5)

| Task | Deliverable |
|------|-------------|
| Create `@cyntra/verify-react` | React hooks package |
| `useVerification` hook | State management |
| `VerificationBadge` component | UI component |
| Mission Control integration | TrustPanel in runs view |

**Success Criteria:**
- [ ] Hook works with React 18+
- [ ] Component is accessible
- [ ] Integrated in Mission Control

### Phase 5: Public Portal (Week 5-6)

| Task | Deliverable |
|------|-------------|
| Standalone verify page | HTML + embedded JS |
| CDN distribution | Published to cdn.cyntra.dev |
| Documentation site | Usage examples |

**Success Criteria:**
- [ ] Works without any build tools
- [ ] CDN has proper caching
- [ ] QR codes link to portal

---

## Size Budget

| Component | Target | Actual |
|-----------|--------|--------|
| WASM module (gzipped) | < 200KB | TBD |
| TypeScript (minified) | < 50KB | TBD |
| React components | < 20KB | TBD |
| **Total** | **< 270KB** | TBD |

---

## Security Considerations

1. **WASM integrity**: Serve with SRI hashes
2. **Public key distribution**: Fetch from well-known endpoint with pinning
3. **No private keys in browser**: Verification only, never signing
4. **CSP compatibility**: No eval, inline scripts optional
5. **Subresource integrity**: CDN assets use SRI

---

## Future Extensions

- **Offline verification**: Cache public keys in IndexedDB
- **Batch verification**: Verify multiple receipts efficiently
- **Proof export**: Generate shareable verification reports
- **Mobile SDKs**: React Native, Flutter bindings
- **Browser extension**: One-click verification for any Cyntra link
