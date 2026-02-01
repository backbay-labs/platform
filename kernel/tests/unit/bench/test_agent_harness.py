"""Tests for the agent harness."""

import json
import tempfile
from pathlib import Path

import pytest

from cyntra.eval.bench.agent_harness import (
    AgentConfig,
    MockAgent,
    RecordedAgent,
    ToolExecutor,
    create_agent,
    create_benchmark_tools,
)


class TestAgentConfig:
    """Tests for AgentConfig."""

    def test_default_config(self):
        """Test default configuration."""
        config = AgentConfig()

        assert config.model == "gpt-4o"
        assert config.temperature == 0.0
        assert config.max_tokens == 4096

    def test_custom_config(self):
        """Test custom configuration."""
        config = AgentConfig(
            model="claude-3-opus",
            temperature=0.7,
            max_tokens=2048,
        )

        assert config.model == "claude-3-opus"
        assert config.temperature == 0.7
        assert config.max_tokens == 2048


class TestMockAgent:
    """Tests for MockAgent."""

    def test_create_mock_agent(self):
        """Test creating mock agent."""
        agent = MockAgent()

        assert agent.config is not None
        assert len(agent.messages) == 0

    def test_mock_agent_with_system_prompt(self):
        """Test mock agent with system prompt."""
        config = AgentConfig(system_prompt="You are a helpful assistant.")
        agent = MockAgent(config=config)

        assert len(agent.messages) == 1
        assert agent.messages[0].role == "system"

    def test_send_message(self):
        """Test sending message to mock agent."""
        agent = MockAgent(responses=["Hello!", "How can I help?"])

        response1 = agent.send_message("Hi")
        assert response1 == "Hello!"

        response2 = agent.send_message("Help me")
        assert response2 == "How can I help?"

    def test_send_message_exhausted(self):
        """Test sending message when responses exhausted."""
        agent = MockAgent(responses=["Only one"])

        agent.send_message("First")
        response = agent.send_message("Second")

        # Should return default "Task complete."
        assert response == "Task complete."

    def test_mock_agent_tool_calls(self):
        """Test mock agent with tool calls."""
        agent = MockAgent(
            responses=["I'll read the file."],
            tool_calls_sequence=[
                [{"id": "1", "tool": "read_file", "args": {"path": "test.txt"}}]
            ],
        )

        agent.send_message("Read the file")

        tool_calls = agent.get_tool_calls()
        assert len(tool_calls) == 1
        assert tool_calls[0]["tool"] == "read_file"

    def test_token_tracking(self):
        """Test token tracking."""
        agent = MockAgent(responses=["Short response"])

        agent.send_message("What is the meaning of life?")

        assert agent.get_tokens_used() > 0

    def test_cost_tracking(self):
        """Test cost tracking."""
        config = AgentConfig(
            input_cost_per_1k=0.01,
            output_cost_per_1k=0.03,
        )
        agent = MockAgent(config=config, responses=["Response"])

        agent.send_message("Hello")

        cost = agent.get_cost_usd()
        assert cost >= 0

    def test_reset(self):
        """Test resetting agent state."""
        agent = MockAgent(responses=["A", "B"])

        agent.send_message("First")
        assert len(agent.messages) == 2  # user + assistant

        agent.reset()
        assert len(agent.messages) == 0
        assert agent.total_tokens == 0


class TestRecordedAgent:
    """Tests for RecordedAgent."""

    def test_create_recorded_agent(self):
        """Test creating recorded agent."""
        agent = RecordedAgent()

        assert len(agent.recording) == 0

    def test_load_recording(self):
        """Test loading a recording."""
        with tempfile.TemporaryDirectory() as tmpdir:
            recording_path = Path(tmpdir) / "recording.json"

            recording = [
                {"role": "user", "content": "Hello"},
                {"role": "assistant", "content": "Hi there!"},
            ]
            recording_path.write_text(json.dumps(recording))

            agent = RecordedAgent(recording_path=recording_path)

            assert len(agent.recording) == 2

    def test_replay_recording(self):
        """Test replaying a recording."""
        with tempfile.TemporaryDirectory() as tmpdir:
            recording_path = Path(tmpdir) / "recording.json"

            recording = [
                {"role": "user", "content": "Hello"},
                {"role": "assistant", "content": "Hi there!"},
                {"role": "user", "content": "How are you?"},
                {"role": "assistant", "content": "I'm good!"},
            ]
            recording_path.write_text(json.dumps(recording))

            agent = RecordedAgent(recording_path=recording_path)

            response1 = agent.send_message("Hello")
            assert response1 == "Hi there!"

            response2 = agent.send_message("How are you?")
            assert response2 == "I'm good!"

    def test_save_recording(self):
        """Test saving a recording."""
        with tempfile.TemporaryDirectory() as tmpdir:
            agent = RecordedAgent()

            # Simulate a conversation
            agent.messages = [
                agent.messages[0] if agent.messages else None,
            ]
            agent.messages = []

            # Manually add messages (simulating conversation)
            from cyntra.eval.bench.agent_harness import Message
            agent.messages.append(Message(role="user", content="Test"))
            agent.messages.append(Message(role="assistant", content="Response"))

            save_path = Path(tmpdir) / "saved.json"
            agent.save_recording(save_path)

            assert save_path.exists()

            with open(save_path) as f:
                saved = json.load(f)

            assert len(saved) == 2


