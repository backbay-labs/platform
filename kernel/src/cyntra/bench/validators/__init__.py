"""
CyntraBench Validators.

Validators check if a scenario has been completed successfully.
"""

from cyntra.bench.validators.base import (
    Validator,
    ValidatorContext,
    run_validators,
    compute_weighted_score,
)
from cyntra.bench.validators.command import CommandValidator
from cyntra.bench.validators.file import FileExistsValidator, FileContainsValidator
from cyntra.bench.validators.python import PythonValidator

# Fab validators
from cyntra.bench.validators.fab_validators import (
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
from cyntra.bench.validators.data_validators import (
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
