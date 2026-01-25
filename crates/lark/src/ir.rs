//! Intermediate Representation for Uiua backend.
//!
//! This module compiles K AST to Uiua-compatible IR that can be
//! executed by the Uiua VM. The key transformation is converting
//! K's right-to-left applicative model to stack-based operations.
//!
//! ## Compilation Strategy
//!
//! K's right-to-left evaluation naturally maps to stack operations:
//! - K: `+/ 1 2 3` → Stack: `[1,2,3] reduce(+)`
//! - K: `2 * 3 + 4` → Stack: `4 3 + 2 *` (reverse order, then ops)
//!
//! The compiler walks the AST in reverse evaluation order (left-to-right
//! in K terms), emitting push instructions for values and operation
//! instructions for verbs/adverbs.

use crate::ast::{Adverb, Expr, Verb};
use crate::error::{LarkError, Result};

/// Uiua-style IR instruction.
///
/// These instructions operate on an implicit stack. Values are pushed,
/// and operations consume arguments from the stack and push results.
#[derive(Debug, Clone, PartialEq)]
pub enum Instr {
    // === Push Operations ===

    /// Push integer onto stack.
    PushInt(i64),
    /// Push float onto stack.
    PushFloat(f64),
    /// Push character onto stack.
    PushChar(char),
    /// Push string (as char array) onto stack.
    PushString(String),
    /// Push symbol onto stack.
    PushSymbol(String),
    /// Push null onto stack.
    PushNull,
    /// Push array built from N stack elements.
    MakeArray(usize),

    // === Arithmetic (Dyadic) ===

    /// + add: pop 2, push sum
    Add,
    /// - subtract: pop 2, push difference
    Sub,
    /// × multiply: pop 2, push product
    Mul,
    /// ÷ divide: pop 2, push quotient
    Div,
    /// % modulo: pop 2, push remainder
    Mod,

    // === Arithmetic (Monadic) ===

    /// Negate: pop 1, push negated
    Neg,
    /// Reciprocal: pop 1, push 1/x
    Recip,
    /// Floor: pop 1, push floor
    Floor,
    /// Square root: pop 1, push sqrt
    Sqrt,

    // === Comparison ===

    /// Less than: pop 2, push 0 or 1
    Lt,
    /// Greater than: pop 2, push 0 or 1
    Gt,
    /// Equal: pop 2, push 0 or 1
    Eq,
    /// Not equal: pop 2, push 0 or 1
    Neq,
    /// Minimum: pop 2, push min
    Min,
    /// Maximum: pop 2, push max
    Max,

    // === Logic ===

    /// Logical not: pop 1, push !x
    Not,
    /// Match (deep equality): pop 2, push 0 or 1
    Match,

    // === Structural ===

    /// ⇡ Range: pop 1, push 0..n-1
    Range,
    /// ⧻ Length: pop 1, push count
    Length,
    /// ⊢ First: pop 1, push first element
    First,
    /// ⇌ Reverse: pop 1, push reversed
    Reverse,
    /// ⊂ Join: pop 2, push concatenated
    Join,
    /// Enlist: pop 1, push as 1-element array
    Enlist,
    /// ↙ Take: pop 2 (n, arr), push first n elements
    Take,
    /// ↘ Drop: pop 2 (n, arr), push after dropping n
    Drop,
    /// ↯ Reshape: pop 2 (shape, arr), push reshaped
    Reshape,

    // === Sorting & Grading ===

    /// ⍏ Rise (grade up): pop 1, push indices for ascending sort
    Rise,
    /// ⍖ Fall (grade down): pop 1, push indices for descending sort
    Fall,
    /// Sort ascending: pop 1, push sorted
    SortAsc,

    // === Search ===

    /// ◴ Deduplicate/Unique: pop 1, push unique elements
    Unique,
    /// ⌕ Find: pop 2, push indices
    Find,
    /// ⊚ Where (indices of truthy): pop 1, push indices
    Where,

    // === Grouping ===

    /// Group by indices: pop 1, push grouped (K's monadic =)
    Group,

    // === Type ===

    /// Type: pop 1, push type code
    Type,
    /// Is null: pop 1, push 0 or 1
    IsNull,

    // === Indexing ===

    /// Select/Index: pop 2 (indices, arr), push selected elements
    Select,

    // === Adverb/Modifier Instructions ===

