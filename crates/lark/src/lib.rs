//! # Lark - Little Array Rust K
//!
//! A K dialect that transpiles to Uiua IR, combining K's terse syntax
//! with Uiua's battle-tested VM, SIMD optimizations, and WASM support.
//!
//! ## Quick Start
//!
//! ```rust,ignore
//! use lark::{Lark, Value};
//!
//! let mut lark = Lark::new();
//! let result = lark.eval("+/!10").unwrap();
//! assert_eq!(result, Value::Int(45));
//! ```
//!
//! ## Architecture
//!
//! ```text
//! K source → Lexer → Parser → AST → IR Compiler → Uiua IR → Uiua VM
//!            ─────────────────────   ───────────────────────────────
//!                  lark crate              uiua crate (future)
//! ```

pub mod lexer;
pub mod parser;
pub mod ast;
pub mod ir;
pub mod error;
pub mod value;

pub use error::{LarkError, Result};
pub use value::Value;

/// The Lark interpreter/transpiler.
pub struct Lark {
    /// Global environment for variables and functions.
    env: std::collections::HashMap<String, Value>,
}

impl Lark {
    /// Create a new Lark instance.
    pub fn new() -> Self {
        Self {
            env: std::collections::HashMap::new(),
        }
    }

    /// Evaluate a K expression and return the result.
    pub fn eval(&mut self, source: &str) -> Result<Value> {
        let tokens = lexer::lex(source)?;
        let ast = parser::parse(&tokens)?;
        let result = self.interpret(&ast)?;
        Ok(result)
    }

    /// Interpret an AST node.
    fn interpret(&mut self, ast: &ast::Expr) -> Result<Value> {
        use ast::Expr;

        match ast {
            // === Literals ===
            Expr::Int(n) => Ok(Value::Int(*n)),
            Expr::Float(f) => Ok(Value::Float(*f)),
            Expr::String(s) => Ok(Value::List(s.chars().map(Value::Char).collect())),
            Expr::Symbol(s) => Ok(Value::Symbol(s.clone())),
            Expr::Null => Ok(Value::Null),

            Expr::List(items) => {
                let values: Result<Vec<_>> = items.iter().map(|e| self.interpret(e)).collect();
                Ok(Value::List(values?))
            }

            // === Monadic verbs ===
            Expr::Monad(verb, x) => {
                let x = self.interpret(x)?;
                self.apply_monad(*verb, x)
            }

            // === Dyadic verbs ===
            Expr::Dyad(verb, x, y) => {
                let x = self.interpret(x)?;
                let y = self.interpret(y)?;
                self.apply_dyad(*verb, x, y)
            }

            // === Adverbs ===
            Expr::Adverb(adverb, inner) => {
                // For adverbs, we need to extract the verb and apply it
                match inner.as_ref() {
                    Expr::Monad(verb, arg) => {
                        let arg = self.interpret(arg)?;
                        self.apply_adverb(*adverb, *verb, arg)
                    }
                    _ => Err(LarkError::NotImplemented(format!("adverb on {:?}", inner))),
                }
            }

            // === Function application ===
            Expr::Apply(func, args) => {
                // Check for special cases BEFORE evaluating the function
                match func.as_ref() {
                    // Handle adverb application: (+/)[1 2 3 4]
                    Expr::Adverb(adverb, inner) => {
                        match inner.as_ref() {
                            Expr::Monad(verb, _) => {
                                // Ignore the null arg in the adverb, use the actual arg
                                if args.len() == 1 {
                                    let arg = self.interpret(&args[0])?;
                                    self.apply_adverb(*adverb, *verb, arg)
                                } else {
                                    Err(LarkError::NotImplemented("multi-arg adverb".into()))
                                }
                            }
                            _ => Err(LarkError::NotImplemented(format!("apply adverb {:?}", inner))),
                        }
                    }
                    // Handle lambda/function application
                    Expr::Lambda(_, _) | Expr::Var(_) => {
                        let func_val = self.interpret(func)?;
                        match func_val {
                            Value::Function(func_data) => {
                                // Evaluate arguments
                                let arg_vals: Result<Vec<_>> = args.iter()
                                    .map(|a| self.interpret(a))
                                    .collect();
                                let arg_vals = arg_vals?;

                                // Call the function
                                self.call_function(&func_data, arg_vals)
                            }
                            _ => Err(LarkError::Type(format!("cannot call {:?}", func_val))),
                        }
                    }
                    _ => Err(LarkError::NotImplemented(format!("apply {:?}", func))),
                }
            }

            // === Variables ===
            Expr::Var(name) => {
                self.env.get(name)
                    .cloned()
                    .ok_or_else(|| LarkError::Undefined(name.clone()))
            }

            Expr::Assign(name, expr) => {
                let value = self.interpret(expr)?;
                self.env.insert(name.clone(), value.clone());
                Ok(value)
            }

            // === Sequences ===
            Expr::Seq(exprs) => {
                let mut result = Value::Null;
                for expr in exprs {
                    result = self.interpret(expr)?;
                }
                Ok(result)
            }

            // === Lambdas ===
            Expr::Lambda(args, body) => {
                // Capture the body as a string for now
                // In a real implementation, we'd store the AST
                let body_str = format!("{}", body);
                let func = value::FunctionData {
                    args: args.clone(),
                    body: body_str,
                    env: self.env.clone(),
                };
                Ok(Value::Function(std::sync::Arc::new(func)))
            }

            // === Conditionals ===
            Expr::Cond(branches, else_branch) => {
                for (cond, then_expr) in branches {
                    let cond_val = self.interpret(cond)?;
                    if self.is_truthy(&cond_val) {
                        return self.interpret(then_expr);
                    }
                }
                // No condition matched, evaluate else branch if present
                if let Some(else_expr) = else_branch {
                    self.interpret(else_expr)
                } else {
                    Ok(Value::Null)
                }
            }

            _ => Err(LarkError::NotImplemented(format!("{:?}", ast))),
        }
    }

