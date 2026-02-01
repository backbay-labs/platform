//! fab-critic - CLI for running Fab quality critics on assets.
//!
//! Usage:
//!   fab-critic geometry <glb_path>
//!   fab-critic alignment <render_dir> --prompt "description"
//!   fab-critic realism <render_dir>
//!   fab-critic gate <glb_path> <render_dir> --prompt "description"

use anyhow::{Context, Result};
use clap::{Parser, Subcommand};
use cyntra_fab::critics::{ClipCritic, GeometryCritic, RealismCritic};
use cyntra_fab::gate::{Asset, GateRunner};
use std::path::PathBuf;
use tracing::info;

#[derive(Parser)]
#[command(name = "fab-critic")]
#[command(about = "Rust-native quality critics for 3D assets", long_about = None)]
#[command(version)]
struct Cli {
    /// Enable verbose output
    #[arg(short, long, global = true)]
    verbose: bool,

    /// Output format (text, json)
    #[arg(short, long, global = true, default_value = "text")]
    format: OutputFormat,

    #[command(subcommand)]
    command: Commands,
}

#[derive(Clone, Copy, PartialEq, Eq, clap::ValueEnum)]
enum OutputFormat {
    Text,
    Json,
}

#[derive(Subcommand)]
enum Commands {
    /// Evaluate mesh geometry (normals, UVs, triangle count)
    Geometry {
        /// Path to GLB/glTF file
        path: PathBuf,

        /// Minimum triangle count
        #[arg(long, default_value = "100")]
        min_triangles: usize,

        /// Maximum triangle count
        #[arg(long, default_value = "500000")]
        max_triangles: usize,
    },

    /// Evaluate text-to-image alignment using CLIP
    Alignment {
        /// Directory containing rendered images
        render_dir: PathBuf,

        /// Prompt/description to match against
        #[arg(short, long)]
        prompt: String,

        /// Custom decoy prompts (comma-separated)
        #[arg(long)]
        decoys: Option<String>,
    },

    /// Evaluate render realism and quality
    Realism {
        /// Directory containing rendered images
        render_dir: PathBuf,

        /// Minimum realism score to pass
        #[arg(long, default_value = "0.5")]
        min_score: f32,

        /// Skip CLIP (stats only, faster)
        #[arg(long)]
        stats_only: bool,
    },

    /// Run full gate evaluation (geometry + alignment)
    Gate {
        /// Path to GLB/glTF file
        mesh: PathBuf,

        /// Directory containing rendered images
        render_dir: PathBuf,

        /// Prompt/description for alignment check
        #[arg(short, long)]
        prompt: String,

        /// Minimum aggregate score to pass
        #[arg(long, default_value = "0.6")]
        min_score: f32,
    },

    /// Batch evaluate multiple GLB files
    Batch {
        /// Directory containing GLB files (or glob pattern)
        input: PathBuf,

        /// Output JSON file for results
        #[arg(short, long)]
        output: Option<PathBuf>,

        /// Minimum triangle count
        #[arg(long, default_value = "100")]
        min_triangles: usize,

        /// Maximum triangle count
        #[arg(long, default_value = "500000")]
        max_triangles: usize,

        /// Number of parallel workers
        #[arg(long, default_value = "4")]
        workers: usize,

        /// Continue on error
        #[arg(long)]
        continue_on_error: bool,
    },

    /// List available models and configurations
    Info,
}

fn main() -> Result<()> {
    let cli = Cli::parse();

    // Initialize logging
    let level = if cli.verbose { "debug" } else { "info" };
    tracing_subscriber::fmt()
        .with_env_filter(format!("cyntra_fab={},fab_critic={}", level, level))
        .init();

    match cli.command {
        Commands::Geometry {
            path,
            min_triangles,
            max_triangles,
        } => {
            run_geometry(&path, min_triangles, max_triangles, cli.format)?;
        }

        Commands::Alignment {
            render_dir,
            prompt,
            decoys,
        } => {
            run_alignment(&render_dir, &prompt, decoys.as_deref(), cli.format)?;
        }

        Commands::Realism {
            render_dir,
            min_score,
            stats_only,
        } => {
            run_realism(&render_dir, min_score, stats_only, cli.format)?;
        }

        Commands::Gate {
            mesh,
            render_dir,
            prompt,
            min_score,
        } => {
            run_gate(&mesh, &render_dir, &prompt, min_score, cli.format)?;
        }

        Commands::Batch {
            input,
            output,
            min_triangles,
            max_triangles,
            workers: _workers,
            continue_on_error,
        } => {
            run_batch(&input, output.as_deref(), min_triangles, max_triangles, continue_on_error, cli.format)?;
        }

        Commands::Info => {
            print_info();
        }
    }

    Ok(())
}

