# Aegis Daemon Package
#
# The Rust-based security daemon for policy enforcement,
# execution monitoring, and ledger integration.

{ lib
, rustPlatform
, fetchFromGitHub
, pkg-config
, openssl
, sqlite
}:

rustPlatform.buildRustPackage rec {
  pname = "aegis-daemon";
  version = "0.1.0";

  # For development, use local source (the aegis-daemon crate)
  src = ../../../../crates/aegis-daemon;

  # Or fetch from GitHub:
  # src = fetchFromGitHub {
  #   owner = "cyntra";
  #   repo = "backbay";
  #   rev = "v${version}";
  #   sha256 = lib.fakeSha256;
  # };
  # sourceRoot = "source/crates/aegis-daemon";

  cargoLock = {
    lockFile = ../../../../crates/Cargo.lock;
    # If there are git dependencies:
    # outputHashes = {
    #   "some-crate-0.1.0" = lib.fakeSha256;
    # };
  };

  nativeBuildInputs = [
    pkg-config
  ];

  buildInputs = [
    openssl
    sqlite
  ];

  # Build the daemon and its helper CLIs
  cargoBuildFlags = [
    "--bin" "aegis-daemon"
    "--bin" "aegis-local-exec"
    "--bin" "aegis-microvm-exec"
  ];

  # Run tests
  doCheck = true;
  checkFlags = [
    # Skip integration tests that need network
    "--skip=integration"
  ];

  # Optional features
  buildFeatures = [
    "firecracker" # Enable MicroVM support
  ];

  meta = with lib; {
    description = "Aegis Security Daemon - Policy enforcement for Cyntra";
    homepage = "https://github.com/backbay-labs/platform";
    license = licenses.mit;
    maintainers = [ ];
    mainProgram = "aegis-daemon";
  };
}
