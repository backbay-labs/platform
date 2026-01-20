"""Reticulum adapter node for Spine messages (Phase 0/1 scaffold)."""

from __future__ import annotations

import asyncio
import json
import logging
import time
import zlib
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Optional

from cyntra.trust.spine.audit import AuditLog
from cyntra.trust.spine.crypto import (
    Ed25519Keypair,
    compute_envelope_hash,
    issuer_from_public_key_hex,
    sign_by_issuer,
    sign_envelope,
    verify_envelope_signature,
    verify_signature_by_issuer,
)
from cyntra.trust.spine.schemas import HeadAnnouncement, SignedEnvelope, SyncRequest, SyncResponse, parse_spine_object
from cyntra.trust.spine.store.envelopes import EnvelopeStore
from cyntra.trust.spine.reticulum.host import ReticulumHost, ReticulumHostConfig, create_host

logger = logging.getLogger(__name__)


@dataclass
class ReticulumAdapterConfig:
    data_dir: Path = field(default_factory=lambda: Path(".cyntra/spine"))
    key_path: Optional[Path] = None
    peers: list[str] = field(default_factory=list)
    host_mode: str = "inproc"  # "inproc" or "reticulum"

    # Head announcements
    announce_period_secs: int = 300

    # Sync limits
    max_sync_envelopes: int = 256
    max_sync_bytes: int = 1_000_000
    sync_cooldown_secs: float = 2.0

    # Outbound control
    send_bytes_per_sec: int | None = None
    outbound_queue_maxsize: int = 10_000

    # Payload encoding (transport-level; decoded JSON is what gets verified)
    compress_zlib: bool = False
    compress_min_bytes: int = 512
    compress_level: int = 6

    # Behavior
    enable_auto_sync: bool = True
    enable_forwarding: bool = True
    forward_heartbeats: bool = False
    forward_fact_schema_allowlist: list[str] = field(default_factory=list)
    forward_fact_schema_denylist: list[str] = field(default_factory=list)
    forward_fanout: int = 0  # 0 = all peers (minus sender)

    # Audit logging (JSONL + hash chain)
    audit_log_enabled: bool = True
    audit_log_path: Optional[Path] = None


