//! Uiua Code Generation
//!
//! This module generates Uiua source code from Lark IR instructions.
//! The generated code can be executed by the Uiua runtime.
//!
//! ## Strategy
//!
//! We generate Uiua source code (Unicode glyphs) rather than building
//! Uiua AST directly. This gives us:
//! - Full access to Uiua features without internal API dependencies
//! - Easy debugging (can print generated code)
//! - Simpler implementation
//!
//! ## Example
//!
//! ```text
//! K source:    +/ 1 2 3 4
//! Lark IR:     [PushInt(1), PushInt(2), PushInt(3), PushInt(4), MakeArray(4), Reduce(Add)]
//! Uiua code:   /+ [1 2 3 4]
//! ```

use crate::ir::Instr;

/// Generate Uiua source code from IR instructions.
pub fn generate(instrs: &[Instr]) -> String {
    let mut gen = UiuaGen::new();
    gen.emit_instrs(instrs);
    gen.finish()
}

/// Uiua code generator state.
struct UiuaGen {
    /// Output buffer
    out: String,
    /// Stack of pending values (for proper ordering)
    /// Uiua is stack-based, so we track what's on the conceptual stack
    stack_depth: usize,
}

impl UiuaGen {
    fn new() -> Self {
        Self {
            out: String::new(),
            stack_depth: 0,
        }
    }

    fn emit_instrs(&mut self, instrs: &[Instr]) {
        // Process instructions in reverse for Uiua's right-to-left reading
        // But our IR is already in execution order, so we emit left-to-right
        // and let Uiua's stack semantics work it out
        for instr in instrs {
            self.emit_instr(instr);
        }
    }