fn run_geometry(
    path: &PathBuf,
    min_triangles: usize,
    max_triangles: usize,
    format: OutputFormat,
) -> Result<()> {
    info!("Evaluating geometry: {}", path.display());

    let config = cyntra_fab::critics::geometry::GeometryConfig {
        min_triangles,
        max_triangles,
        ..Default::default()
    };
    let critic = GeometryCritic::with_config(config);
    let result = critic
        .evaluate(path)
        .with_context(|| format!("Failed to evaluate {}", path.display()))?;

    match format {
        OutputFormat::Json => {
            println!("{}", serde_json::to_string_pretty(&result)?);
        }
        OutputFormat::Text => {
            let status = if result.passed { "PASS ✓" } else { "FAIL ✗" };
            println!("\n{} {}", status, path.file_name().unwrap().to_string_lossy());
            println!("  Score:     {:.2}", result.score);
            println!("  Vertices:  {}", result.vertex_count);
            println!("  Triangles: {}", result.triangle_count);
            println!("  Normals:   {}", if result.has_normals { "yes" } else { "no" });
            println!("  UVs:       {}", if result.has_uvs { "yes" } else { "no" });
            println!(
                "  Bounds:    [{:.2}, {:.2}, {:.2}]",
                result.bounds[0], result.bounds[1], result.bounds[2]
            );
            if !result.fail_codes.is_empty() {
                println!("  Failures:  {}", result.fail_codes.join(", "));
            }
        }
    }

    std::process::exit(if result.passed { 0 } else { 1 });
}

fn run_alignment(
    render_dir: &PathBuf,
    prompt: &str,
    decoys: Option<&str>,
    format: OutputFormat,
) -> Result<()> {
    info!("Evaluating alignment: {} against \"{}\"", render_dir.display(), prompt);

    // Collect render files
    let render_paths: Vec<PathBuf> = std::fs::read_dir(render_dir)?
        .filter_map(|e| e.ok())
        .map(|e| e.path())
        .filter(|p| {
            p.extension()
                .map(|e| e == "png" || e == "jpg" || e == "jpeg")
                .unwrap_or(false)
        })
        .collect();

    if render_paths.is_empty() {
        anyhow::bail!("No render images found in {}", render_dir.display());
    }

    info!("Found {} render images", render_paths.len());

    let critic = ClipCritic::new().context("Failed to initialize CLIP critic")?;

    let decoy_list: Option<Vec<&str>> = decoys.map(|d| d.split(',').map(|s| s.trim()).collect());

    let result = critic.evaluate(
        &render_paths,
        prompt,
        decoy_list.as_deref(),
    )?;

    match format {
        OutputFormat::Json => {
            println!("{}", serde_json::to_string_pretty(&result)?);
        }
        OutputFormat::Text => {
            let status = if result.passed { "PASS ✓" } else { "FAIL ✗" };
            println!("\n{} Alignment to \"{}\"", status, prompt);
            println!("  Score:           {:.2}", result.score);
            println!("  Mean Similarity: {:.3}", result.mean_similarity);
            println!("  Mean Margin:     {:.3}", result.mean_margin);
            println!(
                "  Views:           {}/{} passing",
                result.views_passing, result.views_evaluated
            );
            if !result.fail_codes.is_empty() {
                println!("  Failures:        {}", result.fail_codes.join(", "));
            }
        }
    }

    std::process::exit(if result.passed { 0 } else { 1 });
}

