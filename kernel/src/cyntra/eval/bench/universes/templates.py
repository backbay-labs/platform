"""
Built-in Universe Templates.

Provides pre-configured templates for common project types.
"""

from __future__ import annotations

from cyntra.eval.bench.universes.schema import (
    BugConfig,
    BugProbability,
    BugType,
    DirectorySpec,
    EndpointConfig,
    FileSpec,
    FieldType,
    GenerationConfig,
    GitHistoryConfig,
    ModelConfig,
    RangeConfig,
    UniverseTemplate,
)


def python_fastapi_template() -> UniverseTemplate:
    """
    Python FastAPI web application template.

    Generates a realistic FastAPI backend with:
    - SQLAlchemy-style models
    - REST API endpoints
    - Authentication scaffolding
    - Test suite
    """
    return UniverseTemplate(
        id="python-fastapi-webapp",
        name="Python FastAPI Web Application",
        description="A modern Python web API built with FastAPI and SQLAlchemy",
        version="1.0.0",
        language="python",
        framework="fastapi",
        directories=[
            DirectorySpec(path="src", description="Source code"),
            DirectorySpec(path="src/api", description="API routes and handlers"),
            DirectorySpec(path="src/models", description="Data models"),
            DirectorySpec(path="src/services", description="Business logic"),
            DirectorySpec(path="src/utils", description="Utility functions"),
            DirectorySpec(path="tests", description="Test suite"),
            DirectorySpec(path="tests/unit", description="Unit tests"),
            DirectorySpec(path="tests/integration", description="Integration tests"),
        ],
        files=[
            FileSpec(
                path="src/main.py",
                content='''"""
Main application entry point.
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from src.api.routes import router

app = FastAPI(
    title="Generated API",
    description="Auto-generated API for benchmarking",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router, prefix="/api/v1")


@app.get("/health")
async def health_check():
    """Health check endpoint."""
    return {"status": "healthy"}
''',
                description="FastAPI application setup",
            ),
            FileSpec(
                path="src/config.py",
                content='''"""
Application configuration.
"""

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """Application settings."""

    app_name: str = "Generated API"
    debug: bool = False
    database_url: str = "sqlite:///./app.db"
    secret_key: str = "change-me-in-production"

    class Config:
        env_file = ".env"


settings = Settings()
''',
                description="Configuration management",
            ),
            FileSpec(
                path="src/database.py",
                content='''"""
Database connection and session management.
"""

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

from src.config import settings

engine = create_engine(
    settings.database_url,
    connect_args={"check_same_thread": False},
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    """Get database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
''',
                description="Database setup",
            ),
            FileSpec(
                path=".env.example",
                content='''# Application configuration
APP_NAME=Generated API
DEBUG=false
DATABASE_URL=sqlite:///./app.db
SECRET_KEY=your-secret-key-here
''',
                description="Environment variable template",
            ),
            FileSpec(
                path="conftest.py",
                content='''"""
Pytest configuration and fixtures.
"""

import pytest
from fastapi.testclient import TestClient

from src.main import app


@pytest.fixture
def client():
    """Create test client."""
    return TestClient(app)


@pytest.fixture
def auth_headers():
    """Create authenticated headers."""
    return {"Authorization": "Bearer test-token"}
''',
                description="Test fixtures",
            ),
        ],
        generation=GenerationConfig(
            endpoints=EndpointConfig(
                count=RangeConfig(min=8, max=20),
                types=["get", "post", "put", "delete"],
                include_auth=True,
                include_validation=True,
            ),
            models=ModelConfig(
                count=RangeConfig(min=4, max=10),
                fields_per_model=RangeConfig(min=4, max=12),
                field_types=[
                    FieldType.STRING,
                    FieldType.INT,
                    FieldType.FLOAT,
                    FieldType.BOOL,
                    FieldType.DATETIME,
                    FieldType.OPTIONAL_STRING,
                    FieldType.LIST_STRING,
                ],
                include_relationships=True,
            ),
            bugs=BugConfig(
                count=RangeConfig(min=3, max=8),
                types=[
                    BugProbability(type=BugType.NULL_POINTER, probability=0.3),
                    BugProbability(type=BugType.TYPE_MISMATCH, probability=0.2),
                    BugProbability(type=BugType.OFF_BY_ONE, probability=0.2),
                    BugProbability(type=BugType.UNHANDLED_EXCEPTION, probability=0.15),
                    BugProbability(type=BugType.INCORRECT_LOGIC, probability=0.15),
                ],
                exclude_files=["conftest.py", "__init__.py"],
            ),
            git_history=GitHistoryConfig(
                commits=RangeConfig(min=30, max=80),
                authors=RangeConfig(min=2, max=4),
                branch_probability=0.2,
                include_merge_commits=True,
                date_range_days=60,
            ),
            include_tests=True,
            include_ci=True,
            include_docker=False,
            include_docs=True,
        ),
        dependencies={
            "fastapi": ">=0.100.0",
            "uvicorn": ">=0.23.0",
            "sqlalchemy": ">=2.0.0",
            "pydantic": ">=2.0.0",
            "pydantic-settings": ">=2.0.0",
        },
        dev_dependencies={
            "pytest": ">=7.0.0",
            "pytest-asyncio": ">=0.21.0",
            "httpx": ">=0.24.0",
            "mypy": ">=1.0.0",
            "ruff": ">=0.1.0",
        },
    )