class ReticulumAdapter:
    """Transport sidecar that speaks Spine objects over a Reticulum-like host."""

    def __init__(self, config: ReticulumAdapterConfig):
        self.config = config
        self.config.data_dir.mkdir(parents=True, exist_ok=True)

        self._audit: AuditLog | None = None
        if self.config.audit_log_enabled:
            self._audit = AuditLog.open(
                self.config.audit_log_path or (self.config.data_dir / "spine_reticulum_audit.jsonl")
            )

        key_path = config.key_path or (self.config.data_dir / "spine_ed25519.key")
        self.keypair = Ed25519Keypair.load_or_generate(key_path)
        self.issuer = issuer_from_public_key_hex(self.keypair.public_key_hex)

        self.store = EnvelopeStore(self.config.data_dir / "envelopes.db")
        self.host: ReticulumHost = create_host(
            ReticulumHostConfig(mode=self.config.host_mode, peers=list(self.config.peers))
        )

        self._running = False
        self._seq = 0
        self._prev_hash: str | None = None

        self._head_task: Optional[asyncio.Task] = None
        self._send_task: Optional[asyncio.Task] = None

        # Outbound prioritization queue (lower number = higher priority).
        self._outbound_counter = 0
        self._outbound: asyncio.PriorityQueue[tuple[int, int, str, bytes]] = asyncio.PriorityQueue(
            maxsize=self.config.outbound_queue_maxsize
        )

        # Sync state: (peer, issuer) -> target_to_seq.
        self._sync_targets: dict[tuple[str, str], int] = {}
        self._sync_last_request: dict[tuple[str, str], float] = {}

    @property
    def address(self) -> str:
        return self.host.address

    async def start(self) -> None:
        if self._running:
            return
        self._running = True

        # Recover local chain state (best effort)
        head = self.store.get_contiguous_head(self.issuer)
        if head is not None:
            self._seq = head[0] + 1
            self._prev_hash = head[1]

        self.host.on_message(self._on_message)
        await self.host.start()

        self._send_task = asyncio.create_task(self._send_loop())

        if self.config.announce_period_secs > 0:
            self._head_task = asyncio.create_task(self._head_loop())

    async def stop(self) -> None:
        self._running = False
        for task in (self._head_task, self._send_task):
            if not task:
                continue
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass
        await self.host.stop()

    # --- publish primitives ---

    async def publish_fact(self, fact: dict[str, Any]) -> SignedEnvelope:
        env = SignedEnvelope.new_unsigned(
            issuer=self.issuer,
            seq=self._seq,
            prev_envelope_hash=self._prev_hash,
            fact=fact,
        )
        env_dict = env.to_dict()
        env_dict["envelope_hash"] = compute_envelope_hash(env_dict)
        env_dict["signature"] = sign_envelope(env_dict, self.keypair)

        signed = SignedEnvelope.from_dict(env_dict)

        # Store locally (source=None)
        self.store.insert(signed.to_dict(), received_from=None)

        # Update local chain counters
        self._prev_hash = signed.envelope_hash
        self._seq += 1

        await self._broadcast(signed.to_dict(), priority=self._priority_for_obj(signed.to_dict()))
        return signed

    async def announce_head(self) -> HeadAnnouncement | None:
        head = self.store.get_contiguous_head(self.issuer)
        if head is None:
            return None

        seq, head_hash = head
        ha = HeadAnnouncement.new_unsigned(issuer=self.issuer, seq=seq, head_hash=head_hash)
        ha_dict = ha.to_dict()
        ha_dict["signature"] = sign_by_issuer(ha_dict, self.keypair)

        await self._broadcast(ha_dict, priority=8)
        return HeadAnnouncement.from_dict(ha_dict)

    # --- inbound handling ---

    async def _on_message(self, payload: bytes, sender: str) -> None:
        obj = self._decode(payload)
        if obj is None:
            self._audit_event("drop", reason="invalid_payload", sender=sender, size_bytes=len(payload))
            return

        parsed = parse_spine_object(obj)
        if parsed is None:
            return

        if isinstance(parsed, SignedEnvelope):
            await self._handle_envelope(parsed, sender)
        elif isinstance(parsed, HeadAnnouncement):
            await self._handle_head_announcement(parsed, sender)
        elif isinstance(parsed, SyncRequest):
            await self._handle_sync_request(parsed, sender)
        elif isinstance(parsed, SyncResponse):
            await self._handle_sync_response(parsed, sender)

    async def _handle_envelope(self, env: SignedEnvelope, sender: str) -> None:
        env_dict = env.to_dict()
        if compute_envelope_hash(env_dict) != env.envelope_hash:
            logger.warning("Bad envelope hash from %s", sender)
            self._audit_event(
                "drop",
                reason="invalid_envelope_hash",
                sender=sender,
                issuer=env.issuer,
                seq=env.seq,
                envelope_hash=str(env_dict.get("envelope_hash") or ""),
            )
            return
        if not verify_envelope_signature(env_dict):
            logger.warning("Bad envelope signature from %s", sender)
            self._audit_event(
                "drop",
                reason="invalid_envelope_signature",
                sender=sender,
                issuer=env.issuer,
                seq=env.seq,
                envelope_hash=env.envelope_hash,
            )
            return

        result = self.store.insert(env_dict, received_from=sender)
        if result.duplicate:
            return
        self._audit_event(
            "ingest",
            sender=sender,
            envelope_hash=env.envelope_hash,
            issuer=env.issuer,
            seq=env.seq,
            fact_schema=str((env_dict.get("fact") or {}).get("schema") or ""),
            out_of_order=result.out_of_order,
            fork_detected=result.fork_detected,
        )
        if result.fork_detected:
            logger.warning("Fork detected for issuer=%s seq=%s", env.issuer, env.seq)
        if result.out_of_order and self.config.enable_auto_sync:
            await self._maybe_request_catchup(peer=sender, issuer=env.issuer, remote_seq=env.seq)
        if self.config.enable_forwarding and self._should_forward_envelope(env_dict):
            self._forward_envelope(env_dict, exclude_peer=sender)

    async def _handle_head_announcement(self, ha: HeadAnnouncement, sender: str) -> None:
        ha_dict = ha.to_dict()
        if not verify_signature_by_issuer(ha_dict):
            logger.warning("Bad head announcement signature from %s", sender)
            self._audit_event("drop", reason="invalid_head_announcement_signature", sender=sender)
            return
        self._audit_event("head", sender=sender, issuer=ha.issuer, seq=ha.seq, head_hash=ha.head_hash)
        if self.config.enable_auto_sync:
            await self._maybe_request_catchup(peer=sender, issuer=ha.issuer, remote_seq=ha.seq)

    async def _handle_sync_request(self, req: SyncRequest, sender: str) -> None:
        issuer = req.issuer
        envelopes = self.store.list_range(issuer=issuer, from_seq=req.from_seq, to_seq=req.to_seq)

        # Apply coarse limits to avoid unbounded responses. We only return a contiguous prefix
        # from `from_seq` to avoid causing the requester to skip holes.
        limited: list[dict[str, Any]] = []
        total_bytes = 0
        expected_seq = req.from_seq
        stopped_due_to_limit = False

        for env in envelopes:
            if int(env.get("seq", -1)) != expected_seq:
                break

            b = json.dumps(env, separators=(",", ":"), sort_keys=True).encode("utf-8")
            if len(limited) >= self.config.max_sync_envelopes:
                stopped_due_to_limit = True
                break
            if total_bytes + len(b) > min(req.max_bytes, self.config.max_sync_bytes):
                stopped_due_to_limit = True
                break

            limited.append(env)
            total_bytes += len(b)
            expected_seq += 1

        last_seq_sent = (expected_seq - 1) if limited else None
        done = True
        if last_seq_sent is not None and last_seq_sent < req.to_seq and stopped_due_to_limit:
            done = False

        resp = SyncResponse(
            schema="aegis.spine.sync_response.v1",
            issuer=issuer,
            from_seq=req.from_seq,
            envelopes=limited,
            done=done,
        )
        await self._send(sender, resp.to_dict(), priority=1)

    async def _handle_sync_response(self, resp: SyncResponse, sender: str) -> None:
        last_seq_received: int | None = None
        for env_obj in resp.envelopes:
            parsed = parse_spine_object(env_obj)
            if isinstance(parsed, SignedEnvelope):
                await self._handle_envelope(parsed, sender)
                last_seq_received = max(last_seq_received or parsed.seq, parsed.seq)

        key = (sender, resp.issuer)
        target = self._sync_targets.get(key)
        if target is None:
            return

        if resp.done:
            self._sync_targets.pop(key, None)
            return

        # Continue the same catch-up window with the next `from_seq`.
        if last_seq_received is None:
            self._sync_targets.pop(key, None)
            return

        next_from = last_seq_received + 1
        if next_from > target:
            self._sync_targets.pop(key, None)
            return

        await self._send_sync_request(peer=sender, issuer=resp.issuer, from_seq=next_from, to_seq=target)

    # --- transport helpers ---

    async def _broadcast(self, obj: dict[str, Any], *, priority: int) -> None:
        data = self._encode(obj)
        for peer in self.config.peers:
            self._enqueue(peer, data, priority=priority)

    async def _send(self, peer: str, obj: dict[str, Any], *, priority: int) -> None:
        self._enqueue(peer, self._encode(obj), priority=priority)

    def _encode(self, obj: dict[str, Any]) -> bytes:
        raw = json.dumps(obj, separators=(",", ":"), sort_keys=True).encode("utf-8")
        if not self.config.compress_zlib:
            return raw
        if len(raw) < self.config.compress_min_bytes:
            return raw
        compressed = zlib.compress(raw, level=self.config.compress_level)
        return b"Z1" + compressed

    def _decode(self, payload: bytes) -> dict[str, Any] | None:
        try:
            if payload.startswith(b"Z1"):
                payload = zlib.decompress(payload[2:])
            return json.loads(payload.decode("utf-8"))
        except Exception:
            logger.debug("Ignoring invalid spine payload")
            return None

    def _enqueue(self, peer: str, payload: bytes, *, priority: int) -> None:
        try:
            self._outbound.put_nowait((priority, self._outbound_counter, peer, payload))
            self._outbound_counter += 1
        except asyncio.QueueFull:
            # Drop on overflow (Phase 1). Future: drop lowest-priority items first.
            logger.warning("Outbound queue full; dropping message to %s", peer)
            self._audit_event("drop", reason="outbound_queue_full", peer=peer, priority=priority)

    async def _send_loop(self) -> None:
        rate = self.config.send_bytes_per_sec
        while self._running:
            try:
                priority, _counter, peer, payload = await self._outbound.get()
            except asyncio.CancelledError:
                break

            try:
                await self.host.send(peer, payload)
                if rate and rate > 0:
                    await asyncio.sleep(len(payload) / rate)
            except Exception as e:
                logger.debug("Failed sending to %s (priority=%s): %s", peer, priority, e)
                self._audit_event("send_error", peer=peer, priority=priority, error=str(e))
            finally:
                self._outbound.task_done()

    async def _head_loop(self) -> None:
        while self._running:
            try:
                await asyncio.sleep(self.config.announce_period_secs)
                await self.announce_head()
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.debug("Head announce loop error: %s", e)

    def _priority_for_obj(self, obj: dict[str, Any]) -> int:
        schema = obj.get("schema")
        if schema == "aegis.spine.envelope.v1":
            fact_schema = (obj.get("fact") or {}).get("schema")
            return self._priority_for_fact_schema(str(fact_schema or ""))
        if schema in ("aegis.spine.sync_request.v1", "aegis.spine.sync_response.v1"):
            return 1
        if schema == "aegis.spine.head_announcement.v1":
            return 8
        return 7

    def _priority_for_fact_schema(self, fact_schema: str) -> int:
        if fact_schema.endswith("revocation.v1"):
            return 0
        if fact_schema.endswith("log_checkpoint.v1"):
            return 1
        if fact_schema.endswith("incident.v1"):
            return 2
        if fact_schema.endswith("policy_delta.v1"):
            return 3
        if fact_schema.endswith("run.v1"):
            return 4
        if fact_schema.endswith("node_attestation.v1"):
            return 5
        if fact_schema.endswith("heartbeat.v1"):
            return 9
        return 6

    async def _maybe_request_catchup(self, *, peer: str, issuer: str, remote_seq: int) -> None:
        if issuer == self.issuer:
            # Don't sync our own chain from others.
            return

        local = self.store.get_contiguous_head(issuer)
        local_seq = local[0] if local is not None else -1
        if remote_seq <= local_seq:
            return

        now = time.monotonic()
        key = (peer, issuer)
        last = self._sync_last_request.get(key, 0.0)
        if now - last < self.config.sync_cooldown_secs:
            return
        self._sync_last_request[key] = now

        from_seq = local_seq + 1
        to_seq = remote_seq
        self._sync_targets[key] = to_seq
        await self._send_sync_request(peer=peer, issuer=issuer, from_seq=from_seq, to_seq=to_seq)

    async def _send_sync_request(self, *, peer: str, issuer: str, from_seq: int, to_seq: int) -> None:
        req = SyncRequest(
            schema="aegis.spine.sync_request.v1",
            issuer=issuer,
            from_seq=from_seq,
            to_seq=to_seq,
            max_bytes=self.config.max_sync_bytes,
        )
        await self._send(peer, req.to_dict(), priority=1)

    def _should_forward_envelope(self, envelope_obj: dict[str, Any]) -> bool:
        fact_schema = str((envelope_obj.get("fact") or {}).get("schema") or "")

        if self.config.forward_fact_schema_allowlist and fact_schema not in self.config.forward_fact_schema_allowlist:
            return False
        if self.config.forward_fact_schema_denylist and fact_schema in self.config.forward_fact_schema_denylist:
            return False

        if fact_schema.endswith("heartbeat.v1") and not self.config.forward_heartbeats:
            return False

        return True

    def _forward_envelope(self, envelope_obj: dict[str, Any], *, exclude_peer: str) -> None:
        priority = self._priority_for_obj(envelope_obj)
        payload = self._encode(envelope_obj)

        peers = [p for p in self.config.peers if p != exclude_peer]
        if self.config.forward_fanout > 0:
            peers = peers[: self.config.forward_fanout]

        for peer in peers:
            self._audit_event(
                "forward",
                from_peer=exclude_peer,
                to_peer=peer,
                envelope_hash=str(envelope_obj.get("envelope_hash") or ""),
                issuer=str(envelope_obj.get("issuer") or ""),
                seq=int(envelope_obj.get("seq") or -1),
                fact_schema=str((envelope_obj.get("fact") or {}).get("schema") or ""),
                priority=priority,
            )
            self._enqueue(peer, payload, priority=priority)

    def _audit_event(self, kind: str, **fields: Any) -> None:
        if not self._audit:
            return
        try:
            self._audit.append({"kind": kind, **fields})
        except Exception:
            # Never let audit logging affect transport behavior.
            pass


def create_adapter(config: Optional[ReticulumAdapterConfig] = None) -> ReticulumAdapter:
    return ReticulumAdapter(config or ReticulumAdapterConfig())