    /// / Reduce with operation
    Reduce(Box<Instr>),
    /// \ Scan with operation
    Scan(Box<Instr>),
    /// ∵ Each (map) with operation
    Each(Box<Instr>),
    /// Each-prior with operation (K's ':)
    EachPrior(Box<Instr>),
    /// ⊞ Table (outer product) - used for each-right/each-left
    Table(Box<Instr>),

    // === Control ===

    /// Load variable from environment
    LoadVar(String),
    /// Store top of stack to variable
    StoreVar(String),
    /// Call a compiled function with N arguments from stack
    Call(Vec<Instr>),
    /// Conditional: (condition_instrs, then_instrs, else_instrs)
    Cond(Vec<Instr>, Vec<Instr>, Vec<Instr>),
    /// Duplicate top of stack
    Dup,
    /// Swap top two stack elements
    Swap,
    /// Pop and discard top of stack
    Pop,

    // === Functions ===

    /// Create a closure: (param_names, body_instrs)
    /// Captures current environment
    MakeClosure(Vec<String>, Vec<Instr>),
    /// Apply function on stack to N arguments
    Apply(usize),
    /// Create a projection (partial application): (param_count, filled_positions)
    /// filled_positions[i] = Some(instr) if arg i is filled, None if hole
    MakeProjection(usize, Vec<Option<Vec<Instr>>>),
    /// Bind implicit params (x, y, z) from stack
    BindImplicit(usize),
}

/// IR Compiler state.
pub struct Compiler {
    /// Compiled instructions.
    code: Vec<Instr>,
}

impl Compiler {
    /// Create a new compiler.
    pub fn new() -> Self {
        Self { code: Vec::new() }
    }

    /// Compile a K expression to IR.
    pub fn compile(&mut self, ast: &Expr) -> Result<Vec<Instr>> {
        self.code.clear();
        self.emit_expr(ast)?;
        Ok(std::mem::take(&mut self.code))
    }

