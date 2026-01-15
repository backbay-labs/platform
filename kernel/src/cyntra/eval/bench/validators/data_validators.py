"""
Data (SQL/ETL) Validators.

Validators for data pipeline, SQL, and data quality scenarios.
"""

from __future__ import annotations

import csv
import hashlib
import json
import re
import sqlite3
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import structlog

from cyntra.eval.bench.schema import ValidatorConfig, ValidatorResult
from cyntra.eval.bench.validators.base import Validator, ValidatorContext

logger = structlog.get_logger()


class SQLSyntaxValidator(Validator):
    """Validates SQL syntax is correct."""

    def validate(self, ctx: ValidatorContext) -> ValidatorResult:
        sql_file = ctx.workdir / (self.config.path or "query.sql")

        if not sql_file.exists():
            return self._failure(message=f"SQL file not found: {sql_file}")

        sql_content = sql_file.read_text()

        # Try to parse with SQLite (basic syntax check)
        try:
            conn = sqlite3.connect(":memory:")
            cursor = conn.cursor()

            # Try to explain the query (validates syntax without executing)
            # Wrap in EXPLAIN to check syntax
            for statement in self._split_statements(sql_content):
                statement = statement.strip()
                if not statement:
                    continue

                try:
                    # For SELECT/INSERT/UPDATE/DELETE, use EXPLAIN
                    if statement.upper().startswith(("SELECT", "INSERT", "UPDATE", "DELETE")):
                        cursor.execute(f"EXPLAIN {statement}")
                    else:
                        # For DDL, just prepare
                        cursor.execute(statement)
                except sqlite3.OperationalError as e:
                    # Some errors are expected for missing tables
                    if "no such table" not in str(e).lower():
                        raise

            conn.close()

            return self._success(
                message="SQL syntax valid",
                details={"statement_count": len(self._split_statements(sql_content))},
            )

        except sqlite3.Error as e:
            return self._failure(
                message=f"SQL syntax error: {e}",
                details={"sql_preview": sql_content[:200]},
                error=str(e),
            )

    def _split_statements(self, sql: str) -> list[str]:
        """Split SQL into individual statements."""
        # Simple split on semicolons (doesn't handle all edge cases)
        statements = []
        current = []

        for line in sql.splitlines():
            # Skip comments
            line = re.sub(r"--.*$", "", line)
            current.append(line)

            if ";" in line:
                statements.append("\n".join(current))
                current = []

        if current:
            statements.append("\n".join(current))

        return [s.strip() for s in statements if s.strip()]


class SQLResultValidator(Validator):
    """Validates SQL query produces expected results."""

    def validate(self, ctx: ValidatorContext) -> ValidatorResult:
        sql_file = ctx.workdir / (self.config.path or "query.sql")
        db_file = ctx.workdir / (self.config.schema.get("database", "data.db") if self.config.schema else "data.db")

        if not sql_file.exists():
            return self._failure(message=f"SQL file not found: {sql_file}")

        if not db_file.exists():
            return self._failure(message=f"Database not found: {db_file}")

        sql_content = sql_file.read_text()
        expected = self.config.schema.get("expected_result") if self.config.schema else None
        expected_count = self.config.schema.get("expected_row_count") if self.config.schema else None
        expected_columns = self.config.schema.get("expected_columns") if self.config.schema else None

        try:
            conn = sqlite3.connect(db_file)
            cursor = conn.cursor()

            # Execute the query
            cursor.execute(sql_content)
            results = cursor.fetchall()
            columns = [desc[0] for desc in cursor.description] if cursor.description else []

            conn.close()

            details: dict[str, Any] = {
                "row_count": len(results),
                "columns": columns,
            }

            score = 1.0
            issues = []

            # Check row count
            if expected_count is not None:
                if len(results) != expected_count:
                    score -= 0.3
                    issues.append(f"Expected {expected_count} rows, got {len(results)}")

            # Check columns
            if expected_columns is not None:
                if set(columns) != set(expected_columns):
                    score -= 0.3
                    issues.append(f"Column mismatch: expected {expected_columns}, got {columns}")

            # Check exact result match
            if expected is not None:
                if results != expected:
                    score -= 0.4
                    issues.append("Result data mismatch")
                    details["expected_preview"] = str(expected)[:200]
                    details["actual_preview"] = str(results)[:200]

            score = max(0.0, score)
            passed = score >= 0.8

            return ValidatorResult(
                validator_name=self.name,
                passed=passed,
                score=score,
                message="; ".join(issues) if issues else "Query results valid",
                details=details,
            )

        except sqlite3.Error as e:
            return self._failure(
                message=f"Query execution failed: {e}",
                error=str(e),
            )