    /// Check if a value is truthy (non-zero, non-empty).
    fn is_truthy(&self, val: &Value) -> bool {
        match val {
            Value::Int(n) => *n != 0,
            Value::Float(f) => *f != 0.0,
            Value::List(items) => !items.is_empty(),
            Value::Null => false,
            _ => true,
        }
    }

    /// Call a function with the given arguments.
    fn call_function(&mut self, func: &value::FunctionData, args: Vec<Value>) -> Result<Value> {
        // Save current environment
        let saved_env = self.env.clone();

        // Set up function environment:
        // 1. Start with captured env (closure)
        // 2. Overlay with current global env (for recursion and new bindings)
        // 3. Add parameters (highest priority)
        let mut call_env = func.env.clone();
        for (k, v) in &saved_env {
            call_env.insert(k.clone(), v.clone());
        }

        // Bind arguments to parameter names
        for (i, name) in func.args.iter().enumerate() {
            if i < args.len() {
                call_env.insert(name.clone(), args[i].clone());
            } else {
                // Missing argument - use null
                call_env.insert(name.clone(), Value::Null);
            }
        }

        // If it's an implicit lambda {x+1}, bind x, y, z
        if func.args.len() == 1 && func.args[0] == "x" {
            if !args.is_empty() {
                call_env.insert("x".to_string(), args[0].clone());
            }
            if args.len() > 1 {
                call_env.insert("y".to_string(), args[1].clone());
            }
            if args.len() > 2 {
                call_env.insert("z".to_string(), args[2].clone());
            }
        }

        self.env = call_env;

        // Parse and evaluate the body
        let result = self.eval(&func.body);

        // Restore environment
        self.env = saved_env;

        result
    }