    /// Emit instructions for an expression.
    fn emit_expr(&mut self, expr: &Expr) -> Result<()> {
        match expr {
            // === Literals ===
            Expr::Int(n) => {
                self.code.push(Instr::PushInt(*n));
            }
            Expr::Float(f) => {
                self.code.push(Instr::PushFloat(*f));
            }
            Expr::Char(c) => {
                self.code.push(Instr::PushChar(*c));
            }
            Expr::String(s) => {
                self.code.push(Instr::PushString(s.clone()));
            }
            Expr::Symbol(s) => {
                self.code.push(Instr::PushSymbol(s.clone()));
            }
            Expr::Null => {
                self.code.push(Instr::PushNull);
            }
            Expr::List(items) => {
                // Push each item, then make array
                for item in items {
                    self.emit_expr(item)?;
                }
                self.code.push(Instr::MakeArray(items.len()));
            }
            Expr::Table(_) => {
                return Err(LarkError::Compile("Tables not yet supported in IR".into()));
            }

            // === Variables ===
            Expr::Var(name) => {
                self.code.push(Instr::LoadVar(name.clone()));
            }
            Expr::Assign(name, value) => {
                self.emit_expr(value)?;
                self.code.push(Instr::Dup); // Keep value on stack as result
                self.code.push(Instr::StoreVar(name.clone()));
            }

            // === Monadic Verbs ===
            Expr::Monad(verb, arg) => {
                // Push argument first, then apply operation
                self.emit_expr(arg)?;
                self.emit_monad(*verb)?;
            }

            // === Dyadic Verbs ===
            Expr::Dyad(verb, left, right) => {
                // Stack order: right first, then left (for natural pop order)
                // Most dyadic ops: left op right → push right, push left, op
                self.emit_expr(right)?;
                self.emit_expr(left)?;
                self.emit_dyad(*verb)?;
            }

            // === Adverbs ===
            Expr::Adverb(adverb, inner) => {
                // For adverbs applied to verbs, we need special handling
                self.emit_adverb(*adverb, inner)?;
            }

            Expr::DyadicAdverb(adverb, verb, left, right) => {
                self.emit_expr(right)?;
                self.emit_expr(left)?;
                let verb_instr = self.verb_to_dyadic_instr(*verb)?;
                match adverb {
                    Adverb::EachRight => {
                        self.code.push(Instr::Table(Box::new(verb_instr)));
                    }
                    Adverb::EachLeft => {
                        self.code.push(Instr::Swap);
                        self.code.push(Instr::Table(Box::new(verb_instr)));
                    }
                    _ => {
                        return Err(LarkError::Compile(format!(
                            "Dyadic adverb {:?} not yet supported",
                            adverb
                        )));
                    }
                }
            }

            // === Functions ===
            Expr::Lambda(params, body) => {
                // Compile body to separate instruction stream
                let mut body_compiler = Compiler::new();
                let body_code = body_compiler.compile(body)?;

                // Determine parameter names
                let param_names = if params.is_empty() {
                    // Implicit params: check body for x, y, z usage
                    // For now, assume x is always used for single-arg lambdas
                    vec!["x".to_string()]
                } else {
                    params.clone()
                };

                // Create a closure that captures the environment
                self.code.push(Instr::MakeClosure(param_names, body_code));
            }

            Expr::Apply(func, args) => {
                // Check if this is an adverb application like +/[1 2 3]
                match func.as_ref() {
                    Expr::Adverb(adverb, inner_expr) => {
                        // This is an adverb-modified verb applied to args
                        // e.g., +/[1 2 3] or +/ 1 2 3
                        if args.len() == 1 {
                            self.emit_expr(&args[0])?;
                            self.emit_adverb_verb(*adverb, inner_expr)?;
                        } else {
                            return Err(LarkError::Compile(
                                "Adverb application with multiple args not yet supported".into(),
                            ));
                        }
                    }
                    _ => {
                        // Regular function application
                        // Push args first (they'll be on stack when function runs)
                        for arg in args.iter() {
                            self.emit_expr(arg)?;
                        }
                        // Then emit the function (which pushes a closure)
                        self.emit_expr(func)?;
                        // Apply the function to N arguments
                        self.code.push(Instr::Apply(args.len()));
                    }
                }
            }

            Expr::Project(func, args) => {
                // Compile each filled argument position
                let mut filled: Vec<Option<Vec<Instr>>> = Vec::new();
                for arg_opt in args.iter() {
                    match arg_opt {
                        Some(arg) => {
                            let mut arg_compiler = Compiler::new();
                            let arg_code = arg_compiler.compile(arg)?;
                            filled.push(Some(arg_code));
                        }
                        None => {
                            filled.push(None); // Hole for later
                        }
                    }
                }

                // Emit the function
                self.emit_expr(func)?;

                // Create the projection
                self.code.push(Instr::MakeProjection(args.len(), filled));
            }

            // === Control ===
            Expr::Cond(branches, else_) => {
                // Simple two-branch conditional for now
                if branches.len() == 1 {
                    let (cond, then) = &branches[0];
                    let mut cond_compiler = Compiler::new();
                    let cond_code = cond_compiler.compile(cond)?;

                    let mut then_compiler = Compiler::new();
                    let then_code = then_compiler.compile(then)?;

                    let else_code = if let Some(e) = else_ {
                        let mut else_compiler = Compiler::new();
                        else_compiler.compile(e)?
                    } else {
                        vec![Instr::PushNull]
                    };

                    self.code.push(Instr::Cond(cond_code, then_code, else_code));
                } else {
                    return Err(LarkError::Compile(
                        "Multi-branch conditionals not yet supported".into(),
                    ));
                }
            }

            Expr::Seq(exprs) => {
                for (i, expr) in exprs.iter().enumerate() {
                    self.emit_expr(expr)?;
                    // Pop intermediate results except the last
                    if i < exprs.len() - 1 {
                        self.code.push(Instr::Pop);
                    }
                }
            }
        }

        Ok(())
    }

    /// Emit monadic verb instruction.
    fn emit_monad(&mut self, verb: Verb) -> Result<()> {
        let instr = match verb {
            Verb::Plus => Instr::Dup, // +x = identity/flip (simplified to dup for now)
            Verb::Minus => Instr::Neg,
            Verb::Star => Instr::First,
            Verb::Percent => Instr::Recip,
            Verb::Bang => Instr::Range,
            Verb::Hash => Instr::Length,
            Verb::Underscore => Instr::Floor,
            Verb::Comma => Instr::Enlist,
            Verb::Caret => Instr::SortAsc, // ^x = sort (K9) or null check (K6)
            Verb::Less => Instr::Rise,
            Verb::Greater => Instr::Fall,
            Verb::Equal => Instr::Group,
            Verb::Tilde => Instr::Not,
            Verb::Ampersand => Instr::Where,
            Verb::Pipe => Instr::Reverse,
            Verb::At => Instr::Type,
            Verb::Question => Instr::Unique,
            Verb::Dollar => {
                // $x = string representation - not directly in Uiua
                return Err(LarkError::Compile(
                    "Monadic $ (string) not yet implemented".into(),
                ));
            }
            Verb::Dot | Verb::Colon => {
                return Err(LarkError::Compile(format!(
                    "Monadic {:?} not supported in IR",
                    verb
                )));
            }
        };
        self.code.push(instr);
        Ok(())
    }

