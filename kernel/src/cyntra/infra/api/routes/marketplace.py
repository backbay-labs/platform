"""
Aegis Marketplace API routes.

Implements the OpenAPI spec from docs/specs/openapi/aegis-marketplace.yaml.

Endpoints:
- /api/market/offers - Offer CRUD
- /api/market/tasks - Task lifecycle
- /api/market/verifier/tasks - Verifier queue
- /api/market/incidents - Incident reporting
"""

from __future__ import annotations

import hashlib
import logging
from datetime import datetime, timezone
from enum import Enum
from typing import Annotated, Optional

from fastapi import APIRouter, Depends, HTTPException, Header, Query, status
from fastapi.responses import Response
from pydantic import BaseModel, Field

logger = logging.getLogger(__name__)

# ============================================================================
# Enums (per spec)
# ============================================================================


class OfferType(str, Enum):
    builder = "builder"
    verifier = "verifier"
    responder = "responder"


class PriceModel(str, Enum):
    fixed = "fixed"
    per_minute = "per_minute"
    per_artifact = "per_artifact"


class OfferStatus(str, Enum):
    active = "active"
    paused = "paused"
    retired = "retired"


class TaskStatus(str, Enum):
    open = "open"
    claimed = "claimed"
    running = "running"
    completed = "completed"
    verified = "verified"
    settled = "settled"


class AttestationVerdict(str, Enum):
    approve = "approve"
    reject = "reject"


class IncidentSeverity(str, Enum):
    low = "low"
    medium = "medium"
    high = "high"
    critical = "critical"


class IncidentCategory(str, Enum):
    data_exfil = "data_exfil"
    policy_violation = "policy_violation"
    malicious_patch = "malicious_patch"
    supply_chain_compromise = "supply_chain_compromise"
    jailbreak_attempt = "jailbreak_attempt"


class IncidentStatus(str, Enum):
    reported = "reported"
    triaged = "triaged"
    verified = "verified"
    resolved = "resolved"
    paid = "paid"


class IncidentVerdict(str, Enum):
    confirm = "confirm"
    reject = "reject"


# ============================================================================
# Request/Response Models (per spec)
# ============================================================================


class OfferCreateRequest(BaseModel):
    """Request to create an offer."""

    offer_type: OfferType
    capabilities_hash: Optional[str] = None
    price_model: PriceModel
    price: int = Field(ge=0)
    min_stake: Optional[int] = Field(default=0, ge=0)
    sla_latency_seconds: int = Field(ge=0)
    max_runtime_seconds: Optional[int] = Field(default=3600, ge=0)
    policy_hashes_allowed: Optional[list[str]] = Field(default_factory=list)


class Offer(BaseModel):
    """Offer response."""

    offer_id: str
    owner: str
    offer_type: OfferType
    capabilities_hash: Optional[str] = None
    price_model: PriceModel
    price: int
    min_stake: int
    sla_latency_seconds: int
    max_runtime_seconds: int
    policy_hashes_allowed: list[str]
    status: OfferStatus
    created_at: str
    updated_at: str


class TaskCreateRequest(BaseModel):
    """Request to create a task."""

    offer_id: str
    manifest_hash: str
    policy_hash: str
    bundle_requirements_hash: Optional[str] = None
    deadline_ts: int = Field(gt=0)
    escrow_amount: int = Field(ge=0)
    verifier_quorum: Optional[int] = Field(default=2, ge=1)


class TaskClaimRequest(BaseModel):
    """Request to claim a task."""

    claimer: str
    signature: Optional[str] = None


class TaskCompleteRequest(BaseModel):
    """Request to complete a task."""

    receipt_hash: str
    bundle_uri: Optional[str] = None


class Task(BaseModel):
    """Task response."""

    task_id: str
    offer_id: str
    requester: str
    manifest_hash: str
    policy_hash: str
    status: TaskStatus
    escrow_amount: int
    receipt_hash: Optional[str] = None
    created_at: str
    deadline_ts: int
    claimer: Optional[str] = None


class AttestationRequest(BaseModel):
    """Request to submit attestation."""

    verdict: AttestationVerdict
    signature: str
    proof_pointer: Optional[str] = None


class Attestation(BaseModel):
    """Attestation response."""

    receipt_id: str
    verifier: str
    verdict: AttestationVerdict
    proof_pointer: Optional[str] = None
    timestamp: int


class EncryptionEnvelope(BaseModel):
    """Encryption envelope for incident bundles."""

    version: str = "1.0"
    bundle_hash: str
    cipher: str = "AES-256-GCM"
    nonce: str
    sealed_keys: list[dict] = Field(default_factory=list)
    metadata: Optional[dict] = None


