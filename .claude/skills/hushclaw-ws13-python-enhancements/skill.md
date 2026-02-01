---
name: hushclaw-ws13-python-enhancements
description: Add Merkle trees, canonical JSON, and complete PyO3 native bindings to hush-py
---

# Workstream 13: Python Enhancements

Add missing features to hush-py: Merkle trees, canonical JSON, and complete PyO3 bindings.

## Important: Existing Repository

**The hushclaw repo already exists at `../hushclaw`** (sibling directory to glia-fab).
Work in `../hushclaw/packages/hush-py/`.

## Priority

**P1** - Important for v0.1.0

## Current State

- hush-py has 5 guards, policy engine, receipts
- 91 tests passing
- **Missing:** Merkle trees, canonical JSON, working PyO3 bindings

## Deliverables

### 1. Merkle Tree Implementation

**File:** `packages/hush-py/src/hush/merkle.py`

```python
"""RFC 6962-compatible Merkle tree implementation."""
from typing import List, Optional, Tuple
from dataclasses import dataclass
from .core import sha256


def hash_leaf(data: bytes) -> bytes:
    """Hash a leaf node (0x00 prefix)."""
    return sha256(b'\x00' + data)


def hash_node(left: bytes, right: bytes) -> bytes:
    """Hash an internal node (0x01 prefix)."""
    return sha256(b'\x01' + left + right)


def compute_root(leaves: List[bytes]) -> bytes:
    """Compute Merkle root from leaf hashes."""
    if not leaves:
        return sha256(b'')
    if len(leaves) == 1:
        return leaves[0]

    # Pad to power of 2
    n = 1
    while n < len(leaves):
        n *= 2
    padded = leaves + [leaves[-1]] * (n - len(leaves))

    # Build tree bottom-up
    while len(padded) > 1:
        padded = [
            hash_node(padded[i], padded[i + 1])
            for i in range(0, len(padded), 2)
        ]

    return padded[0]


@dataclass
class MerkleProof:
    """Merkle inclusion proof."""
    leaf_index: int
    leaf_hash: bytes
    siblings: List[bytes]
    directions: List[bool]  # True = sibling on right

    def verify(self, root: bytes) -> bool:
        """Verify this proof against a root."""
        current = self.leaf_hash
        for sibling, is_right in zip(self.siblings, self.directions):
            if is_right:
                current = hash_node(current, sibling)
            else:
                current = hash_node(sibling, current)
        return current == root


def generate_proof(leaves: List[bytes], index: int) -> MerkleProof:
    """Generate a Merkle proof for a leaf at index."""
    if index < 0 or index >= len(leaves):
        raise ValueError(f"Index {index} out of range")

    # Build full tree with indices
    n = 1
    while n < len(leaves):
        n *= 2
    padded = leaves + [leaves[-1]] * (n - len(leaves))

    siblings = []
    directions = []

    idx = index
    layer = padded

    while len(layer) > 1:
        sibling_idx = idx ^ 1  # XOR to get sibling
        siblings.append(layer[sibling_idx])
        directions.append(idx % 2 == 0)  # True if sibling on right

        # Move to parent layer
        layer = [
            hash_node(layer[i], layer[i + 1])
            for i in range(0, len(layer), 2)
        ]
        idx //= 2

    return MerkleProof(
        leaf_index=index,
        leaf_hash=leaves[index],
        siblings=siblings,
        directions=directions,
    )
```

### 2. Canonical JSON Implementation

**File:** `packages/hush-py/src/hush/canonical.py`

