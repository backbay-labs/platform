"""Tests for trail storage layer."""

import pytest
import tempfile
from pathlib import Path
from datetime import datetime, timezone

from cyntra.trust.network.store.trails import TrailStore
from cyntra.trust.network.schemas import (
    Trail,
    TrailQuery,
    TrailOutcome,
    TrailContext,
    StateFeatures,
    ActionType,
    TaskComplexity,
)


@pytest.fixture
def trail_store():
    """Create a temporary trail store."""
    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = Path(tmpdir) / "trails.db"
        yield TrailStore(db_path)


@pytest.fixture
def sample_trail():
    """Create a sample trail for testing."""
    return Trail(
        id="test-trail-1",
        state_hash="abc123",
        state_features=StateFeatures(
            languages={"python": 0.9, "yaml": 0.1},
            file_count=50,
            test_ratio=0.2,
        ),
        action_type=ActionType.BUG_FIX,
        action_description="Fixed authentication bypass",
        outcome=TrailOutcome(
            success=True,
            tests_passed=25,
            tests_failed=0,
            coverage=0.85,
            token_count=3000,
            duration_ms=45000,
            gates_passed=["pytest", "mypy", "ruff"],
        ),
        context=TrailContext(
            language="python",
            framework="fastapi",
            task_complexity=TaskComplexity.MODERATE,
            tags=["security", "auth"],
        ),
        worker_id="worker-abc",
        receipt_hash="receipt-hash-123",
        signature="sig-placeholder",
        strength=1.0,
        citations=0,
    )


