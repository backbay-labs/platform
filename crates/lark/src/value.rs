//! K values - atoms, lists, dicts, functions.

use std::fmt;

/// A K value.
#[derive(Debug, Clone, PartialEq)]
pub enum Value {
    /// Integer atom.
    Int(i64),
    /// Float atom.
    Float(f64),
    /// Character atom.
    Char(char),
    /// Symbol atom (interned string).
    Symbol(String),
    /// List of values (homogeneous or nested).
    List(Vec<Value>),
    /// Dictionary (keys → values).
    Dict(Vec<Value>, Vec<Value>),
    /// Null value.
    Null,
}

impl Value {
    /// Check if this is an atom (non-list).
    pub fn is_atom(&self) -> bool {
        !matches!(self, Value::List(_) | Value::Dict(_, _))
    }

    /// Get the count/length of a value.
    pub fn count(&self) -> usize {
        match self {
            Value::List(items) => items.len(),
            Value::Dict(keys, _) => keys.len(),
            _ => 1, // Atoms have count 1
        }
    }

    /// Enlist: wrap atom in a list.
    pub fn enlist(self) -> Value {
        match self {
            Value::List(_) => self,
            _ => Value::List(vec![self]),
        }
    }
}

impl fmt::Display for Value {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Value::Int(n) => write!(f, "{}", n),
            Value::Float(x) => {
                if x.fract() == 0.0 {
                    write!(f, "{:.1}", x)
                } else {
                    write!(f, "{}", x)
                }
            }
            Value::Char(c) => write!(f, "\"{}\"", c),
            Value::Symbol(s) => write!(f, "`{}", s),
            Value::List(items) => {
                // Check if it's a string (list of chars)
                if items.iter().all(|v| matches!(v, Value::Char(_))) {
                    let s: String = items
                        .iter()
                        .map(|v| match v {
                            Value::Char(c) => *c,
                            _ => unreachable!(),
                        })
                        .collect();
                    write!(f, "\"{}\"", s)
                } else {
                    // Regular list
                    let parts: Vec<String> = items.iter().map(|v| v.to_string()).collect();
                    write!(f, "{}", parts.join(" "))
                }
            }
            Value::Dict(keys, values) => {
                let pairs: Vec<String> = keys
                    .iter()
                    .zip(values.iter())
                    .map(|(k, v)| format!("{}:{}", k, v))
                    .collect();
                write!(f, "[{}]", pairs.join(";"))
            }
            Value::Null => write!(f, "0N"),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_int_display() {
        assert_eq!(Value::Int(42).to_string(), "42");
        assert_eq!(Value::Int(-7).to_string(), "-7");
    }

    #[test]
    fn test_list_display() {
        let list = Value::List(vec![Value::Int(1), Value::Int(2), Value::Int(3)]);
        assert_eq!(list.to_string(), "1 2 3");
    }

    #[test]
    fn test_string_display() {
        let s = Value::List(vec![
            Value::Char('a'),
            Value::Char('b'),
            Value::Char('c'),
        ]);
        assert_eq!(s.to_string(), "\"abc\"");
    }
}
