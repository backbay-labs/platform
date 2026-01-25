//! K values - atoms, lists, dicts, functions.

use std::fmt;
use std::sync::Arc;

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
    /// Table: named columns of equal-length lists.
    Table {
        columns: Vec<String>,
        data: Vec<Vec<Value>>,
    },
    /// Function (lambda). Args names + body AST + captured environment.
    Function(Arc<FunctionData>),
    /// Null value.
    Null,
}

/// Data for a function value (stored in Arc for cheap cloning).
#[derive(Debug, Clone)]
pub struct FunctionData {
    /// Parameter names.
    pub args: Vec<String>,
    /// Function body (stored as string for now, reparsed on call).
    pub body: String,
    /// Captured environment at definition time.
    pub env: std::collections::HashMap<String, Value>,
}

impl PartialEq for FunctionData {
    fn eq(&self, other: &Self) -> bool {
        // Functions are equal if they have the same args and body
        self.args == other.args && self.body == other.body
    }
}

impl Value {
    /// Check if this is an atom (non-list).
    pub fn is_atom(&self) -> bool {
        !matches!(self, Value::List(_) | Value::Dict(_, _) | Value::Table { .. })
    }

    /// Get the count/length of a value.
    pub fn count(&self) -> usize {
        match self {
            Value::List(items) => items.len(),
            Value::Dict(keys, _) => keys.len(),
            Value::Table { data, .. } => data.first().map_or(0, |c| c.len()),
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

    /// Get the row count of a table.
    pub fn row_count(&self) -> usize {
        match self {
            Value::Table { data, .. } => data.first().map_or(0, |c| c.len()),
            _ => 0,
        }
    }

    /// Get a column from a table by name.
    pub fn column(&self, name: &str) -> Option<&Vec<Value>> {
        match self {
            Value::Table { columns, data } => {
                columns.iter().position(|n| n == name).map(|i| &data[i])
            }
            _ => None,
        }
    }

    /// Get a row from a table as a dict.
    pub fn row(&self, idx: usize) -> Option<Value> {
        match self {
            Value::Table { columns, data } => {
                if data.is_empty() || idx >= data.first()?.len() {
                    return None;
                }
                let keys: Vec<Value> = columns.iter().map(|s| Value::Symbol(s.clone())).collect();
                let vals: Vec<Value> = data.iter().filter_map(|col| col.get(idx).cloned()).collect();
                if vals.len() != columns.len() {
                    return None; // Column length mismatch - malformed table
                }
                Some(Value::Dict(keys, vals))
            }
            _ => None,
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
            Value::Table { columns, data } => {
                if columns.is_empty() {
                    return write!(f, "([] )");
                }

                let row_count = data.first().map_or(0, |c| c.len());

                // Calculate column widths
                let widths: Vec<usize> = columns
                    .iter()
                    .enumerate()
                    .map(|(i, name)| {
                        let max_data = data[i]
                            .iter()
                            .map(|v| v.to_string().len())
                            .max()
                            .unwrap_or(0);
                        name.len().max(max_data)
                    })
                    .collect();

                // Header
                for (i, col) in columns.iter().enumerate() {
                    if i > 0 {
                        write!(f, " ")?;
                    }
                    write!(f, "{:width$}", col, width = widths[i])?;
                }
                writeln!(f)?;

                // Separator
                for (i, w) in widths.iter().enumerate() {
                    if i > 0 {
                        write!(f, " ")?;
                    }
                    write!(f, "{}", "-".repeat(*w))?;
                }
                if row_count > 0 {
                    writeln!(f)?;
                }

                // Rows
                for row in 0..row_count {
                    for (i, col) in data.iter().enumerate() {
                        if i > 0 {
                            write!(f, " ")?;
                        }
                        write!(f, "{:width$}", col[row], width = widths[i])?;
                    }
                    if row < row_count - 1 {
                        writeln!(f)?;
                    }
                }

                Ok(())
            }
            Value::Null => write!(f, "0N"),
            Value::Function(data) => {
                if data.args.is_empty() || (data.args.len() == 1 && data.args[0] == "x") {
                    write!(f, "{{{}}}", data.body)
                } else {
                    write!(f, "{{[{}]{}}}", data.args.join(";"), data.body)
                }
            }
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
