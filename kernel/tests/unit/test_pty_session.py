"""Tests for PTY session manager and output parser."""

from __future__ import annotations

import asyncio
from unittest.mock import MagicMock, patch

import pytest

from cyntra.core.adapters.pty_output_parser import PTYOutputParser, TurnResult
from cyntra.core.adapters.pty_session import PTYSession, strip_ansi


# ---------------------------------------------------------------------------
# ANSI stripping tests
# ---------------------------------------------------------------------------


class TestStripAnsi:
    """Tests for ANSI escape code removal."""

    def test_plain_text_unchanged(self) -> None:
        assert strip_ansi("hello world") == "hello world"

    def test_strips_color_codes(self) -> None:
        # Bold green text
        text = "\x1b[1;32mSuccess\x1b[0m"
        assert strip_ansi(text) == "Success"

    def test_strips_256_color(self) -> None:
        text = "\x1b[38;5;202mOrange text\x1b[0m"
        assert strip_ansi(text) == "Orange text"

    def test_strips_24bit_color(self) -> None:
        text = "\x1b[38;2;255;128;0mRGB text\x1b[0m"
        assert strip_ansi(text) == "RGB text"

    def test_strips_cursor_movement(self) -> None:
        text = "\x1b[2A\x1b[3BHello\x1b[10C"
        assert strip_ansi(text) == "Hello"

    def test_strips_line_clear(self) -> None:
        text = "\x1b[2KCleared line"
        assert strip_ansi(text) == "Cleared line"

    def test_strips_osc_sequences(self) -> None:
        # Set terminal title
        text = "\x1b]0;My Title\x07Real content"
        assert strip_ansi(text) == "Real content"

    def test_strips_osc_with_st_terminator(self) -> None:
        text = "\x1b]0;Title\x1b\\Content"
        assert strip_ansi(text) == "Content"

    def test_strips_carriage_return(self) -> None:
        text = "line1\r\nline2\r\n"
        assert strip_ansi(text) == "line1\nline2\n"

    def test_strips_bel_character(self) -> None:
        text = "Alert!\x07 Done"
        assert strip_ansi(text) == "Alert! Done"

    def test_strips_backspace(self) -> None:
        # strip_ansi removes the BS control character itself; it does NOT
        # simulate terminal "erase previous char" behaviour.
        text = "helo\x08lo world"
        assert strip_ansi(text) == "helolo world"
        assert "\x08" not in strip_ansi(text)

    def test_strips_spinner_characters(self) -> None:
        text = "Loading ⠋⠙⠹ done"
        assert strip_ansi(text) == "Loading  done"

    def test_collapses_excessive_blank_lines(self) -> None:
        text = "line1\n\n\n\n\nline2"
        assert strip_ansi(text) == "line1\n\nline2"

    def test_mixed_ansi_and_spinners(self) -> None:
        text = "\x1b[1m⠋ Working...\x1b[0m\r\n\x1b[32mDone!\x1b[0m"
        result = strip_ansi(text)
        assert "Working..." in result
        assert "Done!" in result
        # No ANSI codes remain
        assert "\x1b" not in result

    def test_character_set_selection(self) -> None:
        text = "\x1b(BNormal text"
        assert strip_ansi(text) == "Normal text"

    def test_realistic_claude_code_output(self) -> None:
        """Test with a realistic snippet of Claude Code interactive output."""
        raw = (
            "\x1b[1;36m Claude \x1b[0m Let me read the file first.\n"
            "\n"
            "\x1b[2K\x1b[1G⠋ Reading file...\r"
            "\x1b[2K\x1b[1G\x1b[1;33mRead\x1b[0m(\x1b[36mfile_path\x1b[0m: "
            '"/src/main.py")\n'
            "\n"
            "\x1b[1;36m Claude \x1b[0m I'll update the function.\n"
            "\n"
            "\x1b[1;33mEdit\x1b[0m(\x1b[36mfile_path\x1b[0m: "
            '"/src/main.py")\n'
            "\n"
            "\x1b[1;32mSuccess\x1b[0m File updated.\n"
        )
        result = strip_ansi(raw)
        assert "Let me read the file first." in result
        assert "I'll update the function." in result
        assert "Success" in result
        assert "\x1b" not in result


