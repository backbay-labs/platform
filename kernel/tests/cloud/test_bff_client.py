"""Tests for BFF client."""

import pytest

from cyntra.infra.cloud.bff_client import BFFClient, BFFConfig, BFFError, SignedUploadUrl


class TestBFFConfig:
    """Tests for BFFConfig."""

    def test_default_values(self):
        """Test default configuration."""
        config = BFFConfig()
        assert config.base_url == "http://localhost:3000/api/v1"
        assert config.service_key is None
        assert config.timeout == 30.0

    def test_custom_values(self):
        """Test custom configuration."""
        config = BFFConfig(
            base_url="http://custom:8080/api",
            service_key="test-key",
            timeout=60.0,
        )
        assert config.base_url == "http://custom:8080/api"
        assert config.service_key == "test-key"
        assert config.timeout == 60.0


class TestSignedUploadUrl:
    """Tests for SignedUploadUrl."""

    def test_creation(self):
        """Test creating SignedUploadUrl."""
        url = SignedUploadUrl(
            url="https://storage.supabase.co/upload/...",
            path="project-id/file.glb",
            bucket="fab-assets",
            expires_at="2024-01-01T12:00:00Z",
        )
        assert url.url == "https://storage.supabase.co/upload/..."
        assert url.path == "project-id/file.glb"
        assert url.bucket == "fab-assets"
        assert url.expires_at == "2024-01-01T12:00:00Z"


class TestBFFError:
    """Tests for BFFError."""

    def test_basic_error(self):
        """Test basic error creation."""
        error = BFFError("Something went wrong")
        assert str(error) == "Something went wrong"
        assert error.code is None
        assert error.status_code is None

    def test_error_with_details(self):
        """Test error with all details."""
        error = BFFError(
            "Unauthorized",
            code="AUTH_FAILED",
            status_code=401,
            details={"reason": "Invalid token"},
        )
        assert str(error) == "Unauthorized"
        assert error.code == "AUTH_FAILED"
        assert error.status_code == 401
        assert error.details == {"reason": "Invalid token"}


class TestBFFClient:
    """Tests for BFFClient."""

    def test_client_initialization(self):
        """Test client initialization."""
        config = BFFConfig(base_url="http://test:3000/api")
        client = BFFClient(config)

        assert client.config == config
        assert client._client is None  # Lazy initialization

    def test_client_with_service_key(self):
        """Test client uses service key in headers."""
        config = BFFConfig(
            base_url="http://test:3000/api",
            service_key="test-service-key",
        )
        client = BFFClient(config)

        # Trigger lazy initialization
        http_client = client._get_client()

        assert "Authorization" in http_client.headers
        assert http_client.headers["Authorization"] == "Bearer service:test-service-key"

    @pytest.mark.asyncio
    async def test_context_manager(self):
        """Test async context manager."""
        config = BFFConfig()
        async with BFFClient(config) as client:
            assert client is not None

    # Integration tests would go here with mocked HTTP responses
    # For example:
    # @pytest.mark.asyncio
    # async def test_get_upload_url(self, respx_mock):
    #     respx_mock.post("http://localhost:3000/api/v1/cyntra/upload/url").respond(
    #         json={"data": {"url": "...", "path": "...", "bucket": "...", "expiresAt": "..."}}
    #     )
    #     ...
