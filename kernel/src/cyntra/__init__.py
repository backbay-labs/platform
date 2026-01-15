"""
Cyntra Kernel: Autonomous Multi-Agent Development Orchestrator

A local-first, deterministic orchestration system that:
- Uses Beads as the canonical work graph
- Schedules and dispatches tasks to isolated Workcells
- Produces Patch + Proof artifacts through quality gates
- Supports speculate + vote parallelism for high-risk work

Note: To avoid circular imports, import directly from submodules:
    from cyntra.core.scheduler.scheduler import Scheduler
    from cyntra.core.dispatcher.dispatcher import Dispatcher
"""

__version__ = "0.1.0"

# Lazy imports to avoid circular dependencies
_LAZY_IMPORTS = {
    "Scheduler": "cyntra.core.scheduler.scheduler",
    "Dispatcher": "cyntra.core.dispatcher.dispatcher",
    "Verifier": "cyntra.core.verifier.verifier",
    "StateManager": "cyntra.core.state.manager",
    "WorkcellManager": "cyntra.core.workcell.manager",
}


def __getattr__(name: str):
    """Lazy import to avoid circular dependencies."""
    if name in _LAZY_IMPORTS:
        import importlib
        module = importlib.import_module(_LAZY_IMPORTS[name])
        return getattr(module, name)
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


__all__ = list(_LAZY_IMPORTS.keys())
