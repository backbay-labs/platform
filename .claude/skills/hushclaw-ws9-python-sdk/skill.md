---
name: hushclaw-ws9-python-sdk
description: Create hush-py Python SDK with PyO3 bindings and pure Python guards
---

# Workstream 9: Python SDK (hush-py)

Create the Python SDK for hushclaw with optional native bindings.

## Important: Existing Repository

**The hushclaw repo already exists at `../hushclaw`** (sibling directory to glia-fab).
Python SDK should be created in `../hushclaw/packages/hush-py/`.

## Objective

Enable Python developers to use hushclaw for verification and policy enforcement.

## Source Code to Port

From glia-fab:
- `/Users/connor/Medica/glia-fab/kernel/src/cyntra/trust/aegis/guards/*.py`
- `/Users/connor/Medica/glia-fab/kernel/src/cyntra/trust/primitives/*.py`
- `/Users/connor/Medica/glia-fab/kernel/src/cyntra/trust/attestation/*.py`

## Deliverables

### 1. Package Structure

```
packages/hush-py/
├── pyproject.toml
├── src/
│   └── hush/
│       ├── __init__.py
│       ├── core.py           # Pure Python crypto
│       ├── guards/
│       │   ├── __init__.py
│       │   ├── forbidden_path.py
│       │   ├── egress.py
│       │   ├── secret_leak.py
│       │   └── patch_integrity.py
│       ├── policy.py         # Policy loading/evaluation
│       ├── receipt.py        # Receipt types
│       └── attestation/
│           ├── __init__.py
│           ├── rekor.py      # Rekor client
│           └── eas.py        # EAS client
├── tests/
│   ├── test_guards.py
│   ├── test_policy.py
│   └── test_receipt.py
└── hush-native/              # Optional PyO3 bindings
    ├── Cargo.toml
    └── src/lib.rs
```

### 2. Core Module

**File:** `src/hush/core.py`

```python
"""Pure Python cryptographic primitives."""
import hashlib
from typing import Union
from nacl.signing import SigningKey, VerifyKey

def sha256(data: Union[bytes, str]) -> bytes:
    """Compute SHA-256 hash."""
    if isinstance(data, str):
        data = data.encode()
    return hashlib.sha256(data).digest()

def keccak256(data: Union[bytes, str]) -> bytes:
    """Compute Keccak-256 hash."""
    if isinstance(data, str):
        data = data.encode()
    return hashlib.new('sha3_256', data).digest()

def verify_signature(message: bytes, signature: bytes, public_key: bytes) -> bool:
    """Verify Ed25519 signature."""
    try:
        vk = VerifyKey(public_key)
        vk.verify(message, signature)
        return True
    except Exception:
        return False
```

### 3. Guards

**File:** `src/hush/guards/forbidden_path.py`

```python
"""Forbidden path guard."""
import fnmatch
import os
from pathlib import Path
from typing import List, Optional
from dataclasses import dataclass

@dataclass
class ForbiddenPathConfig:
    patterns: List[str]
    exceptions: List[str] = None

class ForbiddenPathGuard:
    def __init__(self, config: ForbiddenPathConfig):
        self.config = config

    def check(self, path: str) -> tuple[bool, Optional[str]]:
        """Check if path is forbidden. Returns (allowed, reason)."""
        expanded = os.path.expanduser(path)
        resolved = str(Path(expanded).resolve())

        for pattern in self.config.patterns:
            expanded_pattern = os.path.expanduser(pattern)
            if fnmatch.fnmatch(resolved, expanded_pattern):
                # Check exceptions
                if self.config.exceptions:
                    for exc in self.config.exceptions:
                        if fnmatch.fnmatch(resolved, os.path.expanduser(exc)):
                            return True, None
                return False, f"Path matches forbidden pattern: {pattern}"

        return True, None
```

### 4. Policy Engine

**File:** `src/hush/policy.py`

```python
"""Policy loading and evaluation."""
import yaml
from pathlib import Path
from typing import Dict, Any, Optional
from dataclasses import dataclass

@dataclass
class Policy:
    version: str
    guards: Dict[str, Any]
    settings: Dict[str, Any]

    @classmethod
    def from_yaml(cls, path: str) -> "Policy":
        with open(path) as f:
            data = yaml.safe_load(f)
        return cls(
            version=data.get("version", "1.0.0"),
            guards=data.get("guards", {}),
            settings=data.get("settings", {}),
        )

    @classmethod
    def from_string(cls, content: str) -> "Policy":
        data = yaml.safe_load(content)
        return cls(...)

class PolicyEngine:
    def __init__(self, policy: Policy):
        self.policy = policy
        self._init_guards()

    def check(self, action: str, **kwargs) -> tuple[bool, Optional[str]]:
        """Check action against policy."""
        ...
```

### 5. Receipt Verification

**File:** `src/hush/receipt.py`

```python
"""Receipt types and verification."""
from dataclasses import dataclass
from typing import Optional, Dict, Any
import json

@dataclass
class Receipt:
    id: str
    artifact_root: str
    event_count: int
    metadata: Dict[str, Any]

    def to_json(self) -> str:
        return json.dumps(self.__dict__, sort_keys=True)

@dataclass
class SignedReceipt:
    receipt: Receipt
    signature: bytes
    public_key: bytes

    def verify(self) -> bool:
        from .core import verify_signature
        message = self.receipt.to_json().encode()
        return verify_signature(message, self.signature, self.public_key)
```

### 6. PyO3 Native Bindings (Optional)

**File:** `hush-native/src/lib.rs`

```rust
use pyo3::prelude::*;

#[pyfunction]
fn verify_receipt_native(receipt_json: &str) -> PyResult<bool> {
    // Use hush-core for faster verification
}

#[pymodule]
fn hush_native(m: &Bound<'_, PyModule>) -> PyResult<()> {
    m.add_function(wrap_pyfunction!(verify_receipt_native, m)?)?;
    Ok(())
}
```

### 7. pyproject.toml

```toml
[project]
name = "hush"
version = "0.1.0"
description = "Python SDK for hushclaw security verification"
dependencies = [
    "pynacl>=1.5.0",
    "pyyaml>=6.0",
]

[project.optional-dependencies]
native = ["hush-native"]
attestation = ["httpx>=0.25"]

[build-system]
requires = ["hatchling"]
build-backend = "hatchling.build"
```

## Required Workflow

Follow these superpowers skills in order:

1. **`/superpowers:writing-plans`** - Create detailed plan
2. **`/superpowers:test-driven-development`** - Write tests first
3. **`/superpowers:subagent-driven-development`** - Execute with fast iteration
4. **`/superpowers:verification-before-completion`** - Verify tests pass

## Acceptance Criteria

- [ ] `pip install .` works
- [ ] All guards implemented in pure Python
- [ ] Policy loading from YAML works
- [ ] Receipt verification works
- [ ] Optional PyO3 bindings build with maturin
- [ ] 80%+ test coverage
- [ ] Type hints throughout
