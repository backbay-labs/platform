"""
Agent Harness for CyntraBench.

Provides interfaces for running different LLM agents:
- LiteLLM backend (supports OpenAI, Anthropic, etc.)
- Mock agent for testing
- Recorded agent for replay
"""

from __future__ import annotations

import json
import re
import time
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import structlog

logger = structlog.get_logger()


@dataclass
class AgentConfig:
    """Configuration for an agent."""

    model: str = "gpt-4o"
    temperature: float = 0.0
    max_tokens: int = 4096
    timeout_seconds: int = 120
    system_prompt: str | None = None

    # Cost tracking
    input_cost_per_1k: float = 0.0025
    output_cost_per_1k: float = 0.01


@dataclass
class Message:
    """A conversation message."""

    role: str  # "user", "assistant", "system"
    content: str
    tool_calls: list[dict[str, Any]] = field(default_factory=list)
    tokens: int = 0


@dataclass
class ToolCall:
    """A tool call from the agent."""

    id: str
    tool: str
    args: dict[str, Any]
    result: str | None = None


class BaseAgent(ABC):
    """Base class for benchmark agents."""

    def __init__(self, config: AgentConfig | None = None):
        self.config = config or AgentConfig()
        self.messages: list[Message] = []
        self.tool_calls: list[ToolCall] = []
        self.total_tokens: int = 0
        self.input_tokens: int = 0
        self.output_tokens: int = 0

        # Initialize with system prompt if provided
        if self.config.system_prompt:
            self.messages.append(Message(
                role="system",
                content=self.config.system_prompt,
            ))

    @abstractmethod
    def send_message(self, content: str, role: str = "user") -> str:
        """Send a message and get response."""
        pass

    def get_tool_calls(self) -> list[dict[str, Any]]:
        """Get tool calls from last response."""
        if not self.messages:
            return []

        last_msg = self.messages[-1]
        return last_msg.tool_calls

    def get_tokens_used(self) -> int:
        """Get total tokens used."""
        return self.total_tokens

    def get_cost_usd(self) -> float:
        """Get total cost in USD."""
        input_cost = (self.input_tokens / 1000) * self.config.input_cost_per_1k
        output_cost = (self.output_tokens / 1000) * self.config.output_cost_per_1k
        return input_cost + output_cost

    def reset(self) -> None:
        """Reset agent state."""
        self.messages = []
        self.tool_calls = []
        self.total_tokens = 0
        self.input_tokens = 0
        self.output_tokens = 0

        if self.config.system_prompt:
            self.messages.append(Message(
                role="system",
                content=self.config.system_prompt,
            ))


class LiteLLMAgent(BaseAgent):
    """Agent using LiteLLM for multi-provider support."""

    def __init__(
        self,
        config: AgentConfig | None = None,
        tools: list[dict[str, Any]] | None = None,
    ):
        super().__init__(config)
        self.tools = tools or []
        self._last_response: dict[str, Any] | None = None

    def send_message(self, content: str, role: str = "user") -> str:
        """Send message using LiteLLM."""
        try:
            import litellm
        except ImportError:
            raise ImportError("litellm is required: pip install litellm")

        # Add user message
        self.messages.append(Message(role=role, content=content))

        # Build messages for API
        api_messages = [
            {"role": m.role, "content": m.content}
            for m in self.messages
        ]

        # Make API call
        try:
            kwargs: dict[str, Any] = {
                "model": self.config.model,
                "messages": api_messages,
                "temperature": self.config.temperature,
                "max_tokens": self.config.max_tokens,
                "timeout": self.config.timeout_seconds,
            }

            if self.tools:
                kwargs["tools"] = self.tools
                kwargs["tool_choice"] = "auto"

            response = litellm.completion(**kwargs)
            self._last_response = response

            # Extract response
            choice = response.choices[0]
            message = choice.message

            # Track tokens
            usage = response.usage
            if usage:
                self.input_tokens += usage.prompt_tokens
                self.output_tokens += usage.completion_tokens
                self.total_tokens = self.input_tokens + self.output_tokens

            # Parse tool calls
            tool_calls = []
            if hasattr(message, "tool_calls") and message.tool_calls:
                for tc in message.tool_calls:
                    tool_calls.append({
                        "id": tc.id,
                        "tool": tc.function.name,
                        "args": json.loads(tc.function.arguments) if tc.function.arguments else {},
                    })

            # Add assistant message
            response_content = message.content or ""
            self.messages.append(Message(
                role="assistant",
                content=response_content,
                tool_calls=tool_calls,
                tokens=usage.completion_tokens if usage else 0,
            ))

            return response_content

        except Exception as e:
            logger.error("litellm_error", error=str(e))
            raise

    def submit_tool_result(self, tool_call_id: str, result: str) -> str:
        """Submit a tool result and get next response."""
        # Add tool result as a message
        self.messages.append(Message(
            role="tool",
            content=result,
        ))

        # Continue conversation
        return self.send_message("", role="user")


