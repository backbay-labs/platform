"""Entry point for Glia Coach MCP Server."""

import uvicorn

from src.config import get_settings


def main() -> None:
    """Run the HTTP server."""
    settings = get_settings()

    uvicorn.run(
        "src.http_server:app",
        host=settings.server_host,
        port=settings.server_port,
        reload=True,
        log_level="info",
    )


if __name__ == "__main__":
    main()
