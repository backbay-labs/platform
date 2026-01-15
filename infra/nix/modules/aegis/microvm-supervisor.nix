# Aegis MicroVM Supervisor NixOS Module
# Privileged service for spawning Firecracker workcells.
{ config, lib, pkgs, ... }:

with lib;

let
  cfg = config.services.aegis-microvm-supervisor;
in
{
  options.services.aegis-microvm-supervisor = {
    enable = mkEnableOption "Aegis microVM supervisor service";

    package = mkOption {
      type = types.package;
      default = pkgs.callPackage ../../packages/aegis-microvm-supervisor { };
      description = "The aegis-microvm-supervisor package to use.";
    };

    socketPath = mkOption {
      type = types.str;
      default = "/run/aegis/microvm-supervisor.sock";
      description = "Path to the Unix socket for RPC communication.";
    };

    baseDir = mkOption {
      type = types.str;
      default = "/var/lib/aegis/microvm";
      description = "Base directory for microVM state and sockets.";
    };

    firecrackerBin = mkOption {
      type = types.str;
      default = "${pkgs.firecracker}/bin/firecracker";
      description = "Path to the firecracker binary.";
    };

    defaultKernelPath = mkOption {
      type = types.str;
      default = "/var/lib/aegis/vmlinux";
      description = "Default guest kernel image path.";
    };

    defaultRootfsPath = mkOption {
      type = types.str;
      default = "/var/lib/aegis/workcell-rootfs.ext4";
      description = "Default guest root filesystem path.";
    };

    logLevel = mkOption {
      type = types.enum [ "trace" "debug" "info" "warn" "error" ];
      default = "info";
      description = "Logging level.";
    };
  };

  config = mkIf cfg.enable {
    systemd.tmpfiles.rules = [
      "d ${cfg.baseDir} 0750 root aegis -"
    ];

    users.groups.aegis = { };

    systemd.services.aegis-microvm-supervisor = {
      description = "Aegis MicroVM Supervisor - Firecracker workcell manager";
      wantedBy = [ "multi-user.target" ];
      after = [ "network.target" ];

      serviceConfig = {
        Type = "simple";
        ExecStart = ''
          ${cfg.package}/bin/aegis-microvm-supervisor \
            --socket ${cfg.socketPath} \
            --base-dir ${cfg.baseDir} \
            --firecracker-bin ${cfg.firecrackerBin} \
            --default-kernel-path ${cfg.defaultKernelPath} \
            --default-rootfs-path ${cfg.defaultRootfsPath} \
            --log-level ${cfg.logLevel}
        '';
        Restart = "always";
        RestartSec = "2s";

        # Runs as root (needs /dev/kvm access); keep group as aegis so daemon can connect.
        Group = "aegis";
        UMask = "0007";

        # Hardening (keep /dev/kvm available)
        ProtectSystem = "strict";
        ProtectHome = true;
        PrivateTmp = true;
        PrivateDevices = false;
        ProtectKernelModules = true;
        ProtectKernelTunables = true;
        NoNewPrivileges = false;

        # Limit filesystem writes
        ReadWritePaths = [
          "/run/aegis"
          cfg.baseDir
          "/var/lib/aegis"
        ];

        # Device allowlist (KVM)
        DevicePolicy = "closed";
        DeviceAllow = [
          "/dev/kvm rwm"
        ];
      };
    };
  };
}