    fn emit_instr(&mut self, instr: &Instr) {
        match instr {
            // === Push Operations ===
            Instr::PushInt(n) => {
                if !self.out.is_empty() && !self.out.ends_with(' ') && !self.out.ends_with('[') {
                    self.out.push(' ');
                }
                self.out.push_str(&n.to_string());
                self.stack_depth += 1;
            }
            Instr::PushFloat(f) => {
                if !self.out.is_empty() && !self.out.ends_with(' ') {
                    self.out.push(' ');
                }
                self.out.push_str(&f.to_string());
                self.stack_depth += 1;
            }
            Instr::PushChar(c) => {
                self.out.push_str(&format!("@{}", c));
                self.stack_depth += 1;
            }
            Instr::PushString(s) => {
                self.out.push_str(&format!("\"{}\"", s));
                self.stack_depth += 1;
            }
            Instr::PushSymbol(s) => {
                // Uiua doesn't have symbols, use string
                self.out.push_str(&format!("\"{}\"", s));
                self.stack_depth += 1;
            }
            Instr::PushNull => {
                // Uiua doesn't have null, use empty array
                self.out.push_str("[]");
                self.stack_depth += 1;
            }
            Instr::MakeArray(n) => {
                // The elements are already emitted, wrap in array syntax
                // This is tricky - we need to capture the last N items
                // For now, assume they're already space-separated
                self.out.insert_str(self.find_array_start(*n), "[");
                self.out.push(']');
                self.stack_depth = self.stack_depth.saturating_sub(*n - 1);
            }

            // === Arithmetic ===
            Instr::Add => {
                self.out.insert_str(0, "+ ");
                self.stack_depth = self.stack_depth.saturating_sub(1);
            }
            Instr::Sub => {
                self.out.insert_str(0, "- ");
                self.stack_depth = self.stack_depth.saturating_sub(1);
            }
            Instr::Mul => {
                self.out.insert_str(0, "× ");
                self.stack_depth = self.stack_depth.saturating_sub(1);
            }
            Instr::Div => {
                self.out.insert_str(0, "÷ ");
                self.stack_depth = self.stack_depth.saturating_sub(1);
            }
            Instr::Mod => {
                self.out.insert_str(0, "◿ ");
                self.stack_depth = self.stack_depth.saturating_sub(1);
            }
            Instr::Neg => {
                // Negate by multiplying by -1: ¯1×
                self.out.insert_str(0, "×¯1 ");
            }
            Instr::Recip => {
                self.out.insert_str(0, "÷ 1 ");
            }
            Instr::Floor => {
                self.out.insert_str(0, "⌊ ");
            }
            Instr::Sqrt => {
                self.out.insert_str(0, "√ ");
            }

            // === Comparison ===
            Instr::Lt => {
                self.out.insert_str(0, "< ");
                self.stack_depth = self.stack_depth.saturating_sub(1);
            }
            Instr::Gt => {
                self.out.insert_str(0, "> ");
                self.stack_depth = self.stack_depth.saturating_sub(1);
            }
            Instr::Eq => {
                self.out.insert_str(0, "= ");
                self.stack_depth = self.stack_depth.saturating_sub(1);
            }
            Instr::Neq => {
                self.out.insert_str(0, "≠ ");
                self.stack_depth = self.stack_depth.saturating_sub(1);
            }
            Instr::Min => {
                self.out.insert_str(0, "↧ ");
                self.stack_depth = self.stack_depth.saturating_sub(1);
            }
            Instr::Max => {
                self.out.insert_str(0, "↥ ");
                self.stack_depth = self.stack_depth.saturating_sub(1);
            }

            // === Logic ===
            Instr::Not => {
                self.out.insert_str(0, "¬ ");
            }
            Instr::Match => {
                self.out.insert_str(0, "≍ ");
                self.stack_depth = self.stack_depth.saturating_sub(1);
            }

            // === Structural ===
            Instr::Range => {
                self.out.insert_str(0, "⇡ ");
            }
            Instr::Length => {
                self.out.insert_str(0, "⧻ ");
            }
            Instr::First => {
                self.out.insert_str(0, "⊢ ");
            }
            Instr::Reverse => {
                self.out.insert_str(0, "⇌ ");
            }
            Instr::Join => {
                self.out.insert_str(0, "⊂ ");
                self.stack_depth = self.stack_depth.saturating_sub(1);
            }
            Instr::Enlist => {
                self.out.insert_str(0, "¤ ");
            }
            Instr::Take => {
                self.out.insert_str(0, "↙ ");
                self.stack_depth = self.stack_depth.saturating_sub(1);
            }
            Instr::Drop => {
                self.out.insert_str(0, "↘ ");
                self.stack_depth = self.stack_depth.saturating_sub(1);
            }
            Instr::Reshape => {
                self.out.insert_str(0, "↯ ");
                self.stack_depth = self.stack_depth.saturating_sub(1);
            }

            // === Sorting ===
            Instr::Rise => {
                self.out.insert_str(0, "⍏ ");
            }
            Instr::Fall => {
                self.out.insert_str(0, "⍖ ");
            }
            Instr::SortAsc => {
                // Sort by selecting with rise indices
                self.out.insert_str(0, "⊏⍏. ");
            }

            // === Search ===
            Instr::Unique => {
                self.out.insert_str(0, "◴ ");
            }
            Instr::Find => {
                self.out.insert_str(0, "⌕ ");
                self.stack_depth = self.stack_depth.saturating_sub(1);
            }
            Instr::Where => {
                self.out.insert_str(0, "⊚ ");
            }
            Instr::Group => {
                // Uiua's group is different - use classify + group
                self.out.insert_str(0, "⊕∘⊛ ");
            }

            // === Type ===
            Instr::Type => {
                self.out.insert_str(0, "type ");
            }
            Instr::IsNull => {
                // Check if empty
                self.out.insert_str(0, "=0⧻ ");
            }

            // === Indexing ===
            Instr::Select => {
                self.out.insert_str(0, "⊏ ");
                self.stack_depth = self.stack_depth.saturating_sub(1);
            }

            // === Modifiers ===
            Instr::Reduce(op) => {
                let op_glyph = self.instr_to_glyph(op);
                self.out.insert_str(0, &format!("/{} ", op_glyph));
            }
            Instr::Scan(op) => {
                let op_glyph = self.instr_to_glyph(op);
                self.out.insert_str(0, &format!("\\{} ", op_glyph));
            }
            Instr::Each(op) => {
                let op_glyph = self.instr_to_glyph(op);
                self.out.insert_str(0, &format!("∵{} ", op_glyph));
            }
            Instr::EachPrior(op) => {
                // Each-prior: apply op to adjacent pairs
                // In Uiua, use windows of 2 then reduce each window
                // ≡/op ◫2 arr
                let op_glyph = self.instr_to_glyph(op);
                self.out.insert_str(0, &format!("≡/{} ◫2 ", op_glyph));
            }
            Instr::Table(op) => {
                let op_glyph = self.instr_to_glyph(op);
                self.out.insert_str(0, &format!("⊞{} ", op_glyph));
            }

            // === Control ===
            Instr::LoadVar(name) => {
                self.out.push_str(name);
                self.out.push(' ');
                self.stack_depth += 1;
            }
            Instr::StoreVar(name) => {
                // Uiua uses ← for binding
                self.out.insert_str(0, &format!("{} ← ", name));
            }
            Instr::Call(body) => {
                // Inline the body for now
                let inner = generate(body);
                self.out.push_str(&format!("({})", inner));
            }
            Instr::Cond(cond, then_br, else_br) => {
                let cond_code = generate(cond);
                let then_code = generate(then_br);
                let else_code = generate(else_br);
                // Uiua conditional: ?(then)(else) condition
                self.out.insert_str(0, &format!("?({})({}) {} ", then_code, else_code, cond_code));
            }
            Instr::Dup => {
                self.out.insert_str(0, ". ");
                self.stack_depth += 1;
            }
            Instr::Swap => {
                // Uiua swap is : (ASCII colon)
                self.out.insert_str(0, ": ");
            }
            Instr::Pop => {
                self.out.insert_str(0, "⋅ ");
                self.stack_depth = self.stack_depth.saturating_sub(1);
            }

            // === Functions ===
            Instr::MakeClosure(params, body) => {
                let body_code = generate(body);
                if params.is_empty() {
                    self.out.push_str(&format!("({})", body_code));
                } else {
                    // Uiua uses implicit stack params, so just emit the body
                    self.out.push_str(&format!("({})", body_code));
                }
                self.stack_depth += 1;
            }
            Instr::Apply(n) => {
                // The function is on stack, apply to N args below it
                // In Uiua, just calling the function will consume stack items
                self.out.insert_str(0, "!");  // Call function
                self.stack_depth = self.stack_depth.saturating_sub(*n);
            }
            Instr::MakeProjection(_n, _filled) => {
                // Projections need special handling - for now emit a placeholder
                self.out.push_str("# projection ");
            }
            Instr::BindImplicit(_n) => {
                // Implicit binding handled by Uiua's stack model
            }
        }
    }

