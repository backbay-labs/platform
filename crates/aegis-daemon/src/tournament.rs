//! Tournament Mode
//!
//! Specialized security hardening and scorecard signing for CTF tournaments.
//! Provides:
//! - Deterministic environments with seeded PRNG
//! - Tamper-evident artifact capture
//! - Competitor isolation
//! - Anti-cheat monitoring
//! - Signed scorecards

use std::collections::HashMap;

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tokio::sync::RwLock;
use tracing::{info, warn};

use crate::attestation::SystemAttestation;
use crate::error::{AegisError, Result, Severity};
use crate::ledger::LedgerRoot;

/// Tournament configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TournamentConfig {
    /// Tournament unique ID
    pub tournament_id: String,
    /// Tournament name
    pub name: String,
    /// Start time
    pub starts_at: DateTime<Utc>,
    /// End time
    pub ends_at: DateTime<Utc>,
    /// Challenges available
    pub challenges: Vec<ChallengeConfig>,
    /// Scoring mode
    pub scoring_mode: ScoringMode,
    /// Random seed for deterministic execution
    pub random_seed: u64,
    /// Enable strict anti-cheat
    pub anti_cheat_enabled: bool,
    /// Maximum submissions per challenge per competitor
    pub max_submissions: u32,
}

/// Challenge configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChallengeConfig {
    /// Challenge unique ID
    pub challenge_id: String,
    /// Challenge name
    pub name: String,
    /// Category (pwn, rev, web, crypto, misc)
    pub category: String,
    /// Point value
    pub points: u32,
    /// Flag format (regex)
    pub flag_format: String,
    /// Flag hash (for verification without revealing flag)
    pub flag_hash: String,
    /// Time limit in seconds
    pub time_limit: u32,
    /// Whether to allow network access
    pub allow_network: bool,
}

/// Scoring mode for tournament
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum ScoringMode {
    /// Static points per challenge
    #[default]
    Static,
    /// Dynamic scoring based on solve count
    Dynamic,
    /// First blood bonus
    FirstBlood,
}

/// Tournament submission
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Submission {
    /// Submission unique ID
    pub submission_id: String,
    /// Competitor ID
    pub competitor_id: String,
    /// Challenge ID
    pub challenge_id: String,
    /// Submitted flag
    pub flag: String,
    /// Submission timestamp
    pub submitted_at: DateTime<Utc>,
    /// Associated run ID
    pub run_id: Option<String>,
}

/// Submission result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubmissionResult {
    /// Submission ID
    pub submission_id: String,
    /// Whether the flag was correct
    pub correct: bool,
    /// Points awarded (0 if incorrect)
    pub points_awarded: u32,
    /// Position (if first blood)
    pub position: Option<u32>,
    /// Verification hash
    pub verification_hash: String,
}

/// Tournament scorecard (signed)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TournamentScorecard {
    /// Tournament ID
    pub tournament_id: String,
    /// Challenge ID
    pub challenge_id: String,
    /// Competitor ID
    pub competitor_id: String,
    /// Final score for this challenge
    pub score: u32,
    /// Position (1st, 2nd, etc.)
    pub position: Option<u32>,
    /// Submission details
    pub submission: Submission,
    /// Artifacts captured
    pub artifacts: Vec<ArtifactHash>,
    /// Ledger root from execution
    pub ledger_root: Option<LedgerRoot>,
    /// System attestation
    pub system_attestation: SystemAttestation,
    /// Scorecard timestamp
    pub created_at: DateTime<Utc>,
    /// Anti-cheat verdict
    pub anti_cheat_verdict: AntiCheatVerdict,
}

/// Artifact hash for tamper-evidence
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArtifactHash {
    pub path: String,
    pub hash: String,
    pub size_bytes: u64,
}

/// Anti-cheat verdict
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AntiCheatVerdict {
    /// Whether execution passed anti-cheat checks
    pub passed: bool,
    /// Flags raised during execution
    pub flags: Vec<AntiCheatFlag>,
    /// Timing analysis result
    pub timing_analysis: Option<TimingAnalysis>,
}

/// Anti-cheat flag
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AntiCheatFlag {
    pub flag_type: String,
    pub severity: Severity,
    pub message: String,
    pub timestamp: DateTime<Utc>,
}

