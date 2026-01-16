"""Bundle and receipt verification utilities.

Provides verification of run directories/bundles including:
- Receipt JSON schema validation
- Hash recomputation and consistency checks
- Absolute path detection in attested artifacts
"""

from __future__ import annotations

import hashlib
import json
import os
import re
from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import Any

from cyntra.trust.primitives.canonical_json import canonicalize as canonicalize_json


class VerificationSeverity(Enum):
    """Severity levels for verification issues."""
    ERROR = "error"
    WARNING = "warning"
    INFO = "info"


@dataclass
class VerificationIssue:
    """A single verification issue found during bundle verification."""

    severity: VerificationSeverity
    category: str
    message: str
    file_path: str | None = None
    field: str | None = None
    expected: str | None = None
    actual: str | None = None

    def to_dict(self) -> dict[str, Any]:
        result: dict[str, Any] = {
            "severity": self.severity.value,
            "category": self.category,
            "message": self.message,
        }
        if self.file_path:
            result["file_path"] = self.file_path
        if self.field:
            result["field"] = self.field
        if self.expected:
            result["expected"] = self.expected
        if self.actual:
            result["actual"] = self.actual
        return result


@dataclass
class VerificationResult:
    """Result of bundle verification."""

    valid: bool
    run_dir: str
    issues: list[VerificationIssue] = field(default_factory=list)
    computed_hashes: dict[str, str] = field(default_factory=dict)
    receipt_hashes: dict[str, str | None] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {
            "valid": self.valid,
            "run_dir": self.run_dir,
            "issues": [issue.to_dict() for issue in self.issues],
            "computed_hashes": self.computed_hashes,
            "receipt_hashes": self.receipt_hashes,
            "error_count": sum(1 for i in self.issues if i.severity == VerificationSeverity.ERROR),
            "warning_count": sum(1 for i in self.issues if i.severity == VerificationSeverity.WARNING),
        }


# Load JSON schemas lazily
_SCHEMAS: dict[str, dict] = {}


def _get_schema(schema_name: str) -> dict:
    """Load JSON schema from kernel/schemas/cyntra/."""
    if schema_name not in _SCHEMAS:
        schema_dir = Path(__file__).parent.parent.parent.parent.parent / "schemas" / "cyntra"
        schema_path = schema_dir / schema_name
        if not schema_path.exists():
            raise FileNotFoundError(f"Schema not found: {schema_path}")
        with open(schema_path, encoding="utf-8") as f:
            _SCHEMAS[schema_name] = json.load(f)
    return _SCHEMAS[schema_name]


def _hash_file(path: Path) -> str:
    """Compute SHA256 hash of a file, returning 0x-prefixed hex."""
    hasher = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(8192), b""):
            hasher.update(chunk)
    return "0x" + hasher.hexdigest()


def _hash_json_canonical(data: dict) -> str:
    """Compute SHA256 hash of canonical JSON representation."""
    canonical = canonicalize_json(data)
    return "0x" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


# Patterns for absolute path detection
_ABSOLUTE_PATH_PATTERNS = [
    re.compile(r'(?<=["\s,:\[])(/[a-zA-Z][a-zA-Z0-9_\-./]+)(?=["\s,:\]])'),  # Unix paths
    re.compile(r'(?<=["\s,:\[])[A-Za-z]:\\[^"]*(?=["\s,:\]])'),  # Windows paths
    re.compile(r'"(/Users/[^"]+)"'),  # macOS user paths
    re.compile(r'"(/home/[^"]+)"'),  # Linux user paths
    re.compile(r'"(/tmp/[^"]+)"'),  # Temp paths
    re.compile(r'"/var/[^"]+"'),  # Var paths
]


