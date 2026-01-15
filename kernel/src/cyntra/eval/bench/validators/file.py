"""
File validators - check file existence and contents.
"""

from __future__ import annotations

import re
import time
from pathlib import Path

from cyntra.eval.bench.schema import ValidatorConfig, ValidatorResult
from cyntra.eval.bench.validators.base import Validator, ValidatorContext


class FileExistsValidator(Validator):
    """
    Validator that checks if a file exists.

    Configuration:
        path: Relative path to the file (from workdir)
    """

    def validate(self, ctx: ValidatorContext) -> ValidatorResult:
        """Check if the file exists."""
        if not self.config.path:
            return self._failure(
                message="No path specified",
                error="Missing 'path' in validator config",
            )

        start_time = time.perf_counter()
        file_path = ctx.workdir / self.config.path
        duration_ms = int((time.perf_counter() - start_time) * 1000)

        details = {
            "path": self.config.path,
            "full_path": str(file_path),
            "exists": file_path.exists(),
        }

        if file_path.exists():
            if file_path.is_file():
                details["is_file"] = True
                details["size_bytes"] = file_path.stat().st_size
                return self._success(
                    message=f"File exists: {self.config.path}",
                    details=details,
                    duration_ms=duration_ms,
                )
            elif file_path.is_dir():
                details["is_file"] = False
                details["is_dir"] = True
                return self._failure(
                    message=f"Path is a directory, not a file: {self.config.path}",
                    details=details,
                    duration_ms=duration_ms,
                )

        return self._failure(
            message=f"File does not exist: {self.config.path}",
            details=details,
            duration_ms=duration_ms,
        )


class FileContainsValidator(Validator):
    """
    Validator that checks if a file contains a pattern.

    Configuration:
        path: Relative path to the file (from workdir)
        pattern: Regex pattern to search for
    """

    def validate(self, ctx: ValidatorContext) -> ValidatorResult:
        """Check if the file contains the pattern."""
        if not self.config.path:
            return self._failure(
                message="No path specified",
                error="Missing 'path' in validator config",
            )

        if not self.config.pattern:
            return self._failure(
                message="No pattern specified",
                error="Missing 'pattern' in validator config",
            )

        start_time = time.perf_counter()
        file_path = ctx.workdir / self.config.path

        details = {
            "path": self.config.path,
            "pattern": self.config.pattern,
            "full_path": str(file_path),
        }

        if not file_path.exists():
            duration_ms = int((time.perf_counter() - start_time) * 1000)
            return self._failure(
                message=f"File does not exist: {self.config.path}",
                details=details,
                duration_ms=duration_ms,
            )

        try:
            content = file_path.read_text(encoding="utf-8", errors="replace")
            duration_ms = int((time.perf_counter() - start_time) * 1000)

            # Compile and search for pattern
            regex = re.compile(self.config.pattern, re.MULTILINE)
            matches = regex.findall(content)

            details["file_size_bytes"] = len(content)
            details["match_count"] = len(matches)

            if matches:
                # Include first few matches for debugging
                details["first_matches"] = matches[:5]
                return self._success(
                    message=f"Pattern found {len(matches)} time(s) in {self.config.path}",
                    details=details,
                    duration_ms=duration_ms,
                )
            else:
                return self._failure(
                    message=f"Pattern not found in {self.config.path}",
                    details=details,
                    duration_ms=duration_ms,
                )

        except re.error as e:
            duration_ms = int((time.perf_counter() - start_time) * 1000)
            return self._failure(
                message=f"Invalid regex pattern: {e}",
                details=details,
                duration_ms=duration_ms,
                error=str(e),
            )

        except Exception as e:
            duration_ms = int((time.perf_counter() - start_time) * 1000)
            return self._failure(
                message=f"Error reading file: {e}",
                details=details,
                duration_ms=duration_ms,
                error=str(e),
            )
