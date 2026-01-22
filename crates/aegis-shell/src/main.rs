//! Aegis Shell - Secure CLI wrapper for AI agents
//!
//! Run AI agents with policy enforcement, tamper-evident logging, and optional
//! strong isolation (microVM).
//!
//! Note: `--mode wasm` runs `.wasm` modules via Wasmtime+WASI (no native exec; no network by default).
//! Non-Wasm commands fall back to a subprocess backend with IRM preflight checks.
//!
//! # Usage
//!
//! ```bash
//! # Wrap any agent command
//! aegis-shell -- claude-code
//!
//! # With custom policy
//! aegis-shell --policy ./my-policy.yaml -- codex
//!
//! # High-security mode (Firecracker)
//! aegis-shell --mode microvm -- claude-code
//! ```

use std::path::PathBuf;
use std::process::ExitCode;

use clap::{Parser, Subcommand};
use console::{style, Emoji};
use tracing::{error, info};
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

use aegis_shell::{
    config::ShellConfig,
    error::Result,
    proxy::{
        config::ProxyConfig, DaemonTransport, FailurePolicy, InjectionStrategy,
        ProxyConfigLoader, ProxyLevel, ProxyMode, ProxySettings,
    },
    runner::{ExecutionMode, RunnerConfig},
};

// Emoji constants
static SHIELD: Emoji<'_, '_> = Emoji("🛡️  ", "");
static CHECK: Emoji<'_, '_> = Emoji("✓ ", "[OK] ");
static CROSS: Emoji<'_, '_> = Emoji("✗ ", "[FAIL] ");
static WARN: Emoji<'_, '_> = Emoji("⚠ ", "[WARN] ");
static LOCK: Emoji<'_, '_> = Emoji("🔒 ", "");

const LONG_ABOUT: &str = r#"
Aegis Shell - Secure your Claude coworkers

Run AI coding agents with policy enforcement, tamper-evident logging, and cryptographic receipts.
Use `--mode microvm` for strong isolation. `--mode wasm` runs `.wasm` modules via Wasmtime+WASI
(no native exec; no network by default). Non-Wasm commands fall back to a subprocess backend
with IRM preflight checks.

EXAMPLES:
    # Run Claude Code with policy enforcement (default mode)
    aegis-shell -- claude-code

    # Run with custom policy file
    aegis-shell --policy ./strict-policy.yaml -- claude-code

    # High-security mode with Firecracker VM
    aegis-shell --mode microvm -- claude-code

    # Development mode (guards only, no sandbox)
    aegis-shell --mode local -- echo "hello"

    # Initialize a new policy file
    aegis-shell init

    # View current policy
    aegis-shell policy show

PROXY OPTIONS:
    --proxy <MODE>           Proxy mode: auto, standalone, daemon
                             auto: Use daemon if available, fallback to standalone
                             standalone: Run proxy within shell process
                             daemon: Connect to external aegis-daemon

    --proxy-level <LEVEL>    Filtering level: dns-only, full-proxy, logging-only
                             dns-only: Lightweight DNS interception
                             full-proxy: Full HTTP/HTTPS with TLS interception
                             logging-only: Log connections without interception

    --proxy-transport        Daemon transport: http, unix-socket, file
    --proxy-injection        Env injection: standard, dns-override, namespace
    --proxy-on-failure       Failure policy: fail-closed, fail-open, pause-retry

SECURITY:
    Default policy blocks:
    - SSH keys (~/.ssh)
    - Cloud credentials (~/.aws, ~/.gcloud)
    - Network access except allowlisted domains
    - Destructive commands (rm -rf /, curl|bash)

For more info: https://github.com/medica/glia-fab/docs/aegis-shell.md
"#;

/// Aegis Shell - Secure your Claude coworkers
#[derive(Parser, Debug)]
#[command(name = "aegis-shell")]
#[command(author, version, about, long_about = LONG_ABOUT)]
#[command(propagate_version = true)]
struct Cli {
    /// Path to policy file (YAML)
    #[arg(short, long, value_name = "FILE")]
    policy: Option<PathBuf>,