fn run_realism(
    render_dir: &PathBuf,
    min_score: f32,
    stats_only: bool,
    format: OutputFormat,
) -> Result<()> {
    info!("Evaluating realism: {}", render_dir.display());

    // Collect render files
    let render_paths: Vec<PathBuf> = std::fs::read_dir(render_dir)?
        .filter_map(|e| e.ok())
        .map(|e| e.path())
        .filter(|p| {
            p.extension()
                .map(|e| e == "png" || e == "jpg" || e == "jpeg")
                .unwrap_or(false)
        })
        .collect();

    if render_paths.is_empty() {
        anyhow::bail!("No render images found in {}", render_dir.display());
    }

    info!("Found {} render images", render_paths.len());

    let config = cyntra_fab::critics::realism::RealismConfig {
        min_realism_score: min_score,
        ..Default::default()
    };

    let critic = if stats_only {
        RealismCritic::stats_only(config)
    } else {
        RealismCritic::with_config(config).context("Failed to initialize realism critic")?
    };

    let result = critic.evaluate(&render_paths)?;

    match format {
        OutputFormat::Json => {
            println!("{}", serde_json::to_string_pretty(&result)?);
        }
        OutputFormat::Text => {
            let status = if result.passed { "PASS ✓" } else { "FAIL ✗" };
            println!("\n{} Realism Evaluation", status);
            println!("  Score:         {:.2}", result.score);
            println!("  Realism:       {:.3}", result.realism_score);
            println!("  Sharpness:     {:.3}", result.sharpness_score);
            println!("  Contrast:      {:.3}", result.contrast_score);
            println!("  Views:         {}", result.views_evaluated);
            if !result.fail_codes.is_empty() {
                println!("  Failures:      {}", result.fail_codes.join(", "));
            }
        }
    }

    std::process::exit(if result.passed { 0 } else { 1 });
}

fn run_gate(
    mesh: &PathBuf,
    render_dir: &PathBuf,
    prompt: &str,
    min_score: f32,
    format: OutputFormat,
) -> Result<()> {
    info!("Running full gate evaluation");

    // Collect render files
    let render_paths: Vec<String> = std::fs::read_dir(render_dir)?
        .filter_map(|e| e.ok())
        .map(|e| e.path())
        .filter(|p| {
            p.extension()
                .map(|e| e == "png" || e == "jpg" || e == "jpeg")
                .unwrap_or(false)
        })
        .map(|p| p.to_string_lossy().to_string())
        .collect();

    let config = cyntra_fab::gate::GateConfig {
        min_score,
        ..Default::default()
    };

    let runner = GateRunner::with_config(config).context("Failed to initialize gate runner")?;

    let asset = Asset {
        mesh_path: mesh.to_string_lossy().to_string(),
        render_paths,
        prompt: prompt.to_string(),
    };

    let result = runner.evaluate(&asset)?;

    match format {
        OutputFormat::Json => {
            println!("{}", serde_json::to_string_pretty(&result)?);
        }
        OutputFormat::Text => {
            let status = if result.passed { "PASS ✓" } else { "FAIL ✗" };
            println!("\n{} Gate Evaluation", status);
            println!("  Aggregate Score: {:.2}", result.aggregate_score);
            println!("  Execution Time:  {}ms", result.execution_time_ms);
            println!("\n  Critics:");
            for (name, critic_result) in &result.critics {
                let c_status = if critic_result.passed() { "✓" } else { "✗" };
                println!("    {} {}: {:.2}", c_status, name, critic_result.score());
            }
            if !result.all_fail_codes.is_empty() {
                println!("\n  All Failures:");
                for code in &result.all_fail_codes {
                    println!("    - {}", code);
                }
            }
        }
    }

    std::process::exit(if result.passed { 0 } else { 1 });
}

#[derive(serde::Serialize)]
struct BatchResult {
    total: usize,
    passed: usize,
    failed: usize,
    errors: usize,
    results: Vec<BatchItemResult>,
}

#[derive(serde::Serialize)]
struct BatchItemResult {
    path: String,
    passed: bool,
    score: f32,
    error: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    result: Option<cyntra_fab::GeometryResult>,
}

