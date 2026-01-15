"""
Universe Generator.

Generates synthetic codebases from templates for benchmarking.
"""

from __future__ import annotations

import random
import subprocess
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

import structlog

from cyntra.eval.bench.universes.schema import (
    BugConfig,
    FieldType,
    GeneratedEndpoint,
    GeneratedModel,
    GitHistoryConfig,
    InjectedBug,
    ModelFieldConfig,
    Universe,
    UniverseTemplate,
)

logger = structlog.get_logger()


# Name generators for realistic code
NOUNS = [
    "user", "account", "order", "product", "item", "cart", "payment",
    "invoice", "customer", "address", "category", "tag", "review",
    "comment", "message", "notification", "session", "token", "role",
    "permission", "setting", "config", "log", "event", "task", "job",
]

VERBS = ["get", "create", "update", "delete", "list", "search", "validate", "process"]

ADJECTIVES = ["active", "pending", "completed", "archived", "draft", "published"]


def random_name(prefix: str = "") -> str:
    """Generate a random name."""
    noun = random.choice(NOUNS)
    if prefix:
        return f"{prefix}_{noun}"
    return noun


def random_model_name() -> str:
    """Generate a random model name (PascalCase)."""
    noun = random.choice(NOUNS)
    adjective = random.choice(ADJECTIVES) if random.random() < 0.3 else ""
    if adjective:
        return f"{adjective.title()}{noun.title()}"
    return noun.title()


def random_field_name() -> str:
    """Generate a random field name (snake_case)."""
    base_names = [
        "name", "title", "description", "value", "amount", "count",
        "status", "type", "category", "email", "phone", "url",
        "created_at", "updated_at", "is_active", "is_deleted",
        "priority", "level", "score", "rating", "notes", "metadata",
    ]
    return random.choice(base_names)


