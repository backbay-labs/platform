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

  # For development, use local source
  src = ../../../../crates/cyntra-core;

  # Or fetch from GitHub:
  # src = fetchFromGitHub {
  #   owner = "cyntra";
  #   repo = "glia-fab";
  #   rev = "v${version}";
  #   sha256 = lib.fakeSha256;
  # };
  # sourceRoot = "source/crates/cyntra-core";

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

  # Build only the aegis-daemon binary
  cargoBuildFlags = [ "--bin" "cyntra-cli" ];

  # Rename the binary
  postInstall = ''
    mv $out/bin/cyntra-cli $out/bin/aegis-daemon
  '';

  # Run tests
  doCheck = true;
  checkFlags = [
    # Skip integration tests that need network
    "--skip=integration"
  ];

  meta = with lib; {
    description = "Aegis Security Daemon - Policy enforcement for Cyntra";
    homepage = "https://github.com/cyntra/glia-fab";
    license = licenses.mit;
    maintainers = [ ];
    mainProgram = "aegis-daemon";
  };
}
