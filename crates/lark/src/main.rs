//! Lark REPL and CLI

use std::io::{self, BufRead, Write};
use lark::Lark;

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
        run_repl();
    }
}

fn run_repl() {
    println!("lark v{} - Little Array Rust K", env!("CARGO_PKG_VERSION"));
    println!("Type expressions, or \\\\ to exit\n");

    let mut lark = Lark::new();
    let stdin = io::stdin();

    loop {
        print!("  ");
        io::stdout().flush().unwrap();

        let mut line = String::new();
        if stdin.lock().read_line(&mut line).unwrap() == 0 {
            break;
        }

        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        if line == "\\\\" {
            break;
        }

        match lark.eval(line) {
            Ok(value) => println!("{}", value),
            Err(e) => eprintln!("error: {}", e),
        }
    }
}

fn run_expression(expr: &str) {
    let mut lark = Lark::new();
    match lark.eval(expr) {
        Ok(value) => println!("{}", value),
        Err(e) => {
            eprintln!("error: {}", e);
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
    for line in source.lines() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('/') {
            continue; // Skip empty lines and comments
        }

        match lark.eval(line) {
            Ok(value) => println!("{}", value),
            Err(e) => {
                eprintln!("error: {}", e);
                std::process::exit(1);
            }
        }
    }
}
