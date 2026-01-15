# Security Hardening Module for Aegis Workbench
#
# Implements CIS benchmarks and security best practices.
# This module addresses all known Omarchy security gaps:
#   - LLMNR disabled
#   - Firewall enabled by default
#   - Strong sudo configuration
#   - Kernel hardening
#   - AppArmor/SELinux profiles

{ config, lib, pkgs, ... }:

with lib;

let
  cfg = config.aegis.hardening;

in {
  options.aegis.hardening = {
    enable = mkEnableOption "Aegis security hardening";

    level = mkOption {
      type = types.enum [ "standard" "strict" "paranoid" ];
      default = "strict";
      description = ''
        Hardening level:
        - standard: Basic security (suitable for development)
        - strict: CIS benchmark compliance (recommended)
        - paranoid: Maximum lockdown (may break some tools)
      '';
    };

    firewall = {
      enable = mkOption {
        type = types.bool;
        default = true;
        description = "Enable firewall with deny-by-default policy.";
      };

      allowedTCPPorts = mkOption {
        type = types.listOf types.port;
        default = [ 22 ];  # SSH only by default
        description = "TCP ports to allow inbound.";
      };

      allowedUDPPorts = mkOption {
        type = types.listOf types.port;
        default = [ ];
        description = "UDP ports to allow inbound.";
      };
    };

    kernel = {
      lockModules = mkOption {
        type = types.bool;
        default = true;
        description = "Prevent loading kernel modules after boot.";
      };

      hidePid = mkOption {
        type = types.bool;
        default = true;
        description = "Hide process information from other users.";
      };

      lockdown = mkOption {
        type = types.enum [ "none" "integrity" "confidentiality" ];
        default = "integrity";
        description = "Kernel lockdown mode.";
      };
    };

    ssh = {
      passwordAuth = mkOption {
        type = types.bool;
        default = false;
        description = "Allow password authentication (not recommended).";
      };

      rootLogin = mkOption {
        type = types.enum [ "no" "prohibit-password" "yes" ];
        default = "no";
        description = "Root login policy.";
      };
    };

    sudo = {
      requirePassword = mkOption {
        type = types.bool;
        default = true;
        description = "Require password for sudo.";
      };

      maxTries = mkOption {
        type = types.int;
        default = 3;
        description = "Maximum sudo password attempts before lockout.";
      };

      timestamp_timeout = mkOption {
        type = types.int;
        default = 5;
        description = "Minutes before sudo requires re-authentication.";
      };
    };

    apparmor = {
      enable = mkOption {
        type = types.bool;
        default = true;
        description = "Enable AppArmor mandatory access control.";
      };
    };

    audit = {
      enable = mkOption {
        type = types.bool;
        default = true;
        description = "Enable audit logging.";
      };
    };
  };

  config = mkIf cfg.enable (mkMerge [
    # =========================================================================
    # Base hardening (all levels)
    # =========================================================================
    {
      # Disable LLMNR (Omarchy gap #1)
      services.resolved = {
        enable = true;
        llmnr = "false";
        dnssec = "true";
        extraConfig = ''
          MulticastDNS=false
        '';
      };

      # Disable Avahi/mDNS
      services.avahi.enable = mkDefault false;

      # Firewall (Omarchy gap #2)
      networking.firewall = mkIf cfg.firewall.enable {
        enable = true;
        allowedTCPPorts = cfg.firewall.allowedTCPPorts;
        allowedUDPPorts = cfg.firewall.allowedUDPPorts;
        # Deny all by default
        rejectPackets = true;
        logRefusedConnections = true;
      };

      # Strong sudo configuration (Omarchy gap #3)
      security.sudo = {
        enable = true;
        execWheelOnly = true;
        extraConfig = ''
          # Limit password attempts
          Defaults passwd_tries=${toString cfg.sudo.maxTries}
          Defaults timestamp_timeout=${toString cfg.sudo.timestamp_timeout}
          
          # Security options
          Defaults requiretty
          Defaults use_pty
          Defaults logfile="/var/log/sudo.log"
          Defaults log_input,log_output
          Defaults iolog_dir="/var/log/sudo-io/%{user}"
          
          # Prevent environment pollution
          Defaults env_reset
          Defaults secure_path="/run/current-system/sw/bin:/nix/var/nix/profiles/default/bin"
        '';
      };

      # SSH hardening
      services.openssh = {
        enable = true;
        settings = {
          PasswordAuthentication = cfg.ssh.passwordAuth;
          PermitRootLogin = cfg.ssh.rootLogin;
          X11Forwarding = false;
          AllowTcpForwarding = false;
          AllowAgentForwarding = false;
          MaxAuthTries = 3;
          ClientAliveInterval = 300;
          ClientAliveCountMax = 2;
        };
        extraConfig = ''
          # Use strong algorithms only
          KexAlgorithms curve25519-sha256@libssh.org,diffie-hellman-group-exchange-sha256
          Ciphers chacha20-poly1305@openssh.com,aes256-gcm@openssh.com
          MACs hmac-sha2-512-etm@openssh.com,hmac-sha2-256-etm@openssh.com
        '';
      };

      # Fail2ban for SSH protection
      services.fail2ban = {
        enable = true;
        maxretry = 3;
        bantime = "1h";
        bantime-increment.enable = true;
      };

      # Disable unnecessary services
      services.printing.enable = mkDefault false;
      services.cups.enable = mkDefault false;

      # Disable core dumps
      systemd.coredump.enable = false;
      security.pam.loginLimits = [
        { domain = "*"; type = "hard"; item = "core"; value = "0"; }
      ];

      # Kernel sysctl hardening
      boot.kernel.sysctl = {
        # Network hardening
        "net.ipv4.conf.all.accept_redirects" = 0;
        "net.ipv4.conf.default.accept_redirects" = 0;
        "net.ipv4.conf.all.secure_redirects" = 0;
        "net.ipv4.conf.default.secure_redirects" = 0;
        "net.ipv4.conf.all.send_redirects" = 0;
        "net.ipv4.conf.default.send_redirects" = 0;
        "net.ipv4.conf.all.accept_source_route" = 0;
        "net.ipv4.conf.default.accept_source_route" = 0;
        "net.ipv4.conf.all.log_martians" = 1;
        "net.ipv4.conf.default.log_martians" = 1;
        "net.ipv4.icmp_echo_ignore_broadcasts" = 1;
        "net.ipv4.icmp_ignore_bogus_error_responses" = 1;
        "net.ipv4.tcp_syncookies" = 1;
        "net.ipv4.tcp_rfc1337" = 1;

        # IPv6 hardening
        "net.ipv6.conf.all.accept_redirects" = 0;
        "net.ipv6.conf.default.accept_redirects" = 0;
        "net.ipv6.conf.all.accept_source_route" = 0;
        "net.ipv6.conf.default.accept_source_route" = 0;

        # Kernel hardening
        "kernel.kptr_restrict" = 2;
        "kernel.dmesg_restrict" = 1;
        "kernel.printk" = "3 3 3 3";
        "kernel.unprivileged_bpf_disabled" = 1;
        "net.core.bpf_jit_harden" = 2;
        "kernel.yama.ptrace_scope" = 2;
        "kernel.kexec_load_disabled" = 1;
        "kernel.sysrq" = 0;

        # Filesystem hardening
        "fs.protected_hardlinks" = 1;
        "fs.protected_symlinks" = 1;
        "fs.protected_fifos" = 2;
        "fs.protected_regular" = 2;
        "fs.suid_dumpable" = 0;
      };

      # Boot parameters
      boot.kernelParams = [
        # Disable legacy vsyscall
        "vsyscall=none"
        # Randomize kernel stack offset
        "randomize_kstack_offset=on"
        # Initialize variables on stack
        "init_on_alloc=1"
        "init_on_free=1"
        # Page allocator randomization
        "page_alloc.shuffle=1"
        # Disable debugfs
        "debugfs=off"
      ];

      # Password policy
      security.pam.services.passwd.rules.password = {
        pwquality = {
          control = "required";
          modulePath = "${pkgs.libpwquality}/lib/security/pam_pwquality.so";
          settings = {
            retry = 3;
            minlen = 12;
            dcredit = -1;
            ucredit = -1;
            ocredit = -1;
            lcredit = -1;
            minclass = 3;
            maxrepeat = 3;
          };
        };
      };

      # Install security tools
      environment.systemPackages = with pkgs; [
        # Intrusion detection
        aide
        rkhunter
        chkrootkit
        # Auditing
        lynis
        # Network security
        nmap
        tcpdump
        wireshark-cli
      ];
    }

    # =========================================================================
    # Strict level (CIS benchmark compliance)
    # =========================================================================
    (mkIf (cfg.level == "strict" || cfg.level == "paranoid") {
      # AppArmor
      security.apparmor = mkIf cfg.apparmor.enable {
        enable = true;
      };

      # Audit daemon
      security.auditd.enable = cfg.audit.enable;
      security.audit = mkIf cfg.audit.enable {
        enable = true;
        rules = [
          # Log all executions
          "-a always,exit -F arch=b64 -S execve -k exec"
          # Log privileged commands
          "-a always,exit -F path=/usr/bin/sudo -F perm=x -F auid>=1000 -F auid!=4294967295 -k privileged"
          # Log file modifications in sensitive areas
          "-w /etc/passwd -p wa -k passwd_changes"
          "-w /etc/shadow -p wa -k shadow_changes"
          "-w /etc/sudoers -p wa -k sudoers_changes"
          "-w /var/lib/aegis -p wa -k aegis_changes"
        ];
      };

      # Kernel module loading restriction
      security.lockKernelModules = cfg.kernel.lockModules;

      # Hide processes from other users
      boot.specialFileSystems."/proc".options = mkIf cfg.kernel.hidePid [
        "hidepid=2"
        "gid=${toString config.users.groups.wheel.gid}"
      ];

      # Kernel lockdown
      boot.kernelParams = mkIf (cfg.kernel.lockdown != "none") [
        "lockdown=${cfg.kernel.lockdown}"
      ];

      # Disable USB storage (can be overridden)
      boot.blacklistedKernelModules = [
        "usb-storage"
        "firewire-core"
        "thunderbolt"
      ];
    })

    # =========================================================================
    # Paranoid level (maximum lockdown)
    # =========================================================================
    (mkIf (cfg.level == "paranoid") {
      # Mandatory access control with SELinux
      # Note: This may break some applications
      # boot.kernelPatches = [ ... ];  # SELinux patches if needed

      # Disable all network unless explicitly allowed
      networking.firewall.allowPing = false;

      # Restrict user namespaces
      boot.kernel.sysctl."user.max_user_namespaces" = 0;

      # Disable unprivileged user namespace cloning
      security.unprivilegedUsernsClone = false;

      # Additional kernel hardening
      boot.kernelParams = [
        "slab_nomerge"
        "slub_debug=FZP"
        "spec_store_bypass_disable=on"
        "spectre_v2=on"
        "l1tf=full,force"
        "mds=full,nosmt"
      ];

      # Warning banner
      services.openssh.banner = ''

        ╔═══════════════════════════════════════════════════════════════════╗
        ║  AEGIS WORKBENCH - PARANOID MODE                                  ║
        ║                                                                   ║
        ║  This system is configured for maximum security.                  ║
        ║  All activity is logged and monitored.                           ║
        ║  Unauthorized access is prohibited.                               ║
        ╚═══════════════════════════════════════════════════════════════════╝

      '';
    })
  ]);
}
