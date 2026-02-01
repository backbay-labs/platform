"""
Sleeptime Agent - Background consolidation for kernel.

Runs asynchronously between primary agent tasks to:
- Ingest run history
- Extract patterns
- Update shared memory blocks
- Detect dynamics traps

Inspired by Letta's sleeptime agent architecture.
"""

from cyntra.cognition.sleeptime.config import SleeptimeConfig
from cyntra.cognition.sleeptime.orchestrator import SleeptimeOrchestrator

__all__ = ["SleeptimeOrchestrator", "SleeptimeConfig"]
