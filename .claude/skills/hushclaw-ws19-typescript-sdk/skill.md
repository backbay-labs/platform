---
name: hushclaw-ws19-typescript-sdk
description: Create @hushclaw/sdk TypeScript package with verification utilities
---

# WS19: TypeScript SDK

Create `@hushclaw/sdk` TypeScript package with verification utilities matching Python SDK capabilities.

## Priority: P1 (Ecosystem Parity)

## Working Directory
`/Users/connor/Medica/hushclaw`

## Branch
`hushclaw/ws19-typescript-sdk`

## Context

The Python SDK (`packages/hush-py/`) provides:
- Receipt verification
- Merkle tree operations
- Canonical JSON (RFC 8785)
- Guard implementations
- Native acceleration (optional)

The TypeScript SDK should provide equivalent functionality for Node.js and browser environments.

## Deliverables

### 1. Package Structure

```
packages/hush-ts/
├── package.json
├── tsconfig.json
├── src/
│   ├── index.ts           # Main exports
│   ├── types.ts           # Core type definitions
│   ├── receipt.ts         # Receipt types and verification
│   ├── merkle.ts          # Merkle tree operations
│   ├── canonical.ts       # RFC 8785 canonical JSON
│   ├── guards/
│   │   ├── index.ts
│   │   ├── forbidden-path.ts
│   │   ├── egress-allowlist.ts
│   │   ├── secret-leak.ts
│   │   └── types.ts
│   └── crypto/
│       ├── index.ts
│       ├── hash.ts        # SHA-256, Keccak-256
│       └── sign.ts        # Ed25519 (via noble-ed25519)
├── tests/
│   ├── receipt.test.ts
│   ├── merkle.test.ts
│   ├── canonical.test.ts
│   └── guards.test.ts
└── README.md
```

### 2. package.json

```json
{
  "name": "@hushclaw/sdk",
  "version": "0.1.0",
  "description": "TypeScript SDK for hushclaw security verification",
  "main": "dist/index.js",
  "module": "dist/index.mjs",
  "types": "dist/index.d.ts",
  "exports": {
    ".": {
      "import": "./dist/index.mjs",
      "require": "./dist/index.js",
      "types": "./dist/index.d.ts"
    }
  },
  "scripts": {
    "build": "tsup src/index.ts --format cjs,esm --dts",
    "test": "vitest run",
    "lint": "eslint src/",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "@noble/hashes": "^1.3.0",
    "@noble/ed25519": "^2.0.0"
  },
  "devDependencies": {
    "tsup": "^8.0.0",
    "typescript": "^5.3.0",
    "vitest": "^1.0.0",
    "eslint": "^8.56.0",
    "@typescript-eslint/eslint-plugin": "^6.0.0"
  },
  "files": ["dist"],
  "repository": {
    "type": "git",
    "url": "https://github.com/hushclaw/hushclaw.git",
    "directory": "packages/hush-ts"
  },
  "license": "MIT",
  "keywords": ["hushclaw", "security", "verification", "attestation", "ai-agents"]
}
```

### 3. Core Types (src/types.ts)

```typescript
export interface Receipt {
  version: string;
  timestamp: string;
  session_id: string;
  action: Action;
  verdict: Verdict;
  provenance: Provenance;
}

export interface SignedReceipt {
  receipt: Receipt;
  signature: string;
  public_key: string;
}

export interface Verdict {
  passed: boolean;
  guard_results: GuardResult[];
}

export interface GuardResult {
  guard: string;
  allowed: boolean;
  message: string;
  severity: 'info' | 'warn' | 'block';
}

export interface Provenance {
  tool_version: string;
  policy_hash: string;
  ruleset: string;
}
```

### 4. Receipt Verification (src/receipt.ts)

```typescript
import { sha256 } from '@noble/hashes/sha256';
import { ed25519 } from '@noble/ed25519';
import { canonicalize } from './canonical';
import type { SignedReceipt } from './types';

export interface VerificationResult {
  valid: boolean;
  errors: string[];
}

export async function verifyReceipt(
  signedReceipt: SignedReceipt,
  trustedKeys: string[]
): Promise<VerificationResult> {
  const errors: string[] = [];

  // Check public key is trusted
  if (!trustedKeys.includes(signedReceipt.public_key)) {
    errors.push('Public key not in trusted set');
  }

  // Canonicalize receipt
  const canonical = canonicalize(signedReceipt.receipt);
  const message = new TextEncoder().encode(canonical);

  // Verify signature
  const signature = hexToBytes(signedReceipt.signature);
  const publicKey = hexToBytes(signedReceipt.public_key);

  const valid = await ed25519.verify(signature, message, publicKey);
  if (!valid) {
    errors.push('Invalid signature');
  }

  return { valid: errors.length === 0, errors };
}
```