class UniverseGenerator:
    """
    Generates synthetic codebases from templates.

    Supports:
    - Directory structure creation
    - File generation from templates
    - Model and endpoint generation
    - Bug injection
    - Git history generation
    """

    def __init__(self, template: UniverseTemplate, seed: int | None = None):
        """
        Initialize generator.

        Args:
            template: Universe template to generate from.
            seed: Random seed for reproducibility.
        """
        self.template = template
        self.seed = seed if seed is not None else random.randint(0, 2**32 - 1)
        random.seed(self.seed)

        # Generation state
        self.models: list[GeneratedModel] = []
        self.endpoints: list[GeneratedEndpoint] = []
        self.bugs: list[InjectedBug] = []

    def generate(self, workspace: Path) -> Universe:
        """
        Generate a universe in the specified workspace.

        Args:
            workspace: Directory to generate the universe in.

        Returns:
            Generated Universe with metadata.
        """
        logger.info(
            "generating_universe",
            template=self.template.id,
            seed=self.seed,
            workspace=str(workspace),
        )

        workspace.mkdir(parents=True, exist_ok=True)

        # 1. Create directory structure
        self._create_directories(workspace)

        # 2. Generate models
        self.models = self._generate_models(workspace)

        # 3. Generate endpoints
        self.endpoints = self._generate_endpoints(workspace)

        # 4. Generate static files
        self._generate_static_files(workspace)

        # 5. Generate config files
        self._generate_config_files(workspace)

        # 6. Generate tests if configured
        if self.template.generation.include_tests:
            self._generate_tests(workspace)

        # 7. Inject bugs
        if self.template.generation.bugs.count.max > 0:
            self.bugs = self._inject_bugs(workspace)

        # 8. Initialize git and generate history
        commit_count = self._generate_git_history(workspace)

        # Calculate statistics
        file_count, line_count = self._count_files_and_lines(workspace)

        universe = Universe(
            id=f"universe-{uuid.uuid4().hex[:8]}",
            template_id=self.template.id,
            seed=self.seed,
            workspace=workspace,
            injected_bugs=self.bugs,
            generated_models=self.models,
            generated_endpoints=self.endpoints,
            file_count=file_count,
            line_count=line_count,
            commit_count=commit_count,
            metadata={
                "language": self.template.language,
                "framework": self.template.framework,
            },
        )

        logger.info(
            "universe_generated",
            universe_id=universe.id,
            files=file_count,
            lines=line_count,
            bugs=len(self.bugs),
        )

        return universe

    def _create_directories(self, workspace: Path) -> None:
        """Create directory structure."""
        for dir_spec in self.template.directories:
            dir_path = workspace / dir_spec.path
            dir_path.mkdir(parents=True, exist_ok=True)

    def _generate_models(self, workspace: Path) -> list[GeneratedModel]:
        """Generate data models."""
        models: list[GeneratedModel] = []
        config = self.template.generation.models

        num_models = random.randint(config.count.min, config.count.max)

        for _ in range(num_models):
            model = self._generate_single_model(workspace, config)
            models.append(model)

        # Wire up relationships if enabled
        if config.include_relationships and len(models) > 1:
            self._add_relationships(workspace, models)

        return models

    def _generate_single_model(self, workspace: Path, config: Any) -> GeneratedModel:
        """Generate a single model."""
        name = random_model_name()
        # Ensure unique name
        while any(m.name == name for m in self.models):
            name = random_model_name()

        num_fields = random.randint(
            config.fields_per_model.min,
            config.fields_per_model.max,
        )

        fields: list[ModelFieldConfig] = []
        used_names: set[str] = set()

        # Always add id field
        fields.append(ModelFieldConfig(name="id", type=FieldType.INT))
        used_names.add("id")

        for _ in range(num_fields - 1):
            field_name = random_field_name()
            # Ensure unique
            while field_name in used_names:
                field_name = random_field_name()
            used_names.add(field_name)

            field_type = random.choice(config.field_types)
            optional = random.random() < 0.2

            fields.append(ModelFieldConfig(
                name=field_name,
                type=field_type,
                optional=optional,
            ))

        # Generate the model file
        file_path = self._get_model_file_path(workspace, name)
        self._write_model_file(file_path, name, fields)

        return GeneratedModel(name=name, file=str(file_path.relative_to(workspace)), fields=fields)

    def _get_model_file_path(self, workspace: Path, model_name: str) -> Path:
        """Get the file path for a model."""
        if self.template.language == "python":
            return workspace / "src" / "models" / f"{model_name.lower()}.py"
        elif self.template.language == "typescript":
            return workspace / "src" / "models" / f"{model_name}.ts"
        else:
            return workspace / "src" / "models" / f"{model_name.lower()}.py"

    def _write_model_file(self, path: Path, name: str, fields: list[ModelFieldConfig]) -> None:
        """Write a model file."""
        path.parent.mkdir(parents=True, exist_ok=True)

        if self.template.language == "python":
            content = self._generate_python_model(name, fields)
        elif self.template.language == "typescript":
            content = self._generate_typescript_model(name, fields)
        else:
            content = self._generate_python_model(name, fields)

        path.write_text(content, encoding="utf-8")

    def _generate_python_model(self, name: str, fields: list[ModelFieldConfig]) -> str:
        """Generate a Python model (dataclass or Pydantic)."""
        lines = [
            '"""',
            f"{name} model.",
            '"""',
            "",
            "from dataclasses import dataclass, field",
            "from datetime import datetime",
            "from typing import Optional",
            "",
            "",
            "@dataclass",
            f"class {name}:",
            f'    """{name} entity."""',
            "",
        ]

        for f in fields:
            type_str = self._python_type_str(f.type)
            if f.optional:
                type_str = f"Optional[{type_str}]"
                lines.append(f"    {f.name}: {type_str} = None")
            else:
                lines.append(f"    {f.name}: {type_str}")

        lines.append("")
        return "\n".join(lines)

    def _python_type_str(self, field_type: FieldType) -> str:
        """Convert FieldType to Python type string."""
        mapping = {
            FieldType.STRING: "str",
            FieldType.INT: "int",
            FieldType.FLOAT: "float",
            FieldType.BOOL: "bool",
            FieldType.DATETIME: "datetime",
            FieldType.OPTIONAL_STRING: "Optional[str]",
            FieldType.OPTIONAL_INT: "Optional[int]",
            FieldType.LIST_STRING: "list[str]",
            FieldType.LIST_INT: "list[int]",
            FieldType.UUID: "str",
        }
        return mapping.get(field_type, "str")

    def _generate_typescript_model(self, name: str, fields: list[ModelFieldConfig]) -> str:
        """Generate a TypeScript model (interface)."""
        lines = [
            "/**",
            f" * {name} model.",
            " */",
            "",
            f"export interface {name} {{",
        ]

        for f in fields:
            type_str = self._typescript_type_str(f.type)
            optional_mark = "?" if f.optional else ""
            lines.append(f"  {f.name}{optional_mark}: {type_str};")

        lines.append("}")
        lines.append("")
        return "\n".join(lines)

    def _typescript_type_str(self, field_type: FieldType) -> str:
        """Convert FieldType to TypeScript type string."""
        mapping = {
            FieldType.STRING: "string",
            FieldType.INT: "number",
            FieldType.FLOAT: "number",
            FieldType.BOOL: "boolean",
            FieldType.DATETIME: "Date",
            FieldType.OPTIONAL_STRING: "string | null",
            FieldType.OPTIONAL_INT: "number | null",
            FieldType.LIST_STRING: "string[]",
            FieldType.LIST_INT: "number[]",
            FieldType.UUID: "string",
        }
        return mapping.get(field_type, "string")

    def _add_relationships(self, workspace: Path, models: list[GeneratedModel]) -> None:
        """Add foreign key relationships between models."""
        # Simple approach: each model after first has 30% chance of FK to earlier model
        for i, model in enumerate(models[1:], start=1):
            if random.random() < 0.3:
                target = random.choice(models[:i])
                fk_field = ModelFieldConfig(
                    name=f"{target.name.lower()}_id",
                    type=FieldType.INT,
                    optional=random.random() < 0.3,
                )
                model.fields.append(fk_field)

                # Rewrite the model file
                file_path = workspace / model.file
                self._write_model_file(file_path, model.name, model.fields)

    def _generate_endpoints(self, workspace: Path) -> list[GeneratedEndpoint]:
        """Generate API endpoints."""
        endpoints: list[GeneratedEndpoint] = []
        config = self.template.generation.endpoints

        num_endpoints = random.randint(config.count.min, config.count.max)

        # Generate endpoints for each model
        for model in self.models:
            # CRUD endpoints
            for method in ["get", "post", "put", "delete"]:
                if method in config.types:
                    endpoint = self._generate_endpoint(workspace, model, method)
                    endpoints.append(endpoint)

        # Add some standalone endpoints
        remaining = num_endpoints - len(endpoints)
        for _ in range(max(0, remaining)):
            method = random.choice(config.types)
            endpoint = self._generate_endpoint(workspace, None, method)
            endpoints.append(endpoint)

        # Write routes file
        self._write_routes_file(workspace, endpoints)

        return endpoints

    def _generate_endpoint(
        self,
        workspace: Path,
        model: GeneratedModel | None,
        method: str,
    ) -> GeneratedEndpoint:
        """Generate a single endpoint."""
        if model:
            resource = model.name.lower()
            path = f"/{resource}s"
            if method in ["get", "put", "delete"]:
                path += "/{id}"
            handler = f"{method}_{resource}"
        else:
            resource = random_name()
            path = f"/{resource}"
            handler = f"{method}_{resource}"

        return GeneratedEndpoint(
            method=method.upper(),
            path=path,
            file="src/api/routes.py" if self.template.language == "python" else "src/api/routes.ts",
            handler=handler,
            model=model.name if model else None,
        )

    def _write_routes_file(self, workspace: Path, endpoints: list[GeneratedEndpoint]) -> None:
        """Write the routes file."""
        if self.template.language == "python":
            content = self._generate_python_routes(endpoints)
            path = workspace / "src" / "api" / "routes.py"
        else:
            content = self._generate_typescript_routes(endpoints)
            path = workspace / "src" / "api" / "routes.ts"

        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")

    def _generate_python_routes(self, endpoints: list[GeneratedEndpoint]) -> str:
        """Generate Python (FastAPI) routes."""
        lines = [
            '"""API routes."""',
            "",
            "from fastapi import APIRouter, HTTPException",
            "from typing import Optional",
            "",
            "router = APIRouter()",
            "",
        ]

        for endpoint in endpoints:
            method = endpoint.method.lower()
            path = endpoint.path.replace("{id}", "{item_id}")
            handler = endpoint.handler

            lines.append(f'@router.{method}("{path}")')
            if "{item_id}" in path:
                lines.append(f"async def {handler}(item_id: int):")
            else:
                lines.append(f"async def {handler}():")
            lines.append(f'    """Handle {method.upper()} {endpoint.path}."""')
            lines.append("    # TODO: Implement")
            lines.append("    return {}")
            lines.append("")

        return "\n".join(lines)

    def _generate_typescript_routes(self, endpoints: list[GeneratedEndpoint]) -> str:
        """Generate TypeScript (Express) routes."""
        lines = [
            "/**",
            " * API routes.",
            " */",
            "",
            "import { Router, Request, Response } from 'express';",
            "",
            "const router = Router();",
            "",
        ]

        for endpoint in endpoints:
            method = endpoint.method.lower()
            path = endpoint.path
            handler = endpoint.handler

            lines.append(f"router.{method}('{path}', async (req: Request, res: Response) => {{")
            lines.append(f"  // {handler}")
            lines.append("  // TODO: Implement")
            lines.append("  res.json({});")
            lines.append("});")
            lines.append("")

        lines.append("export default router;")
        lines.append("")
        return "\n".join(lines)

    def _generate_static_files(self, workspace: Path) -> None:
        """Generate static template files."""
        for file_spec in self.template.files:
            file_path = workspace / file_spec.path
            file_path.parent.mkdir(parents=True, exist_ok=True)

            if file_spec.content:
                file_path.write_text(file_spec.content, encoding="utf-8")
            elif file_spec.template:
                # TODO: Implement Jinja2 template rendering
                pass

    def _generate_config_files(self, workspace: Path) -> None:
        """Generate configuration files."""
        if self.template.language == "python":
            self._generate_python_config(workspace)
        elif self.template.language == "typescript":
            self._generate_typescript_config(workspace)

    def _generate_python_config(self, workspace: Path) -> None:
        """Generate Python project config files."""
        # pyproject.toml
        deps = self.template.dependencies or {"fastapi": ">=0.100.0", "uvicorn": ">=0.23.0"}
        dev_deps = self.template.dev_dependencies or {"pytest": ">=7.0.0", "mypy": ">=1.0.0"}

        pyproject = f'''[project]
name = "{self.template.id}"
version = "0.1.0"
description = "{self.template.description}"
requires-python = ">=3.11"
dependencies = [
'''
        for pkg, ver in deps.items():
            pyproject += f'    "{pkg}{ver}",\n'
        pyproject += ''']

[project.optional-dependencies]
dev = [
'''
        for pkg, ver in dev_deps.items():
            pyproject += f'    "{pkg}{ver}",\n'
        pyproject += ''']

[build-system]
requires = ["setuptools>=61.0"]
build-backend = "setuptools.build_meta"
'''
        (workspace / "pyproject.toml").write_text(pyproject, encoding="utf-8")

        # src/__init__.py - ensure directories exist first
        src_dir = workspace / "src"
        src_dir.mkdir(parents=True, exist_ok=True)
        (src_dir / "__init__.py").write_text("", encoding="utf-8")

        models_dir = src_dir / "models"
        models_dir.mkdir(parents=True, exist_ok=True)
        (models_dir / "__init__.py").write_text("", encoding="utf-8")

        api_dir = src_dir / "api"
        api_dir.mkdir(parents=True, exist_ok=True)
        (api_dir / "__init__.py").write_text("", encoding="utf-8")

    def _generate_typescript_config(self, workspace: Path) -> None:
        """Generate TypeScript project config files."""
        # package.json
        deps = self.template.dependencies or {"express": "^4.18.0", "typescript": "^5.0.0"}
        dev_deps = self.template.dev_dependencies or {"@types/node": "^20.0.0", "jest": "^29.0.0"}

        package_json = {
            "name": self.template.id,
            "version": "0.1.0",
            "description": self.template.description,
            "main": "dist/index.js",
            "scripts": {
                "build": "tsc",
                "test": "jest",
                "start": "node dist/index.js",
            },
            "dependencies": deps,
            "devDependencies": dev_deps,
        }

        import json
        (workspace / "package.json").write_text(
            json.dumps(package_json, indent=2),
            encoding="utf-8",
        )

        # tsconfig.json
        tsconfig = {
            "compilerOptions": {
                "target": "ES2022",
                "module": "commonjs",
                "outDir": "./dist",
                "rootDir": "./src",
                "strict": True,
                "esModuleInterop": True,
            },
            "include": ["src/**/*"],
            "exclude": ["node_modules"],
        }
        (workspace / "tsconfig.json").write_text(
            json.dumps(tsconfig, indent=2),
            encoding="utf-8",
        )

    def _generate_tests(self, workspace: Path) -> None:
        """Generate test files."""
        if self.template.language == "python":
            self._generate_python_tests(workspace)
        elif self.template.language == "typescript":
            self._generate_typescript_tests(workspace)

    def _generate_python_tests(self, workspace: Path) -> None:
        """Generate Python test files."""
        tests_dir = workspace / "tests"
        tests_dir.mkdir(exist_ok=True)
        (tests_dir / "__init__.py").write_text("", encoding="utf-8")

        # Generate test for each model
        for model in self.models:
            test_file = tests_dir / f"test_{model.name.lower()}.py"
            test_content = f'''"""Tests for {model.name}."""

import pytest
from src.models.{model.name.lower()} import {model.name}


class Test{model.name}:
    """Tests for {model.name} model."""

    def test_create(self):
        """Test creating a {model.name}."""
        instance = {model.name}(id=1)
        assert instance.id == 1

    def test_fields(self):
        """Test {model.name} fields."""
        instance = {model.name}(id=1)
        assert hasattr(instance, "id")
'''
            test_file.write_text(test_content, encoding="utf-8")

    def _generate_typescript_tests(self, workspace: Path) -> None:
        """Generate TypeScript test files."""
        tests_dir = workspace / "tests"
        tests_dir.mkdir(exist_ok=True)

        for model in self.models:
            test_file = tests_dir / f"{model.name}.test.ts"
            test_content = f'''/**
 * Tests for {model.name}.
 */

import {{ {model.name} }} from '../src/models/{model.name}';

describe('{model.name}', () => {{
  it('should have required fields', () => {{
    const instance: {model.name} = {{ id: 1 }};
    expect(instance.id).toBe(1);
  }});
}});
'''
            test_file.write_text(test_content, encoding="utf-8")

    def _inject_bugs(self, workspace: Path) -> list[InjectedBug]:
        """Inject bugs into the codebase."""
        from cyntra.eval.bench.universes.bugs import inject_bugs

        return inject_bugs(
            workspace,
            self.template.generation.bugs,
            language=self.template.language,
        )

    def _generate_git_history(self, workspace: Path) -> int:
        """Initialize git and generate commit history."""
        from cyntra.eval.bench.universes.git_history import generate_git_history

        config = self.template.generation.git_history

        return generate_git_history(workspace, config, seed=self.seed)

    def _count_files_and_lines(self, workspace: Path) -> tuple[int, int]:
        """Count files and lines in the workspace."""
        file_count = 0
        line_count = 0

        for file_path in workspace.rglob("*"):
            if file_path.is_file() and not str(file_path).startswith(str(workspace / ".git")):
                file_count += 1
                try:
                    line_count += len(file_path.read_text(encoding="utf-8").splitlines())
                except Exception:
                    pass

        return file_count, line_count


def generate_universe(
    template: UniverseTemplate,
    workspace: Path,
    seed: int | None = None,
) -> Universe:
    """
    Convenience function to generate a universe.

    Args:
        template: Universe template.
        workspace: Directory to generate in.
        seed: Random seed for reproducibility.

    Returns:
        Generated Universe.
    """
    generator = UniverseGenerator(template, seed)
    return generator.generate(workspace)
