# @cyntra/verify

Browser-side verification of Cyntra attestations using WebAssembly.

## Features

- **Ed25519 signature verification** - Verify kernel, verifier, and provider signatures
- **Merkle proof verification** - Validate event inclusion proofs
- **SHA-256 and Keccak-256 hashing** - Compute hashes for receipt verification
- **Chain fetchers** - Fetch attestations from Rekor, EAS, and Solana
- **<200KB gzipped** - Lightweight WASM bundle

## Installation

```bash
npm install @cyntra/verify
# or
bun add @cyntra/verify
```

## Usage

```typescript
import {
  initWasm,
  verifyReceipt,
  fetchAndVerifyChain,
  sha256,
  verifyMerkleProof,
} from '@cyntra/verify';

// Initialize WASM (call once at startup)
await initWasm();

// Verify a signed receipt
const result = verifyReceipt(signedReceipt, {
  kernel: '0xabc123...',
  verifier: '0xdef456...',
});

if (result.valid) {
  console.log('All signatures valid!');
} else {
  console.error('Verification failed:', result.errors);
}

// Verify complete attestation chain
const chain = await fetchAndVerifyChain(receiptId, {
  rekor: true,
  eas: { chainId: 8453 }, // Base
  solana: { cluster: 'mainnet-beta' },
});

console.log('Rekor:', chain.rekor?.verified);
console.log('EAS:', chain.eas?.verified);
console.log('Solana:', chain.solana?.verified);
```

## API

### Core Functions

#### `initWasm(): Promise<void>`

Initialize the WASM module. Must be called before any verification.

#### `verifyReceipt(receipt, publicKeys): VerificationResult`

Verify a signed RunReceipt against public keys.

#### `verifyMerkleProof(leafHash, proof, root): boolean`

Verify a Merkle inclusion proof.

#### `sha256(data: Uint8Array): string`

Compute SHA-256 hash.

#### `keccak256(data: Uint8Array): string`

Compute Keccak-256 hash (Ethereum-compatible).

#### `verifySignature(publicKey, message, signature): boolean`

Verify an Ed25519 signature.

### Chain Verification

#### `fetchAndVerifyChain(receiptId, options): Promise<AttestationChain>`

Fetch and verify attestations from multiple sources:
- **Rekor** - Sigstore transparency log
- **EAS** - Ethereum Attestation Service
- **Solana** - Aegis Registry

## Building from Source

```bash
# Build WASM
./scripts/build-wasm.sh

# Or manually:
cd crates/cyntra-trust-wasm
wasm-pack build --target web --release
```

## License

MIT
