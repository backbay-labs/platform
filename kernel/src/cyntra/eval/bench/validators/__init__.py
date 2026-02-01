"""
CyntraBench Validators.

Validators check if a scenario has been completed successfully.
"""

from cyntra.eval.bench.validators.base import (
    Validator,
    ValidatorContext,
    run_validators,
    compute_weighted_score,
)
from cyntra.eval.bench.validators.command import CommandValidator
from cyntra.eval.bench.validators.file import FileExistsValidator, FileContainsValidator
from cyntra.eval.bench.validators.python import PythonValidator

# Fab validators
from cyntra.eval.bench.validators.fab_validators import (
    GLBExistsValidator,
    GLBBudgetValidator,
    MaterialCountValidator,
    GodotMarkerValidator,
    BlenderRenderValidator,
    TextureResolutionValidator,
    UVMappingValidator,
    compare_assets,
)

# Data validators
from cyntra.eval.bench.validators.data_validators import (
    SQLSyntaxValidator,
    SQLResultValidator,
    DataSchemaValidator,
    DataQualityValidator,
    ETLOutputValidator,
    SQLInjectionValidator,
    DatabaseIntegrityValidator,
    QueryPerformanceValidator,
    compare_datasets,
)

__all__ = [
    # Base
    "Validator",
    "ValidatorContext",
    "run_validators",
    "compute_weighted_score",
    "CommandValidator",
    "FileExistsValidator",
    "FileContainsValidator",
    "PythonValidator",
    # Fab validators
    "GLBExistsValidator",
    "GLBBudgetValidator",
    "MaterialCountValidator",
    "GodotMarkerValidator",
    "BlenderRenderValidator",
    "TextureResolutionValidator",
    "UVMappingValidator",
    "compare_assets",
    # Data validators
    "SQLSyntaxValidator",
    "SQLResultValidator",
    "DataSchemaValidator",
    "DataQualityValidator",
    "ETLOutputValidator",
    "SQLInjectionValidator",
    "DatabaseIntegrityValidator",
    "QueryPerformanceValidator",
    "compare_datasets",
]