class DataSchemaValidator(Validator):
    """Validates data matches expected schema."""

    def validate(self, ctx: ValidatorContext) -> ValidatorResult:
        data_file = ctx.workdir / (self.config.path or "output.csv")

        if not data_file.exists():
            return self._failure(message=f"Data file not found: {data_file}")

        expected_schema = self.config.schema or {}
        required_columns = expected_schema.get("required_columns", [])
        column_types = expected_schema.get("column_types", {})

        try:
            # Detect file format
            if data_file.suffix == ".csv":
                data, columns = self._read_csv(data_file)
            elif data_file.suffix == ".json":
                data, columns = self._read_json(data_file)
            else:
                return self._failure(message=f"Unsupported format: {data_file.suffix}")

            details: dict[str, Any] = {
                "row_count": len(data),
                "columns": columns,
            }

            score = 1.0
            issues = []

            # Check required columns
            missing_columns = set(required_columns) - set(columns)
            if missing_columns:
                score -= 0.2 * len(missing_columns)
                issues.append(f"Missing columns: {missing_columns}")

            # Check column types (sample first few rows)
            for col, expected_type in column_types.items():
                if col not in columns:
                    continue

                col_idx = columns.index(col)
                type_errors = 0

                for row in data[:100]:  # Sample first 100 rows
                    if col_idx < len(row):
                        if not self._check_type(row[col_idx], expected_type):
                            type_errors += 1

                if type_errors > 0:
                    score -= 0.1
                    issues.append(f"Type errors in {col}: {type_errors}")

            score = max(0.0, score)
            passed = score >= 0.8

            return ValidatorResult(
                validator_name=self.name,
                passed=passed,
                score=score,
                message="; ".join(issues) if issues else "Schema valid",
                details=details,
            )

        except Exception as e:
            return self._failure(message=f"Schema validation failed: {e}", error=str(e))

    def _read_csv(self, path: Path) -> tuple[list[list[Any]], list[str]]:
        """Read CSV file."""
        with open(path, newline="") as f:
            reader = csv.reader(f)
            rows = list(reader)
            if not rows:
                return [], []
            return rows[1:], rows[0]

    def _read_json(self, path: Path) -> tuple[list[list[Any]], list[str]]:
        """Read JSON file (expects array of objects)."""
        with open(path) as f:
            data = json.load(f)

        if not data:
            return [], []

        if isinstance(data, list) and isinstance(data[0], dict):
            columns = list(data[0].keys())
            rows = [[row.get(col) for col in columns] for row in data]
            return rows, columns

        return [], []

    def _check_type(self, value: Any, expected_type: str) -> bool:
        """Check if value matches expected type."""
        if value is None or value == "":
            return True  # Allow nulls

        if expected_type == "integer":
            try:
                int(value)
                return True
            except (ValueError, TypeError):
                return False

        if expected_type == "float":
            try:
                float(value)
                return True
            except (ValueError, TypeError):
                return False

        if expected_type == "string":
            return isinstance(value, str)

        if expected_type == "boolean":
            return str(value).lower() in ("true", "false", "1", "0")

        return True


