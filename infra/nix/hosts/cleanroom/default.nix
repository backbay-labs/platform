# Aegis Cleanroom Configuration
#
# Maximum isolation for enterprise security work.
# Air-gapped capable, full audit trail, compliance-ready.

{ config, lib, pkgs, ... }:

{
  imports = [
    ../workbench/hardware-configuration.nix
  ];

  # System identity
  networking.hostName = "aegis-cleanroom";
  system.stateVersion = "24.05";

  # Boot - verified boot chain
  boot.loader = {
    systemd-boot.enable = true;
    efi.canTouchEfiVariables = true;
    timeout = 5;
  };

  boot.kernelPackages = pkgs.linuxPackages_hardened;

  # Timezone
  time.timeZone = "UTC";
  i18n.defaultLocale = "en_US.UTF-8";

  # Networking - can be disabled for air-gap
  networking = {
    networkmanager.enable = false;  # No automatic network
    wireless.enable = false;
    useDHCP = false;
    # Enable specific interface manually if needed
    # interfaces.eth0.useDHCP = true;
  };

  # Security analyst user
  users.users.analyst = {
    isNormalUser = true;
    description = "Security Analyst";
    extraGroups = [ "wheel" "cyntra" ];
    shell = pkgs.zsh;
    initialHashedPassword = "$6$rounds=500000$cleanroom$placeholderplaceholderplaceholderplaceholderplaceholderplaceholder";
  };

  # Strict sudo with MFA placeholder
  security.sudo = {
    enable = true;
    wheelNeedsPassword = true;
    extraConfig = ''
      Defaults passwd_tries=3
      Defaults timestamp_timeout=0
      Defaults requiretty
      Defaults logfile="/var/log/sudo.log"
      Defaults log_input,log_output
    '';
  };

  # =========================================================================
  # Aegis - Enterprise Policy
  # =========================================================================

  services.aegis = {
    enable = true;
    logLevel = "debug";  # Full logging

    policy = {
      egressMode = "deny_all";
      allowedDomains = [ ];
      allowedWriteRoots = [
        "/home/analyst"
        "/var/lib/cyntra"
      ];
      forbiddenPaths = [
        "/etc/passwd"
        "/etc/shadow"
        "/etc/sudoers"
        "/root"
        "/.ssh"
      ];
      allowTools = [
        "python" "python3"
        "bash"
      ];
      onViolation = "escalate";  # Always escalate in cleanroom
    };

    kernel = {
      enable = true;
      port = 8420;
    };

    providers = {
      local.enable = false;
      microvm.enable = true;
    };
  };

  # =========================================================================
  # Paranoid Hardening
  # =========================================================================

  aegis.hardening = {
    enable = true;
    level = "paranoid";

    firewall = {
      enable = true;
      allowedTCPPorts = [ ];  # No inbound
      allowedUDPPorts = [ ];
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

    apparmor.enable = true;
    audit.enable = true;
  };

  # =========================================================================
  # No Desktop (Terminal Only)
  # =========================================================================

  # Terminal-only interface
  services.xserver.enable = false;

  # Console-based login
  services.getty = {
    autologinUser = null;  # Require login
    greetingLine = ''
      ╔═══════════════════════════════════════════════════════════════════╗
      ║           AEGIS CLEANROOM - ENTERPRISE SECURITY MODE              ║
      ║                                                                   ║
      ║  This is a restricted environment. All activity is logged.       ║
      ║  Unauthorized access is prohibited and will be prosecuted.       ║
      ╚═══════════════════════════════════════════════════════════════════╝
    '';
  };

  # =========================================================================
  # Ranges - Cleanroom Mode
  # =========================================================================

  aegis.ranges = {
    enable = true;
    hypervisor = "firecracker";

    workcells = {
      enable = true;
      maxConcurrent = 1;
      networkMode = "isolated";
    };

    templates = {
      attackRange.enable = false;  # No offensive tools in cleanroom
      ghidraWorkbench.enable = true;
      ctfJeopardy.enable = false;
    };
  };

  # =========================================================================
  # Minimal Packages
  # =========================================================================

  environment.systemPackages = with pkgs; [
    # Core
    coreutils
    bash
    zsh
    vim
    neovim
    tmux

    # Security analysis (defensive only)
    ghidra
    radare2
    binwalk
    file
    hexdump

    # Forensics
    volatility3
    sleuthkit
    foremost
    
    # Network analysis (passive)
    wireshark-cli
    tcpdump
    tshark

    # Logging
    lnav
    journalctl
  ];

  # Audit everything
  security.auditd.enable = true;
  security.audit = {
    enable = true;
    rules = [
      # Log all commands
      "-a always,exit -F arch=b64 -S execve -k commands"
      # Log file access
      "-w /home -p rwxa -k home_access"
      "-w /var/lib/cyntra -p rwxa -k cyntra_access"
      "-w /var/lib/aegis -p rwxa -k aegis_access"
      # Log network (if enabled)
      "-a always,exit -F arch=b64 -S connect -k network"
      "-a always,exit -F arch=b64 -S accept -k network"
    ];
  };

  # Send logs to remote syslog (when connected)
  services.rsyslogd = {
    enable = true;
    extraConfig = ''
      # Forward to SIEM when network available
      # *.* @@siem.internal:514
    '';
  };

  nix.settings = {
    experimental-features = [ "nix-command" "flakes" ];
  };

  nixpkgs.config.allowUnfree = false;
}
