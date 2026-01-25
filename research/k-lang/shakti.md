# Shakti (k9) Research

Research conducted: 2026-01-24

## Overview

Shakti (k9) is the latest evolution of the K programming language family, developed by Arthur Whitney and the Shakti team. K9 represents a continuation of Whitney's work on array programming languages, following his earlier work at Kx Systems on k4/kdb+.

K is a family of concise, fast vector-oriented programming languages designed for data analysis and manipulation. The language has gone through multiple generations (K1, K2, K3, K4, K5, K6, K7, K9 - with K8 skipped), with each generation often starting from scratch rather than maintaining backward compatibility.

## Availability Assessment

### Free/Trial Access

**Standard Version:**
- Available for download from shakti.com
- Supported platforms: macOS and Linux
- No dependencies required - single binary
- Free non-commercial evaluation license available
- Installation methods:
  - Direct download from shakti.com
  - Via npm: `npm i @kparc/k -g`
  - Via Anaconda: anaconda.org/shaktidb/shakti

**Enterprise Version:**
- Also available from Shakti
- Contains additional features beyond standard version
- Licensing terms not publicly documented in detail
- Contact required: f@shakti.com for enterprise inquiries

**Comparison to kdb+:**
Unlike kdb+ from Kx Systems (which is "tethered" with telemetry and requires internet connection), k9's licensing approach appears more flexible, though specific terms are not extensively documented online.

### Current Status (2026)

- K9 is under active development
- Tutorial documentation based on build 2023.03.09
- Syntax changes and improvements expected as development continues
- Moving target for production use
- More community involvement compared to earlier K versions

## K9 Features vs Older K Versions

### Evolution from K4

**K4 (kdb+ generation):**
- Most significant step from language perspective
- Generalized dictionaries to allow arbitrary keys
- Extended many primitives to apply to dictionaries
- Bundled with Q language (English-like syntax wrapper)
- "Undocumented" - Kx discourages direct K usage
- Commercial product with very expensive licensing
- Tethered with telemetry requirements

**K9 (Shakti):**
- Continuous simplification from k6→k7→k9
- Arthur starts from scratch each generation
- Deliberately sacrifices backward compatibility for better design
- Simpler, cleaner implementation
- More accessible to community
- Two-tier licensing (standard/enterprise)

### Core Language Characteristics

**Syntax Philosophy:**
- Uses symbols over words (e.g., `?` for distinct vs `distinct()`)
- Concise, mathematical notation style
- Right-to-left evaluation
- No arithmetic operator precedence
- Overloaded operators based on argument count (monadic/dyadic)

**Unusual Syntax Rules:**
- `:` for assignment (not `=`)
- `%` for division (not `/`)
- No automatic order of operations
- Lists and functions treated similarly

**Grammar Model:**
- Nouns (data)
- Verbs (functions)
- Adverbs (function modifiers)

### Performance Capabilities

K9 demonstrates exceptional speed for data analysis:

**Example Performance (100M row database, 3 tables):**
- Read from disk + compute: ~884ms
- In-memory computation: ~217ms
- Single-threaded, vector-optimized operations

**Design Goals:**
- Fast data analysis
- Concise syntax
- Small memory footprint
- Fast deployment
- Distributed elastic workloads

## Integrated Database Capabilities

### Built-in Database Features

K9 includes integrated database functionality similar to kdb+:

**Data Operations:**
- `select` syntax for queries: `select s:avg a-b from table`
- In-memory columnar operations
- Time-series optimizations
- Native CSV import/export
- Binary serialization (enterprise version has `2:` feature for fast disk I/O)

**Enterprise Version Additions:**
- Advanced I/O operations (`2:` for binary data persistence)
- HTTP operations (`4:` for get requests)
- FFI (Foreign Function Interface) (`5:`)
- Additional system capabilities

**Standard Version:**
- CSV I/O (`1:` for char/stdout)
- Core database operations
- In-memory data structures
- Basic serialization

### kSQL Integration

K9 includes SQL-like query capabilities integrated into the language:
- `select ... from ... by ...` syntax
- Aggregation functions: count, first, last, min, max, sum, avg, var, dev
- Grouped operations with `by` clause
- Seamlessly integrated with K syntax

## Documentation and Learning Resources

### Official Resources

1. **Shakti.com** - Official website (minimal content, mostly just "k")
2. **Reference Card** - Traditional Arthur Whitney style ultra-terse documentation
3. **Help System** - Built into REPL with `\` commands
4. **Tutorial Site** - estradajke.github.io/k9-simples/k9/
5. **Learn-K.com** - Installation and getting started guide

### Community Documentation

**Primary Tutorial:**
- [Shakti (k9) tutorial](https://estradajke.github.io/k9-simples/k9/index.html) by John Estrada
- Build: 2023.03.09
- Comprehensive coverage of syntax, features, examples
- PDF version available
- GitHub repository: estradajke/k9-simples

**Other Learning Resources:**
- [What about k?](https://xpqz.github.io/kbook/Introduction.html) - General K introduction using ngn/k (k6)
- [K Language Wiki](https://wiki.k-language.dev/wiki/History) - History and version information
- [APL Wiki K page](https://aplwiki.com/wiki/K) - Context within array language family

### Installation

**Basic Setup:**
```bash
# Download binary from shakti.com
chmod +x k

