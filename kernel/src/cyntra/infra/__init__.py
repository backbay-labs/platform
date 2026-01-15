"""
Infrastructure layer.

Cross-cutting infrastructure: APIs, CLI, observability, cloud providers.

Sub-packages:
    api/            HTTP API server
    mcp/            Model Context Protocol server
    cli/            CLI commands (to be created)
    observability/  Metrics, tracing, event logging
    hooks/          Event hooks and code reviewer
    prompts/        Prompt templates
    cloud/          Cloud provider integrations
    gpu_pool/       GPU pool management
    indexing/       Code indexing (CocoIndex integration)
"""

__all__: list[str] = []