def typescript_express_template() -> UniverseTemplate:
    """
    TypeScript Express web application template.

    Generates a Node.js/Express backend with:
    - TypeScript interfaces
    - REST API routes
    - Middleware structure
    - Jest test suite
    """
    return UniverseTemplate(
        id="typescript-express-webapp",
        name="TypeScript Express Web Application",
        description="A Node.js web API built with Express and TypeScript",
        version="1.0.0",
        language="typescript",
        framework="express",
        directories=[
            DirectorySpec(path="src", description="Source code"),
            DirectorySpec(path="src/api", description="API routes"),
            DirectorySpec(path="src/models", description="Data models"),
            DirectorySpec(path="src/middleware", description="Express middleware"),
            DirectorySpec(path="src/services", description="Business logic"),
            DirectorySpec(path="src/utils", description="Utility functions"),
            DirectorySpec(path="tests", description="Test suite"),
        ],
        files=[
            FileSpec(
                path="src/index.ts",
                content='''/**
 * Application entry point.
 */

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import routes from './api/routes';
import { errorHandler } from './middleware/errorHandler';
import { requestLogger } from './middleware/requestLogger';

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(requestLogger);

// Routes
app.use('/api/v1', routes);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'healthy' });
});

// Error handling
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

export default app;
''',
                description="Express application setup",
            ),
            FileSpec(
                path="src/config.ts",
                content='''/**
 * Application configuration.
 */

export const config = {
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  jwtSecret: process.env.JWT_SECRET || 'change-me',
  databaseUrl: process.env.DATABASE_URL || 'postgresql://localhost:5432/app',
};

export default config;
''',
                description="Configuration management",
            ),
            FileSpec(
                path="src/middleware/errorHandler.ts",
                content='''/**
 * Global error handler middleware.
 */

import { Request, Response, NextFunction } from 'express';

export interface AppError extends Error {
  statusCode?: number;
  isOperational?: boolean;
}

export function errorHandler(
  err: AppError,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal Server Error';

  console.error(`[Error] ${statusCode}: ${message}`);

  res.status(statusCode).json({
    error: {
      message,
      statusCode,
    },
  });
}
''',
                description="Error handling middleware",
            ),
            FileSpec(
                path="src/middleware/requestLogger.ts",
                content='''/**
 * Request logging middleware.
 */

import { Request, Response, NextFunction } from 'express';

export function requestLogger(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const start = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - start;
    console.log(`${req.method} ${req.path} ${res.statusCode} - ${duration}ms`);
  });

  next();
}
''',
                description="Request logging middleware",
            ),
            FileSpec(
                path=".env.example",
                content='''# Application configuration
PORT=3000
NODE_ENV=development
JWT_SECRET=your-secret-key
DATABASE_URL=postgresql://localhost:5432/app
''',
                description="Environment variable template",
            ),
            FileSpec(
                path="jest.config.js",
                content='''/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/*.d.ts',
  ],
};
''',
                description="Jest configuration",
            ),
        ],
        generation=GenerationConfig(
            endpoints=EndpointConfig(
                count=RangeConfig(min=8, max=20),
                types=["get", "post", "put", "delete"],
                include_auth=True,
                include_validation=True,
            ),
            models=ModelConfig(
                count=RangeConfig(min=4, max=10),
                fields_per_model=RangeConfig(min=4, max=12),
                field_types=[
                    FieldType.STRING,
                    FieldType.INT,
                    FieldType.FLOAT,
                    FieldType.BOOL,
                    FieldType.DATETIME,
                    FieldType.OPTIONAL_STRING,
                    FieldType.LIST_STRING,
                ],
                include_relationships=True,
            ),
            bugs=BugConfig(
                count=RangeConfig(min=3, max=8),
                types=[
                    BugProbability(type=BugType.NULL_POINTER, probability=0.3),
                    BugProbability(type=BugType.TYPE_MISMATCH, probability=0.25),
                    BugProbability(type=BugType.OFF_BY_ONE, probability=0.2),
                    BugProbability(type=BugType.UNHANDLED_EXCEPTION, probability=0.15),
                    BugProbability(type=BugType.INCORRECT_LOGIC, probability=0.1),
                ],
                exclude_files=["jest.config.js", "*.d.ts"],
            ),
            git_history=GitHistoryConfig(
                commits=RangeConfig(min=30, max=80),
                authors=RangeConfig(min=2, max=4),
                branch_probability=0.25,
                include_merge_commits=True,
                date_range_days=60,
            ),
            include_tests=True,
            include_ci=True,
            include_docker=False,
            include_docs=True,
        ),
        dependencies={
            "express": "^4.18.0",
            "cors": "^2.8.5",
            "helmet": "^7.0.0",
            "dotenv": "^16.0.0",
        },
        dev_dependencies={
            "typescript": "^5.0.0",
            "@types/node": "^20.0.0",
            "@types/express": "^4.17.0",
            "@types/cors": "^2.8.0",
            "jest": "^29.0.0",
            "ts-jest": "^29.0.0",
            "@types/jest": "^29.0.0",
            "supertest": "^6.0.0",
            "@types/supertest": "^2.0.0",
        },
    )