class IncidentCreateRequest(BaseModel):
    """Request to create an incident report."""

    ioc_hashes: Optional[list[str]] = Field(default_factory=list)
    severity: IncidentSeverity
    category: IncidentCategory
    policy_hash: Optional[str] = None
    bundle_hash: str
    bundle_uri: str
    bounty: Optional[int] = Field(default=0, ge=0)
    envelope: Optional[EncryptionEnvelope] = None


class IncidentVerifyRequest(BaseModel):
    """Request to verify an incident."""

    verdict: IncidentVerdict
    notes: Optional[str] = None


class DecryptGrantRequest(BaseModel):
    """Request to grant decrypt access."""

    recipient: str
    expires_at: int


class Incident(BaseModel):
    """Incident response."""

    incident_id: str
    reporter: str
    severity: IncidentSeverity
    category: IncidentCategory
    bundle_hash: str
    bundle_uri: str
    bounty: int
    status: IncidentStatus
    envelope: Optional[EncryptionEnvelope] = None
    created_at: str


class Error(BaseModel):
    """Error response."""

    code: str
    message: str


# ============================================================================
# In-memory storage (for development - production uses Solana)
# ============================================================================

_offers: dict[str, dict] = {}
_tasks: dict[str, dict] = {}
_incidents: dict[str, dict] = {}
_attestations: dict[str, list[dict]] = {}


def _generate_id(prefix: str) -> str:
    """Generate a unique ID."""
    import uuid

    return f"{prefix}_{uuid.uuid4().hex[:16]}"


def _now_iso() -> str:
    """Get current UTC time as ISO string."""
    return datetime.now(timezone.utc).isoformat()


# ============================================================================
# Routers
# ============================================================================

router = APIRouter()
offers_router = APIRouter()
tasks_router = APIRouter()
verifier_router = APIRouter()
incidents_router = APIRouter()


# ============================================================================
# Offer endpoints
# ============================================================================


@offers_router.post("", response_model=Offer, status_code=status.HTTP_201_CREATED)
async def create_offer(
    request: OfferCreateRequest,
    x_cyntra_keyid: Annotated[str, Header()] = "",
) -> Offer:
    """Create a new offer."""
    offer_id = _generate_id("offer")
    now = _now_iso()

    offer = {
        "offer_id": offer_id,
        "owner": x_cyntra_keyid or "anonymous",
        "offer_type": request.offer_type.value,
        "capabilities_hash": request.capabilities_hash,
        "price_model": request.price_model.value,
        "price": request.price,
        "min_stake": request.min_stake or 0,
        "sla_latency_seconds": request.sla_latency_seconds,
        "max_runtime_seconds": request.max_runtime_seconds or 3600,
        "policy_hashes_allowed": request.policy_hashes_allowed or [],
        "status": OfferStatus.active.value,
        "created_at": now,
        "updated_at": now,
    }

    _offers[offer_id] = offer
    logger.info(f"Created offer: {offer_id}")

    return Offer(**offer)


@offers_router.get("", response_model=list[Offer])
async def list_offers(
    type: Annotated[Optional[OfferType], Query()] = None,
) -> list[Offer]:
    """List all offers, optionally filtered by type."""
    offers = list(_offers.values())

    if type:
        offers = [o for o in offers if o["offer_type"] == type.value]

    # Only return active offers by default
    offers = [o for o in offers if o["status"] != OfferStatus.retired.value]

    return [Offer(**o) for o in offers]


@offers_router.get("/{offer_id}", response_model=Offer)
async def get_offer(offer_id: str) -> Offer:
    """Get offer details."""
    if offer_id not in _offers:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Offer not found: {offer_id}",
        )
    return Offer(**_offers[offer_id])


@offers_router.patch("/{offer_id}", response_model=Offer)
async def update_offer(
    offer_id: str,
    price: Annotated[Optional[int], Query()] = None,
    status_update: Annotated[Optional[OfferStatus], Query(alias="status")] = None,
    x_cyntra_keyid: Annotated[str, Header()] = "",
) -> Offer:
    """Update an offer."""
    if offer_id not in _offers:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Offer not found: {offer_id}",
        )

    offer = _offers[offer_id]

    # Check ownership
    if offer["owner"] != x_cyntra_keyid and x_cyntra_keyid:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to update this offer",
        )

    if price is not None:
        offer["price"] = price
    if status_update is not None:
        offer["status"] = status_update.value

    offer["updated_at"] = _now_iso()

    return Offer(**offer)