    /// Execution mode
    #[arg(short, long, value_enum, default_value = "wasm")]
    mode: CliExecutionMode,

    /// Run ID for tracking (auto-generated if not provided)
    #[arg(long)]
    run_id: Option<String>,

    /// Issue ID to associate with this run
    #[arg(long)]
    issue: Option<String>,

    /// Working directory for the agent
    #[arg(short = 'w', long)]
    workdir: Option<PathBuf>,

    /// Verbose output
    #[arg(short, long, action = clap::ArgAction::Count)]
    verbose: u8,

    /// JSON output for receipts and events
    #[arg(long)]
    json: bool,

    /// Proxy mode: auto, standalone, daemon
    #[arg(long, value_enum, default_value = "auto")]
    proxy: CliProxyMode,

    /// Proxy filtering level: dns_only, full_proxy, logging_only
    #[arg(long, value_enum, default_value = "dns-only")]
    proxy_level: CliProxyLevel,

    /// Daemon transport: http, unix_socket, file
    #[arg(long, value_enum, default_value = "http")]
    proxy_transport: CliDaemonTransport,

    /// Environment injection: standard, dns_override, namespace
    #[arg(long, value_enum, default_value = "standard")]
    proxy_injection: CliInjectionStrategy,

    /// Failure policy: fail_closed, fail_open, pause_retry
    #[arg(long, value_enum, default_value = "fail-closed")]
    proxy_on_failure: CliFailurePolicy,

    /// Disable proxy entirely (no network filtering)
    #[arg(long)]
    no_proxy: bool,

    #[command(subcommand)]
    command: Option<Commands>,

    /// Agent command and arguments (after --)
    #[arg(last = true, required = false)]
    agent_args: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, clap::ValueEnum)]
enum CliExecutionMode {
    /// Wasmtime WASI sandbox for `.wasm` modules (subprocess fallback for non-Wasm commands)
    Wasm,
    /// Firecracker microVM (strong isolation)
    Microvm,
    /// Local execution with guards only (development)
    Local,
}

impl From<CliExecutionMode> for ExecutionMode {
    fn from(mode: CliExecutionMode) -> Self {
        match mode {
            CliExecutionMode::Wasm => ExecutionMode::Wasm,
            CliExecutionMode::Microvm => ExecutionMode::MicroVm,
            CliExecutionMode::Local => ExecutionMode::Local,
        }
    }
}

/// CLI proxy mode enum
#[derive(Debug, Clone, Copy, PartialEq, Eq, clap::ValueEnum)]
enum CliProxyMode {
    /// Auto-detect: use daemon if available, fall back to standalone
    Auto,
    /// Run standalone proxy within the shell process
    Standalone,
    /// Connect to external aegis-daemon
    Daemon,
}

impl From<CliProxyMode> for ProxyMode {
    fn from(mode: CliProxyMode) -> Self {
        match mode {
            CliProxyMode::Auto => ProxyMode::Auto,
            CliProxyMode::Standalone => ProxyMode::Standalone,
            CliProxyMode::Daemon => ProxyMode::Daemon,
        }
    }
}

/// CLI proxy level enum
#[derive(Debug, Clone, Copy, PartialEq, Eq, clap::ValueEnum)]
enum CliProxyLevel {
    /// Only intercept DNS queries (lightweight)
    #[value(name = "dns-only")]
    DnsOnly,
    /// Full HTTP/HTTPS proxy with TLS interception
    #[value(name = "full-proxy")]
    FullProxy,
    /// Log connections only, don't intercept
    #[value(name = "logging-only")]
    LoggingOnly,
}

impl From<CliProxyLevel> for ProxyLevel {
    fn from(level: CliProxyLevel) -> Self {
        match level {
            CliProxyLevel::DnsOnly => ProxyLevel::DnsOnly,
            CliProxyLevel::FullProxy => ProxyLevel::FullProxy,
            CliProxyLevel::LoggingOnly => ProxyLevel::LoggingOnly,
        }
    }
}

