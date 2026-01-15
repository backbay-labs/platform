"""Tests for universe generation module."""

import tempfile
from pathlib import Path

import pytest

from cyntra.eval.bench.universes import (
    UniverseTemplate,
    DirectorySpec,
    FileSpec,
    GenerationConfig,
    EndpointConfig,
    ModelConfig,
    BugConfig,
    GitHistoryConfig,
    RangeConfig,
    BugProbability,
    BugType,
    UniverseGenerator,
    generate_universe,
    BugInjector,
    inject_bugs,
    python_fastapi_template,
    typescript_express_template,
    python_cli_template,
    get_template,
    list_templates,
)


class TestUniverseTemplate:
    """Tests for UniverseTemplate schema."""

    def test_create_minimal_template(self):
        """Test creating a minimal template."""
        template = UniverseTemplate(
            id="test-template",
            name="Test Template",
        )

        assert template.id == "test-template"
        assert template.name == "Test Template"
        assert template.language == "python"
        assert template.framework is None

    def test_create_full_template(self):
        """Test creating a fully specified template."""
        template = UniverseTemplate(
            id="full-template",
            name="Full Template",
            description="A complete template",
            version="2.0.0",
            language="typescript",
            framework="express",
            directories=[
                DirectorySpec(path="src", description="Source"),
            ],
            files=[
                FileSpec(path="README.md", content="# Test"),
            ],
            generation=GenerationConfig(
                endpoints=EndpointConfig(
                    count=RangeConfig(min=5, max=10),
                ),
                models=ModelConfig(
                    count=RangeConfig(min=2, max=5),
                ),
            ),
        )

        assert template.language == "typescript"
        assert template.framework == "express"
        assert len(template.directories) == 1
        assert len(template.files) == 1


class TestUniverseGenerator:
    """Tests for UniverseGenerator."""

    def test_generate_minimal_universe(self):
        """Test generating a minimal universe."""
        template = UniverseTemplate(
            id="minimal-test",
            name="Minimal Test",
            generation=GenerationConfig(
                models=ModelConfig(count=RangeConfig(min=1, max=2)),
                endpoints=EndpointConfig(count=RangeConfig(min=1, max=2)),
                bugs=BugConfig(count=RangeConfig(min=0, max=0)),
                git_history=GitHistoryConfig(commits=RangeConfig(min=1, max=2)),
            ),
        )

        with tempfile.TemporaryDirectory() as tmpdir:
            workspace = Path(tmpdir) / "test-universe"
            universe = generate_universe(template, workspace, seed=42)

            assert universe.template_id == "minimal-test"
            assert universe.seed == 42
            assert universe.workspace == workspace
            assert len(universe.generated_models) >= 1

    def test_generate_with_directories(self):
        """Test that directories are created."""
        template = UniverseTemplate(
            id="dir-test",
            name="Directory Test",
            directories=[
                DirectorySpec(path="src/api"),
                DirectorySpec(path="src/models"),
                DirectorySpec(path="tests"),
            ],
            generation=GenerationConfig(
                models=ModelConfig(count=RangeConfig(min=0, max=0)),
                endpoints=EndpointConfig(count=RangeConfig(min=0, max=0)),
                bugs=BugConfig(count=RangeConfig(min=0, max=0)),
                git_history=GitHistoryConfig(commits=RangeConfig(min=1, max=1)),
            ),
        )

        with tempfile.TemporaryDirectory() as tmpdir:
            workspace = Path(tmpdir) / "test"
            generate_universe(template, workspace, seed=42)

            assert (workspace / "src" / "api").is_dir()
            assert (workspace / "src" / "models").is_dir()
            assert (workspace / "tests").is_dir()

    def test_generate_with_static_files(self):
        """Test that static files are created."""
        template = UniverseTemplate(
            id="file-test",
            name="File Test",
            files=[
                FileSpec(path="README.md", content="# Test Project"),
                FileSpec(path="config.py", content="DEBUG = True"),
            ],
            generation=GenerationConfig(
                models=ModelConfig(count=RangeConfig(min=0, max=0)),
                endpoints=EndpointConfig(count=RangeConfig(min=0, max=0)),
                bugs=BugConfig(count=RangeConfig(min=0, max=0)),
                git_history=GitHistoryConfig(commits=RangeConfig(min=1, max=1)),
            ),
        )

        with tempfile.TemporaryDirectory() as tmpdir:
            workspace = Path(tmpdir) / "test"
            generate_universe(template, workspace, seed=42)

            readme = workspace / "README.md"
            assert readme.exists()
            assert readme.read_text() == "# Test Project"

    def test_reproducible_with_seed(self):
        """Test that same seed produces same output."""
        template = UniverseTemplate(
            id="seed-test",
            name="Seed Test",
            generation=GenerationConfig(
                models=ModelConfig(count=RangeConfig(min=2, max=5)),
                endpoints=EndpointConfig(count=RangeConfig(min=0, max=0)),
                bugs=BugConfig(count=RangeConfig(min=0, max=0)),
                git_history=GitHistoryConfig(commits=RangeConfig(min=1, max=1)),
            ),
        )

        with tempfile.TemporaryDirectory() as tmpdir1:
            workspace1 = Path(tmpdir1) / "test1"
            universe1 = generate_universe(template, workspace1, seed=12345)

        with tempfile.TemporaryDirectory() as tmpdir2:
            workspace2 = Path(tmpdir2) / "test2"
            universe2 = generate_universe(template, workspace2, seed=12345)

        assert len(universe1.generated_models) == len(universe2.generated_models)
        for m1, m2 in zip(universe1.generated_models, universe2.generated_models):
            assert m1.name == m2.name


