# Aegis Tournament Mode Configuration
#
# Minimal, hardened configuration optimized for CTF/tournament events.
# No dev tools, maximum isolation, deterministic execution.

{ config, lib, pkgs, ... }:

{
  imports = [
    ../workbench/hardware-configuration.nix
  ];

  # System identity
  networking.hostName = "aegis-tournament";
  system.stateVersion = "24.05";

  # Boot - fast startup
  boot.loader = {
    systemd-boot.enable = true;
    efi.canTouchEfiVariables = true;
    timeout = 1;  # Minimize boot menu delay
  };

  boot.kernelPackages = pkgs.linuxPackages_latest;

  # Timezone
  time.timeZone = "UTC";
  i18n.defaultLocale = "en_US.UTF-8";

  # Networking - minimal
  networking = {
    networkmanager.enable = true;
  };

  # Tournament operator user
  users.users.competitor = {
    isNormalUser = true;
    description = "Tournament Competitor";
    extraGroups = [ "cyntra" ];
    shell = pkgs.bash;  # Simple shell only
    initialHashedPassword = "$6$rounds=500000$tournament$placeholderplaceholderplaceholderplaceholderplaceholderplaceholder";
  };

  # No sudo for competitors
  security.sudo.enable = true;
  security.sudo.extraRules = [
    {
      users = [ "competitor" ];
      commands = [ ];  # No sudo access
    }
  ];

  # =========================================================================
  # Aegis - Strict Tournament Policy
  # =========================================================================

  services.aegis = {
    enable = true;
    logLevel = "info";

    policy = {
      egressMode = "deny_all";  # No network for competitors
      allowedDomains = [ ];
      forbiddenPaths = [
        "/etc"
        "/root"
        "/home/root"
        "/.ssh"
        "/var/lib/aegis"
      ];
      allowTools = [
        "python" "python3"
        "node"
        "bash"
      ];
      onViolation = "cancel";
    };

    kernel = {
      enable = true;
      port = 8420;
    };

    providers = {
      local.enable = false;  # All execution in microVMs
      microvm.enable = true;
    };
  };

  # =========================================================================
  # Maximum Hardening
  # =========================================================================

  aegis.hardening = {
    enable = true;
    level = "paranoid";

    firewall = {
      enable = true;
      allowedTCPPorts = [ ];  # No inbound
    };

    ssh = {
      passwordAuth = false;
      rootLogin = "no";
    };

    kernel = {
      lockModules = true;
      hidePid = true;
      lockdown = "confidentiality";
    };
  };

  # =========================================================================
  # No Desktop (headless or minimal)
  # =========================================================================

  # Option 1: Headless
  # services.xserver.enable = false;

  # Option 2: Minimal terminal-only UI
  services.getty.autologinUser = "competitor";

  # =========================================================================
  # Ranges - Tournament Mode
  # =========================================================================

  aegis.ranges = {
    enable = true;
    hypervisor = "firecracker";

    workcells = {
      enable = true;
      maxConcurrent = 1;  # One at a time
      networkMode = "isolated";  # No network in workcells
    };

    templates = {
      attackRange.enable = true;
      ghidraWorkbench.enable = true;
      ctfJeopardy.enable = true;
    };
  };

  # =========================================================================
  # Minimal Packages
  # =========================================================================

  environment.systemPackages = with pkgs; [
    # Core only
    coreutils
    bash
    vim
    tmux
    git

    # Competition tools (in restricted mode)
    python311
    nodejs_20
  ];

  # Deterministic builds
  nix.settings = {
    experimental-features = [ "nix-command" "flakes" ];
  };

  nixpkgs.config.allowUnfree = false;  # No unfree in tournament
}