/// CLI daemon transport enum
#[derive(Debug, Clone, Copy, PartialEq, Eq, clap::ValueEnum)]
enum CliDaemonTransport {
    /// HTTP REST API
    Http,
    /// Unix domain socket
    #[value(name = "unix-socket")]
    UnixSocket,
    /// File-based communication (for restricted environments)
    File,
}

impl From<CliDaemonTransport> for DaemonTransport {
    fn from(transport: CliDaemonTransport) -> Self {
        match transport {
            CliDaemonTransport::Http => DaemonTransport::Http,
            CliDaemonTransport::UnixSocket => DaemonTransport::UnixSocket,
            CliDaemonTransport::File => DaemonTransport::File,
        }
    }
}

/// CLI injection strategy enum
#[derive(Debug, Clone, Copy, PartialEq, Eq, clap::ValueEnum)]
enum CliInjectionStrategy {
    /// Standard environment variable injection (HTTP_PROXY, etc.)
    Standard,
    /// Override /etc/resolv.conf with custom DNS
    #[value(name = "dns-override")]
    DnsOverride,
    /// Use network namespace isolation (Linux only)
    Namespace,
}

impl From<CliInjectionStrategy> for InjectionStrategy {
    fn from(strategy: CliInjectionStrategy) -> Self {
        match strategy {
            CliInjectionStrategy::Standard => InjectionStrategy::Standard,
            CliInjectionStrategy::DnsOverride => InjectionStrategy::DnsOverride,
            CliInjectionStrategy::Namespace => InjectionStrategy::Namespace,
        }
    }
}

/// CLI failure policy enum
#[derive(Debug, Clone, Copy, PartialEq, Eq, clap::ValueEnum)]
enum CliFailurePolicy {
    /// Block all network access if proxy fails
    #[value(name = "fail-closed")]
    FailClosed,
    /// Allow network access without proxy (insecure)
    #[value(name = "fail-open")]
    FailOpen,
    /// Pause execution and retry connection
    #[value(name = "pause-retry")]
    PauseRetry,
}

impl From<CliFailurePolicy> for FailurePolicy {
    fn from(policy: CliFailurePolicy) -> Self {
        match policy {
            CliFailurePolicy::FailClosed => FailurePolicy::FailClosed,
            CliFailurePolicy::FailOpen => FailurePolicy::FailOpen,
            CliFailurePolicy::PauseRetry => FailurePolicy::PauseRetry,
        }
    }
}

/// Bundle of CLI proxy options for passing to run_agent
#[derive(Debug, Clone)]
struct CliProxyOptions {
    mode: CliProxyMode,
    level: CliProxyLevel,
    transport: CliDaemonTransport,
    injection: CliInjectionStrategy,
    on_failure: CliFailurePolicy,
    /// Disable proxy entirely
    no_proxy: bool,
}

impl CliProxyOptions {
    /// Apply CLI overrides to proxy settings
    fn apply_to_settings(&self, mut settings: ProxySettings) -> ProxySettings {
        settings.mode = self.mode.into();
        settings.level = self.level.into();
        settings.daemon_transport = self.transport.into();
        settings.injection = self.injection.into();
        settings.on_failure = self.on_failure.into();
        settings
    }
}

#[derive(Subcommand, Debug)]
enum Commands {
    /// Run an agent command (default if -- is used)
    Run {
        /// Agent command and arguments
        #[arg(required = true)]
        args: Vec<String>,
    },

    /// Manage and view receipts
    Receipts {
        #[command(subcommand)]
        command: ReceiptsCommands,
    },

    /// Manage and view violations
    Violations {
        #[command(subcommand)]
        command: ViolationsCommands,
    },

    /// Policy management
    Policy {
        #[command(subcommand)]
        command: PolicyCommands,
    },

    /// Show shell status and configuration
    Status,

    /// Initialize a new policy file
    Init {
        /// Output path for policy file
        #[arg(short, long, default_value = ".aegis/policy.yaml")]
        output: PathBuf,
    },
}

