//! Uiua Runtime Integration
//!
//! This module provides execution of Lark IR via the Uiua VM.
//! Requires the `uiua-backend` feature.
//!
//! ## Strategy
//!
//! We generate Uiua source code from IR and execute it using the Uiua runtime.
//! Results are converted back to Lark values.

#[cfg(feature = "uiua-backend")]
use uiua::{Uiua, Value as UiuaValue};

use crate::error::{LarkError, Result};
use crate::ir::Instr;
use crate::uiua_codegen;
use crate::value::Value;

/// Uiua-backed runtime for Lark.
#[cfg(feature = "uiua-backend")]
pub struct UiuaRuntime {
    uiua: Uiua,
}

#[cfg(feature = "uiua-backend")]
impl UiuaRuntime {
    /// Create a new Uiua runtime.
    pub fn new() -> Self {
        Self {
            uiua: Uiua::with_safe_sys(),
        }
    }

    /// Execute IR instructions and return the result.
    pub fn execute(&mut self, instrs: &[Instr]) -> Result<Value> {
        // Generate Uiua source code
        let uiua_code = uiua_codegen::generate(instrs);

        // Execute in Uiua
        self.uiua
            .run_str(&uiua_code)
            .map_err(|e| LarkError::Compile(format!("Uiua error: {}", e)))?;

        // Get result from stack
        let result = self
            .uiua
            .pop("result")
            .map_err(|e| LarkError::Compile(format!("Uiua stack error: {}", e)))?;

        // Convert to Lark value
        uiua_to_lark(&result)
    }

    /// Execute a raw Uiua expression string.
    pub fn eval(&mut self, code: &str) -> Result<Value> {
        self.uiua
            .run_str(code)
            .map_err(|e| LarkError::Compile(format!("Uiua error: {}", e)))?;

        let result = self
            .uiua
            .pop("result")
            .map_err(|e| LarkError::Compile(format!("Uiua stack error: {}", e)))?;

        uiua_to_lark(&result)
    }

    /// Get the generated Uiua code for debugging.
    pub fn transpile(instrs: &[Instr]) -> String {
        uiua_codegen::generate(instrs)
    }
}

#[cfg(feature = "uiua-backend")]
impl Default for UiuaRuntime {
    fn default() -> Self {
        Self::new()
    }
}

/// Convert Uiua value to Lark value.
#[cfg(feature = "uiua-backend")]
fn uiua_to_lark(val: &UiuaValue) -> Result<Value> {
    use uiua::Value as U;

    match val {
        U::Num(arr) => {
            if arr.rank() == 0 {
                // Scalar
                if let Some(&n) = arr.as_scalar() {
                    if n.fract() == 0.0 && n.abs() < i64::MAX as f64 {
                        Ok(Value::Int(n as i64))
                    } else {
                        Ok(Value::Float(n))
                    }
                } else {
                    Ok(Value::Null)
                }
            } else {
                // Array - use elements() iterator
                let items: Vec<Value> = arr
                    .elements()
                    .map(|&n: &f64| {
                        if n.fract() == 0.0 && n.abs() < i64::MAX as f64 {
                            Value::Int(n as i64)
                        } else {
                            Value::Float(n)
                        }
                    })
                    .collect();
                Ok(Value::List(items))
            }
        }
        U::Byte(arr) => {
            if arr.rank() == 0 {
                if let Some(&b) = arr.as_scalar() {
                    Ok(Value::Int(b as i64))
                } else {
                    Ok(Value::Null)
                }
            } else {
                let items: Vec<Value> = arr.elements().map(|&b: &u8| Value::Int(b as i64)).collect();
                Ok(Value::List(items))
            }
        }
        U::Char(arr) => {
            if arr.rank() == 0 {
                if let Some(&c) = arr.as_scalar() {
                    Ok(Value::Char(c))
                } else {
                    Ok(Value::Null)
                }
            } else {
                // String/char array
                let chars: Vec<Value> = arr.elements().map(|&c: &char| Value::Char(c)).collect();
                Ok(Value::List(chars))
            }
        }
        U::Box(arr) => {
            // Boxed values - convert each box
            // Boxed is a newtype: pub struct Boxed(pub Value)
            if arr.element_count() == 0 {
                Ok(Value::List(vec![]))
            } else if arr.rank() == 0 {
                // Single boxed item
                if let Some(boxed) = arr.as_scalar() {
                    uiua_to_lark(&boxed.0)
                } else {
                    Ok(Value::Null)
                }
            } else {
                // Array of boxed items
                let items: Result<Vec<Value>> = arr
                    .elements()
                    .map(|boxed| uiua_to_lark(&boxed.0))
                    .collect();
                Ok(Value::List(items?))
            }
        }
        U::Complex(_arr) => {
            // Complex numbers not supported in K/Lark
            Err(LarkError::Compile(
                "Complex numbers not supported".into(),
            ))
        }
    }
}

