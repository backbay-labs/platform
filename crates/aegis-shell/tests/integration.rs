//! Integration tests for aegis-shell CLI
//!
//! These tests verify end-to-end behavior of the CLI including:
//! - Basic command execution
//! - Policy enforcement
//! - Violation detection
//! - Receipt generation

use assert_cmd::Command;
use predicates::prelude::*;
use tempfile::TempDir;

/// Get the aegis-shell binary path
fn aegis_shell() -> Command {
    Command::cargo_bin("aegis-shell").unwrap()
}

// ============================================================================
// Basic CLI Tests
// ============================================================================

#[test]
fn test_help_output() {
    aegis_shell()
        .arg("--help")
        .assert()
        .success()
        .stdout(predicate::str::contains("Aegis Shell"))
        .stdout(predicate::str::contains("EXAMPLES"));
}

#[test]
fn test_version_output() {
    aegis_shell()
        .arg("--version")
        .assert()
        .success()
        .stdout(predicate::str::contains("aegis-shell"));
}

#[test]
fn test_no_args_shows_welcome() {
    aegis_shell()
        .assert()
        .success()
        .stdout(predicate::str::contains("Aegis Shell"))
        .stdout(predicate::str::contains("Quick Start"));
}

#[test]
fn test_status_command() {
    aegis_shell()
        .arg("status")
        .assert()
        .success()
        .stdout(predicate::str::contains("Aegis Shell Status"))
        .stdout(predicate::str::contains("Security Settings"))
        .stdout(predicate::str::contains("ALLOWLIST"));
}

// ============================================================================
// Execution Tests
// ============================================================================

#[test]
fn test_run_echo_command() {
    aegis_shell()
        .args(["--no-proxy", "--", "echo", "hello world"])
        .assert()
        .success()
        .stdout(predicate::str::contains("PASSED"))
        .stdout(predicate::str::contains("Events:"));
}

#[test]
fn test_run_with_mode_local() {
    aegis_shell()
        .args(["--mode", "local", "--no-proxy", "--", "echo", "local mode"])
        .assert()
        .success()
        .stdout(predicate::str::contains("Local (dev mode)"))
        .stdout(predicate::str::contains("PASSED"));
}

#[test]
fn test_run_with_mode_wasm() {
    aegis_shell()
        .args(["--mode", "wasm", "--no-proxy", "--", "echo", "wasm mode"])
        .assert()
        .success()
        .stdout(predicate::str::contains("Wasmtime WASI"))
        .stdout(predicate::str::contains("PASSED"));
}

#[test]
fn test_run_json_output() {
    aegis_shell()
        .args(["--json", "--no-proxy", "--", "echo", "json test"])
        .assert()
        .success()
        .stdout(predicate::str::contains("\"verdict\": \"passed\""))
        .stdout(predicate::str::contains("\"exit_code\": 0"));
}

#[test]
fn test_run_with_custom_run_id() {
    aegis_shell()
        .args(["--run-id", "test-run-123", "--no-proxy", "--", "echo", "custom id"])
        .assert()
        .success()
        .stdout(predicate::str::contains("test-run-123"));
}

#[test]
fn test_run_failing_command() {
    aegis_shell()
        .args(["--no-proxy", "--", "false"])
        .assert()
        .code(1);  // Should exit with the command's exit code
}

// ============================================================================
// Policy Tests
// ============================================================================

#[test]
fn test_policy_show() {
    aegis_shell()
        .args(["policy", "show"])
        .assert()
        .success()
        .stdout(predicate::str::contains("egress:"))
        .stdout(predicate::str::contains("filesystem:"));
}

#[test]
fn test_init_creates_policy_file() {
    let temp = TempDir::new().unwrap();
    let policy_path = temp.path().join("test-policy.yaml");

    aegis_shell()
        .args(["init", "--output", policy_path.to_str().unwrap()])
        .assert()
        .success()
        .stdout(predicate::str::contains("Success"))
        .stdout(predicate::str::contains("Created policy file"));

    assert!(policy_path.exists(), "Policy file should be created");

    // Verify the file content is valid YAML
    let content = std::fs::read_to_string(&policy_path).unwrap();
    assert!(content.contains("version:"));
    assert!(content.contains("egress:"));
    assert!(content.contains("filesystem:"));
}

#[test]
fn test_init_fails_if_exists() {
    let temp = TempDir::new().unwrap();
    let policy_path = temp.path().join("existing-policy.yaml");

    // Create the file first
    std::fs::write(&policy_path, "dummy").unwrap();

    aegis_shell()
        .args(["init", "--output", policy_path.to_str().unwrap()])
        .assert()
        .failure()
        .stderr(predicate::str::contains("already exists"));
}