def _find_absolute_paths(content: str, file_path: str) -> list[VerificationIssue]:
    """Find absolute paths in file content."""
    issues: list[VerificationIssue] = []
    seen: set[str] = set()

    for pattern in _ABSOLUTE_PATH_PATTERNS:
        for match in pattern.finditer(content):
            path_str = match.group(1) if match.lastindex else match.group(0)
            path_str = path_str.strip('"')

            # Skip common false positives
            if path_str in seen:
                continue
            if path_str.startswith("/dev/") or path_str == "/":
                continue
            # Skip URL-like patterns
            if "://" in path_str:
                continue
            # Skip short paths that are likely not absolute file paths
            if len(path_str) < 5:
                continue

            seen.add(path_str)
            issues.append(VerificationIssue(
                severity=VerificationSeverity.WARNING,
                category="absolute_path",
                message=f"Absolute path found in attested artifact: {path_str}",
                file_path=file_path,
            ))

    return issues


def _validate_schema(
    data: dict,
    schema: dict,
    file_path: str,
    issues: list[VerificationIssue],
) -> bool:
    """Validate data against JSON schema (basic validation without jsonschema library)."""
    valid = True

    # Check required fields
    required = schema.get("required", [])
    for field_name in required:
        if field_name not in data:
            issues.append(VerificationIssue(
                severity=VerificationSeverity.ERROR,
                category="schema",
                message=f"Missing required field: {field_name}",
                file_path=file_path,
                field=field_name,
            ))
            valid = False

    # Check property types and patterns
    properties = schema.get("properties", {})
    for field_name, field_value in data.items():
        if field_name not in properties:
            if schema.get("additionalProperties") is False:
                issues.append(VerificationIssue(
                    severity=VerificationSeverity.WARNING,
                    category="schema",
                    message=f"Unknown field: {field_name}",
                    file_path=file_path,
                    field=field_name,
                ))
            continue

        field_schema = properties[field_name]
        field_type = field_schema.get("type")

        # Type checking
        if field_type == "string" and not isinstance(field_value, str):
            issues.append(VerificationIssue(
                severity=VerificationSeverity.ERROR,
                category="schema",
                message=f"Field {field_name} should be string, got {type(field_value).__name__}",
                file_path=file_path,
                field=field_name,
            ))
            valid = False
        elif field_type == "boolean" and not isinstance(field_value, bool):
            issues.append(VerificationIssue(
                severity=VerificationSeverity.ERROR,
                category="schema",
                message=f"Field {field_name} should be boolean, got {type(field_value).__name__}",
                file_path=file_path,
                field=field_name,
            ))
            valid = False
        elif field_type == "integer" and not isinstance(field_value, int):
            issues.append(VerificationIssue(
                severity=VerificationSeverity.ERROR,
                category="schema",
                message=f"Field {field_name} should be integer, got {type(field_value).__name__}",
                file_path=file_path,
                field=field_name,
            ))
            valid = False
        elif field_type == "object" and isinstance(field_value, dict):
            # Recursively validate nested objects
            nested_valid = _validate_schema(field_value, field_schema, file_path, issues)
            valid = valid and nested_valid

        # Pattern checking for strings
        if field_type == "string" and isinstance(field_value, str):
            pattern = field_schema.get("pattern")
            if pattern and not re.match(pattern, field_value):
                issues.append(VerificationIssue(
                    severity=VerificationSeverity.ERROR,
                    category="schema",
                    message=f"Field {field_name} does not match pattern {pattern}",
                    file_path=file_path,
                    field=field_name,
                    actual=field_value,
                ))
                valid = False

            # Enum checking
            enum_values = field_schema.get("enum")
            if enum_values and field_value not in enum_values:
                issues.append(VerificationIssue(
                    severity=VerificationSeverity.ERROR,
                    category="schema",
                    message=f"Field {field_name} must be one of {enum_values}",
                    file_path=file_path,
                    field=field_name,
                    actual=field_value,
                ))
                valid = False

    return valid


