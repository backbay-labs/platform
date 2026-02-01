# cyntra-trust

Python bindings for Cyntra trust primitives (Rust-based).

## Features

- Ed25519 signing and verification
- SHA-256 and Keccak-256 hashing
- Merkle tree construction and proof verification
- Signed RunReceipt handling

## Installation

```bash
pip install cyntra-trust
```

Or build from source with maturin:

```bash
maturin develop --release
```

## Usage

```python
from cyntra_trust import (
    Keypair, PublicKey, Signature,
    sha256, keccak256,
    MerkleTree,
    sign_receipt, verify_receipt,
)

# Generate keypair
kp = Keypair.generate()
pubkey = kp.public_key()

# Sign data
sig = kp.sign(b"hello")
assert pubkey.verify(b"hello", sig)

# Hash data
h = sha256(b"hello")
print(h)  # 0x2cf24dba...

# Build Merkle tree
tree = MerkleTree.from_data([b"leaf1", b"leaf2", b"leaf3"])
print(tree.root())  # 0x...

proof = tree.get_proof(0)
assert proof.verify()
```
