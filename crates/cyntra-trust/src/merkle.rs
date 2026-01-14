//! Merkle tree construction and proof verification.
//!
//! Note: this is a simple "duplicate-last" Merkle tree, suitable for local
//! integrity checks. For transparency-log checkpoints (append-only + consistency
//! proofs), use an RFC 6962-compatible Merkle tree as specified in
//! `docs/specs/cyntra-aegis-spine.md`.

use serde::{Deserialize, Serialize};

use crate::error::{Result, TrustError};
use crate::hashing::{Hash, sha256, concat_hashes};

/// A Merkle tree built from leaf hashes
#[derive(Clone, Debug)]
pub struct MerkleTree {
    /// All nodes in the tree (leaves + internal nodes)
    /// Layout: [leaves..., level1..., level2..., ..., root]
    nodes: Vec<Hash>,
    /// Number of leaves
    leaf_count: usize,
}

impl MerkleTree {
    /// Build a Merkle tree from leaf data (hashes each item first)
    pub fn from_data<T: AsRef<[u8]>>(items: &[T]) -> Result<Self> {
        if items.is_empty() {
            return Err(TrustError::EmptyTree);
        }

        let leaves: Vec<Hash> = items.iter().map(|item| sha256(item.as_ref())).collect();
        Self::from_leaves(leaves)
    }

    /// Build a Merkle tree from pre-computed leaf hashes
    pub fn from_leaves(leaves: Vec<Hash>) -> Result<Self> {
        if leaves.is_empty() {
            return Err(TrustError::EmptyTree);
        }

        let leaf_count = leaves.len();

        // Calculate total nodes needed
        // For n leaves, we need at most 2n-1 nodes
        let mut nodes = Vec::with_capacity(leaf_count * 2);
        nodes.extend(leaves);

        // Build tree level by level
        let mut level_start = 0;
        let mut level_len = leaf_count;

        while level_len > 1 {
            let next_level_start = nodes.len();

            for i in (0..level_len).step_by(2) {
                let left = &nodes[level_start + i];
                let right = if i + 1 < level_len {
                    &nodes[level_start + i + 1]
                } else {
                    // Odd number of nodes: duplicate the last one
                    left
                };
                nodes.push(concat_hashes(left, right));
            }

            level_start = next_level_start;
            level_len = (level_len + 1) / 2;
        }

        Ok(Self { nodes, leaf_count })
    }

    /// Build from hex-encoded leaf hashes
    pub fn from_hex_leaves(hex_leaves: &[String]) -> Result<Self> {
        let leaves: Result<Vec<Hash>> = hex_leaves
            .iter()
            .map(|h| Hash::from_hex(h))
            .collect();
        Self::from_leaves(leaves?)
    }

    /// Get the Merkle root
    pub fn root(&self) -> Hash {
        // Root is always the last element
        self.nodes[self.nodes.len() - 1]
    }

    /// Get the number of leaves
    pub fn leaf_count(&self) -> usize {
        self.leaf_count
    }

    /// Get a leaf hash by index
    pub fn leaf(&self, index: usize) -> Option<&Hash> {
        if index < self.leaf_count {
            Some(&self.nodes[index])
        } else {
            None
        }
    }

    /// Generate an inclusion proof for a leaf
    pub fn get_proof(&self, leaf_index: usize) -> Result<MerkleProof> {
        if leaf_index >= self.leaf_count {
            return Err(TrustError::InvalidProofIndex {
                index: leaf_index,
                leaves: self.leaf_count,
            });
        }

        let mut siblings = Vec::new();
        let mut path_bits = Vec::new();

        let mut current_index = leaf_index;
        let mut level_start = 0;
        let mut level_len = self.leaf_count;

        while level_len > 1 {
            // Determine sibling index
            let sibling_index = if current_index % 2 == 0 {
                // We're on the left, sibling is on the right
                path_bits.push(false);
                if current_index + 1 < level_len {
                    current_index + 1
                } else {
                    current_index // Duplicate case
                }
            } else {
                // We're on the right, sibling is on the left
                path_bits.push(true);
                current_index - 1
            };

            siblings.push(self.nodes[level_start + sibling_index]);

            // Move to parent
            current_index /= 2;
            level_start += level_len;
            level_len = (level_len + 1) / 2;
        }

        Ok(MerkleProof {
            leaf_hash: self.nodes[leaf_index],
            siblings,
            path_bits,
            root: self.root(),
        })
    }
}

/// A Merkle inclusion proof
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct MerkleProof {
    /// The leaf hash being proven
    pub leaf_hash: Hash,
    /// Sibling hashes along the path to root
    pub siblings: Vec<Hash>,
    /// Path direction bits (false = left, true = right)
    pub path_bits: Vec<bool>,
    /// Expected root
    pub root: Hash,
}

impl MerkleProof {
    /// Verify the proof
    pub fn verify(&self) -> bool {
        self.verify_against(&self.leaf_hash, &self.root)
    }