#[derive(Subcommand, Debug)]
enum ReceiptsCommands {
    /// List recent receipts
    List {
        /// Maximum number to show
        #[arg(short, long, default_value = "10")]
        limit: usize,
    },
    /// Show details of a receipt
    Show {
        /// Run ID
        run_id: String,
    },
    /// Verify a receipt
    Verify {
        /// Run ID
        run_id: String,
    },
    /// Export receipt to file
    Export {
        /// Run ID
        run_id: String,
        /// Output path
        #[arg(short, long)]
        output: PathBuf,
    },
}

#[derive(Subcommand, Debug)]
enum ViolationsCommands {
    /// List violations
    List {
        /// Filter by run ID
        #[arg(long)]
        run: Option<String>,
        /// Maximum number to show
        #[arg(short, long, default_value = "20")]
        limit: usize,
    },
    /// Show violation details
    Show {
        /// Event ID
        event_id: String,
    },
}

#[derive(Subcommand, Debug)]
enum PolicyCommands {
    /// Validate a policy file
    Validate {
        /// Path to policy file
        path: PathBuf,
    },
    /// Show effective policy
    Show,
    /// Add a domain to allowlist
    AddDomain {
        /// Domain to add
        domain: String,
    },
    /// Remove a domain from allowlist
    RemoveDomain {
        /// Domain to remove
        domain: String,
    },
}

#[tokio::main]
async fn main() -> ExitCode {
    let cli = Cli::parse();

    // Initialize tracing
    let log_level = match cli.verbose {
        0 => "warn",
        1 => "info",
        2 => "debug",
        _ => "trace",
    };

    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| format!("aegis_shell={},aegis_daemon=info", log_level).into()),
        )
        .with(tracing_subscriber::fmt::layer().with_target(false))
        .init();

    match run(cli).await {
        Ok(()) => ExitCode::SUCCESS,
        Err(e) => {
            error!("Error: {:#}", e);
            ExitCode::FAILURE
        }
    }
}

async fn run(cli: Cli) -> Result<()> {
    // Load configuration
    let config = ShellConfig::load(cli.policy.as_deref())?;

    // Extract proxy options from CLI
    let proxy_options = CliProxyOptions {
        mode: cli.proxy,
        level: cli.proxy_level,
        transport: cli.proxy_transport,
        injection: cli.proxy_injection,
        on_failure: cli.proxy_on_failure,
        no_proxy: cli.no_proxy,
    };

    match cli.command {
        Some(Commands::Run { args }) => {
            run_agent(&config, cli.mode.into(), args, cli.run_id, cli.workdir, cli.json, proxy_options).await
        }
        Some(Commands::Receipts { command }) => handle_receipts(command).await,
        Some(Commands::Violations { command }) => handle_violations(command).await,
        Some(Commands::Policy { command }) => handle_policy(&config, command).await,
        Some(Commands::Status) => show_status(&config).await,
        Some(Commands::Init { output }) => init_policy(output).await,
        None => {
            // If agent_args provided (after --), run the agent
            if !cli.agent_args.is_empty() {
                run_agent(&config, cli.mode.into(), cli.agent_args, cli.run_id, cli.workdir, cli.json, proxy_options).await
            } else {
                // Show welcome message
                println!();
                println!("{}{}", SHIELD, style("Aegis Shell").cyan().bold());
                println!("Secure your Claude coworkers");
                println!();
                println!("{}", style("Quick Start:").yellow());
                println!("  aegis-shell -- claude-code     Run Claude Code with policy enforcement");
                println!("  aegis-shell init                Create a policy file");
                println!("  aegis-shell status              Show current configuration");
                println!();
                println!("Run {} for more information.", style("aegis-shell --help").cyan());
                Ok(())
            }
        }
    }
}