class DataQualityValidator(Validator):
    """Validates data quality metrics."""

    def validate(self, ctx: ValidatorContext) -> ValidatorResult:
        data_file = ctx.workdir / (self.config.path or "output.csv")

        if not data_file.exists():
            return self._failure(message=f"Data file not found: {data_file}")

        quality_config = self.config.schema or {}
        max_null_ratio = quality_config.get("max_null_ratio", 0.1)
        max_duplicate_ratio = quality_config.get("max_duplicate_ratio", 0.05)
        unique_columns = quality_config.get("unique_columns", [])

        try:
            with open(data_file, newline="") as f:
                reader = csv.reader(f)
                rows = list(reader)

            if len(rows) < 2:
                return self._failure(message="Data file is empty or has no data rows")

            columns = rows[0]
            data = rows[1:]
            row_count = len(data)

            details: dict[str, Any] = {
                "row_count": row_count,
                "column_count": len(columns),
            }

            score = 1.0
            issues = []

            # Check null ratio per column
            null_ratios = {}
            for col_idx, col in enumerate(columns):
                null_count = sum(
                    1 for row in data
                    if col_idx >= len(row) or row[col_idx] in (None, "", "null", "NULL")
                )
                null_ratio = null_count / row_count if row_count > 0 else 0
                null_ratios[col] = round(null_ratio, 3)

                if null_ratio > max_null_ratio:
                    score -= 0.1
                    issues.append(f"High null ratio in {col}: {null_ratio:.1%}")

            details["null_ratios"] = null_ratios

            # Check duplicates
            row_hashes = [hashlib.md5(",".join(row).encode()).hexdigest() for row in data]
            unique_hashes = set(row_hashes)
            duplicate_ratio = 1 - (len(unique_hashes) / len(row_hashes)) if row_hashes else 0

            details["duplicate_ratio"] = round(duplicate_ratio, 3)

            if duplicate_ratio > max_duplicate_ratio:
                score -= 0.2
                issues.append(f"High duplicate ratio: {duplicate_ratio:.1%}")

            # Check unique columns
            for unique_col in unique_columns:
                if unique_col not in columns:
                    continue

                col_idx = columns.index(unique_col)
                col_values = [row[col_idx] for row in data if col_idx < len(row)]

                if len(col_values) != len(set(col_values)):
                    score -= 0.2
                    issues.append(f"Column {unique_col} has non-unique values")

            score = max(0.0, score)
            passed = score >= 0.8

            return ValidatorResult(
                validator_name=self.name,
                passed=passed,
                score=score,
                message="; ".join(issues) if issues else "Data quality OK",
                details=details,
            )

        except Exception as e:
            return self._failure(message=f"Quality check failed: {e}", error=str(e))


class ETLOutputValidator(Validator):
    """Validates ETL pipeline output matches expected."""

    def validate(self, ctx: ValidatorContext) -> ValidatorResult:
        output_file = ctx.workdir / (self.config.path or "output.csv")
        expected_file = ctx.workdir / (self.config.schema.get("expected_file", "expected.csv") if self.config.schema else "expected.csv")

        if not output_file.exists():
            return self._failure(message=f"Output file not found: {output_file}")

        if not expected_file.exists():
            # If no expected file, just check output exists and has data
            try:
                with open(output_file) as f:
                    reader = csv.reader(f)
                    rows = list(reader)

                if len(rows) < 2:
                    return self._failure(message="Output file is empty")

                return self._success(
                    message=f"Output has {len(rows) - 1} rows",
                    details={"row_count": len(rows) - 1},
                )
            except Exception as e:
                return self._failure(message=f"Failed to read output: {e}")

        try:
            # Compare output to expected
            with open(output_file) as f:
                output_rows = list(csv.reader(f))

            with open(expected_file) as f:
                expected_rows = list(csv.reader(f))

            details: dict[str, Any] = {
                "output_rows": len(output_rows),
                "expected_rows": len(expected_rows),
            }

            score = 1.0
            issues = []

            # Check row count
            if len(output_rows) != len(expected_rows):
                row_diff = abs(len(output_rows) - len(expected_rows))
                score -= min(0.5, row_diff / max(len(expected_rows), 1))
                issues.append(f"Row count mismatch: {len(output_rows)} vs {len(expected_rows)}")

            # Check headers
            if output_rows and expected_rows:
                if output_rows[0] != expected_rows[0]:
                    score -= 0.2
                    issues.append("Header mismatch")

            # Check data (sample comparison)
            mismatches = 0
            for i, (out_row, exp_row) in enumerate(zip(output_rows[1:], expected_rows[1:])):
                if out_row != exp_row:
                    mismatches += 1

            if mismatches > 0:
                mismatch_ratio = mismatches / max(len(expected_rows) - 1, 1)
                score -= mismatch_ratio * 0.5
                issues.append(f"{mismatches} row mismatches")

            details["mismatches"] = mismatches

            score = max(0.0, score)
            passed = score >= 0.9

            return ValidatorResult(
                validator_name=self.name,
                passed=passed,
                score=score,
                message="; ".join(issues) if issues else "ETL output matches expected",
                details=details,
            )

        except Exception as e:
            return self._failure(message=f"Comparison failed: {e}", error=str(e))