# ---------------------------------------------------------------------------
# Output parser tests
# ---------------------------------------------------------------------------


class TestPTYOutputParser:
    """Tests for PTYOutputParser."""

    def setup_method(self) -> None:
        self.parser = PTYOutputParser()

    def test_parse_empty_output(self) -> None:
        result = self.parser.parse_turn(raw="", clean="")
        assert result.status == "completed"
        assert result.files_modified == []
        assert result.tool_calls == []
        assert result.error is None

    def test_detect_file_write(self) -> None:
        text = (
            "I'll create the file.\n"
            'Write(file_path: "/src/utils.py")\n'
            "Created file /src/utils.py\n"
        )
        result = self.parser.parse_turn(raw=text, clean=text)
        assert "/src/utils.py" in result.files_modified

    def test_detect_file_edit(self) -> None:
        text = 'Edit(file_path: "/src/main.py")\n'
        result = self.parser.parse_turn(raw=text, clean=text)
        assert "/src/main.py" in result.files_modified

    def test_detect_multiple_files(self) -> None:
        text = (
            'Write(file_path: "/src/a.py")\n'
            'Edit(file_path: "/src/b.py")\n'
            "Updated file /src/c.py\n"
        )
        result = self.parser.parse_turn(raw=text, clean=text)
        assert len(result.files_modified) == 3
        assert "/src/a.py" in result.files_modified
        assert "/src/b.py" in result.files_modified
        assert "/src/c.py" in result.files_modified

    def test_dedup_files(self) -> None:
        text = (
            'Write(file_path: "/src/a.py")\n'
            "Wrote to /src/a.py\n"
        )
        result = self.parser.parse_turn(raw=text, clean=text)
        # Should not duplicate
        assert result.files_modified.count("/src/a.py") == 1

    def test_extract_tool_calls_read(self) -> None:
        text = 'Read(file_path: "/src/main.py")\n'
        result = self.parser.parse_turn(raw=text, clean=text)
        assert len(result.tool_calls) == 1
        assert result.tool_calls[0]["tool"] == "Read"
        assert result.tool_calls[0]["arg"] == "/src/main.py"

    def test_extract_tool_calls_bash(self) -> None:
        text = 'Bash(command: "pytest -v")\n'
        result = self.parser.parse_turn(raw=text, clean=text)
        assert len(result.tool_calls) == 1
        assert result.tool_calls[0]["tool"] == "Bash"
        assert result.tool_calls[0]["arg"] == "pytest -v"

    def test_extract_tool_calls_glob(self) -> None:
        text = 'Glob(pattern: "**/*.py")\n'
        result = self.parser.parse_turn(raw=text, clean=text)
        assert len(result.tool_calls) == 1
        assert result.tool_calls[0]["tool"] == "Glob"

    def test_extract_multiple_tool_calls_ordered(self) -> None:
        text = (
            'Read(file_path: "/src/a.py")\n'
            "Some output...\n"
            'Edit(file_path: "/src/a.py")\n'
            'Bash(command: "pytest")\n'
        )
        result = self.parser.parse_turn(raw=text, clean=text)
        assert len(result.tool_calls) == 3
        assert result.tool_calls[0]["tool"] == "Read"
        assert result.tool_calls[1]["tool"] == "Edit"
        assert result.tool_calls[2]["tool"] == "Bash"

    def test_detect_teammate_spawned(self) -> None:
        text = 'Spawning teammate "researcher"\nSending task to researcher...'
        result = self.parser.parse_turn(raw=text, clean=text)
        assert result.teams_activity is not None
        assert "teammate_spawned" in result.teams_activity
        assert "researcher" in result.teams_activity["teammate_spawned"]

    def test_detect_teammate_message(self) -> None:
        text = 'Sent message to implementer\nMessage from researcher: found the issue'
        result = self.parser.parse_turn(raw=text, clean=text)
        assert result.teams_activity is not None
        assert "message_sent" in result.teams_activity
        assert "message_received" in result.teams_activity

    def test_detect_teammate_completed(self) -> None:
        text = "Teammate researcher completed successfully"
        result = self.parser.parse_turn(raw=text, clean=text)
        assert result.teams_activity is not None
        assert "teammate_completed" in result.teams_activity

    def test_no_teams_activity_returns_none(self) -> None:
        text = "Just some normal output without team stuff"
        result = self.parser.parse_turn(raw=text, clean=text)
        assert result.teams_activity is None

    def test_detect_crash(self) -> None:
        text = "CRASH: segfault in module X"
        result = self.parser.parse_turn(raw=text, clean=text)
        assert result.status == "error"

    def test_detect_session_terminated(self) -> None:
        text = "Session terminated unexpectedly: connection lost"
        result = self.parser.parse_turn(raw=text, clean=text)
        assert result.status == "error"
        assert result.error is not None

    def test_no_false_positive_on_tool_errors(self) -> None:
        """Errors in test/lint output should NOT trigger error status."""
        text = "Error: unused import 'os'\nCommand failed with exit code 1"
        result = self.parser.parse_turn(raw=text, clean=text)
        assert result.status == "completed"  # Not an adapter error

    def test_no_error_in_clean_output(self) -> None:
        text = "All tests passed. 42 tests in 3.2s."
        result = self.parser.parse_turn(raw=text, clean=text)
        assert result.status == "completed"
        assert result.error is None

    def test_duration_passthrough(self) -> None:
        result = self.parser.parse_turn(raw="done", clean="done", duration_ms=1234)
        assert result.duration_ms == 1234


