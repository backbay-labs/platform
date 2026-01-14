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

    # Force microVM traffic through Aegis egress proxy via nftables
    # This ensures all egress from workcells goes through the proxy for policy enforcement
    networking.nftables = mkIf (cfg.workcells.networkMode == "nat") {
      enable = true;
      ruleset = ''
        table inet aegis-microvm {
          # Chain for outbound traffic from microVM bridge
          chain microvm_egress {
            type filter hook forward priority 0; policy accept;
            
            # Allow traffic from microvm interface only to the proxy
            iifname "microvm" oifname != "lo" ip daddr != 10.0.0.1 tcp dport != 8080 drop comment "Force microVM egress through Aegis proxy"
            
            # Allow DNS to proxy's DNS listener
            iifname "microvm" udp dport 53 accept
            
            # Allow established connections back
            iifname != "microvm" oifname "microvm" ct state established,related accept
          }
          
          # DNAT to redirect HTTP/HTTPS through proxy
          chain microvm_nat {
            type nat hook prerouting priority -100; policy accept;
            
            # Redirect HTTP to proxy
            iifname "microvm" tcp dport 80 dnat to 10.0.0.1:8080
            
            # Redirect HTTPS to proxy
            iifname "microvm" tcp dport 443 dnat to 10.0.0.1:8080
          }
        }
      '';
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
          
          # Configure networking to route through host proxy
          networking = {
            useDHCP = false;
            defaultGateway = "10.0.0.1";  # Host bridge IP
            nameservers = [ "10.0.0.1" ]; # Use host proxy's DNS
            interfaces.eth0.ipv4.addresses = [{
              address = "10.0.0.2";
              prefixLength = 24;
            }];
            
            # Force all egress through proxy via environment
            proxy = {
              default = "http://10.0.0.1:8080";
              httpProxy = "http://10.0.0.1:8080";
              httpsProxy = "http://10.0.0.1:8080";
              noProxy = "127.0.0.1,localhost";
            };
          };
          
          # Python + Node for agent execution
          environment.systemPackages = with pkgs; [
            python311
            python311Packages.pip
            nodejs_20
            git
            curl
            jq
            # Aegis agent binary
            aegis-agent
          ];
          
          # Set proxy environment variables globally
          environment.variables = {
            HTTP_PROXY = "http://10.0.0.1:8080";
            HTTPS_PROXY = "http://10.0.0.1:8080";
            http_proxy = "http://10.0.0.1:8080";
            https_proxy = "http://10.0.0.1:8080";
            NO_PROXY = "127.0.0.1,localhost";
          };

          # Aegis agent service (communicates with host via vsock)
          systemd.services.aegis-agent = {
            description = "Aegis Workcell Agent";
            wantedBy = [ "multi-user.target" ];
            after = [ "network.target" ];
            serviceConfig = {
              Type = "simple";
              ExecStart = "${pkgs.aegis-agent}/bin/aegis-agent --port 5000 --telemetry-port 5001 --workdir /workspace";
              Restart = "always";
              RestartSec = 1;
              
              # Security hardening
              NoNewPrivileges = true;
              ProtectSystem = "strict";
              ProtectHome = true;
              PrivateTmp = true;
              
              # Allow writes only to workspace
              ReadWritePaths = [ "/workspace" "/tmp" ];
            };
          };

          # No SSH, no unnecessary services
          services.openssh.enable = false;
          
          # Create workspace directory
          systemd.tmpfiles.rules = [
            "d /workspace 0755 root root -"
          ];
          
          # Read-only root (with exceptions for agent)
          fileSystems."/" = {
            device = "rootfs";
            fsType = "9p";
            options = [ "trans=virtio" "version=9p2000.L" ];
          };
        };

        hypervisor = cfg.hypervisor;
        vcpu = cfg.workcells.defaultVcpu;
        mem = cfg.workcells.defaultMem;
        
        # Enable vsock for host communication
        vsock.cid = 3;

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
