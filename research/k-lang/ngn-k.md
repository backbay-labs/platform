# ngn/k: Modern K Implementation Research

## Overview

**ngn/k** is an open-source implementation of the K6 dialect of the K programming language, created by Nick Nickolov (ngn). K is a family of concise, fast vector-oriented programming languages in the APL lineage, designed by Arthur Whitney.

- **Language**: K6 dialect
- **Implementation**: Written in C (Whitney C style - compact, performant, minimal dependencies)
- **License**: AGPL v3
- **First Release**: 2017
- **Repository**: https://codeberg.org/ngn/k
- **Current Status**: No longer actively maintained by ngn (as of January 2024)
  - Active fork available at: https://codeberg.org/growler/k

### What is K6?

K6 is a "generation" of K. K has evolved through multiple incompatible versions (K3, K4, K5, K6, K7, K9), with each iteration starting from scratch to improve design. ngn/k follows the K6 specification, borrowing ideas from K7 and K9 where applicable.

## How to Run ngn/k

### Online (Easiest - No Installation Required)

The simplest way to try ngn/k is through the browser-based WASM version:

- **REPL**: https://ngn.codeberg.page/k/#r (recommended for beginners)
- **Editor with examples**: https://ngn.codeberg.page/k/#
  - Includes example programs: fractals.k, tetris.k, mines.k

The online interpreter runs entirely in your browser using WebAssembly.

### Local Build (For Development)

**Build Requirements:**
- Unix-like system (Linux, FreeBSD, OpenBSD, macOS)
- C compiler: `clang-17` or `gcc-10` (or newer)
- `make` utility
- **Important**: Does NOT require K to bootstrap (self-hosting not required)

**Build Instructions:**
```bash
# Clone the repository
git clone https://codeberg.org/ngn/k.git
cd k

# Build with clang (recommended)
make CC=clang-17

# OR build with gcc
make CC=gcc-10

# Run with readline support
rlfe -h ~/.k_history ./k repl.k

# Or just run directly
./k repl.k
```

**Additional Build Targets:**
- `make libk.so` - Build shared library for embedding
- `make libk.a` - Build static library
- `make w` - Build WebAssembly version
- `make t` - Run all tests

### Windows

Unofficial Windows port available via cosmopolitan libc:
- https://github.com/traws0/ngnk-windows

## K Language Fundamentals

### Right-to-Left Evaluation

K has **no operator precedence**. Everything evaluates strictly right to left:

```k
2 * 2 + 3    / = 2 * (2 + 3) = 10, NOT 7
(2 * 2) + 3  / = 7 (use parens for different order)
3 + 2 * 2    / = 7 (or reorder)
```

### Basic Syntax Elements

**Nouns** (Data):
- Numbers: `42`, `3.14`, `-12.5`
- Characters: `"a"` (single char)
- Strings: `"Hello, World!"` (char arrays)
- Symbols: `` `symbol``, `` `a`b`c`` (symbol list)
- Arrays: `(1;2;3)` or `1 2 3` (numeric stranding)

**Verbs** (Functions):
- Single-character primitives: `+ - * % ! & | < > = ~ , ^ # _ $ ? @ .`
- Can be monadic (1 arg) or dyadic (2 args)
- Same symbol has different meaning based on arity

**Adverbs** (Higher-order functions):
- Modify verbs to create new functions
- Examples: `'` (each), `/` (over/fold), `\` (scan)

### Example: Monadic vs Dyadic Verbs

```k
/ Dyadic (2 args)
1 2 3 + 4 5 6    / add: 5 7 9
10 - 3           / subtract: 7
2 * 5            / multiply: 10
10 % 2           / divide: 5

/ Monadic (1 arg)
+ (1 2;3 4)      / flip: (1 3;2 4)
- 5              / negate: -5
* 1 2 3          / first: 1
% 25             / sqrt: 5.0
```

### Conforming Operations

Operations "penetrate" to the deepest level of arrays automatically:

```k
1 + 2 3 4                        / 3 4 5
1 2 3 4 + (1;2 3;4;(5;6 7))     / (2;4 5;7;(9;10 11))
```

### Hello World

```k
/ Display with K formatting (echo)
"Hello, World!"