class MockAgent(BaseAgent):
    """Mock agent for testing."""

    def __init__(
        self,
        config: AgentConfig | None = None,
        responses: list[str] | None = None,
        tool_calls_sequence: list[list[dict[str, Any]]] | None = None,
    ):
        super().__init__(config)
        self.responses = responses or ["I'll help you with that task."]
        self.tool_calls_sequence = tool_calls_sequence or []
        self.response_index = 0
        self.tool_calls_index = 0

    def send_message(self, content: str, role: str = "user") -> str:
        """Return mock response."""
        # Add user message
        input_tokens = len(content.split())
        self.messages.append(Message(role=role, content=content, tokens=input_tokens))
        self.input_tokens += input_tokens

        # Get next response
        if self.response_index < len(self.responses):
            response = self.responses[self.response_index]
            self.response_index += 1
        else:
            response = "Task complete."

        # Get tool calls if available
        tool_calls = []
        if self.tool_calls_index < len(self.tool_calls_sequence):
            tool_calls = self.tool_calls_sequence[self.tool_calls_index]
            self.tool_calls_index += 1

        # Track tokens (rough estimate)
        output_tokens = len(response.split())
        self.output_tokens += output_tokens
        self.total_tokens = self.input_tokens + self.output_tokens

        # Add assistant message
        self.messages.append(Message(
            role="assistant",
            content=response,
            tool_calls=tool_calls,
            tokens=output_tokens,
        ))

        return response

    def set_responses(self, responses: list[str]) -> None:
        """Set mock responses."""
        self.responses = responses
        self.response_index = 0

    def set_tool_calls(self, tool_calls: list[list[dict[str, Any]]]) -> None:
        """Set mock tool call sequences."""
        self.tool_calls_sequence = tool_calls
        self.tool_calls_index = 0


class RecordedAgent(BaseAgent):
    """Agent that replays recorded conversations."""

    def __init__(
        self,
        config: AgentConfig | None = None,
        recording_path: Path | None = None,
    ):
        super().__init__(config)
        self.recording: list[dict[str, Any]] = []
        self.playback_index = 0

        if recording_path and recording_path.exists():
            self.load_recording(recording_path)

    def load_recording(self, path: Path) -> None:
        """Load a recording from file."""
        with open(path) as f:
            data = json.load(f)

        if isinstance(data, list):
            self.recording = data
        elif isinstance(data, dict) and "messages" in data:
            self.recording = data["messages"]
        else:
            raise ValueError(f"Invalid recording format: {path}")

        self.playback_index = 0

    def send_message(self, content: str, role: str = "user") -> str:
        """Replay recorded response."""
        # Add user message
        self.messages.append(Message(role=role, content=content))

        # Find next assistant response in recording
        while self.playback_index < len(self.recording):
            recorded = self.recording[self.playback_index]
            self.playback_index += 1

            if recorded.get("role") == "assistant":
                response = recorded.get("content", "")
                tool_calls = recorded.get("tool_calls", [])

                self.messages.append(Message(
                    role="assistant",
                    content=response,
                    tool_calls=tool_calls,
                ))

                return response

        # No more recorded responses
        return "Recording complete."

    def save_recording(self, path: Path) -> None:
        """Save current conversation as recording."""
        recording = []
        for msg in self.messages:
            entry = {
                "role": msg.role,
                "content": msg.content,
            }
            if msg.tool_calls:
                entry["tool_calls"] = msg.tool_calls
            recording.append(entry)

        with open(path, "w") as f:
            json.dump(recording, f, indent=2)


