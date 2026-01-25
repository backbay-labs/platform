//! K parser - right-to-left recursive descent.
//!
//! K evaluation is right-to-left with no operator precedence:
//!   2+3*4 = 2+(3*4) = 14
//!
//! This parser builds an AST that reflects this evaluation order.

use crate::ast::{Adverb, Expr, Verb};
use crate::error::{LarkError, Result};
use crate::lexer::{Spanned, Token};

/// Parser state.
pub struct Parser<'a> {
    tokens: &'a [Spanned],
    pos: usize,
}

impl<'a> Parser<'a> {
    /// Create a new parser.
    pub fn new(tokens: &'a [Spanned]) -> Self {
        Self { tokens, pos: 0 }
    }

    /// Peek at the current token.
    fn peek(&self) -> Option<&Token> {
        self.tokens.get(self.pos).map(|s| &s.token)
    }

    /// Advance to the next token.
    fn advance(&mut self) -> Option<&Token> {
        let tok = self.tokens.get(self.pos).map(|s| &s.token);
        if tok.is_some() {
            self.pos += 1;
        }
        tok
    }

    /// Check if we're at end of input.
    fn at_end(&self) -> bool {
        self.pos >= self.tokens.len()
    }

    /// Parse a complete expression.
    pub fn parse_expr(&mut self) -> Result<Expr> {
        self.parse_sequence()
    }

    /// Parse a sequence of expressions separated by semicolons.
    fn parse_sequence(&mut self) -> Result<Expr> {
        let mut exprs = vec![self.parse_right_to_left()?];

        while matches!(self.peek(), Some(Token::Semi)) {
            self.advance(); // consume ;
            if !self.at_end() && !matches!(self.peek(), Some(Token::RBrace | Token::RBracket | Token::RParen)) {
                exprs.push(self.parse_right_to_left()?);
            }
        }

        if exprs.len() == 1 {
            Ok(exprs.pop().unwrap())
        } else {
            Ok(Expr::Seq(exprs))
        }
    }

    /// Parse right-to-left expression chain.
    /// This is the core of K's evaluation model.
    fn parse_right_to_left(&mut self) -> Result<Expr> {
        // Collect all "terms" first, then combine right-to-left
        let mut terms: Vec<Term> = Vec::new();

        while !self.at_end() {
            match self.peek() {
                Some(Token::Semi | Token::RBrace | Token::RBracket | Token::RParen | Token::Newline) => break,
                _ => terms.push(self.parse_term()?),
            }
        }

        if terms.is_empty() {
            return Err(LarkError::parse("expected expression"));
        }

        // Combine right-to-left
        self.combine_terms(terms)
    }