    /// Apply a monadic verb.
    fn apply_monad(&self, verb: ast::Verb, x: Value) -> Result<Value> {
        use ast::Verb;

        match verb {
            // !n - range/enumerate: 0 1 2 ... n-1
            Verb::Bang => {
                match x {
                    Value::Int(n) if n >= 0 => {
                        Ok(Value::List((0..n).map(Value::Int).collect()))
                    }
                    Value::Int(n) => {
                        Err(LarkError::Domain(format!("!{}: negative range", n)))
                    }
                    _ => Err(LarkError::Type("! requires integer".into())),
                }
            }

            // *x - first element
            Verb::Star => {
                match x {
                    Value::List(items) if !items.is_empty() => Ok(items[0].clone()),
                    Value::List(_) => Err(LarkError::Length("first of empty list".into())),
                    atom => Ok(atom), // first of atom is itself
                }
            }

            // |x - reverse
            Verb::Pipe => {
                match x {
                    Value::List(mut items) => {
                        items.reverse();
                        Ok(Value::List(items))
                    }
                    atom => Ok(atom), // reverse of atom is itself
                }
            }

            // #x - count/length
            Verb::Hash => {
                Ok(Value::Int(x.count() as i64))
            }

            // -x - negate
            Verb::Minus => {
                match x {
                    Value::Int(n) => Ok(Value::Int(-n)),
                    Value::Float(f) => Ok(Value::Float(-f)),
                    Value::List(items) => {
                        let negated: Result<Vec<_>> = items.into_iter()
                            .map(|v| self.apply_monad(Verb::Minus, v))
                            .collect();
                        Ok(Value::List(negated?))
                    }
                    _ => Err(LarkError::Type("- requires number".into())),
                }
            }

            // <x - grade up (indices that would sort ascending)
            Verb::Less => {
                match x {
                    Value::List(items) => {
                        let mut indices: Vec<i64> = (0..items.len() as i64).collect();
                        indices.sort_by(|&a, &b| {
                            Self::compare_values(&items[a as usize], &items[b as usize])
                        });
                        Ok(Value::List(indices.into_iter().map(Value::Int).collect()))
                    }
                    _ => Err(LarkError::Type("< requires list".into())),
                }
            }

            // >x - grade down (indices that would sort descending)
            Verb::Greater => {
                match x {
                    Value::List(items) => {
                        let mut indices: Vec<i64> = (0..items.len() as i64).collect();
                        indices.sort_by(|&a, &b| {
                            Self::compare_values(&items[b as usize], &items[a as usize])
                        });
                        Ok(Value::List(indices.into_iter().map(Value::Int).collect()))
                    }
                    _ => Err(LarkError::Type("> requires list".into())),
                }
            }

            // &x - where (indices of 1s, or replicate)
            Verb::Ampersand => {
                match x {
                    Value::List(items) => {
                        let mut result = Vec::new();
                        for (i, item) in items.iter().enumerate() {
                            if let Value::Int(n) = item {
                                for _ in 0..*n {
                                    result.push(Value::Int(i as i64));
                                }
                            }
                        }
                        Ok(Value::List(result))
                    }
                    Value::Int(n) if n >= 0 => {
                        Ok(Value::List((0..n).map(|_| Value::Int(0)).collect()))
                    }
                    _ => Err(LarkError::Type("& requires list of ints".into())),
                }
            }

            _ => Err(LarkError::NotImplemented(format!("monad {:?}", verb))),
        }
    }