### 5. Merkle Tree (src/merkle.ts)

```typescript
import { sha256 } from '@noble/hashes/sha256';

export class MerkleTree {
  private leaves: Uint8Array[];
  private layers: Uint8Array[][];

  constructor(leaves: Uint8Array[]) {
    this.leaves = leaves.map(leaf => this.hashLeaf(leaf));
    this.layers = this.buildTree();
  }

  private hashLeaf(data: Uint8Array): Uint8Array {
    // RFC 6962: 0x00 prefix for leaf nodes
    const prefixed = new Uint8Array([0x00, ...data]);
    return sha256(prefixed);
  }

  private hashNode(left: Uint8Array, right: Uint8Array): Uint8Array {
    // RFC 6962: 0x01 prefix for internal nodes
    const combined = new Uint8Array([0x01, ...left, ...right]);
    return sha256(combined);
  }

  get root(): Uint8Array {
    return this.layers[this.layers.length - 1][0];
  }

  inclusionProof(index: number): MerkleProof {
    // Generate inclusion proof for leaf at index
  }
}

export interface MerkleProof {
  leaf_index: number;
  hashes: Uint8Array[];
  directions: ('left' | 'right')[];
}
```

### 6. Canonical JSON (src/canonical.ts)

```typescript
// RFC 8785 JCS implementation
export function canonicalize(obj: unknown): string {
  if (obj === null) return 'null';
  if (typeof obj === 'boolean') return obj ? 'true' : 'false';
  if (typeof obj === 'number') return canonicalizeNumber(obj);
  if (typeof obj === 'string') return JSON.stringify(obj);
  if (Array.isArray(obj)) {
    return '[' + obj.map(canonicalize).join(',') + ']';
  }
  if (typeof obj === 'object') {
    const keys = Object.keys(obj).sort();
    const pairs = keys.map(k => `${JSON.stringify(k)}:${canonicalize(obj[k])}`);
    return '{' + pairs.join(',') + '}';
  }
  throw new Error(`Cannot canonicalize ${typeof obj}`);
}

function canonicalizeNumber(n: number): string {
  if (!Number.isFinite(n)) throw new Error('Cannot canonicalize non-finite number');
  if (Object.is(n, -0)) return '0';
  return JSON.stringify(n);
}
```

### 7. CI Integration

Add to `.github/workflows/ci.yml`:

```yaml
  test-typescript-sdk:
    name: TypeScript SDK
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: cd packages/hush-ts && npm ci
      - run: cd packages/hush-ts && npm run typecheck
      - run: cd packages/hush-ts && npm run lint
      - run: cd packages/hush-ts && npm test
```

Add to `.github/workflows/release.yml`:

```yaml
  publish-typescript-sdk:
    name: Publish @hushclaw/sdk
    needs: [preflight]
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          registry-url: 'https://registry.npmjs.org'
      - run: cd packages/hush-ts && npm ci
      - run: cd packages/hush-ts && npm run build
      - run: cd packages/hush-ts && npm publish --access public
        env:
          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}
```

## Required Workflow

Follow these superpowers skills in order:

1. **`/superpowers:writing-plans`** - Create detailed implementation plan
2. **`/superpowers:subagent-driven-development`** - Execute with fast iteration + review stages
3. **`/superpowers:verification-before-completion`** - Verify package builds, tests pass, types check

## Acceptance Criteria

- [ ] Package structure created
- [ ] Receipt verification works (matches Rust implementation)
- [ ] Merkle tree operations work (RFC 6962 compatible)
- [ ] Canonical JSON works (RFC 8785 compatible)
- [ ] All tests pass
- [ ] TypeScript types are complete
- [ ] CI job added
- [ ] Release workflow updated
- [ ] README documents usage

## Estimated Effort
4-6 hours

## Dependencies
None - can run immediately

## Source References

- `packages/hush-py/` (Python SDK for reference)
- `crates/hush-core/src/merkle.rs` (Rust Merkle implementation)
- `crates/hush-core/src/canonical.rs` (Rust canonical JSON)
- RFC 6962 (Certificate Transparency)
- RFC 8785 (JCS canonical JSON)
