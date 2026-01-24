"""
Smart Contract Audit job family bundle.

Defines verification tasks for smart contract security audits.
High complexity, high stakes, moderate dispute rate.
"""

from dataclasses import dataclass, field
from typing import Any


@dataclass
class TaskTemplate:
    """Template for a verification task."""

    task_id: str
    name: str
    description: str
    complexity: float  # 0.5 = simple, 1.0 = normal, 2.0 = complex
    expected_duration_hours: float
    required_tier: int  # 0, 1, or 2
    gate_types: list[str] = field(default_factory=list)


@dataclass
class JobFamilyBundle:
    """Bundle of tasks defining a job family."""

    family_id: str
    name: str
    description: str
    tasks: list[TaskTemplate]

    # Pricing parameters
    base_reward_wei: int
    base_stake_wei: int
    coverage_limit_wei: int

    # Risk parameters
    expected_dispute_rate_bps: int  # Expected disputes per 10000 tasks
    expected_loss_rate_bps: int  # Expected losses per 10000 tasks
    complexity_factor: float
    urgency_premium_factor: float

    def to_dict(self) -> dict[str, Any]:
        return {
            "family_id": self.family_id,
            "name": self.name,
            "description": self.description,
            "tasks": [
                {
                    "task_id": t.task_id,
                    "name": t.name,
                    "description": t.description,
                    "complexity": t.complexity,
                    "expected_duration_hours": t.expected_duration_hours,
                    "required_tier": t.required_tier,
                    "gate_types": t.gate_types,
                }
                for t in self.tasks
            ],
            "base_reward_wei": self.base_reward_wei,
            "base_stake_wei": self.base_stake_wei,
            "coverage_limit_wei": self.coverage_limit_wei,
            "expected_dispute_rate_bps": self.expected_dispute_rate_bps,
            "expected_loss_rate_bps": self.expected_loss_rate_bps,
            "complexity_factor": self.complexity_factor,
            "urgency_premium_factor": self.urgency_premium_factor,
        }


# Smart Contract Audit Task Templates
SMART_CONTRACT_TASKS = [
    TaskTemplate(
        task_id="sca_reentrancy",
        name="Reentrancy Check",
        description="Verify contract is protected against reentrancy attacks",
        complexity=1.5,
        expected_duration_hours=2.0,
        required_tier=1,
        gate_types=["static_analysis", "symbolic_execution"],
    ),
    TaskTemplate(
        task_id="sca_overflow",
        name="Integer Overflow Check",
        description="Verify arithmetic operations are safe from overflow/underflow",
        complexity=1.0,
        expected_duration_hours=1.0,
        required_tier=0,
        gate_types=["static_analysis"],
    ),
    TaskTemplate(
        task_id="sca_access_control",
        name="Access Control Audit",
        description="Verify proper access control on privileged functions",
        complexity=1.2,
        expected_duration_hours=1.5,
        required_tier=1,
        gate_types=["static_analysis", "manual_review"],
    ),
    TaskTemplate(
        task_id="sca_oracle_manipulation",
        name="Oracle Manipulation Check",
        description="Verify contract is protected against price oracle manipulation",
        complexity=2.0,
        expected_duration_hours=3.0,
        required_tier=2,
        gate_types=["static_analysis", "simulation", "manual_review"],
    ),
    TaskTemplate(
        task_id="sca_flash_loan",
        name="Flash Loan Attack Check",
        description="Verify contract is protected against flash loan attacks",
        complexity=2.5,
        expected_duration_hours=4.0,
        required_tier=2,
        gate_types=["static_analysis", "simulation", "fuzzing"],
    ),
    TaskTemplate(
        task_id="sca_gas_griefing",
        name="Gas Griefing Check",
        description="Verify contract is protected against gas griefing attacks",
        complexity=1.0,
        expected_duration_hours=1.0,
        required_tier=0,
        gate_types=["static_analysis"],
    ),
    TaskTemplate(
        task_id="sca_front_running",
        name="Front Running Check",
        description="Verify contract is protected against front-running/sandwich attacks",
        complexity=1.8,
        expected_duration_hours=2.5,
        required_tier=1,
        gate_types=["static_analysis", "simulation"],
    ),
    TaskTemplate(
        task_id="sca_upgrade_safety",
        name="Upgrade Safety Check",
        description="Verify upgradeable contracts maintain storage layout compatibility",
        complexity=1.5,
        expected_duration_hours=2.0,
        required_tier=1,
        gate_types=["static_analysis", "diff_analysis"],
    ),
    TaskTemplate(
        task_id="sca_full_audit",
        name="Full Security Audit",
        description="Comprehensive security audit covering all vulnerability classes",
        complexity=3.0,
        expected_duration_hours=8.0,
        required_tier=2,
        gate_types=["static_analysis", "symbolic_execution", "fuzzing", "manual_review"],
    ),
]


SMART_CONTRACT_AUDIT_BUNDLE = JobFamilyBundle(
    family_id="smart_contract_audit",
    name="Smart Contract Audit",
    description="Security audits for smart contracts on EVM-compatible chains",
    tasks=SMART_CONTRACT_TASKS,
    base_reward_wei=50_000_000_000_000_000,  # 0.05 ETH
    base_stake_wei=500_000_000_000_000_000,  # 0.5 ETH
    coverage_limit_wei=10_000_000_000_000_000_000,  # 10 ETH
    expected_dispute_rate_bps=200,  # 2% dispute rate
    expected_loss_rate_bps=50,  # 0.5% loss rate
    complexity_factor=1.5,  # 50% premium for complexity
    urgency_premium_factor=2.0,  # 2x for urgent audits
)