class TestBugInjector:
    """Tests for BugInjector."""

    def test_inject_python_off_by_one(self):
        """Test injecting off-by-one bug in Python."""
        injector = BugInjector(language="python")

        code = '''def get_items(data):
    result = []
    for i in range(len(data)):
        result.append(data[i])
    return result
'''
        result = injector.inject(code, BugType.OFF_BY_ONE)

        assert result is not None
        new_code, bug = result
        assert "range" in new_code
        assert "- 1" in new_code  # Should have subtracted 1

    def test_inject_python_incorrect_logic(self):
        """Test injecting incorrect logic bug in Python."""
        injector = BugInjector(language="python")

        code = '''def check_valid(value):
    if value == expected:
        return True
    return False
'''
        result = injector.inject(code, BugType.INCORRECT_LOGIC)

        assert result is not None
        new_code, bug = result
        assert "!=" in new_code  # == should become !=

    def test_inject_typescript_optional_chaining(self):
        """Test injecting null pointer bug in TypeScript with optional chaining."""
        injector = BugInjector(language="typescript")

        code = '''function getUsername(user: User | null): string {
  return user?.name ?? 'anonymous';
}
'''
        result = injector.inject(code, BugType.NULL_POINTER)

        assert result is not None
        new_code, bug = result
        # Should remove ?. or ??
        assert "?." not in new_code or "??" not in new_code

    def test_inject_typescript_incorrect_logic(self):
        """Test injecting incorrect logic bug in TypeScript."""
        injector = BugInjector(language="typescript")

        code = '''function isValid(x: number): boolean {
  return x === 0;
}
'''
        result = injector.inject(code, BugType.INCORRECT_LOGIC)

        assert result is not None
        new_code, bug = result
        assert "!==" in new_code

    def test_inject_bugs_to_workspace(self):
        """Test injecting bugs into a workspace."""
        with tempfile.TemporaryDirectory() as tmpdir:
            workspace = Path(tmpdir)

            # Create test files with patterns that will match
            (workspace / "app.py").write_text('''
def process_items(items):
    result = []
    for i in range(len(items)):
        result.append(items[i])
    return result

def check_status(status):
    if status == "active":
        return True
    return False
''')

            config = BugConfig(
                count=RangeConfig(min=1, max=2),
                types=[
                    BugProbability(type=BugType.OFF_BY_ONE, probability=0.5),
                    BugProbability(type=BugType.INCORRECT_LOGIC, probability=0.5),
                ],
            )

            bugs = inject_bugs(workspace, config, language="python")

            # Should have injected at least one bug
            assert len(bugs) >= 1


