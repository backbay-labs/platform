"""Shield integrations for telemetry export and alert ingestion."""

from cyntra.shields.base import Shield, ShieldMode
from cyntra.shields.manager import ShieldManager
from cyntra.shields.models import ShieldAction, ShieldAlert
from cyntra.shields.defaults import register_default_shields
from cyntra.shields.registry import ShieldRegistry, get_registry, register_shield
from cyntra.shields.aegis_shield import AegisShield
from cyntra.shields.file_exporter import FileExporterShield
from cyntra.shields.otel_exporter import OtelExporterShield
from cyntra.shields.webhook_exporter import WebhookExporterShield
from cyntra.shields.ingest.file_alert_ingest import FileAlertIngestShield

__all__ = [
    "Shield",
    "ShieldMode",
    "ShieldManager",
    "ShieldAction",
    "ShieldAlert",
    "register_default_shields",
    "ShieldRegistry",
    "get_registry",
    "register_shield",
    "AegisShield",
    "FileExporterShield",
    "OtelExporterShield",
    "WebhookExporterShield",
    "FileAlertIngestShield",
]
