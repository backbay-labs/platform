"""
Cloud configuration for Cyntra.

Environment variables:
- BFF_URL: BFF API base URL (default: http://localhost:3000/api/v1)
- BFF_SERVICE_KEY: Service key for headless/CI operation
- SUPABASE_URL: Supabase project URL
- SUPABASE_SERVICE_KEY: Supabase service role key
- CYNTRA_CLOUD_ENABLED: Enable cloud features (default: true if configured)
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml


@dataclass
class CloudConfig:
    """Configuration for cloud services."""

    # Feature flags
    enabled: bool = True
    upload_renders: bool = True
    upload_assets: bool = True
    sync_runs: bool = True

    # BFF settings
    bff_url: str = "http://localhost:3000/api/v1"
    bff_service_key: str | None = None
    bff_timeout: float = 30.0

    # Supabase settings
    supabase_url: str | None = None
    supabase_service_key: str | None = None
    storage_timeout: float = 300.0  # 5 min for large uploads

    # Local cache
    cache_dir: Path | None = None
    cache_max_size_gb: float = 5.0
    cache_ttl_days: int = 7

    @property
    def is_configured(self) -> bool:
        """Check if cloud services are properly configured."""
        return bool(self.supabase_url and self.supabase_service_key)

    @property
    def bff_configured(self) -> bool:
        """Check if BFF is configured."""
        return bool(self.bff_url)

    @property
    def storage_configured(self) -> bool:
        """Check if direct storage access is configured."""
        return bool(self.supabase_url and self.supabase_service_key)


def load_cloud_config(
    config_path: Path | None = None,
    env_prefix: str = "",
) -> CloudConfig:
    """
    Load cloud configuration from environment and optional YAML file.

    Priority (highest to lowest):
    1. Environment variables
    2. YAML config file
    3. Default values

    Args:
        config_path: Optional path to .cyntra/config.yaml
        env_prefix: Prefix for environment variables (e.g., "CYNTRA_")

    Returns:
        CloudConfig instance
    """
    # Start with defaults
    config_dict: dict[str, Any] = {}

    # Load from YAML if provided
    if config_path and config_path.exists():
        with open(config_path) as f:
            yaml_config = yaml.safe_load(f)
            if yaml_config and "cloud" in yaml_config:
                cloud_section = yaml_config["cloud"]
                config_dict.update(_flatten_yaml_config(cloud_section))

    # Override with environment variables
    env_mapping = {
        "enabled": f"{env_prefix}CYNTRA_CLOUD_ENABLED",
        "upload_renders": f"{env_prefix}CYNTRA_UPLOAD_RENDERS",
        "upload_assets": f"{env_prefix}CYNTRA_UPLOAD_ASSETS",
        "sync_runs": f"{env_prefix}CYNTRA_SYNC_RUNS",
        "bff_url": f"{env_prefix}BFF_URL",
        "bff_service_key": f"{env_prefix}BFF_SERVICE_KEY",
        "bff_timeout": f"{env_prefix}BFF_TIMEOUT",
        "supabase_url": f"{env_prefix}SUPABASE_URL",
        "supabase_service_key": f"{env_prefix}SUPABASE_SERVICE_KEY",
        "storage_timeout": f"{env_prefix}STORAGE_TIMEOUT",
    }

    for config_key, env_var in env_mapping.items():
        value = os.environ.get(env_var)
        if value is not None:
            # Convert to appropriate type
            if config_key.startswith("enabled") or config_key.startswith(
                ("upload_", "sync_")
            ):
                config_dict[config_key] = value.lower() in ("true", "1", "yes")
            elif config_key.endswith("_timeout"):
                config_dict[config_key] = float(value)
            else:
                config_dict[config_key] = value

    # Handle cache directory
    cache_dir_env = os.environ.get(f"{env_prefix}CYNTRA_CACHE_DIR")
    if cache_dir_env:
        config_dict["cache_dir"] = Path(cache_dir_env)

    return CloudConfig(**config_dict)


def _flatten_yaml_config(cloud_section: dict) -> dict[str, Any]:
    """Flatten nested YAML config to flat dict."""
    result: dict[str, Any] = {}

    # Top level
    for key in ("enabled", "bff_url", "supabase_url"):
        if key in cloud_section:
            result[key] = cloud_section[key]

    # Upload section
    if "upload" in cloud_section:
        upload = cloud_section["upload"]
        if "renders" in upload:
            result["upload_renders"] = upload["renders"]
        if "assets" in upload:
            result["upload_assets"] = upload["assets"]

    # Sync section
    if "sync" in cloud_section:
        sync = cloud_section["sync"]
        if "runs" in sync:
            result["sync_runs"] = sync["runs"]

    return result