def python_cli_template() -> UniverseTemplate:
    """
    Python CLI application template.

    Generates a command-line tool with:
    - Click-based commands
    - Configuration management
    - Logging setup
    - Test suite
    """
    return UniverseTemplate(
        id="python-cli-app",
        name="Python CLI Application",
        description="A command-line tool built with Click and rich output",
        version="1.0.0",
        language="python",
        framework="click",
        directories=[
            DirectorySpec(path="src", description="Source code"),
            DirectorySpec(path="src/commands", description="CLI commands"),
            DirectorySpec(path="src/core", description="Core business logic"),
            DirectorySpec(path="src/utils", description="Utility functions"),
            DirectorySpec(path="tests", description="Test suite"),
        ],
        files=[
            FileSpec(
                path="src/__main__.py",
                content='''"""
CLI entry point.
"""

from src.cli import cli

if __name__ == "__main__":
    cli()
''',
                description="Main entry point",
            ),
            FileSpec(
                path="src/cli.py",
                content='''"""
Main CLI definition.
"""

import click
from rich.console import Console

from src.commands import process, config, analyze

console = Console()


@click.group()
@click.version_option(version="0.1.0")
@click.option("--verbose", "-v", is_flag=True, help="Enable verbose output")
@click.pass_context
def cli(ctx: click.Context, verbose: bool) -> None:
    """Generated CLI tool for benchmarking."""
    ctx.ensure_object(dict)
    ctx.obj["verbose"] = verbose
    ctx.obj["console"] = console


cli.add_command(process.process_cmd)
cli.add_command(config.config_cmd)
cli.add_command(analyze.analyze_cmd)


@cli.command("status")
@click.pass_context
def status(ctx: click.Context) -> None:
    """Show current status."""
    console = ctx.obj["console"]
    console.print("[green]Status: Ready[/green]")
''',
                description="CLI command group",
            ),
            FileSpec(
                path="src/commands/__init__.py",
                content='"""CLI commands package."""\n',
                description="Commands package init",
            ),
            FileSpec(
                path="src/commands/process.py",
                content='''"""
Process command implementation.
"""

import click
from rich.console import Console
from rich.progress import Progress


@click.command("process")
@click.argument("input_path", type=click.Path(exists=True))
@click.option("--output", "-o", type=click.Path(), help="Output path")
@click.option("--format", "-f", type=click.Choice(["json", "yaml", "csv"]), default="json")
@click.pass_context
def process_cmd(ctx: click.Context, input_path: str, output: str, format: str) -> None:
    """Process input file and generate output."""
    console: Console = ctx.obj["console"]
    verbose = ctx.obj["verbose"]

    if verbose:
        console.print(f"Processing: {input_path}")

    with Progress() as progress:
        task = progress.add_task("Processing...", total=100)

        # TODO: Implement processing logic
        for i in range(100):
            progress.update(task, advance=1)

    console.print(f"[green]Done![/green] Output: {output or 'stdout'}")
''',
                description="Process command",
            ),
            FileSpec(
                path="src/commands/config.py",
                content='''"""
Config command implementation.
"""

import click
from rich.console import Console
from rich.table import Table


@click.group("config")
@click.pass_context
def config_cmd(ctx: click.Context) -> None:
    """Manage configuration."""
    pass


@config_cmd.command("show")
@click.pass_context
def config_show(ctx: click.Context) -> None:
    """Show current configuration."""
    console: Console = ctx.obj["console"]

    table = Table(title="Configuration")
    table.add_column("Key", style="cyan")
    table.add_column("Value", style="green")

    table.add_row("debug", "false")
    table.add_row("output_format", "json")
    table.add_row("log_level", "info")

    console.print(table)


@config_cmd.command("set")
@click.argument("key")
@click.argument("value")
@click.pass_context
def config_set(ctx: click.Context, key: str, value: str) -> None:
    """Set a configuration value."""
    console: Console = ctx.obj["console"]
    console.print(f"Set {key} = {value}")
''',
                description="Config command",
            ),
            FileSpec(
                path="src/commands/analyze.py",
                content='''"""
Analyze command implementation.
"""

import click
from rich.console import Console
from rich.panel import Panel


@click.command("analyze")
@click.argument("target", type=click.Path(exists=True))
@click.option("--deep", is_flag=True, help="Enable deep analysis")
@click.pass_context
def analyze_cmd(ctx: click.Context, target: str, deep: bool) -> None:
    """Analyze target file or directory."""
    console: Console = ctx.obj["console"]
    verbose = ctx.obj["verbose"]

    mode = "deep" if deep else "quick"

    if verbose:
        console.print(f"Analyzing {target} in {mode} mode")

    # TODO: Implement analysis
    results = {
        "files_scanned": 42,
        "issues_found": 3,
        "score": 85,
    }

    panel = Panel(
        f"Files: {results['files_scanned']}\\n"
        f"Issues: {results['issues_found']}\\n"
        f"Score: {results['score']}/100",
        title="Analysis Results",
    )
    console.print(panel)
''',
                description="Analyze command",
            ),
            FileSpec(
                path="src/core/__init__.py",
                content='"""Core business logic package."""\n',
                description="Core package init",
            ),
            FileSpec(
                path="conftest.py",
                content='''"""
Pytest configuration and fixtures.
"""

import pytest
from click.testing import CliRunner

from src.cli import cli


@pytest.fixture
def runner():
    """Create CLI test runner."""
    return CliRunner()


@pytest.fixture
def invoke(runner):
    """Helper to invoke CLI commands."""
    def _invoke(*args, **kwargs):
        return runner.invoke(cli, args, **kwargs)
    return _invoke
''',
                description="Test fixtures",
            ),
        ],
        generation=GenerationConfig(
            endpoints=EndpointConfig(
                count=RangeConfig(min=0, max=0),  # No endpoints for CLI
                types=[],
                include_auth=False,
                include_validation=False,
            ),
            models=ModelConfig(
                count=RangeConfig(min=2, max=5),
                fields_per_model=RangeConfig(min=3, max=8),
                field_types=[
                    FieldType.STRING,
                    FieldType.INT,
                    FieldType.BOOL,
                    FieldType.OPTIONAL_STRING,
                    FieldType.LIST_STRING,
                ],
                include_relationships=False,
            ),
            bugs=BugConfig(
                count=RangeConfig(min=2, max=5),
                types=[
                    BugProbability(type=BugType.NULL_POINTER, probability=0.25),
                    BugProbability(type=BugType.TYPE_MISMATCH, probability=0.25),
                    BugProbability(type=BugType.OFF_BY_ONE, probability=0.2),
                    BugProbability(type=BugType.UNHANDLED_EXCEPTION, probability=0.2),
                    BugProbability(type=BugType.INCORRECT_LOGIC, probability=0.1),
                ],
                exclude_files=["conftest.py", "__init__.py"],
            ),
            git_history=GitHistoryConfig(
                commits=RangeConfig(min=20, max=50),
                authors=RangeConfig(min=1, max=3),
                branch_probability=0.15,
                include_merge_commits=True,
                date_range_days=45,
            ),
            include_tests=True,
            include_ci=True,
            include_docker=False,
            include_docs=True,
        ),
        dependencies={
            "click": ">=8.0.0",
            "rich": ">=13.0.0",
            "pyyaml": ">=6.0.0",
        },
        dev_dependencies={
            "pytest": ">=7.0.0",
            "pytest-cov": ">=4.0.0",
            "mypy": ">=1.0.0",
            "ruff": ">=0.1.0",
        },
    )


# Registry of built-in templates
BUILTIN_TEMPLATES = {
    "python-fastapi-webapp": python_fastapi_template,
    "typescript-express-webapp": typescript_express_template,
    "python-cli-app": python_cli_template,
}


def get_template(template_id: str) -> UniverseTemplate:
    """
    Get a built-in template by ID.

    Args:
        template_id: Template identifier.

    Returns:
        UniverseTemplate instance.

    Raises:
        KeyError: If template not found.
    """
    if template_id not in BUILTIN_TEMPLATES:
        available = ", ".join(BUILTIN_TEMPLATES.keys())
        raise KeyError(f"Template '{template_id}' not found. Available: {available}")

    return BUILTIN_TEMPLATES[template_id]()


def list_templates() -> list[str]:
    """List available template IDs."""
    return list(BUILTIN_TEMPLATES.keys())
