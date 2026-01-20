//! RFC 6962-compatible Merkle tree (Certificate Transparency style).
//!
//! This is the tree required for Aegis Spine log checkpoints as specified in
//! `docs/specs/cyntra-aegis-spine.md`:
//! - `LeafHash(leaf_bytes) = SHA256(0x00 || leaf_bytes)`
//! - `NodeHash(left,right) = SHA256(0x01 || left || right)`
//!
//! Unlike the simple Merkle tree in `merkle.rs`, this implementation does **not**
//! "duplicate last" when a level has an odd number of nodes; it carries the last
//! node upward unchanged (left-balanced / append-only semantics).

use crate::error::{Result, TrustError};
use crate::hashing::{Hash, sha256};

pub fn ct_leaf_hash(leaf_bytes: &[u8]) -> Hash {
    let mut buf = Vec::with_capacity(1 + leaf_bytes.len());
    buf.push(0x00);
    buf.extend_from_slice(leaf_bytes);
    sha256(&buf)
}

pub fn ct_node_hash(left: &Hash, right: &Hash) -> Hash {
    let mut buf = Vec::with_capacity(1 + 32 + 32);
    buf.push(0x01);
    buf.extend_from_slice(left.as_bytes());
    buf.extend_from_slice(right.as_bytes());
    sha256(&buf)
}

#[derive(Clone, Debug)]
pub struct CtMerkleTree {
    levels: Vec<Vec<Hash>>,
}

impl CtMerkleTree {
    pub fn from_leaf_bytes<T: AsRef<[u8]>>(leaves: &[T]) -> Result<Self> {
        if leaves.is_empty() {
            return Err(TrustError::EmptyTree);
        }

        let mut levels: Vec<Vec<Hash>> = Vec::new();
        let mut current: Vec<Hash> = leaves.iter().map(|l| ct_leaf_hash(l.as_ref())).collect();
        levels.push(current.clone());

        while current.len() > 1 {
            let mut next: Vec<Hash> = Vec::with_capacity((current.len() + 1) / 2);
            let mut i = 0;
            while i < current.len() {
                if i + 1 < current.len() {
                    next.push(ct_node_hash(&current[i], &current[i + 1]));
                } else {
                    // Carry last node upward unchanged.
                    next.push(current[i]);
                }
                i += 2;
            }
            levels.push(next.clone());
            current = next;
        }

        Ok(Self { levels })
    }

    pub fn leaf_count(&self) -> usize {
        self.levels.first().map(|l| l.len()).unwrap_or(0)
    }

    pub fn root(&self) -> Hash {
        // Safe: constructor enforces non-empty.
        self.levels
            .last()
            .and_then(|l| l.first())
            .copied()
            .unwrap_or_else(Hash::zero)
    }

    pub fn inclusion_proof(&self, leaf_index: usize) -> Result<CtInclusionProof> {
        let tree_size = self.leaf_count();
        if leaf_index >= tree_size {
            return Err(TrustError::InvalidProofIndex {
                index: leaf_index,
                leaves: tree_size,
            });
        }

        let mut audit_path: Vec<Hash> = Vec::new();
        let mut idx = leaf_index;

        for level in &self.levels {
            if level.len() <= 1 {
                break;
            }

            if idx % 2 == 0 {
                let sib = idx + 1;
                if sib < level.len() {
                    audit_path.push(level[sib]);
                }
            } else {
                audit_path.push(level[idx - 1]);
            }

            idx /= 2;
        }

        Ok(CtInclusionProof {
            tree_size,
            leaf_index,
            audit_path,
        })
    }
}

#[derive(Clone, Debug)]
pub struct CtInclusionProof {
    pub tree_size: usize,
    pub leaf_index: usize,
    pub audit_path: Vec<Hash>,
}

impl CtInclusionProof {
    pub fn compute_root(&self, leaf_bytes: &[u8]) -> Result<Hash> {
        if self.tree_size == 0 || self.leaf_index >= self.tree_size {
            return Err(TrustError::MerkleProofFailed);
        }

        let mut h = ct_leaf_hash(leaf_bytes);
        let mut idx = self.leaf_index;
        let mut size = self.tree_size;
        let mut it = self.audit_path.iter();

        while size > 1 {
            if idx % 2 == 0 {
                if idx + 1 < size {
                    let sibling = it.next().ok_or(TrustError::MerkleProofFailed)?;
                    h = ct_node_hash(&h, sibling);
                } // else: carried upward (no sibling at this level)
            } else {
                let sibling = it.next().ok_or(TrustError::MerkleProofFailed)?;
                h = ct_node_hash(sibling, &h);
            }

            idx /= 2;
            size = (size + 1) / 2;
        }

        if it.next().is_some() {
            return Err(TrustError::MerkleProofFailed);
        }

        Ok(h)
    }

    pub fn verify(&self, leaf_bytes: &[u8], expected_root: &Hash) -> bool {
        self.compute_root(leaf_bytes)
            .map(|root| &root == expected_root)
            .unwrap_or(false)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tree_hash_recursive(level0: &[Hash]) -> Hash {
        match level0.len() {
            0 => Hash::zero(),
            1 => level0[0],
            n => {
                let k = largest_power_of_two_less_than(n);
                let left = tree_hash_recursive(&level0[..k]);
                let right = tree_hash_recursive(&level0[k..]);
                ct_node_hash(&left, &right)
            }
        }
    }

    fn largest_power_of_two_less_than(n: usize) -> usize {
        // Largest power of two strictly less than n (RFC 6962 tree split).
        let mut p = 1usize;
        while (p << 1) < n {
            p <<= 1;
        }
        p
    }

    #[test]
    fn ct_root_matches_recursive_reference() {
        for n in 1..32usize {
            let leaves: Vec<Vec<u8>> = (0..n).map(|i| format!("leaf-{i}").into_bytes()).collect();
            let tree = CtMerkleTree::from_leaf_bytes(&leaves).unwrap();

            let leaf_hashes: Vec<Hash> = leaves.iter().map(|l| ct_leaf_hash(l)).collect();
            let expected = tree_hash_recursive(&leaf_hashes);
            assert_eq!(tree.root(), expected, "n={n}");
        }
    }

    #[test]
    fn ct_inclusion_proofs_roundtrip() {
        let leaves: Vec<Vec<u8>> = (0..25usize).map(|i| format!("leaf-{i}").into_bytes()).collect();
        let tree = CtMerkleTree::from_leaf_bytes(&leaves).unwrap();
        let root = tree.root();

        for (idx, leaf) in leaves.iter().enumerate() {
            let proof = tree.inclusion_proof(idx).unwrap();
            assert!(proof.verify(leaf, &root), "idx={idx}");
        }
    }

    #[test]
    fn ct_inclusion_proof_rejects_wrong_leaf() {
        let leaves: Vec<Vec<u8>> = (0..10usize).map(|i| format!("leaf-{i}").into_bytes()).collect();
        let tree = CtMerkleTree::from_leaf_bytes(&leaves).unwrap();
        let root = tree.root();

        let proof = tree.inclusion_proof(3).unwrap();
        assert!(!proof.verify(b"wrong", &root));
    }
}

