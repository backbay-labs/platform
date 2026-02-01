"""Tests for Supabase Storage client."""

from pathlib import Path
from tempfile import TemporaryDirectory

import pytest

from cyntra.infra.cloud.storage_client import StorageClient, StorageConfig, StorageError


class TestStorageConfig:
    """Tests for StorageConfig."""

    def test_creation(self):
        """Test creating config."""
        config = StorageConfig(
            supabase_url="https://project.supabase.co",
            service_key="service-role-key",
        )
        assert config.supabase_url == "https://project.supabase.co"
        assert config.service_key == "service-role-key"
        assert config.timeout == 300.0

    def test_custom_timeout(self):
        """Test custom timeout."""
        config = StorageConfig(
            supabase_url="https://project.supabase.co",
            service_key="service-role-key",
            timeout=600.0,
        )
        assert config.timeout == 600.0


class TestStorageError:
    """Tests for StorageError."""

    def test_basic_error(self):
        """Test basic error."""
        error = StorageError("Upload failed")
        assert str(error) == "Upload failed"
        assert error.code is None

    def test_error_with_code(self):
        """Test error with code."""
        error = StorageError(
            "Upload failed",
            code="UPLOAD_FAILED",
            status_code=400,
        )
        assert error.code == "UPLOAD_FAILED"
        assert error.status_code == 400


class TestStorageClient:
    """Tests for StorageClient."""

    def test_initialization(self):
        """Test client initialization."""
        config = StorageConfig(
            supabase_url="https://project.supabase.co",
            service_key="key",
        )
        client = StorageClient(config)

        assert client.config == config
        assert client.base_url == "https://project.supabase.co/storage/v1"
        assert client._client is None  # Lazy initialization

    def test_get_public_url(self):
        """Test public URL generation."""
        config = StorageConfig(
            supabase_url="https://project.supabase.co",
            service_key="key",
        )
        client = StorageClient(config)

        url = client.get_public_url("fab-assets", "models/car.glb")
        expected = "https://project.supabase.co/storage/v1/object/public/fab-assets/models/car.glb"
        assert url == expected

    def test_guess_content_type_glb(self):
        """Test content type guessing for GLB files."""
        config = StorageConfig(
            supabase_url="https://project.supabase.co",
            service_key="key",
        )
        client = StorageClient(config)

        assert client._guess_content_type(Path("model.glb")) == "model/gltf-binary"
        assert client._guess_content_type(Path("model.gltf")) == "model/gltf+json"

    def test_guess_content_type_images(self):
        """Test content type guessing for image files."""
        config = StorageConfig(
            supabase_url="https://project.supabase.co",
            service_key="key",
        )
        client = StorageClient(config)

        assert client._guess_content_type(Path("image.png")) == "image/png"
        assert client._guess_content_type(Path("image.jpg")) == "image/jpeg"
        assert client._guess_content_type(Path("image.webp")) == "image/webp"

    def test_guess_content_type_blender(self):
        """Test content type guessing for Blender files."""
        config = StorageConfig(
            supabase_url="https://project.supabase.co",
            service_key="key",
        )
        client = StorageClient(config)

        assert client._guess_content_type(Path("scene.blend")) == "application/x-blender"

    def test_guess_content_type_unknown(self):
        """Test content type guessing for unknown extensions."""
        config = StorageConfig(
            supabase_url="https://project.supabase.co",
            service_key="key",
        )
        client = StorageClient(config)

        # Use truly unknown extension
        assert client._guess_content_type(Path("file.zzzunknown")) == "application/octet-stream"

    def test_buckets_constant(self):
        """Test BUCKETS constant includes expected buckets."""
        expected = {"fab-assets", "fab-library", "run-outputs", "moodboards", "models"}
        assert StorageClient.BUCKETS == expected

    @pytest.mark.asyncio
    async def test_context_manager(self):
        """Test async context manager."""
        config = StorageConfig(
            supabase_url="https://project.supabase.co",
            service_key="key",
        )
        async with StorageClient(config) as client:
            assert client is not None

    # Integration tests with mocked HTTP would go here
