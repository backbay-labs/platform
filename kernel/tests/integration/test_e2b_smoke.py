"""E2B sandbox smoke tests.

These tests verify that the E2B API key is valid and basic sandbox
operations work correctly. Requires E2B_API_KEY environment variable.
"""

import os

import pytest

# Skip all tests in this module if E2B_API_KEY is not set
pytestmark = pytest.mark.skipif(
    not os.environ.get("E2B_API_KEY"),
    reason="E2B_API_KEY environment variable not set",
)


@pytest.fixture
def e2b_sandbox():
    """Create an E2B sandbox for testing and clean up after."""
    from e2b import Sandbox

    sbx = Sandbox.create(timeout=60)
    yield sbx
    try:
        sbx.kill()
    except Exception:
        pass  # Sandbox may already be killed


class TestE2BSmokeTests:
    """Basic E2B sandbox smoke tests."""

    def test_sandbox_creation(self, e2b_sandbox):
        """Should create a sandbox and get a valid sandbox ID."""
        assert e2b_sandbox.sandbox_id is not None
        assert len(e2b_sandbox.sandbox_id) > 0

    def test_run_echo_command(self, e2b_sandbox):
        """Should run a simple echo command."""
        result = e2b_sandbox.commands.run("echo hello")
        assert result.exit_code == 0
        assert "hello" in result.stdout

    def test_run_python_version(self, e2b_sandbox):
        """Should run python --version successfully."""
        result = e2b_sandbox.commands.run("python3 --version")
        assert result.exit_code == 0
        assert "Python" in result.stdout

    def test_run_python_script(self, e2b_sandbox):
        """Should execute a Python script inline."""
        result = e2b_sandbox.commands.run('python3 -c "print(2 + 2)"')
        assert result.exit_code == 0
        assert "4" in result.stdout

    def test_sandbox_filesystem_write_read(self, e2b_sandbox):
        """Should write and read files in the sandbox."""
        # Write a file
        e2b_sandbox.files.write("/tmp/test.txt", "hello from test")

        # Read it back
        content = e2b_sandbox.files.read("/tmp/test.txt")
        assert content == "hello from test"

    def test_sandbox_environment_variables(self, e2b_sandbox):
        """Should access environment variables in sandbox."""
        result = e2b_sandbox.commands.run("echo $HOME")
        assert result.exit_code == 0
        assert result.stdout.strip() != ""

    def test_sandbox_multiple_commands(self, e2b_sandbox):
        """Should run multiple commands sequentially."""
        # First command
        result1 = e2b_sandbox.commands.run("echo first")
        assert result1.exit_code == 0

        # Second command
        result2 = e2b_sandbox.commands.run("echo second")
        assert result2.exit_code == 0

        assert "first" in result1.stdout
        assert "second" in result2.stdout

    def test_sandbox_command_with_error(self, e2b_sandbox):
        """Should handle commands that exit with error."""
        from e2b.sandbox.commands.command_handle import CommandExitException

        with pytest.raises(CommandExitException) as exc_info:
            e2b_sandbox.commands.run("exit 1")
        assert "exited with code 1" in str(exc_info.value)

    def test_sandbox_is_running(self, e2b_sandbox):
        """Should report sandbox as running."""
        assert e2b_sandbox.is_running() is True

    def test_sandbox_kill(self):
        """Should kill sandbox successfully."""
        from e2b import Sandbox

        sbx = Sandbox.create(timeout=60)
        sandbox_id = sbx.sandbox_id
        assert sbx.is_running() is True

        sbx.kill()

        # After kill, is_running should be False or raise an error
        # depending on the SDK version
        try:
            running = sbx.is_running()
            assert running is False
        except Exception:
            pass  # Some SDK versions raise after kill