/// Timing analysis for anti-cheat
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TimingAnalysis {
    /// Total execution time in ms
    pub total_time_ms: u64,
    /// Time spent in each phase
    pub phase_times: HashMap<String, u64>,
    /// Suspicious timing patterns detected
    pub suspicious_patterns: Vec<String>,
}

/// Signed scorecard
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SignedScorecard {
    /// The scorecard
    pub scorecard: TournamentScorecard,
    /// Signature over canonical JSON
    pub signature: String,
    /// Public key used for signing
    pub public_key: String,
    /// Signature algorithm
    pub algorithm: String,
}

impl SignedScorecard {
    /// Sign a scorecard
    pub fn sign(scorecard: TournamentScorecard, private_key: &[u8]) -> Result<Self> {
        use cyntra_trust::prelude::*;

        let canonical = serde_json::to_string(&scorecard)
            .map_err(|e| AegisError::Server(format!("Serialization failed: {}", e)))?;

        // Convert slice to fixed-size array for seed
        if private_key.len() != 32 {
            return Err(AegisError::Server("Private key must be 32 bytes".to_string()));
        }
        let mut seed = [0u8; 32];
        seed.copy_from_slice(private_key);
        
        let keypair = Keypair::from_seed(&seed);
        let sig = keypair.sign(canonical.as_bytes());

        Ok(Self {
            scorecard,
            signature: sig.to_hex(),
            public_key: keypair.public_key().to_hex(),
            algorithm: "ed25519".to_string(),
        })
    }

    /// Verify a signed scorecard
    pub fn verify(&self) -> Result<bool> {
        use cyntra_trust::prelude::*;

        let canonical = serde_json::to_string(&self.scorecard)
            .map_err(|e| AegisError::Server(format!("Serialization failed: {}", e)))?;

        let public_key = PublicKey::from_hex(&self.public_key)
            .map_err(|e| AegisError::Server(format!("Invalid public key: {}", e)))?;

        let signature = Signature::from_hex(&self.signature)
            .map_err(|e| AegisError::Server(format!("Invalid signature: {}", e)))?;

        Ok(cyntra_trust::signing::verify_signature(
            &public_key,
            canonical.as_bytes(),
            &signature,
        ))
    }
}

/// Tournament manager
pub struct TournamentManager {
    /// Active tournament configuration
    config: Option<TournamentConfig>,
    /// Submissions by challenge
    submissions: RwLock<HashMap<String, Vec<Submission>>>,
    /// Solve counts for dynamic scoring
    solve_counts: RwLock<HashMap<String, u32>>,
    /// First blood records
    first_bloods: RwLock<HashMap<String, String>>,
    /// Anti-cheat alerts
    anti_cheat_alerts: RwLock<Vec<AntiCheatFlag>>,
    /// Signing key (for scorecards)
    signing_key: Option<Vec<u8>>,
}

impl TournamentManager {
    /// Create a new tournament manager
    pub fn new(config: Option<TournamentConfig>, signing_key: Option<Vec<u8>>) -> Self {
        Self {
            config,
            submissions: RwLock::new(HashMap::new()),
            solve_counts: RwLock::new(HashMap::new()),
            first_bloods: RwLock::new(HashMap::new()),
            anti_cheat_alerts: RwLock::new(Vec::new()),
            signing_key,
        }
    }

    /// Check if tournament is active
    pub fn is_active(&self) -> bool {
        if let Some(config) = &self.config {
            let now = Utc::now();
            now >= config.starts_at && now <= config.ends_at
        } else {
            false
        }
    }

