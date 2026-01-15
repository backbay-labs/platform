"""
Bug Injection System.

Injects realistic bugs into generated codebases for benchmarking.
"""

from __future__ import annotations

import fnmatch
import random
import re
import uuid
from pathlib import Path
from typing import Callable, Literal

import structlog

from cyntra.eval.bench.universes.schema import (
    BugConfig,
    BugType,
    InjectedBug,
)

logger = structlog.get_logger()


# Bug injection functions by type and language
BugInjectorFn = Callable[[str, int], tuple[str, str, str, str]]  # (code, line) -> (buggy, original, desc, hint)


class BugInjector:
    """
    Injects bugs into source code files.

    Each bug type has language-specific injection logic that creates
    realistic bugs while preserving most of the code structure.
    """

    def __init__(self, language: Literal["python", "typescript"] = "python"):
        """
        Initialize bug injector.

        Args:
            language: Target language for bug injection.
        """
        self.language = language
        self.injectors = self._get_injectors()

    def _get_injectors(self) -> dict[BugType, BugInjectorFn]:
        """Get injector functions for the language."""
        if self.language == "python":
            return {
                BugType.NULL_POINTER: self._inject_python_null_pointer,
                BugType.TYPE_MISMATCH: self._inject_python_type_mismatch,
                BugType.MISSING_IMPORT: self._inject_python_missing_import,
                BugType.OFF_BY_ONE: self._inject_python_off_by_one,
                BugType.UNHANDLED_EXCEPTION: self._inject_python_unhandled_exception,
                BugType.INCORRECT_LOGIC: self._inject_python_incorrect_logic,
            }
        elif self.language == "typescript":
            return {
                BugType.NULL_POINTER: self._inject_ts_null_pointer,
                BugType.TYPE_MISMATCH: self._inject_ts_type_mismatch,
                BugType.OFF_BY_ONE: self._inject_ts_off_by_one,
                BugType.INCORRECT_LOGIC: self._inject_ts_incorrect_logic,
            }
        return {}

    def inject(
        self,
        content: str,
        bug_type: BugType,
    ) -> tuple[str, InjectedBug] | None:
        """
        Inject a bug into source code.

        Args:
            content: Source code content.
            bug_type: Type of bug to inject.

        Returns:
            Tuple of (modified_content, bug_record) or None if injection failed.
        """
        injector = self.injectors.get(bug_type)
        if not injector:
            logger.warning("no_injector_for_bug_type", bug_type=bug_type)
            return None

        lines = content.splitlines()
        if not lines:
            return None

        # Try multiple lines to find a suitable injection point
        candidate_lines = list(range(len(lines)))
        random.shuffle(candidate_lines)

        for line_idx in candidate_lines[:20]:  # Try up to 20 lines
            try:
                buggy_line, original_line, description, hint = injector(
                    lines[line_idx],
                    line_idx,
                )

                if buggy_line != original_line:
                    # Success!
                    new_lines = lines.copy()
                    new_lines[line_idx] = buggy_line

                    bug = InjectedBug(
                        id=f"bug-{uuid.uuid4().hex[:8]}",
                        type=bug_type,
                        file="",  # Set by caller
                        line=line_idx + 1,  # 1-indexed
                        original_code=original_line,
                        buggy_code=buggy_line,
                        description=description,
                        hint=hint,
                    )

                    return "\n".join(new_lines), bug

            except Exception as e:
                logger.debug("injection_failed", line=line_idx, error=str(e))
                continue

        return None

    # =========================================================================
    # Python Bug Injectors
    # =========================================================================

    def _inject_python_null_pointer(
        self, line: str, line_idx: int
    ) -> tuple[str, str, str, str]:
        """Inject null pointer bug (access without None check)."""
        # Look for attribute access: obj.attr
        attr_match = re.search(r"(\w+)\.(\w+)", line)
        if attr_match:
            obj = attr_match.group(1)
            attr = attr_match.group(2)

            # Skip common safe patterns
            if obj in ("self", "cls", "os", "sys", "re", "path", "math"):
                pass
            # Bug: Remove None check if present
            elif f"if {obj}" in line or f"{obj} is not None" in line:
                buggy = re.sub(rf"if\s+{obj}\s*(is not None\s*)?:", "", line)
                return (
                    buggy,
                    line,
                    f"Removed None check before accessing {obj}.{attr}",
                    f"Check if {obj} is None before accessing attributes",
                )
            # Bug: Change safe attribute access to potentially unsafe
            elif "= " in line and f"{obj}.{attr}" in line:
                # Introduce potential None by adding None assignment possibility
                buggy = line.rstrip() + "  # May be None\n"
                # Actually modify: set the value to None first
                buggy = f"    {obj} = None  # BUG: set to None\n" + line
                return (
                    buggy,
                    line,
                    f"Variable {obj} may be None when accessing .{attr}",
                    f"Check if {obj} is None before accessing attributes",
                )

        # Look for dictionary access with .get()
        get_match = re.search(r'(\w+)\.get\(["\'](\w+)["\']', line)
        if get_match:
            obj = get_match.group(1)
            key = get_match.group(2)
            # Bug: Change .get() to direct access
            buggy = re.sub(
                rf'{obj}\.get\(["\']({key})["\'](?:,\s*[^)]+)?\)',
                rf'{obj}["\1"]',
                line
            )
            if buggy != line:
                return (
                    buggy,
                    line,
                    f"Changed safe .get() to direct dict access without default",
                    "Use .get() with a default value for optional keys",
                )

        return line, line, "", ""

    def _inject_python_type_mismatch(
        self, line: str, line_idx: int
    ) -> tuple[str, str, str, str]:
        """Inject type mismatch bug."""
        # Look for string concatenation that might need int
        if "+" in line and '"' in line:
            # Bug: Concatenate int without str()
            match = re.search(r'(\w+)\s*\+\s*str\((\w+)\)', line)
            if match:
                buggy = line.replace(f"str({match.group(2)})", match.group(2))
                return (
                    buggy,
                    line,
                    f"Removed str() conversion, causing type error with string concatenation",
                    "Convert numeric values to strings before concatenation",
                )

        # Look for numeric operations
        if any(op in line for op in ["+", "-", "*", "/"]):
            match = re.search(r'int\((\w+)\)', line)
            if match:
                buggy = line.replace(f"int({match.group(1)})", match.group(1))
                return (
                    buggy,
                    line,
                    f"Removed int() conversion, may cause type error",
                    "Ensure numeric operations use proper types",
                )

        return line, line, "", ""

    def _inject_python_missing_import(
        self, line: str, line_idx: int
    ) -> tuple[str, str, str, str]:
        """Inject missing import bug (comment out import)."""
        if line.strip().startswith("import ") or line.strip().startswith("from "):
            buggy = "# " + line  # Comment out the import
            module = line.split()[-1].split(".")[0]
            return (
                buggy,
                line,
                f"Commented out import, causing NameError when using {module}",
                "Check that all required modules are imported",
            )

        return line, line, "", ""

    def _inject_python_off_by_one(
        self, line: str, line_idx: int
    ) -> tuple[str, str, str, str]:
        """Inject off-by-one error."""
        # Look for range(len(x)) calls - common pattern
        range_len_match = re.search(r"range\(len\((\w+)\)\)", line)
        if range_len_match:
            var = range_len_match.group(1)
            buggy = line.replace(f"range(len({var}))", f"range(len({var}) - 1)")
            return (
                buggy,
                line,
                "Off-by-one error: loop iterates one fewer time than intended",
                "Check loop bounds - range() is exclusive of the end value",
            )

        # Look for simple range() calls
        range_match = re.search(r"range\((\w+)\)", line)
        if range_match:
            var = range_match.group(1)
            buggy = line.replace(f"range({var})", f"range({var} - 1)")
            return (
                buggy,
                line,
                "Off-by-one error: loop iterates one fewer time than intended",
                "Check loop bounds - range() is exclusive of the end value",
            )

        # Look for len() - 1 patterns
        len_match = re.search(r"len\((\w+)\)\s*-\s*1", line)
        if len_match:
            var = len_match.group(1)
            buggy = line.replace(f"len({var}) - 1", f"len({var})")
            return (
                buggy,
                line,
                "Off-by-one error: iterates past the last valid index",
                "Remember that list indices are 0-based",
            )

        # Look for [:-1] slice
        if "[:-1]" in line:
            buggy = line.replace("[:-1]", "[:]")
            return (
                buggy,
                line,
                "Off-by-one error: includes element that should be excluded",
                "Check slice boundaries",
            )

        # Look for list index access [i]
        index_match = re.search(r"\[(\w+)\]", line)
        if index_match and "for" not in line and "def" not in line:
            idx = index_match.group(1)
            if idx.isidentifier() and idx not in ("key", "name", "id"):
                buggy = line.replace(f"[{idx}]", f"[{idx} + 1]")
                return (
                    buggy,
                    line,
                    "Off-by-one error: accessing wrong index",
                    "Check array index calculations",
                )

        return line, line, "", ""

    def _inject_python_unhandled_exception(
        self, line: str, line_idx: int
    ) -> tuple[str, str, str, str]:
        """Inject missing exception handling."""
        # Look for try blocks
        if line.strip() == "try:":
            # Can't easily modify, skip
            pass

        # Look for file operations
        if "open(" in line:
            # Remove 'with' to create potential resource leak
            if line.strip().startswith("with "):
                buggy = line.replace("with ", "")
                buggy = buggy.replace(" as ", " = ")
                return (
                    buggy,
                    line,
                    "Resource leak: file opened without context manager",
                    "Use 'with' statement to ensure files are properly closed",
                )

        return line, line, "", ""

    def _inject_python_incorrect_logic(
        self, line: str, line_idx: int
    ) -> tuple[str, str, str, str]:
        """Inject incorrect logic bug."""
        # Flip comparison operators
        if " == " in line:
            buggy = line.replace(" == ", " != ", 1)
            return (
                buggy,
                line,
                "Incorrect comparison: == changed to !=",
                "Check the comparison logic",
            )

        if " != " in line:
            buggy = line.replace(" != ", " == ", 1)
            return (
                buggy,
                line,
                "Incorrect comparison: != changed to ==",
                "Check the comparison logic",
            )

        if " and " in line:
            buggy = line.replace(" and ", " or ", 1)
            return (
                buggy,
                line,
                "Incorrect boolean logic: 'and' changed to 'or'",
                "Check the boolean conditions",
            )

        if " or " in line:
            buggy = line.replace(" or ", " and ", 1)
            return (
                buggy,
                line,
                "Incorrect boolean logic: 'or' changed to 'and'",
                "Check the boolean conditions",
            )

        # Flip > and <
        if " > " in line:
            buggy = line.replace(" > ", " < ", 1)
            return (
                buggy,
                line,
                "Incorrect comparison: > changed to <",
                "Check the comparison direction",
            )

        if " < " in line:
            buggy = line.replace(" < ", " > ", 1)
            return (
                buggy,
                line,
                "Incorrect comparison: < changed to >",
                "Check the comparison direction",
            )

        return line, line, "", ""

    # =========================================================================
    # TypeScript Bug Injectors
    # =========================================================================

    def _inject_ts_null_pointer(
        self, line: str, line_idx: int
    ) -> tuple[str, str, str, str]:
        """Inject null pointer bug in TypeScript."""
        # Remove optional chaining
        if "?." in line:
            buggy = line.replace("?.", ".")
            return (
                buggy,
                line,
                "Removed optional chaining, may cause TypeError on null/undefined",
                "Use optional chaining (?.) for potentially null values",
            )

        # Remove nullish coalescing
        if "??" in line:
            match = re.search(r"(\w+)\s*\?\?\s*\S+", line)
            if match:
                buggy = re.sub(r"\s*\?\?\s*\S+", "", line)
                return (
                    buggy,
                    line,
                    "Removed nullish coalescing, may return undefined",
                    "Use ?? to provide default values for null/undefined",
                )

        return line, line, "", ""

    def _inject_ts_type_mismatch(
        self, line: str, line_idx: int
    ) -> tuple[str, str, str, str]:
        """Inject type mismatch bug in TypeScript."""
        # Change number to string literal
        match = re.search(r":\s*number\s*=\s*(\d+)", line)
        if match:
            num = match.group(1)
            buggy = line.replace(f"= {num}", f'= "{num}"')
            return (
                buggy,
                line,
                "Type mismatch: assigned string to number type",
                "Check that assigned values match the declared type",
            )

        return line, line, "", ""

    def _inject_ts_off_by_one(
        self, line: str, line_idx: int
    ) -> tuple[str, str, str, str]:
        """Inject off-by-one error in TypeScript."""
        # Look for .length - 1
        if ".length - 1" in line:
            buggy = line.replace(".length - 1", ".length")
            return (
                buggy,
                line,
                "Off-by-one error: accessing past array bounds",
                "Array indices are 0-based; last index is length - 1",
            )

        # Look for < in loops
        if "< " in line and ".length" in line:
            buggy = line.replace("< ", "<= ")
            return (
                buggy,
                line,
                "Off-by-one error: loop iterates one extra time",
                "Use < (not <=) when comparing with array length",
            )

        return line, line, "", ""

    def _inject_ts_incorrect_logic(
        self, line: str, line_idx: int
    ) -> tuple[str, str, str, str]:
        """Inject incorrect logic bug in TypeScript."""
        # Flip === to !==
        if " === " in line:
            buggy = line.replace(" === ", " !== ", 1)
            return (
                buggy,
                line,
                "Incorrect comparison: === changed to !==",
                "Check the comparison logic",
            )

        if " !== " in line:
            buggy = line.replace(" !== ", " === ", 1)
            return (
                buggy,
                line,
                "Incorrect comparison: !== changed to ===",
                "Check the comparison logic",
            )

        if " && " in line:
            buggy = line.replace(" && ", " || ", 1)
            return (
                buggy,
                line,
                "Incorrect boolean logic: && changed to ||",
                "Check the boolean conditions",
            )

        if " || " in line:
            buggy = line.replace(" || ", " && ", 1)
            return (
                buggy,
                line,
                "Incorrect boolean logic: || changed to &&",
                "Check the boolean conditions",
            )

        return line, line, "", ""


