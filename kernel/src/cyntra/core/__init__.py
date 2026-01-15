"""Core orchestration engine.

The heart of Cyntra: schedules tasks from Beads, dispatches to Workcells, verifies results.

Sub-packages:
    scheduler/      Task scheduling and prioritization
    dispatcher/     Workcell spawning and management
    verifier/       Quality gate validation
    runner/         Main execution loop
    state/          Beads integration
    workcell/       Git worktree management
    adapters/       LLM toolchain adapters
    gates/          Quality check definitions
    sentinel/       Background agents
"""

__all__: list[str] = []