    /// Submit a flag
    pub async fn submit_flag(&self, submission: Submission) -> Result<SubmissionResult> {
        let config = self.config.as_ref()
            .ok_or_else(|| AegisError::Server("No tournament active".to_string()))?;

        // Find challenge
        let challenge = config.challenges.iter()
            .find(|c| c.challenge_id == submission.challenge_id)
            .ok_or_else(|| AegisError::Server(format!(
                "Challenge {} not found",
                submission.challenge_id
            )))?;

        // Check submission limits
        let submissions = self.submissions.read().await;
        let competitor_submissions = submissions
            .get(&submission.challenge_id)
            .map(|s| s.iter().filter(|sub| sub.competitor_id == submission.competitor_id).count())
            .unwrap_or(0);
        drop(submissions);

        if competitor_submissions >= config.max_submissions as usize {
            return Err(AegisError::Server("Maximum submissions reached".to_string()));
        }

        // Verify flag (SHA-256)
        let flag_hash = {
            let mut hasher = Sha256::new();
            hasher.update(submission.flag.as_bytes());
            format!("{:x}", hasher.finalize())
        };
        let correct = flag_hash == challenge.flag_hash;

        let mut points_awarded = 0;
        let mut position = None;

        if correct {
            // Calculate points
            points_awarded = match config.scoring_mode {
                ScoringMode::Static => challenge.points,
                ScoringMode::Dynamic => {
                    // Dynamic scoring formula
                    let solve_count = *self.solve_counts.read().await
                        .get(&challenge.challenge_id)
                        .unwrap_or(&0);
                    calculate_dynamic_points(challenge.points, solve_count)
                }
                ScoringMode::FirstBlood => {
                    let first_bloods = self.first_bloods.read().await;
                    if first_bloods.contains_key(&challenge.challenge_id) {
                        challenge.points
                    } else {
                        // First blood bonus (1.5x)
                        (challenge.points as f32 * 1.5) as u32
                    }
                }
            };

            // Update solve count
            let mut solve_counts = self.solve_counts.write().await;
            let count = solve_counts.entry(challenge.challenge_id.clone()).or_insert(0);
            *count += 1;
            position = Some(*count);

            // Record first blood
            let mut first_bloods = self.first_bloods.write().await;
            first_bloods.entry(challenge.challenge_id.clone())
                .or_insert(submission.competitor_id.clone());
        }

        // Record submission
        let mut submissions = self.submissions.write().await;
        submissions.entry(submission.challenge_id.clone())
            .or_insert_with(Vec::new)
            .push(submission.clone());

        let verification_hash = {
            let payload = format!(
                "{}:{}:{}:{}",
                submission.submission_id,
                submission.competitor_id,
                correct,
                points_awarded
            );
            let mut hasher = Sha256::new();
            hasher.update(payload.as_bytes());
            format!("{:x}", hasher.finalize())
        };

        info!(
            "Submission {} for {} by {}: correct={}, points={}",
            submission.submission_id,
            submission.challenge_id,
            submission.competitor_id,
            correct,
            points_awarded
        );

        Ok(SubmissionResult {
            submission_id: submission.submission_id,
            correct,
            points_awarded,
            position,
            verification_hash,
        })
    }

    /// Generate a signed scorecard
    pub async fn generate_scorecard(
        &self,
        challenge_id: &str,
        competitor_id: &str,
        ledger_root: Option<LedgerRoot>,
        artifacts: Vec<ArtifactHash>,
    ) -> Result<SignedScorecard> {
        let config = self.config.as_ref()
            .ok_or_else(|| AegisError::Server("No tournament active".to_string()))?;

        let signing_key = self.signing_key.as_ref()
            .ok_or_else(|| AegisError::Server("No signing key configured".to_string()))?;

        // Find the competitor's best submission for this challenge
        let submissions = self.submissions.read().await;
        let challenge_submissions = submissions.get(challenge_id)
            .ok_or_else(|| AegisError::Server("No submissions for challenge".to_string()))?;

        let best_submission = challenge_submissions.iter()
            .filter(|s| s.competitor_id == competitor_id)
            .last()
            .cloned()
            .ok_or_else(|| AegisError::Server("No submissions from competitor".to_string()))?;

        // Get solve position
        let position = challenge_submissions.iter()
            .filter(|s| s.competitor_id == competitor_id)
            .enumerate()
            .last()
            .map(|(i, _)| i as u32 + 1);

        // Get score
        let solve_count = *self.solve_counts.read().await
            .get(challenge_id)
            .unwrap_or(&0);

        let challenge = config.challenges.iter()
            .find(|c| c.challenge_id == challenge_id)
            .ok_or_else(|| AegisError::Server("Challenge not found".to_string()))?;

        let score = match config.scoring_mode {
            ScoringMode::Static => challenge.points,
            ScoringMode::Dynamic => calculate_dynamic_points(challenge.points, solve_count),
            ScoringMode::FirstBlood => {
                let first_bloods = self.first_bloods.read().await;
                if first_bloods.get(challenge_id) == Some(&competitor_id.to_string()) {
                    (challenge.points as f32 * 1.5) as u32
                } else {
                    challenge.points
                }
            }
        };

        // Get anti-cheat verdict
        let alerts = self.anti_cheat_alerts.read().await;
        let competitor_alerts: Vec<_> = alerts.iter()
            .filter(|a| a.message.contains(competitor_id))
            .cloned()
            .collect();

        let anti_cheat_verdict = AntiCheatVerdict {
            passed: competitor_alerts.is_empty(),
            flags: competitor_alerts,
            timing_analysis: None, // TODO: Implement timing analysis
        };

        // Collect system attestation
        let system_attestation = SystemAttestation::collect()?;

        let scorecard = TournamentScorecard {
            tournament_id: config.tournament_id.clone(),
            challenge_id: challenge_id.to_string(),
            competitor_id: competitor_id.to_string(),
            score,
            position,
            submission: best_submission,
            artifacts,
            ledger_root,
            system_attestation,
            created_at: Utc::now(),
            anti_cheat_verdict,
        };

        SignedScorecard::sign(scorecard, signing_key)
    }