fn run_batch(
    input: &PathBuf,
    output: Option<&std::path::Path>,
    min_triangles: usize,
    max_triangles: usize,
    continue_on_error: bool,
    format: OutputFormat,
) -> Result<()> {
    info!("Batch processing: {}", input.display());

    // Find all GLB files
    let glb_files: Vec<PathBuf> = if input.is_dir() {
        std::fs::read_dir(input)?
            .filter_map(|e| e.ok())
            .map(|e| e.path())
            .filter(|p| {
                p.extension()
                    .map(|e| e == "glb" || e == "gltf")
                    .unwrap_or(false)
            })
            .collect()
    } else if input.is_file() {
        vec![input.clone()]
    } else {
        anyhow::bail!("Input path does not exist: {}", input.display());
    };

    if glb_files.is_empty() {
        anyhow::bail!("No GLB/glTF files found in {}", input.display());
    }

    info!("Found {} GLB files", glb_files.len());

    let config = cyntra_fab::critics::geometry::GeometryConfig {
        min_triangles,
        max_triangles,
        ..Default::default()
    };
    let critic = GeometryCritic::with_config(config);

    let mut batch_results = Vec::new();
    let mut passed_count = 0;
    let mut failed_count = 0;
    let mut error_count = 0;

    for path in &glb_files {
        match critic.evaluate(path) {
            Ok(result) => {
                let item = BatchItemResult {
                    path: path.display().to_string(),
                    passed: result.passed,
                    score: result.score,
                    error: None,
                    result: Some(result.clone()),
                };

                if result.passed {
                    passed_count += 1;
                } else {
                    failed_count += 1;
                }

                if format == OutputFormat::Text {
                    let status = if result.passed { "✓" } else { "✗" };
                    println!(
                        "{} {} (score: {:.2}, tris: {})",
                        status,
                        path.file_name().unwrap().to_string_lossy(),
                        result.score,
                        result.triangle_count
                    );
                }

                batch_results.push(item);
            }
            Err(e) => {
                error_count += 1;
                let item = BatchItemResult {
                    path: path.display().to_string(),
                    passed: false,
                    score: 0.0,
                    error: Some(e.to_string()),
                    result: None,
                };

                if format == OutputFormat::Text {
                    eprintln!("✗ {} (error: {})", path.file_name().unwrap().to_string_lossy(), e);
                }

                batch_results.push(item);

                if !continue_on_error {
                    anyhow::bail!("Batch processing aborted due to error");
                }
            }
        }
    }

    let batch = BatchResult {
        total: glb_files.len(),
        passed: passed_count,
        failed: failed_count,
        errors: error_count,
        results: batch_results,
    };

    // Output summary
    match format {
        OutputFormat::Json => {
            let json = serde_json::to_string_pretty(&batch)?;
            if let Some(output_path) = output {
                std::fs::write(output_path, &json)?;
                println!("Results written to: {}", output_path.display());
            } else {
                println!("{}", json);
            }
        }
        OutputFormat::Text => {
            println!("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
            println!(
                "Batch complete: {} total, {} passed, {} failed, {} errors",
                batch.total, batch.passed, batch.failed, batch.errors
            );
            if let Some(output_path) = output {
                let json = serde_json::to_string_pretty(&batch)?;
                std::fs::write(output_path, &json)?;
                println!("Results written to: {}", output_path.display());
            }
        }
    }

    // Exit with failure if any failed
    let all_passed = batch.failed == 0 && batch.errors == 0;
    std::process::exit(if all_passed { 0 } else { 1 });
}

fn print_info() {
    println!("fab-critic - Rust-native quality critics for 3D assets\n");
    println!("Available Critics:");
    println!("  geometry   - Mesh validation (normals, UVs, triangle count)");
    println!("  alignment  - CLIP-based text-to-image similarity");
    println!("  realism    - Photorealism and render quality assessment");
    println!("  gate       - Full evaluation (geometry + alignment)\n");
    println!("Models:");
    println!("  CLIP: openai/clip-vit-base-patch32 (default)");
    println!("        Downloads ~600MB on first use\n");
    println!("Features:");
    println!("  --features metal  Enable Metal acceleration (Apple Silicon)");
    println!("  --features cuda   Enable CUDA acceleration (NVIDIA)\n");
    println!("Examples:");
    println!("  fab-critic geometry model.glb");
    println!("  fab-critic geometry model.glb --min-triangles 50");
    println!("  fab-critic alignment renders/ -p \"a red sports car\"");
    println!("  fab-critic realism renders/ --stats-only");
    println!("  fab-critic batch models/ -o results.json --continue-on-error");
    println!("  fab-critic gate model.glb renders/ -p \"a red sports car\" --format json");
}