async fn run_agent(
    config: &ShellConfig,
    mode: ExecutionMode,
    args: Vec<String>,
    run_id: Option<String>,
    workdir: Option<PathBuf>,
    json_output: bool,
    proxy_options: CliProxyOptions,
) -> Result<()> {
    use aegis_shell::runner::create_runner;

    if args.is_empty() {
        eprintln!("{}", style("Error: No agent command provided").red().bold());
        eprintln!();
        eprintln!("Usage: aegis-shell -- <AGENT_COMMAND>");
        eprintln!();
        eprintln!("Examples:");
        eprintln!("  aegis-shell -- claude-code");
        eprintln!("  aegis-shell -- echo 'hello world'");
        return Err(aegis_shell::error::ShellError::InvalidArgs(
            "No agent command provided. Use: aegis-shell -- <command>".into(),
        ));
    }

    let run_id = run_id.unwrap_or_else(|| format!("run-{}", uuid::Uuid::new_v4()));
    let workdir = workdir.unwrap_or_else(|| std::env::current_dir().unwrap_or_default());

    // Load proxy config and apply CLI overrides (unless --no-proxy is set)
    let (proxy_config, proxy_mode_str, proxy_level_str) = if proxy_options.no_proxy {
        (None, "disabled", "none")
    } else {
        let proxy_loader = ProxyConfigLoader::new();
        let proxy_settings = proxy_loader.load()?;
        let proxy_settings = proxy_options.apply_to_settings(proxy_settings);
        let mode_str = match proxy_settings.mode {
            ProxyMode::Auto => "auto",
            ProxyMode::Standalone => "standalone",
            ProxyMode::Daemon => "daemon",
        };
        let level_str = match proxy_settings.level {
            ProxyLevel::DnsOnly => "dns-only",
            ProxyLevel::FullProxy => "full-proxy",
            ProxyLevel::LoggingOnly => "logging-only",
        };
        (Some(ProxyConfig::new(proxy_settings)), mode_str, level_str)
    };

    // Print startup banner
    let mode_str = match mode {
        ExecutionMode::Wasm => "Wasmtime WASI (.wasm) + IRM subprocess fallback",
        ExecutionMode::MicroVm => "Firecracker microVM",
        ExecutionMode::Local => "Local (dev mode)",
    };

    if !json_output {
        println!();
        println!(
            "{}{} Starting in {} mode",
            SHIELD,
            style("Aegis Shell").cyan().bold(),
            style(mode_str).yellow()
        );
        println!(
            "   {} {}",
            style("Command:").dim(),
            args.join(" ")
        );
        println!(
            "   {} {}",
            style("Run ID:").dim(),
            style(&run_id).dim()
        );
        println!(
            "   {} {} ({})",
            style("Proxy:").dim(),
            proxy_mode_str,
            proxy_level_str
        );
        println!();
    }

    info!(
        "Starting agent in {:?} mode: {} (run_id: {}, proxy: {}/{})",
        mode,
        args.join(" "),
        run_id,
        proxy_mode_str,
        proxy_level_str
    );

    let runner_config = RunnerConfig {
        mode,
        run_id: run_id.clone(),
        workdir,
        policy: config.policy.clone(),
        env: std::env::vars().collect(),
        proxy_config,
    };

    let runner = create_runner(runner_config)?;

    // Execute the agent
    let result = runner.run(&args[0], &args[1..]).await?;

    info!("Agent completed with exit code: {}", result.exit_code);

    // Generate receipt
    let receipt = runner.receipt().await?;
    let event_count = runner.event_count().await;
    let violation_count = runner.violation_count().await.unwrap_or(0);

    if json_output {
        // JSON output for tooling
        let output = serde_json::json!({
            "run_id": run_id,
            "exit_code": result.exit_code,
            "verdict": if receipt.verdict.passed { "passed" } else { "failed" },
            "events": event_count,
            "violations": violation_count,
            "duration_ms": result.duration_ms,
            "terminated": result.terminated,
            "termination_reason": result.termination_reason,
        });
        println!("{}", serde_json::to_string_pretty(&output).unwrap());
    } else {
        // Human-readable output
        println!();
        println!("{}", style("─".repeat(50)).dim());

        if receipt.verdict.passed {
            println!(
                "{}{} Run completed successfully",
                CHECK,
                style("PASSED").green().bold()
            );
        } else {
            println!(
                "{}{} Run completed with violations",
                CROSS,
                style("FAILED").red().bold()
            );
        }

        println!();
        println!("   {} {}", style("Run ID:").dim(), run_id);
        println!("   {} {}", style("Exit code:").dim(), result.exit_code);
        println!("   {} {}ms", style("Duration:").dim(), result.duration_ms);
        println!("   {} {}", style("Events:").dim(), event_count);

        if violation_count > 0 {
            println!(
                "   {} {}",
                style("Violations:").dim(),
                style(violation_count).red()
            );
            println!();
            println!(
                "   {} Run 'aegis-shell violations list --run {}' for details",
                WARN,
                run_id
            );
        }

        if result.terminated {
            if let Some(reason) = &result.termination_reason {
                println!();
                println!(
                    "   {} {}",
                    style("Terminated:").red(),
                    reason
                );
            }
        }

        println!("{}", style("─".repeat(50)).dim());
    }

    if result.exit_code != 0 {
        std::process::exit(result.exit_code);
    }

    Ok(())
}