    /// Record an anti-cheat alert
    pub async fn record_anti_cheat_alert(&self, flag: AntiCheatFlag) {
        warn!("Anti-cheat alert: {:?}", flag);
        self.anti_cheat_alerts.write().await.push(flag);
    }

    /// Get deterministic random seed for a competitor
    pub fn get_competitor_seed(&self, competitor_id: &str) -> u64 {
        let base_seed = self.config.as_ref()
            .map(|c| c.random_seed)
            .unwrap_or(0);

        let mut hasher = std::collections::hash_map::DefaultHasher::new();
        use std::hash::{Hash, Hasher};
        base_seed.hash(&mut hasher);
        competitor_id.hash(&mut hasher);
        hasher.finish()
    }

    /// Get tournament leaderboard
    pub async fn get_leaderboard(&self) -> Vec<(String, u32)> {
        let submissions = self.submissions.read().await;
        let _solve_counts = self.solve_counts.read().await;
        
        let mut scores: HashMap<String, u32> = HashMap::new();

        for (_challenge_id, challenge_submissions) in submissions.iter() {
            for submission in challenge_submissions {
                // This is simplified - would need to track actual points awarded
                *scores.entry(submission.competitor_id.clone()).or_insert(0) += 100;
            }
        }

        let mut leaderboard: Vec<_> = scores.into_iter().collect();
        leaderboard.sort_by(|a, b| b.1.cmp(&a.1));
        leaderboard
    }
}

/// Calculate dynamic points based on solve count
fn calculate_dynamic_points(base_points: u32, solve_count: u32) -> u32 {
    // Dynamic scoring formula: points decay as more people solve
    // Min points = base * 0.1, decay rate adjustable
    let min_points = (base_points as f32 * 0.1) as u32;
    let decay_factor = 0.9_f32.powi(solve_count as i32);
    
    let points = (base_points as f32 * decay_factor) as u32;
    points.max(min_points)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_dynamic_points() {
        assert_eq!(calculate_dynamic_points(100, 0), 100);
        assert_eq!(calculate_dynamic_points(100, 1), 90);
        assert_eq!(calculate_dynamic_points(100, 10), 34);
        // Should not go below minimum
        assert!(calculate_dynamic_points(100, 100) >= 10);
    }

    #[test]
    fn test_competitor_seed() {
        let config = TournamentConfig {
            tournament_id: "test".to_string(),
            name: "Test Tournament".to_string(),
            starts_at: Utc::now(),
            ends_at: Utc::now(),
            challenges: vec![],
            scoring_mode: ScoringMode::Static,
            random_seed: 12345,
            anti_cheat_enabled: true,
            max_submissions: 10,
        };

        let manager = TournamentManager::new(Some(config), None);
        
        // Same competitor should get same seed
        let seed1 = manager.get_competitor_seed("player1");
        let seed2 = manager.get_competitor_seed("player1");
        assert_eq!(seed1, seed2);

        // Different competitors should get different seeds
        let seed3 = manager.get_competitor_seed("player2");
        assert_ne!(seed1, seed3);
    }
}
