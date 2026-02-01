"""Tests for CNP network schemas."""

import pytest
from datetime import datetime, timezone
from nacl.signing import SigningKey

from cyntra.trust.network.schemas import (
    Trail,
    TrailQuery,
    TrailOutcome,
    TrailContext,
    StateFeatures,
    ActionType,
    TaskComplexity,
)


class TestTrail:
    """Tests for Trail dataclass."""

    def test_create_trail(self):
        """Test creating a basic trail."""
        trail = Trail(
            action_type=ActionType.BUG_FIX,
            action_description="Fixed null pointer exception",
            outcome=TrailOutcome(success=True, tests_passed=10),
            context=TrailContext(language="python"),
        )

        assert trail.id  # Auto-generated UUID
        assert trail.action_type == ActionType.BUG_FIX
        assert trail.outcome.success is True
        assert trail.strength == 1.0
        assert trail.citations == 0

    def test_trail_hash(self):
        """Test trail hashing is deterministic."""
        trail = Trail(
            id="test-id",
            action_type=ActionType.FEATURE,
            action_description="Added login",
            outcome=TrailOutcome(success=True),
            context=TrailContext(language="python"),
            worker_id="worker-1",
            receipt_hash="abc123",
        )

        hash1 = trail.hash()
        hash2 = trail.hash()

        assert hash1 == hash2
        assert len(hash1) == 64  # SHA-256 hex

    def test_trail_sign_and_verify(self):
        """Test trail signing and verification."""
        signing_key = SigningKey.generate()
        verify_key = signing_key.verify_key

        trail = Trail(
            action_type=ActionType.REFACTOR,
            action_description="Extracted helper function",
            outcome=TrailOutcome(success=True),
            context=TrailContext(language="python"),
            worker_id="worker-1",
            receipt_hash="def456",
        )

        # Sign the trail
        trail.sign(signing_key)
        assert trail.signature

        # Verify with correct key
        assert trail.verify(verify_key) is True

        # Verify fails with wrong key
        wrong_key = SigningKey.generate().verify_key
        assert trail.verify(wrong_key) is False

    def test_trail_decay(self):
        """Test trail strength decay."""
        trail = Trail(
            outcome=TrailOutcome(success=True),
            context=TrailContext(language="python"),
            strength=1.0,
        )
        original_strength = trail.strength

        # Simulate time passing (strength should decay)
        trail.decay(lambda_=0.1)  # 10% decay rate

        # Decay should reduce strength (though minimal if just created)
        assert trail.strength <= original_strength

    def test_trail_cite_success(self):
        """Test citing a trail on success."""
        trail = Trail(
            outcome=TrailOutcome(success=True),
            context=TrailContext(language="python"),
            strength=0.5,
            citations=5,
        )

        trail.cite(success=True)

        assert trail.citations == 6
        assert trail.strength > 0.5  # Reinforced
        assert trail.last_cited_at is not None

    def test_trail_cite_failure(self):
        """Test citing a trail on failure."""
        trail = Trail(
            outcome=TrailOutcome(success=True),
            context=TrailContext(language="python"),
            strength=0.5,
            citations=5,
        )

        trail.cite(success=False)

        assert trail.citations == 5  # Not incremented
        assert trail.strength < 0.5  # Weakened
        assert trail.last_cited_at is not None


class TestStateFeatures:
    """Tests for StateFeatures dataclass."""

    def test_create_state_features(self):
        """Test creating state features."""
        features = StateFeatures(
            languages={"python": 0.8, "javascript": 0.2},
            frameworks=["fastapi", "react"],
            file_count=100,
            avg_file_size=500,
            test_ratio=0.3,
        )

        assert features.languages["python"] == 0.8
        assert "fastapi" in features.frameworks
        assert features.file_count == 100

    def test_state_features_to_vector(self):
        """Test converting features to vector."""
        features = StateFeatures(
            languages={"python": 0.8, "javascript": 0.2},
            file_count=500,
            test_ratio=0.25,
        )

        vector = features.to_vector()

        assert isinstance(vector, list)
        assert len(vector) == 10  # 5 language weights + 5 numeric features
        assert all(isinstance(v, float) for v in vector)


class TestTrailQuery:
    """Tests for TrailQuery dataclass."""

    def test_create_query(self):
        """Test creating a trail query."""
        query = TrailQuery(
            action_type=ActionType.BUG_FIX,
            language="python",
            min_strength=0.5,
            limit=20,
        )

        assert query.action_type == ActionType.BUG_FIX
        assert query.language == "python"
        assert query.min_strength == 0.5
        assert query.limit == 20

    def test_query_defaults(self):
        """Test query default values."""
        query = TrailQuery()

        assert query.similarity_threshold == 0.7
        assert query.min_strength == 0.1
        assert query.require_success is True
        assert query.limit == 10


class TestTrailOutcome:
    """Tests for TrailOutcome dataclass."""

    def test_create_outcome(self):
        """Test creating a trail outcome."""
        outcome = TrailOutcome(
            success=True,
            tests_passed=15,
            tests_failed=2,
            coverage=0.85,
            token_count=5000,
            duration_ms=30000,
            gates_passed=["pytest", "mypy"],
            gates_failed=["ruff"],
        )

        assert outcome.success is True
        assert outcome.tests_passed == 15
        assert outcome.coverage == 0.85
        assert "pytest" in outcome.gates_passed
        assert "ruff" in outcome.gates_failed


class TestTrailContext:
    """Tests for TrailContext dataclass."""

    def test_create_context(self):
        """Test creating a trail context."""
        context = TrailContext(
            language="rust",
            framework="actix-web",
            task_complexity=TaskComplexity.COMPLEX,
            tags=["async", "web"],
        )

        assert context.language == "rust"
        assert context.framework == "actix-web"
        assert context.task_complexity == TaskComplexity.COMPLEX
        assert "async" in context.tags
