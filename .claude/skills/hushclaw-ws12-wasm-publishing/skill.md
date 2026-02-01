---
name: hushclaw-ws12-wasm-publishing
description: Complete hush-wasm npm publishing workflow and fix package configuration
---

# Workstream 12: WASM Publishing

Complete the npm publishing workflow for @hushclaw/wasm package.

## Important: Existing Repository

**The hushclaw repo already exists at `../hushclaw`** (sibling directory to glia-fab).
Work in `../hushclaw/crates/hush-wasm/` and `../hushclaw/.github/workflows/`.

## Priority

**P0** - Required for v0.1.0

## Current State

- `crates/hush-wasm/` exists with working WASM bindings
- `package.json` configured for `@hushclaw/wasm`
- TypeScript types exist in `types/hush_wasm.d.ts`
- Build script exists at `build.sh`
- **Missing:** npm publishing job in release.yml

## Deliverables

### 1. Update Release Workflow

**File:** `.github/workflows/release.yml`

Add job after `publish-npm` (which publishes @hushclaw/openclaw):

```yaml
  publish-wasm:
    name: Publish @hushclaw/wasm to npm
    runs-on: ubuntu-latest
    needs: [preflight]
    steps:
      - uses: actions/checkout@v4

      - name: Setup Rust
        uses: dtolnay/rust-toolchain@stable
        with:
          targets: wasm32-unknown-unknown

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          registry-url: 'https://registry.npmjs.org'

      - name: Install wasm-pack
        run: cargo install wasm-pack

      - name: Build WASM (web target)
        run: |
          cd crates/hush-wasm
          wasm-pack build --target web --release --out-dir pkg

      - name: Copy package files
        run: |
          cd crates/hush-wasm
          cp package.json pkg/
          cp README.npm.md pkg/README.md
          cp types/hush_wasm.d.ts pkg/

      - name: Set version from tag
        run: |
          VERSION=${GITHUB_REF#refs/tags/v}
          cd crates/hush-wasm/pkg
          npm version $VERSION --no-git-tag-version

      - name: Publish to npm
        run: |
          cd crates/hush-wasm/pkg
          npm publish --access public
        env:
          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}
```

### 2. Fix package.json

**File:** `crates/hush-wasm/package.json`

Ensure correct configuration:

```json
{
  "name": "@hushclaw/wasm",
  "version": "0.1.0",
  "description": "WebAssembly bindings for hushclaw verification primitives",
  "main": "hush_wasm.js",
  "types": "hush_wasm.d.ts",
  "files": [
    "hush_wasm.js",
    "hush_wasm.d.ts",
    "hush_wasm_bg.wasm",
    "hush_wasm_bg.wasm.d.ts"
  ],
  "repository": {
    "type": "git",
    "url": "https://github.com/hushclaw/hushclaw.git",
    "directory": "crates/hush-wasm"
  },
  "keywords": [
    "wasm",
    "webassembly",
    "crypto",
    "verification",
    "attestation",
    "hushclaw"
  ],
  "author": "Hushclaw Authors",
  "license": "MIT",
  "bugs": {
    "url": "https://github.com/hushclaw/hushclaw/issues"
  },
  "homepage": "https://hushclaw.dev"
}
```

### 3. Improve README.npm.md

**File:** `crates/hush-wasm/README.npm.md`

```markdown
# @hushclaw/wasm

WebAssembly bindings for hushclaw verification primitives.

## Installation

```bash
npm install @hushclaw/wasm
```

## Usage

### Browser (ESM)

```javascript
import init, {
  hash_sha256,
  verify_ed25519,
  verify_receipt
} from '@hushclaw/wasm';

await init();

// Hash data
const hash = hash_sha256('hello world');
console.log(hash); // hex string

// Verify Ed25519 signature
const valid = verify_ed25519(message, signature, publicKey);

// Verify a signed receipt
const receipt = {
  receipt: { id: '...', artifact_root: '...', event_count: 10 },
  signature: '...',
  public_key: '...'
};
const isValid = verify_receipt(JSON.stringify(receipt));
```

### Node.js

```javascript
const { hash_sha256, verify_ed25519 } = require('@hushclaw/wasm');

// Same API as browser
```

## API

| Function | Description |
|----------|-------------|
| `hash_sha256(data)` | SHA-256 hash (hex) |
| `hash_keccak256(data)` | Keccak-256 hash (0x-prefixed) |
| `verify_ed25519(msg, sig, pubkey)` | Verify Ed25519 signature |
| `verify_receipt(json)` | Verify SignedReceipt |
| `verify_merkle_proof(root, leaf, proof, index)` | Verify Merkle inclusion |
| `compute_merkle_root(leaves)` | Compute Merkle root |

## Bundle Size

~268KB (gzipped: ~90KB)

## License

MIT
```

### 4. Add WASM CI Test

**File:** `.github/workflows/ci.yml`

Add WASM build verification:

```yaml
  wasm:
    name: WASM Build
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Setup Rust
        uses: dtolnay/rust-toolchain@stable
        with:
          targets: wasm32-unknown-unknown

      - name: Install wasm-pack
        run: cargo install wasm-pack

      - name: Build WASM
        run: |
          cd crates/hush-wasm
          wasm-pack build --target web --release

      - name: Check bundle size
        run: |
          SIZE=$(wc -c < crates/hush-wasm/pkg/hush_wasm_bg.wasm)
          echo "Bundle size: $SIZE bytes"
          if [ $SIZE -gt 512000 ]; then
            echo "ERROR: Bundle exceeds 500KB limit"
            exit 1
          fi
```

## Required Workflow

1. **`/superpowers:writing-plans`** - Create detailed plan
2. **`/superpowers:subagent-driven-development`** - Execute with fast iteration
3. **`/superpowers:verification-before-completion`** - Verify workflow works

## Acceptance Criteria

- [ ] `publish-wasm` job added to release.yml
- [ ] Job builds WASM with wasm-pack
- [ ] Job publishes to npm as @hushclaw/wasm
- [ ] package.json has correct metadata
- [ ] README.npm.md has usage examples
- [ ] CI verifies WASM build and bundle size
- [ ] Manual test: `npm pack` produces valid tarball