/ Print to stdout
`0:"Hello, World!"   / with newline
`1:"Hello!"          / without newline

/ Suppress output
"silent";
```

### Comments

```k
/ This is a comment
2 + 3  / inline comment
```

## Unique Features of ngn/k

### 1. I/O Verbs (K6 Standard)

Format: `digit:` for I/O operations

```k
`0: data   / write with newline
`1: data   / write without newline
0: loc     / read as list of strings
1: loc     / read as single string
```

### 2. Reserved Symbols

Special symbols for quick access to non-primitive features. Access via backtick in REPL: `` \` ``

### 3. Custom Infix Verbs

Define new verbs that work infix:

```k
(∇:): monad    / define monadic form
(∇): dyad      / define dyadic form
```

### 4. Built-in Documentation

Press `\` in the REPL for help:

```k
\      / help index
\+     / verb reference
\'     / adverb reference
\0     / types
\:     / I/O verbs
\`     / symbols
```

### 5. JSON Support

Built-in JSON parsing and generation:

```k
`j@ x    / serialize to JSON
`j? x    / parse JSON
```

### 6. WASM/Browser Support

ngn/k compiles to WebAssembly for browser execution, enabling:
- Interactive web-based K environments
- Graphics programming in the browser
- No server required

## Syntax Differences from K3/K4

### Compared to K3 (Kona)

- **Dialects**: K3 vs K6 - incompatible
- **Type system**: K6 has simpler, more consistent types
- **I/O**: K6 uses numeric I/O verbs (`0:`, `1:`), K3 uses different format
- **Adverbs**: K6 refined adverb semantics

### Compared to K4 (q/kdb+)

- **Target**: K6 is minimal/educational, K4 is commercial/database-focused
- **Libraries**: K4 has extensive database functions, K6 is bare-bones
- **Syntax**: K6 removes some K4 complexity
- **Temporals**: K4 has rich temporal types, K6 has none

### K6 Design Philosophy

ngn/k embraces:
- **Minimalism**: 23 primitive symbols only
- **Orthogonality**: Few primitives with consistent overloading
- **Performance**: Written for speed in compact C
- **Simplicity**: No backward compatibility burden

## Example Code

### Basic Array Operations

```k
/ Enumerate
!5           / 0 1 2 3 4

/ Where (indices of 1s)
&1 0 1 1 0   / 0 2 3

/ Group
="abracadabra"  / "abrcd"!(0 3 5 7 10;1 8;2 9;,4;,6)

/ Reshape
3 # 2        / 2 2 2
2 3 # !6     / (0 1 2;3 4 5)

/ Reverse
|"abc"       / "cba"

/ Unique
?"abacus"    / "abcus"
```

### Adverbs

```k
/ Each (')
- ' 1 2 3           / -1 -2 -3

/ Over (/) - fold/reduce
+ / 1 2 3 4         / 10 (sum)

/ Scan (\) - running fold
+ \ 1 2 3 4         / 1 3 6 10 (cumsum)

/ Each-right (/: or \:)
1 2 +/: 10 20       / (11 21;12 22)
```

### Fibonacci (Recursion)

```k
{$[x<2;x;+/o'x-1 2]}9   / 34
/ o is special symbol for recursion
```

## Learning Resources

### Official Documentation

