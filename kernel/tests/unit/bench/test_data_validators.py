"""Tests for data (SQL/ETL) validators."""

import csv
import json
import sqlite3
import tempfile
from pathlib import Path

import pytest

from cyntra.eval.bench.schema import ValidatorConfig
from cyntra.eval.bench.validators.base import ValidatorContext
from cyntra.eval.bench.validators.data_validators import (
    SQLSyntaxValidator,
    SQLResultValidator,
    DataSchemaValidator,
    DataQualityValidator,
    ETLOutputValidator,
    SQLInjectionValidator,
    DatabaseIntegrityValidator,
    QueryPerformanceValidator,
    compare_datasets,
)


class TestSQLSyntaxValidator:
    """Tests for SQLSyntaxValidator."""

    def test_valid_sql(self):
        """Test validation of valid SQL."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            sql_file = workdir / "query.sql"
            sql_file.write_text("SELECT * FROM users WHERE id = 1;")

            config = ValidatorConfig(name="test", type="custom")
            validator = SQLSyntaxValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert result.passed is True
            assert "syntax valid" in result.message.lower()

    def test_multiple_statements(self):
        """Test validation of multiple SQL statements."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            sql_file = workdir / "query.sql"
            sql_file.write_text("""
                SELECT * FROM users;
                SELECT * FROM orders;
                SELECT COUNT(*) FROM products;
            """)

            config = ValidatorConfig(name="test", type="custom")
            validator = SQLSyntaxValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert result.passed is True
            assert result.details["statement_count"] >= 3

    def test_invalid_sql(self):
        """Test validation of invalid SQL."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            sql_file = workdir / "query.sql"
            sql_file.write_text("SELCT * FORM users;")  # Typos

            config = ValidatorConfig(name="test", type="custom")
            validator = SQLSyntaxValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert result.passed is False
            assert "syntax error" in result.message.lower()

    def test_missing_file(self):
        """Test validation of missing file."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)

            config = ValidatorConfig(name="test", type="custom")
            validator = SQLSyntaxValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert result.passed is False
            assert "not found" in result.message


class TestSQLResultValidator:
    """Tests for SQLResultValidator."""

    def test_correct_results(self):
        """Test query with correct results."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)

            # Create database
            db_path = workdir / "data.db"
            conn = sqlite3.connect(db_path)
            cursor = conn.cursor()
            cursor.execute("CREATE TABLE users (id INTEGER, name TEXT)")
            cursor.execute("INSERT INTO users VALUES (1, 'Alice')")
            cursor.execute("INSERT INTO users VALUES (2, 'Bob')")
            conn.commit()
            conn.close()

            # Create query
            sql_file = workdir / "query.sql"
            sql_file.write_text("SELECT COUNT(*) FROM users")

            config = ValidatorConfig(
                name="test",
                type="custom",
                schema={"database": "data.db", "expected_row_count": 1},
            )
            validator = SQLResultValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert result.passed is True

    def test_wrong_row_count(self):
        """Test query with wrong row count."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)

            # Create database
            db_path = workdir / "data.db"
            conn = sqlite3.connect(db_path)
            cursor = conn.cursor()
            cursor.execute("CREATE TABLE users (id INTEGER)")
            cursor.execute("INSERT INTO users VALUES (1)")
            conn.commit()
            conn.close()

            sql_file = workdir / "query.sql"
            sql_file.write_text("SELECT * FROM users")

            config = ValidatorConfig(
                name="test",
                type="custom",
                schema={"database": "data.db", "expected_row_count": 5},
            )
            validator = SQLResultValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert result.score < 1.0
            assert "Expected 5 rows" in result.message