    /// Emit dyadic verb instruction.
    fn emit_dyad(&mut self, verb: Verb) -> Result<()> {
        let instr = self.verb_to_dyadic_instr(verb)?;
        self.code.push(instr);
        Ok(())
    }

    /// Convert verb to dyadic instruction.
    fn verb_to_dyadic_instr(&self, verb: Verb) -> Result<Instr> {
        Ok(match verb {
            Verb::Plus => Instr::Add,
            Verb::Minus => Instr::Sub,
            Verb::Star => Instr::Mul,
            Verb::Percent => Instr::Div,
            Verb::Bang => Instr::Mod, // x!y = y mod x
            Verb::Hash => Instr::Take, // n#x = take/reshape
            Verb::Underscore => Instr::Drop, // n_x = drop
            Verb::Comma => Instr::Join,
            Verb::Caret => {
                // x^y = except/fill - complex semantics
                return Err(LarkError::Compile(
                    "Dyadic ^ (except/fill) not yet implemented".into(),
                ));
            }
            Verb::Less => Instr::Lt,
            Verb::Greater => Instr::Gt,
            Verb::Equal => Instr::Eq,
            Verb::Tilde => Instr::Match,
            Verb::Ampersand => Instr::Min,
            Verb::Pipe => Instr::Max,
            Verb::At => Instr::Select, // x@y = index
            Verb::Question => Instr::Find, // x?y = find
            Verb::Dollar => {
                // x$y = cast/pad
                return Err(LarkError::Compile(
                    "Dyadic $ (cast) not yet implemented".into(),
                ));
            }
            Verb::Dot | Verb::Colon => {
                return Err(LarkError::Compile(format!(
                    "Dyadic {:?} not supported in IR",
                    verb
                )));
            }
        })
    }

    /// Emit adverb-modified expression (old style - when adverb is applied inline).
    fn emit_adverb(&mut self, adverb: Adverb, inner: &Expr) -> Result<()> {
        // The inner expression should be a verb or adverb-modified verb
        // For now, handle the common case of adverb applied to a monadic verb call

        match inner {
            // Pattern: verb applied as adverb, e.g., +/ means reduce with +
            Expr::Monad(verb, arg) => {
                // This is the application: (verb adverb) arg
                // e.g., +/x means reduce x with +
                self.emit_expr(arg.as_ref())?;
                let verb_instr = self.verb_to_dyadic_instr(*verb)?;
                let adverb_instr = match adverb {
                    Adverb::Over => Instr::Reduce(Box::new(verb_instr)),
                    Adverb::Scan => Instr::Scan(Box::new(verb_instr)),
                    Adverb::Each => Instr::Each(Box::new(self.verb_to_monadic_instr(*verb)?)),
                    Adverb::EachPrior => Instr::EachPrior(Box::new(verb_instr)),
                    Adverb::EachRight | Adverb::EachLeft => {
                        return Err(LarkError::Compile(
                            "each-right/each-left require dyadic context".into(),
                        ));
                    }
                };
                self.code.push(adverb_instr);
            }

            // Handle the case where we have just a verb (not applied)
            _ => {
                // This might be defining an adverb-modified verb without application
                // For now, treat it as an error - needs proper tacit support
                return Err(LarkError::Compile(
                    "Unapplied adverb expressions not yet supported".into(),
                ));
            }
        }

        Ok(())
    }

