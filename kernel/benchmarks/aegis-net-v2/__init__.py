"""
Aegis Net v2 Benchmarks.

Job family bundles for the verification market pricing model.
Each bundle defines typical tasks, complexity factors, and expected
dispute/loss rates for a category of verification work.
"""

from kernel.benchmarks.aegis_net_v2.smart_contract_audit import (
    SMART_CONTRACT_AUDIT_BUNDLE,
)
from kernel.benchmarks.aegis_net_v2.ml_model_training import (
    ML_MODEL_TRAINING_BUNDLE,
)
from kernel.benchmarks.aegis_net_v2.data_pipeline import (
    DATA_PIPELINE_BUNDLE,
)

__all__ = [
    "SMART_CONTRACT_AUDIT_BUNDLE",
    "ML_MODEL_TRAINING_BUNDLE",
    "DATA_PIPELINE_BUNDLE",
]