- **Repository README**: https://codeberg.org/ngn/k/src/branch/master/readme.txt
- **In-REPL docs**: Type `\` in the interpreter
- **Ref card**: https://kparc.com/k.txt (K6/K7 reference)

### Tutorials

1. **"What about k?" Book** (Recommended)
   - URL: https://xpqz.github.io/kbook/
   - Jupyter book with interactive examples
   - All examples tested in ngn/k
   - Covers fundamentals through advanced topics

2. **razetime's ngn/k Tutorial**
   - GitHub: https://github.com/razetime/ngn-k-tutorial
   - Also available as website, PDF, EPUB
   - Beginner-friendly with exercises

3. **K Language Wiki**
   - Running K: https://wiki.k-language.dev/wiki/Running_K
   - ngn/k page: https://k.miraheze.org/wiki/Ngn/k

4. **K Tutorial Gist**
   - https://gist.github.com/razetime/f6713f488bc26a3b618e85ba0f8069de

### Editor Support

- **Vim**: Included in repo at `./vim-k`
- **Emacs**: https://github.com/gitonthescene/ngnk-mode
- **CodeMirror**: https://github.com/SirBogman/codemirror-lang-k

### Community & Examples

- **Code Golf**: https://code.golf/rankings/holes/all/k/bytes
- **Advent of Code Solutions**: https://k.miraheze.org/wiki/Advent_of_Code
- **Library Collection**: https://github.com/gitonthescene/ngnk-libs
- **Snippet Database**: https://github.com/secwang/ngnkcart (searchable)
- **Matrix Chat**: https://matrix.to/#/#ngnk:matrix.org

### Advanced

- **Embedding Example**: https://codeberg.org/suhr/kes
- **Rust Bindings**: https://crates.io/crates/ngnk
- **KPL (APL-like extensions)**: https://codeberg.org/CptJimKirk/kpl

## Assessment

### Strengths

1. **Accessibility**
   - Browser-based REPL requires zero installation
   - Clean, simple C codebase for learning internals
   - No bootstrapping required (unlike some K implementations)

2. **Pedagogical Value**
   - Excellent for learning K fundamentals
   - Transfers to other K dialects
   - Clear, well-documented codebase

3. **Modern Tooling**
   - WASM support enables web apps
   - Active community despite frozen development
   - Good tutorial ecosystem

4. **Simplicity**
   - 23 primitives only
   - Minimal dependencies
   - Fast compile times

### Limitations

1. **No Active Development**
   - ngn/k frozen since May 2022, unsupported since Jan 2024
   - Fork (growler/k) is actively maintained

2. **No Commercial Support**
   - Educational/hobbyist use only
   - For production: use Shakti (k9) or kdb+ (k4)

3. **Missing Features**
   - No temporal types
   - No database integration (unlike kdb+)
   - Limited "batteries included"

4. **Learning Curve**
   - Array thinking paradigm shift for newcomers
   - Terse syntax initially cryptic
   - Limited error messages (by design)

### Comparison to Alternatives

| Feature | ngn/k | oK | Kona | kdb+/q |
|---------|-------|-----|------|--------|
| Dialect | K6 | K5/6 | K3 | K4 |
| License | AGPL | MIT | ISC | Proprietary |
| Language | C | JavaScript | C | C |
| Browser | Yes (WASM) | Yes (native) | No | No |
| Database | No | No | No | Yes (kdb+) |
| Active | Fork | Yes | Yes | Yes |
| Cost | Free | Free | Free | $$$$ |

### Recommended Use Cases

**Best for:**
- Learning K fundamentals
- Code golf / programming challenges
- Educational projects
- Prototyping array algorithms
- Web-based K experiments

**Not ideal for:**
- Production systems (use Shakti or kdb+)
- Time-series databases (use kdb+)
- Need for commercial support
- Need for temporal types

## Conclusion

ngn/k is an excellent entry point into the K language family. Its browser-based WASM implementation removes installation barriers, while the clean C codebase offers transparency for those interested in language implementation. Though development is frozen, the active fork (growler/k) continues maintenance, and the strong tutorial ecosystem makes it viable for learning.

For hobbyists and learners, ngn/k provides the purest K6 experience. For production use, consider Shakti (k9) for modern K or kdb+ (k4) for database-heavy workloads.

**tl;dr**: ngn/k is the best open-source K for learning, with zero-install browser REPL, excellent docs, and clean minimalist design. Fork actively maintained. Not for production, but perfect for education and experimentation.

---

## Sources

- [ngn/k Codeberg Repository](https://codeberg.org/ngn/k)
- [ngn/k Online Interpreter](https://ngn.codeberg.page/k)
- [What about k? Book](https://xpqz.github.io/kbook/Introduction.html)
- [K Language Wiki - Running K](https://wiki.k-language.dev/wiki/Running_K)
- [K Language Wiki - ngn/k](https://k.miraheze.org/wiki/Ngn/k)
- [APL Wiki - ngn/k](https://aplwiki.com/wiki/Ngn/k)
- [razetime's ngn/k Tutorial](https://github.com/razetime/ngn-k-tutorial)
- [Hacker News Discussion](https://news.ycombinator.com/item?id=31361023)
