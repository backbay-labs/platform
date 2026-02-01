---
name: hushclaw-ws6-wasm
description: Create hush-wasm WASM bindings for browser verification
---

# Workstream 6: WASM Bindings (hush-wasm)

Create WebAssembly bindings for hush-core to enable browser-based verification.

## Important: Existing Repository

**The hushclaw repo already exists at `../hushclaw`** (sibling directory to glia-fab).
WASM bindings should be created in `../hushclaw/crates/hush-wasm/`.

## Objective

Enable browser and Node.js verification of receipts and signatures using WebAssembly.

## Deliverables

### 1. hush-wasm Crate

**File:** `crates/hush-wasm/Cargo.toml`

```toml
[package]
name = "hush-wasm"
version = "0.1.0"
edition = "2021"

[lib]
crate-type = ["cdylib", "rlib"]

[dependencies]
hush-core = { path = "../hush-core" }
wasm-bindgen = "0.2"
js-sys = "0.3"
serde-wasm-bindgen = "0.6"
console_error_panic_hook = "0.1"

[dev-dependencies]
wasm-bindgen-test = "0.3"
```

### 2. WASM Exports

**File:** `crates/hush-wasm/src/lib.rs`

```rust
use wasm_bindgen::prelude::*;
use hush_core::{verify_signature, sha256, keccak256, Receipt, SignedReceipt};

#[wasm_bindgen(start)]
pub fn init() {
    console_error_panic_hook::set_once();
}

#[wasm_bindgen]
pub fn verify_receipt(receipt_json: &str) -> Result<bool, JsValue> {
    let signed: SignedReceipt = serde_json::from_str(receipt_json)
        .map_err(|e| JsValue::from_str(&e.to_string()))?;
    Ok(signed.verify().is_ok())
}

#[wasm_bindgen]
pub fn hash_sha256(data: &[u8]) -> Vec<u8> {
    sha256(data).to_vec()
}

#[wasm_bindgen]
pub fn hash_keccak256(data: &[u8]) -> Vec<u8> {
    keccak256(data).to_vec()
}

#[wasm_bindgen]
pub fn verify_ed25519(message: &[u8], signature: &[u8], public_key: &[u8]) -> bool {
    verify_signature(message, signature, public_key).is_ok()
}
```

### 3. TypeScript Types

**File:** `crates/hush-wasm/pkg/hush_wasm.d.ts` (generated + augmented)

```typescript
export function init(): void;
export function verify_receipt(receipt_json: string): boolean;
export function hash_sha256(data: Uint8Array): Uint8Array;
export function hash_keccak256(data: Uint8Array): Uint8Array;
export function verify_ed25519(message: Uint8Array, signature: Uint8Array, public_key: Uint8Array): boolean;
```

### 4. npm Package

**File:** `crates/hush-wasm/package.json`

```json
{
  "name": "@hushclaw/wasm",
  "version": "0.1.0",
  "description": "WebAssembly bindings for hushclaw cryptographic verification",
  "main": "hush_wasm.js",
  "types": "hush_wasm.d.ts",
  "files": ["hush_wasm_bg.wasm", "hush_wasm.js", "hush_wasm.d.ts"],
  "repository": "https://github.com/hushclaw/hushclaw",
  "license": "MIT"
}
```

### 5. Build Script

**File:** `crates/hush-wasm/build.sh`

```bash
#!/bin/bash
wasm-pack build --target web --out-dir pkg
wasm-pack build --target nodejs --out-dir pkg-node
```

### 6. Tests

**File:** `crates/hush-wasm/tests/web.rs`

```rust
use wasm_bindgen_test::*;
use hush_wasm::*;

wasm_bindgen_test_configure!(run_in_browser);

#[wasm_bindgen_test]
fn test_sha256() {
    let hash = hash_sha256(b"hello");
    assert_eq!(hash.len(), 32);
}

#[wasm_bindgen_test]
fn test_verify_receipt() {
    // Test with valid receipt JSON
}
```

## Source References

- `crates/cyntra-trust-wasm/src/` (original WASM bindings in glia-fab)
- `packages/verify/src/` (TypeScript verification code)

## Required Workflow

Follow these superpowers skills in order:

1. **`/superpowers:writing-plans`** - Create detailed plan
2. **`/superpowers:test-driven-development`** - Write WASM tests first
3. **`/superpowers:subagent-driven-development`** - Execute with fast iteration
4. **`/superpowers:verification-before-completion`** - Verify WASM builds and tests pass

## Acceptance Criteria

- [ ] `wasm-pack build` succeeds
- [ ] WASM tests pass in browser (wasm-bindgen-test)
- [ ] TypeScript types are correct
- [ ] Bundle size < 500KB
- [ ] Works in both browser and Node.js