    /// Combine terms right-to-left into an AST.
    fn combine_terms(&self, mut terms: Vec<Term>) -> Result<Expr> {
        if terms.is_empty() {
            return Err(LarkError::parse("no terms to combine"));
        }

        // Start from the rightmost term
        terms.reverse();
        let mut result = terms.remove(0).into_expr()?;

        for term in terms {
            result = match term {
                Term::Verb(v) => {
                    // Verb with right argument = monadic application
                    Expr::Monad(v, Box::new(result))
                }
                Term::AdverbVerb(a, v) => {
                    // Adverb-modified verb applied monadically
                    let modified = Expr::Adverb(a, Box::new(Expr::Monad(v, Box::new(Expr::Null))));
                    Expr::Apply(Box::new(modified), vec![result])
                }
                Term::Expr(left) => {
                    // Two expressions next to each other:
                    // - If result is a dyadic adverb application, provide left argument
                    // - If result is a monadic verb application, this is dyadic
                    // - Otherwise, it's function application or list building
                    match &result {
                        // x f/: y or x f\: y - dyadic adverb
                        Expr::Apply(func, args) if args.len() == 1 => {
                            if let Expr::Adverb(a, inner) = func.as_ref() {
                                if matches!(a, Adverb::EachRight | Adverb::EachLeft) {
                                    if let Expr::Monad(v, _) = inner.as_ref() {
                                        Expr::DyadicAdverb(*a, *v, Box::new(left), Box::new(args[0].clone()))
                                    } else {
                                        Expr::Apply(Box::new(left), vec![result])
                                    }
                                } else {
                                    Expr::Apply(Box::new(left), vec![result])
                                }
                            } else {
                                Expr::Apply(Box::new(left), vec![result])
                            }
                        }
                        // Build up list for left side of dyadic adverb: 1 2 3 +\: 10
                        Expr::DyadicAdverb(a, v, inner_left, right) => {
                            if matches!(left, Expr::Int(_) | Expr::Float(_) | Expr::Symbol(_))
                                && matches!(inner_left.as_ref(), Expr::Int(_) | Expr::Float(_) | Expr::Symbol(_) | Expr::List(_))
                            {
                                // Extend the left operand as a list
                                let new_left = match inner_left.as_ref() {
                                    Expr::List(items) => {
                                        let mut new_items = vec![left];
                                        new_items.extend(items.clone());
                                        Expr::List(new_items)
                                    }
                                    _ => Expr::List(vec![left, inner_left.as_ref().clone()]),
                                };
                                Expr::DyadicAdverb(*a, *v, Box::new(new_left), right.clone())
                            } else {
                                Expr::Apply(Box::new(left), vec![result])
                            }
                        }
                        Expr::Monad(v, right) => {
                            Expr::Dyad(*v, Box::new(left), right.clone())
                        }
                        // Build up list for left side of dyad: 1 2 3 4 5?3
                        Expr::Dyad(v, inner_left, right) => {
                            if matches!(left, Expr::Int(_) | Expr::Float(_) | Expr::Symbol(_))
                                && matches!(inner_left.as_ref(), Expr::Int(_) | Expr::Float(_) | Expr::Symbol(_) | Expr::List(_))
                            {
                                // Extend the left operand as a list
                                let new_left = match inner_left.as_ref() {
                                    Expr::List(items) => {
                                        let mut new_items = vec![left];
                                        new_items.extend(items.clone());
                                        Expr::List(new_items)
                                    }
                                    _ => Expr::List(vec![left, inner_left.as_ref().clone()]),
                                };
                                Expr::Dyad(*v, Box::new(new_left), right.clone())
                            } else {
                                Expr::Apply(Box::new(left), vec![result])
                            }
                        }
                        _ => {
                            // Juxtaposition: could be application or list
                            // For now, assume list building for literals (ints, floats, symbols)
                            if matches!(left, Expr::Int(_) | Expr::Float(_) | Expr::Symbol(_))
                                && matches!(result, Expr::Int(_) | Expr::Float(_) | Expr::Symbol(_) | Expr::List(_))
                            {
                                match result {
                                    Expr::List(mut items) => {
                                        items.insert(0, left);
                                        Expr::List(items)
                                    }
                                    _ => Expr::List(vec![left, result]),
                                }
                            } else {
                                // Function application
                                Expr::Apply(Box::new(left), vec![result])
                            }
                        }
                    }
                }
            };
        }

        Ok(result)
    }

    /// Parse a single term (atom, verb, or grouped expression).
    fn parse_term(&mut self) -> Result<Term> {
        // Check for adverb+verb combination first
        if let Some(verb) = self.try_parse_verb() {
            if let Some(adverb) = self.try_parse_adverb() {
                return Ok(Term::AdverbVerb(adverb, verb));
            }
            return Ok(Term::Verb(verb));
        }

        // Check for standalone adverb (applied to previous)
        if let Some(adverb) = self.try_parse_adverb() {
            // This shouldn't happen in well-formed K, but handle it
            return Err(LarkError::parse(format!(
                "adverb {} without verb",
                adverb.as_str()
            )));
        }

        // Parse atom or grouped expression
        let expr = self.parse_atom()?;
        Ok(Term::Expr(expr))
    }

    /// Peek at a token at offset from current position.
    fn peek_at(&self, offset: usize) -> Option<&Token> {
        self.tokens.get(self.pos + offset).map(|s| &s.token)
    }

    /// Try to parse a verb token.
    fn try_parse_verb(&mut self) -> Option<Verb> {
        let verb = match self.peek()? {
            Token::Plus => Verb::Plus,
            Token::Minus => Verb::Minus,
            Token::Star => Verb::Star,
            Token::Percent => Verb::Percent,
            Token::Bang => Verb::Bang,
            Token::Hash => Verb::Hash,
            Token::Underscore => Verb::Underscore,
            Token::Comma => Verb::Comma,
            Token::Caret => Verb::Caret,
            Token::Less => Verb::Less,
            Token::Greater => Verb::Greater,
            Token::Equal => Verb::Equal,
            Token::Tilde => Verb::Tilde,
            Token::Ampersand => Verb::Ampersand,
            Token::Pipe => Verb::Pipe,
            Token::At => Verb::At,
            Token::Dot => Verb::Dot,
            Token::Question => Verb::Question,
            // $ is only a verb if not followed by [ (conditional)
            Token::Dollar => {
                if matches!(self.peek_at(1), Some(Token::LBracket)) {
                    return None; // It's a conditional, not a verb
                }
                Verb::Dollar
            }
            _ => return None,
        };
        self.advance();
        Some(verb)
    }

