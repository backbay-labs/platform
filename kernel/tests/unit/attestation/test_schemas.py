"""Tests for attestation schemas."""

import pytest
from datetime import datetime, timezone

from cyntra.trust.attestation.schemas import (
    RekorRef,
    EasRef,
    SolanaRef,
    AttestationBundle,
    EasReceiptData,
    attestation_from_dict,
    attestation_chain_id,
)


class TestRekorRef:
    """Tests for RekorRef."""

    def test_create(self):
        """Test creating a RekorRef."""
        ref = RekorRef(
            uuid="test-uuid-123",
            log_index=12345,
            integrated_time=datetime.now(timezone.utc),
            body_hash="abc123def456",
        )

        assert ref.uuid == "test-uuid-123"
        assert ref.log_index == 12345
        assert ref.rekor_url == "https://rekor.sigstore.dev"

    def test_to_dict(self):
        """Test serializing to dict."""
        ref = RekorRef(
            uuid="test-uuid",
            log_index=100,
            integrated_time=datetime(2024, 1, 15, 10, 0, 0, tzinfo=timezone.utc),
            body_hash="abc123",
        )

        d = ref.to_dict()

        assert d["type"] == "rekor"
        assert d["uuid"] == "test-uuid"
        assert d["log_index"] == 100

    def test_from_dict(self):
        """Test deserializing from dict."""
        d = {
            "type": "rekor",
            "uuid": "test-uuid",
            "log_index": 100,
            "integrated_time": "2024-01-15T10:00:00+00:00",
            "body_hash": "abc123",
        }

        ref = RekorRef.from_dict(d)

        assert ref.uuid == "test-uuid"
        assert ref.log_index == 100


class TestEasRef:
    """Tests for EasRef."""

    def test_create(self):
        """Test creating an EasRef."""
        ref = EasRef(
            uid="0x1234567890abcdef",
            chain_id=8453,
            schema_uid="0xschema",
            attester="0xattester",
        )

        assert ref.uid == "0x1234567890abcdef"
        assert ref.chain_id == 8453
        assert ref.chain_name == "base"

    def test_chain_names(self):
        """Test chain name mapping."""
        assert EasRef(uid="", chain_id=8453, schema_uid="", attester="").chain_name == "base"
        assert EasRef(uid="", chain_id=84532, schema_uid="", attester="").chain_name == "base-sepolia"
        assert EasRef(uid="", chain_id=1, schema_uid="", attester="").chain_name == "ethereum"
        assert EasRef(uid="", chain_id=999, schema_uid="", attester="").chain_name == "unknown"


class TestSolanaRef:
    """Tests for SolanaRef."""

    def test_create(self):
        """Test creating a SolanaRef."""
        ref = SolanaRef(
            signature="5abc123",
            slot=12345678,
            cluster="mainnet-beta",
            program_id="AegisProgram123",
            receipt_pda="ReceiptPDA456",
            block_time=1704067200,
        )

        assert ref.signature == "5abc123"
        assert ref.slot == 12345678
        assert ref.cluster == "mainnet-beta"


class TestAttestationBundle:
    """Tests for AttestationBundle."""

    def test_create_empty(self):
        """Test creating an empty bundle."""
        bundle = AttestationBundle(receipt_hash="abc123def456")

        assert bundle.receipt_hash == "abc123def456"
        assert bundle.count == 0
        assert bundle.chains == []

    def test_add_attestations(self):
        """Test adding attestations to bundle."""
        bundle = AttestationBundle(receipt_hash="abc123")

        bundle.add(RekorRef(
            uuid="rekor-uuid",
            log_index=100,
            integrated_time=datetime.now(timezone.utc),
            body_hash="hash",
        ))

        bundle.add(EasRef(
            uid="0xeas-uid",
            chain_id=8453,
            schema_uid="0xschema",
            attester="0xattester",
        ))

        assert bundle.count == 2
        assert bundle.has_chain("rekor")
        assert bundle.has_chain("base")
        assert not bundle.has_chain("solana")

    def test_get_chain(self):
        """Test getting attestation by chain."""
        bundle = AttestationBundle(receipt_hash="abc123")

        rekor_ref = RekorRef(
            uuid="rekor-uuid",
            log_index=100,
            integrated_time=datetime.now(timezone.utc),
            body_hash="hash",
        )
        bundle.add(rekor_ref)

        retrieved = bundle.get_chain("rekor")
        assert retrieved is not None
        assert retrieved.uuid == "rekor-uuid"

        assert bundle.get_chain("solana") is None

    def test_roundtrip(self):
        """Test serialization roundtrip."""
        bundle = AttestationBundle(
            receipt_hash="abc123",
            created_at=datetime(2024, 1, 15, 10, 0, 0, tzinfo=timezone.utc),
        )
        bundle.add(RekorRef(
            uuid="rekor-uuid",
            log_index=100,
            integrated_time=datetime(2024, 1, 15, 10, 0, 0, tzinfo=timezone.utc),
            body_hash="hash",
        ))

        d = bundle.to_dict()
        restored = AttestationBundle.from_dict(d)

        assert restored.receipt_hash == bundle.receipt_hash
        assert restored.count == 1
        assert restored.has_chain("rekor")


