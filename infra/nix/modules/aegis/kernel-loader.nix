# Aegis Kernel Loader NixOS Module
# Privileged service for applying kernel primitives (AppArmor, nftables)
{ config, lib, pkgs, ... }:

with lib;

let
  cfg = config.services.aegis-kernel-loader;
in
{
  options.services.aegis-kernel-loader = {
    enable = mkEnableOption "Aegis Kernel Loader service";

    package = mkOption {
      type = types.package;
      default = pkgs.callPackage ../../../crates/aegis-kernel-loader { };
      description = "The aegis-kernel-loader package to use.";
    };

    socketPath = mkOption {
      type = types.str;
      default = "/run/aegis-kernel-loader/kernel-loader.sock";
      description = "Path to the Unix socket for RPC communication.";
    };

    artifactDir = mkOption {
      type = types.str;
      default = "/var/lib/aegis/artifacts";
      description = "Directory for storing policy artifacts.";
    };

    logLevel = mkOption {
      type = types.enum [ "trace" "debug" "info" "warn" "error" ];
      default = "info";
      description = "Logging level.";
    };

    requireSignedRequests = mkOption {
      type = types.bool;
      default = false;
      description = "Require daemon-signed JSON-RPC requests (Ed25519) for privileged operations.";
    };

    daemonPublicKeyHex = mkOption {
      type = types.nullOr types.str;
      default = null;
      description = "Trusted daemon Ed25519 public key (hex, 32 bytes) used to verify signed requests.";
    };

    daemonPublicKeyFile = mkOption {
      type = types.nullOr types.path;
      default = null;
      description = "Path to a file containing the trusted daemon Ed25519 public key hex (32 bytes).";
    };

    maxAuthSkewMs = mkOption {
      type = types.int;
      default = 60000;
      description = "Maximum allowed clock skew (ms) for signed RPC requests.";
    };
  };

  config = mkIf cfg.enable {
    assertions = [
      {
        assertion = (cfg.daemonPublicKeyHex == null) || (cfg.daemonPublicKeyFile == null);
        message = "services.aegis-kernel-loader: set only one of daemonPublicKeyHex or daemonPublicKeyFile";
      }
    ];

    # Ensure directories exist
    systemd.tmpfiles.rules = [
      "d ${cfg.artifactDir} 0750 root aegis -"
      "d /run/aegis-kernel-loader 0750 root aegis -"
    ];

    # Create aegis group if needed
    users.groups.aegis = { };

    systemd.services.aegis-kernel-loader = {
      description = "Aegis Kernel Loader - Privileged policy loader";
      wantedBy = [ "multi-user.target" ];
      after = [ "network.target" "apparmor.service" ];
      requires = [ "apparmor.service" ];

      serviceConfig = {
        Type = "simple";
        ExecStart = ''
          ${cfg.package}/bin/aegis-kernel-loader \
            --socket ${cfg.socketPath} \
            --artifact-dir ${cfg.artifactDir} \
            ${lib.optionalString cfg.requireSignedRequests "--require-signed-requests"} \
            ${lib.optionalString (cfg.daemonPublicKeyHex != null) "--daemon-public-key-hex ${cfg.daemonPublicKeyHex}"} \
            ${lib.optionalString (cfg.daemonPublicKeyFile != null) "--daemon-public-key-file ${cfg.daemonPublicKeyFile}"} \
            --max-auth-skew-ms ${toString cfg.maxAuthSkewMs} \
            --log-level ${cfg.logLevel}
        '';
        Restart = "always";
        RestartSec = "5s";

        # Security hardening (but still runs as root for kernel primitives)
        ProtectSystem = "strict";
        ProtectHome = true;
        PrivateTmp = true;
        NoNewPrivileges = false; # Needs to apply AppArmor profiles
        ProtectKernelTunables = false; # Needs access for nftables
        ProtectKernelModules = true;
        ProtectControlGroups = false; # May need cgroup access
        ReadWritePaths = [
          "/run/aegis-kernel-loader"
          cfg.artifactDir
          "/etc/apparmor.d"
          "/run/apparmor"
        ];

        # Capability bounding
        CapabilityBoundingSet = [
          "CAP_MAC_ADMIN"    # AppArmor administration
          "CAP_NET_ADMIN"    # nftables rules
          "CAP_SYS_ADMIN"    # AppArmor loading
          "CAP_DAC_OVERRIDE" # Read/write protected paths
        ];
        AmbientCapabilities = [
          "CAP_MAC_ADMIN"
          "CAP_NET_ADMIN"
          "CAP_SYS_ADMIN"
          "CAP_DAC_OVERRIDE"
        ];
      };
    };

    # Ensure AppArmor is enabled
    security.apparmor.enable = true;
  };
}