async fn handle_receipts(command: ReceiptsCommands) -> Result<()> {
    match command {
        ReceiptsCommands::List { limit } => {
            println!("Listing last {} receipts...", limit);
            // TODO: Implement receipt listing
            println!("(Not yet implemented)");
            Ok(())
        }
        ReceiptsCommands::Show { run_id } => {
            println!("Showing receipt for run: {}", run_id);
            // TODO: Implement receipt display
            println!("(Not yet implemented)");
            Ok(())
        }
        ReceiptsCommands::Verify { run_id } => {
            println!("Verifying receipt for run: {}", run_id);
            // TODO: Implement receipt verification
            println!("(Not yet implemented)");
            Ok(())
        }
        ReceiptsCommands::Export { run_id, output } => {
            println!("Exporting receipt {} to {:?}", run_id, output);
            // TODO: Implement receipt export
            println!("(Not yet implemented)");
            Ok(())
        }
    }
}

async fn handle_violations(command: ViolationsCommands) -> Result<()> {
    match command {
        ViolationsCommands::List { run, limit } => {
            println!("Listing violations (limit: {})...", limit);
            if let Some(run_id) = run {
                println!("  Filtered by run: {}", run_id);
            }
            // TODO: Implement violation listing
            println!("(Not yet implemented)");
            Ok(())
        }
        ViolationsCommands::Show { event_id } => {
            println!("Showing violation: {}", event_id);
            // TODO: Implement violation display
            println!("(Not yet implemented)");
            Ok(())
        }
    }
}

async fn handle_policy(config: &ShellConfig, command: PolicyCommands) -> Result<()> {
    match command {
        PolicyCommands::Validate { path } => {
            println!("Validating policy: {:?}", path);
            match ShellConfig::load(Some(&path)) {
                Ok(_) => {
                    println!("Policy is valid.");
                    Ok(())
                }
                Err(e) => {
                    println!("Policy validation failed: {}", e);
                    Err(e)
                }
            }
        }
        PolicyCommands::Show => {
            println!("Effective policy:");
            println!("{}", serde_yaml::to_string(&config.policy)?);
            Ok(())
        }
        PolicyCommands::AddDomain { domain } => {
            println!("Adding domain to allowlist: {}", domain);
            // TODO: Implement domain addition
            println!("(Not yet implemented)");
            Ok(())
        }
        PolicyCommands::RemoveDomain { domain } => {
            println!("Removing domain from allowlist: {}", domain);
            // TODO: Implement domain removal
            println!("(Not yet implemented)");
            Ok(())
        }
    }
}