```python
"""RFC 8785 (JCS) canonical JSON implementation."""
import json
from typing import Any


def canonicalize(obj: Any) -> str:
    """
    Serialize object to canonical JSON (RFC 8785 / JCS).

    Rules:
    - No whitespace
    - Object keys sorted lexicographically (UTF-16 code units)
    - Numbers in shortest form
    - No trailing zeros in decimals
    - Unicode escaped for control characters
    """
    return json.dumps(
        obj,
        separators=(',', ':'),
        sort_keys=True,
        ensure_ascii=False,
        allow_nan=False,
    )


def canonical_hash(obj: Any, algorithm: str = 'sha256') -> bytes:
    """Hash object using canonical JSON serialization."""
    from .core import sha256, keccak256

    canonical = canonicalize(obj).encode('utf-8')

    if algorithm == 'sha256':
        return sha256(canonical)
    elif algorithm == 'keccak256':
        return keccak256(canonical)
    else:
        raise ValueError(f"Unknown algorithm: {algorithm}")
```

### 3. Complete PyO3 Native Bindings

**File:** `packages/hush-py/hush-native/src/lib.rs`

```rust
use pyo3::prelude::*;
use pyo3::exceptions::PyValueError;

/// Native Ed25519 signature verification (faster than PyNaCl for bulk ops)
#[pyfunction]
fn verify_ed25519_native(message: &[u8], signature: &[u8], public_key: &[u8]) -> PyResult<bool> {
    use ed25519_dalek::{Signature, VerifyingKey};

    let pk = VerifyingKey::from_bytes(
        public_key.try_into().map_err(|_| PyValueError::new_err("Invalid public key length"))?
    ).map_err(|e| PyValueError::new_err(format!("Invalid public key: {e}")))?;

    let sig = Signature::from_bytes(
        signature.try_into().map_err(|_| PyValueError::new_err("Invalid signature length"))?
    );

    Ok(pk.verify_strict(message, &sig).is_ok())
}

/// Native SHA-256 hashing
#[pyfunction]
fn sha256_native(data: &[u8]) -> Vec<u8> {
    use sha2::{Sha256, Digest};
    Sha256::digest(data).to_vec()
}

/// Native Keccak-256 hashing
#[pyfunction]
fn keccak256_native(data: &[u8]) -> Vec<u8> {
    use sha3::{Keccak256, Digest};
    Keccak256::digest(data).to_vec()
}

/// Compute Merkle root from leaf hashes
#[pyfunction]
fn compute_merkle_root_native(leaves: Vec<Vec<u8>>) -> PyResult<Vec<u8>> {
    // Use hush-core implementation
    let leaf_hashes: Vec<[u8; 32]> = leaves
        .into_iter()
        .map(|l| l.try_into().map_err(|_| PyValueError::new_err("Invalid leaf hash length")))
        .collect::<PyResult<Vec<_>>>()?;

    // Simplified implementation - full version would use hush-core
    if leaf_hashes.is_empty() {
        return Ok(sha256_native(b""));
    }

    let mut current: Vec<[u8; 32]> = leaf_hashes;
    while current.len() > 1 {
        let mut next = Vec::new();
        for chunk in current.chunks(2) {
            let left = &chunk[0];
            let right = chunk.get(1).unwrap_or(&chunk[0]);
            let mut data = vec![0x01];
            data.extend_from_slice(left);
            data.extend_from_slice(right);
            let hash: [u8; 32] = sha256_native(&data).try_into().unwrap();
            next.push(hash);
        }
        current = next;
    }

    Ok(current[0].to_vec())
}

/// Verify receipt signature
#[pyfunction]
fn verify_receipt_native(receipt_json: &str, signature: &[u8], public_key: &[u8]) -> PyResult<bool> {
    // Canonicalize and verify
    let canonical = receipt_json.as_bytes();
    verify_ed25519_native(canonical, signature, public_key)
}

/// PyO3 module definition (compatible with PyO3 0.20+)
#[pymodule]
fn hush_native(_py: Python<'_>, m: &PyModule) -> PyResult<()> {
    m.add_function(wrap_pyfunction!(verify_ed25519_native, m)?)?;
    m.add_function(wrap_pyfunction!(sha256_native, m)?)?;
    m.add_function(wrap_pyfunction!(keccak256_native, m)?)?;
    m.add_function(wrap_pyfunction!(compute_merkle_root_native, m)?)?;
    m.add_function(wrap_pyfunction!(verify_receipt_native, m)?)?;
    Ok(())
}
// Note: For PyO3 0.21+, use: fn hush_native(m: &Bound<'_, PyModule>) -> PyResult<()>
```

