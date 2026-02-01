"""Tests for cloud configuration."""

import os
from pathlib import Path
from tempfile import NamedTemporaryFile

import pytest

from cyntra.infra.cloud.config import CloudConfig, load_cloud_config


class TestCloudConfig:
    """Tests for CloudConfig dataclass."""

    def test_default_values(self):
        """Test default configuration values."""
        config = CloudConfig()

        assert config.enabled is True
        assert config.upload_renders is True
        assert config.upload_assets is True
        assert config.sync_runs is True
        assert config.bff_url == "http://localhost:3000/api/v1"
        assert config.bff_service_key is None
        assert config.supabase_url is None
        assert config.supabase_service_key is None

    def test_is_configured_without_supabase(self):
        """Test is_configured returns False without Supabase credentials."""
        config = CloudConfig()
        assert config.is_configured is False

    def test_is_configured_with_supabase(self):
        """Test is_configured returns True with Supabase credentials."""
        config = CloudConfig(
            supabase_url="https://test.supabase.co",
            supabase_service_key="test-key",
        )
        assert config.is_configured is True

    def test_bff_configured(self):
        """Test bff_configured property."""
        config = CloudConfig()
        assert config.bff_configured is True

        config = CloudConfig(bff_url="")
        assert config.bff_configured is False

    def test_storage_configured(self):
        """Test storage_configured property."""
        config = CloudConfig()
        assert config.storage_configured is False

        config = CloudConfig(
            supabase_url="https://test.supabase.co",
            supabase_service_key="test-key",
        )
        assert config.storage_configured is True


class TestLoadCloudConfig:
    """Tests for load_cloud_config function."""

    def test_load_from_defaults(self):
        """Test loading config with defaults."""
        # Clear relevant env vars
        env_vars = [
            "CYNTRA_CLOUD_ENABLED",
            "BFF_URL",
            "BFF_SERVICE_KEY",
            "SUPABASE_URL",
            "SUPABASE_SERVICE_KEY",
        ]
        original = {k: os.environ.pop(k, None) for k in env_vars}

        try:
            config = load_cloud_config()
            assert config.enabled is True
            assert config.bff_url == "http://localhost:3000/api/v1"
        finally:
            # Restore env vars
            for k, v in original.items():
                if v is not None:
                    os.environ[k] = v

    def test_load_from_environment(self):
        """Test loading config from environment variables."""
        original = {}
        env_updates = {
            "CYNTRA_CLOUD_ENABLED": "false",
            "BFF_URL": "http://custom-bff:8080/api",
            "SUPABASE_URL": "https://project.supabase.co",
            "SUPABASE_SERVICE_KEY": "secret-key",
        }

        try:
            for k, v in env_updates.items():
                original[k] = os.environ.get(k)
                os.environ[k] = v

            config = load_cloud_config()

            assert config.enabled is False
            assert config.bff_url == "http://custom-bff:8080/api"
            assert config.supabase_url == "https://project.supabase.co"
            assert config.supabase_service_key == "secret-key"
        finally:
            for k, v in original.items():
                if v is not None:
                    os.environ[k] = v
                elif k in os.environ:
                    del os.environ[k]

    def test_load_from_yaml(self, tmp_path: Path):
        """Test loading config from YAML file."""
        config_content = """
cloud:
  enabled: false
  bff_url: http://yaml-bff:3000/api
  upload:
    renders: false
    assets: true
  sync:
    runs: false
"""
        config_file = tmp_path / "config.yaml"
        config_file.write_text(config_content)

        # Clear env vars that might override
        original = {
            "CYNTRA_CLOUD_ENABLED": os.environ.pop("CYNTRA_CLOUD_ENABLED", None),
            "BFF_URL": os.environ.pop("BFF_URL", None),
        }

        try:
            config = load_cloud_config(config_file)

            assert config.enabled is False
            assert config.bff_url == "http://yaml-bff:3000/api"
            assert config.upload_renders is False
            assert config.upload_assets is True
            assert config.sync_runs is False
        finally:
            for k, v in original.items():
                if v is not None:
                    os.environ[k] = v

    def test_env_overrides_yaml(self, tmp_path: Path):
        """Test that environment variables override YAML config."""
        config_content = """
cloud:
  enabled: true
  bff_url: http://yaml-bff:3000/api
"""
        config_file = tmp_path / "config.yaml"
        config_file.write_text(config_content)

        original = os.environ.get("CYNTRA_CLOUD_ENABLED")
        os.environ["CYNTRA_CLOUD_ENABLED"] = "false"

        try:
            config = load_cloud_config(config_file)
            # Env should override YAML
            assert config.enabled is False
        finally:
            if original is not None:
                os.environ["CYNTRA_CLOUD_ENABLED"] = original
            else:
                os.environ.pop("CYNTRA_CLOUD_ENABLED", None)

    def test_load_nonexistent_yaml(self):
        """Test loading from non-existent YAML file uses defaults."""
        config = load_cloud_config(Path("/nonexistent/config.yaml"))
        assert config.enabled is True  # Default value
