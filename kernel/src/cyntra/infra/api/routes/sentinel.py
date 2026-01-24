"""
Sentinel Gateway API - BayChat sentinel request processing.

Accepts signed requests from BayChat sentinels (Opus, Baia, Alpha),
executes them via the appropriate toolchain, and returns signed Run Capsule responses.

Security:
- All requests must be signed with Ed25519 by the sender
- All responses are signed by the sentinel's keypair
- Keypairs are loaded from environment or .cyntra/sentinel_keys/
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import uuid
from datetime import UTC, datetime
from enum import Enum
from pathlib import Path
from typing import TYPE_CHECKING, Any

from fastapi import APIRouter, BackgroundTasks, HTTPException

if TYPE_CHECKING:
    from cyntra.core.scheduler.routing import KernelConfig
from nacl.encoding import HexEncoder
from nacl.exceptions import BadSignatureError
from nacl.signing import SigningKey, VerifyKey
from pydantic import BaseModel, Field

from cyntra.infra.api.server import get_config
from cyntra.trust.primitives.canonical_json import canonicalize

router = APIRouter()
logger = logging.getLogger(__name__)


# -----------------------------------------------------------------------------
# Sentinel Configuration
# -----------------------------------------------------------------------------

class SentinelName(str, Enum):
    """Available sentinels with their corresponding toolchains."""

    OPUS = "opus"  # Routes to claude toolchain
    BAIA = "baia"  # Routes to codex toolchain
    ALPHA = "alpha"  # Routes to opencode toolchain


SENTINEL_TOOLCHAIN_MAP = {
    SentinelName.OPUS: "claude",
    SentinelName.BAIA: "codex",
    SentinelName.ALPHA: "opencode",
}


class SentinelKeypair:
    """Ed25519 keypair for a sentinel."""

    def __init__(self, signing_key: SigningKey) -> None:
        self._signing_key = signing_key

    @property
    def verify_key(self) -> VerifyKey:
        return self._signing_key.verify_key

    @property
    def public_key_hex(self) -> str:
        return self.verify_key.encode(encoder=HexEncoder).decode().lower()

    def sign(self, data: bytes) -> str:
        """Sign data and return hex-encoded signature."""
        sig = self._signing_key.sign(data).signature
        return sig.hex()

    @classmethod
    def from_seed_hex(cls, seed_hex: str) -> SentinelKeypair:
        """Create keypair from hex-encoded seed."""
        seed_hex = seed_hex.strip()
        if seed_hex.startswith("0x"):
            seed_hex = seed_hex[2:]
        seed_bytes = bytes.fromhex(seed_hex)
        return cls(SigningKey(seed_bytes))

    @classmethod
    def generate(cls) -> SentinelKeypair:
        """Generate a new random keypair."""
        return cls(SigningKey.generate())

    @classmethod
    def load_or_generate(cls, path: Path) -> SentinelKeypair:
        """Load keypair from file or generate new one."""
        path.parent.mkdir(parents=True, exist_ok=True)
        if path.exists():
            return cls.from_seed_hex(path.read_text().strip())
        keypair = cls.generate()
        seed_hex = keypair._signing_key.encode(encoder=HexEncoder).decode()
        path.write_text(seed_hex)
        return keypair


# Global sentinel keypairs (lazily initialized)
_sentinel_keypairs: dict[SentinelName, SentinelKeypair] = {}


def get_sentinel_keypair(sentinel: SentinelName) -> SentinelKeypair:
    """
    Get the keypair for a sentinel.

    Loads from environment variable SENTINEL_{NAME}_SEED_HEX,
    or from .cyntra/sentinel_keys/{name}.key file.
    """
    if sentinel in _sentinel_keypairs:
        return _sentinel_keypairs[sentinel]

    # Try environment variable first
    env_var = f"SENTINEL_{sentinel.value.upper()}_SEED_HEX"
    seed_hex = os.environ.get(env_var)

    if seed_hex:
        keypair = SentinelKeypair.from_seed_hex(seed_hex)
    else:
        # Fall back to file-based key
        config = get_config()
        keys_dir = config.repo_root / ".cyntra" / "sentinel_keys"
        key_path = keys_dir / f"{sentinel.value}.key"
        keypair = SentinelKeypair.load_or_generate(key_path)

    _sentinel_keypairs[sentinel] = keypair
    return keypair


# -----------------------------------------------------------------------------
# Request/Response Models
# -----------------------------------------------------------------------------

class MessageContext(BaseModel):
    """A message in the conversation context."""

    role: str = Field(..., description="Message role: user, assistant, or system")
    content: str = Field(..., description="Message content")
    timestamp: str | None = Field(None, description="ISO 8601 timestamp")


class SentinelRequest(BaseModel):
    """
    Request to a sentinel for processing.

    The signature covers the canonical JSON of all fields except 'signature'.
    """

    sentinel: SentinelName = Field(..., description="Target sentinel: opus, baia, or alpha")
    prompt: str = Field(..., description="The prompt/query to process")
    context: list[MessageContext] | None = Field(
        None, description="Recent conversation context"
    )
    sender_pubkey: str = Field(
        ..., description="Ed25519 public key of the sender (hex-encoded)"
    )
    signature: str = Field(
        ..., description="Ed25519 signature of the request (hex-encoded)"
    )
    request_id: str | None = Field(
        None, description="Client-provided request ID for idempotency"
    )

    def to_signing_dict(self) -> dict[str, Any]:
        """Get dict for signing (excludes signature field)."""
        data: dict[str, Any] = {
            "sentinel": self.sentinel.value,
            "prompt": self.prompt,
            "sender_pubkey": self.sender_pubkey,
        }
        if self.context:
            data["context"] = [msg.model_dump() for msg in self.context]
        if self.request_id:
            data["request_id"] = self.request_id
        return data

    def canonical_bytes(self) -> bytes:
        """Get canonical JSON bytes for verification."""
        return canonicalize(self.to_signing_dict()).encode("utf-8")


class RunCapsule(BaseModel):
    """
    A signed Run Capsule containing the execution result.

    This is a proof of execution that can be verified by any party
    with the sentinel's public key.
    """

    capsule_id: str = Field(..., description="Unique capsule identifier")
    capsule_uri: str = Field(..., description="URI to access the full capsule")
    run_id: str = Field(..., description="The execution run ID")
    sentinel: str = Field(..., description="The sentinel that processed the request")
    toolchain: str = Field(..., description="The toolchain used for execution")
    status: str = Field(..., description="Execution status: pending, success, failed")
    created_at: str = Field(..., description="ISO 8601 timestamp")
    request_id: str | None = Field(None, description="Original request ID if provided")

    # Response content (populated on completion)
    response: str | None = Field(None, description="The sentinel's response")
    proof_hash: str | None = Field(None, description="SHA-256 hash of proof.json")


class SentinelResponse(BaseModel):
    """
    Signed response from a sentinel.

    The signature covers the canonical JSON of the capsule.
    """

    capsule: RunCapsule = Field(..., description="The run capsule")
    sentinel_pubkey: str = Field(
        ..., description="Ed25519 public key of the signing sentinel"
    )
    signature: str = Field(
        ..., description="Ed25519 signature of the capsule (hex-encoded)"
    )


class SentinelStatusResponse(BaseModel):
    """Status information about a sentinel."""

    sentinel: str
    public_key: str
    toolchain: str
    available: bool


# -----------------------------------------------------------------------------
# Signature Verification
# -----------------------------------------------------------------------------

def verify_request_signature(request: SentinelRequest) -> bool:
    """
    Verify the Ed25519 signature on a sentinel request.

    Returns True if valid, raises HTTPException if invalid.
    """
    try:
        # Parse sender's public key
        pubkey_hex = request.sender_pubkey.strip()
        if pubkey_hex.startswith("0x"):
            pubkey_hex = pubkey_hex[2:]
        verify_key = VerifyKey(bytes.fromhex(pubkey_hex))

        # Parse signature
        sig_hex = request.signature.strip()
        if sig_hex.startswith("0x"):
            sig_hex = sig_hex[2:]
        signature = bytes.fromhex(sig_hex)

        # Verify
        verify_key.verify(request.canonical_bytes(), signature)
        return True

    except BadSignatureError as e:
        raise HTTPException(
            status_code=401,
            detail="Invalid request signature",
        ) from e
    except ValueError as e:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid key or signature format: {e}",
        ) from e


def sign_capsule(capsule: RunCapsule, keypair: SentinelKeypair) -> str:
    """Sign a run capsule and return the hex-encoded signature."""
    capsule_dict = capsule.model_dump(exclude_none=True)
    canonical = canonicalize(capsule_dict).encode("utf-8")
    return keypair.sign(canonical)


# -----------------------------------------------------------------------------
# Execution
# -----------------------------------------------------------------------------

async def _execute_sentinel_request(
    config: KernelConfig,
    run_id: str,
    run_dir: Path,
    sentinel: SentinelName,
    prompt: str,
    context: list[MessageContext] | None,
    toolchain: str,
) -> None:
    """
    Background task for sentinel request execution.

    This runs the toolchain and writes the capsule result.
    """
    import hashlib

    from cyntra.core.dispatcher.dispatcher import Dispatcher
    from cyntra.core.state.models import Issue
    from cyntra.core.workcell.manager import WorkcellManager
    from cyntra.trust.primitives.pipeline import finalize_run_artifacts

    # Idempotency check: if run already exists (e.g., duplicate request_id), skip execution
    capsule_path = run_dir / "capsule.json"
    if capsule_path.exists():
        logger.info(
            "Run already exists, skipping duplicate execution",
            extra={"run_id": run_id},
        )
        return

    # Create a synthetic issue for the sentinel request
    issue_id = f"sentinel-{run_id[:8]}"
    now = datetime.now(UTC)

    # Build description with context
    description = prompt
    if context:
        context_text = "\n".join(
            f"[{msg.role}]: {msg.content}" for msg in context[-5:]  # Last 5 messages
        )
        description = f"{prompt}\n\n## Recent Context\n{context_text}"

    issue = Issue(
        id=issue_id,
        title=f"Sentinel request: {prompt[:50]}...",
        status="in_progress",
        created=now,
        updated=now,
        description=description,
        dk_tool_hint=toolchain,
        dk_apply_patch=False,  # Sentinel requests don't apply patches
        dk_max_attempts=1,
        tags=["sentinel", f"sentinel:{sentinel.value}"],
    )

    # Write initial status
    capsule_data = {
        "capsule_id": run_id,
        "run_id": run_id,
        "sentinel": sentinel.value,
        "toolchain": toolchain,
        "status": "running",
        "created_at": now.isoformat(),
    }
    await asyncio.to_thread(
        capsule_path.write_text, json.dumps(capsule_data, indent=2)
    )

    try:
        # Create workcell (blocking operation)
        wc_manager = WorkcellManager(config)
        workcell_path = await asyncio.to_thread(
            wc_manager.create_workcell, issue_id
        )

        # Dispatch to toolchain (blocking operation)
        dispatcher = Dispatcher(config)
        result = await asyncio.to_thread(
            dispatcher.dispatch,
            issue,
            workcell_path,
            toolchain,  # toolchain_override positional arg
        )

        # Update capsule with result
        capsule_data["status"] = "success" if result.success else "failed"
        capsule_data["completed_at"] = datetime.now(UTC).isoformat()

        # Extract response from proof if available
        if result.proof:
            proof_dict = result.proof.to_dict() if hasattr(result.proof, "to_dict") else {}
            capsule_data["response"] = proof_dict.get("summary", "")

            # Write proof.json (blocking I/O)
            proof_path = run_dir / "proof.json"
            proof_json = json.dumps(proof_dict, indent=2)
            await asyncio.to_thread(proof_path.write_text, proof_json)

            # Compute proof hash
            capsule_data["proof_hash"] = hashlib.sha256(
                proof_json.encode("utf-8")
            ).hexdigest()

        await asyncio.to_thread(
            capsule_path.write_text, json.dumps(capsule_data, indent=2)
        )

        # Finalize trust artifacts (blocking operation)
        try:
            await asyncio.to_thread(finalize_run_artifacts, run_dir)
        except Exception:
            logger.exception("Failed to finalize trust artifacts", extra={"run_id": run_id})

        # Clean up workcell (blocking operation)
        try:
            await asyncio.to_thread(wc_manager.cleanup_workcell, workcell_path)
        except Exception:
            logger.warning("Failed to cleanup workcell", extra={"path": str(workcell_path)})

    except Exception as e:
        logger.exception("Sentinel execution failed", extra={"run_id": run_id})
        capsule_data["status"] = "failed"
        capsule_data["error"] = str(e)
        capsule_data["completed_at"] = datetime.now(UTC).isoformat()
        await asyncio.to_thread(
            capsule_path.write_text, json.dumps(capsule_data, indent=2)
        )


# -----------------------------------------------------------------------------
# API Endpoints
# -----------------------------------------------------------------------------

@router.post("/request", response_model=SentinelResponse)
async def sentinel_request(
    request: SentinelRequest,
    background_tasks: BackgroundTasks,
) -> SentinelResponse:
    """
    Submit a request to a sentinel for processing.

    The request must be signed with the sender's Ed25519 key.
    Returns immediately with a signed Run Capsule containing the run ID.
    Use the capsule_uri to poll for completion.

    Sentinels route to specific toolchains:
    - opus -> claude (Claude Opus)
    - baia -> codex (GPT-5.2)
    - alpha -> opencode (GPT-5-nano)
    """
    # Verify request signature
    verify_request_signature(request)

    config = get_config()

    # Generate run ID
    run_id = request.request_id or str(uuid.uuid4())

    # Create run directory
    run_dir = config.runs_dir / run_id
    run_dir.mkdir(parents=True, exist_ok=True)

    # Determine toolchain
    toolchain = SENTINEL_TOOLCHAIN_MAP[request.sentinel]

    # Create initial capsule
    capsule = RunCapsule(
        capsule_id=run_id,
        capsule_uri=f"/api/sentinel/capsule/{run_id}",
        run_id=run_id,
        sentinel=request.sentinel.value,
        toolchain=toolchain,
        status="pending",
        created_at=datetime.now(UTC).isoformat(),
        request_id=request.request_id,
    )

    # Get sentinel keypair and sign
    keypair = get_sentinel_keypair(request.sentinel)
    signature = sign_capsule(capsule, keypair)

    # Start background execution
    background_tasks.add_task(
        _execute_sentinel_request,
        config=config,
        run_id=run_id,
        run_dir=run_dir,
        sentinel=request.sentinel,
        prompt=request.prompt,
        context=request.context,
        toolchain=toolchain,
    )

    logger.info(
        "Sentinel request accepted",
        extra={
            "run_id": run_id,
            "sentinel": request.sentinel.value,
            "toolchain": toolchain,
            "sender": request.sender_pubkey[:16] + "...",
        },
    )

    return SentinelResponse(
        capsule=capsule,
        sentinel_pubkey=keypair.public_key_hex,
        signature=signature,
    )


@router.get("/capsule/{capsule_id}", response_model=SentinelResponse)
async def get_capsule(capsule_id: str) -> SentinelResponse:
    """
    Get the current state of a Run Capsule.

    Returns the capsule with updated status and response if complete.
    The response is always signed by the sentinel.
    """
    config = get_config()
    run_dir = config.runs_dir / capsule_id

    if not run_dir.exists():
        raise HTTPException(status_code=404, detail=f"Capsule {capsule_id} not found")

    capsule_path = run_dir / "capsule.json"
    if not capsule_path.exists():
        raise HTTPException(status_code=404, detail="Capsule data not found")

    try:
        capsule_data = json.loads(capsule_path.read_text())
    except (json.JSONDecodeError, OSError) as e:
        raise HTTPException(status_code=500, detail=f"Failed to read capsule: {e}") from e

    # Build capsule from stored data
    capsule = RunCapsule(
        capsule_id=capsule_data.get("capsule_id", capsule_id),
        capsule_uri=f"/api/sentinel/capsule/{capsule_id}",
        run_id=capsule_data.get("run_id", capsule_id),
        sentinel=capsule_data.get("sentinel", "opus"),
        toolchain=capsule_data.get("toolchain", "claude"),
        status=capsule_data.get("status", "unknown"),
        created_at=capsule_data.get("created_at", ""),
        request_id=capsule_data.get("request_id"),
        response=capsule_data.get("response"),
        proof_hash=capsule_data.get("proof_hash"),
    )

    # Get sentinel and sign
    try:
        sentinel = SentinelName(capsule.sentinel)
    except ValueError:
        sentinel = SentinelName.OPUS

    keypair = get_sentinel_keypair(sentinel)
    signature = sign_capsule(capsule, keypair)

    return SentinelResponse(
        capsule=capsule,
        sentinel_pubkey=keypair.public_key_hex,
        signature=signature,
    )


@router.get("/status", response_model=list[SentinelStatusResponse])
async def sentinel_status() -> list[SentinelStatusResponse]:
    """
    Get status information for all sentinels.

    Returns public keys and availability status.
    """
    result = []
    for sentinel in SentinelName:
        try:
            keypair = get_sentinel_keypair(sentinel)
            available = True
        except (FileNotFoundError, PermissionError, ValueError) as e:
            logger.warning(
                "Failed to load sentinel keypair",
                extra={"sentinel": sentinel.value, "error": str(e)},
            )
            keypair = None
            available = False

        result.append(
            SentinelStatusResponse(
                sentinel=sentinel.value,
                public_key=keypair.public_key_hex if keypair else "",
                toolchain=SENTINEL_TOOLCHAIN_MAP[sentinel],
                available=available,
            )
        )

    return result


@router.get("/pubkey/{sentinel_name}")
async def get_sentinel_pubkey(sentinel_name: str) -> dict[str, str]:
    """
    Get the public key for a specific sentinel.

    Useful for clients that need to verify sentinel signatures.
    """
    try:
        sentinel = SentinelName(sentinel_name.lower())
    except ValueError as e:
        raise HTTPException(
            status_code=400,
            detail=f"Unknown sentinel: {sentinel_name}. Valid: opus, baia, alpha",
        ) from e

    keypair = get_sentinel_keypair(sentinel)
    return {
        "sentinel": sentinel.value,
        "public_key": keypair.public_key_hex,
        "toolchain": SENTINEL_TOOLCHAIN_MAP[sentinel],
    }