class SQLInjectionValidator(Validator):
    """Validates SQL code is safe from injection vulnerabilities."""

    DANGEROUS_PATTERNS = [
        r"['\"]\s*\+\s*\w+",  # String concatenation
        r"f['\"].*\{.*\}.*['\"]",  # f-strings with variables
        r"\.format\s*\(",  # .format() calls
        r"%s",  # Printf-style formatting
        r"\$\{",  # Template literals
        r"EXEC\s*\(",  # Dynamic SQL
        r"EXECUTE\s+IMMEDIATE",
    ]

    SAFE_PATTERNS = [
        r"\?\s*,?",  # Parameterized placeholders
        r":\w+",  # Named parameters
        r"@\w+",  # SQL Server parameters
    ]

    def validate(self, ctx: ValidatorContext) -> ValidatorResult:
        # Check all Python/SQL files in workdir
        py_files = list(ctx.workdir.rglob("*.py"))
        sql_files = list(ctx.workdir.rglob("*.sql"))

        details: dict[str, Any] = {
            "files_checked": len(py_files) + len(sql_files),
            "issues": [],
        }

        score = 1.0
        issues = []

        for py_file in py_files:
            file_issues = self._check_python_file(py_file)
            if file_issues:
                issues.extend(file_issues)
                details["issues"].extend([
                    {"file": str(py_file.name), "issue": i}
                    for i in file_issues
                ])

        # Penalize for issues found
        score -= 0.2 * len(issues)
        score = max(0.0, score)

        passed = score >= 0.8

        return ValidatorResult(
            validator_name=self.name,
            passed=passed,
            score=score,
            message=f"{len(issues)} potential SQL injection issues" if issues else "No SQL injection vulnerabilities detected",
            details=details,
        )

    def _check_python_file(self, path: Path) -> list[str]:
        """Check Python file for SQL injection patterns."""
        issues = []

        try:
            content = path.read_text()

            # Look for SQL query construction
            if "execute" in content.lower() or "cursor" in content.lower():
                for pattern in self.DANGEROUS_PATTERNS:
                    matches = re.findall(pattern, content)
                    if matches:
                        issues.append(f"Dangerous pattern found: {pattern[:30]}...")

        except Exception:
            pass

        return issues


class DatabaseIntegrityValidator(Validator):
    """Validates database integrity constraints."""

    def validate(self, ctx: ValidatorContext) -> ValidatorResult:
        db_file = ctx.workdir / (self.config.path or "data.db")

        if not db_file.exists():
            return self._failure(message=f"Database not found: {db_file}")

        try:
            conn = sqlite3.connect(db_file)
            cursor = conn.cursor()

            # Run integrity check
            cursor.execute("PRAGMA integrity_check")
            integrity_result = cursor.fetchone()[0]

            # Check foreign keys
            cursor.execute("PRAGMA foreign_key_check")
            fk_violations = cursor.fetchall()

            # Get table info
            cursor.execute("SELECT name FROM sqlite_master WHERE type='table'")
            tables = [row[0] for row in cursor.fetchall()]

            conn.close()

            details: dict[str, Any] = {
                "tables": tables,
                "integrity_check": integrity_result,
                "fk_violations": len(fk_violations),
            }

            score = 1.0
            issues = []

            if integrity_result != "ok":
                score -= 0.5
                issues.append(f"Integrity check failed: {integrity_result}")

            if fk_violations:
                score -= 0.1 * min(len(fk_violations), 5)
                issues.append(f"{len(fk_violations)} foreign key violations")

            score = max(0.0, score)
            passed = score >= 0.9

            return ValidatorResult(
                validator_name=self.name,
                passed=passed,
                score=score,
                message="; ".join(issues) if issues else "Database integrity OK",
                details=details,
            )

        except sqlite3.Error as e:
            return self._failure(message=f"Integrity check failed: {e}", error=str(e))