async fn show_status(config: &ShellConfig) -> Result<()> {
    use aegis_shell::config::EgressMode;

    println!();
    println!("{}{}", SHIELD, style("Aegis Shell Status").cyan().bold());
    println!("{}", style("─".repeat(40)).dim());
    println!();

    // Version info
    println!("{}", style("Version").yellow());
    println!("   {} v{}", style("Aegis Shell:").dim(), env!("CARGO_PKG_VERSION"));
    println!();

    // Policy info
    println!("{}", style("Policy").yellow());
    let policy_source = config.policy_path.as_deref().unwrap_or("(built-in default)");
    println!("   {} {}", style("Source:").dim(), policy_source);
    println!("   {} {}", style("Name:").dim(), config.policy.name);
    println!();

    // Security settings
    println!("{}", style("Security Settings").yellow());

    let egress_icon = match config.policy.egress.mode {
        EgressMode::DenyAll => format!("{}", style("DENY ALL").red()),
        EgressMode::Allowlist => format!("{}", style("ALLOWLIST").green()),
        EgressMode::Open => format!("{}", style("OPEN (!)").yellow()),
    };
    println!("   {} {}", style("Network egress:").dim(), egress_icon);
    println!(
        "   {} {} domains allowed",
        style("Allowlist:").dim(),
        config.policy.egress.allowed_domains.len()
    );
    println!(
        "   {} {} paths protected",
        style("Forbidden paths:").dim(),
        config.policy.filesystem.forbidden_paths.len()
    );
    println!(
        "   {} {} patterns blocked",
        style("Blocked commands:").dim(),
        config.policy.execution.denied_patterns.len()
    );
    println!();

    // Limits
    println!("{}", style("Resource Limits").yellow());
    println!(
        "   {} {}s",
        style("Max execution:").dim(),
        config.policy.limits.max_execution_seconds
    );
    println!(
        "   {} {}MB",
        style("Max memory:").dim(),
        config.policy.limits.max_memory_mb
    );
    println!();

    // Features
    println!("{}", style("Features").yellow());
    #[cfg(feature = "microvm")]
    println!("   {}MicroVM support: {}", LOCK, style("enabled").green());
    #[cfg(not(feature = "microvm"))]
    println!(
        "   {} MicroVM support: {}",
        style("").dim(),
        style("disabled").dim()
    );
    println!(
        "   {} IRM subprocess mode: {}",
        LOCK,
        style("enabled").green()
    );
    println!(
        "   {} Violation reporting: {}",
        LOCK,
        style("enabled").green()
    );

    println!();
    println!("{}", style("─".repeat(40)).dim());
    println!(
        "Run {} to see the full policy.",
        style("aegis-shell policy show").cyan()
    );

    Ok(())
}

async fn init_policy(output: PathBuf) -> Result<()> {
    use aegis_shell::config::Policy;

    // Check if file already exists
    if output.exists() {
        eprintln!(
            "{} Policy file already exists: {}",
            WARN,
            style(output.display()).yellow()
        );
        eprintln!();
        eprintln!("Use a different path or delete the existing file.");
        return Err(aegis_shell::error::ShellError::Config(
            format!("Policy file already exists: {}", output.display())
        ));
    }

    // Create parent directory if needed
    if let Some(parent) = output.parent() {
        std::fs::create_dir_all(parent)?;
    }

    let policy = Policy::default();
    let yaml = serde_yaml::to_string(&policy)?;

    std::fs::write(&output, &yaml)?;

    println!();
    println!(
        "{}{} Created policy file",
        CHECK,
        style("Success!").green().bold()
    );
    println!();
    println!("   {} {}", style("Location:").dim(), output.display());
    println!();
    println!("{}", style("Default Security:").yellow());
    println!("   - Network: Allowlist mode (AI APIs, package registries)");
    println!("   - Filesystem: Protected secrets (SSH, AWS, GPG)");
    println!("   - Commands: Blocked destructive patterns");
    println!();
    println!("{}", style("Next Steps:").yellow());
    println!(
        "   1. Edit {} to customize",
        style(output.display()).cyan()
    );
    println!(
        "   2. Run {} to verify",
        style(format!("aegis-shell policy validate {}", output.display())).cyan()
    );
    println!(
        "   3. Run {} to use",
        style(format!("aegis-shell --policy {} -- claude-code", output.display())).cyan()
    );

    Ok(())
}