def inject_bugs(
    workspace: Path,
    config: BugConfig,
    *,
    language: Literal["python", "typescript"] = "python",
) -> list[InjectedBug]:
    """
    Inject bugs into a codebase.

    Args:
        workspace: Root directory of the codebase.
        config: Bug injection configuration.
        language: Programming language.

    Returns:
        List of injected bugs.
    """
    injector = BugInjector(language)
    bugs: list[InjectedBug] = []

    # Determine number of bugs to inject
    num_bugs = random.randint(config.count.min, config.count.max)

    # Get bug type probabilities
    if config.types:
        bug_types = [(t.type, t.probability) for t in config.types]
    else:
        # Default probabilities
        bug_types = [
            (BugType.NULL_POINTER, 0.25),
            (BugType.TYPE_MISMATCH, 0.15),
            (BugType.OFF_BY_ONE, 0.20),
            (BugType.INCORRECT_LOGIC, 0.25),
            (BugType.MISSING_IMPORT, 0.10),
            (BugType.UNHANDLED_EXCEPTION, 0.05),
        ]

    # Find eligible files
    if language == "python":
        pattern = "**/*.py"
    elif language == "typescript":
        pattern = "**/*.ts"
    else:
        pattern = "**/*"

    files = list(workspace.glob(pattern))

    # Filter out excluded files
    if config.exclude_files:
        files = [
            f for f in files
            if not any(fnmatch.fnmatch(str(f), pat) for pat in config.exclude_files)
        ]

    # Filter out test files and config files
    files = [
        f for f in files
        if "test" not in f.name.lower()
        and "__pycache__" not in str(f)
        and ".git" not in str(f)
    ]

    if not files:
        logger.warning("no_files_for_bug_injection")
        return bugs

    # Inject bugs
    injected_files: set[str] = set()
    attempts = 0
    max_attempts = num_bugs * 10

    while len(bugs) < num_bugs and attempts < max_attempts:
        attempts += 1

        # Select bug type based on probabilities
        bug_type = _weighted_choice(bug_types)

        # Select file (avoid injecting multiple bugs in same file)
        available_files = [f for f in files if str(f) not in injected_files]
        if not available_files:
            available_files = files  # Allow multiple bugs per file if needed

        file_path = random.choice(available_files)

        try:
            content = file_path.read_text(encoding="utf-8")
            result = injector.inject(content, bug_type)

            if result:
                new_content, bug = result
                bug.file = str(file_path.relative_to(workspace))

                file_path.write_text(new_content, encoding="utf-8")
                bugs.append(bug)
                injected_files.add(str(file_path))

                logger.debug(
                    "bug_injected",
                    type=bug_type.value,
                    file=bug.file,
                    line=bug.line,
                )

        except Exception as e:
            logger.debug("bug_injection_failed", file=str(file_path), error=str(e))

    logger.info("bugs_injected", count=len(bugs), target=num_bugs)
    return bugs


def _weighted_choice(choices: list[tuple[BugType, float]]) -> BugType:
    """Select a bug type based on weighted probabilities."""
    total = sum(prob for _, prob in choices)
    r = random.uniform(0, total)
    cumulative = 0.0

    for bug_type, prob in choices:
        cumulative += prob
        if r <= cumulative:
            return bug_type

    return choices[0][0]  # Fallback
