# Aegis Workbench OS - NixOS Flake
#
# A security-first agentic workstation for detection engineering,
# CTF tournaments, and verifiable AI agent execution.
#
# Usage:
#   # Build and run in VM
#   nix run .#vm-workbench
#
#   # Build ISO
#   nix build .#iso
#
#   # Apply to existing NixOS
#   nixos-rebuild switch --flake .#workbench

{
  description = "Aegis Workbench OS - Security-first agentic workstation";

  inputs = {
    # Core NixOS
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-24.05";
    nixpkgs-unstable.url = "github:NixOS/nixpkgs/nixos-unstable";

    # Flake utilities
    flake-utils.url = "github:numtide/flake-utils";

    # Home Manager for user config
    home-manager = {
      url = "github:nix-community/home-manager/release-24.05";
      inputs.nixpkgs.follows = "nixpkgs";
    };

    # Secret management
    agenix = {
      url = "github:ryantm/agenix";
      inputs.nixpkgs.follows = "nixpkgs";
    };

    # MicroVM support for ranges and workcells
    microvm = {
      url = "github:astro/microvm.nix";
      inputs.nixpkgs.follows = "nixpkgs";
    };

    # Hyprland (latest)
    hyprland = {
      url = "github:hyprwm/Hyprland";
      inputs.nixpkgs.follows = "nixpkgs-unstable";
    };

    # ISO generation
    nixos-generators = {
      url = "github:nix-community/nixos-generators";
      inputs.nixpkgs.follows = "nixpkgs";
    };

    # Rust toolchain for cyntra-trust
    rust-overlay = {
      url = "github:oxalica/rust-overlay";
      inputs.nixpkgs.follows = "nixpkgs";
    };
  };

  outputs = { self, nixpkgs, nixpkgs-unstable, flake-utils, home-manager, agenix, microvm, hyprland, nixos-generators, rust-overlay, ... }@inputs:
    let
      # Supported systems
      supportedSystems = [ "x86_64-linux" "aarch64-linux" ];

      # Helper to generate outputs for all systems
      forAllSystems = nixpkgs.lib.genAttrs supportedSystems;

      # Package overlay for unstable packages
      overlays = [
        rust-overlay.overlays.default
        (final: prev: {
          # Add unstable packages we need
          unstable = import nixpkgs-unstable {
            system = prev.system;
            config.allowUnfree = true;
          };
        })
      ];

      # NixOS module for Aegis
      aegisModule = import ./modules/aegis;
      hardeningModule = import ./modules/hardening;
      hyprlandModule = import ./modules/hyprland;
      rangesModule = import ./modules/ranges;

    in {
      # NixOS modules that can be imported
      nixosModules = {
        aegis = aegisModule;
        hardening = hardeningModule;
        hyprland = hyprlandModule;
        ranges = rangesModule;
        default = { imports = [ aegisModule hardeningModule ]; };
      };

      # Full NixOS configurations
      nixosConfigurations = {
        # Full workstation with Hyprland + all tools
        workbench = nixpkgs.lib.nixosSystem {
          system = "x86_64-linux";
          specialArgs = { inherit inputs; };
          modules = [
            { nixpkgs.overlays = overlays; }
            ./hosts/workbench
            aegisModule
            hardeningModule
            hyprlandModule
            rangesModule
            agenix.nixosModules.default
            microvm.nixosModules.host
            home-manager.nixosModules.home-manager
          ];
        };

        # Minimal tournament mode (fast boot, no dev tools)
        tournament = nixpkgs.lib.nixosSystem {
          system = "x86_64-linux";
          specialArgs = { inherit inputs; };
          modules = [
            { nixpkgs.overlays = overlays; }
            ./hosts/tournament
            aegisModule
            hardeningModule
            rangesModule
            agenix.nixosModules.default
            microvm.nixosModules.host
          ];
        };

        # Enterprise cleanroom (maximum hardening)
        cleanroom = nixpkgs.lib.nixosSystem {
          system = "x86_64-linux";
          specialArgs = { inherit inputs; };
          modules = [
            { nixpkgs.overlays = overlays; }
            ./hosts/cleanroom
            aegisModule
            hardeningModule
            agenix.nixosModules.default
          ];
        };
      };

      # Packages
      packages = forAllSystems (system:
        let
          pkgs = import nixpkgs {
            inherit system;
            overlays = overlays;
            config.allowUnfree = true;
          };
        in {
          # Cyntra kernel Python package
          cyntra-kernel = pkgs.callPackage ./packages/cyntra-kernel { };

          # Aegis daemon (Rust)
          aegis-daemon = pkgs.callPackage ./packages/aegis-daemon { };

          # Aegis microVM supervisor (privileged)
          aegis-microvm-supervisor = pkgs.callPackage ./packages/aegis-microvm-supervisor { };

          # Mission Control (Electron)
          mission-control = pkgs.callPackage ./packages/mission-control { };

          # ISO image
          iso = nixos-generators.nixosGenerate {
            inherit system;
            modules = [
              { nixpkgs.overlays = overlays; }
              ./hosts/workbench
              aegisModule
              hardeningModule
              hyprlandModule
            ];
            format = "iso";
          };

          # VM for testing
          vm-workbench = self.nixosConfigurations.workbench.config.system.build.vm;
        }
      );

      # Development shells
      devShells = forAllSystems (system:
        let
          pkgs = import nixpkgs {
            inherit system;
            overlays = overlays;
          };
        in {
          default = pkgs.mkShell {
            buildInputs = with pkgs; [
              # Nix tools
              nixpkgs-fmt
              nil  # Nix LSP

              # Python for kernel
              python311
              python311Packages.pip
              python311Packages.virtualenv

              # Rust for aegis-daemon
              (rust-bin.stable.latest.default.override {
                extensions = [ "rust-src" "rust-analyzer" ];
              })

              # Node for Mission Control
              nodejs_20
              nodePackages.pnpm
            ];

            shellHook = ''
              echo "Aegis NixOS Development Shell"
              echo "Commands:"
              echo "  nix run .#vm-workbench  - Run workbench in VM"
              echo "  nix build .#iso         - Build ISO image"
              echo "  nixos-rebuild build-vm --flake .#workbench"
            '';
          };
        }
      );

      # Checks (CI)
      checks = forAllSystems (system:
        let
          pkgs = import nixpkgs { inherit system; };
        in {
          # Format check
          formatting = pkgs.runCommand "check-formatting" {
            buildInputs = [ pkgs.nixpkgs-fmt ];
          } ''
            nixpkgs-fmt --check ${./.}
            touch $out
          '';
        }
      );
    };
}