    /// Apply a dyadic verb.
    fn apply_dyad(&self, verb: ast::Verb, x: Value, y: Value) -> Result<Value> {
        use ast::Verb;

        // Handle scalar extension
        match (&x, &y) {
            (Value::List(xs), Value::List(ys)) if xs.len() == ys.len() => {
                let results: Result<Vec<_>> = xs.iter().zip(ys.iter())
                    .map(|(a, b)| self.apply_dyad(verb, a.clone(), b.clone()))
                    .collect();
                return Ok(Value::List(results?));
            }
            (Value::List(xs), y) => {
                let results: Result<Vec<_>> = xs.iter()
                    .map(|a| self.apply_dyad(verb, a.clone(), y.clone()))
                    .collect();
                return Ok(Value::List(results?));
            }
            (x, Value::List(ys)) => {
                let results: Result<Vec<_>> = ys.iter()
                    .map(|b| self.apply_dyad(verb, x.clone(), b.clone()))
                    .collect();
                return Ok(Value::List(results?));
            }
            _ => {}
        }

        // Scalar operations
        match verb {
            Verb::Plus => self.add(x, y),
            Verb::Minus => self.sub(x, y),
            Verb::Star => self.mul(x, y),
            Verb::Percent => self.div(x, y),

            Verb::Less => Ok(Value::Int(if Self::compare_values(&x, &y) == std::cmp::Ordering::Less { 1 } else { 0 })),
            Verb::Greater => Ok(Value::Int(if Self::compare_values(&x, &y) == std::cmp::Ordering::Greater { 1 } else { 0 })),
            Verb::Equal => Ok(Value::Int(if x == y { 1 } else { 0 })),

            Verb::Pipe => {
                // x|y - max
                match (x, y) {
                    (Value::Int(a), Value::Int(b)) => Ok(Value::Int(a.max(b))),
                    (Value::Float(a), Value::Float(b)) => Ok(Value::Float(a.max(b))),
                    _ => Err(LarkError::Type("| requires numbers".into())),
                }
            }

            Verb::Ampersand => {
                // x&y - min
                match (x, y) {
                    (Value::Int(a), Value::Int(b)) => Ok(Value::Int(a.min(b))),
                    (Value::Float(a), Value::Float(b)) => Ok(Value::Float(a.min(b))),
                    _ => Err(LarkError::Type("& requires numbers".into())),
                }
            }

            Verb::Bang => {
                // x!y - mod
                match (x, y) {
                    (Value::Int(a), Value::Int(b)) if b != 0 => Ok(Value::Int(a % b)),
                    (Value::Int(_), Value::Int(_)) => Err(LarkError::Domain("mod by zero".into())),
                    _ => Err(LarkError::Type("! requires integers".into())),
                }
            }

            Verb::Comma => {
                // x,y - concatenate
                match (x, y) {
                    (Value::List(mut a), Value::List(b)) => {
                        a.extend(b);
                        Ok(Value::List(a))
                    }
                    (Value::List(mut a), b) => {
                        a.push(b);
                        Ok(Value::List(a))
                    }
                    (a, Value::List(mut b)) => {
                        b.insert(0, a);
                        Ok(Value::List(b))
                    }
                    (a, b) => Ok(Value::List(vec![a, b])),
                }
            }

            Verb::Hash => {
                // x#y - take
                match (x, y) {
                    (Value::Int(n), Value::List(items)) => {
                        let n = n as usize;
                        if n <= items.len() {
                            Ok(Value::List(items[..n].to_vec()))
                        } else {
                            // Extend with repetition
                            let mut result = Vec::with_capacity(n);
                            for i in 0..n {
                                result.push(items[i % items.len()].clone());
                            }
                            Ok(Value::List(result))
                        }
                    }
                    _ => Err(LarkError::Type("# requires int and list".into())),
                }
            }

            _ => Err(LarkError::NotImplemented(format!("dyad {:?}", verb))),
        }
    }