@offers_router.delete(
    "/{offer_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
)
async def retire_offer(
    offer_id: str,
    x_cyntra_keyid: Annotated[str, Header()] = "",
) -> Response:
    """Retire an offer."""
    if offer_id not in _offers:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Offer not found: {offer_id}",
        )

    offer = _offers[offer_id]

    if offer["owner"] != x_cyntra_keyid and x_cyntra_keyid:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to retire this offer",
        )

    offer["status"] = OfferStatus.retired.value
    offer["updated_at"] = _now_iso()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ============================================================================
# Task endpoints
# ============================================================================


@tasks_router.post("", response_model=Task, status_code=status.HTTP_201_CREATED)
async def create_task(
    request: TaskCreateRequest,
    x_cyntra_keyid: Annotated[str, Header()] = "",
) -> Task:
    """Create a new task."""
    # Validate offer exists and is active
    if request.offer_id not in _offers:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Offer not found: {request.offer_id}",
        )

    offer = _offers[request.offer_id]
    if offer["status"] != OfferStatus.active.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Offer is not active",
        )

    task_id = _generate_id("task")
    now = _now_iso()

    task = {
        "task_id": task_id,
        "offer_id": request.offer_id,
        "requester": x_cyntra_keyid or "anonymous",
        "manifest_hash": request.manifest_hash,
        "policy_hash": request.policy_hash,
        "bundle_requirements_hash": request.bundle_requirements_hash,
        "deadline_ts": request.deadline_ts,
        "status": TaskStatus.open.value,
        "escrow_amount": request.escrow_amount,
        "verifier_quorum": request.verifier_quorum or 2,
        "receipt_hash": None,
        "claimer": None,
        "created_at": now,
        "updated_at": now,
    }

    _tasks[task_id] = task
    _attestations[task_id] = []
    logger.info(f"Created task: {task_id}")

    return Task(**task)


@tasks_router.get("/{task_id}", response_model=Task)
async def get_task(task_id: str) -> Task:
    """Get task details."""
    if task_id not in _tasks:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Task not found: {task_id}",
        )
    return Task(**_tasks[task_id])


@tasks_router.post("/{task_id}/claim", response_model=Task)
async def claim_task(
    task_id: str,
    request: TaskClaimRequest,
) -> Task:
    """Claim a task for execution."""
    if task_id not in _tasks:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Task not found: {task_id}",
        )

    task = _tasks[task_id]

    if task["status"] != TaskStatus.open.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Task is not open for claiming",
        )

    task["status"] = TaskStatus.claimed.value
    task["claimer"] = request.claimer
    task["updated_at"] = _now_iso()

    logger.info(f"Task {task_id} claimed by {request.claimer}")

    return Task(**task)


@tasks_router.post("/{task_id}/complete", response_model=Task)
async def complete_task(
    task_id: str,
    request: TaskCompleteRequest,
) -> Task:
    """Complete a task with receipt hash."""
    if task_id not in _tasks:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Task not found: {task_id}",
        )

    task = _tasks[task_id]

    if task["status"] not in [TaskStatus.claimed.value, TaskStatus.running.value]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Task is not in a completable state",
        )

    task["status"] = TaskStatus.completed.value
    task["receipt_hash"] = request.receipt_hash
    task["bundle_uri"] = request.bundle_uri
    task["updated_at"] = _now_iso()

    logger.info(f"Task {task_id} completed with receipt {request.receipt_hash[:16]}...")

    return Task(**task)


# ============================================================================
# Verifier endpoints
# ============================================================================


@verifier_router.get("/tasks", response_model=list[Task])
async def list_verifier_tasks(
    status_filter: Annotated[Optional[TaskStatus], Query(alias="status")] = None,
) -> list[Task]:
    """List tasks available for verification."""
    tasks = list(_tasks.values())

    # Default to completed tasks (awaiting verification)
    if status_filter:
        tasks = [t for t in tasks if t["status"] == status_filter.value]
    else:
        tasks = [t for t in tasks if t["status"] == TaskStatus.completed.value]

    return [Task(**t) for t in tasks]


@verifier_router.post("/tasks/{task_id}/attest", response_model=Attestation)
async def submit_attestation(
    task_id: str,
    request: AttestationRequest,
    x_cyntra_keyid: Annotated[str, Header()] = "",
) -> Attestation:
    """Submit task attestation."""
    if task_id not in _tasks:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Task not found: {task_id}",
        )

    task = _tasks[task_id]

    if task["status"] != TaskStatus.completed.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Task is not ready for attestation",
        )

    # Check for duplicate attestation
    verifier = x_cyntra_keyid or "anonymous"
    for att in _attestations.get(task_id, []):
        if att["verifier"] == verifier:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Already attested to this task",
            )

    attestation = {
        "receipt_id": task["receipt_hash"],
        "verifier": verifier,
        "verdict": request.verdict.value,
        "proof_pointer": request.proof_pointer,
        "timestamp": int(datetime.now(timezone.utc).timestamp()),
    }

    _attestations.setdefault(task_id, []).append(attestation)

    # Check if quorum reached
    if len(_attestations[task_id]) >= task.get("verifier_quorum", 2):
        task["status"] = TaskStatus.verified.value
        task["updated_at"] = _now_iso()
        logger.info(f"Task {task_id} reached verification quorum")

    return Attestation(**attestation)