class TestToolExecutor:
    """Tests for ToolExecutor."""

    def test_create_tool_executor(self):
        """Test creating tool executor."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            executor = ToolExecutor(workdir)

            assert executor.workdir == workdir

    def test_read_file(self):
        """Test reading a file."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)

            # Create test file
            test_file = workdir / "test.txt"
            test_file.write_text("Hello, World!")

            executor = ToolExecutor(workdir)
            result = executor.execute("read_file", {"path": "test.txt"})

            assert result == "Hello, World!"

    def test_read_file_not_found(self):
        """Test reading non-existent file."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            executor = ToolExecutor(workdir)

            result = executor.execute("read_file", {"path": "missing.txt"})

            assert "not found" in result.lower()

    def test_write_file(self):
        """Test writing a file."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            executor = ToolExecutor(workdir)

            result = executor.execute(
                "write_file",
                {"path": "output.txt", "content": "Test content"},
            )

            assert "bytes" in result.lower()
            assert (workdir / "output.txt").read_text() == "Test content"

    def test_write_file_nested(self):
        """Test writing file to nested directory."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            executor = ToolExecutor(workdir)

            result = executor.execute(
                "write_file",
                {"path": "src/deep/file.txt", "content": "Nested"},
            )

            assert (workdir / "src/deep/file.txt").exists()

    def test_list_files(self):
        """Test listing files."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)

            # Create some files
            (workdir / "a.txt").write_text("A")
            (workdir / "b.txt").write_text("B")
            (workdir / "c.py").write_text("C")

            executor = ToolExecutor(workdir)
            result = executor.execute("list_files", {"path": "."})

            assert "a.txt" in result
            assert "b.txt" in result
            assert "c.py" in result

    def test_list_files_with_pattern(self):
        """Test listing files with pattern."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)

            (workdir / "a.txt").write_text("A")
            (workdir / "b.py").write_text("B")

            executor = ToolExecutor(workdir)
            result = executor.execute("list_files", {"path": ".", "pattern": "*.py"})

            assert "b.py" in result
            assert "a.txt" not in result

    def test_run_command(self):
        """Test running a command."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            executor = ToolExecutor(workdir)

            result = executor.execute("run_command", {"command": "echo hello"})

            assert "hello" in result

    def test_run_command_timeout(self):
        """Test command timeout."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            executor = ToolExecutor(workdir)

            # Use a very short timeout
            result = executor.execute(
                "run_command",
                {"command": "sleep 10", "timeout": 1},
            )

            assert "timed out" in result.lower()

    def test_search_files(self):
        """Test searching files."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)

            # Create files with content
            (workdir / "a.py").write_text("def hello():\n    pass")
            (workdir / "b.py").write_text("def world():\n    pass")
            (workdir / "c.txt").write_text("no functions here")

            executor = ToolExecutor(workdir)
            result = executor.execute("search_files", {"pattern": "def \\w+"})

            assert "a.py" in result
            assert "b.py" in result
            # c.txt has "def" but not matching the pattern with word

    def test_unknown_tool(self):
        """Test executing unknown tool."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            executor = ToolExecutor(workdir)

            result = executor.execute("unknown_tool", {})

            assert "unknown" in result.lower()


class TestCreateAgent:
    """Tests for create_agent factory."""

    def test_create_mock_agent(self):
        """Test creating mock agent via factory."""
        agent = create_agent("mock")

        assert isinstance(agent, MockAgent)

    def test_create_recorded_agent(self):
        """Test creating recorded agent via factory."""
        agent = create_agent("recorded")

        assert isinstance(agent, RecordedAgent)

    def test_create_unknown_agent(self):
        """Test creating unknown agent type."""
        with pytest.raises(ValueError):
            create_agent("unknown")


class TestCreateBenchmarkTools:
    """Tests for create_benchmark_tools."""

    def test_create_tools(self):
        """Test creating benchmark tools."""
        tools = create_benchmark_tools()

        assert len(tools) > 0

        # Check structure
        for tool in tools:
            assert "type" in tool
            assert "function" in tool
            assert "name" in tool["function"]
            assert "parameters" in tool["function"]

    def test_tools_include_basic_operations(self):
        """Test tools include basic file operations."""
        tools = create_benchmark_tools()
        tool_names = [t["function"]["name"] for t in tools]

        assert "read_file" in tool_names
        assert "write_file" in tool_names
        assert "list_files" in tool_names
        assert "run_command" in tool_names