    /// Emit adverb-modified verb (when the verb part is parsed separately).
    /// The argument should already be on the stack.
    fn emit_adverb_verb(&mut self, adverb: Adverb, inner: &Expr) -> Result<()> {
        // Extract the verb from the inner expression
        // The parser produces Monad(verb, Null) for just a verb like "+"
        let verb = match inner {
            Expr::Monad(v, _) => *v,
            _ => {
                return Err(LarkError::Compile(format!(
                    "Expected verb in adverb expression, got {:?}",
                    inner
                )));
            }
        };

        let verb_instr = self.verb_to_dyadic_instr(verb)?;
        let adverb_instr = match adverb {
            Adverb::Over => Instr::Reduce(Box::new(verb_instr)),
            Adverb::Scan => Instr::Scan(Box::new(verb_instr)),
            Adverb::Each => Instr::Each(Box::new(self.verb_to_monadic_instr(verb)?)),
            Adverb::EachPrior => Instr::EachPrior(Box::new(verb_instr)),
            Adverb::EachRight | Adverb::EachLeft => {
                return Err(LarkError::Compile(
                    "each-right/each-left require dyadic context".into(),
                ));
            }
        };
        self.code.push(adverb_instr);
        Ok(())
    }

    /// Convert verb to monadic instruction.
    fn verb_to_monadic_instr(&self, verb: Verb) -> Result<Instr> {
        Ok(match verb {
            Verb::Minus => Instr::Neg,
            Verb::Star => Instr::First,
            Verb::Percent => Instr::Recip,
            Verb::Bang => Instr::Range,
            Verb::Hash => Instr::Length,
            Verb::Underscore => Instr::Floor,
            Verb::Comma => Instr::Enlist,
            Verb::Less => Instr::Rise,
            Verb::Greater => Instr::Fall,
            Verb::Equal => Instr::Group,
            Verb::Tilde => Instr::Not,
            Verb::Ampersand => Instr::Where,
            Verb::Pipe => Instr::Reverse,
            Verb::At => Instr::Type,
            Verb::Question => Instr::Unique,
            _ => {
                return Err(LarkError::Compile(format!(
                    "No monadic form for {:?}",
                    verb
                )));
            }
        })
    }
}

impl Default for Compiler {
    fn default() -> Self {
        Self::new()
    }
}

/// Compile K AST to Uiua IR.
pub fn compile(ast: &Expr) -> Result<Vec<Instr>> {
    let mut compiler = Compiler::new();
    compiler.compile(ast)
}

/// Pretty-print IR instructions.
pub fn pretty_print(instrs: &[Instr]) -> String {
    let mut out = String::new();
    for (i, instr) in instrs.iter().enumerate() {
        out.push_str(&format!("{:3}: {}\n", i, format_instr(instr)));
    }
    out
}