    /// Try to parse an adverb token.
    fn try_parse_adverb(&mut self) -> Option<Adverb> {
        let adverb = match self.peek()? {
            Token::Quote => Adverb::Each,
            Token::Slash => Adverb::Over,
            Token::Backslash => Adverb::Scan,
            Token::QuoteColon => Adverb::EachPrior,
            Token::SlashColon => Adverb::EachRight,
            Token::BackslashColon => Adverb::EachLeft,
            _ => return None,
        };
        self.advance();
        Some(adverb)
    }

    /// Parse an atom (literal, variable, or grouped expression).
    fn parse_atom(&mut self) -> Result<Expr> {
        let base = match self.advance() {
            Some(Token::Int(n)) => Expr::Int(*n),
            Some(Token::Float(f)) => Expr::Float(*f),
            Some(Token::String(s)) => Expr::String(s.clone()),
            Some(Token::Symbol(s)) => Expr::Symbol(s.clone()),
            Some(Token::Ident(name)) => {
                let name = name.clone();
                // Check for assignment: name:value
                if matches!(self.peek(), Some(Token::Colon)) {
                    self.advance(); // consume :
                    let value = self.parse_right_to_left()?;
                    return Ok(Expr::Assign(name, Box::new(value)));
                } else {
                    Expr::Var(name)
                }
            }

            Some(Token::LParen) => {
                // Check for table: ([] ...)
                if matches!(self.peek(), Some(Token::LBracket)) {
                    self.advance(); // consume [
                    if matches!(self.peek(), Some(Token::RBracket)) {
                        self.advance(); // consume ]
                        return self.parse_table();
                    }
                    // Not a table, backtrack isn't possible so error
                    return Err(LarkError::parse("expected ] for table or valid expression"));
                }
                let expr = self.parse_sequence()?;
                match self.advance() {
                    Some(Token::RParen) => expr,
                    _ => return Err(LarkError::parse("expected )")),
                }
            }

            Some(Token::LBrace) => self.parse_lambda()?,

            Some(Token::LBracket) => self.parse_list_or_dict()?,

            Some(Token::Dollar) => self.parse_cond()?,

            Some(tok) => return Err(LarkError::parse(format!("unexpected token: {:?}", tok))),
            None => return Err(LarkError::parse("unexpected end of input")),
        };

        // Check for function application: base[args]
        if matches!(self.peek(), Some(Token::LBracket)) {
            self.advance(); // consume [
            let mut args = Vec::new();

            while !matches!(self.peek(), Some(Token::RBracket)) {
                args.push(self.parse_right_to_left()?);
                if matches!(self.peek(), Some(Token::Semi)) {
                    self.advance();
                }
            }

            self.advance(); // consume ]
            Ok(Expr::Apply(Box::new(base), args))
        } else {
            Ok(base)
        }
    }

    /// Parse a lambda: {body} or {[args]body}
    fn parse_lambda(&mut self) -> Result<Expr> {
        let mut args = Vec::new();

        // Check for explicit argument list: {[x;y]...}
        if matches!(self.peek(), Some(Token::LBracket)) {
            self.advance(); // consume [
            while !matches!(self.peek(), Some(Token::RBracket)) {
                match self.advance() {
                    Some(Token::Ident(name)) => args.push(name.clone()),
                    Some(Token::Semi) => continue,
                    _ => return Err(LarkError::parse("expected argument name")),
                }
            }
            self.advance(); // consume ]
        }

        // If no explicit args, use implicit x, y, z
        if args.is_empty() {
            // Scan for x, y, z usage in body (simplified: just use x)
            args = vec!["x".into()];
        }

        let body = self.parse_sequence()?;

        match self.advance() {
            Some(Token::RBrace) => Ok(Expr::Lambda(args, Box::new(body))),
            _ => Err(LarkError::parse("expected }")),
        }
    }

    /// Parse a list or dictionary literal.
    fn parse_list_or_dict(&mut self) -> Result<Expr> {
        let mut items = Vec::new();

        while !matches!(self.peek(), Some(Token::RBracket)) {
            items.push(self.parse_right_to_left()?);
            if matches!(self.peek(), Some(Token::Semi)) {
                self.advance();
            }
        }

        self.advance(); // consume ]
        Ok(Expr::List(items))
    }

