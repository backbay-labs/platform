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
    /// Byte positions where each stack element starts (for MakeArray)
    /// This allows proper UTF-8 aware array bracket insertion
    element_positions: Vec<usize>,
}

impl UiuaGen {
    fn new() -> Self {
        Self {
            out: String::new(),
            element_positions: Vec::new(),
        }
    }

    /// Record the start position of a new stack element.
    fn push_element(&mut self) {
        self.element_positions.push(self.out.len());
    }

    /// Pop N elements from position tracking, return start of first popped.
    fn pop_elements(&mut self, n: usize) -> Option<usize> {
        if n == 0 || self.element_positions.is_empty() {
            return None;
        }
        let start_idx = self.element_positions.len().saturating_sub(n);
        let start_pos = self.element_positions.get(start_idx).copied();
        self.element_positions.truncate(start_idx);
        start_pos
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
                self.push_element();
                self.out.push_str(&n.to_string());
            }
            Instr::PushFloat(f) => {
                if !self.out.is_empty() && !self.out.ends_with(' ') {
                    self.out.push(' ');
                }
                self.push_element();
                self.out.push_str(&f.to_string());
            }
            Instr::PushChar(c) => {
                self.push_element();
                self.out.push_str(&format!("@{}", c));
            }
            Instr::PushString(s) => {
                self.push_element();
                self.out.push_str(&format!("\"{}\"", s));
            }
            Instr::PushSymbol(s) => {
                // Uiua doesn't have symbols, use string
                self.push_element();
                self.out.push_str(&format!("\"{}\"", s));
            }
            Instr::PushNull => {
                // Uiua doesn't have null, use empty array
                self.push_element();
                self.out.push_str("[]");
            }
            Instr::MakeArray(n) => {
                // The elements are already emitted, wrap in array syntax
                // Use tracked positions for UTF-8 safe insertion
                if let Some(start_pos) = self.pop_elements(*n) {
                    self.out.insert_str(start_pos, "[");
                    self.out.push(']');
                    // The array is now a single element
                    self.push_element();
                } else {
                    // Fallback for empty array
                    self.push_element();
                    self.out.push_str("[]");
                }
            }

            // === Arithmetic ===
            Instr::Add => {
                self.out.insert_str(0, "+ ");
                self.pop_elements(1);
            }
            Instr::Sub => {
                self.out.insert_str(0, "- ");
                self.pop_elements(1);
            }
            Instr::Mul => {
                self.out.insert_str(0, "× ");
                self.pop_elements(1);
            }
            Instr::Div => {
                self.out.insert_str(0, "÷ ");
                self.pop_elements(1);
            }
            Instr::Mod => {
                self.out.insert_str(0, "◿ ");
                self.pop_elements(1);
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
                self.pop_elements(1);
            }
            Instr::Gt => {
                self.out.insert_str(0, "> ");
                self.pop_elements(1);
            }
            Instr::Eq => {
                self.out.insert_str(0, "= ");
                self.pop_elements(1);
            }
            Instr::Neq => {
                self.out.insert_str(0, "≠ ");
                self.pop_elements(1);
            }
            Instr::Min => {
                self.out.insert_str(0, "↧ ");
                self.pop_elements(1);
            }
            Instr::Max => {
                self.out.insert_str(0, "↥ ");
                self.pop_elements(1);
            }

            // === Logic ===
            Instr::Not => {
                self.out.insert_str(0, "¬ ");
            }
            Instr::Match => {
                self.out.insert_str(0, "≍ ");
                self.pop_elements(1);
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
                self.pop_elements(1);
            }
            Instr::Enlist => {
                self.out.insert_str(0, "¤ ");
            }
            Instr::Take => {
                self.out.insert_str(0, "↙ ");
                self.pop_elements(1);
            }
            Instr::Drop => {
                self.out.insert_str(0, "↘ ");
                self.pop_elements(1);
            }
            Instr::Reshape => {
                self.out.insert_str(0, "↯ ");
                self.pop_elements(1);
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
                self.pop_elements(1);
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
                self.pop_elements(1);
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
                self.push_element();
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
                self.push_element();
            }
            Instr::Swap => {
                // Uiua swap is : (ASCII colon)
                self.out.insert_str(0, ": ");
            }
            Instr::Pop => {
                self.out.insert_str(0, "⋅ ");
                self.pop_elements(1);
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
                self.push_element();
            }
            Instr::Apply(n) => {
                // The function is on stack, apply to N args below it
                // In Uiua, just calling the function will consume stack items
                self.out.insert_str(0, "!");  // Call function
                self.pop_elements(*n);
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