# ============================================================================
# Incident endpoints
# ============================================================================


@incidents_router.post("", response_model=Incident, status_code=status.HTTP_201_CREATED)
async def create_incident(
    request: IncidentCreateRequest,
    x_cyntra_keyid: Annotated[str, Header()] = "",
) -> Incident:
    """Report a security incident."""
    incident_id = _generate_id("incident")
    now = _now_iso()

    incident = {
        "incident_id": incident_id,
        "reporter": x_cyntra_keyid or "anonymous",
        "ioc_hashes": request.ioc_hashes or [],
        "severity": request.severity.value,
        "category": request.category.value,
        "policy_hash": request.policy_hash,
        "bundle_hash": request.bundle_hash,
        "bundle_uri": request.bundle_uri,
        "bounty": request.bounty or 0,
        "status": IncidentStatus.reported.value,
        "envelope": request.envelope.model_dump() if request.envelope else None,
        "created_at": now,
        "updated_at": now,
        "verifications": [],
        "decrypt_grants": [],
    }

    _incidents[incident_id] = incident
    logger.info(f"Created incident: {incident_id} ({request.severity.value} {request.category.value})")

    return Incident(**incident)


@incidents_router.get("/{incident_id}", response_model=Incident)
async def get_incident(incident_id: str) -> Incident:
    """Get incident details."""
    if incident_id not in _incidents:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Incident not found: {incident_id}",
        )
    return Incident(**_incidents[incident_id])


@incidents_router.post("/{incident_id}/verify", response_model=Incident)
async def verify_incident(
    incident_id: str,
    request: IncidentVerifyRequest,
    x_cyntra_keyid: Annotated[str, Header()] = "",
) -> Incident:
    """Verify an incident report."""
    if incident_id not in _incidents:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Incident not found: {incident_id}",
        )

    incident = _incidents[incident_id]

    if incident["status"] not in [
        IncidentStatus.reported.value,
        IncidentStatus.triaged.value,
    ]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incident is not in a verifiable state",
        )

    verifier = x_cyntra_keyid or "anonymous"
    verification = {
        "verifier": verifier,
        "verdict": request.verdict.value,
        "notes": request.notes,
        "timestamp": int(datetime.now(timezone.utc).timestamp()),
    }

    incident["verifications"].append(verification)
    incident["status"] = IncidentStatus.triaged.value
    incident["updated_at"] = _now_iso()

    # Auto-verify if majority confirms
    confirms = sum(1 for v in incident["verifications"] if v["verdict"] == "confirm")
    if confirms >= 2:
        incident["status"] = IncidentStatus.verified.value

    logger.info(f"Incident {incident_id} verified by {verifier}: {request.verdict.value}")

    return Incident(**incident)


@incidents_router.post("/{incident_id}/decrypt-grant", response_model=Incident)
async def grant_decrypt_access(
    incident_id: str,
    request: DecryptGrantRequest,
    x_cyntra_keyid: Annotated[str, Header()] = "",
) -> Incident:
    """Grant decrypt access to incident bundle."""
    if incident_id not in _incidents:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Incident not found: {incident_id}",
        )

    incident = _incidents[incident_id]

    # Only reporter or authority can grant access
    if incident["reporter"] != x_cyntra_keyid and x_cyntra_keyid:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to grant decrypt access",
        )

    grant = {
        "recipient": request.recipient,
        "granted_at": int(datetime.now(timezone.utc).timestamp()),
        "expires_at": request.expires_at,
    }

    incident["decrypt_grants"].append(grant)
    incident["updated_at"] = _now_iso()

    logger.info(f"Decrypt access granted for incident {incident_id} to {request.recipient}")

    return Incident(**incident)


# ============================================================================
# Mount sub-routers
# ============================================================================

router.include_router(offers_router, prefix="/offers", tags=["offers"])
router.include_router(tasks_router, prefix="/tasks", tags=["tasks"])
router.include_router(verifier_router, prefix="/verifier", tags=["verifier"])
router.include_router(incidents_router, prefix="/incidents", tags=["incidents"])
