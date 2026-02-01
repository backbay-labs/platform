# Aegis Workbench - Full Workstation Configuration
#
# The primary configuration for development and security work.
# Includes: Hyprland desktop, all security tools, ranges, Mission Control

{ config, lib, pkgs, inputs, ... }:

{
  imports = [
    ./hardware-configuration.nix
  ];

  # System identity
  networking.hostName = "aegis-workbench";
  system.stateVersion = "24.05";

  # Boot configuration
  boot.loader = {
    systemd-boot.enable = true;
    efi.canTouchEfiVariables = true;
    timeout = 3;
  };

  # Kernel
  boot.kernelPackages = pkgs.linuxPackages_latest;

  # Timezone and locale
  time.timeZone = "UTC";
  i18n.defaultLocale = "en_US.UTF-8";

  # Networking
  networking = {
    networkmanager.enable = true;
    # Firewall configured by hardening module
  };

  # Users
  users.users.operator = {
    isNormalUser = true;
    description = "Aegis Operator";
    extraGroups = [ "wheel" "networkmanager" "video" "audio" "cyntra" "docker" "libvirtd" ];
    shell = pkgs.zsh;
    # Set initial password with: mkpasswd -m sha-512
    initialHashedPassword = "$6$rounds=500000$placeholder$placeholderplaceholderplaceholderplaceholderplaceholderplaceholder";
  };

  # Allow wheel group to use sudo
  security.sudo.wheelNeedsPassword = true;

  # Enable ZSH
  programs.zsh = {
    enable = true;
    autosuggestions.enable = true;
    syntaxHighlighting.enable = true;
    ohMyZsh = {
      enable = true;
      theme = "robbyrussell";
      plugins = [ "git" "docker" "kubectl" "tmux" ];
    };
  };

  # Git
  programs.git = {
    enable = true;
    lfs.enable = true;
  };

  # Docker (for non-microVM containers)
  virtualisation.docker = {
    enable = true;
    autoPrune.enable = true;
  };

  # Podman alternative
  virtualisation.podman = {
    enable = true;
    dockerCompat = false;  # Don't conflict with docker
  };

  # =========================================================================
  # Aegis Configuration
  # =========================================================================

  services.aegis = {
    enable = true;
    logLevel = "info";

    policy = {
      egressMode = "allowlist";
      allowedDomains = [
        # AI APIs
        "api.openai.com"
        "api.anthropic.com"
        # Development
        "github.com"
        "api.github.com"
        "gitlab.com"
        "registry.npmjs.org"
        "pypi.org"
        "crates.io"
        # Nix
        "cache.nixos.org"
        "channels.nixos.org"
        # Cyntra services
        "cyntra.io"
        "api.cyntra.io"
      ];
      forbiddenPaths = [
        "/etc/passwd"
        "/etc/shadow"
        "/etc/sudoers"
        "/root"
        "/.ssh/id_*"
        "/var/lib/aegis/secrets"
      ];
      allowTools = [
        "bash" "zsh" "sh"
        "git" "gh"
        "python" "python3" "pip" "uv"
        "node" "npm" "pnpm" "bun"
        "cargo" "rustc"
        "blender"
        "nix" "nix-build" "nix-shell"
      ];
      onViolation = "cancel";
    };

    kernel = {
      enable = true;
      port = 8420;
    };

    providers = {
      local.enable = true;
      microvm.enable = true;
      e2b.enable = false;  # Enable when configured
      modal.enable = false;
    };
  };

  # =========================================================================
  # Security Hardening
  # =========================================================================

  aegis.hardening = {
    enable = true;
    level = "strict";

    firewall = {
      enable = true;
      allowedTCPPorts = [
        22      # SSH
        8420    # Cyntra kernel
      ];
    };

    ssh = {
      passwordAuth = false;
      rootLogin = "no";
    };

    sudo = {
      maxTries = 3;
      timestamp_timeout = 5;
    };

    apparmor.enable = true;
    audit.enable = true;
  };

  # =========================================================================
  # Desktop Environment
  # =========================================================================

  aegis.desktop = {
    enable = true;
    theme = "aegis-dark";
    terminal = "kitty";
    launcher = "wofi";
    bar = "waybar";

    missionControl = {
      enable = true;
      autostart = true;
    };
  };

  # =========================================================================
  # Ranges and MicroVMs
  # =========================================================================

  aegis.ranges = {
    enable = true;
    hypervisor = "firecracker";

    workcells = {
      enable = true;
      maxConcurrent = 4;
      defaultMem = 2048;
      defaultVcpu = 2;
      networkMode = "nat";
    };

    templates = {
      attackRange.enable = true;
      ghidraWorkbench.enable = true;
      ctfJeopardy.enable = true;
    };
  };

  # =========================================================================
  # Development Tools
  # =========================================================================

  environment.systemPackages = with pkgs; [
    # Core utilities
    coreutils
    gnugrep
    gnused
    gawk
    findutils
    which
    tree
    file
    wget
    curl
    rsync
    unzip
    zip
    p7zip

    # Development
    neovim
    vim
    emacs
    vscode
    tmux
    direnv

    # Languages
    python311
    python311Packages.pip
    python311Packages.virtualenv
    nodejs_20
    bun
    rustup
    go

    # Build tools
    gnumake
    cmake
    ninja
    meson

    # Version control
    git
    gh
    lazygit
    delta

    # Containers
    docker-compose
    kubectl
    k9s
    helm

    # Database
    sqlite
    postgresql

    # Network
    curl
    httpie
    websocat

    # JSON/YAML
    jq
    yq

    # Process management
    htop
    btop
    procs

    # Disk
    ncdu
    duf

    # Search
    ripgrep
    fd
    fzf

    # Blender (for Fab pipeline)
    blender

    # Security tools (on host, more in ranges)
    nmap
    wireshark
    tcpdump
    netcat
    socat
  ];

  # Nix configuration
  nix = {
    settings = {
      experimental-features = [ "nix-command" "flakes" ];
      auto-optimise-store = true;
      trusted-users = [ "root" "@wheel" ];
    };
    gc = {
      automatic = true;
      dates = "weekly";
      options = "--delete-older-than 14d";
    };
  };

  # Allow unfree packages
  nixpkgs.config.allowUnfree = true;
}
