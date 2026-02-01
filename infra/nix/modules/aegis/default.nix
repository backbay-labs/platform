# Aegis Security Daemon Module
#
# Provides policy enforcement, execution monitoring, and ledger integration
# for Cyntra workcells and agent execution.
#
# This module mirrors the SecurityPolicy schema from:
#   kernel/src/cyntra/manifests/schema.py
#   docs/specs/cyntra-aegis-edr.md

{ config, lib, pkgs, ... }:

with lib;

let
  cfg = config.services.aegis;

  # Security policy types matching Cyntra's schema
  egressModeType = types.enum [ "deny_all" "allowlist" "open" ];
  violationActionType = types.enum [ "cancel" "isolate" "revoke" "escalate" "speculate_vote" ];

  # Generate aegis config file
  aegisConfigFile = pkgs.writeText "aegis-config.json" (builtins.toJSON {
    daemon = {
      socket_path = cfg.socketPath;
      log_level = cfg.logLevel;
      ledger_path = cfg.ledgerPath;
      identity_seed_file = cfg.identitySeedFile;
    };
    policy = {
      egress_mode = cfg.policy.egressMode;
      allowed_domains = cfg.policy.allowedDomains;
      allowed_ip_cidrs = cfg.policy.allowedIpCidrs;
      deny_domains = cfg.policy.denyDomains;
      allowed_write_roots = cfg.policy.allowedWriteRoots;
      forbidden_paths = cfg.policy.forbiddenPaths;
      deny_exec_patterns = cfg.policy.denyExecPatterns;
      allow_tools = cfg.policy.allowTools;
      on_violation = cfg.policy.onViolation;
    };
    guards = {
      forbidden_path = cfg.guards.forbiddenPath;
      egress_allowlist = cfg.guards.egressAllowlist;
      mcp_tool = cfg.guards.mcpTool;
      secret_leak = cfg.guards.secretLeak;
      patch_integrity = cfg.guards.patchIntegrity;
    };
    providers = {
      local = cfg.providers.local.enable;
      e2b = cfg.providers.e2b.enable;
      modal = cfg.providers.modal.enable;
      microvm = cfg.providers.microvm.enable;
    };
    aegisnet = {
      enabled = cfg.aegisnet.enable;
      nats_url = cfg.aegisnet.natsUrl;
      run_receipt_subject = cfg.aegisnet.runReceiptSubject;
      policy_subject = cfg.aegisnet.policySubject;
    };
  });