class TestDataSchemaValidator:
    """Tests for DataSchemaValidator."""

    def test_valid_csv_schema(self):
        """Test validation of CSV with correct schema."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            csv_file = workdir / "output.csv"

            with open(csv_file, "w", newline="") as f:
                writer = csv.writer(f)
                writer.writerow(["id", "name", "age"])
                writer.writerow([1, "Alice", 30])
                writer.writerow([2, "Bob", 25])

            config = ValidatorConfig(
                name="test",
                type="custom",
                schema={
                    "required_columns": ["id", "name", "age"],
                    "column_types": {"id": "integer", "age": "integer"},
                },
            )
            validator = DataSchemaValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert result.passed is True
            assert result.details["row_count"] == 2

    def test_missing_columns(self):
        """Test validation with missing required columns."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            csv_file = workdir / "output.csv"

            with open(csv_file, "w", newline="") as f:
                writer = csv.writer(f)
                writer.writerow(["id", "name"])
                writer.writerow([1, "Alice"])

            config = ValidatorConfig(
                name="test",
                type="custom",
                schema={"required_columns": ["id", "name", "age", "email"]},
            )
            validator = DataSchemaValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert "Missing columns" in result.message

    def test_json_schema(self):
        """Test validation of JSON with schema."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            json_file = workdir / "output.json"

            data = [
                {"id": 1, "name": "Alice"},
                {"id": 2, "name": "Bob"},
            ]
            with open(json_file, "w") as f:
                json.dump(data, f)

            config = ValidatorConfig(
                name="test",
                type="custom",
                path="output.json",
                schema={"required_columns": ["id", "name"]},
            )
            validator = DataSchemaValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert result.passed is True


class TestDataQualityValidator:
    """Tests for DataQualityValidator."""

    def test_good_quality(self):
        """Test data with good quality."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            csv_file = workdir / "output.csv"

            with open(csv_file, "w", newline="") as f:
                writer = csv.writer(f)
                writer.writerow(["id", "name", "value"])
                for i in range(10):
                    writer.writerow([i, f"Item_{i}", i * 10])

            config = ValidatorConfig(
                name="test",
                type="custom",
                schema={
                    "max_null_ratio": 0.1,
                    "max_duplicate_ratio": 0.05,
                    "unique_columns": ["id"],
                },
            )
            validator = DataQualityValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert result.passed is True

    def test_high_null_ratio(self):
        """Test data with high null ratio."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            csv_file = workdir / "output.csv"

            with open(csv_file, "w", newline="") as f:
                writer = csv.writer(f)
                writer.writerow(["id", "name", "value"])
                for i in range(10):
                    # Half the values are null
                    writer.writerow([i, f"Item_{i}", "" if i % 2 == 0 else i * 10])

            config = ValidatorConfig(
                name="test",
                type="custom",
                schema={"max_null_ratio": 0.1},
            )
            validator = DataQualityValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert "null ratio" in result.message.lower()

    def test_duplicates(self):
        """Test data with duplicates."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            csv_file = workdir / "output.csv"

            with open(csv_file, "w", newline="") as f:
                writer = csv.writer(f)
                writer.writerow(["id", "name"])
                # Add duplicates
                writer.writerow([1, "Alice"])
                writer.writerow([1, "Alice"])
                writer.writerow([1, "Alice"])
                writer.writerow([2, "Bob"])

            config = ValidatorConfig(
                name="test",
                type="custom",
                schema={"max_duplicate_ratio": 0.05},
            )
            validator = DataQualityValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert "duplicate" in result.message.lower()

    def test_non_unique_column(self):
        """Test non-unique values in unique column."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            csv_file = workdir / "output.csv"

            with open(csv_file, "w", newline="") as f:
                writer = csv.writer(f)
                writer.writerow(["id", "name"])
                writer.writerow([1, "Alice"])
                writer.writerow([1, "Bob"])  # Duplicate id

            config = ValidatorConfig(
                name="test",
                type="custom",
                schema={"unique_columns": ["id"]},
            )
            validator = DataQualityValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert "non-unique" in result.message.lower()


class TestETLOutputValidator:
    """Tests for ETLOutputValidator."""

    def test_matching_output(self):
        """Test ETL output matching expected."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)

            # Create expected and output files
            expected = workdir / "expected.csv"
            output = workdir / "output.csv"

            data = [["id", "name"], ["1", "Alice"], ["2", "Bob"]]

            for path in [expected, output]:
                with open(path, "w", newline="") as f:
                    writer = csv.writer(f)
                    writer.writerows(data)

            config = ValidatorConfig(
                name="test",
                type="custom",
                schema={"expected_file": "expected.csv"},
            )
            validator = ETLOutputValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert result.passed is True

    def test_row_mismatch(self):
        """Test ETL output with row mismatches."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)

            expected = workdir / "expected.csv"
            output = workdir / "output.csv"

            with open(expected, "w", newline="") as f:
                writer = csv.writer(f)
                writer.writerows([["id", "name"], ["1", "Alice"]])

            with open(output, "w", newline="") as f:
                writer = csv.writer(f)
                writer.writerows([["id", "name"], ["1", "Bob"]])  # Wrong name

            config = ValidatorConfig(
                name="test",
                type="custom",
                schema={"expected_file": "expected.csv"},
            )
            validator = ETLOutputValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert "mismatch" in result.message.lower()

    def test_no_expected_file(self):
        """Test when no expected file, just check output exists."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            output = workdir / "output.csv"

            with open(output, "w", newline="") as f:
                writer = csv.writer(f)
                writer.writerows([["id", "name"], ["1", "Alice"]])

            config = ValidatorConfig(name="test", type="custom")
            validator = ETLOutputValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert result.passed is True


class TestSQLInjectionValidator:
    """Tests for SQLInjectionValidator."""

    def test_safe_code(self):
        """Test code without SQL injection vulnerabilities."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            py_file = workdir / "database.py"
            py_file.write_text("""
import sqlite3

def get_user(db, user_id):
    cursor = db.cursor()
    cursor.execute("SELECT * FROM users WHERE id = ?", (user_id,))
    return cursor.fetchone()