# ---------------------------------------------------------------------------
# TurnResult construction tests
# ---------------------------------------------------------------------------


class TestTurnResult:
    """Tests for TurnResult dataclass."""

    def test_defaults(self) -> None:
        tr = TurnResult(raw_output="raw", clean_output="clean")
        assert tr.raw_output == "raw"
        assert tr.clean_output == "clean"
        assert tr.files_modified == []
        assert tr.tool_calls == []
        assert tr.status == "completed"
        assert tr.error is None
        assert tr.duration_ms == 0
        assert tr.teams_activity is None

    def test_custom_values(self) -> None:
        tr = TurnResult(
            raw_output="r",
            clean_output="c",
            files_modified=["a.py"],
            tool_calls=[{"tool": "Read", "arg": "a.py"}],
            status="error",
            error="boom",
            duration_ms=999,
            teams_activity={"teammate_spawned": ["researcher"]},
        )
        assert tr.files_modified == ["a.py"]
        assert tr.status == "error"
        assert tr.error == "boom"
        assert tr.teams_activity is not None


# ---------------------------------------------------------------------------
# PTYSession lifecycle tests (mocked pexpect)
# ---------------------------------------------------------------------------


class TestPTYSessionLifecycle:
    """Tests for PTYSession using mocked pexpect."""

    def _make_mock_child(
        self,
        output: str = "",
        alive: bool = True,
        exitstatus: int | None = 0,
        signalstatus: int | None = None,
    ) -> MagicMock:
        """Create a mock pexpect.spawn child."""
        child = MagicMock()
        child.pid = 12345
        child.isalive.return_value = alive
        child.logfile_read = None
        child.exitstatus = exitstatus
        child.signalstatus = signalstatus

        # read_nonblocking returns output once then raises TIMEOUT
        call_count = 0

        def _read_nonblocking(size: int = 4096, timeout: float = 2.0) -> str:
            nonlocal call_count
            call_count += 1
            if call_count == 1 and output:
                return output
            # Import the real pexpect to get TIMEOUT exception
            import pexpect
            raise pexpect.TIMEOUT("timeout")

        child.read_nonblocking = _read_nonblocking
        return child

    @pytest.mark.asyncio
    async def test_start_spawns_process(self) -> None:
        session = PTYSession(executable="claude", model="opus")

        mock_child = self._make_mock_child()
        with patch("pexpect.spawn", return_value=mock_child):
            await session.start()

        assert session._started is True
        assert session._child is mock_child
        assert session.pid == 12345

    @pytest.mark.asyncio
    async def test_start_is_idempotent(self) -> None:
        session = PTYSession()

        mock_child = self._make_mock_child()
        with patch("pexpect.spawn", return_value=mock_child) as mock_spawn:
            await session.start()
            await session.start()  # Should not spawn again

        assert mock_spawn.call_count == 1

    @pytest.mark.asyncio
    async def test_shutdown_sends_exit(self) -> None:
        session = PTYSession()

        mock_child = self._make_mock_child()
        # After /exit, process is no longer alive
        alive_calls = [True, False, False]
        alive_idx = 0

        def _isalive() -> bool:
            nonlocal alive_idx
            result = alive_calls[min(alive_idx, len(alive_calls) - 1)]
            alive_idx += 1
            return result

        mock_child.isalive = _isalive

        import pexpect
        mock_child.expect.side_effect = pexpect.EOF("done")

        with patch("pexpect.spawn", return_value=mock_child):
            await session.start()
            await session.shutdown()

        assert session._started is False
        assert session._child is None
        mock_child.sendline.assert_called_with("/exit")

    @pytest.mark.asyncio
    async def test_context_manager(self) -> None:
        mock_child = self._make_mock_child(alive=False)

        import pexpect
        mock_child.expect.side_effect = pexpect.EOF("done")

        with patch("pexpect.spawn", return_value=mock_child):
            async with PTYSession() as session:
                assert session._started is True

        # After context exit, session should be shut down
        assert session._started is False

    @pytest.mark.asyncio
    async def test_send_prompt_without_start_raises(self) -> None:
        session = PTYSession()
        with pytest.raises(RuntimeError, match="not started"):
            await session.send_prompt("hello")

    @pytest.mark.asyncio
    async def test_send_prompt_returns_turn_result(self) -> None:
        session = PTYSession(quiescence_seconds=0.1)

        mock_child = self._make_mock_child(
            output='Edit(file_path: "/src/main.py")\nDone.\n> '
        )
        with patch("pexpect.spawn", return_value=mock_child):
            await session.start()
            result = await session.send_prompt("Fix the bug")

        assert isinstance(result, TurnResult)
        assert result.duration_ms > 0
        assert session.turn_count == 1

    @pytest.mark.asyncio
    async def test_is_alive_property(self) -> None:
        session = PTYSession()

        mock_child = self._make_mock_child()
        mock_child.isalive.return_value = True

        with patch("pexpect.spawn", return_value=mock_child):
            await session.start()
            assert session.is_alive is True

        mock_child.isalive.return_value = False
        assert session.is_alive is False

    @pytest.mark.asyncio
    async def test_skip_permissions_true_adds_flag(self) -> None:
        session = PTYSession(skip_permissions=True)
        mock_child = self._make_mock_child()
        with patch("pexpect.spawn", return_value=mock_child) as mock_spawn:
            await session.start()
        args = mock_spawn.call_args[1].get("args", mock_spawn.call_args[0][1] if len(mock_spawn.call_args[0]) > 1 else [])
        assert "--dangerously-skip-permissions" in args

    @pytest.mark.asyncio
    async def test_skip_permissions_false_omits_flag(self) -> None:
        session = PTYSession(skip_permissions=False)
        mock_child = self._make_mock_child()
        with patch("pexpect.spawn", return_value=mock_child) as mock_spawn:
            await session.start()
        args = mock_spawn.call_args[1].get("args", mock_spawn.call_args[0][1] if len(mock_spawn.call_args[0]) > 1 else [])
        assert "--dangerously-skip-permissions" not in args

    def test_max_turn_seconds_capped_to_timeout(self) -> None:
        """max_turn_seconds should never exceed the session timeout."""
        session = PTYSession(timeout=300, max_turn_seconds=1800)
        assert session.max_turn_seconds == 300

    def test_max_turn_seconds_unchanged_when_within_timeout(self) -> None:
        session = PTYSession(timeout=3600, max_turn_seconds=600)
        assert session.max_turn_seconds == 600

    @pytest.mark.asyncio
    async def test_eof_nonzero_exit_marks_error(self) -> None:
        """Non-zero exit code after EOF should set status='error'."""
        session = PTYSession(quiescence_seconds=0.1)

        mock_child = self._make_mock_child(
            output="some output", alive=False, exitstatus=1, signalstatus=None,
        )
        # After output, next read triggers EOF
        import pexpect

        call_count = 0
        original_read = mock_child.read_nonblocking

        def _read_eof(size: int = 4096, timeout: float = 2.0) -> str:
            nonlocal call_count
            call_count += 1
            if call_count == 1:
                return "some output\n"
            raise pexpect.EOF("done")

        mock_child.read_nonblocking = _read_eof

        with patch("pexpect.spawn", return_value=mock_child):
            await session.start()
            result = await session.send_prompt("test")

        assert result.status == "error"
        assert "exited with code 1" in (result.error or "")

    @pytest.mark.asyncio
    async def test_eof_signal_kill_marks_error(self) -> None:
        """Process killed by signal after EOF should set status='error'."""
        session = PTYSession(quiescence_seconds=0.1)

        mock_child = self._make_mock_child(
            output="partial", alive=False, exitstatus=None, signalstatus=9,
        )
        import pexpect

        call_count = 0

        def _read_eof(size: int = 4096, timeout: float = 2.0) -> str:
            nonlocal call_count
            call_count += 1
            if call_count == 1:
                return "partial output\n"
            raise pexpect.EOF("killed")

        mock_child.read_nonblocking = _read_eof

        with patch("pexpect.spawn", return_value=mock_child):
            await session.start()
            result = await session.send_prompt("test")

        assert result.status == "error"
        assert "signal 9" in (result.error or "")

    @pytest.mark.asyncio
    async def test_eof_zero_exit_stays_completed(self) -> None:
        """Zero exit code after EOF should keep status='completed'."""
        session = PTYSession(quiescence_seconds=0.1)

        mock_child = self._make_mock_child(
            output="done", alive=False, exitstatus=0, signalstatus=None,
        )
        import pexpect

        call_count = 0

        def _read_eof(size: int = 4096, timeout: float = 2.0) -> str:
            nonlocal call_count
            call_count += 1
            if call_count == 1:
                return "done\n"
            raise pexpect.EOF("done")

        mock_child.read_nonblocking = _read_eof

        with patch("pexpect.spawn", return_value=mock_child):
            await session.start()
            result = await session.send_prompt("test")

        assert result.status == "completed"
        assert result.error is None