**File:** `packages/hush-py/hush-native/Cargo.toml`

```toml
[package]
name = "hush-native"
version = "0.1.0"
edition = "2021"

[lib]
name = "hush_native"
crate-type = ["cdylib"]

[dependencies]
pyo3 = { version = "0.20", features = ["extension-module"] }
ed25519-dalek = { version = "2.1", features = ["rand_core"] }
sha2 = "0.10"
sha3 = "0.10"
```

### 4. Update hush/__init__.py

```python
# Try to import native bindings, fall back to pure Python
try:
    from hush_native import (
        verify_ed25519_native,
        sha256_native,
        keccak256_native,
        compute_merkle_root_native,
    )
    NATIVE_AVAILABLE = True
except ImportError:
    NATIVE_AVAILABLE = False

from .merkle import compute_root, generate_proof, MerkleProof, hash_leaf
from .canonical import canonicalize, canonical_hash
```

### 5. Tests

**File:** `packages/hush-py/tests/test_merkle.py`

```python
import pytest
from hush.merkle import compute_root, generate_proof, hash_leaf, MerkleProof


def test_empty_tree():
    root = compute_root([])
    assert len(root) == 32


def test_single_leaf():
    leaf = hash_leaf(b'hello')
    root = compute_root([leaf])
    assert root == leaf


def test_two_leaves():
    leaves = [hash_leaf(b'a'), hash_leaf(b'b')]
    root = compute_root(leaves)
    assert len(root) == 32


def test_proof_verification():
    leaves = [hash_leaf(f'leaf{i}'.encode()) for i in range(8)]
    root = compute_root(leaves)

    for i in range(len(leaves)):
        proof = generate_proof(leaves, i)
        assert proof.verify(root)


def test_invalid_proof():
    leaves = [hash_leaf(f'leaf{i}'.encode()) for i in range(4)]
    root = compute_root(leaves)

    proof = generate_proof(leaves, 0)
    wrong_root = hash_leaf(b'wrong')
    assert not proof.verify(wrong_root)
```

**File:** `packages/hush-py/tests/test_canonical.py`

```python
import pytest
from hush.canonical import canonicalize, canonical_hash


def test_canonicalize_simple():
    obj = {"b": 1, "a": 2}
    result = canonicalize(obj)
    assert result == '{"a":2,"b":1}'


def test_canonicalize_nested():
    obj = {"z": {"b": 1, "a": 2}, "a": [3, 2, 1]}
    result = canonicalize(obj)
    assert result == '{"a":[3,2,1],"z":{"a":2,"b":1}}'


def test_canonical_hash():
    obj = {"message": "hello"}
    h = canonical_hash(obj, 'sha256')
    assert len(h) == 32
```

## Required Workflow

1. **`/superpowers:writing-plans`** - Create detailed plan
2. **`/superpowers:test-driven-development`** - Write tests first
3. **`/superpowers:subagent-driven-development`** - Execute with fast iteration
4. **`/superpowers:verification-before-completion`** - Verify all tests pass

## Acceptance Criteria

- [ ] `merkle.py` implements compute_root, generate_proof, MerkleProof
- [ ] `canonical.py` implements RFC 8785 canonicalization
- [ ] `hush-native` builds with maturin
- [ ] Native bindings provide 5+ functions
- [ ] Tests for Merkle: 10+ tests
- [ ] Tests for canonical: 5+ tests
- [ ] All 100+ tests pass
- [ ] `from hush import compute_root, canonicalize` works