class TestBuiltinTemplates:
    """Tests for built-in templates."""

    def test_list_templates(self):
        """Test listing available templates."""
        templates = list_templates()

        assert "python-fastapi-webapp" in templates
        assert "typescript-express-webapp" in templates
        assert "python-cli-app" in templates

    def test_get_template(self):
        """Test getting a template by ID."""
        template = get_template("python-fastapi-webapp")

        assert template.id == "python-fastapi-webapp"
        assert template.language == "python"
        assert template.framework == "fastapi"

    def test_get_template_not_found(self):
        """Test getting nonexistent template raises error."""
        with pytest.raises(KeyError):
            get_template("nonexistent-template")

    def test_python_fastapi_template_structure(self):
        """Test Python FastAPI template has expected structure."""
        template = python_fastapi_template()

        assert template.language == "python"
        assert template.framework == "fastapi"

        # Check directories
        dir_paths = [d.path for d in template.directories]
        assert "src" in dir_paths
        assert "src/api" in dir_paths
        assert "src/models" in dir_paths

        # Check files
        file_paths = [f.path for f in template.files]
        assert "src/main.py" in file_paths
        assert "src/config.py" in file_paths

        # Check generation config
        assert template.generation.models.count.min > 0
        assert template.generation.endpoints.count.min > 0

    def test_typescript_express_template_structure(self):
        """Test TypeScript Express template has expected structure."""
        template = typescript_express_template()

        assert template.language == "typescript"
        assert template.framework == "express"

        # Check directories
        dir_paths = [d.path for d in template.directories]
        assert "src" in dir_paths
        assert "src/api" in dir_paths

        # Check files
        file_paths = [f.path for f in template.files]
        assert "src/index.ts" in file_paths

    def test_python_cli_template_structure(self):
        """Test Python CLI template has expected structure."""
        template = python_cli_template()

        assert template.language == "python"
        assert template.framework == "click"

        # CLI shouldn't have endpoints
        assert template.generation.endpoints.count.max == 0

    def test_generate_from_builtin_template(self):
        """Test generating universe from built-in template."""
        template = get_template("python-fastapi-webapp")

        with tempfile.TemporaryDirectory() as tmpdir:
            workspace = Path(tmpdir) / "generated"
            universe = generate_universe(template, workspace, seed=42)

            assert universe.file_count > 0
            assert universe.line_count > 0
            assert (workspace / "src" / "main.py").exists()
            assert (workspace / "pyproject.toml").exists()


class TestGitHistory:
    """Tests for git history generation."""

    def test_git_initialized(self):
        """Test that git is initialized in generated universe."""
        template = UniverseTemplate(
            id="git-test",
            name="Git Test",
            generation=GenerationConfig(
                models=ModelConfig(count=RangeConfig(min=0, max=0)),
                endpoints=EndpointConfig(count=RangeConfig(min=0, max=0)),
                bugs=BugConfig(count=RangeConfig(min=0, max=0)),
                git_history=GitHistoryConfig(
                    commits=RangeConfig(min=5, max=10),
                    authors=RangeConfig(min=1, max=2),
                ),
            ),
        )

        with tempfile.TemporaryDirectory() as tmpdir:
            workspace = Path(tmpdir) / "test"
            universe = generate_universe(template, workspace, seed=42)

            # Git should be initialized
            assert (workspace / ".git").is_dir()
            assert universe.commit_count >= 1