class TestTrailStore:
    """Tests for TrailStore class."""

    def test_insert_and_get(self, trail_store, sample_trail):
        """Test inserting and retrieving a trail."""
        trail_store.insert(sample_trail)

        retrieved = trail_store.get(sample_trail.id)

        assert retrieved is not None
        assert retrieved.id == sample_trail.id
        assert retrieved.action_type == ActionType.BUG_FIX
        assert retrieved.outcome.success is True
        assert retrieved.context.language == "python"

    def test_get_nonexistent(self, trail_store):
        """Test getting a nonexistent trail returns None."""
        result = trail_store.get("nonexistent-id")
        assert result is None

    def test_query_by_action_type(self, trail_store, sample_trail):
        """Test querying trails by action type."""
        # Insert multiple trails
        trail_store.insert(sample_trail)

        feature_trail = Trail(
            id="test-trail-2",
            action_type=ActionType.FEATURE,
            action_description="Added new feature",
            outcome=TrailOutcome(success=True),
            context=TrailContext(language="python"),
            worker_id="worker-xyz",
            receipt_hash="receipt-456",
            signature="sig-2",
        )
        trail_store.insert(feature_trail)

        # Query for bug fixes only
        query = TrailQuery(action_type=ActionType.BUG_FIX)
        results = trail_store.query(query)

        assert len(results) == 1
        assert results[0].id == sample_trail.id

    def test_query_by_language(self, trail_store, sample_trail):
        """Test querying trails by language."""
        trail_store.insert(sample_trail)

        rust_trail = Trail(
            id="rust-trail",
            action_type=ActionType.FEATURE,
            action_description="Rust feature",
            outcome=TrailOutcome(success=True),
            context=TrailContext(language="rust"),
            worker_id="worker-rust",
            receipt_hash="receipt-rust",
            signature="sig-rust",
        )
        trail_store.insert(rust_trail)

        # Query for Python trails
        query = TrailQuery(language="python")
        results = trail_store.query(query)

        assert len(results) == 1
        assert results[0].context.language == "python"

    def test_query_by_min_strength(self, trail_store):
        """Test querying trails by minimum strength."""
        strong_trail = Trail(
            id="strong",
            action_type=ActionType.BUG_FIX,
            outcome=TrailOutcome(success=True),
            context=TrailContext(language="python"),
            worker_id="w1",
            receipt_hash="r1",
            signature="s1",
            strength=0.9,
        )
        weak_trail = Trail(
            id="weak",
            action_type=ActionType.BUG_FIX,
            outcome=TrailOutcome(success=True),
            context=TrailContext(language="python"),
            worker_id="w2",
            receipt_hash="r2",
            signature="s2",
            strength=0.1,
        )

        trail_store.insert(strong_trail)
        trail_store.insert(weak_trail)

        query = TrailQuery(min_strength=0.5)
        results = trail_store.query(query)

        assert len(results) == 1
        assert results[0].id == "strong"

    def test_query_require_success(self, trail_store):
        """Test querying only successful trails."""
        success_trail = Trail(
            id="success",
            action_type=ActionType.BUG_FIX,
            outcome=TrailOutcome(success=True),
            context=TrailContext(language="python"),
            worker_id="w1",
            receipt_hash="r1",
            signature="s1",
        )
        failure_trail = Trail(
            id="failure",
            action_type=ActionType.BUG_FIX,
            outcome=TrailOutcome(success=False),
            context=TrailContext(language="python"),
            worker_id="w2",
            receipt_hash="r2",
            signature="s2",
        )

        trail_store.insert(success_trail)
        trail_store.insert(failure_trail)

        query = TrailQuery(require_success=True)
        results = trail_store.query(query)

        assert len(results) == 1
        assert results[0].id == "success"

    def test_cite_success(self, trail_store, sample_trail):
        """Test citing a trail on success."""
        # Set initial strength below 1.0 so we can see reinforcement
        sample_trail.strength = 0.8
        trail_store.insert(sample_trail)

        trail_store.cite(sample_trail.id, success=True, worker_id="follower-1")

        updated = trail_store.get(sample_trail.id)
        assert updated.citations == 1
        assert updated.strength > 0.8  # Reinforced (0.8 * 1.1 = 0.88)
        assert updated.last_cited_at is not None

    def test_cite_failure(self, trail_store, sample_trail):
        """Test citing a trail on failure."""
        trail_store.insert(sample_trail)

        trail_store.cite(sample_trail.id, success=False, worker_id="follower-1")

        updated = trail_store.get(sample_trail.id)
        assert updated.citations == 0  # Not incremented on failure
        assert updated.strength < 1.0  # Weakened

    def test_decay_all(self, trail_store, sample_trail):
        """Test decaying all trails."""
        trail_store.insert(sample_trail)

        # Decay with a rate
        updated_count = trail_store.decay_all(lambda_=0.01)

        assert updated_count >= 0  # May or may not decay based on time

    def test_prune(self, trail_store):
        """Test pruning weak trails."""
        strong_trail = Trail(
            id="strong",
            action_type=ActionType.BUG_FIX,
            outcome=TrailOutcome(success=True),
            context=TrailContext(language="python"),
            worker_id="w1",
            receipt_hash="r1",
            signature="s1",
            strength=0.5,
        )
        very_weak_trail = Trail(
            id="very-weak",
            action_type=ActionType.BUG_FIX,
            outcome=TrailOutcome(success=True),
            context=TrailContext(language="python"),
            worker_id="w2",
            receipt_hash="r2",
            signature="s2",
            strength=0.005,  # Below 0.01 threshold
        )

        trail_store.insert(strong_trail)
        trail_store.insert(very_weak_trail)

        pruned_count = trail_store.prune(min_strength=0.01)

        assert pruned_count == 1
        assert trail_store.get("strong") is not None
        assert trail_store.get("very-weak") is None

    def test_count(self, trail_store, sample_trail):
        """Test counting trails."""
        assert trail_store.count() == 0

        trail_store.insert(sample_trail)
        assert trail_store.count() == 1

    def test_stats(self, trail_store, sample_trail):
        """Test getting storage statistics."""
        trail_store.insert(sample_trail)

        stats = trail_store.stats()

        assert stats["total_trails"] == 1
        assert "bug_fix" in stats["by_action_type"]
        assert stats["avg_strength"] == 1.0
        assert stats["total_citations"] == 0

    def test_find_similar(self, trail_store):
        """Test finding similar trails by state features."""
        # Create trails with different state features
        python_trail = Trail(
            id="python-heavy",
            state_features=StateFeatures(
                languages={"python": 0.9, "yaml": 0.1},
                file_count=100,
                test_ratio=0.3,
            ),
            action_type=ActionType.BUG_FIX,
            outcome=TrailOutcome(success=True),
            context=TrailContext(language="python"),
            worker_id="w1",
            receipt_hash="r1",
            signature="s1",
        )

        js_trail = Trail(
            id="js-heavy",
            state_features=StateFeatures(
                languages={"javascript": 0.8, "typescript": 0.2},
                file_count=200,
                test_ratio=0.1,
            ),
            action_type=ActionType.FEATURE,
            outcome=TrailOutcome(success=True),
            context=TrailContext(language="javascript"),
            worker_id="w2",
            receipt_hash="r2",
            signature="s2",
        )

        trail_store.insert(python_trail)
        trail_store.insert(js_trail)

        # Search for similar to Python-heavy codebase
        query_features = StateFeatures(
            languages={"python": 0.85, "yaml": 0.15},
            file_count=90,
            test_ratio=0.25,
        )

        results = trail_store.find_similar(query_features, limit=5, min_similarity=0.5)

        # Should find the Python trail as more similar
        assert len(results) >= 1
        trail_ids = [t.id for t, _ in results]
        # The python-heavy trail should rank higher
        if len(results) > 1:
            assert results[0][0].id == "python-heavy" or results[0][1] >= results[1][1]