fn format_instr(instr: &Instr) -> String {
    match instr {
        Instr::PushInt(n) => format!("PUSH_INT {}", n),
        Instr::PushFloat(f) => format!("PUSH_FLOAT {}", f),
        Instr::PushChar(c) => format!("PUSH_CHAR '{}'", c),
        Instr::PushString(s) => format!("PUSH_STR \"{}\"", s),
        Instr::PushSymbol(s) => format!("PUSH_SYM `{}", s),
        Instr::PushNull => "PUSH_NULL".into(),
        Instr::MakeArray(n) => format!("MAKE_ARRAY {}", n),
        Instr::Add => "ADD".into(),
        Instr::Sub => "SUB".into(),
        Instr::Mul => "MUL".into(),
        Instr::Div => "DIV".into(),
        Instr::Mod => "MOD".into(),
        Instr::Neg => "NEG".into(),
        Instr::Recip => "RECIP".into(),
        Instr::Floor => "FLOOR".into(),
        Instr::Sqrt => "SQRT".into(),
        Instr::Lt => "LT".into(),
        Instr::Gt => "GT".into(),
        Instr::Eq => "EQ".into(),
        Instr::Neq => "NEQ".into(),
        Instr::Min => "MIN".into(),
        Instr::Max => "MAX".into(),
        Instr::Not => "NOT".into(),
        Instr::Match => "MATCH".into(),
        Instr::Range => "RANGE".into(),
        Instr::Length => "LENGTH".into(),
        Instr::First => "FIRST".into(),
        Instr::Reverse => "REVERSE".into(),
        Instr::Join => "JOIN".into(),
        Instr::Enlist => "ENLIST".into(),
        Instr::Take => "TAKE".into(),
        Instr::Drop => "DROP".into(),
        Instr::Reshape => "RESHAPE".into(),
        Instr::Rise => "RISE".into(),
        Instr::Fall => "FALL".into(),
        Instr::SortAsc => "SORT_ASC".into(),
        Instr::Unique => "UNIQUE".into(),
        Instr::Find => "FIND".into(),
        Instr::Where => "WHERE".into(),
        Instr::Group => "GROUP".into(),
        Instr::Type => "TYPE".into(),
        Instr::IsNull => "IS_NULL".into(),
        Instr::Select => "SELECT".into(),
        Instr::Reduce(op) => format!("REDUCE({})", format_instr(op)),
        Instr::Scan(op) => format!("SCAN({})", format_instr(op)),
        Instr::Each(op) => format!("EACH({})", format_instr(op)),
        Instr::EachPrior(op) => format!("EACH_PRIOR({})", format_instr(op)),
        Instr::Table(op) => format!("TABLE({})", format_instr(op)),
        Instr::LoadVar(name) => format!("LOAD_VAR {}", name),
        Instr::StoreVar(name) => format!("STORE_VAR {}", name),
        Instr::Call(code) => format!("CALL [{}]", code.len()),
        Instr::Cond(_, _, _) => "COND".into(),
        Instr::Dup => "DUP".into(),
        Instr::Swap => "SWAP".into(),
        Instr::Pop => "POP".into(),
        Instr::MakeClosure(params, body) => {
            format!("MAKE_CLOSURE({:?}, [{}])", params, body.len())
        }
        Instr::Apply(n) => format!("APPLY {}", n),
        Instr::MakeProjection(n, filled) => {
            let holes: Vec<_> = filled.iter().map(|f| if f.is_some() { "filled" } else { "hole" }).collect();
            format!("MAKE_PROJECTION({}, {:?})", n, holes)
        }
        Instr::BindImplicit(n) => format!("BIND_IMPLICIT {}", n),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::lexer;
    use crate::parser;

    fn compile_str(src: &str) -> Result<Vec<Instr>> {
        let tokens = lexer::lex(src)?;
        let ast = parser::parse(&tokens)?;
        compile(&ast)
    }

    #[test]
    fn test_compile_int() {
        let ir = compile_str("42").unwrap();
        assert_eq!(ir, vec![Instr::PushInt(42)]);
    }

    #[test]
    fn test_compile_add() {
        let ir = compile_str("2+3").unwrap();
        assert_eq!(
            ir,
            vec![Instr::PushInt(3), Instr::PushInt(2), Instr::Add]
        );
    }

    #[test]
    fn test_compile_range() {
        let ir = compile_str("!5").unwrap();
        assert_eq!(ir, vec![Instr::PushInt(5), Instr::Range]);
    }

    #[test]
    fn test_compile_sum() {
        let ir = compile_str("+/1 2 3").unwrap();
        // Should compile to: push array, reduce with add
        assert_eq!(
            ir,
            vec![
                Instr::PushInt(1),
                Instr::PushInt(2),
                Instr::PushInt(3),
                Instr::MakeArray(3),
                Instr::Reduce(Box::new(Instr::Add)),
            ]
        );
    }

    #[test]
    fn test_compile_chain() {
        // 2*3+4 = 2*(3+4) = 2*7 = 14 (right-to-left)
        let ir = compile_str("2*3+4").unwrap();
        // Stack: push 4, push 3, add, push 2, mul
        assert_eq!(
            ir,
            vec![
                Instr::PushInt(4),
                Instr::PushInt(3),
                Instr::Add,
                Instr::PushInt(2),
                Instr::Mul,
            ]
        );
    }

    #[test]
    fn test_compile_negate() {
        let ir = compile_str("-5").unwrap();
        assert_eq!(ir, vec![Instr::PushInt(5), Instr::Neg]);
    }

    #[test]
    fn test_compile_first() {
        let ir = compile_str("*1 2 3").unwrap();
        assert_eq!(
            ir,
            vec![
                Instr::PushInt(1),
                Instr::PushInt(2),
                Instr::PushInt(3),
                Instr::MakeArray(3),
                Instr::First,
            ]
        );
    }

    #[test]
    fn test_compile_reverse() {
        let ir = compile_str("|1 2 3").unwrap();
        assert_eq!(
            ir,
            vec![
                Instr::PushInt(1),
                Instr::PushInt(2),
                Instr::PushInt(3),
                Instr::MakeArray(3),
                Instr::Reverse,
            ]
        );
    }

    #[test]
    fn test_pretty_print() {
        let ir = compile_str("+/!5").unwrap();
        let pp = pretty_print(&ir);
        assert!(pp.contains("RANGE"));
        assert!(pp.contains("REDUCE(ADD)"));
    }
}
