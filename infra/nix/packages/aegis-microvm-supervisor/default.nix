# Aegis MicroVM Supervisor Package
#
# Privileged service that spawns and manages Firecracker workcells.

{ lib
, rustPlatform
}:

rustPlatform.buildRustPackage rec {
  pname = "aegis-microvm-supervisor";
  version = "0.1.0";

  src = ../../../../crates/aegis-microvm-supervisor;

  cargoLock = {
    lockFile = ../../../../crates/Cargo.lock;
  };

  cargoBuildFlags = [ "--bin" "aegis-microvm-supervisor" ];

  doCheck = true;

  meta = with lib; {
    description = "Aegis MicroVM Supervisor - Privileged Firecracker workcell manager";
    homepage = "https://github.com/backbay-labs/platform";
    license = licenses.mit;
    maintainers = [ ];
    mainProgram = "aegis-microvm-supervisor";
  };
}