    /// Apply an adverb to a verb.
    fn apply_adverb(&self, adverb: ast::Adverb, verb: ast::Verb, arg: Value) -> Result<Value> {
        use ast::Adverb;

        match adverb {
            // f/ - fold/reduce
            Adverb::Over => {
                match arg {
                    Value::List(items) if items.is_empty() => {
                        // Identity element depends on verb
                        Ok(self.identity_element(verb))
                    }
                    Value::List(items) => {
                        let mut acc = items[0].clone();
                        for item in items.into_iter().skip(1) {
                            acc = self.apply_dyad(verb, acc, item)?;
                        }
                        Ok(acc)
                    }
                    atom => Ok(atom), // reduce of atom is itself
                }
            }

            // f\ - scan (running fold)
            Adverb::Scan => {
                match arg {
                    Value::List(items) if items.is_empty() => Ok(Value::List(vec![])),
                    Value::List(items) => {
                        let mut results = vec![items[0].clone()];
                        let mut acc = items[0].clone();
                        for item in items.into_iter().skip(1) {
                            acc = self.apply_dyad(verb, acc, item)?;
                            results.push(acc.clone());
                        }
                        Ok(Value::List(results))
                    }
                    atom => Ok(Value::List(vec![atom])),
                }
            }

            // f' - each (map)
            Adverb::Each => {
                match arg {
                    Value::List(items) => {
                        let results: Result<Vec<_>> = items.into_iter()
                            .map(|x| self.apply_monad(verb, x))
                            .collect();
                        Ok(Value::List(results?))
                    }
                    atom => self.apply_monad(verb, atom),
                }
            }

            _ => Err(LarkError::NotImplemented(format!("adverb {:?}", adverb))),
        }
    }

    /// Get identity element for a verb (used in empty reduce).
    fn identity_element(&self, verb: ast::Verb) -> Value {
        use ast::Verb;
        match verb {
            Verb::Plus => Value::Int(0),
            Verb::Star => Value::Int(1),
            Verb::Pipe => Value::Int(i64::MIN), // max identity
            Verb::Ampersand => Value::Int(i64::MAX), // min identity
            _ => Value::Null,
        }
    }

    /// Compare two values for ordering.
    fn compare_values(a: &Value, b: &Value) -> std::cmp::Ordering {
        use std::cmp::Ordering;
        match (a, b) {
            (Value::Int(x), Value::Int(y)) => x.cmp(y),
            (Value::Float(x), Value::Float(y)) => x.partial_cmp(y).unwrap_or(Ordering::Equal),
            (Value::Int(x), Value::Float(y)) => (*x as f64).partial_cmp(y).unwrap_or(Ordering::Equal),
            (Value::Float(x), Value::Int(y)) => x.partial_cmp(&(*y as f64)).unwrap_or(Ordering::Equal),
            (Value::Char(x), Value::Char(y)) => x.cmp(y),
            (Value::Symbol(x), Value::Symbol(y)) => x.cmp(y),
            _ => Ordering::Equal,
        }
    }

    // === Arithmetic helpers ===

    fn add(&self, x: Value, y: Value) -> Result<Value> {
        match (x, y) {
            (Value::Int(a), Value::Int(b)) => Ok(Value::Int(a + b)),
            (Value::Float(a), Value::Float(b)) => Ok(Value::Float(a + b)),
            (Value::Int(a), Value::Float(b)) => Ok(Value::Float(a as f64 + b)),
            (Value::Float(a), Value::Int(b)) => Ok(Value::Float(a + b as f64)),
            _ => Err(LarkError::Type("+ requires numbers".into())),
        }
    }

    fn sub(&self, x: Value, y: Value) -> Result<Value> {
        match (x, y) {
            (Value::Int(a), Value::Int(b)) => Ok(Value::Int(a - b)),
            (Value::Float(a), Value::Float(b)) => Ok(Value::Float(a - b)),
            (Value::Int(a), Value::Float(b)) => Ok(Value::Float(a as f64 - b)),
            (Value::Float(a), Value::Int(b)) => Ok(Value::Float(a - b as f64)),
            _ => Err(LarkError::Type("- requires numbers".into())),
        }
    }

