"""Tests for CloudManager."""

from pathlib import Path

import pytest

from cyntra.infra.cloud.config import CloudConfig
from cyntra.infra.cloud.manager import CloudManager, create_cloud_manager


class TestCloudManager:
    """Tests for CloudManager."""

    def test_initialization_disabled(self):
        """Test initialization with cloud disabled."""
        config = CloudConfig(enabled=False)
        manager = CloudManager(config)

        assert manager.is_enabled is False
        assert manager.has_bff is False
        assert manager.has_storage is False

    def test_initialization_bff_only(self):
        """Test initialization with BFF only."""
        config = CloudConfig(
            enabled=True,
            bff_url="http://localhost:3000/api",
            supabase_url=None,
        )
        manager = CloudManager(config)

        assert manager.is_enabled is True
        assert manager.has_bff is True
        assert manager.has_storage is False

    def test_initialization_full(self):
        """Test initialization with full configuration."""
        config = CloudConfig(
            enabled=True,
            bff_url="http://localhost:3000/api",
            supabase_url="https://project.supabase.co",
            supabase_service_key="service-key",
        )
        manager = CloudManager(config)

        assert manager.is_enabled is True
        assert manager.has_bff is True
        assert manager.has_storage is True

    @pytest.mark.asyncio
    async def test_check_health_disabled(self):
        """Test health check when disabled."""
        config = CloudConfig(enabled=False)
        manager = CloudManager(config)

        health = await manager.check_health()

        assert health["enabled"] is False
        assert health["bff"]["configured"] is False
        assert health["storage"]["configured"] is False

    @pytest.mark.asyncio
    async def test_upload_render_output_disabled(self):
        """Test upload renders returns empty when disabled."""
        config = CloudConfig(enabled=False)
        manager = CloudManager(config)

        result = await manager.upload_render_output(
            run_id="test-run",
            output_dir=Path("/tmp/renders"),
        )

        assert result == {}

    @pytest.mark.asyncio
    async def test_upload_render_output_no_storage(self):
        """Test upload renders returns empty without storage."""
        config = CloudConfig(
            enabled=True,
            upload_renders=True,
            supabase_url=None,
        )
        manager = CloudManager(config)

        result = await manager.upload_render_output(
            run_id="test-run",
            output_dir=Path("/tmp/renders"),
        )

        assert result == {}

    @pytest.mark.asyncio
    async def test_upload_asset_no_storage_raises(self):
        """Test upload asset raises without storage."""
        config = CloudConfig(
            enabled=True,
            supabase_url=None,
        )
        manager = CloudManager(config)

        with pytest.raises(RuntimeError, match="Storage not configured"):
            await manager.upload_asset(
                asset_path=Path("model.glb"),
                name="Test Model",
                slug="test-model",
            )

    @pytest.mark.asyncio
    async def test_sync_run_completion_disabled(self):
        """Test sync run does nothing when disabled."""
        config = CloudConfig(
            enabled=True,
            sync_runs=False,
        )
        manager = CloudManager(config)

        # Should not raise
        await manager.sync_run_completion(
            project_id="proj-1",
            run_id="run-1",
            status="success",
            metrics={"duration": 100},
        )

    @pytest.mark.asyncio
    async def test_context_manager(self):
        """Test async context manager."""
        config = CloudConfig(enabled=False)
        async with CloudManager(config) as manager:
            assert manager is not None


class TestCreateCloudManager:
    """Tests for create_cloud_manager factory."""

    def test_create_from_defaults(self):
        """Test creating manager with defaults."""
        manager = create_cloud_manager()
        assert manager is not None
        assert manager.config is not None

    def test_create_from_config_file(self, tmp_path: Path):
        """Test creating manager from config file."""
        config_content = """
cloud:
  enabled: false
  bff_url: http://test:3000/api
"""
        config_file = tmp_path / "config.yaml"
        config_file.write_text(config_content)

        manager = create_cloud_manager(config_file)

        assert manager.config.enabled is False
        assert manager.config.bff_url == "http://test:3000/api"
