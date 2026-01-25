//! Abstract Syntax Tree for K.
//!
//! The AST represents parsed K code before evaluation or IR compilation.

/// K expression.
#[derive(Debug, Clone, PartialEq)]
pub enum Expr {
    // === Literals ===

    /// Integer literal: 42
    Int(i64),
    /// Float literal: 3.14
    Float(f64),
    /// Character literal (from string indexing)
    Char(char),
    /// String literal: "hello"
    String(String),
    /// Symbol literal: `foo
    Symbol(String),
    /// List literal: 1 2 3 or (1;2;3)
    List(Vec<Expr>),
    /// Table literal: ([] col:vals; col:vals; ...)
    Table(Vec<(String, Box<Expr>)>),
    /// Null: 0N
    Null,

    // === Variables ===

    /// Variable reference: x, foo
    Var(String),
    /// Assignment: x: 42
    Assign(String, Box<Expr>),

    // === Verbs ===

    /// Monadic verb application: -x, !10
    Monad(Verb, Box<Expr>),
    /// Dyadic verb application: 2+3, x,y
    Dyad(Verb, Box<Expr>, Box<Expr>),

    // === Adverbs ===

    /// Adverb-modified verb (monadic): +/, *\, f'
    Adverb(Adverb, Box<Expr>),
    /// Dyadic adverb application: x f/: y, x f\: y
    DyadicAdverb(Adverb, Verb, Box<Expr>, Box<Expr>),

    // === Functions ===

    /// Lambda: {x+y}
    Lambda(Vec<String>, Box<Expr>),
    /// Function application: f[x], f[x;y]
    Apply(Box<Expr>, Vec<Expr>),
    /// Projection (partial application): f[;y]
    Project(Box<Expr>, Vec<Option<Expr>>),

    // === Control ===

    /// Conditional: $[cond;then;else]
    Cond(Vec<(Expr, Expr)>, Option<Box<Expr>>),
    /// Sequence: expr1; expr2; expr3
    Seq(Vec<Expr>),
}

/// K verbs (primitive operations).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Verb {
    // Arithmetic
    Plus,      // + : flip / add
    Minus,     // - : negate / subtract
    Star,      // * : first / multiply
    Percent,   // % : sqrt / divide

    // Structural
    Bang,      // ! : enum/keys / mod/dict
    Hash,      // # : count / take/reshape
    Underscore,// _ : floor / drop/cut
    Comma,     // , : enlist / join
    Caret,     // ^ : null/sort / except/fill

    // Comparison
    Less,      // < : grade up / less than
    Greater,   // > : grade down / greater than
    Equal,     // = : group / equal
    Tilde,     // ~ : not / match

    // Logic
    Ampersand, // & : where / min/and
    Pipe,      // | : reverse / max/or

    // Indexing & Search
    At,        // @ : type / at/apply
    Dot,       // . : value / apply
    Question,  // ? : unique/rand / find/roll
    Dollar,    // $ : string / cast/pad

    // Special
    Colon,     // : : identity / assign (handled specially)
}

/// K adverbs (verb modifiers).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Adverb {
    /// ' : each (map)
    Each,
    /// / : over (fold/reduce)
    Over,
    /// \ : scan (running fold)
    Scan,
    /// ': : each-prior (pairwise)
    EachPrior,
    /// /: : each-right
    EachRight,
    /// \: : each-left
    EachLeft,
}

impl Verb {
    /// Get the ASCII representation of this verb.
    pub fn as_char(&self) -> char {
        match self {
            Verb::Plus => '+',
            Verb::Minus => '-',
            Verb::Star => '*',
            Verb::Percent => '%',
            Verb::Bang => '!',
            Verb::Hash => '#',
            Verb::Underscore => '_',
            Verb::Comma => ',',
            Verb::Caret => '^',
            Verb::Less => '<',
            Verb::Greater => '>',
            Verb::Equal => '=',
            Verb::Tilde => '~',
            Verb::Ampersand => '&',
            Verb::Pipe => '|',
            Verb::At => '@',
            Verb::Dot => '.',
            Verb::Question => '?',
            Verb::Dollar => '$',
            Verb::Colon => ':',
        }
    }
}

impl Adverb {
    /// Get the ASCII representation of this adverb.
    pub fn as_str(&self) -> &'static str {
        match self {
            Adverb::Each => "'",
            Adverb::Over => "/",
            Adverb::Scan => "\\",
            Adverb::EachPrior => "':",
            Adverb::EachRight => "/:",
            Adverb::EachLeft => "\\:",
        }
    }
}

impl std::fmt::Display for Expr {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Expr::Int(n) => write!(f, "{}", n),
            Expr::Float(x) => write!(f, "{}", x),
            Expr::Char(c) => write!(f, "\"{}\"", c),
            Expr::String(s) => write!(f, "\"{}\"", s),
            Expr::Symbol(s) => write!(f, "`{}", s),
            Expr::List(items) => {
                let parts: Vec<_> = items.iter().map(|e| e.to_string()).collect();
                write!(f, "{}", parts.join(" "))
            }
            Expr::Table(cols) => {
                let parts: Vec<_> = cols
                    .iter()
                    .map(|(name, expr)| format!("{}:{}", name, expr))
                    .collect();
                write!(f, "([] {})", parts.join("; "))
            }
            Expr::Null => write!(f, "0N"),
            Expr::Var(name) => write!(f, "{}", name),
            Expr::Assign(name, val) => write!(f, "{}:{}", name, val),
            Expr::Monad(v, x) => write!(f, "{}{}", v.as_char(), x),
            Expr::Dyad(v, x, y) => write!(f, "{}{}{}", x, v.as_char(), y),
            Expr::Adverb(a, e) => write!(f, "{}{}", e, a.as_str()),
            Expr::DyadicAdverb(a, v, x, y) => write!(f, "{}{}{}{}", x, v.as_char(), a.as_str(), y),
            Expr::Lambda(args, body) => {
                if args.is_empty() {
                    write!(f, "{{{}}}", body)
                } else {
                    write!(f, "{{[{}]{}}}", args.join(";"), body)
                }
            }
            Expr::Apply(func, args) => {
                let parts: Vec<_> = args.iter().map(|e| e.to_string()).collect();
                write!(f, "{}[{}]", func, parts.join(";"))
            }
            Expr::Project(func, args) => {
                let parts: Vec<_> = args
                    .iter()
                    .map(|e| e.as_ref().map_or("".to_string(), |x| x.to_string()))
                    .collect();
                write!(f, "{}[{}]", func, parts.join(";"))
            }
            Expr::Cond(branches, else_) => {
                let parts: Vec<_> = branches
                    .iter()
                    .map(|(c, t)| format!("{};{}", c, t))
                    .collect();
                if let Some(e) = else_ {
                    write!(f, "$[{};{}]", parts.join(";"), e)
                } else {
                    write!(f, "$[{}]", parts.join(";"))
                }
            }
            Expr::Seq(exprs) => {
                let parts: Vec<_> = exprs.iter().map(|e| e.to_string()).collect();
                write!(f, "{}", parts.join(";"))
            }
        }
    }
}