in {
  imports = [
    ./kernel-loader.nix
    ./microvm-supervisor.nix
  ];

  options.services.aegis = {
    enable = mkEnableOption "Aegis security daemon for Cyntra";

    package = mkOption {
      type = types.package;
      default = pkgs.callPackage ../../packages/aegis-daemon { };
      description = "The aegis-daemon package to use.";
    };

    socketPath = mkOption {
      type = types.path;
      default = "/run/aegis/aegis.sock";
      description = "Unix socket path for daemon communication.";
    };

    logLevel = mkOption {
      type = types.enum [ "trace" "debug" "info" "warn" "error" ];
      default = "info";
      description = "Logging verbosity level.";
    };

    ledgerPath = mkOption {
      type = types.path;
      default = "/var/lib/aegis/ledger";
      description = "Path for persistent ledger storage.";
    };

    identitySeedFile = mkOption {
      type = types.nullOr types.path;
      default = "/var/lib/aegis/identity/daemon_ed25519.seed";
      description = "Path to a file containing the daemon Ed25519 seed (hex). If set, the daemon will create it on first start.";
    };

    aegisnet = {
      enable = mkEnableOption "Publish run receipts to AegisNet (NATS)";

      natsUrl = mkOption {
        type = types.str;
        default = "nats://aegisnet-nats.aegisnet.svc.cluster.local:4222";
        description = "NATS server URL for AegisNet publishing.";
      };

      runReceiptSubject = mkOption {
        type = types.str;
        default = "aegis.spine.envelope.run_receipt.v1";
        description = "NATS subject for run receipt SignedEnvelopes.";
      };

      policySubject = mkOption {
        type = types.str;
        default = "aegis.spine.envelope.policy.v1";
        description = "NATS subject for policy SignedEnvelopes.";
      };
    };

    # Security Policy Options (mirrors SecurityPolicy from kernel)
    policy = {
      egressMode = mkOption {
        type = egressModeType;
        default = "allowlist";
        description = ''
          Network egress policy:
          - deny_all: Block all outbound connections
          - allowlist: Only allow specified domains/CIDRs
          - open: Allow all (not recommended)
        '';
      };

      allowedDomains = mkOption {
        type = types.listOf types.str;
        default = [
          "api.openai.com"
          "api.anthropic.com"
          "github.com"
          "api.github.com"
        ];
        description = "Domains allowed for outbound connections.";
      };

      allowedIpCidrs = mkOption {
        type = types.listOf types.str;
        default = [ ];
        description = "IP CIDR ranges allowed for outbound connections.";
      };

      denyDomains = mkOption {
        type = types.listOf types.str;
        default = [ ];
        description = "Domains explicitly blocked (overrides allowlist).";
      };

      allowedWriteRoots = mkOption {
        type = types.listOf types.str;
        default = [
          "/home"
          "/tmp"
          "/var/lib/cyntra"
        ];
        description = "Filesystem paths where writes are permitted.";
      };

      forbiddenPaths = mkOption {
        type = types.listOf types.str;
        default = [
          "/etc/passwd"
          "/etc/shadow"
          "/etc/sudoers"
          "/root"
          "/.ssh"
        ];
        description = "Paths that must never be read or written.";
      };

      denyExecPatterns = mkOption {
        type = types.listOf types.str;
        default = [
          "rm -rf /"
          "mkfs"
          "dd if=/dev/zero"
          "> /dev/sd"
        ];
        description = "Command patterns that trigger immediate containment.";
      };

      allowTools = mkOption {
        type = types.listOf types.str;
        default = [
          "bash"
          "git"
          "python"
          "node"
          "cargo"
          "blender"
        ];
        description = "MCP tools/commands allowed for execution.";
      };

      onViolation = mkOption {
        type = violationActionType;
        default = "cancel";
        description = ''
          Action to take on policy violation:
          - cancel: Stop the current execution
          - isolate: Disable network/quarantine sandbox
          - revoke: Revoke secrets and prevent injection
          - escalate: Mark for manual review
          - speculate_vote: Reroute to speculate+vote
        '';
      };
    };

    # Guard Configuration
    guards = {
      forbiddenPath = mkOption {
        type = types.bool;
        default = true;
        description = "Enable ForbiddenPathGuard (reject writes to forbidden paths).";
      };

      egressAllowlist = mkOption {
        type = types.bool;
        default = true;
        description = "Enable EgressAllowlistGuard (reject connections outside allowlist).";
      };

      mcpTool = mkOption {
        type = types.bool;
        default = true;
        description = "Enable MCPToolGuard (reject unauthorized tool invocations).";
      };

      secretLeak = mkOption {
        type = types.bool;
        default = true;
        description = "Enable SecretLeakGuard (detect secrets in outputs).";
      };

      patchIntegrity = mkOption {
        type = types.bool;
        default = true;
        description = "Enable PatchIntegrityGuard (validate patch safety).";
      };
    };

    # Provider Configuration
    providers = {
      local = {
        enable = mkOption {
          type = types.bool;
          default = true;
          description = "Enable local workcell execution.";
        };
      };

      e2b = {
        enable = mkOption {
          type = types.bool;
          default = false;
          description = "Enable E2B cloud sandbox provider.";
        };
      };

      modal = {
        enable = mkOption {
          type = types.bool;
          default = false;
          description = "Enable Modal container provider.";
        };
      };

      microvm = {
        enable = mkOption {
          type = types.bool;
          default = true;
          description = "Enable microVM workcell isolation.";
        };
      };
    };

    # Cyntra Kernel Integration
    kernel = {
      enable = mkOption {
        type = types.bool;
        default = true;
        description = "Enable Cyntra kernel service.";
      };

      port = mkOption {
        type = types.port;
        default = 8420;
        description = "Port for Cyntra kernel API.";
      };

      dataDir = mkOption {
        type = types.path;
        default = "/var/lib/cyntra";
        description = "Data directory for Cyntra runs and artifacts.";
      };
    };
  };

  config = mkIf cfg.enable {
    # Create required directories
    systemd.tmpfiles.rules = [
      "d /run/aegis 0750 aegis aegis -"
      "d /var/lib/aegis 0750 aegis aegis -"
      "d /var/lib/aegis/ledger 0750 aegis aegis -"
      "d /var/lib/aegis/identity 0750 aegis aegis -"
      "d /var/lib/cyntra 0750 cyntra cyntra -"
      "d /var/lib/cyntra/runs 0750 cyntra cyntra -"
    ];

    # Aegis daemon service
    systemd.services.aegis-daemon = {
      description = "Aegis Security Daemon";
      wantedBy = [ "multi-user.target" ];
      after = [ "network.target" ];

      serviceConfig = {
        Type = "notify";
        ExecStart = "${cfg.package}/bin/aegis-daemon --config ${aegisConfigFile}";
        Restart = "on-failure";
        RestartSec = 5;

        # Security hardening
        User = "aegis";
        Group = "aegis";
        NoNewPrivileges = true;
        ProtectSystem = "strict";
        ProtectHome = true;
        PrivateTmp = true;
        PrivateDevices = true;
        ProtectKernelTunables = true;
        ProtectKernelModules = true;
        ProtectControlGroups = true;
        RestrictAddressFamilies = [ "AF_UNIX" "AF_INET" "AF_INET6" ];
        RestrictNamespaces = true;
        LockPersonality = true;
        MemoryDenyWriteExecute = true;
        RestrictRealtime = true;
        RestrictSUIDSGID = true;
        SystemCallArchitectures = "native";
        SystemCallFilter = [ "@system-service" "~@privileged" "~@resources" ];

        # Allow socket creation
        RuntimeDirectory = "aegis";
        RuntimeDirectoryMode = "0750";
        StateDirectory = "aegis";
        StateDirectoryMode = "0750";
      };
    };

    # Privileged helpers
    services.aegis-kernel-loader.enable = true;
    services.aegis-microvm-supervisor.enable = cfg.providers.microvm.enable;

    # Cyntra kernel service (if enabled)
    systemd.services.cyntra-kernel = mkIf cfg.kernel.enable {
      description = "Cyntra Development Kernel";
      wantedBy = [ "multi-user.target" ];
      after = [ "network.target" "aegis-daemon.service" ];
      requires = [ "aegis-daemon.service" ];

      environment = {
        CYNTRA_DATA_DIR = cfg.kernel.dataDir;
        CYNTRA_AEGIS_SOCKET = cfg.socketPath;
        CYNTRA_PORT = toString cfg.kernel.port;
      };

      serviceConfig = {
        Type = "simple";
        ExecStart = "${pkgs.callPackage ../../packages/cyntra-kernel { }}/bin/cyntra-kernel serve --port ${toString cfg.kernel.port}";
        Restart = "on-failure";
        RestartSec = 5;

        User = "cyntra";
        Group = "cyntra";
        NoNewPrivileges = true;
        ProtectSystem = "strict";
        PrivateTmp = true;
        ReadWritePaths = [ cfg.kernel.dataDir ];

        StateDirectory = "cyntra";
        StateDirectoryMode = "0750";
      };
    };

    # Users and groups
    users.users.aegis = {
      isSystemUser = true;
      group = "aegis";
      description = "Aegis daemon user";
    };
    users.groups.aegis = { };

    users.users.cyntra = {
      isSystemUser = true;
      group = "cyntra";
      description = "Cyntra kernel user";
      extraGroups = [ "aegis" ];
    };
    users.groups.cyntra = { };

    # Environment variables for CLI tools
    environment.variables = {
      AEGIS_SOCKET = cfg.socketPath;
      CYNTRA_KERNEL_URL = "http://localhost:${toString cfg.kernel.port}";
    };

    # PolicyKit rules for aegis
    security.polkit.extraConfig = ''
      // Allow cyntra group to interact with aegis daemon
      polkit.addRule(function(action, subject) {
        if (action.id == "org.cyntra.aegis.run" &&
            subject.isInGroup("cyntra")) {
          return polkit.Result.YES;
        }
      });
    '';
  };
}