// Stub implementation when uiua feature is disabled
#[cfg(not(feature = "uiua-backend"))]
pub struct UiuaRuntime;

#[cfg(not(feature = "uiua-backend"))]
impl UiuaRuntime {
    pub fn new() -> Self {
        Self
    }

    pub fn execute(&mut self, _instrs: &[Instr]) -> Result<Value> {
        Err(LarkError::Compile(
            "Uiua backend not enabled. Compile with --features uiua-backend".into(),
        ))
    }

    pub fn eval(&mut self, _code: &str) -> Result<Value> {
        Err(LarkError::Compile(
            "Uiua backend not enabled. Compile with --features uiua-backend".into(),
        ))
    }

    pub fn transpile(instrs: &[Instr]) -> String {
        uiua_codegen::generate(instrs)
    }
}

#[cfg(not(feature = "uiua-backend"))]
impl Default for UiuaRuntime {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ir::compile;
    use crate::lexer;
    use crate::parser;

    fn compile_str(src: &str) -> Result<Vec<Instr>> {
        let tokens = lexer::lex(src)?;
        let ast = parser::parse(&tokens)?;
        compile(&ast)
    }

    #[test]
    fn test_transpile_basic() {
        let ir = compile_str("42").unwrap();
        let code = UiuaRuntime::transpile(&ir);
        assert!(code.contains("42"));
    }

    #[test]
    fn test_transpile_add() {
        let ir = compile_str("2+3").unwrap();
        let code = UiuaRuntime::transpile(&ir);
        assert!(code.contains("+"));
    }

    #[test]
    fn test_transpile_reduce() {
        let ir = compile_str("+/1 2 3").unwrap();
        let code = UiuaRuntime::transpile(&ir);
        assert!(code.contains("/+"));
    }

    // Integration tests only run with uiua feature
    #[cfg(feature = "uiua-backend")]
    mod integration {
        use super::*;

        #[test]
        fn test_execute_int() {
            let mut rt = UiuaRuntime::new();
            let ir = compile_str("42").unwrap();
            let result = rt.execute(&ir).unwrap();
            assert_eq!(result, Value::Int(42));
        }

        #[test]
        fn test_execute_add() {
            let mut rt = UiuaRuntime::new();
            let ir = compile_str("2+3").unwrap();
            let result = rt.execute(&ir).unwrap();
            assert_eq!(result, Value::Int(5));
        }

        #[test]
        fn test_execute_range() {
            let mut rt = UiuaRuntime::new();
            let ir = compile_str("!5").unwrap();
            let result = rt.execute(&ir).unwrap();
            assert_eq!(
                result,
                Value::List(vec![
                    Value::Int(0),
                    Value::Int(1),
                    Value::Int(2),
                    Value::Int(3),
                    Value::Int(4),
                ])
            );
        }

        #[test]
        fn test_execute_sum() {
            let mut rt = UiuaRuntime::new();
            let ir = compile_str("+/1 2 3 4").unwrap();
            let result = rt.execute(&ir).unwrap();
            assert_eq!(result, Value::Int(10));
        }

        #[test]
        fn test_execute_sum_range() {
            let mut rt = UiuaRuntime::new();
            let ir = compile_str("+/!10").unwrap();
            let result = rt.execute(&ir).unwrap();
            assert_eq!(result, Value::Int(45));
        }
    }
}
