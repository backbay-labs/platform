# Range and MicroVM Module
#
# Provides declarative configuration for:
# - Workcell microVMs (isolated agent execution)
# - Tournament ranges (Attack Range templates)
# - Ghidra workbenches (RE challenge environments)

{ config, lib, pkgs, ... }:

with lib;

let
  cfg = config.aegis.ranges;

  # Base microVM configuration
  baseMicrovmConfig = {
    hypervisor = cfg.hypervisor;
    vcpu = 2;
    mem = 2048;
    user = "microvm";
    interfaces = [];
    volumes = [];
  };

in {
  options.aegis.ranges = {
    enable = mkEnableOption "Aegis ranges and workcell microVMs";

    hypervisor = mkOption {
      type = types.enum [ "qemu" "firecracker" "cloud-hypervisor" "kvmtool" ];
      default = "firecracker";
      description = ''
        Hypervisor for microVMs:
        - firecracker: Fastest boot, best for ephemeral workcells
        - qemu: Most compatible, best for complex ranges
        - cloud-hypervisor: Good balance
      '';
    };

    workcells = {
      enable = mkOption {
        type = types.bool;
        default = true;
        description = "Enable microVM-based workcells for agent execution.";
      };

      baseImage = mkOption {
        type = types.path;
        default = null;
        description = "Base filesystem image for workcells.";
      };

      maxConcurrent = mkOption {
        type = types.int;
        default = 4;
        description = "Maximum concurrent workcell VMs.";
      };

      defaultMem = mkOption {
        type = types.int;
        default = 2048;
        description = "Default memory (MB) per workcell.";
      };

      defaultVcpu = mkOption {
        type = types.int;
        default = 2;
        description = "Default vCPUs per workcell.";
      };

      networkMode = mkOption {
        type = types.enum [ "isolated" "nat" "bridge" ];
        default = "nat";
        description = ''
          Network mode for workcells:
          - isolated: No network access
          - nat: Outbound via host NAT (with Aegis proxy)
          - bridge: Full network access (not recommended)
        '';
      };
    };

    templates = {
      attackRange = {
        enable = mkOption {
          type = types.bool;
          default = true;
          description = "Enable Attack Range template.";
        };
      };

      ghidraWorkbench = {
        enable = mkOption {
          type = types.bool;
          default = true;
          description = "Enable Ghidra workbench template.";
        };
      };

      ctfJeopardy = {
        enable = mkOption {
          type = types.bool;
          default = true;
          description = "Enable CTF Jeopardy template.";
        };
      };
    };
  };

  config = mkIf cfg.enable {
    # Install microvm.nix host support
    # (This is typically done by importing microvm.nixosModules.host in the flake)

    # Firecracker requires KVM
    boot.kernelModules = [ "kvm-intel" "kvm-amd" ];
    virtualisation.libvirtd.enable = true;

    # Network configuration for microVMs
    networking.nat = mkIf (cfg.workcells.networkMode == "nat") {
      enable = true;
      internalInterfaces = [ "microvm" ];
      externalInterface = "eth0";  # Adjust as needed
    };

    # Bridge for microVMs
    networking.bridges = mkIf (cfg.workcells.networkMode == "bridge") {
      microvm = {
        interfaces = [ ];
      };
    };

    # Create range directories
    systemd.tmpfiles.rules = [
      "d /var/lib/aegis/ranges 0750 aegis aegis -"
      "d /var/lib/aegis/workcells 0750 aegis aegis -"
      "d /var/lib/aegis/templates 0750 aegis aegis -"
    ];

    # Install range management tools
    environment.systemPackages = with pkgs; [
      # VM management
      qemu
      qemu_kvm
      libvirt
      virt-manager

      # Attack Range dependencies
      terraform
      ansible
      packer

      # Security analysis tools
      ghidra
      radare2
      binwalk
      volatility3

      # Detection engineering
      yara
      sigma-cli
      
      # Network analysis
      wireshark
      tcpdump
      nmap
      masscan
    ];

    # Define microVM configurations for ranges
    microvm.vms = mkIf cfg.workcells.enable {
      # Workcell template VM
      workcell-template = {
        config = { config, pkgs, ... }: {
          system.stateVersion = "24.05";
          
          # Minimal system for agent execution
          networking.hostName = "workcell";
          
          # Python + Node for agent execution
          environment.systemPackages = with pkgs; [
            python311
            python311Packages.pip
            nodejs_20
            git
            curl
            jq
          ];

          # Aegis agent service
          systemd.services.aegis-agent = {
            description = "Aegis Workcell Agent";
            wantedBy = [ "multi-user.target" ];
            serviceConfig = {
              Type = "simple";
              ExecStart = "/run/current-system/sw/bin/aegis-agent";
              Restart = "always";
            };
          };

          # No SSH, no unnecessary services
          services.openssh.enable = false;
          
          # Read-only root
          fileSystems."/" = {
            device = "rootfs";
            fsType = "9p";
            options = [ "trans=virtio" "version=9p2000.L" ];
          };
        };

        hypervisor = cfg.hypervisor;
        vcpu = cfg.workcells.defaultVcpu;
        mem = cfg.workcells.defaultMem;

        interfaces = mkIf (cfg.workcells.networkMode != "isolated") [
          {
            type = "tap";
            id = "vm-workcell";
            mac = "02:00:00:00:00:01";
          }
        ];
      };

      # Attack Range template
      range-attacker = mkIf cfg.templates.attackRange.enable {
        config = { config, pkgs, ... }: {
          system.stateVersion = "24.05";
          networking.hostName = "attacker";

          environment.systemPackages = with pkgs; [
            # Kali-like tools
            metasploit
            nmap
            sqlmap
            nikto
            gobuster
            hashcat
            john
            hydra
            burpsuite
            zap
          ];
        };

        hypervisor = "qemu";  # Need more compatibility for complex tools
        vcpu = 4;
        mem = 4096;
      };

      range-defender = mkIf cfg.templates.attackRange.enable {
        config = { config, pkgs, ... }: {
          system.stateVersion = "24.05";
          networking.hostName = "defender";

          environment.systemPackages = with pkgs; [
            # Blue team tools
            suricata
            zeek
            osquery
            velociraptor
            wazuh-agent
          ];

          # Splunk/Elastic placeholder
          # services.elasticsearch.enable = true;
        };

        hypervisor = "qemu";
        vcpu = 4;
        mem = 4096;
      };

      # Ghidra Workbench
      ghidra-workbench = mkIf cfg.templates.ghidraWorkbench.enable {
        config = { config, pkgs, ... }: {
          system.stateVersion = "24.05";
          networking.hostName = "ghidra";

          environment.systemPackages = with pkgs; [
            ghidra
            radare2
            binwalk
            gdb
            ltrace
            strace
            file
            hexdump
            xxd
          ];

          # X11 forwarding for Ghidra GUI
          services.xserver.enable = true;
        };

        hypervisor = "qemu";
        vcpu = 4;
        mem = 8192;  # Ghidra needs RAM
      };
    };

    # Range launcher service
    systemd.services.aegis-range-launcher = {
      description = "Aegis Range Launcher";
      wantedBy = [ "multi-user.target" ];
      after = [ "network.target" "aegis-daemon.service" ];

      serviceConfig = {
        Type = "simple";
        ExecStart = "${pkgs.writeShellScript "range-launcher" ''
          #!/bin/bash
          echo "Aegis Range Launcher started"
          echo "Available templates:"
          echo "  - workcell-template"
          ${optionalString cfg.templates.attackRange.enable ''
          echo "  - range-attacker"
          echo "  - range-defender"
          ''}
          ${optionalString cfg.templates.ghidraWorkbench.enable ''
          echo "  - ghidra-workbench"
          ''}
          # Keep running to manage VMs
          while true; do sleep 3600; done
        ''}";
        Restart = "always";
        User = "aegis";
        Group = "aegis";
      };
    };
  };
}