    /// Verify against specific leaf and root
    pub fn verify_against(&self, leaf_hash: &Hash, expected_root: &Hash) -> bool {
        if self.siblings.len() != self.path_bits.len() {
            return false;
        }

        let mut current = *leaf_hash;

        for (sibling, is_right) in self.siblings.iter().zip(self.path_bits.iter()) {
            current = if *is_right {
                // Current node is on the right, sibling on left
                concat_hashes(sibling, &current)
            } else {
                // Current node is on the left, sibling on right
                concat_hashes(&current, sibling)
            };
        }

        current == *expected_root
    }

    /// Convert to JSON string
    pub fn to_json(&self) -> Result<String> {
        Ok(serde_json::to_string(self)?)
    }

    /// Parse from JSON string
    pub fn from_json(json: &str) -> Result<Self> {
        Ok(serde_json::from_str(json)?)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_single_leaf() {
        let tree = MerkleTree::from_data(&[b"leaf1"]).unwrap();
        assert_eq!(tree.leaf_count(), 1);

        let proof = tree.get_proof(0).unwrap();
        assert!(proof.verify());
        assert!(proof.siblings.is_empty());
    }

    #[test]
    fn test_two_leaves() {
        let tree = MerkleTree::from_data(&[b"leaf1", b"leaf2"]).unwrap();
        assert_eq!(tree.leaf_count(), 2);

        let proof0 = tree.get_proof(0).unwrap();
        let proof1 = tree.get_proof(1).unwrap();

        assert!(proof0.verify());
        assert!(proof1.verify());
        assert_eq!(proof0.siblings.len(), 1);
        assert_eq!(proof1.siblings.len(), 1);
    }

    #[test]
    fn test_power_of_two_leaves() {
        let items: Vec<Vec<u8>> = (0..8).map(|i| format!("leaf{}", i).into_bytes()).collect();
        let tree = MerkleTree::from_data(&items).unwrap();
        assert_eq!(tree.leaf_count(), 8);

        // Verify all proofs
        for i in 0..8 {
            let proof = tree.get_proof(i).unwrap();
            assert!(proof.verify(), "Proof {} failed", i);
            assert_eq!(proof.siblings.len(), 3); // log2(8) = 3
        }
    }

    #[test]
    fn test_non_power_of_two_leaves() {
        let items: Vec<Vec<u8>> = (0..5).map(|i| format!("leaf{}", i).into_bytes()).collect();
        let tree = MerkleTree::from_data(&items).unwrap();
        assert_eq!(tree.leaf_count(), 5);

        // Verify all proofs
        for i in 0..5 {
            let proof = tree.get_proof(i).unwrap();
            assert!(proof.verify(), "Proof {} failed", i);
        }
    }

    #[test]
    fn test_proof_wrong_leaf() {
        let tree = MerkleTree::from_data(&[b"leaf1", b"leaf2", b"leaf3"]).unwrap();
        let proof = tree.get_proof(0).unwrap();

        // Verify with wrong leaf hash should fail
        let wrong_leaf = sha256(b"wrong");
        assert!(!proof.verify_against(&wrong_leaf, &proof.root));
    }

    #[test]
    fn test_proof_wrong_root() {
        let tree = MerkleTree::from_data(&[b"leaf1", b"leaf2", b"leaf3"]).unwrap();
        let proof = tree.get_proof(0).unwrap();

        // Verify with wrong root should fail
        let wrong_root = sha256(b"wrong");
        assert!(!proof.verify_against(&proof.leaf_hash, &wrong_root));
    }

    #[test]
    fn test_deterministic_root() {
        let items = vec![b"a".to_vec(), b"b".to_vec(), b"c".to_vec()];
        let tree1 = MerkleTree::from_data(&items).unwrap();
        let tree2 = MerkleTree::from_data(&items).unwrap();

        assert_eq!(tree1.root(), tree2.root());
    }

    #[test]
    fn test_proof_serialization() {
        let tree = MerkleTree::from_data(&[b"leaf1", b"leaf2"]).unwrap();
        let proof = tree.get_proof(0).unwrap();

        let json = proof.to_json().unwrap();
        let restored = MerkleProof::from_json(&json).unwrap();

        assert!(restored.verify());
        assert_eq!(proof.root, restored.root);
    }

    #[test]
    fn test_from_hex_leaves() {
        let hash1 = sha256(b"leaf1").to_hex_prefixed();
        let hash2 = sha256(b"leaf2").to_hex_prefixed();

        let tree = MerkleTree::from_hex_leaves(&[hash1, hash2]).unwrap();
        assert_eq!(tree.leaf_count(), 2);
    }

    #[test]
    fn test_empty_tree() {
        let result = MerkleTree::from_data::<&[u8]>(&[]);
        assert!(matches!(result, Err(TrustError::EmptyTree)));
    }

    #[test]
    fn test_invalid_proof_index() {
        let tree = MerkleTree::from_data(&[b"leaf1"]).unwrap();
        let result = tree.get_proof(5);
        assert!(matches!(result, Err(TrustError::InvalidProofIndex { .. })));
    }
}
