# Hyprland Desktop Environment Module
#
# Provides a modern, Omarchy-inspired desktop environment
# with Hyprland compositor, Waybar, and aesthetic defaults.

{ config, lib, pkgs, inputs, ... }:

with lib;

let
  cfg = config.aegis.desktop;

in {
  options.aegis.desktop = {
    enable = mkEnableOption "Aegis desktop environment (Hyprland)";

    theme = mkOption {
      type = types.enum [ "aegis-dark" "aegis-light" "tokyo-night" "catppuccin" ];
      default = "aegis-dark";
      description = "Desktop color theme.";
    };

    terminal = mkOption {
      type = types.enum [ "kitty" "alacritty" "foot" "wezterm" ];
      default = "kitty";
      description = "Default terminal emulator.";
    };

    launcher = mkOption {
      type = types.enum [ "wofi" "rofi-wayland" "fuzzel" ];
      default = "wofi";
      description = "Application launcher.";
    };

    bar = mkOption {
      type = types.enum [ "waybar" "eww" "none" ];
      default = "waybar";
      description = "Status bar.";
    };

    missionControl = {
      enable = mkOption {
        type = types.bool;
        default = true;
        description = "Enable Mission Control (Cyntra desktop app).";
      };

      autostart = mkOption {
        type = types.bool;
        default = true;
        description = "Start Mission Control on login.";
      };
    };

    monitors = mkOption {
      type = types.listOf (types.submodule {
        options = {
          name = mkOption { type = types.str; };
          width = mkOption { type = types.int; default = 1920; };
          height = mkOption { type = types.int; default = 1080; };
          refreshRate = mkOption { type = types.int; default = 60; };
          position = mkOption { type = types.str; default = "0x0"; };
          scale = mkOption { type = types.float; default = 1.0; };
        };
      });
      default = [
        { name = "eDP-1"; width = 1920; height = 1080; refreshRate = 60; position = "0x0"; scale = 1.0; }
      ];
      description = "Monitor configuration.";
    };
  };

  config = mkIf cfg.enable {
    # Enable Hyprland
    programs.hyprland = {
      enable = true;
      xwayland.enable = true;
    };

    # XDG Portal for screen sharing, file dialogs
    xdg.portal = {
      enable = true;
      wlr.enable = true;
      extraPortals = [ pkgs.xdg-desktop-portal-gtk ];
    };

    # Audio
    security.rtkit.enable = true;
    services.pipewire = {
      enable = true;
      alsa.enable = true;
      alsa.support32Bit = true;
      pulse.enable = true;
    };

    # Login manager
    services.greetd = {
      enable = true;
      settings = {
        default_session = {
          command = "${pkgs.greetd.tuigreet}/bin/tuigreet --time --remember --cmd Hyprland";
          user = "greeter";
        };
      };
    };

    # Desktop packages
    environment.systemPackages = with pkgs; [
      # Core Hyprland ecosystem
      hyprpaper          # Wallpaper
      hypridle           # Idle management
      hyprlock           # Screen lock
      hyprcursor         # Cursor themes
      hyprpicker         # Color picker

      # Terminal
      (if cfg.terminal == "kitty" then kitty
       else if cfg.terminal == "alacritty" then alacritty
       else if cfg.terminal == "foot" then foot
       else wezterm)

      # Launcher
      (if cfg.launcher == "wofi" then wofi
       else if cfg.launcher == "rofi-wayland" then rofi-wayland
       else fuzzel)

      # Bar
      (if cfg.bar == "waybar" then waybar
       else if cfg.bar == "eww" then eww
       else null)

      # File manager
      pcmanfm
      xfce.thunar

      # Notification daemon
      dunst
      libnotify

      # Screenshot/screen recording
      grim
      slurp
      wl-clipboard
      wf-recorder

      # System tools
      brightnessctl
      pamixer
      pavucontrol
      networkmanagerapplet

      # Theming
      gtk3
      gtk4
      gnome-themes-extra
      papirus-icon-theme
      
      # Fonts
      (nerdfonts.override { fonts = [ "JetBrainsMono" "FiraCode" "Hack" ]; })
      inter
      roboto

      # Dev tools (operator cockpit vibe)
      neovim
      tmux
      lazygit
      htop
      btop

      # Mission Control (if enabled)
    ] ++ (if cfg.missionControl.enable then [
      (pkgs.callPackage ../../packages/mission-control { })
    ] else []);

    # Fonts
    fonts = {
      enableDefaultPackages = true;
      fontDir.enable = true;
      packages = with pkgs; [
        noto-fonts
        noto-fonts-cjk
        noto-fonts-emoji
        liberation_ttf
        (nerdfonts.override { fonts = [ "JetBrainsMono" "FiraCode" ]; })
      ];
      fontconfig = {
        defaultFonts = {
          serif = [ "Noto Serif" ];
          sansSerif = [ "Inter" "Noto Sans" ];
          monospace = [ "JetBrainsMono Nerd Font" ];
        };
      };
    };

    # Environment variables
    environment.sessionVariables = {
      # Wayland
      NIXOS_OZONE_WL = "1";
      MOZ_ENABLE_WAYLAND = "1";
      QT_QPA_PLATFORM = "wayland";
      SDL_VIDEODRIVER = "wayland";
      XDG_SESSION_TYPE = "wayland";
      
      # Theme
      GTK_THEME = "Adwaita:dark";
      QT_STYLE_OVERRIDE = "adwaita-dark";
    };

    # GTK settings
    programs.dconf.enable = true;

    # Polkit agent
    security.polkit.enable = true;

    # Enable network manager applet
    programs.nm-applet.enable = true;
  };
}
