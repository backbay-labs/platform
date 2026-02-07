# Aegis Agent Package
#
# Guest-side agent for microVM workcells that communicates
# with the host aegis-daemon via vsock.

{ lib
, rustPlatform
, pkg-config
}:

rustPlatform.buildRustPackage rec {
  pname = "aegis-agent";
  version = "0.1.0";

  # For development, use local source (the aegis-agent crate)
  src = ../../../../crates/aegis-agent;

  cargoLock = {
    lockFile = ../../../../crates/Cargo.lock;
  };

  nativeBuildInputs = [
    pkg-config
  ];

  buildInputs = [
    # vsock requires kernel headers but no additional libs
  ];

  # Build the aegis-agent binary
  cargoBuildFlags = [ "--bin" "aegis-agent" ];

  # Run tests
  doCheck = true;
  checkFlags = [
    # Skip tests that need vsock device
    "--skip=vsock"
  ];

  meta = with lib; {
    description = "Aegis Agent - Guest-side agent for microVM workcells";
    homepage = "https://github.com/backbay-labs/platform";
    license = licenses.mit;
    maintainers = [ ];
    mainProgram = "aegis-agent";
    # Only works on Linux (vsock is Linux-only)
    platforms = platforms.linux;
  };
}