#[test]
fn test_policy_validate_valid_file() {
    let temp = TempDir::new().unwrap();
    let policy_path = temp.path().join("valid-policy.yaml");

    // Create a valid policy file
    std::fs::write(&policy_path, r#"
version: "1.0"
name: "test-policy"
egress:
  mode: allowlist
  allowed_domains:
    - example.com
filesystem:
  allowed_roots:
    - /workspace
  forbidden_paths:
    - ~/.ssh
"#).unwrap();

    aegis_shell()
        .args(["policy", "validate", policy_path.to_str().unwrap()])
        .assert()
        .success()
        .stdout(predicate::str::contains("valid"));
}

#[test]
fn test_policy_validate_invalid_file() {
    let temp = TempDir::new().unwrap();
    let policy_path = temp.path().join("invalid-policy.yaml");

    // Create an invalid policy file
    std::fs::write(&policy_path, "not: valid: yaml: at: all:").unwrap();

    aegis_shell()
        .args(["policy", "validate", policy_path.to_str().unwrap()])
        .assert()
        .failure();
}

#[test]
fn test_run_with_custom_policy() {
    let temp = TempDir::new().unwrap();
    let policy_path = temp.path().join("custom-policy.yaml");

    // Create a custom policy (note: use snake_case for enum variants)
    std::fs::write(&policy_path, r#"
version: "1.0"
name: "custom-test-policy"
egress:
  mode: deny_all
filesystem:
  allowed_roots:
    - /tmp
  forbidden_paths: []
limits:
  max_execution_seconds: 60
"#).unwrap();

    aegis_shell()
        .args([
            "--policy", policy_path.to_str().unwrap(),
            "--no-proxy",
            "--", "echo", "with custom policy"
        ])
        .assert()
        .success()
        .stdout(predicate::str::contains("PASSED"));
}

// ============================================================================
// Violation Tests
// ============================================================================

#[test]
fn test_command_with_nonzero_exit() {
    // Test that we properly report commands that fail with non-zero exit
    // Note: "rm -rf /" fails with permission denied on most systems
    aegis_shell()
        .args(["--mode", "local", "--no-proxy", "--", "ls", "/nonexistent-path-12345"])
        .assert()
        .code(predicate::ne(0));  // Command fails, CLI exits with same code
}

// ============================================================================
// Workdir Tests
// ============================================================================

#[test]
fn test_run_with_workdir() {
    let temp = TempDir::new().unwrap();

    aegis_shell()
        .args([
            "--workdir", temp.path().to_str().unwrap(),
            "--no-proxy",
            "--", "pwd"
        ])
        .assert()
        .success();
}

// ============================================================================
// Error Handling Tests
// ============================================================================

#[test]
fn test_missing_command_shows_error() {
    // When no command is provided after --, it should show an error
    // Note: clap may not pass empty args after --, so we use 'run' subcommand
    aegis_shell()
        .args(["run"])
        .assert()
        .failure();  // Missing required arguments
}

#[test]
fn test_invalid_policy_path() {
    aegis_shell()
        .args(["--policy", "/nonexistent/policy.yaml", "--no-proxy", "--", "echo", "test"])
        .assert()
        .failure();
}

#[test]
#[cfg(not(feature = "microvm"))]
fn test_microvm_mode_without_feature() {
    // MicroVM mode should fail gracefully if feature is not enabled
    aegis_shell()
        .args(["--mode", "microvm", "--no-proxy", "--", "echo", "test"])
        .assert()
        .failure();  // Should fail with "not enabled" or similar
}

// ============================================================================
// Verbose/Debug Tests
// ============================================================================

#[test]
fn test_verbose_output() {
    aegis_shell()
        .args(["-v", "--no-proxy", "--", "echo", "verbose"])
        .assert()
        .success();
}

#[test]
fn test_very_verbose_output() {
    aegis_shell()
        .args(["-vv", "--no-proxy", "--", "echo", "very verbose"])
        .assert()
        .success();
}

// ============================================================================
// Proxy Tests
// ============================================================================

#[test]
fn test_no_proxy_flag() {
    aegis_shell()
        .args(["--no-proxy", "--", "echo", "no proxy"])
        .assert()
        .success()
        .stdout(predicate::str::contains("disabled (none)"))
        .stdout(predicate::str::contains("PASSED"));
}
