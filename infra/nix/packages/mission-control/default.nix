# Mission Control Package
#
# The Electron-based desktop application for Cyntra.
# Provides the operator cockpit UI for agent management.

{ lib
, stdenv
, fetchFromGitHub
, electron
, nodejs_20
, pnpm
, makeWrapper
}:

stdenv.mkDerivation rec {
  pname = "mission-control";
  version = "0.1.0";

  # For development, use local source
  src = ../../../../apps/desktop;

  # Or fetch from GitHub:
  # src = fetchFromGitHub {
  #   owner = "cyntra";
  #   repo = "backbay";
  #   rev = "v${version}";
  #   sha256 = lib.fakeSha256;
  # };
  # sourceRoot = "source/apps/desktop";

  nativeBuildInputs = [
    nodejs_20
    pnpm
    makeWrapper
  ];

  # Use fixed output derivation for node_modules
  # In practice, you'd use something like npmlock2nix or dream2nix

  buildPhase = ''
    export HOME=$TMPDIR
    pnpm install --frozen-lockfile
    pnpm build
  '';

  installPhase = ''
    mkdir -p $out/lib/mission-control
    mkdir -p $out/bin

    cp -r dist/* $out/lib/mission-control/
    cp -r node_modules $out/lib/mission-control/

    # Create wrapper script
    makeWrapper ${electron}/bin/electron $out/bin/mission-control \
      --add-flags "$out/lib/mission-control"
  '';

  meta = with lib; {
    description = "Mission Control - Cyntra desktop application";
    homepage = "https://github.com/backbay-labs/platform";
    license = licenses.mit;
    maintainers = [ ];
    mainProgram = "mission-control";
    platforms = platforms.linux;
  };
}