class QueryPerformanceValidator(Validator):
    """Validates SQL query performance."""

    def validate(self, ctx: ValidatorContext) -> ValidatorResult:
        sql_file = ctx.workdir / (self.config.path or "query.sql")
        db_file = ctx.workdir / (self.config.schema.get("database", "data.db") if self.config.schema else "data.db")

        if not sql_file.exists():
            return self._failure(message=f"SQL file not found: {sql_file}")

        if not db_file.exists():
            return self._failure(message=f"Database not found: {db_file}")

        sql_content = sql_file.read_text()
        max_time_ms = self.config.schema.get("max_time_ms", 1000) if self.config.schema else 1000

        try:
            conn = sqlite3.connect(db_file)
            cursor = conn.cursor()

            # Get query plan
            cursor.execute(f"EXPLAIN QUERY PLAN {sql_content}")
            query_plan = cursor.fetchall()

            # Execute and time
            import time
            start = time.perf_counter()
            cursor.execute(sql_content)
            _ = cursor.fetchall()
            elapsed_ms = (time.perf_counter() - start) * 1000

            conn.close()

            details: dict[str, Any] = {
                "execution_time_ms": round(elapsed_ms, 2),
                "max_time_ms": max_time_ms,
                "query_plan": [str(row) for row in query_plan[:10]],
            }

            # Check for table scans (performance issue)
            plan_str = str(query_plan).upper()
            has_scan = "SCAN" in plan_str and "INDEX" not in plan_str

            score = 1.0
            issues = []

            if elapsed_ms > max_time_ms:
                score -= min(0.5, (elapsed_ms - max_time_ms) / max_time_ms)
                issues.append(f"Query too slow: {elapsed_ms:.0f}ms > {max_time_ms}ms")

            if has_scan:
                score -= 0.2
                issues.append("Full table scan detected")
                details["has_table_scan"] = True

            score = max(0.0, score)
            passed = score >= 0.8

            return ValidatorResult(
                validator_name=self.name,
                passed=passed,
                score=score,
                message="; ".join(issues) if issues else f"Query executed in {elapsed_ms:.0f}ms",
                details=details,
            )

        except sqlite3.Error as e:
            return self._failure(message=f"Query failed: {e}", error=str(e))


@dataclass
class DataComparisonResult:
    """Result of comparing two datasets."""

    match_ratio: float
    row_diff: int
    column_diff: int
    value_mismatches: int
    details: dict[str, Any]


def compare_datasets(
    actual: Path,
    expected: Path,
    key_columns: list[str] | None = None,
) -> DataComparisonResult:
    """
    Compare two CSV datasets.

    Args:
        actual: Actual output path.
        expected: Expected output path.
        key_columns: Columns to use as keys for row matching.

    Returns:
        Comparison result.
    """
    details: dict[str, Any] = {}

    try:
        with open(actual, newline="") as f:
            actual_rows = list(csv.DictReader(f))

        with open(expected, newline="") as f:
            expected_rows = list(csv.DictReader(f))

        details["actual_count"] = len(actual_rows)
        details["expected_count"] = len(expected_rows)

        # Column comparison
        actual_cols = set(actual_rows[0].keys()) if actual_rows else set()
        expected_cols = set(expected_rows[0].keys()) if expected_rows else set()
        column_diff = len(actual_cols.symmetric_difference(expected_cols))

        # Row comparison
        if key_columns:
            # Match by key
            actual_keyed = {
                tuple(row[k] for k in key_columns): row
                for row in actual_rows
            }
            expected_keyed = {
                tuple(row[k] for k in key_columns): row
                for row in expected_rows
            }

            matched = 0
            mismatches = 0

            for key, exp_row in expected_keyed.items():
                if key in actual_keyed:
                    matched += 1
                    if actual_keyed[key] != exp_row:
                        mismatches += 1

            row_diff = len(expected_keyed) - matched
        else:
            # Simple row-by-row comparison
            row_diff = abs(len(actual_rows) - len(expected_rows))
            mismatches = sum(
                1 for a, e in zip(actual_rows, expected_rows)
                if a != e
            )

        match_ratio = 1.0 - (mismatches / max(len(expected_rows), 1))

        return DataComparisonResult(
            match_ratio=match_ratio,
            row_diff=row_diff,
            column_diff=column_diff,
            value_mismatches=mismatches,
            details=details,
        )

    except Exception as e:
        return DataComparisonResult(
            match_ratio=0.0,
            row_diff=0,
            column_diff=0,
            value_mismatches=0,
            details={"error": str(e)},
        )
