//! K lexer using Logos.
//!
//! Tokenizes K source code into a stream of tokens.

use logos::Logos;
use crate::error::{LarkError, Result};

/// K tokens.
#[derive(Logos, Debug, Clone, PartialEq)]
#[logos(skip r"[ \t]+")]  // Skip whitespace (but not newlines)
pub enum Token {
    // === Literals ===

    /// Integer: 42, 7, 0 (minus is parsed separately as a verb)
    #[regex(r"[0-9]+", |lex| lex.slice().parse::<i64>().ok())]
    Int(i64),

    /// Float: 3.14, 2.5, 1e10 (minus is parsed separately as a verb)
    #[regex(r"[0-9]+\.[0-9]+([eE][+-]?[0-9]+)?", |lex| lex.slice().parse::<f64>().ok())]
    Float(f64),

    /// String: "hello"
    #[regex(r#""[^"]*""#, |lex| {
        let s = lex.slice();
        Some(s[1..s.len()-1].to_string())
    })]
    String(String),

    /// Symbol: `foo, `bar
    #[regex(r"`[a-zA-Z_][a-zA-Z0-9_]*", |lex| Some(lex.slice()[1..].to_string()))]
    Symbol(String),

    /// Identifier: x, foo, _bar (lower priority than keywords/verbs)
    #[regex(r"[a-zA-Z][a-zA-Z0-9_]*", |lex| Some(lex.slice().to_string()))]
    Ident(String),

    // === Verbs (single char) ===

    #[token("+")]
    Plus,
    #[token("-")]
    Minus,
    #[token("*")]
    Star,
    #[token("%")]
    Percent,
    #[token("!")]
    Bang,
    #[token("&")]
    Ampersand,
    #[token("|")]
    Pipe,
    #[token("<")]
    Less,
    #[token(">")]
    Greater,
    #[token("=")]
    Equal,
    #[token("~")]
    Tilde,
    #[token(",")]
    Comma,
    #[token("^")]
    Caret,
    #[token("#")]
    Hash,
    #[token("_")]
    Underscore,
    #[token("$")]
    Dollar,
    #[token("?")]
    Question,
    #[token("@")]
    At,
    #[token(".")]
    Dot,
    #[token(":")]
    Colon,

    // === Adverbs ===

    #[token("'")]
    Quote,      // each
    #[token("/")]
    Slash,      // over/reduce
    #[token("\\")]
    Backslash,  // scan

    // === Digraphs (adverb modifiers) ===

    #[token("':")]
    QuoteColon, // each-prior
    #[token("/:")]
    SlashColon, // each-right
    #[token("\\:")]
    BackslashColon, // each-left

    // === Delimiters ===

    #[token("(")]
    LParen,
    #[token(")")]
    RParen,
    #[token("[")]
    LBracket,
    #[token("]")]
    RBracket,
    #[token("{")]
    LBrace,
    #[token("}")]
    RBrace,
    #[token(";")]
    Semi,

    // === Special ===

    #[token("\n")]
    Newline,

    /// Comment: / followed by space to end of line
    #[regex(r"/ [^\n]*", logos::skip)]
    Comment,
}

/// A token with its span in the source.
#[derive(Debug, Clone, PartialEq)]
pub struct Spanned {
    pub token: Token,
    pub span: std::ops::Range<usize>,
}

/// Lex K source code into tokens.
pub fn lex(source: &str) -> Result<Vec<Spanned>> {
    let mut lexer = Token::lexer(source);
    let mut tokens = Vec::new();

    while let Some(result) = lexer.next() {
        match result {
            Ok(token) => {
                tokens.push(Spanned {
                    token,
                    span: lexer.span(),
                });
            }
            Err(_) => {
                return Err(LarkError::Lexer {
                    position: lexer.span().start,
                    message: format!("unexpected character: {:?}", &source[lexer.span()]),
                });
            }
        }
    }

    Ok(tokens)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_lex_integers() {
        let tokens = lex("1 2 3").unwrap();
        assert_eq!(tokens.len(), 3);
        assert_eq!(tokens[0].token, Token::Int(1));
        assert_eq!(tokens[1].token, Token::Int(2));
        assert_eq!(tokens[2].token, Token::Int(3));
    }

    #[test]
    fn test_lex_verbs() {
        let tokens = lex("+/!10").unwrap();
        assert_eq!(tokens.len(), 4);
        assert_eq!(tokens[0].token, Token::Plus);
        assert_eq!(tokens[1].token, Token::Slash);
        assert_eq!(tokens[2].token, Token::Bang);
        assert_eq!(tokens[3].token, Token::Int(10));
    }

    #[test]
    fn test_lex_lambda() {
        let tokens = lex("{x*x}").unwrap();
        assert_eq!(tokens[0].token, Token::LBrace);
        assert_eq!(tokens[1].token, Token::Ident("x".into()));
        assert_eq!(tokens[2].token, Token::Star);
        assert_eq!(tokens[3].token, Token::Ident("x".into()));
        assert_eq!(tokens[4].token, Token::RBrace);
    }

    #[test]
    fn test_lex_string() {
        let tokens = lex("\"hello\"").unwrap();
        assert_eq!(tokens[0].token, Token::String("hello".into()));
    }

    #[test]
    fn test_lex_symbol() {
        let tokens = lex("`foo").unwrap();
        assert_eq!(tokens[0].token, Token::Symbol("foo".into()));
    }

    #[test]
    fn test_lex_comment() {
        let tokens = lex("1 2 / this is ignored").unwrap();
        assert_eq!(tokens.len(), 2);
    }
}