    fn mul(&self, x: Value, y: Value) -> Result<Value> {
        match (x, y) {
            (Value::Int(a), Value::Int(b)) => Ok(Value::Int(a * b)),
            (Value::Float(a), Value::Float(b)) => Ok(Value::Float(a * b)),
            (Value::Int(a), Value::Float(b)) => Ok(Value::Float(a as f64 * b)),
            (Value::Float(a), Value::Int(b)) => Ok(Value::Float(a * b as f64)),
            _ => Err(LarkError::Type("* requires numbers".into())),
        }
    }

    fn div(&self, x: Value, y: Value) -> Result<Value> {
        match (x, y) {
            (Value::Int(a), Value::Int(b)) if b != 0 => Ok(Value::Float(a as f64 / b as f64)),
            (Value::Float(a), Value::Float(b)) if b != 0.0 => Ok(Value::Float(a / b)),
            (Value::Int(a), Value::Float(b)) if b != 0.0 => Ok(Value::Float(a as f64 / b)),
            (Value::Float(a), Value::Int(b)) if b != 0 => Ok(Value::Float(a / b as f64)),
            _ => Err(LarkError::Domain("division by zero".into())),
        }
    }
}

impl Default for Lark {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_integer() {
        let mut lark = Lark::new();
        let result = lark.eval("42").unwrap();
        assert_eq!(result, Value::Int(42));
    }

    #[test]
    fn test_parse_list() {
        let mut lark = Lark::new();
        let result = lark.eval("1 2 3").unwrap();
        assert_eq!(result, Value::List(vec![
            Value::Int(1),
            Value::Int(2),
            Value::Int(3),
        ]));
    }

    #[test]
    fn test_range() {
        let mut lark = Lark::new();
        let result = lark.eval("!5").unwrap();
        assert_eq!(result, Value::List(vec![
            Value::Int(0),
            Value::Int(1),
            Value::Int(2),
            Value::Int(3),
            Value::Int(4),
        ]));
    }

    #[test]
    fn test_range_zero() {
        let mut lark = Lark::new();
        let result = lark.eval("!0").unwrap();
        assert_eq!(result, Value::List(vec![]));
    }

    #[test]
    fn test_reverse() {
        let mut lark = Lark::new();
        let result = lark.eval("|1 2 3").unwrap();
        assert_eq!(result, Value::List(vec![
            Value::Int(3),
            Value::Int(2),
            Value::Int(1),
        ]));
    }

    #[test]
    fn test_count() {
        let mut lark = Lark::new();
        let result = lark.eval("#1 2 3 4 5").unwrap();
        assert_eq!(result, Value::Int(5));
    }

    #[test]
    fn test_first() {
        let mut lark = Lark::new();
        let result = lark.eval("*1 2 3").unwrap();
        assert_eq!(result, Value::Int(1));
    }

    #[test]
    fn test_add() {
        let mut lark = Lark::new();
        let result = lark.eval("2+3").unwrap();
        assert_eq!(result, Value::Int(5));
    }

    #[test]
    fn test_mul() {
        let mut lark = Lark::new();
        let result = lark.eval("2*3").unwrap();
        assert_eq!(result, Value::Int(6));
    }

    #[test]
    fn test_sum_reduce() {
        let mut lark = Lark::new();
        let result = lark.eval("+/1 2 3 4").unwrap();
        assert_eq!(result, Value::Int(10));
    }

    #[test]
    fn test_running_sum() {
        let mut lark = Lark::new();
        let result = lark.eval("+\\1 2 3 4").unwrap();
        assert_eq!(result, Value::List(vec![
            Value::Int(1),
            Value::Int(3),
            Value::Int(6),
            Value::Int(10),
        ]));
    }

    #[test]
    fn test_dyad_with_monad() {
        // 2*!5 = 2 * (0 1 2 3 4) = 0 2 4 6 8
        let mut lark = Lark::new();
        let result = lark.eval("2*!5").unwrap();
        assert_eq!(result, Value::List(vec![
            Value::Int(0),
            Value::Int(2),
            Value::Int(4),
            Value::Int(6),
            Value::Int(8),
        ]));
    }

