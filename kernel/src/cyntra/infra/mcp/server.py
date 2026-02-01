"""
MCP Server - Expose Cyntra capabilities as MCP tools.

This server exposes the following tools to MCP clients:

Kernel Tools:
- list_issues: List all issues from Beads
- get_issue: Get details of a specific issue
- get_ready: Get issues ready for work
- get_status: Get kernel status
- schedule: Run a scheduling cycle
- dispatch: Dispatch a task to a workcell (dry-run only)
- get_events: Get recent events
- read_file: Read a file inside the repo
- write_file: Write a file inside the repo
- run_command: Run an allowlisted command inside the repo

ComfyUI Tools (dynamically generated from workflow registry):
- comfyui_health: Check server health
- comfyui_list_workflows: List available workflows
- comfyui_{workflow_id}: Execute specific workflows

RunPod Tools (requires RUNPOD_API_KEY):
- runpod_list_pods: List GPU pods
- runpod_start_pod: Start a stopped pod
- runpod_stop_pod: Stop a running pod
- runpod_create_tunnel: Create SSH tunnel for ComfyUI access

Audio Tools (requires numpy, scipy):
- audio_orchestrator_*: Adaptive music with stems, stingers, state machine
- audio_spatial_*: 3D audio positioning, HRTF, ambisonics, room acoustics
- audio_master_*: Loudness metering (EBU R128), normalization, limiting
- audio_theory_*: Music theory (chords, progressions, tension curves)
- audio_buffer_*: WAV file I/O and buffer management

Resources:
- issues: Issue data from Beads
- events: Event log data
- stats: Kernel statistics
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import os
import shlex
import time
from pathlib import Path
from typing import Any

try:
    from mcp import Server, types
    from mcp.server import stdio

    MCP_AVAILABLE = True
except ImportError:
    MCP_AVAILABLE = False
    Server = None
    types = None
    stdio = None

from cyntra.core.scheduler.routing import KernelConfig
from cyntra.core.scheduler import Scheduler, SchedulingSignals
from cyntra.infra.observability.events import EventReader
from cyntra.core.state.manager import StateManager

logger = logging.getLogger(__name__)

# Optional ComfyUI and RunPod tools
try:
    from cyntra.infra.mcp.comfyui_tools import ComfyUIToolProvider
    from cyntra.infra.mcp.runpod_tools import RunPodToolProvider

    COMFYUI_AVAILABLE = True
except ImportError:
    COMFYUI_AVAILABLE = False
    ComfyUIToolProvider = None
    RunPodToolProvider = None

# Optional Audio tools
try:
    from cyntra.infra.mcp.audio_tools import AudioToolProvider

    AUDIO_AVAILABLE = True
except ImportError:
    AUDIO_AVAILABLE = False
    AudioToolProvider = None

# Aegis client for security checks (lazy import)
_aegis_client = None


def _get_aegis_client():
    """Get or create the Aegis client."""
    global _aegis_client
    if _aegis_client is None:
        try:
            from cyntra.trust.aegis.client import AegisClient

            _aegis_client = AegisClient(fallback_to_local=True)
        except ImportError:
            logger.warning("Aegis client not available, security checks disabled")
            _aegis_client = False
    return _aegis_client if _aegis_client else None


DEFAULT_ALLOWED_COMMANDS = {
    "rg",
    "ls",
    "cat",
    "pwd",
    "git",
    "python",
    "python3",
    "pytest",
    "ruff",
    "mypy",
    "node",
    "npm",
    "pnpm",
    "yarn",
    "bun",
}


class CyntraMCPServer:
    """
    MCP Server for Cyntra.

    Exposes kernel capabilities as tools that can be called
    by MCP-compatible LLM agents.
    """

    def __init__(
        self,
        config_path: Path | None = None,
        workflow_registry_path: Path | None = None,
    ) -> None:
        if not MCP_AVAILABLE:
            raise RuntimeError("MCP package not installed. Install with: pip install mcp")

        self.config_path = config_path or Path(".cyntra/config.yaml")
        self._repo_root = self._infer_repo_root()
        self._allowed_commands = self._load_allowed_commands()
        self._config: KernelConfig | None = None
        self._state_manager: StateManager | None = None
        self._scheduler: Scheduler | None = None
        self._event_reader: EventReader | None = None

        # ComfyUI and RunPod providers
        self._comfyui_provider: ComfyUIToolProvider | None = None
        self._runpod_provider: RunPodToolProvider | None = None
        self._audio_provider: AudioToolProvider | None = None

        # Initialize ComfyUI tools if available
        if COMFYUI_AVAILABLE:
            registry_path = workflow_registry_path or Path("fab/workflows/comfyui/registry.yaml")
            if registry_path.exists():
                try:
                    self._comfyui_provider = ComfyUIToolProvider(registry_path)
                except Exception as e:
                    import structlog

                    structlog.get_logger().warning("Failed to load ComfyUI tools", error=str(e))

            # Initialize RunPod tools
            try:
                self._runpod_provider = RunPodToolProvider()
            except Exception as e:
                import structlog

                structlog.get_logger().warning("Failed to load RunPod tools", error=str(e))

        # Initialize Audio tools if available
        if AUDIO_AVAILABLE:
            try:
                self._audio_provider = AudioToolProvider()
            except Exception as e:
                import structlog

                structlog.get_logger().warning("Failed to load Audio tools", error=str(e))

        # Create MCP server
        self.server = Server("cyntra")
        self._register_tools()
        self._register_resources()

    def _ensure_initialized(self) -> None:
        """Initialize components lazily."""
        if self._config is None:
            self._config = KernelConfig.load(self.config_path)
            self._state_manager = StateManager(self._config)
            self._scheduler = Scheduler(self._config)
            self._event_reader = EventReader(self._config.logs_dir)

    def _register_tools(self) -> None:
        """Register MCP tools."""

        @self.server.tool("list_issues")
        async def list_issues() -> list[dict[str, Any]]:
            """List all issues from Beads."""
            self._ensure_initialized()
            graph = self._state_manager.load_graph()
            return [issue.to_dict() for issue in graph.issues]

        @self.server.tool("get_issue")
        async def get_issue(issue_id: str) -> dict[str, Any] | None:
            """Get details of a specific issue."""
            self._ensure_initialized()
            graph = self._state_manager.load_graph()
            issue = graph.get_issue(issue_id)
            return issue.to_dict() if issue else None

        @self.server.tool("get_ready")
        async def get_ready() -> list[dict[str, Any]]:
            """Get issues that are ready to work on."""
            self._ensure_initialized()
            graph = self._state_manager.load_graph()
            signals = SchedulingSignals.empty()
            plan = self._scheduler.schedule(graph, signals)
            issue_by_id = {issue.id: issue for issue in graph.issues}
            return [
                issue_by_id[issue_id].to_dict()
                for issue_id in plan.ready_issue_ids
                if issue_id in issue_by_id
            ]

        @self.server.tool("get_schedule")
        async def get_schedule() -> dict[str, Any]:
            """Get the current scheduling plan."""
            self._ensure_initialized()
            graph = self._state_manager.load_graph()
            signals = SchedulingSignals.empty()
            plan = self._scheduler.schedule(graph, signals)
            issue_by_id = {issue.id: issue for issue in graph.issues}
            return {
                "ready_count": len(plan.ready_issue_ids),
                "scheduled_count": len(plan.scheduled),
                "speculate_count": len([i for i in plan.scheduled if i.run_mode == "speculate"]),
                "critical_path": list(plan.critical_path_ids),
                "scheduled": [
                    {
                        "id": issue_plan.issue_id,
                        "title": issue_by_id[issue_plan.issue_id].title
                        if issue_plan.issue_id in issue_by_id
                        else "",
                        "priority": issue_by_id[issue_plan.issue_id].dk_priority
                        if issue_plan.issue_id in issue_by_id
                        else "P2",
                        "risk": issue_by_id[issue_plan.issue_id].dk_risk
                        if issue_plan.issue_id in issue_by_id
                        else "medium",
                        "speculate": issue_plan.run_mode == "speculate",
                        "parallelism": issue_plan.parallelism,
                    }
                    for issue_plan in plan.scheduled
                ],
            }

        @self.server.tool("get_status")
        async def get_status() -> dict[str, Any]:
            """Get kernel status and statistics."""
            self._ensure_initialized()
            stats = self._event_reader.get_stats()
            graph = self._state_manager.load_graph()

            return {
                "config_path": str(self.config_path),
                "issues_total": len(graph.issues),
                "issues_open": len([i for i in graph.issues if i.status == "open"]),
                "issues_done": len([i for i in graph.issues if i.status == "done"]),
                **stats,
            }

        @self.server.tool("get_events")
        async def get_events(limit: int = 50) -> list[dict[str, Any]]:
            """Get recent events from the log."""
            self._ensure_initialized()
            return self._event_reader.read_recent(limit)

        @self.server.tool("get_issue_events")
        async def get_issue_events(issue_id: str) -> list[dict[str, Any]]:
            """Get all events for a specific issue."""
            self._ensure_initialized()
            return self._event_reader.read_by_issue(issue_id)

        @self.server.tool("update_issue_status")
        async def update_issue_status(issue_id: str, status: str) -> bool:
            """Update the status of an issue."""
            self._ensure_initialized()
            return self._state_manager.update_issue_status(issue_id, status)

        @self.server.tool("create_issue")
        async def create_issue(
            title: str,
            description: str | None = None,
            priority: str = "P2",
            tags: list[str] | None = None,
        ) -> str | None:
            """Create a new issue in Beads."""
            self._ensure_initialized()
            return self._state_manager.create_issue(title, description, priority, tags)

        @self.server.tool("read_file")
        async def read_file(path: str, run_id: str | None = None) -> dict[str, Any]:
            """Read a file from the repo (repo-root relative or absolute)."""
            resolved = self._resolve_repo_path(path)
            run_id = run_id or os.getenv("CYNTRA_RUN_ID")
            aegis = _get_aegis_client()
            if aegis and aegis.is_daemon_available():
                tool_check = await aegis.check_tool("read_file", {"path": str(resolved)}, run_id=run_id)
                if not tool_check.allowed:
                    raise PermissionError("Aegis blocked tool call")
                check = await aegis.check_file_read(str(resolved), run_id=run_id)
                if not check.allowed:
                    raise PermissionError("Aegis blocked file read")

            content = resolved.read_text(encoding="utf-8", errors="replace")
            content_hash = hashlib.sha256(content.encode("utf-8")).hexdigest()

            if aegis and aegis.is_daemon_available():
                try:
                    from cyntra.trust.aegis.client import EventType, ExecutionEvent, FileEventData, ToolEventData

                    await aegis.record_event(
                        ExecutionEvent(
                            event_type=EventType.TOOL_CALL,
                            data=ToolEventData(tool_name="read_file", parameters={"path": str(resolved)}),
                            run_id=run_id,
                        )
                    )
                    event = ExecutionEvent(
                        event_type=EventType.FILE_READ,
                        data=FileEventData(path=str(resolved), content_hash=content_hash),
                        run_id=run_id,
                    )
                    await aegis.record_event(event)
                except Exception as exc:
                    logger.debug("Failed to record Aegis file read", exc_info=exc)

            return {
                "path": str(resolved),
                "content": content,
                "sha256": content_hash,
                "size_bytes": len(content.encode("utf-8")),
            }

        @self.server.tool("write_file")
        async def write_file(
            path: str,
            content: str,
            append: bool = False,
            create_dirs: bool = True,
            run_id: str | None = None,
        ) -> dict[str, Any]:
            """Write a file within the repo (repo-root relative or absolute)."""
            resolved = self._resolve_repo_path(path)
            run_id = run_id or os.getenv("CYNTRA_RUN_ID")
            if create_dirs:
                resolved.parent.mkdir(parents=True, exist_ok=True)

            aegis = _get_aegis_client()
            if aegis and aegis.is_daemon_available():
                tool_check = await aegis.check_tool(
                    "write_file",
                    {"path": str(resolved), "append": append, "create_dirs": create_dirs},
                    run_id=run_id,
                )
                if not tool_check.allowed:
                    raise PermissionError("Aegis blocked tool call")
                check = await aegis.check_file_write(str(resolved), run_id=run_id)
                if not check.allowed:
                    raise PermissionError("Aegis blocked file write")

            existing = ""
            if append and resolved.exists():
                existing = resolved.read_text(encoding="utf-8", errors="replace")
            resolved.write_text(existing + content, encoding="utf-8")

            final_content = resolved.read_text(encoding="utf-8", errors="replace")
            content_hash = hashlib.sha256(final_content.encode("utf-8")).hexdigest()

            if aegis and aegis.is_daemon_available():
                try:
                    from cyntra.trust.aegis.client import EventType, ExecutionEvent, FileEventData, ToolEventData

                    await aegis.record_event(
                        ExecutionEvent(
                            event_type=EventType.TOOL_CALL,
                            data=ToolEventData(
                                tool_name="write_file",
                                parameters={
                                    "path": str(resolved),
                                    "append": append,
                                    "create_dirs": create_dirs,
                                },
                            ),
                            run_id=run_id,
                        )
                    )
                    event = ExecutionEvent(
                        event_type=EventType.FILE_WRITE,
                        data=FileEventData(path=str(resolved), content_hash=content_hash),
                        run_id=run_id,
                    )
                    await aegis.record_event(event)
                except Exception as exc:
                    logger.debug("Failed to record Aegis file write", exc_info=exc)

            return {
                "path": str(resolved),
                "sha256": content_hash,
                "size_bytes": len(final_content.encode("utf-8")),
            }

        @self.server.tool("run_command")
        async def run_command(
            command: str,
            args: list[str] | None = None,
            cwd: str | None = None,
            timeout_seconds: int = 60,
            run_id: str | None = None,
        ) -> dict[str, Any]:
            """Run a command within the repo with allowlisted binaries."""
            run_id = run_id or os.getenv("CYNTRA_RUN_ID")
            if args is None:
                cmd_parts = shlex.split(command)
            else:
                cmd_parts = [command, *args]
            if not cmd_parts:
                raise ValueError("command is required")

            cmd_name = Path(cmd_parts[0]).name
            if self._allowed_commands and cmd_name not in self._allowed_commands:
                raise PermissionError(f"Command not allowed: {cmd_name}")

            cwd_path = self._repo_root if cwd is None else self._resolve_repo_path(cwd)

            aegis = _get_aegis_client()
            if aegis and aegis.is_daemon_available():
                tool_check = await aegis.check_tool(
                    "run_command",
                    {
                        "command": cmd_name,
                        "args": cmd_parts[1:],
                        "cwd": str(cwd_path),
                    },
                    run_id=run_id,
                )
                if not tool_check.allowed:
                    raise PermissionError("Aegis blocked tool call")
                check = await aegis.check_command(cmd_name, cmd_parts[1:], run_id=run_id)
                if not check.allowed:
                    raise PermissionError("Aegis blocked command execution")

            started = time.monotonic()
            process = await asyncio.create_subprocess_exec(
                *cmd_parts,
                cwd=cwd_path,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )
            try:
                stdout, stderr = await asyncio.wait_for(
                    process.communicate(),
                    timeout=timeout_seconds,
                )
            except TimeoutError:
                process.kill()
                await process.wait()
                raise

            duration_ms = int((time.monotonic() - started) * 1000)
            stdout_text = stdout.decode("utf-8", errors="replace")
            stderr_text = stderr.decode("utf-8", errors="replace")

            if aegis and aegis.is_daemon_available():
                try:
                    from cyntra.trust.aegis.client import CommandEventData, EventType, ExecutionEvent, ToolEventData

                    await aegis.record_event(
                        ExecutionEvent(
                            event_type=EventType.TOOL_CALL,
                            data=ToolEventData(
                                tool_name="run_command",
                                parameters={
                                    "command": cmd_name,
                                    "args": cmd_parts[1:],
                                    "cwd": str(cwd_path),
                                },
                            ),
                            run_id=run_id,
                        )
                    )
                    event = ExecutionEvent(
                        event_type=EventType.COMMAND_EXEC,
                        data=CommandEventData(
                            command=cmd_name,
                            args=cmd_parts[1:],
                            working_dir=str(cwd_path),
                        ),
                        run_id=run_id,
                    )
                    await aegis.record_event(event)
                except Exception as exc:
                    logger.debug("Failed to record Aegis command", exc_info=exc)

            return {
                "command": cmd_parts,
                "exit_code": process.returncode or 0,
                "stdout": stdout_text,
                "stderr": stderr_text,
                "duration_ms": duration_ms,
            }

        # Register ComfyUI tools
        self._register_comfyui_tools()

        # Register RunPod tools
        self._register_runpod_tools()

        # Register Audio tools
        self._register_audio_tools()

    def _register_comfyui_tools(self) -> None:
        """Register ComfyUI workflow tools."""
        if not self._comfyui_provider:
            return

        for tool_def in self._comfyui_provider.tools.values():
            # Use factory function to properly capture handler for each iteration
            self._register_single_tool(
                tool_def["name"],
                tool_def["description"],
                tool_def["handler"],
            )

    def _register_single_tool(self, name: str, description: str, handler: Any) -> None:
        """Register a single tool with proper closure capture.

        This factory pattern ensures each handler is captured correctly,
        avoiding the classic Python closure-in-loop bug where all handlers
        would reference the last value.
        """

        @self.server.tool(name)
        async def tool_handler(**kwargs: Any) -> dict[str, Any]:
            return await handler(**kwargs)

        tool_handler.__doc__ = description

    def _register_runpod_tools(self) -> None:
        """Register RunPod management tools."""
        if not self._runpod_provider or not self._runpod_provider.available:
            return

        for tool_def in self._runpod_provider.tools.values():
            # Reuse the same factory function for proper closure capture
            self._register_single_tool(
                tool_def["name"],
                tool_def["description"],
                tool_def["handler"],
            )

    def _register_audio_tools(self) -> None:
        """Register Audio engine tools."""
        if not self._audio_provider or not self._audio_provider.available:
            return

        for tool_def in self._audio_provider.tools.values():
            # Reuse the same factory function for proper closure capture
            self._register_single_tool(
                tool_def["name"],
                tool_def["description"],
                tool_def["handler"],
            )

    def _infer_repo_root(self) -> Path:
        config_path = self.config_path.resolve()
        if config_path.parent.name == ".cyntra":
            return config_path.parent.parent
        return config_path.parent

    def _load_allowed_commands(self) -> set[str]:
        raw = os.getenv("CYNTRA_MCP_ALLOWED_COMMANDS", "").strip()
        if not raw:
            return set(DEFAULT_ALLOWED_COMMANDS)
        return {item.strip() for item in raw.split(",") if item.strip()}

    def _resolve_repo_path(self, raw_path: str) -> Path:
        path = Path(raw_path).expanduser()
        if not path.is_absolute():
            path = (self._repo_root / path).resolve()
        else:
            path = path.resolve()
        self._ensure_path_allowed(path)
        return path

    def _ensure_path_allowed(self, path: Path) -> None:
        if self._repo_root not in path.parents and path != self._repo_root:
            raise ValueError("Path escapes repo root")
        if ".git" in path.parts:
            raise ValueError("Access to .git is not allowed")

    def _register_resources(self) -> None:
        """Register MCP resources."""

        @self.server.resource("issues")
        async def issues_resource() -> types.Resource:
            """All issues from Beads."""
            self._ensure_initialized()
            graph = self._state_manager.load_graph()
            content = json.dumps([i.to_dict() for i in graph.issues], indent=2)
            return types.Resource(
                uri="cyntra://issues",
                name="Beads Issues",
                description="All issues from the Beads work graph",
                mimeType="application/json",
                text=content,
            )

        @self.server.resource("events")
        async def events_resource() -> types.Resource:
            """Recent events from the kernel."""
            self._ensure_initialized()
            events = self._event_reader.read_recent(100)
            content = json.dumps(events, indent=2)
            return types.Resource(
                uri="cyntra://events",
                name="Kernel Events",
                description="Recent events from Cyntra",
                mimeType="application/json",
                text=content,
            )

        @self.server.resource("stats")
        async def stats_resource() -> types.Resource:
            """Kernel statistics."""
            self._ensure_initialized()
            stats = self._event_reader.get_stats()
            content = json.dumps(stats, indent=2)
            return types.Resource(
                uri="cyntra://stats",
                name="Kernel Statistics",
                description="Statistics from Cyntra",
                mimeType="application/json",
                text=content,
            )

    async def run(self) -> None:
        """Run the MCP server."""
        async with stdio.stdio_server() as (read_stream, write_stream):
            await self.server.run(
                read_stream,
                write_stream,
                self.server.create_initialization_options(),
            )


def create_server(config_path: Path | None = None) -> CyntraMCPServer:
    """Create an MCP server instance."""
    return CyntraMCPServer(config_path)


async def main() -> None:
    """Entry point for MCP server."""
    import sys

    config_path = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    server = create_server(config_path)
    await server.run()


if __name__ == "__main__":
    import asyncio

    asyncio.run(main())