    /// Convert a single instruction to its Uiua glyph.
    fn instr_to_glyph(&self, instr: &Instr) -> &'static str {
        match instr {
            Instr::Add => "+",
            Instr::Sub => "-",
            Instr::Mul => "×",
            Instr::Div => "÷",
            Instr::Mod => "◿",
            Instr::Neg => "¯",
            Instr::Lt => "<",
            Instr::Gt => ">",
            Instr::Eq => "=",
            Instr::Min => "↧",
            Instr::Max => "↥",
            Instr::Not => "¬",
            Instr::First => "⊢",
            Instr::Reverse => "⇌",
            Instr::Join => "⊂",
            Instr::Length => "⧻",
            _ => "∘", // Identity for unknown
        }
    }

    /// Find the position to insert array bracket for N elements.
    fn find_array_start(&self, n: usize) -> usize {
        if n == 0 {
            return self.out.len();
        }

        let mut count = 0;
        let mut pos = self.out.len();
        let bytes = self.out.as_bytes();

        while pos > 0 && count < n {
            pos -= 1;
            // Skip whitespace backwards
            while pos > 0 && bytes[pos] == b' ' {
                pos -= 1;
            }
            // Find start of this token
            let _token_end = pos + 1;
            while pos > 0 && bytes[pos] != b' ' && bytes[pos] != b'[' {
                pos -= 1;
            }
            if bytes[pos] == b' ' || bytes[pos] == b'[' {
                pos += 1;
            }
            count += 1;
            if count < n && pos > 0 {
                pos -= 1; // Move before space
            }
        }
        pos
    }

    fn finish(self) -> String {
        self.out.trim().to_string()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ir::Instr;

    #[test]
    fn test_gen_int() {
        let ir = vec![Instr::PushInt(42)];
        assert_eq!(generate(&ir), "42");
    }

    #[test]
    fn test_gen_add() {
        let ir = vec![
            Instr::PushInt(3),
            Instr::PushInt(2),
            Instr::Add,
        ];
        // Uiua: + 2 3 (prefix notation)
        let code = generate(&ir);
        assert!(code.contains("+"));
        assert!(code.contains("2"));
        assert!(code.contains("3"));
    }

    #[test]
    fn test_gen_range() {
        let ir = vec![Instr::PushInt(5), Instr::Range];
        let code = generate(&ir);
        assert!(code.contains("⇡"));
        assert!(code.contains("5"));
    }

    #[test]
    fn test_gen_reduce() {
        let ir = vec![
            Instr::PushInt(1),
            Instr::PushInt(2),
            Instr::PushInt(3),
            Instr::MakeArray(3),
            Instr::Reduce(Box::new(Instr::Add)),
        ];
        let code = generate(&ir);
        assert!(code.contains("/+"));
    }
}
