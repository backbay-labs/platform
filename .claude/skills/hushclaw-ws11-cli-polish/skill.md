---
name: hushclaw-ws11-cli-polish
description: Add shell completions and CLI unit tests to hush-cli
---

# Workstream 11: CLI Polish

Add shell completions and comprehensive unit tests to the hush CLI.

## Important: Existing Repository

**The hushclaw repo already exists at `../hushclaw`** (sibling directory to glia-fab).
Work in `../hushclaw/crates/hush-cli/`.

## Priority

- Shell completions: **P0** (required for v0.1.0)
- CLI unit tests: **P1** (important for v0.1.0)

## Deliverables

### 1. Shell Completions

**File:** `crates/hush-cli/src/completions.rs`

```rust
use clap::CommandFactory;
use clap_complete::{generate, Shell};
use std::io;

use crate::Cli;

pub fn generate_completions(shell: Shell) {
    let mut cmd = Cli::command();
    generate(shell, &mut cmd, "hush", &mut io::stdout());
}
```

**Add to Cargo.toml:**
```toml
[dependencies]
clap_complete = "4.4"
```

**Add subcommand to main.rs:**
```rust
#[derive(Subcommand)]
enum Commands {
    // ... existing commands ...

    /// Generate shell completions
    Completions {
        /// Shell to generate completions for
        #[arg(value_enum)]
        shell: clap_complete::Shell,
    },
}
```

**Supported shells:** bash, zsh, fish, powershell, elvish

### 2. CLI Unit Tests

**File:** `crates/hush-cli/src/tests.rs`

Test coverage for:

```rust
#[cfg(test)]
mod tests {
    use super::*;
    use clap::Parser;
    use std::path::PathBuf;

    #[test]
    fn test_cli_parse_check_file() {
        let cli = Cli::parse_from(["hush", "check", "file", "/path/to/file"]);
        match cli.command {
            Commands::Check { subcommand } => {
                match subcommand {
                    CheckSubcommand::File { path } => {
                        assert_eq!(path, PathBuf::from("/path/to/file"));
                    }
                    _ => panic!("Expected Check File subcommand"),
                }
            }
            _ => panic!("Expected Check command"),
        }
    }

    #[test]
    fn test_cli_parse_check_egress() {
        let cli = Cli::parse_from(["hush", "check", "egress", "https://example.com"]);
        match cli.command {
            Commands::Check { subcommand } => {
                match subcommand {
                    CheckSubcommand::Egress { url } => {
                        assert_eq!(url, "https://example.com");
                    }
                    _ => panic!("Expected Check Egress subcommand"),
                }
            }
            _ => panic!("Expected Check command"),
        }
    }

    #[test]
    fn test_cli_parse_verify() {
        let cli = Cli::parse_from(["hush", "verify", "receipt.json"]);
        match cli.command {
            Commands::Verify { receipt } => {
                assert_eq!(receipt, PathBuf::from("receipt.json"));
            }
            _ => panic!("Expected Verify command"),
        }
    }

    #[test]
    fn test_cli_parse_keygen() {
        let cli = Cli::parse_from(["hush", "keygen", "--output", "keys/"]);
        match cli.command {
            Commands::Keygen { output } => {
                assert_eq!(output, Some(PathBuf::from("keys/")));
            }
            _ => panic!("Expected Keygen command"),
        }
    }

    #[test]
    fn test_cli_parse_policy_show() {
        let cli = Cli::parse_from(["hush", "policy", "show"]);
        match cli.command {
            Commands::Policy { subcommand } => {
                assert!(matches!(subcommand, PolicySubcommand::Show { .. }));
            }
            _ => panic!("Expected Policy command"),
        }
    }

    #[test]
    fn test_cli_parse_daemon_start() {
        let cli = Cli::parse_from(["hush", "daemon", "start"]);
        match cli.command {
            Commands::Daemon { subcommand } => {
                assert!(matches!(subcommand, DaemonSubcommand::Start { .. }));
            }
            _ => panic!("Expected Daemon command"),
        }
    }

    #[test]
    fn test_cli_parse_completions() {
        let cli = Cli::parse_from(["hush", "completions", "bash"]);
        match cli.command {
            Commands::Completions { shell } => {
                assert_eq!(shell, clap_complete::Shell::Bash);
            }
            _ => panic!("Expected Completions command"),
        }
    }

    #[test]
    fn test_cli_version() {
        // --version causes clap to exit with an error containing version info
        let result = Cli::try_parse_from(["hush", "--version"]);
        assert!(result.is_err());
        let err = result.unwrap_err();
        assert_eq!(err.kind(), clap::error::ErrorKind::DisplayVersion);
    }

    #[test]
    fn test_cli_help() {
        // --help causes clap to exit with an error containing help text
        let result = Cli::try_parse_from(["hush", "--help"]);
        assert!(result.is_err());
        let err = result.unwrap_err();
        assert_eq!(err.kind(), clap::error::ErrorKind::DisplayHelp);
    }

    #[test]
    fn test_cli_invalid_command() {
        let result = Cli::try_parse_from(["hush", "invalid-command"]);
        assert!(result.is_err());
    }
}
```

**Note:** The test assumes subcommand enums like `CheckSubcommand`, `PolicySubcommand`, `DaemonSubcommand` exist. Adjust to match actual CLI structure.

### 3. Update Homebrew Formula

**File:** `HomebrewFormula/hush.rb`

Add completion installation:
```ruby
def install
  system "cargo", "install", *std_cargo_args(path: "crates/hush-cli")

  # Generate and install shell completions
  generate_completions_from_executable(bin/"hush", "completions")
end
```

### 4. Documentation

**File:** `docs/src/reference/cli.md`

Add shell completions section:
```markdown
## Shell Completions

Generate completions for your shell:

```bash
# Bash
hush completions bash > ~/.local/share/bash-completion/completions/hush

# Zsh
hush completions zsh > ~/.zfunc/_hush

# Fish
hush completions fish > ~/.config/fish/completions/hush.fish
```
```

## Required Workflow

1. **`/superpowers:writing-plans`** - Create detailed plan
2. **`/superpowers:test-driven-development`** - Write tests first
3. **`/superpowers:subagent-driven-development`** - Execute with fast iteration
4. **`/superpowers:verification-before-completion`** - Verify completions work

## Acceptance Criteria

- [ ] `hush completions bash` outputs valid bash completions
- [ ] `hush completions zsh` outputs valid zsh completions
- [ ] `hush completions fish` outputs valid fish completions
- [ ] All CLI parsing tests pass
- [ ] `cargo test -p hush-cli` runs 10+ tests
- [ ] Documentation updated with completion instructions
- [ ] Homebrew formula installs completions
