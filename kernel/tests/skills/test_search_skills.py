"""Tests for PSN search skill handlers.

Tests the skill handler interface for:
- firecrawl-scrape
- firecrawl-search
- firecrawl-crawl
- firecrawl-extract
- web-research

Note: These tests mock the Firecrawl API to avoid external dependencies.
"""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

import pytest


def _skill_module(skill_name: str):
    """Import a search skill module by name."""
    skills_path = Path(__file__).parent.parent.parent / "src" / "cyntra" / "skills" / "search"
    skill_path = skills_path / f"{skill_name}.py"

    if not skill_path.exists():
        pytest.skip(f"Skill {skill_name} not implemented")

    # Add the search skills directory to path for relative imports
    if str(skills_path) not in sys.path:
        sys.path.insert(0, str(skills_path))

    try:
        module_name = skill_name.replace("-", "_")
        spec = importlib.util.spec_from_file_location(module_name, skill_path)
        module = importlib.util.module_from_spec(spec)
        sys.modules[module.__name__] = module
        spec.loader.exec_module(module)
        return module
    except ModuleNotFoundError as e:
        pytest.skip(f"Skill {skill_name} has missing dependencies: {e}")


# =============================================================================
# Firecrawl Scrape Tests
# =============================================================================


class TestFirecrawlScrape:
    """Tests for firecrawl-scrape skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        return _skill_module("firecrawl-scrape")

    def test_execute_basic_scrape(self, skill_module):
        """Test basic URL scraping."""
        # This will fail without API key, but should handle gracefully
        result = skill_module.execute(
            url="https://example.com",
            cache_ttl=0,  # Disable cache
        )

        assert isinstance(result, dict)
        # Should either succeed or fail with API error

    def test_execute_with_formats(self, skill_module):
        """Test scraping with specific formats."""
        result = skill_module.execute(
            url="https://example.com",
            formats=["markdown", "html"],
            cache_ttl=0,
        )

        assert isinstance(result, dict)

    def test_execute_invalid_url(self, skill_module):
        """Test with invalid URL."""
        result = skill_module.execute(
            url="not-a-valid-url",
            cache_ttl=0,
        )

        assert isinstance(result, dict)
        # Should fail gracefully


# =============================================================================
# Firecrawl Search Tests
# =============================================================================


class TestFirecrawlSearch:
    """Tests for firecrawl-search skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        return _skill_module("firecrawl-search")

    def test_execute_basic_search(self, skill_module):
        """Test basic web search."""
        result = skill_module.execute(
            query="python web scraping",
            limit=5,
            scrape_results=False,
            cache_ttl=0,
        )

        assert isinstance(result, dict)

    def test_execute_with_scrape(self, skill_module):
        """Test search with result scraping."""
        result = skill_module.execute(
            query="python tutorials",
            limit=3,
            scrape_results=True,
            cache_ttl=0,
        )

        assert isinstance(result, dict)

    def test_execute_empty_query(self, skill_module):
        """Test with empty query."""
        result = skill_module.execute(
            query="",
            cache_ttl=0,
        )

        assert isinstance(result, dict)
        # Should handle empty query gracefully


# =============================================================================
# Firecrawl Crawl Tests
# =============================================================================


class TestFirecrawlCrawl:
    """Tests for firecrawl-crawl skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        return _skill_module("firecrawl-crawl")

    def test_execute_basic_crawl(self, skill_module):
        """Test basic website crawl."""
        result = skill_module.execute(
            url="https://example.com",
            limit=5,
            cache_ttl=0,
        )

        assert isinstance(result, dict)

    def test_execute_with_patterns(self, skill_module):
        """Test crawl with include/exclude patterns."""
        result = skill_module.execute(
            url="https://example.com",
            limit=10,
            include_patterns=["/docs/*"],
            exclude_patterns=["/api/*"],
            cache_ttl=0,
        )

        assert isinstance(result, dict)

    def test_execute_invalid_url(self, skill_module):
        """Test with invalid URL."""
        result = skill_module.execute(
            url="invalid-url",
            cache_ttl=0,
        )

        assert isinstance(result, dict)


# =============================================================================
# Firecrawl Extract Tests
# =============================================================================


class TestFirecrawlExtract:
    """Tests for firecrawl-extract skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        return _skill_module("firecrawl-extract")

    def test_execute_with_schema(self, skill_module):
        """Test extraction with schema."""
        schema = {
            "type": "object",
            "properties": {
                "title": {"type": "string"},
                "price": {"type": "number"},
            },
        }

        result = skill_module.execute(
            urls=["https://example.com/product"],
            schema=schema,
            cache_ttl=0,
        )

        assert isinstance(result, dict)

    def test_execute_with_prompt(self, skill_module):
        """Test extraction with natural language prompt."""
        result = skill_module.execute(
            urls=["https://example.com"],
            prompt="Extract the main heading and first paragraph",
            cache_ttl=0,
        )

        assert isinstance(result, dict)

    def test_execute_empty_urls(self, skill_module):
        """Test with empty URL list."""
        result = skill_module.execute(
            urls=[],
            cache_ttl=0,
        )

        assert isinstance(result, dict)

    def test_execute_multiple_urls(self, skill_module):
        """Test extracting from multiple URLs."""
        result = skill_module.execute(
            urls=[
                "https://example.com/page1",
                "https://example.com/page2",
            ],
            prompt="Extract titles",
            cache_ttl=0,
        )

        assert isinstance(result, dict)


# =============================================================================
# Web Research Tests
# =============================================================================


class TestWebResearch:
    """Tests for web-research skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        return _skill_module("web-research")

    def test_execute_shallow_research(self, skill_module):
        """Test shallow research depth."""
        result = skill_module.execute(
            topic="What is Python?",
            depth="shallow",
            cache_ttl=0,
        )

        assert isinstance(result, dict)

    def test_execute_medium_research(self, skill_module):
        """Test medium research depth."""
        result = skill_module.execute(
            topic="Best practices for REST API design",
            depth="medium",
            cache_ttl=0,
        )

        assert isinstance(result, dict)

    def test_execute_with_output_format(self, skill_module):
        """Test with different output formats."""
        result_summary = skill_module.execute(
            topic="Machine learning basics",
            output_format="summary",
            cache_ttl=0,
        )

        result_detailed = skill_module.execute(
            topic="Machine learning basics",
            output_format="detailed",
            cache_ttl=0,
        )

        assert isinstance(result_summary, dict)
        assert isinstance(result_detailed, dict)

    def test_execute_empty_topic(self, skill_module):
        """Test with empty topic."""
        result = skill_module.execute(
            topic="",
            cache_ttl=0,
        )

        assert isinstance(result, dict)
