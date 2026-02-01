"""
Command validator - runs shell commands and checks exit codes.
"""

from __future__ import annotations

import shlex
import subprocess
import time

from cyntra.eval.bench.schema import ValidatorConfig, ValidatorResult
from cyntra.eval.bench.validators.base import Validator, ValidatorContext


class CommandValidator(Validator):
    """
    Validator that runs a shell command and checks the exit code.

    Configuration:
        command: The shell command to run
        timeout_seconds: Maximum time to wait (default: 60)
        expected_exit_code: Exit code that indicates success (default: 0)
    """

    def validate(self, ctx: ValidatorContext) -> ValidatorResult:
        """Run the command and check exit code."""
        if not self.config.command:
            return self._failure(
                message="No command specified",
                error="Missing 'command' in validator config",
            )

        start_time = time.perf_counter()

        try:
            # Run command in the workdir
            result = subprocess.run(
                self.config.command,
                shell=True,
                cwd=ctx.workdir,
                capture_output=True,
                text=True,
                timeout=self.config.timeout_seconds,
                env={**ctx.env} if ctx.env else None,
            )

            duration_ms = int((time.perf_counter() - start_time) * 1000)
            exit_code = result.returncode
            expected = self.config.expected_exit_code

            details = {
                "command": self.config.command,
                "exit_code": exit_code,
                "expected_exit_code": expected,
                "stdout": result.stdout[:5000] if result.stdout else "",
                "stderr": result.stderr[:5000] if result.stderr else "",
            }

            if exit_code == expected:
                return self._success(
                    score=1.0,
                    message=f"Command exited with code {exit_code} (expected {expected})",
                    details=details,
                    duration_ms=duration_ms,
                )
            else:
                # Partial credit based on how close the exit code is
                # (useful for gradual improvement signals)
                score = 0.0
                return self._failure(
                    score=score,
                    message=f"Command exited with code {exit_code} (expected {expected})",
                    details=details,
                    duration_ms=duration_ms,
                )

        except subprocess.TimeoutExpired as e:
            duration_ms = int((time.perf_counter() - start_time) * 1000)
            return self._failure(
                message=f"Command timed out after {self.config.timeout_seconds}s",
                details={
                    "command": self.config.command,
                    "timeout_seconds": self.config.timeout_seconds,
                },
                duration_ms=duration_ms,
                error=str(e),
            )

        except Exception as e:
            duration_ms = int((time.perf_counter() - start_time) * 1000)
            return self._failure(
                message=f"Command execution failed: {e}",
                details={"command": self.config.command},
                duration_ms=duration_ms,
                error=str(e),
            )