class TestEasReceiptData:
    """Tests for EasReceiptData."""

    def test_abi_encode(self):
        """Test ABI encoding produces correct length."""
        data = EasReceiptData(
            receipt_hash="0x" + "ab" * 32,
            task_id="0x" + "cd" * 32,
            worker="0x" + "12" * 20,
            passed=True,
            difficulty=100,
            token_count=5000,
            timestamp=1704067200,
        )

        encoded = data.abi_encode()

        # 7 fields * 32 bytes = 224 bytes
        assert len(encoded) == 224

    def test_abi_encode_hex(self):
        """Test ABI encoding as hex string."""
        data = EasReceiptData(
            receipt_hash="0x" + "ab" * 32,
            task_id="0x" + "cd" * 32,
            worker="0x" + "12" * 20,
            passed=True,
            difficulty=100,
            token_count=5000,
            timestamp=1704067200,
        )

        hex_encoded = data.abi_encode_hex()

        assert hex_encoded.startswith("0x")
        assert len(hex_encoded) == 2 + 448  # 0x + 224 bytes * 2

    def test_passed_encoding(self):
        """Test that passed flag is correctly encoded."""
        data_true = EasReceiptData(
            receipt_hash="0x" + "00" * 32,
            task_id="0x" + "00" * 32,
            worker="0x" + "00" * 20,
            passed=True,
            difficulty=0,
            token_count=0,
            timestamp=0,
        )

        data_false = EasReceiptData(
            receipt_hash="0x" + "00" * 32,
            task_id="0x" + "00" * 32,
            worker="0x" + "00" * 20,
            passed=False,
            difficulty=0,
            token_count=0,
            timestamp=0,
        )

        enc_true = data_true.abi_encode()
        enc_false = data_false.abi_encode()

        # The passed field is at offset 32*3 = 96, last byte of 32-byte slot
        assert enc_true[127] == 1  # True
        assert enc_false[127] == 0  # False


class TestHelperFunctions:
    """Tests for helper functions."""

    def test_attestation_from_dict_rekor(self):
        """Test creating RekorRef from dict."""
        d = {
            "type": "rekor",
            "uuid": "test-uuid",
            "log_index": 100,
            "integrated_time": "2024-01-15T10:00:00+00:00",
            "body_hash": "abc123",
        }

        ref = attestation_from_dict(d)
        assert isinstance(ref, RekorRef)
        assert ref.uuid == "test-uuid"

    def test_attestation_from_dict_eas(self):
        """Test creating EasRef from dict."""
        d = {
            "type": "eas",
            "uid": "0xuid",
            "chain_id": 8453,
            "schema_uid": "0xschema",
            "attester": "0xattester",
        }

        ref = attestation_from_dict(d)
        assert isinstance(ref, EasRef)
        assert ref.uid == "0xuid"

    def test_attestation_from_dict_unknown(self):
        """Test unknown type raises error."""
        d = {"type": "unknown"}

        with pytest.raises(ValueError):
            attestation_from_dict(d)

    def test_attestation_chain_id(self):
        """Test chain ID extraction."""
        rekor = RekorRef(
            uuid="",
            log_index=0,
            integrated_time=datetime.now(timezone.utc),
            body_hash="",
        )
        assert attestation_chain_id(rekor) == "rekor"

        eas = EasRef(uid="", chain_id=8453, schema_uid="", attester="")
        assert attestation_chain_id(eas) == "base"

        solana = SolanaRef(
            signature="",
            slot=0,
            cluster="mainnet-beta",
            program_id="",
            receipt_pda="",
            block_time=0,
        )
        assert attestation_chain_id(solana) == "solana"

        devnet = SolanaRef(
            signature="",
            slot=0,
            cluster="devnet",
            program_id="",
            receipt_pda="",
            block_time=0,
        )
        assert attestation_chain_id(devnet) == "solana-devnet"