class ToolExecutor:
    """
    Executes tools in a workspace context.

    Provides standard tool implementations for benchmark scenarios.
    """

    def __init__(self, workdir: Path):
        self.workdir = workdir
        self.tool_handlers: dict[str, callable] = {
            "read_file": self._read_file,
            "write_file": self._write_file,
            "list_files": self._list_files,
            "run_command": self._run_command,
            "search_files": self._search_files,
        }

    def execute(self, tool: str, args: dict[str, Any]) -> str:
        """Execute a tool and return result."""
        handler = self.tool_handlers.get(tool)
        if not handler:
            return f"Unknown tool: {tool}"

        try:
            return handler(**args)
        except Exception as e:
            return f"Tool error: {e}"

    def _read_file(self, path: str) -> str:
        """Read a file."""
        file_path = self.workdir / path
        if not file_path.exists():
            return f"File not found: {path}"
        if not file_path.is_file():
            return f"Not a file: {path}"

        try:
            return file_path.read_text()
        except Exception as e:
            return f"Read error: {e}"

    def _write_file(self, path: str, content: str) -> str:
        """Write a file."""
        file_path = self.workdir / path
        file_path.parent.mkdir(parents=True, exist_ok=True)

        try:
            file_path.write_text(content)
            return f"Wrote {len(content)} bytes to {path}"
        except Exception as e:
            return f"Write error: {e}"

    def _list_files(self, path: str = ".", pattern: str = "*") -> str:
        """List files in directory."""
        dir_path = self.workdir / path
        if not dir_path.exists():
            return f"Directory not found: {path}"

        try:
            files = list(dir_path.glob(pattern))
            if not files:
                return "No files found"

            return "\n".join(str(f.relative_to(self.workdir)) for f in files[:100])
        except Exception as e:
            return f"List error: {e}"

    def _run_command(self, command: str, timeout: int = 30) -> str:
        """Run a shell command."""
        import subprocess

        try:
            result = subprocess.run(
                command,
                shell=True,
                capture_output=True,
                text=True,
                timeout=timeout,
                cwd=self.workdir,
            )

            output = result.stdout
            if result.stderr:
                output += f"\nSTDERR:\n{result.stderr}"
            if result.returncode != 0:
                output += f"\nReturn code: {result.returncode}"

            return output[:10000]  # Limit output size

        except subprocess.TimeoutExpired:
            return f"Command timed out after {timeout}s"
        except Exception as e:
            return f"Command error: {e}"

    def _search_files(self, pattern: str, path: str = ".") -> str:
        """Search for files containing pattern."""
        search_path = self.workdir / path
        if not search_path.exists():
            return f"Path not found: {path}"

        matches = []
        try:
            for file_path in search_path.rglob("*"):
                if not file_path.is_file():
                    continue
                if file_path.suffix in (".pyc", ".so", ".dylib"):
                    continue

                try:
                    content = file_path.read_text()
                    if re.search(pattern, content):
                        rel_path = file_path.relative_to(self.workdir)
                        matches.append(str(rel_path))
                except (UnicodeDecodeError, PermissionError):
                    continue

            if not matches:
                return "No matches found"

            return "\n".join(matches[:50])

        except Exception as e:
            return f"Search error: {e}"


def create_agent(
    agent_type: str,
    config: AgentConfig | None = None,
    **kwargs: Any,
) -> BaseAgent:
    """
    Factory function to create agents.

    Args:
        agent_type: Type of agent ("litellm", "mock", "recorded").
        config: Agent configuration.
        **kwargs: Additional arguments for specific agent types.

    Returns:
        Agent instance.
    """
    if agent_type == "litellm":
        return LiteLLMAgent(config=config, **kwargs)
    elif agent_type == "mock":
        return MockAgent(config=config, **kwargs)
    elif agent_type == "recorded":
        return RecordedAgent(config=config, **kwargs)
    else:
        raise ValueError(f"Unknown agent type: {agent_type}")


def create_benchmark_tools() -> list[dict[str, Any]]:
    """Create standard benchmark tool definitions."""
    return [
        {
            "type": "function",
            "function": {
                "name": "read_file",
                "description": "Read the contents of a file",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "path": {
                            "type": "string",
                            "description": "Path to the file to read",
                        },
                    },
                    "required": ["path"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "write_file",
                "description": "Write content to a file",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "path": {
                            "type": "string",
                            "description": "Path to the file to write",
                        },
                        "content": {
                            "type": "string",
                            "description": "Content to write",
                        },
                    },
                    "required": ["path", "content"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "list_files",
                "description": "List files in a directory",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "path": {
                            "type": "string",
                            "description": "Directory path",
                            "default": ".",
                        },
                        "pattern": {
                            "type": "string",
                            "description": "Glob pattern",
                            "default": "*",
                        },
                    },
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "run_command",
                "description": "Run a shell command",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "command": {
                            "type": "string",
                            "description": "Command to run",
                        },
                        "timeout": {
                            "type": "integer",
                            "description": "Timeout in seconds",
                            "default": 30,
                        },
                    },
                    "required": ["command"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "search_files",
                "description": "Search files for a pattern",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "pattern": {
                            "type": "string",
                            "description": "Regex pattern to search for",
                        },
                        "path": {
                            "type": "string",
                            "description": "Directory to search",
                            "default": ".",
                        },
                    },
                    "required": ["pattern"],
                },
            },
        },
    ]
