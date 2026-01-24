"""
Aegis Net verification protocol.

Provides:
- Task protocol: OPEN → CLAIMED → SUBMITTED → FINALIZED state machine
- Work products: Tier-dependent verification deliverables
- Quality control: Random re-verification with mismatch penalties
- Challenges: Challenge economics and flow
"""

from cyntra.trust.protocol.task_protocol import (
    TaskState,
    VerificationTask,
    Verdict,
    VerdictOutcome,
    TaskRegistry,
    TaskStateError,
)
from cyntra.trust.protocol.work_products import (
    Tier0WorkProduct,
    Tier1WorkProduct,
    Tier2WorkProduct,
    GateReplayResult,
    WorkProductValidator,
)
from cyntra.trust.protocol.qc import (
    ReVerificationConfig,
    QualityController,
    QCResult,
    MismatchType,
)
from cyntra.trust.protocol.challenges import (
    ChallengeConfig,
    Challenge,
    ChallengeStatus,
    ChallengeRegistry,
)

__all__ = [
    # Task protocol
    "TaskState",
    "VerificationTask",
    "Verdict",
    "VerdictOutcome",
    "TaskRegistry",
    "TaskStateError",
    # Work products
    "Tier0WorkProduct",
    "Tier1WorkProduct",
    "Tier2WorkProduct",
    "GateReplayResult",
    "WorkProductValidator",
    # QC
    "ReVerificationConfig",
    "QualityController",
    "QCResult",
    "MismatchType",
    # Challenges
    "ChallengeConfig",
    "Challenge",
    "ChallengeStatus",
    "ChallengeRegistry",
]
