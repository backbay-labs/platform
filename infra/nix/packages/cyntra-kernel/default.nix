# Cyntra Kernel Package
#
# The Python-based development kernel for AI agent orchestration.
# This packages the kernel from the backbay monorepo.

{ lib
, python311
, fetchFromGitHub
, stdenv
}:

let
  python = python311;
  pythonPackages = python.pkgs;

in pythonPackages.buildPythonApplication rec {
  pname = "cyntra-kernel";
  version = "0.1.0";
  format = "pyproject";

  # For development, use local source
  # In production, fetch from GitHub
  src = ../../../../kernel;

  # Or fetch from GitHub:
  # src = fetchFromGitHub {
  #   owner = "cyntra";
  #   repo = "backbay";
  #   rev = "v${version}";
  #   sha256 = lib.fakeSha256;
  # };
  # sourceRoot = "source/kernel";

  nativeBuildInputs = with pythonPackages; [
    setuptools
    wheel
    hatchling
  ];

  propagatedBuildInputs = with pythonPackages; [
    # Web framework
    fastapi
    uvicorn
    httpx
    websockets

    # Data validation
    pydantic

    # CLI
    typer
    rich

    # Async
    anyio
    aiofiles

    # Database
    sqlalchemy
    aiosqlite

    # Git operations
    gitpython

    # Config
    pyyaml
    tomli

    # Crypto
    cryptography

    # Observability
    structlog
    opentelemetry-api
    opentelemetry-sdk
  ];

  # Skip tests during build (run separately)
  doCheck = false;

  # Create wrapper scripts
  postInstall = ''
    # Create main entry point
    mkdir -p $out/bin
    cat > $out/bin/cyntra-kernel << 'EOF'
#!/usr/bin/env python
import sys
from cyntra.cli import app
sys.exit(app())
EOF
    chmod +x $out/bin/cyntra-kernel

    # Create cyntra alias
    ln -s $out/bin/cyntra-kernel $out/bin/cyntra
  '';

  meta = with lib; {
    description = "Cyntra Development Kernel - AI agent orchestration system";
    homepage = "https://github.com/backbay-labs/platform";
    license = licenses.mit;
    maintainers = [ ];
    mainProgram = "cyntra";
  };
}
