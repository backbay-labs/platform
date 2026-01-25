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
pub mod uiua_codegen;
pub mod uiua_runtime;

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

            Expr::Table(cols) => {
                let mut names = Vec::new();
                let mut data = Vec::new();
                let mut row_count: Option<usize> = None;

                for (name, expr) in cols {
                    names.push(name.clone());
                    let val = self.interpret(expr)?;
                    let col = match val {
                        Value::List(items) => items,
                        atom => vec![atom], // single value → 1-row column
                    };

                    // Validate equal lengths
                    match row_count {
                        None => row_count = Some(col.len()),
                        Some(n) if n != col.len() => {
                            return Err(LarkError::Length(format!(
                                "column {} has {} rows, expected {}",
                                name,
                                col.len(),
                                n
                            )));
                        }
                        _ => {}
                    }
                    data.push(col);
                }

                Ok(Value::Table { columns: names, data })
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

            // === Dyadic Adverbs ===
            Expr::DyadicAdverb(adverb, verb, left, right) => {
                let left = self.interpret(left)?;
                let right = self.interpret(right)?;
                self.apply_dyadic_adverb(*adverb, *verb, left, right)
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
                            _ => Err(LarkError::type_error(format!("cannot call {:?}", func_val))),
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
            // !dict - get keys of dict
            // !table - get column names
            Verb::Bang => {
                match x {
                    Value::Int(n) if n >= 0 => {
                        Ok(Value::List((0..n).map(Value::Int).collect()))
                    }
                    Value::Int(n) => {
                        Err(LarkError::Domain(format!("!{}: negative range", n)))
                    }
                    Value::Dict(keys, _) => {
                        // Return keys of dictionary
                        Ok(Value::List(keys))
                    }
                    Value::Table { columns, .. } => {
                        // Return column names as symbols
                        Ok(Value::List(
                            columns.into_iter().map(Value::Symbol).collect(),
                        ))
                    }
                    _ => Err(LarkError::type_error("! requires integer, dict, or table")),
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

            // #x - count/length (for tables: row count)
            Verb::Hash => {
                match &x {
                    Value::Table { data, .. } => {
                        Ok(Value::Int(data.first().map_or(0, |c| c.len()) as i64))
                    }
                    _ => Ok(Value::Int(x.count() as i64)),
                }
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
                    _ => Err(LarkError::type_error("- requires number")),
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
                    _ => Err(LarkError::type_error("< requires list")),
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
                    _ => Err(LarkError::type_error("> requires list")),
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
                    _ => Err(LarkError::type_error("& requires list of ints")),
                }
            }

            // _x - floor
            Verb::Underscore => {
                match x {
                    Value::Int(n) => Ok(Value::Int(n)),
                    Value::Float(f) => Ok(Value::Int(f.floor() as i64)),
                    Value::List(items) => {
                        let floored: Result<Vec<_>> = items.into_iter()
                            .map(|v| self.apply_monad(Verb::Underscore, v))
                            .collect();
                        Ok(Value::List(floored?))
                    }
                    _ => Err(LarkError::type_error("_ requires number")),
                }
            }

            // ^x - sort ascending
            Verb::Caret => {
                match x {
                    Value::List(mut items) => {
                        items.sort_by(Self::compare_values);
                        Ok(Value::List(items))
                    }
                    atom => Ok(atom), // sort of atom is itself
                }
            }

            // ?x - unique (distinct)
            Verb::Question => {
                match x {
                    Value::List(items) => {
                        let mut seen = Vec::new();
                        for item in items {
                            if !seen.contains(&item) {
                                seen.push(item);
                            }
                        }
                        Ok(Value::List(seen))
                    }
                    atom => Ok(atom), // unique of atom is itself
                }
            }

            // @x - type code
            Verb::At => {
                let type_code = match x {
                    Value::Int(_) => -7,
                    Value::Float(_) => -9,
                    Value::Char(_) => -10,
                    Value::Symbol(_) => -11,
                    Value::List(ref items) => {
                        if items.is_empty() {
                            0
                        } else if items.iter().all(|v| matches!(v, Value::Int(_))) {
                            7
                        } else if items.iter().all(|v| matches!(v, Value::Float(_))) {
                            9
                        } else if items.iter().all(|v| matches!(v, Value::Char(_))) {
                            10
                        } else if items.iter().all(|v| matches!(v, Value::Symbol(_))) {
                            11
                        } else {
                            0 // general list
                        }
                    }
                    Value::Dict(_, _) => 99,
                    Value::Table { .. } => 98, // table type code
                    Value::Function(_) => 100,
                    Value::Null => 101,
                };
                Ok(Value::Int(type_code))
            }

            // ~x - not (logical negation)
            Verb::Tilde => {
                match x {
                    Value::Int(0) => Ok(Value::Int(1)),
                    Value::Int(_) => Ok(Value::Int(0)),
                    Value::Float(f) if f == 0.0 => Ok(Value::Int(1)),
                    Value::Float(_) => Ok(Value::Int(0)),
                    Value::List(items) => {
                        let negated: Result<Vec<_>> = items
                            .into_iter()
                            .map(|v| self.apply_monad(Verb::Tilde, v))
                            .collect();
                        Ok(Value::List(negated?))
                    }
                    Value::Null => Ok(Value::Int(1)), // null is falsy
                    _ => Err(LarkError::type_error("~ requires number or list")),
                }
            }

            // =x - group (return dict of value -> indices)
            Verb::Equal => {
                match x {
                    Value::List(items) => {
                        let mut groups: Vec<(Value, Vec<i64>)> = Vec::new();
                        for (i, item) in items.iter().enumerate() {
                            if let Some(pos) = groups.iter().position(|(k, _)| k == item) {
                                groups[pos].1.push(i as i64);
                            } else {
                                groups.push((item.clone(), vec![i as i64]));
                            }
                        }
                        let keys: Vec<Value> = groups.iter().map(|(k, _)| k.clone()).collect();
                        let vals: Vec<Value> = groups
                            .into_iter()
                            .map(|(_, indices)| Value::List(indices.into_iter().map(Value::Int).collect()))
                            .collect();
                        Ok(Value::Dict(keys, vals))
                    }
                    _ => Err(LarkError::type_error("= requires list")),
                }
            }

            // %x - sqrt
            Verb::Percent => {
                match x {
                    Value::Int(n) if n >= 0 => Ok(Value::Float((n as f64).sqrt())),
                    Value::Int(n) => Err(LarkError::Domain(format!("sqrt of negative: {}", n))),
                    Value::Float(f) if f >= 0.0 => Ok(Value::Float(f.sqrt())),
                    Value::Float(f) => Err(LarkError::Domain(format!("sqrt of negative: {}", f))),
                    Value::List(items) => {
                        let results: Result<Vec<_>> = items
                            .into_iter()
                            .map(|v| self.apply_monad(Verb::Percent, v))
                            .collect();
                        Ok(Value::List(results?))
                    }
                    _ => Err(LarkError::type_error("% requires number")),
                }
            }

            // $x - string (convert to string representation as char list)
            Verb::Dollar => {
                let s = format!("{}", x);
                Ok(Value::List(s.chars().map(Value::Char).collect()))
            }

            // .x - value (evaluate char list as code, or identity for other values)
            Verb::Dot => {
                match x {
                    Value::List(chars) if chars.iter().all(|v| matches!(v, Value::Char(_))) => {
                        // Convert char list to string
                        let s: String = chars
                            .iter()
                            .filter_map(|v| match v {
                                Value::Char(c) => Some(*c),
                                _ => None,
                            })
                            .collect();
                        // Create a temporary interpreter to evaluate
                        let mut temp = Lark::new();
                        temp.env = self.env.clone();
                        temp.eval(&s)
                    }
                    other => Ok(other), // identity for non-char-lists
                }
            }

            // +x - flip/transpose
            Verb::Plus => {
                match x {
                    Value::Table { columns, data } => {
                        // Flip table to dict of columns
                        let keys: Vec<Value> = columns.iter().map(|s| Value::Symbol(s.clone())).collect();
                        let vals: Vec<Value> = data.into_iter().map(Value::List).collect();
                        Ok(Value::Dict(keys, vals))
                    }
                    Value::List(items) => {
                        // Transpose nested list
                        if items.is_empty() {
                            return Ok(Value::List(vec![]));
                        }
                        // Check if all items are lists
                        let sublists: Option<Vec<&Vec<Value>>> = items
                            .iter()
                            .map(|v| match v {
                                Value::List(l) => Some(l),
                                _ => None,
                            })
                            .collect();

                        if let Some(lists) = sublists {
                            if lists.is_empty() {
                                return Ok(Value::List(vec![]));
                            }
                            let max_len = lists.iter().map(|l| l.len()).max().unwrap_or(0);
                            let mut result = Vec::with_capacity(max_len);
                            for i in 0..max_len {
                                let row: Vec<Value> = lists
                                    .iter()
                                    .map(|l| l.get(i).cloned().unwrap_or(Value::Null))
                                    .collect();
                                result.push(Value::List(row));
                            }
                            Ok(Value::List(result))
                        } else {
                            // Not a nested list, return as-is
                            Ok(Value::List(items))
                        }
                    }
                    Value::Dict(keys, vals) => {
                        // Flip dict to table
                        let columns: Vec<String> = keys
                            .into_iter()
                            .filter_map(|k| match k {
                                Value::Symbol(s) => Some(s),
                                _ => None,
                            })
                            .collect();
                        let data: Vec<Vec<Value>> = vals
                            .into_iter()
                            .map(|v| match v {
                                Value::List(items) => items,
                                atom => vec![atom],
                            })
                            .collect();
                        Ok(Value::Table { columns, data })
                    }
                    atom => Ok(atom), // flip of atom is itself
                }
            }

            _ => Err(LarkError::NotImplemented(format!("monad {:?}", verb))),
        }
    }

    /// Apply a dyadic verb.
    fn apply_dyad(&self, verb: ast::Verb, x: Value, y: Value) -> Result<Value> {
        use ast::Verb;

        // Handle verbs that work on entire lists (no scalar extension)
        match verb {
            Verb::Bang => {
                // x!y - create dict (if both lists) or mod (if both ints)
                return match (x, y) {
                    (Value::List(keys), Value::List(values)) if keys.len() == values.len() => {
                        Ok(Value::Dict(keys, values))
                    }
                    (Value::List(keys), Value::List(values)) => {
                        Err(LarkError::Length(format!(
                            "dict keys ({}) and values ({}) must have same length",
                            keys.len(),
                            values.len()
                        )))
                    }
                    (Value::Int(a), Value::Int(b)) if b != 0 => Ok(Value::Int(a % b)),
                    (Value::Int(_), Value::Int(_)) => Err(LarkError::Domain("mod by zero".into())),
                    _ => Err(LarkError::type_error("! requires (list;list) or (int;int)")),
                };
            }
            Verb::Underscore => {
                // x_y - drop
                return match (x, y) {
                    (Value::Int(n), Value::List(items)) if n >= 0 => {
                        let n = n as usize;
                        if n >= items.len() {
                            Ok(Value::List(vec![]))
                        } else {
                            Ok(Value::List(items[n..].to_vec()))
                        }
                    }
                    // Negative drop: drop from end
                    (Value::Int(n), Value::List(items)) => {
                        let n = (-n) as usize;
                        if n >= items.len() {
                            Ok(Value::List(vec![]))
                        } else {
                            Ok(Value::List(items[..items.len() - n].to_vec()))
                        }
                    }
                    // Drop rows from table
                    (Value::Int(n), Value::Table { columns, data }) => {
                        let row_count = data.first().map_or(0, |c| c.len());
                        let (start, end) = if n >= 0 {
                            let n = n as usize;
                            (n.min(row_count), row_count)
                        } else {
                            let n = (-n) as usize;
                            (0, row_count.saturating_sub(n))
                        };
                        let new_data = data
                            .iter()
                            .map(|col| col[start..end].to_vec())
                            .collect();
                        Ok(Value::Table {
                            columns,
                            data: new_data,
                        })
                    }
                    _ => Err(LarkError::type_error("_ requires int and list or table")),
                };
            }
            Verb::Question => {
                // x?y - find (index of y in x)
                return match (x, y) {
                    (Value::List(items), needle) => {
                        for (i, item) in items.iter().enumerate() {
                            if item == &needle {
                                return Ok(Value::Int(i as i64));
                            }
                        }
                        // Not found - return length (K convention)
                        Ok(Value::Int(items.len() as i64))
                    }
                    _ => Err(LarkError::type_error("? requires list on left")),
                };
            }
            Verb::At => {
                // x@y - index/apply
                return match (x, y) {
                    (Value::List(items), Value::Int(i)) => {
                        let i = i as usize;
                        if i < items.len() {
                            Ok(items[i].clone())
                        } else {
                            Ok(Value::Null) // Out of bounds returns null
                        }
                    }
                    (Value::List(items), Value::List(indices)) => {
                        let results: Vec<_> = indices.into_iter()
                            .map(|idx| {
                                if let Value::Int(i) = idx {
                                    let i = i as usize;
                                    if i < items.len() {
                                        items[i].clone()
                                    } else {
                                        Value::Null
                                    }
                                } else {
                                    Value::Null
                                }
                            })
                            .collect();
                        Ok(Value::List(results))
                    }
                    (Value::Dict(keys, values), key) => {
                        // Dictionary lookup
                        for (i, k) in keys.iter().enumerate() {
                            if k == &key {
                                return Ok(values[i].clone());
                            }
                        }
                        Ok(Value::Null)
                    }
                    // table@int → row as dict
                    (Value::Table { columns, data }, Value::Int(i)) => {
                        let i = i as usize;
                        if data.is_empty() || i >= data[0].len() {
                            return Ok(Value::Null);
                        }
                        let keys: Vec<Value> =
                            columns.iter().map(|s| Value::Symbol(s.clone())).collect();
                        let vals: Vec<Value> = data.iter().map(|col| col[i].clone()).collect();
                        Ok(Value::Dict(keys, vals))
                    }
                    // table@symbol → column as list
                    (Value::Table { columns, data }, Value::Symbol(name)) => {
                        for (i, col) in columns.iter().enumerate() {
                            if col == &name {
                                return Ok(Value::List(data[i].clone()));
                            }
                        }
                        Ok(Value::Null)
                    }
                    // table@list of ints → sub-table with selected rows
                    (Value::Table { columns, data }, Value::List(indices)) => {
                        let row_count = data.first().map_or(0, |c| c.len());
                        let new_data: Vec<Vec<Value>> = data
                            .iter()
                            .map(|col| {
                                indices
                                    .iter()
                                    .map(|idx| {
                                        if let Value::Int(i) = idx {
                                            let i = *i as usize;
                                            if i < row_count {
                                                col[i].clone()
                                            } else {
                                                Value::Null
                                            }
                                        } else {
                                            Value::Null
                                        }
                                    })
                                    .collect()
                            })
                            .collect();
                        Ok(Value::Table {
                            columns,
                            data: new_data,
                        })
                    }
                    _ => Err(LarkError::type_error("@ requires list, dict, or table")),
                };
            }
            Verb::Hash => {
                // x#y - take (also no scalar extension)
                return match (x, y) {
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
                    // Take rows from table
                    (Value::Int(n), Value::Table { columns, data }) => {
                        let row_count = data.first().map_or(0, |c| c.len());
                        let (start, take_count) = if n >= 0 {
                            (0, (n as usize).min(row_count))
                        } else {
                            let abs_n = (-n) as usize;
                            (row_count.saturating_sub(abs_n), abs_n.min(row_count))
                        };
                        let new_data = data
                            .iter()
                            .map(|col| col[start..start + take_count].to_vec())
                            .collect();
                        Ok(Value::Table {
                            columns,
                            data: new_data,
                        })
                    }
                    _ => Err(LarkError::type_error("# requires int and list or table")),
                };
            }
            Verb::Caret => {
                // x^y - fill (replace nulls with x) or except (no scalar extension)
                return match (x.clone(), y.clone()) {
                    (fill, Value::List(items)) => {
                        let filled: Vec<_> = items.into_iter()
                            .map(|v| if v == Value::Null { fill.clone() } else { v })
                            .collect();
                        Ok(Value::List(filled))
                    }
                    (fill, Value::Null) => Ok(fill),
                    (_, other) => Ok(other),
                };
            }
            Verb::Comma => {
                // x,y - concatenate (no scalar extension)
                return match (x, y) {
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
                    // Concatenate rows of two tables with same schema
                    (
                        Value::Table {
                            columns: c1,
                            data: d1,
                        },
                        Value::Table {
                            columns: c2,
                            data: d2,
                        },
                    ) => {
                        if c1 != c2 {
                            return Err(LarkError::type_error("table schemas must match"));
                        }
                        let new_data: Vec<Vec<Value>> = d1
                            .into_iter()
                            .zip(d2.into_iter())
                            .map(|(mut a, b)| {
                                a.extend(b);
                                a
                            })
                            .collect();
                        Ok(Value::Table {
                            columns: c1,
                            data: new_data,
                        })
                    }
                    (a, b) => Ok(Value::List(vec![a, b])),
                };
            }
            Verb::Tilde => {
                // x~y - match (deep equality, no scalar extension)
                return Ok(Value::Int(if x == y { 1 } else { 0 }));
            }
            Verb::Dot => {
                // x.y - deep index/apply (no scalar extension)
                // Convert scalar index to single-element path
                let path = match y {
                    Value::List(indices) => indices,
                    scalar => vec![scalar],
                };

                let mut current = x;
                for idx in path {
                    current = match (&current, &idx) {
                        (Value::List(items), Value::Int(i)) => {
                            let i = if *i < 0 { items.len() as i64 + i } else { *i } as usize;
                            items.get(i).cloned().unwrap_or(Value::Null)
                        }
                        (Value::Dict(keys, vals), key) => {
                            if let Some(pos) = keys.iter().position(|k| k == key) {
                                vals[pos].clone()
                            } else {
                                Value::Null
                            }
                        }
                        _ => return Err(LarkError::type_error("invalid index for .")),
                    };
                }
                return Ok(current);
            }
            _ => {}
        }

        // Handle scalar extension for arithmetic and comparison verbs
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
                    _ => Err(LarkError::type_error("| requires numbers")),
                }
            }

            Verb::Ampersand => {
                // x&y - min
                match (x, y) {
                    (Value::Int(a), Value::Int(b)) => Ok(Value::Int(a.min(b))),
                    (Value::Float(a), Value::Float(b)) => Ok(Value::Float(a.min(b))),
                    _ => Err(LarkError::type_error("& requires numbers")),
                }
            }

            Verb::Bang => {
                // x!y - mod
                match (x, y) {
                    (Value::Int(a), Value::Int(b)) if b != 0 => Ok(Value::Int(a % b)),
                    (Value::Int(_), Value::Int(_)) => Err(LarkError::Domain("mod by zero".into())),
                    _ => Err(LarkError::type_error("! requires integers")),
                }
            }

            Verb::Dollar => {
                // x$y - cast or pad
                match (x, y) {
                    // Cast to type
                    (Value::Symbol(s), val) => {
                        match s.as_str() {
                            "i" | "int" => match val {
                                Value::Int(n) => Ok(Value::Int(n)),
                                Value::Float(f) => Ok(Value::Int(f as i64)),
                                Value::List(chars) if chars.iter().all(|v| matches!(v, Value::Char(_))) => {
                                    let s: String = chars
                                        .iter()
                                        .filter_map(|v| match v { Value::Char(c) => Some(*c), _ => None })
                                        .collect();
                                    s.parse::<i64>()
                                        .map(Value::Int)
                                        .map_err(|_| LarkError::Domain(format!("cannot parse '{}' as int", s)))
                                }
                                _ => Err(LarkError::type_error("cannot cast to int")),
                            }
                            "f" | "float" => match val {
                                Value::Int(n) => Ok(Value::Float(n as f64)),
                                Value::Float(f) => Ok(Value::Float(f)),
                                Value::List(chars) if chars.iter().all(|v| matches!(v, Value::Char(_))) => {
                                    let s: String = chars
                                        .iter()
                                        .filter_map(|v| match v { Value::Char(c) => Some(*c), _ => None })
                                        .collect();
                                    s.parse::<f64>()
                                        .map(Value::Float)
                                        .map_err(|_| LarkError::Domain(format!("cannot parse '{}' as float", s)))
                                }
                                _ => Err(LarkError::type_error("cannot cast to float")),
                            }
                            "s" | "string" => {
                                let s = format!("{}", val);
                                Ok(Value::List(s.chars().map(Value::Char).collect()))
                            }
                            "sym" | "symbol" => match val {
                                Value::Symbol(s) => Ok(Value::Symbol(s)),
                                Value::List(chars) if chars.iter().all(|v| matches!(v, Value::Char(_))) => {
                                    let s: String = chars
                                        .iter()
                                        .filter_map(|v| match v { Value::Char(c) => Some(*c), _ => None })
                                        .collect();
                                    Ok(Value::Symbol(s))
                                }
                                _ => Ok(Value::Symbol(format!("{}", val))),
                            }
                            _ => Err(LarkError::Domain(format!("unknown type: {}", s))),
                        }
                    }
                    // Pad char list to length
                    (Value::Int(n), Value::List(chars)) if chars.iter().all(|v| matches!(v, Value::Char(_))) => {
                        let n = n.unsigned_abs() as usize;
                        let mut result: Vec<Value> = chars.into_iter().take(n).collect();
                        while result.len() < n {
                            result.push(Value::Char(' '));
                        }
                        Ok(Value::List(result))
                    }
                    _ => Err(LarkError::type_error("$ requires (symbol;value) or (int;charlist)")),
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

            // f': - each-prior (pairwise application)
            // f':x applies f[x[i]; x[i-1]] for i from 1 to n-1
            Adverb::EachPrior => {
                match arg {
                    Value::List(items) if items.len() < 2 => Ok(Value::List(vec![])),
                    Value::List(items) => {
                        let mut results = Vec::with_capacity(items.len() - 1);
                        for i in 1..items.len() {
                            // Apply f to (current, previous) pair
                            results.push(self.apply_dyad(verb, items[i].clone(), items[i - 1].clone())?);
                        }
                        Ok(Value::List(results))
                    }
                    atom => Ok(atom), // each-prior of atom is itself
                }
            }

            // EachRight and EachLeft require dyadic context - handled in apply_dyadic_adverb
            Adverb::EachRight | Adverb::EachLeft => {
                Err(LarkError::type_error(format!("{} requires two arguments", adverb.as_str())))
            }
        }
    }

    /// Apply a dyadic adverb to a verb with two arguments.
    fn apply_dyadic_adverb(&self, adverb: ast::Adverb, verb: ast::Verb, left: Value, right: Value) -> Result<Value> {
        use ast::Adverb;

        match adverb {
            // x f/: y - each-right: apply f[x;] to each element of y
            Adverb::EachRight => {
                match right {
                    Value::List(items) => {
                        let results: Result<Vec<_>> = items.into_iter()
                            .map(|y| self.apply_dyad(verb, left.clone(), y))
                            .collect();
                        Ok(Value::List(results?))
                    }
                    atom => self.apply_dyad(verb, left, atom),
                }
            }

            // x f\: y - each-left: apply f[;y] to each element of x
            Adverb::EachLeft => {
                match left {
                    Value::List(items) => {
                        let results: Result<Vec<_>> = items.into_iter()
                            .map(|x| self.apply_dyad(verb, x, right.clone()))
                            .collect();
                        Ok(Value::List(results?))
                    }
                    atom => self.apply_dyad(verb, atom, right),
                }
            }

            _ => Err(LarkError::NotImplemented(format!("dyadic adverb {:?}", adverb))),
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
            _ => Err(LarkError::type_error("+ requires numbers")),
        }
    }

    fn sub(&self, x: Value, y: Value) -> Result<Value> {
        match (x, y) {
            (Value::Int(a), Value::Int(b)) => Ok(Value::Int(a - b)),
            (Value::Float(a), Value::Float(b)) => Ok(Value::Float(a - b)),
            (Value::Int(a), Value::Float(b)) => Ok(Value::Float(a as f64 - b)),
            (Value::Float(a), Value::Int(b)) => Ok(Value::Float(a - b as f64)),
            _ => Err(LarkError::type_error("- requires numbers")),
        }
    }

    fn mul(&self, x: Value, y: Value) -> Result<Value> {
        match (x, y) {
            (Value::Int(a), Value::Int(b)) => Ok(Value::Int(a * b)),
            (Value::Float(a), Value::Float(b)) => Ok(Value::Float(a * b)),
            (Value::Int(a), Value::Float(b)) => Ok(Value::Float(a as f64 * b)),
            (Value::Float(a), Value::Int(b)) => Ok(Value::Float(a * b as f64)),
            _ => Err(LarkError::type_error("* requires numbers")),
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

    // === Adverb tests ===

    #[test]
    fn test_each_prior_deltas() {
        // -':1 2 4 7 11 = deltas = 1 2 3 4
        let mut lark = Lark::new();
        let result = lark.eval("-':1 2 4 7 11").unwrap();
        assert_eq!(result, Value::List(vec![
            Value::Int(1),
            Value::Int(2),
            Value::Int(3),
            Value::Int(4),
        ]));
    }

    #[test]
    fn test_each_prior_empty() {
        let mut lark = Lark::new();
        let result = lark.eval("-':!1").unwrap();
        assert_eq!(result, Value::List(vec![]));
    }

    #[test]
    fn test_each_right() {
        // 10 +/: 1 2 3 = 11 12 13
        let mut lark = Lark::new();
        let result = lark.eval("10+/:1 2 3").unwrap();
        assert_eq!(result, Value::List(vec![
            Value::Int(11),
            Value::Int(12),
            Value::Int(13),
        ]));
    }

    #[test]
    fn test_each_left() {
        // 1 2 3 +\: 10 = 11 12 13
        let mut lark = Lark::new();
        let result = lark.eval("1 2 3+\\:10").unwrap();
        assert_eq!(result, Value::List(vec![
            Value::Int(11),
            Value::Int(12),
            Value::Int(13),
        ]));
    }

    // === Verb tests ===

    #[test]
    fn test_floor() {
        let mut lark = Lark::new();
        assert_eq!(lark.eval("_3.7").unwrap(), Value::Int(3));
        assert_eq!(lark.eval("_3.2").unwrap(), Value::Int(3));
        assert_eq!(lark.eval("_5").unwrap(), Value::Int(5));
    }

    #[test]
    fn test_drop() {
        let mut lark = Lark::new();
        let result = lark.eval("2_1 2 3 4 5").unwrap();
        assert_eq!(result, Value::List(vec![
            Value::Int(3),
            Value::Int(4),
            Value::Int(5),
        ]));
    }

    #[test]
    fn test_sort() {
        let mut lark = Lark::new();
        let result = lark.eval("^3 1 4 1 5").unwrap();
        assert_eq!(result, Value::List(vec![
            Value::Int(1),
            Value::Int(1),
            Value::Int(3),
            Value::Int(4),
            Value::Int(5),
        ]));
    }

    #[test]
    fn test_unique() {
        let mut lark = Lark::new();
        let result = lark.eval("?1 2 2 3 1").unwrap();
        assert_eq!(result, Value::List(vec![
            Value::Int(1),
            Value::Int(2),
            Value::Int(3),
        ]));
    }

    #[test]
    fn test_find() {
        let mut lark = Lark::new();
        let result = lark.eval("1 2 3 4 5?3").unwrap();
        assert_eq!(result, Value::Int(2));
    }

    #[test]
    fn test_find_not_found() {
        let mut lark = Lark::new();
        let result = lark.eval("1 2 3?9").unwrap();
        assert_eq!(result, Value::Int(3)); // returns length when not found
    }

    #[test]
    fn test_index_at() {
        let mut lark = Lark::new();
        let result = lark.eval("1 2 3 4 5@2").unwrap();
        assert_eq!(result, Value::Int(3));
    }

    #[test]
    fn test_type_code() {
        let mut lark = Lark::new();
        assert_eq!(lark.eval("@42").unwrap(), Value::Int(-7)); // int
        assert_eq!(lark.eval("@3.14").unwrap(), Value::Int(-9)); // float
    }

    // === Dictionary tests ===

    #[test]
    fn test_dict_create() {
        let mut lark = Lark::new();
        let result = lark.eval("`a`b`c!1 2 3").unwrap();
        assert_eq!(result, Value::Dict(
            vec![Value::Symbol("a".into()), Value::Symbol("b".into()), Value::Symbol("c".into())],
            vec![Value::Int(1), Value::Int(2), Value::Int(3)],
        ));
    }

    #[test]
    fn test_dict_keys() {
        let mut lark = Lark::new();
        lark.eval("d:`a`b`c!1 2 3").unwrap();
        let result = lark.eval("!d").unwrap();
        assert_eq!(result, Value::List(vec![
            Value::Symbol("a".into()),
            Value::Symbol("b".into()),
            Value::Symbol("c".into()),
        ]));
    }

    #[test]
    fn test_dict_lookup() {
        let mut lark = Lark::new();
        lark.eval("d:`a`b`c!10 20 30").unwrap();
        let result = lark.eval("d@`b").unwrap();
        assert_eq!(result, Value::Int(20));
    }

    #[test]
    fn test_dict_lookup_missing() {
        let mut lark = Lark::new();
        lark.eval("d:`a`b`c!10 20 30").unwrap();
        let result = lark.eval("d@`z").unwrap();
        assert_eq!(result, Value::Null);
    }

    // === Table tests ===

    #[test]
    fn test_table_create() {
        let mut lark = Lark::new();
        let result = lark.eval("([] a:1 2 3; b:4 5 6)").unwrap();
        assert!(matches!(result, Value::Table { .. }));
        if let Value::Table { columns, data } = result {
            assert_eq!(columns, vec!["a", "b"]);
            assert_eq!(data.len(), 2);
            assert_eq!(data[0], vec![Value::Int(1), Value::Int(2), Value::Int(3)]);
            assert_eq!(data[1], vec![Value::Int(4), Value::Int(5), Value::Int(6)]);
        }
    }

    #[test]
    fn test_table_row_count() {
        let mut lark = Lark::new();
        lark.eval("t:([] a:1 2 3; b:4 5 6)").unwrap();
        assert_eq!(lark.eval("#t").unwrap(), Value::Int(3));
    }

    #[test]
    fn test_table_column_names() {
        let mut lark = Lark::new();
        lark.eval("t:([] id:1 2; name:`alice`bob)").unwrap();
        let result = lark.eval("!t").unwrap();
        assert_eq!(
            result,
            Value::List(vec![Value::Symbol("id".into()), Value::Symbol("name".into())])
        );
    }

    #[test]
    fn test_table_column_access() {
        let mut lark = Lark::new();
        lark.eval("t:([] a:1 2 3; b:4 5 6)").unwrap();
        assert_eq!(
            lark.eval("t@`a").unwrap(),
            Value::List(vec![Value::Int(1), Value::Int(2), Value::Int(3)])
        );
    }

    #[test]
    fn test_table_row_access() {
        let mut lark = Lark::new();
        lark.eval("t:([] a:1 2 3; b:4 5 6)").unwrap();
        let row = lark.eval("t@0").unwrap();
        assert_eq!(
            row,
            Value::Dict(
                vec![Value::Symbol("a".into()), Value::Symbol("b".into())],
                vec![Value::Int(1), Value::Int(4)]
            )
        );
    }

    #[test]
    fn test_table_take() {
        let mut lark = Lark::new();
        lark.eval("t:([] a:1 2 3 4 5)").unwrap();
        let result = lark.eval("2#t").unwrap();
        if let Value::Table { data, .. } = result {
            assert_eq!(data[0], vec![Value::Int(1), Value::Int(2)]);
        } else {
            panic!("expected table");
        }
    }

    #[test]
    fn test_table_take_negative() {
        let mut lark = Lark::new();
        lark.eval("t:([] a:1 2 3 4 5; b:10 20 30 40 50)").unwrap();
        let result = lark.eval("(-2)#t").unwrap();
        if let Value::Table { data, .. } = result {
            assert_eq!(data[0], vec![Value::Int(4), Value::Int(5)]);
            assert_eq!(data[1], vec![Value::Int(40), Value::Int(50)]);
        } else {
            panic!("expected table");
        }
    }

    #[test]
    fn test_table_row_selection() {
        let mut lark = Lark::new();
        lark.eval("t:([] a:10 20 30 40; b:1 2 3 4)").unwrap();
        let result = lark.eval("t@0 2").unwrap(); // rows 0 and 2
        if let Value::Table { data, .. } = result {
            assert_eq!(data[0], vec![Value::Int(10), Value::Int(30)]);
            assert_eq!(data[1], vec![Value::Int(1), Value::Int(3)]);
        } else {
            panic!("expected table");
        }
    }

    #[test]
    fn test_table_drop() {
        let mut lark = Lark::new();
        lark.eval("t:([] a:1 2 3 4 5)").unwrap();
        let result = lark.eval("2_t").unwrap();
        if let Value::Table { data, .. } = result {
            assert_eq!(
                data[0],
                vec![Value::Int(3), Value::Int(4), Value::Int(5)]
            );
        } else {
            panic!("expected table");
        }
    }

    #[test]
    fn test_table_concat() {
        let mut lark = Lark::new();
        lark.eval("t1:([] a:1 2)").unwrap();
        lark.eval("t2:([] a:3 4)").unwrap();
        let result = lark.eval("t1,t2").unwrap();
        if let Value::Table { data, .. } = result {
            assert_eq!(
                data[0],
                vec![Value::Int(1), Value::Int(2), Value::Int(3), Value::Int(4)]
            );
        } else {
            panic!("expected table");
        }
    }

    #[test]
    fn test_table_empty() {
        let mut lark = Lark::new();
        let result = lark.eval("([] )").unwrap();
        assert!(matches!(result, Value::Table { .. }));
        if let Value::Table { columns, data } = result {
            assert!(columns.is_empty());
            assert!(data.is_empty());
        }
    }

    #[test]
    fn test_table_type() {
        let mut lark = Lark::new();
        lark.eval("t:([] a:1 2 3)").unwrap();
        assert_eq!(lark.eval("@t").unwrap(), Value::Int(98));
    }

    // === New verb tests ===

    #[test]
    fn test_divide() {
        let mut lark = Lark::new();
        assert_eq!(lark.eval("10%2").unwrap(), Value::Float(5.0));
        assert_eq!(lark.eval("7%2").unwrap(), Value::Float(3.5));
    }

    #[test]
    fn test_less_than() {
        let mut lark = Lark::new();
        assert_eq!(lark.eval("1<2").unwrap(), Value::Int(1));
        assert_eq!(lark.eval("2<1").unwrap(), Value::Int(0));
        assert_eq!(lark.eval("1<1").unwrap(), Value::Int(0));
    }

    #[test]
    fn test_greater_than() {
        let mut lark = Lark::new();
        assert_eq!(lark.eval("2>1").unwrap(), Value::Int(1));
        assert_eq!(lark.eval("1>2").unwrap(), Value::Int(0));
        assert_eq!(lark.eval("1>1").unwrap(), Value::Int(0));
    }

    #[test]
    fn test_not() {
        let mut lark = Lark::new();
        assert_eq!(lark.eval("~0").unwrap(), Value::Int(1));
        assert_eq!(lark.eval("~1").unwrap(), Value::Int(0));
        assert_eq!(lark.eval("~42").unwrap(), Value::Int(0));
    }

    #[test]
    fn test_not_list() {
        let mut lark = Lark::new();
        assert_eq!(
            lark.eval("~0 1 0").unwrap(),
            Value::List(vec![Value::Int(1), Value::Int(0), Value::Int(1)])
        );
    }

    #[test]
    fn test_match() {
        let mut lark = Lark::new();
        assert_eq!(lark.eval("1~1").unwrap(), Value::Int(1));
        assert_eq!(lark.eval("1~2").unwrap(), Value::Int(0));
        assert_eq!(lark.eval("(1 2 3)~(1 2 3)").unwrap(), Value::Int(1));
        assert_eq!(lark.eval("(1 2 3)~(1 2 4)").unwrap(), Value::Int(0));
    }

    #[test]
    fn test_group() {
        let mut lark = Lark::new();
        let result = lark.eval("=`a`b`a`c`b").unwrap();
        if let Value::Dict(keys, vals) = result {
            assert_eq!(keys.len(), 3);
            // Check that `a appears at indices 0 and 2
            let a_pos = keys.iter().position(|k| k == &Value::Symbol("a".into())).unwrap();
            assert_eq!(vals[a_pos], Value::List(vec![Value::Int(0), Value::Int(2)]));
        } else {
            panic!("expected dict");
        }
    }

    #[test]
    fn test_sqrt() {
        let mut lark = Lark::new();
        assert_eq!(lark.eval("%4").unwrap(), Value::Float(2.0));
        assert_eq!(lark.eval("%9").unwrap(), Value::Float(3.0));
        assert_eq!(lark.eval("%2.25").unwrap(), Value::Float(1.5));
    }

    #[test]
    fn test_sqrt_list() {
        let mut lark = Lark::new();
        assert_eq!(
            lark.eval("%1 4 9 16").unwrap(),
            Value::List(vec![
                Value::Float(1.0),
                Value::Float(2.0),
                Value::Float(3.0),
                Value::Float(4.0)
            ])
        );
    }

    #[test]
    fn test_string() {
        let mut lark = Lark::new();
        // $x converts to char list
        let result = lark.eval("$42").unwrap();
        assert_eq!(
            result,
            Value::List(vec![Value::Char('4'), Value::Char('2')])
        );
    }

    #[test]
    fn test_cast_int() {
        let mut lark = Lark::new();
        assert_eq!(lark.eval("`int$3.7").unwrap(), Value::Int(3));
    }

    #[test]
    fn test_cast_float() {
        let mut lark = Lark::new();
        assert_eq!(lark.eval("`float$42").unwrap(), Value::Float(42.0));
    }

    #[test]
    fn test_flip_table_to_dict_and_back() {
        let mut lark = Lark::new();
        // Create table, flip to dict
        lark.eval("t:([] a:1 2 3; b:4 5 6)").unwrap();
        let dict = lark.eval("+t").unwrap();
        assert!(matches!(dict, Value::Dict(_, _)));
        // Flip dict back to table
        lark.eval("d:+t").unwrap();
        let table = lark.eval("+d").unwrap();
        assert!(matches!(table, Value::Table { .. }));
    }

    #[test]
    fn test_flip_table_to_dict() {
        let mut lark = Lark::new();
        lark.eval("t:([] a:1 2; b:3 4)").unwrap();
        let result = lark.eval("+t").unwrap();
        assert!(matches!(result, Value::Dict(_, _)));
    }

    #[test]
    fn test_deep_index() {
        let mut lark = Lark::new();
        // Test simple list indexing with .
        assert_eq!(lark.eval("(1 2 3).0").unwrap(), Value::Int(1));
        assert_eq!(lark.eval("(1 2 3).2").unwrap(), Value::Int(3));
        // Negative index
        assert_eq!(lark.eval("(1 2 3).(-1)").unwrap(), Value::Int(3));
    }

    #[test]
    fn test_value_eval() {
        let mut lark = Lark::new();
        lark.eval("x:10").unwrap();
        // "x+5" becomes a char list, .charlist evaluates it
        assert_eq!(lark.eval(".\"x+5\"").unwrap(), Value::Int(15));
    }
}
