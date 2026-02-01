"""Tests for CNP protocol handlers."""

import pytest
from datetime import datetime, timezone

from cyntra.trust.network.protocols.trails import (
    TrailsProtocol,
    TrailMessage,
    TrailMessageType,
    trail_to_dict,
    dict_to_trail,
    query_to_dict,
    dict_to_query,
)
from cyntra.trust.network.schemas import (
    Trail,
    TrailQuery,
    TrailCitation,
    TrailOutcome,
    TrailContext,
    StateFeatures,
    ActionType,
    TaskComplexity,
)


class TestTrailMessage:
    """Tests for TrailMessage serialization."""

    def test_serialize_deserialize(self):
        """Test message round-trip serialization."""
        original = TrailMessage(
            type=TrailMessageType.ANNOUNCE,
            payload={"key": "value"},
            sender_id="peer-123",
        )

        # Serialize
        data = original.to_bytes()
        assert isinstance(data, bytes)

        # Deserialize
        restored = TrailMessage.from_bytes(data)

        assert restored.type == original.type
        assert restored.payload == original.payload
        assert restored.sender_id == original.sender_id

    def test_create_announce_message(self):
        """Test creating an announce message."""
        trail = Trail(
            id="trail-1",
            action_type=ActionType.BUG_FIX,
            action_description="Fixed bug",
            outcome=TrailOutcome(success=True),
            context=TrailContext(language="python"),
            worker_id="worker-1",
            receipt_hash="hash-1",
            signature="sig-1",
        )

        msg = TrailMessage.announce(trail, "sender-1")

        assert msg.type == TrailMessageType.ANNOUNCE
        assert msg.sender_id == "sender-1"
        assert msg.payload["id"] == "trail-1"

    def test_create_query_message(self):
        """Test creating a query message."""
        query = TrailQuery(
            action_type=ActionType.FEATURE,
            language="rust",
            min_strength=0.5,
        )

        msg = TrailMessage.query(query, "sender-2")

        assert msg.type == TrailMessageType.QUERY
        assert msg.sender_id == "sender-2"
        assert msg.payload["action_type"] == "feature"
        assert msg.payload["language"] == "rust"

    def test_create_response_message(self):
        """Test creating a response message."""
        trails = [
            Trail(
                id="trail-1",
                action_type=ActionType.BUG_FIX,
                outcome=TrailOutcome(success=True),
                context=TrailContext(language="python"),
                worker_id="w1",
                receipt_hash="r1",
                signature="s1",
            ),
            Trail(
                id="trail-2",
                action_type=ActionType.FEATURE,
                outcome=TrailOutcome(success=True),
                context=TrailContext(language="python"),
                worker_id="w2",
                receipt_hash="r2",
                signature="s2",
            ),
        ]

        msg = TrailMessage.response(trails, "sender-3")

        assert msg.type == TrailMessageType.RESPONSE
        assert len(msg.payload["trails"]) == 2

    def test_create_cite_message(self):
        """Test creating a cite message."""
        citation = TrailCitation(
            trail_id="trail-1",
            success=True,
            worker_id="follower-1",
        )

        msg = TrailMessage.cite(citation, "sender-4")

        assert msg.type == TrailMessageType.CITE
        assert msg.payload["trail_id"] == "trail-1"
        assert msg.payload["success"] is True


class TestTrailSerialization:
    """Tests for trail dict serialization."""

    def test_trail_to_dict(self):
        """Test converting trail to dict."""
        trail = Trail(
            id="test-id",
            version=1,
            state_hash="state-hash",
            state_features=StateFeatures(
                languages={"python": 0.9},
                file_count=100,
            ),
            action_type=ActionType.REFACTOR,
            action_description="Refactored module",
            action_embedding=[0.1, 0.2, 0.3],
            outcome=TrailOutcome(
                success=True,
                tests_passed=10,
                gates_passed=["pytest"],
            ),
            context=TrailContext(
                language="python",
                framework="django",
                task_complexity=TaskComplexity.MODERATE,
                tags=["cleanup"],
            ),
            worker_id="worker-1",
            receipt_hash="receipt-hash",
            signature="signature",
            strength=0.8,
            citations=5,
        )

        d = trail_to_dict(trail)

        assert d["id"] == "test-id"
        assert d["action_type"] == "refactor"
        assert d["state_features"]["languages"]["python"] == 0.9
        assert d["outcome"]["success"] is True
        assert d["context"]["framework"] == "django"
        assert d["strength"] == 0.8

    def test_dict_to_trail(self):
        """Test converting dict to trail."""
        d = {
            "id": "restored-id",
            "version": 1,
            "state_hash": "hash",
            "state_features": {
                "languages": {"rust": 0.7, "go": 0.3},
                "frameworks": ["actix"],
                "file_count": 50,
            },
            "action_type": "feature",
            "action_description": "New feature",
            "action_embedding": [0.5, 0.6],
            "outcome": {
                "success": True,
                "tests_passed": 20,
                "tests_failed": 1,
                "coverage": 0.9,
            },
            "context": {
                "language": "rust",
                "framework": "actix",
                "task_complexity": "complex",
                "tags": ["async"],
            },
            "worker_id": "worker-2",
            "receipt_hash": "receipt-2",
            "signature": "sig-2",
            "strength": 0.95,
            "citations": 10,
            "created_at": "2024-01-15T10:00:00+00:00",
        }

        trail = dict_to_trail(d)

        assert trail.id == "restored-id"
        assert trail.action_type == ActionType.FEATURE
        assert trail.state_features.languages["rust"] == 0.7
        assert trail.outcome.tests_passed == 20
        assert trail.context.task_complexity == TaskComplexity.COMPLEX
        assert trail.strength == 0.95

    def test_trail_roundtrip(self):
        """Test trail survives dict roundtrip."""
        original = Trail(
            id="roundtrip-test",
            action_type=ActionType.SECURITY,
            action_description="Security fix",
            outcome=TrailOutcome(success=True, tests_passed=5),
            context=TrailContext(language="python"),
            worker_id="w1",
            receipt_hash="r1",
            signature="s1",
        )

        d = trail_to_dict(original)
        restored = dict_to_trail(d)

        assert restored.id == original.id
        assert restored.action_type == original.action_type
        assert restored.action_description == original.action_description
        assert restored.outcome.success == original.outcome.success


