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
      default = "/run/aegis/kernel-loader.sock";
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
  };

  config = mkIf cfg.enable {
    # Ensure directories exist
    systemd.tmpfiles.rules = [
      "d ${cfg.artifactDir} 0750 root aegis -"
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
          "/run/aegis"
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
