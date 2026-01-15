"""Template stage package."""

from .executor import TemplateStageExecutor
from .instantiator import apply_template
from .registry import TemplateRegistry

__all__ = ["TemplateStageExecutor", "TemplateRegistry", "apply_template"]