""")

            config = ValidatorConfig(name="test", type="custom")
            validator = SQLInjectionValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert result.passed is True
            assert "No SQL injection" in result.message

    def test_string_concatenation(self):
        """Test code with string concatenation (vulnerable)."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            py_file = workdir / "database.py"
            py_file.write_text("""
import sqlite3

def get_user(db, username):
    cursor = db.cursor()
    query = "SELECT * FROM users WHERE name = '" + username + "'"
    cursor.execute(query)
    return cursor.fetchone()
""")

            config = ValidatorConfig(name="test", type="custom")
            validator = SQLInjectionValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert "injection" in result.message.lower()
            assert result.score < 1.0

    def test_fstring_vulnerable(self):
        """Test code with f-string SQL (vulnerable)."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            py_file = workdir / "database.py"
            py_file.write_text('''
import sqlite3

def get_user(db, user_id):
    cursor = db.cursor()
    query = f"SELECT * FROM users WHERE id = {user_id}"
    cursor.execute(query)
    return cursor.fetchone()
''')

            config = ValidatorConfig(name="test", type="custom")
            validator = SQLInjectionValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert "injection" in result.message.lower()


class TestDatabaseIntegrityValidator:
    """Tests for DatabaseIntegrityValidator."""

    def test_valid_database(self):
        """Test database with good integrity."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            db_path = workdir / "data.db"

            conn = sqlite3.connect(db_path)
            cursor = conn.cursor()
            cursor.execute("CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT)")
            cursor.execute("INSERT INTO users VALUES (1, 'Alice')")
            conn.commit()
            conn.close()

            config = ValidatorConfig(name="test", type="custom")
            validator = DatabaseIntegrityValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert result.passed is True
            assert result.details["integrity_check"] == "ok"

    def test_missing_database(self):
        """Test missing database file."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)

            config = ValidatorConfig(name="test", type="custom")
            validator = DatabaseIntegrityValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert result.passed is False


class TestQueryPerformanceValidator:
    """Tests for QueryPerformanceValidator."""

    def test_fast_query(self):
        """Test a fast query."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)

            # Create database with index
            db_path = workdir / "data.db"
            conn = sqlite3.connect(db_path)
            cursor = conn.cursor()
            cursor.execute("CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT)")
            cursor.execute("CREATE INDEX idx_name ON users(name)")
            for i in range(100):
                cursor.execute("INSERT INTO users VALUES (?, ?)", (i, f"User_{i}"))
            conn.commit()
            conn.close()

            # Simple query
            sql_file = workdir / "query.sql"
            sql_file.write_text("SELECT * FROM users WHERE id = 50")

            config = ValidatorConfig(
                name="test",
                type="custom",
                schema={"database": "data.db", "max_time_ms": 1000},
            )
            validator = QueryPerformanceValidator(config)
            ctx = ValidatorContext(workdir=workdir, scenario_id="test")

            result = validator.validate(ctx)

            assert result.passed is True


class TestCompareDatasets:
    """Tests for compare_datasets function."""

    def test_identical_datasets(self):
        """Test comparing identical datasets."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            file_a = workdir / "a.csv"
            file_b = workdir / "b.csv"

            data = [["id", "name", "value"], ["1", "Alice", "100"], ["2", "Bob", "200"]]

            for path in [file_a, file_b]:
                with open(path, "w", newline="") as f:
                    writer = csv.writer(f)
                    writer.writerows(data)

            result = compare_datasets(file_a, file_b)

            assert result.match_ratio == 1.0
            assert result.value_mismatches == 0

    def test_different_values(self):
        """Test comparing datasets with different values."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            file_a = workdir / "a.csv"
            file_b = workdir / "b.csv"

            with open(file_a, "w", newline="") as f:
                writer = csv.writer(f)
                writer.writerows([["id", "value"], ["1", "100"]])

            with open(file_b, "w", newline="") as f:
                writer = csv.writer(f)
                writer.writerows([["id", "value"], ["1", "200"]])  # Different value

            result = compare_datasets(file_a, file_b)

            assert result.value_mismatches == 1
            assert result.match_ratio < 1.0

    def test_different_row_count(self):
        """Test comparing datasets with different row counts."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            file_a = workdir / "a.csv"
            file_b = workdir / "b.csv"

            with open(file_a, "w", newline="") as f:
                writer = csv.writer(f)
                writer.writerows([["id"], ["1"], ["2"]])

            with open(file_b, "w", newline="") as f:
                writer = csv.writer(f)
                writer.writerows([["id"], ["1"]])

            result = compare_datasets(file_a, file_b)

            assert result.row_diff == 1

    def test_key_column_matching(self):
        """Test comparing with key columns."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            file_a = workdir / "a.csv"
            file_b = workdir / "b.csv"

            with open(file_a, "w", newline="") as f:
                writer = csv.writer(f)
                writer.writerows([["id", "value"], ["1", "100"], ["2", "200"]])

            with open(file_b, "w", newline="") as f:
                writer = csv.writer(f)
                # Same keys but different order
                writer.writerows([["id", "value"], ["2", "200"], ["1", "100"]])

            result = compare_datasets(file_a, file_b, key_columns=["id"])

            assert result.value_mismatches == 0

    def test_missing_file(self):
        """Test comparing when file is missing."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workdir = Path(tmpdir)
            file_a = workdir / "a.csv"

            with open(file_a, "w", newline="") as f:
                writer = csv.writer(f)
                writer.writerows([["id"], ["1"]])

            result = compare_datasets(file_a, workdir / "missing.csv")

            assert result.match_ratio == 0.0
            assert "error" in result.details
