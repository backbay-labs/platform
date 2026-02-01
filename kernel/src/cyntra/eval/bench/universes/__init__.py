"""
Universe Generation for CyntraBench.

Provides synthetic codebase generation for benchmarking:
- Universe templates (Python, TypeScript, etc.)
- Code generation with realistic patterns
- Bug injection system
- Git history generation
"""

from cyntra.eval.bench.universes.schema import (
    UniverseTemplate,
    DirectorySpec,
    FileSpec,
    GenerationConfig,
    EndpointConfig,
    ModelConfig,
    BugConfig,
    GitHistoryConfig,
    RangeConfig,
    BugProbability,
    Universe,
    InjectedBug,
)
from cyntra.eval.bench.universes.generator import (
    UniverseGenerator,
    generate_universe,
)
from cyntra.eval.bench.universes.bugs import (
    BugInjector,
    BugType,
    inject_bugs,
)
from cyntra.eval.bench.universes.git_history import (
    GitHistoryGenerator,
    generate_git_history,
)
from cyntra.eval.bench.universes.templates import (
    python_fastapi_template,
    typescript_express_template,
    python_cli_template,
    get_template,
    list_templates,
    BUILTIN_TEMPLATES,
)

__all__ = [
    # Schema
    "UniverseTemplate",
    "DirectorySpec",
    "FileSpec",
    "GenerationConfig",
    "EndpointConfig",
    "ModelConfig",
    "BugConfig",
    "GitHistoryConfig",
    "RangeConfig",
    "BugProbability",
    "Universe",
    "InjectedBug",
    # Generator
    "UniverseGenerator",
    "generate_universe",
    # Bugs
    "BugInjector",
    "BugType",
    "inject_bugs",
    # Git History
    "GitHistoryGenerator",
    "generate_git_history",
    # Templates
    "python_fastapi_template",
    "typescript_express_template",
    "python_cli_template",
    "get_template",
    "list_templates",
    "BUILTIN_TEMPLATES",
]