# Recommended: Install rlwrap for command history
rlwrap k

# Or via npm
npm i @kparc/k -g
```

**Environment Setup:**
```bash
# Add to .bash_profile or .zshrc
alias k='export KHOME=/usr/local/bin; rlwrap -r $KHOME/k'
```

## Practical Usability Notes

### Strengths

1. **Performance**: Exceptionally fast for data analysis tasks
2. **Conciseness**: Very terse code, high information density
3. **Integrated**: Database and language unified
4. **Accessible**: Free download, no tethering
5. **Lightweight**: Single binary, no dependencies
6. **REPL-Driven**: Interactive development workflow

### Challenges

1. **Unstable**: Still under active development, syntax changes expected
2. **Documentation**: Minimal official docs, community-driven tutorials
3. **Learning Curve**: Steep for those unfamiliar with array languages
4. **Backward Incompatibility**: Code won't necessarily work across versions
5. **Limited Ecosystem**: Few libraries, minimal third-party tools
6. **Enterprise Features**: Unclear pricing and licensing for advanced features
7. **Mythology**: Deliberately terse documentation creates barrier to entry

### Best For

- Data analysis and manipulation
- Time-series processing
- Financial applications
- Rapid prototyping
- Learning array programming paradigms
- Users coming from APL/J background

### Not Ideal For

- Production systems requiring stability
- Teams needing extensive documentation
- Projects requiring backward compatibility
- General-purpose application development
- Newcomers to programming

## Comparison Summary

| Feature | K4 (kdb+) | K9 (Shakti) |
|---------|-----------|-------------|
| **Vendor** | Kx Systems | Shakti |
| **Status** | Mature, stable | Active development |
| **License** | Very expensive commercial | Free standard + enterprise |
| **Tethering** | Yes, requires internet | No |
| **Documentation** | Extensive for Q, minimal for K | Minimal, community tutorials |
| **Stability** | Production-ready | Syntax changes expected |
| **Community** | Financial industry focused | More open, growing |
| **Ecosystem** | kdb+ database, Q language | Integrated database |
| **Use Case** | Enterprise finance | Analysis, research, experimentation |

## Licensing and Accessibility

### What We Know

- Standard version freely downloadable
- Non-commercial evaluation license mentioned
- Enterprise version exists with additional features
- Contact email: f@shakti.com for inquiries

### What's Unclear

- Specific license terms and restrictions
- Enterprise version pricing
- Commercial use terms for standard version
- Support and maintenance policies
- Long-term stability guarantees

### Recommendations

**For Exploration/Learning:**
K9 standard version is readily accessible and suitable for:
- Learning array programming
- Experimenting with vector operations
- Personal data analysis projects
- Academic research

**For Production Use:**
Exercise caution due to:
- Ongoing syntax changes
- Limited documentation
- Unclear enterprise licensing
- Small community
- Recommend contacting Shakti directly for enterprise inquiries

**For Alternative:**
Consider:
- ngn/k (open source k6)
- oK (open source k5/6)
- kdb+ (if budget allows and stability required)
- APL or J for similar paradigms with more stability

## Historical Context

**Arthur Whitney's Journey:**
1. Early work on APL variant A+
2. K1-K4 at Kx Systems with kdb+
3. K5-K6 developed but not released as products
4. Left Kx Systems in 2018
5. Founded Shakti, developing K7 and K9
6. Continues philosophy of starting from scratch each generation

**Philosophy:**
Whitney values:
- Speed over compatibility
- Conciseness over verbosity
- Mathematical elegance over accessibility
- Continuous improvement over stability

## Sources

- [Shakti (k9) tutorial](https://estradajke.github.io/k9-simples/k9/index.html)
- [Introduction — What about k?](https://xpqz.github.io/kbook/Introduction.html)
- [K - APL Wiki](https://aplwiki.com/wiki/K)
- [Install - K documentation](http://learn-k.com/start/)
- [History - The K Language Wiki](https://wiki.k-language.dev/wiki/History)
- [K (programming language) - Wikipedia](https://en.wikipedia.org/wiki/K_(programming_language))
- [Shakti, the new data platform from Arthur Whitney | Hacker News](https://news.ycombinator.com/item?id=21677540)
- [Introduction (Shakti k9 tutorial)](https://estradajke.github.io/k9-simples/k9/Introduction.html)
- [shakti.com](https://shakti.com/)
- [Shakti on X](https://x.com/shaktidb)
- [GitHub - estradajke/k9-simples](https://github.com/estradajke/k9-simples)
- Various Hacker News discussions on K and Shakti
