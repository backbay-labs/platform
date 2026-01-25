//! Intermediate Representation for Uiua backend.
//!
//! This module will compile K AST to Uiua-compatible IR that can be
//! executed by the Uiua VM.
//!
//! For now, this is a placeholder. The actual implementation will:
//! 1. Convert K's right-to-left AST to stack-based operations
//! 2. Map K verbs to Uiua primitives
//! 3. Handle K-specific semantics (overloaded verbs, etc.)

use crate::ast::{Adverb, Expr, Verb};
use crate::error::Result;

/// Uiua-style IR instruction.
#[derive(Debug, Clone, PartialEq)]
pub enum Instr {
    /// Push integer onto stack.
    PushInt(i64),
    /// Push float onto stack.
    PushFloat(f64),
    /// Push array onto stack.
    PushArray(Vec<Instr>),

    // Uiua primitives (subset)
    /// + add
    Add,
    /// - subtract
    Sub,
    /// × multiply
    Mul,
    /// ÷ divide
    Div,
    /// ⇡ range (0..n)
    Range,
    /// / reduce
    Reduce(Box<Instr>),
    /// \ scan
    Scan(Box<Instr>),
    /// ∵ each
    Each(Box<Instr>),
    /// ⇌ reverse
    Reverse,
    /// ⧻ length
    Length,
    /// ⊢ first
    First,
    /// ⍏ rise (grade up)
    Rise,
    /// ⍖ fall (grade down)
    Fall,
}

/// Compile K AST to Uiua IR.
pub fn compile(_ast: &Expr) -> Result<Vec<Instr>> {
    // TODO: Implement compilation
    // This is where the K→Uiua translation happens
    Ok(vec![])
}

/// Map K verb to Uiua instruction(s).
pub fn verb_to_instr(verb: Verb, is_monadic: bool) -> Vec<Instr> {
    match (verb, is_monadic) {
        // Arithmetic
        (Verb::Plus, false) => vec![Instr::Add],
        (Verb::Minus, false) => vec![Instr::Sub],
        (Verb::Star, false) => vec![Instr::Mul],
        (Verb::Percent, false) => vec![Instr::Div],

        // Monadic forms
        (Verb::Star, true) => vec![Instr::First],      // *x = first
        (Verb::Pipe, true) => vec![Instr::Reverse],    // |x = reverse
        (Verb::Hash, true) => vec![Instr::Length],     // #x = count
        (Verb::Bang, true) => vec![Instr::Range],      // !n = range
        (Verb::Less, true) => vec![Instr::Rise],       // <x = grade up
        (Verb::Greater, true) => vec![Instr::Fall],    // >x = grade down

        // TODO: Many more mappings needed
        _ => vec![], // Not yet implemented
    }
}

/// Map K adverb to Uiua modifier.
pub fn adverb_to_instr(adverb: Adverb, inner: Instr) -> Instr {
    match adverb {
        Adverb::Over => Instr::Reduce(Box::new(inner)),
        Adverb::Scan => Instr::Scan(Box::new(inner)),
        Adverb::Each => Instr::Each(Box::new(inner)),
        // TODO: EachPrior, EachRight, EachLeft need more complex handling
        _ => inner,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_verb_mapping() {
        assert_eq!(verb_to_instr(Verb::Plus, false), vec![Instr::Add]);
        assert_eq!(verb_to_instr(Verb::Bang, true), vec![Instr::Range]);
    }
}