# ---------------------------------------------------------------------------
# Turn boundary detection tests
# ---------------------------------------------------------------------------


class TestTurnBoundaryDetection:
    """Tests for turn boundary detection in PTYSession."""

    def setup_method(self) -> None:
        self.session = PTYSession()

    def test_detects_angle_bracket_prompt(self) -> None:
        text = "I've made the changes.\n\n> "
        assert self.session._detect_turn_boundary(text) is True

    def test_detects_dollar_prompt(self) -> None:
        text = "Done with edits.\n\n$ "
        assert self.session._detect_turn_boundary(text) is True

    def test_detects_claude_prompt(self) -> None:
        text = "Here's what I did.\n\nclaude> "
        assert self.session._detect_turn_boundary(text) is True

    def test_detects_what_would_you_like(self) -> None:
        text = "Changes complete. What would you like to do next?"
        assert self.session._detect_turn_boundary(text) is True

    def test_detects_how_can_i_help(self) -> None:
        text = "How can I help you today?"
        assert self.session._detect_turn_boundary(text) is True

    def test_no_boundary_in_normal_output(self) -> None:
        text = "Running tests...\n42 passed in 3.2s"
        assert self.session._detect_turn_boundary(text) is False

    def test_only_checks_tail(self) -> None:
        # The prompt pattern should only match near the end
        text = (
            "> This was a quoted line at the start\n"
            "Some more output\n"
            "Still working...\n"
            "More analysis happening\n"
            "Continuing...\n"
            "Almost done\n"
            "Running final checks"
        )
        assert self.session._detect_turn_boundary(text) is False

    def test_markdown_blockquote_not_treated_as_prompt(self) -> None:
        """Empty blockquote '>' in last 5 lines should not trigger boundary."""
        text = (
            "Here's the output:\n"
            ">\n"
            "Some follow-up text\n"
            "More analysis"
        )
        assert self.session._detect_turn_boundary(text) is False

    def test_prompt_must_be_last_nonempty_line(self) -> None:
        """'>' must be the very last non-empty line to count as a prompt."""
        text = "Output line 1\n>\nOutput line 2"
        assert self.session._detect_turn_boundary(text) is False
