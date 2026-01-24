"""
Data Pipeline job family bundle.

Defines verification tasks for data processing pipelines.
Lower complexity, lower stakes, low dispute rate.
"""

from dataclasses import dataclass, field
from typing import Any


@dataclass
class TaskTemplate:
    """Template for a verification task."""

    task_id: str
    name: str
    description: str
    complexity: float
    expected_duration_hours: float
    required_tier: int
    gate_types: list[str] = field(default_factory=list)


@dataclass
class JobFamilyBundle:
    """Bundle of tasks defining a job family."""

    family_id: str
    name: str
    description: str
    tasks: list[TaskTemplate]
    base_reward_wei: int
    base_stake_wei: int
    coverage_limit_wei: int
    expected_dispute_rate_bps: int
    expected_loss_rate_bps: int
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


# Data Pipeline Task Templates
DATA_PIPELINE_TASKS = [
    TaskTemplate(
        task_id="dp_schema_validation",
        name="Schema Validation",
        description="Verify output data conforms to expected schema",
        complexity=0.3,
        expected_duration_hours=0.25,
        required_tier=0,
        gate_types=["schema_check"],
    ),
    TaskTemplate(
        task_id="dp_row_count",
        name="Row Count Verification",
        description="Verify output row counts match expected values",
        complexity=0.2,
        expected_duration_hours=0.1,
        required_tier=0,
        gate_types=["count_check"],
    ),
    TaskTemplate(
        task_id="dp_hash_verification",
        name="Hash Verification",
        description="Verify output data hash matches claimed value",
        complexity=0.3,
        expected_duration_hours=0.25,
        required_tier=0,
        gate_types=["hash_check"],
    ),
    TaskTemplate(
        task_id="dp_transformation_audit",
        name="Transformation Audit",
        description="Verify data transformations were applied correctly",
        complexity=0.8,
        expected_duration_hours=1.0,
        required_tier=0,
        gate_types=["sample_replay", "diff_analysis"],
    ),
    TaskTemplate(
        task_id="dp_deduplication_check",
        name="Deduplication Check",
        description="Verify data was properly deduplicated",
        complexity=0.5,
        expected_duration_hours=0.5,
        required_tier=0,
        gate_types=["uniqueness_check"],
    ),
    TaskTemplate(
        task_id="dp_null_handling",
        name="Null Handling Check",
        description="Verify null values were handled correctly",
        complexity=0.4,
        expected_duration_hours=0.25,
        required_tier=0,
        gate_types=["null_analysis"],
    ),
    TaskTemplate(
        task_id="dp_referential_integrity",
        name="Referential Integrity Check",
        description="Verify referential integrity between related datasets",
        complexity=0.7,
        expected_duration_hours=0.5,
        required_tier=0,
        gate_types=["join_verification"],
    ),
    TaskTemplate(
        task_id="dp_aggregation_verify",
        name="Aggregation Verification",
        description="Verify aggregated values match source data",
        complexity=0.8,
        expected_duration_hours=1.0,
        required_tier=1,
        gate_types=["sample_replay", "aggregation_check"],
    ),
    TaskTemplate(
        task_id="dp_full_replay",
        name="Full Pipeline Replay",
        description="Complete replay of the data pipeline",
        complexity=1.5,
        expected_duration_hours=2.0,
        required_tier=1,
        gate_types=["full_replay", "hash_check", "schema_check"],
    ),
    TaskTemplate(
        task_id="dp_data_quality",
        name="Data Quality Assessment",
        description="Comprehensive data quality assessment",
        complexity=1.2,
        expected_duration_hours=1.5,
        required_tier=1,
        gate_types=["quality_metrics", "anomaly_detection"],
    ),
    TaskTemplate(
        task_id="dp_pii_compliance",
        name="PII Compliance Check",
        description="Verify PII was properly masked or removed",
        complexity=1.0,
        expected_duration_hours=1.0,
        required_tier=1,
        gate_types=["pii_scan", "compliance_check"],
    ),
    TaskTemplate(
        task_id="dp_lineage_trace",
        name="Data Lineage Trace",
        description="Verify data lineage from source to destination",
        complexity=0.8,
        expected_duration_hours=0.75,
        required_tier=0,
        gate_types=["lineage_verification"],
    ),
]


DATA_PIPELINE_BUNDLE = JobFamilyBundle(
    family_id="data_pipeline",
    name="Data Pipeline",
    description="Verification of data processing pipeline outputs and transformations",
    tasks=DATA_PIPELINE_TASKS,
    base_reward_wei=5_000_000_000_000_000,  # 0.005 ETH
    base_stake_wei=50_000_000_000_000_000,  # 0.05 ETH
    coverage_limit_wei=500_000_000_000_000_000,  # 0.5 ETH
    expected_dispute_rate_bps=50,  # 0.5% dispute rate
    expected_loss_rate_bps=10,  # 0.1% loss rate
    complexity_factor=1.0,  # No complexity premium
    urgency_premium_factor=1.2,  # 1.2x for urgent verification
)