    #[test]
    fn test_sum_range() {
        // +/!10 = sum of 0..9 = 45
        let mut lark = Lark::new();
        let result = lark.eval("+/!10").unwrap();
        assert_eq!(result, Value::Int(45));
    }

    #[test]
    fn test_right_to_left() {
        // 2+3*4 = 2+(3*4) = 2+12 = 14
        let mut lark = Lark::new();
        let result = lark.eval("2+3*4").unwrap();
        assert_eq!(result, Value::Int(14));
    }

    #[test]
    fn test_negate() {
        let mut lark = Lark::new();
        let result = lark.eval("-5").unwrap();
        assert_eq!(result, Value::Int(-5));
    }

    #[test]
    fn test_negate_list() {
        // -1 2 3 is parsed as (-1) 2 3 (a list starting with -1)
        // To negate a list, use - on the result: -(1 2 3)
        let mut lark = Lark::new();
        let result = lark.eval("-(1 2 3)").unwrap();
        assert_eq!(result, Value::List(vec![
            Value::Int(-1),
            Value::Int(-2),
            Value::Int(-3),
        ]));
    }

    #[test]
    fn test_each_monad() {
        // !' 1 2 3 = each range
        let mut lark = Lark::new();
        let result = lark.eval("!'1 2 3").unwrap();
        // !1 = (0), !2 = (0 1), !3 = (0 1 2)
        assert_eq!(result, Value::List(vec![
            Value::List(vec![Value::Int(0)]),
            Value::List(vec![Value::Int(0), Value::Int(1)]),
            Value::List(vec![Value::Int(0), Value::Int(1), Value::Int(2)]),
        ]));
    }

    // === New feature tests ===

    #[test]
    fn test_assignment() {
        let mut lark = Lark::new();
        lark.eval("x:5").unwrap();
        let result = lark.eval("x").unwrap();
        assert_eq!(result, Value::Int(5));
    }

    #[test]
    fn test_assignment_expr() {
        let mut lark = Lark::new();
        let result = lark.eval("x:2+3").unwrap();
        assert_eq!(result, Value::Int(5));
    }

    #[test]
    fn test_lambda_simple() {
        let mut lark = Lark::new();
        lark.eval("f:{x+1}").unwrap();
        let result = lark.eval("f[5]").unwrap();
        assert_eq!(result, Value::Int(6));
    }

    #[test]
    fn test_lambda_two_args() {
        let mut lark = Lark::new();
        lark.eval("f:{[a;b]a+b}").unwrap();
        let result = lark.eval("f[3;4]").unwrap();
        assert_eq!(result, Value::Int(7));
    }

    #[test]
    fn test_lambda_inline() {
        let mut lark = Lark::new();
        let result = lark.eval("{x*2}[5]").unwrap();
        assert_eq!(result, Value::Int(10));
    }

    #[test]
    fn test_sequence() {
        let mut lark = Lark::new();
        let result = lark.eval("a:1;b:2;a+b").unwrap();
        assert_eq!(result, Value::Int(3));
    }

    #[test]
    fn test_conditional_true() {
        let mut lark = Lark::new();
        let result = lark.eval("$[1;10;20]").unwrap();
        assert_eq!(result, Value::Int(10));
    }

    #[test]
    fn test_conditional_false() {
        let mut lark = Lark::new();
        let result = lark.eval("$[0;10;20]").unwrap();
        assert_eq!(result, Value::Int(20));
    }

    #[test]
    fn test_factorial() {
        // Recursive factorial
        let mut lark = Lark::new();
        lark.eval("fac:{$[x<2;1;x*fac[x-1]]}").unwrap();
        let result = lark.eval("fac[5]").unwrap();
        assert_eq!(result, Value::Int(120));
    }
}