class TestQuerySerialization:
    """Tests for query serialization."""

    def test_query_to_dict(self):
        """Test converting query to dict."""
        query = TrailQuery(
            action_type=ActionType.BUG_FIX,
            language="python",
            min_strength=0.3,
            min_citations=2,
            limit=50,
        )

        d = query_to_dict(query)

        assert d["action_type"] == "bug_fix"
        assert d["language"] == "python"
        assert d["min_strength"] == 0.3
        assert d["min_citations"] == 2
        assert d["limit"] == 50

    def test_dict_to_query(self):
        """Test converting dict to query."""
        d = {
            "action_type": "feature",
            "language": "go",
            "min_strength": 0.5,
            "require_success": False,
            "limit": 100,
        }

        query = dict_to_query(d)

        assert query.action_type == ActionType.FEATURE
        assert query.language == "go"
        assert query.min_strength == 0.5
        assert query.require_success is False
        assert query.limit == 100

    def test_query_roundtrip(self):
        """Test query survives dict roundtrip."""
        original = TrailQuery(
            state_features=StateFeatures(languages={"python": 1.0}),
            action_type=ActionType.REFACTOR,
            similarity_threshold=0.8,
        )

        d = query_to_dict(original)
        restored = dict_to_query(d)

        assert restored.action_type == original.action_type
        assert restored.similarity_threshold == original.similarity_threshold


class TestTrailsProtocol:
    """Tests for TrailsProtocol handler."""

    @pytest.fixture
    def protocol(self):
        """Create a protocol instance."""
        return TrailsProtocol()

    def test_protocol_id(self, protocol):
        """Test protocol ID."""
        assert protocol.protocol_id == "/cnp/trails/1.0.0"

    def test_create_announce(self, protocol):
        """Test creating announce message bytes."""
        trail = Trail(
            id="t1",
            action_type=ActionType.BUG_FIX,
            outcome=TrailOutcome(success=True),
            context=TrailContext(language="python"),
            worker_id="w1",
            receipt_hash="r1",
            signature="s1",
        )

        data = protocol.create_announce(trail, "sender-1")

        assert isinstance(data, bytes)
        msg = TrailMessage.from_bytes(data)
        assert msg.type == TrailMessageType.ANNOUNCE

    def test_create_query(self, protocol):
        """Test creating query message bytes."""
        query = TrailQuery(action_type=ActionType.FEATURE)

        data = protocol.create_query(query, "sender-1")

        assert isinstance(data, bytes)
        msg = TrailMessage.from_bytes(data)
        assert msg.type == TrailMessageType.QUERY

    def test_parse_response(self, protocol):
        """Test parsing response message."""
        trails = [
            Trail(
                id="t1",
                action_type=ActionType.BUG_FIX,
                outcome=TrailOutcome(success=True),
                context=TrailContext(language="python"),
                worker_id="w1",
                receipt_hash="r1",
                signature="s1",
            ),
        ]

        response_msg = TrailMessage.response(trails, "responder")
        data = response_msg.to_bytes()

        parsed = protocol.parse_response(data)

        assert len(parsed) == 1
        assert parsed[0].id == "t1"

    @pytest.mark.asyncio
    async def test_handle_announce(self, protocol):
        """Test handling announce message."""
        received_trails = []

        async def on_announce(trail, sender):
            received_trails.append((trail, sender))

        protocol.on_announce(on_announce)

        trail = Trail(
            id="incoming",
            action_type=ActionType.FEATURE,
            outcome=TrailOutcome(success=True),
            context=TrailContext(language="rust"),
            worker_id="remote-worker",
            receipt_hash="r-remote",
            signature="s-remote",
        )

        msg = TrailMessage.announce(trail, "peer-123")
        await protocol.handle_message(msg.to_bytes(), "peer-123")

        assert len(received_trails) == 1
        assert received_trails[0][0].id == "incoming"
        assert received_trails[0][1] == "peer-123"

    @pytest.mark.asyncio
    async def test_handle_query(self, protocol):
        """Test handling query message."""
        async def on_query(query, sender):
            # Return matching trails
            return [
                Trail(
                    id="match-1",
                    action_type=query.action_type or ActionType.OTHER,
                    outcome=TrailOutcome(success=True),
                    context=TrailContext(language="python"),
                    worker_id="local",
                    receipt_hash="r-local",
                    signature="s-local",
                ),
            ]

        protocol.on_query(on_query)

        query = TrailQuery(action_type=ActionType.BUG_FIX)
        msg = TrailMessage.query(query, "requester")
        response_data = await protocol.handle_message(msg.to_bytes(), "requester")

        assert response_data is not None
        trails = protocol.parse_response(response_data)
        assert len(trails) == 1
        assert trails[0].id == "match-1"