def verify_bundle(
    run_dir: Path,
    *,
    strict: bool = False,
) -> VerificationResult:
    """
    Verify a run directory/bundle for conformance.

    Performs:
    1. Receipt JSON schema validation (receipt.json and signed variant)
    2. Hash recomputation and consistency checks (manifest_hash, proof_hash, bundle_hash, ledger_root)
    3. Absolute path detection in attested artifacts

    Args:
        run_dir: Path to the run directory
        strict: If True, treat warnings as errors

    Returns:
        VerificationResult with issues and computed hashes
    """
    run_dir = Path(run_dir)
    issues: list[VerificationIssue] = []
    computed_hashes: dict[str, str] = {}
    receipt_hashes: dict[str, str | None] = {}

    if not run_dir.exists():
        issues.append(VerificationIssue(
            severity=VerificationSeverity.ERROR,
            category="structure",
            message=f"Run directory does not exist: {run_dir}",
        ))
        return VerificationResult(
            valid=False,
            run_dir=str(run_dir),
            issues=issues,
        )

    # Load and validate receipt.json
    receipt_path = run_dir / "receipt.json"
    receipt_data: dict | None = None

    if receipt_path.exists():
        try:
            with open(receipt_path, encoding="utf-8") as f:
                receipt_data = json.load(f)

            schema = _get_schema("run_receipt.schema.json")
            _validate_schema(receipt_data, schema, str(receipt_path), issues)

            # Extract artifact hashes from receipt
            artifacts = receipt_data.get("artifacts", {})
            receipt_hashes["manifest_hash"] = artifacts.get("manifest_hash")
            receipt_hashes["proof_hash"] = artifacts.get("proof_hash")
            receipt_hashes["bundle_hash"] = artifacts.get("bundle_hash")
            receipt_hashes["ledger_root"] = artifacts.get("ledger_root")

        except json.JSONDecodeError as e:
            issues.append(VerificationIssue(
                severity=VerificationSeverity.ERROR,
                category="schema",
                message=f"Invalid JSON in receipt.json: {e}",
                file_path=str(receipt_path),
            ))
    else:
        issues.append(VerificationIssue(
            severity=VerificationSeverity.ERROR,
            category="structure",
            message="receipt.json not found",
            file_path=str(receipt_path),
        ))

    # Check for signed receipt variant
    signed_receipt_path = run_dir / "signed_receipt.json"
    if signed_receipt_path.exists():
        try:
            with open(signed_receipt_path, encoding="utf-8") as f:
                signed_data = json.load(f)

            schema = _get_schema("signed_run_receipt.schema.json")
            _validate_schema(signed_data, schema, str(signed_receipt_path), issues)

        except json.JSONDecodeError as e:
            issues.append(VerificationIssue(
                severity=VerificationSeverity.ERROR,
                category="schema",
                message=f"Invalid JSON in signed_receipt.json: {e}",
                file_path=str(signed_receipt_path),
            ))

    # Recompute and verify manifest_hash
    manifest_path = run_dir / "manifest.json"
    if manifest_path.exists():
        computed_hashes["manifest_hash"] = _hash_file(manifest_path)

        if receipt_hashes.get("manifest_hash"):
            if computed_hashes["manifest_hash"] != receipt_hashes["manifest_hash"]:
                issues.append(VerificationIssue(
                    severity=VerificationSeverity.ERROR,
                    category="hash_mismatch",
                    message="manifest_hash mismatch",
                    file_path=str(manifest_path),
                    field="manifest_hash",
                    expected=receipt_hashes["manifest_hash"],
                    actual=computed_hashes["manifest_hash"],
                ))
    elif receipt_hashes.get("manifest_hash"):
        issues.append(VerificationIssue(
            severity=VerificationSeverity.ERROR,
            category="structure",
            message="manifest.json referenced in receipt but not found",
            file_path=str(manifest_path),
        ))

    # Recompute and verify proof_hash
    proof_path = run_dir / "proof.json"
    if proof_path.exists():
        computed_hashes["proof_hash"] = _hash_file(proof_path)

        if receipt_hashes.get("proof_hash"):
            if computed_hashes["proof_hash"] != receipt_hashes["proof_hash"]:
                issues.append(VerificationIssue(
                    severity=VerificationSeverity.ERROR,
                    category="hash_mismatch",
                    message="proof_hash mismatch",
                    file_path=str(proof_path),
                    field="proof_hash",
                    expected=receipt_hashes["proof_hash"],
                    actual=computed_hashes["proof_hash"],
                ))
    elif receipt_hashes.get("proof_hash"):
        issues.append(VerificationIssue(
            severity=VerificationSeverity.WARNING,
            category="structure",
            message="proof.json referenced in receipt but not found",
            file_path=str(proof_path),
        ))

    # Recompute and verify bundle_hash (from bundle_manifest.json)
    bundle_manifest_path = run_dir / "bundle_manifest.json"
    if bundle_manifest_path.exists():
        try:
            with open(bundle_manifest_path, encoding="utf-8") as f:
                bundle_manifest_data = json.load(f)
            computed_hashes["bundle_hash"] = _hash_json_canonical(bundle_manifest_data)

            if receipt_hashes.get("bundle_hash"):
                if computed_hashes["bundle_hash"] != receipt_hashes["bundle_hash"]:
                    issues.append(VerificationIssue(
                        severity=VerificationSeverity.ERROR,
                        category="hash_mismatch",
                        message="bundle_hash mismatch",
                        file_path=str(bundle_manifest_path),
                        field="bundle_hash",
                        expected=receipt_hashes["bundle_hash"],
                        actual=computed_hashes["bundle_hash"],
                    ))
        except json.JSONDecodeError as e:
            issues.append(VerificationIssue(
                severity=VerificationSeverity.ERROR,
                category="structure",
                message=f"Invalid JSON in bundle_manifest.json: {e}",
                file_path=str(bundle_manifest_path),
            ))
    elif receipt_hashes.get("bundle_hash"):
        issues.append(VerificationIssue(
            severity=VerificationSeverity.WARNING,
            category="structure",
            message="bundle_hash in receipt but bundle_manifest.json not found",
        ))

    # Recompute and verify ledger_root (from ledger.jsonl via merkle tree)
    ledger_path = run_dir / "ledger.jsonl"
    ledger_root_path = run_dir / "ledger_root.json"
    if ledger_path.exists():
        try:
            from cyntra.trust.ledger.events import LedgerEvent
            from cyntra.trust.primitives.merkle import EventMerkleTree

            events: list[LedgerEvent] = []
            with open(ledger_path, encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if not line:
                        continue
                    try:
                        data = json.loads(line)
                        events.append(LedgerEvent.from_dict(data))
                    except Exception:
                        continue

            if events:
                tree = EventMerkleTree(events)
                computed_hashes["ledger_root"] = tree.root

                if receipt_hashes.get("ledger_root"):
                    if computed_hashes["ledger_root"] != receipt_hashes["ledger_root"]:
                        issues.append(VerificationIssue(
                            severity=VerificationSeverity.ERROR,
                            category="hash_mismatch",
                            message="ledger_root mismatch",
                            file_path=str(ledger_path),
                            field="ledger_root",
                            expected=receipt_hashes["ledger_root"],
                            actual=computed_hashes["ledger_root"],
                        ))
        except ImportError:
            # Merkle tree not available, skip ledger verification
            pass
    elif ledger_root_path.exists():
        # ledger_root.json exists but not ledger.jsonl - read stored root
        try:
            with open(ledger_root_path, encoding="utf-8") as f:
                stored_root = json.load(f).get("ledger_root")
            if stored_root:
                computed_hashes["ledger_root"] = stored_root
        except (json.JSONDecodeError, KeyError):
            pass

    # Check for absolute paths in attested artifacts
    attested_files = [
        "manifest.json",
        "proof.json",
        "bundle_manifest.json",
        "bundle_pointer.json",
        "context.json",
        "receipt.json",
    ]

    for filename in attested_files:
        file_path = run_dir / filename
        if file_path.exists():
            try:
                content = file_path.read_text(encoding="utf-8")
                path_issues = _find_absolute_paths(content, str(file_path))
                issues.extend(path_issues)
            except Exception:
                pass

    # Determine overall validity
    error_count = sum(1 for i in issues if i.severity == VerificationSeverity.ERROR)
    warning_count = sum(1 for i in issues if i.severity == VerificationSeverity.WARNING)

    if strict:
        valid = error_count == 0 and warning_count == 0
    else:
        valid = error_count == 0

    return VerificationResult(
        valid=valid,
        run_dir=str(run_dir),
        issues=issues,
        computed_hashes=computed_hashes,
        receipt_hashes=receipt_hashes,
    )


__all__ = [
    "VerificationSeverity",
    "VerificationIssue",
    "VerificationResult",
    "verify_bundle",
]