    /// Parse a table literal: ([] col:vals; col:vals; ...)
    fn parse_table(&mut self) -> Result<Expr> {
        let mut columns = Vec::new();

        while !matches!(self.peek(), Some(Token::RParen)) {
            // Expect: name : values
            let name = match self.advance() {
                Some(Token::Ident(n)) => n.clone(),
                Some(Token::RParen) => break, // Empty table is ok
                _ => return Err(LarkError::parse("expected column name")),
            };

            if !matches!(self.advance(), Some(Token::Colon)) {
                return Err(LarkError::parse("expected : after column name"));
            }

            let values = self.parse_right_to_left()?;
            columns.push((name, Box::new(values)));

            if matches!(self.peek(), Some(Token::Semi)) {
                self.advance();
            }
        }

        self.advance(); // consume )
        Ok(Expr::Table(columns))
    }

    /// Parse a conditional: $[cond;then;else]
    /// K conditionals are: $[c1;t1;c2;t2;...;else]
    /// where each condition is tested in order, and else is returned if none match.
    fn parse_cond(&mut self) -> Result<Expr> {
        // Expect [
        if !matches!(self.advance(), Some(Token::LBracket)) {
            return Err(LarkError::parse("expected [ after $"));
        }

        // Collect all semicolon-separated expressions
        let mut exprs: Vec<Expr> = Vec::new();

        loop {
            if matches!(self.peek(), Some(Token::RBracket)) {
                self.advance();
                break;
            }

            exprs.push(self.parse_right_to_left()?);

            match self.peek() {
                Some(Token::Semi) => {
                    self.advance();
                }
                Some(Token::RBracket) => {
                    self.advance();
                    break;
                }
                _ => {
                    return Err(LarkError::parse("expected ; or ] in conditional"));
                }
            }
        }

        // Parse the expressions into cond/then pairs + optional else
        // If odd number of expressions, last one is else
        // $[c;t;e] -> [(c,t)], Some(e)
        // $[c1;t1;c2;t2;e] -> [(c1,t1), (c2,t2)], Some(e)
        // $[c;t] -> [(c,t)], None

        let mut branches: Vec<(Expr, Expr)> = Vec::new();
        let else_branch: Option<Box<Expr>>;

        let mut iter = exprs.into_iter();
        loop {
            match (iter.next(), iter.next()) {
                (Some(cond), Some(then_expr)) => {
                    branches.push((cond, then_expr));
                }
                (Some(else_expr), None) => {
                    // Odd one out is the else branch
                    else_branch = Some(Box::new(else_expr));
                    return Ok(Expr::Cond(branches, else_branch));
                }
                (None, _) => {
                    // Even number - no else branch
                    else_branch = None;
                    return Ok(Expr::Cond(branches, else_branch));
                }
            }
        }
    }
}

/// Intermediate representation during parsing.
enum Term {
    Verb(Verb),
    AdverbVerb(Adverb, Verb),
    Expr(Expr),
}

impl Term {
    fn into_expr(self) -> Result<Expr> {
        match self {
            Term::Expr(e) => Ok(e),
            Term::Verb(v) => {
                // Standalone verb without argument - return as-is for now
                // This will be handled by combine_terms
                Ok(Expr::Monad(v, Box::new(Expr::Null)))
            }
            Term::AdverbVerb(a, v) => {
                // Adverb-modified verb
                Ok(Expr::Adverb(a, Box::new(Expr::Monad(v, Box::new(Expr::Null)))))
            }
        }
    }
}

/// Parse tokens into an AST.
pub fn parse(tokens: &[Spanned]) -> Result<Expr> {
    // Filter out newlines for now
    let filtered: Vec<_> = tokens
        .iter()
        .filter(|t| !matches!(t.token, Token::Newline))
        .cloned()
        .collect();

    let mut parser = Parser::new(&filtered);
    parser.parse_expr()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::lexer::lex;

    fn parse_str(s: &str) -> Result<Expr> {
        let tokens = lex(s)?;
        parse(&tokens)
    }

    #[test]
    fn test_parse_int() {
        let expr = parse_str("42").unwrap();
        assert_eq!(expr, Expr::Int(42));
    }

    #[test]
    fn test_parse_list() {
        let expr = parse_str("1 2 3").unwrap();
        assert_eq!(
            expr,
            Expr::List(vec![Expr::Int(1), Expr::Int(2), Expr::Int(3)])
        );
    }

    #[test]
    fn test_parse_monad() {
        let expr = parse_str("!10").unwrap();
        assert!(matches!(expr, Expr::Monad(Verb::Bang, _)));
    }

    #[test]
    fn test_parse_dyad() {
        let expr = parse_str("2+3").unwrap();
        assert!(matches!(expr, Expr::Dyad(Verb::Plus, _, _)));
    }

    #[test]
    fn test_parse_reduce() {
        // +/1 2 3 should parse as: apply(+/, list(1,2,3))
        let expr = parse_str("+/1 2 3").unwrap();
        // The exact structure depends on our parsing rules
        println!("{:?}", expr);
    }
}
