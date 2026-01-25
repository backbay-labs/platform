//! Lark REPL and CLI

use lark::Lark;
use rustyline::error::ReadlineError;
use rustyline::{DefaultEditor, Result as RlResult};
use std::path::PathBuf;

fn main() {
    let args: Vec<String> = std::env::args().collect();

    if args.len() > 1 {
        // Execute file or expression
        let input = &args[1];
        if input == "-e" && args.len() > 2 {
            // lark -e "+/!10"
            run_expression(&args[2]);
        } else {
            // lark script.k
            run_file(input);
        }
    } else {
        // Interactive REPL
        if let Err(e) = run_repl() {
            eprintln!("REPL error: {}", e);
            std::process::exit(1);
        }
    }
}

/// Get the history file path.
fn history_path() -> PathBuf {
    let home = std::env::var("HOME").unwrap_or_else(|_| ".".to_string());
    let data_dir = PathBuf::from(home).join(".local").join("share").join("lark");
    std::fs::create_dir_all(&data_dir).ok();
    data_dir.join("history.txt")
}

fn run_repl() -> RlResult<()> {
    println!("lark v{} - Little Array Rust K", env!("CARGO_PKG_VERSION"));
    println!("Type expressions, or \\\\ to exit\n");

    let mut lark = Lark::new();
    let mut rl = DefaultEditor::new()?;

    // Load history
    let history_file = history_path();
    if history_file.exists() {
        let _ = rl.load_history(&history_file);
    }

    loop {
        match rl.readline("  ") {
            Ok(line) => {
                let line = line.trim();
                if line.is_empty() {
                    continue;
                }
                if line == "\\\\" {
                    break;
                }

                // Add to history
                let _ = rl.add_history_entry(line);

                match lark.eval(line) {
                    Ok(value) => println!("{}", value),
                    Err(e) => e.report(line, "<repl>"),
                }
            }
            Err(ReadlineError::Interrupted) => {
                // Ctrl-C - just continue to next prompt
                println!();
                continue;
            }
            Err(ReadlineError::Eof) => {
                // Ctrl-D - exit
                break;
            }
            Err(e) => {
                eprintln!("readline error: {}", e);
                break;
            }
        }
    }

    // Save history
    let _ = rl.save_history(&history_file);

    Ok(())
}

fn run_expression(expr: &str) {
    let mut lark = Lark::new();
    match lark.eval(expr) {
        Ok(value) => println!("{}", value),
        Err(e) => {
            e.report(expr, "<expr>");
            std::process::exit(1);
        }
    }
}

fn run_file(path: &str) {
    let source = match std::fs::read_to_string(path) {
        Ok(s) => s,
        Err(e) => {
            eprintln!("error reading {}: {}", path, e);
            std::process::exit(1);
        }
    };

    let mut lark = Lark::new();
    for (line_num, line) in source.lines().enumerate() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('/') {
            continue; // Skip empty lines and comments
        }

        match lark.eval(line) {
            Ok(value) => println!("{}", value),
            Err(e) => {
                eprintln!("{}:{}: ", path, line_num + 1);
                e.report(line, path);
                std::process::exit(1);
            }
        }
    }
}
