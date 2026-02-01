"""
ML Model Training job family bundle.

Defines verification tasks for machine learning model training runs.
Variable complexity, moderate stakes, lower dispute rate.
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


# ML Model Training Task Templates
ML_TRAINING_TASKS = [
    TaskTemplate(
        task_id="ml_checkpoint_verify",
        name="Checkpoint Verification",
        description="Verify model checkpoint integrity and reproducibility",
        complexity=0.5,
        expected_duration_hours=0.5,
        required_tier=0,
        gate_types=["hash_check", "metadata_validation"],
    ),
    TaskTemplate(
        task_id="ml_metrics_replay",
        name="Metrics Replay",
        description="Replay training to verify reported metrics",
        complexity=1.0,
        expected_duration_hours=2.0,
        required_tier=1,
        gate_types=["hash_check", "compute_replay"],
    ),
    TaskTemplate(
        task_id="ml_data_provenance",
        name="Data Provenance Check",
        description="Verify training data provenance and integrity",
        complexity=0.8,
        expected_duration_hours=1.0,
        required_tier=0,
        gate_types=["hash_check", "provenance_trace"],
    ),
    TaskTemplate(
        task_id="ml_hyperparameter_audit",
        name="Hyperparameter Audit",
        description="Verify hyperparameters match reported configuration",
        complexity=0.5,
        expected_duration_hours=0.5,
        required_tier=0,
        gate_types=["config_validation", "metadata_validation"],
    ),
    TaskTemplate(
        task_id="ml_convergence_check",
        name="Convergence Verification",
        description="Verify model convergence claims via partial replay",
        complexity=1.5,
        expected_duration_hours=4.0,
        required_tier=1,
        gate_types=["compute_replay", "statistical_analysis"],
    ),
    TaskTemplate(
        task_id="ml_fairness_audit",
        name="Fairness Audit",
        description="Verify model fairness metrics across demographic groups",
        complexity=1.8,
        expected_duration_hours=3.0,
        required_tier=1,
        gate_types=["compute_replay", "fairness_analysis"],
    ),
    TaskTemplate(
        task_id="ml_robustness_test",
        name="Robustness Testing",
        description="Test model robustness against adversarial inputs",
        complexity=2.0,
        expected_duration_hours=4.0,
        required_tier=2,
        gate_types=["compute_replay", "adversarial_testing"],
    ),
    TaskTemplate(
        task_id="ml_full_reproducibility",
        name="Full Reproducibility Check",
        description="Complete reproduction of training run from scratch",
        complexity=3.0,
        expected_duration_hours=24.0,
        required_tier=2,
        gate_types=["hash_check", "compute_replay", "statistical_analysis"],
    ),
    TaskTemplate(
        task_id="ml_inference_verification",
        name="Inference Verification",
        description="Verify model inference produces expected outputs",
        complexity=0.8,
        expected_duration_hours=1.0,
        required_tier=0,
        gate_types=["compute_replay", "output_comparison"],
    ),
    TaskTemplate(
        task_id="ml_quantization_audit",
        name="Quantization Audit",
        description="Verify quantized model maintains acceptable accuracy",
        complexity=1.2,
        expected_duration_hours=2.0,
        required_tier=1,
        gate_types=["compute_replay", "accuracy_validation"],
    ),
]


ML_MODEL_TRAINING_BUNDLE = JobFamilyBundle(
    family_id="ml_model_training",
    name="ML Model Training",
    description="Verification of machine learning model training runs and artifacts",
    tasks=ML_TRAINING_TASKS,
    base_reward_wei=20_000_000_000_000_000,  # 0.02 ETH
    base_stake_wei=200_000_000_000_000_000,  # 0.2 ETH
    coverage_limit_wei=5_000_000_000_000_000_000,  # 5 ETH
    expected_dispute_rate_bps=100,  # 1% dispute rate
    expected_loss_rate_bps=30,  # 0.3% loss rate
    complexity_factor=1.2,  # 20% premium for complexity
    urgency_premium_factor=1.5,  # 1.5x for urgent verification
)
