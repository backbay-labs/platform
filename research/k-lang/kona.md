# Kona: Open-Source K3 Implementation

Research compiled: 2026-01-24

## Overview

Kona is the open-source implementation of the K3 programming language, originally designed by Arthur Whitney. K is described as a "synthesis of APL and LISP" - combining APL's array processing power with a LISP-like fundamental data construct (lists rather than multi-dimensional arrays) and ASCII-based syntax.

**Key Facts:**
- **License:** ISC (permissive open-source)
- **Repository:** https://github.com/kevinlawler/kona
- **Language:** Written in C (96.6%)
- **Target:** K3 (Kx Systems' older version, discontinued ~20 years ago)
- **Status:** Mature, actively maintained with 1.4k stars on GitHub
- **Latest commit:** June 2023 (bug fix for memory leak)

### What is K?

K is a vector-oriented programming language emphasizing:
- Extreme conciseness and terseness
- High performance (optimized for speed)
- ASCII-based syntax (no special keyboard needed like APL)
- Vector/list processing
- Minimal core language with few built-ins

From the Kona README:
> K is a synthesis of APL and LISP. Although many of the capabilities come from APL, the fundamental data construct is quite different. In APL the construct is a multi-dimensional matrix-like array, where the dimension of the array can range from 0 to some maximum (often 9). In k, like LISP, the fundamental data construct is a list.

## Build Requirements and Installation

### Supported Platforms
- **Linux** (primary)
- **macOS** (via Homebrew or from source)
- **BSD** (FreeBSD, OpenBSD)
- **Windows** (via MinGW-w64 + MSYS/MSYS2)
- **Cygwin**
- **Android** (special build flag required)

### Installation Methods

#### macOS (Homebrew)
```bash
brew install kona
```

#### From Source (macOS/Linux/BSD/Cygwin)
```bash
git clone https://github.com/kevinlawler/kona.git
cd kona
make          # gmake on BSD
./k           # Start REPL
./k_test      # Run test suite
```

#### Android
```bash
make OS=android
```

#### Windows
Requires:
- MinGW-w64 (Mingw-builds project package)
- MSYS or MSYS2 for bash

Build process is similar to Unix platforms. Can run from MSYS shell with `./k` or native Windows cmd with just `k`.

Pre-built Windows executables are available in the [releases section](https://github.com/kevinlawler/kona/releases).

### Input Issues
If you experience problems with command-line input (visible arrow keys, etc.), use the `rlwrap` utility:
```bash
rlwrap ./k
```

## Language Features Supported

### Data Types
- Integers
- Floats
- Characters/Strings
- Symbols
- Lists (fundamental construct)
- Dictionaries
- Functions

### Core Verbs (Built-in Functions)
Verbs have both monadic (one argument) and dyadic (two arguments) forms:

| Verb | Monadic | Dyadic |
|------|---------|--------|
| `+` | flip | plus |
| `-` | negate | minus |
| `*` | first | times |
| `%` | sqrt/reciprocal | divide |
| `!` | enumerate | rotate/mod/dict |
| `&` | where | min/and |
| `|` | reverse | max/or |
| `<` | grade up (ascending sort indices) | less than |
| `>` | grade down (descending sort indices) | greater than |
| `=` | group | equals |
| `~` | not | match |
| `,` | enlist | join/concat |
| `^` | null | fill/without |
| `#` | count/length | take/reshape |
| `_` | floor | drop/cut |
| `$` | string (format) | cast/pad |
| `?` | unique | find/roll/deal |
| `@` | type | at index/apply |
| `.` | eval | apply (n-adic) |

### Adverbs (Higher-Order Operations)
- `/` - over (reduce/fold)
- `\` - scan (running accumulation)
- `'` - each (map)
- `/:` - each right
- `\:` - each left
- `':` - each pair

### Control Flow
- `$[cond;true;false;...]` - conditional (cond)
- `if[cond;exp1;exp2;...]` - if statement
- `while[cond;exp1;exp2;...]` - while loop
- `do[n;exp1;exp2;...]` - do n times
- `:` - return

### I/O Verbs
- `0:` - read/write text files, stdin/stdout
- `1:` - read/write binary files (mmapped)
- `2:` - read binary (copied), DLL calls
- `3:` - open/close handles, async send
- `4:` - type info, sync send
- `5:` - print representation, append binary
- `6:` - raw byte string I/O

### Reserved Functions (with underscore prefix)
Math: `_sin`, `_cos`, `_tan`, `_asin`, `_acos`, `_atan`, `_sinh`, `_cosh`, `_tanh`, `_exp`, `_log`, `_sqrt`, `_sqr`, `_abs`

Utilities: `_draw` (random), `_bin` (binary search), `_vs`/`_sv` (vector/scalar conversion), `_jd`/`_dj` (Julian dates), `_ic`/`_ci` (int/char conversion), `_inv` (matrix inverse), `_dot`, `_mul` (matrix ops)

## Example Code

### Basic Vector Operations
```k
!10                    / enumerate: 0 1 2 3 4 5 6 7 8 9
|!10                   / reverse: 9 8 7 6 5 4 3 2 1 0
2*!10                  / multiply: 0 2 4 6 8 10 12 14 16 18
+/!10                  / sum (reduce with +): 45
+\!10                  / running sum (scan): 0 1 3 6 10 15 21 28 36 45
```

### Random Numbers
```k
10 _draw 100           / 10 random numbers < 100
-5 _draw 100           / 5 distinct random numbers < 100 (deal)
```

### String Operations
```k
"abc",:"d"             / append: "abcd"
|"abc"                 / reverse: "cba"
#"abc"                 / count: 3
"abracadabra"?"bra"    / find: 1
```

### Group and Count
```k
="abracadabra"         / group by value
/ `a`b`r`c`d!(0 3 5 7 10;1 8;2 9;,4;,6)
```

### Fibonacci (multiple implementations)
```k
fib1:{(x(|+\)\1 1)[;1]}       / using scan
fib2:{x{x,+/-2#x}/!2}         / using over
fib_rec:{:[x<2;1;_f[x-1]+_f[x-2]]}  / recursive with self-reference
```

### Sorting and Grading
```k
<"abacus"              / grade up (ascending indices): 0 2 1 3 5 4
>"abacus"              / grade down (descending indices): 4 5 3 1 0 2
s:"abacus"
s[<s]                  / sort ascending: "aabcsu"
```

### Prime Numbers
```k
/ Sieve of Eratosthenes
primes:{:[x<4;,2;r,1_&~|/x#'~!:'r:_f[_ _ceil _sqrt x]]}

/ Check if prime
isprime:{(x>1)&&/x!'2_!1+_sqrt x}
```

### Project Euler Examples
```k
/ Problem 1: Sum multiples of 3 or 5 below 1000
+/&~&/(!1000)!/:3 5

/ Problem 6: Difference of sum of squares
_(_sqr+/a)-+/a*a:1+!100
```

## Kona vs Commercial K Versions

### Version History Context
- **K1** - UBS exclusive, 5-year license (not available)
- **K2** - Early Kx commercial version (discontinued)
- **K3** - Used by Kx's older KDB database with KSQL (discontinued ~20 years ago)
  - **Kona targets K3**
- **K4** - Current Kx version, used internally by Q/KDB+ (proprietary, undocumented)
- **K5/K6** - Open source variants (ngn/k, oK)
- **K9** - Shakti's latest (commercial, in development)

### What Kona Implements
Kona is a **reimplementation of K3** (also called K3.2), which:
- Is no longer commercially available from Kx
- Predates Q (Kx's current language)
- Predates KDB+ (Kx's current database)
- Has slightly different syntax/semantics than K4/Q

### Key Limitations vs Commercial K

**Documentation:**
- Kona has community-driven documentation (wiki, tutorials)
- Commercial K has minimal "ref-card" style docs
- Q (built on K4) has excellent documentation from Kx

**Features Not in Kona:**
- Database features (KDB+/KSQL) - not part of core K3
- Network/IPC features may be limited
- Performance optimizations from 20+ years of commercial development
- Some K4-specific enhancements
- Q language compatibility (Q is built on K4, not K3)

**Advantages of Kona:**
- Free and open source (ISC license)
- No telemetry or internet connection required
- Can inspect/modify source code
- Community-maintained
- No licensing costs
- Runs on more platforms (Android, etc.)

**Compatibility:**
- Code written for K3 should mostly work in Kona
- K4/Q code may not work without modification
- K6 implementations (ngn/k, oK) are somewhat compatible but different generation

## Community and Resources

### Official Resources
- **GitHub:** https://github.com/kevinlawler/kona
- **Mailing Lists:**
  - kona-user: https://groups.google.com/forum/#!forum/kona-user
  - kona-dev: https://groups.google.com/forum/#!forum/kona-dev
- **Wiki:** https://github.com/kevinlawler/kona/wiki

### Tutorials and Learning
- [K Screencast 01 - Introducing Kona](http://www.youtube.com/watch?v=bmiq47E5N-w)
- [K 99: Ninety-Nine K Problems](https://github.com/kevinlawler/kona/wiki/K-99:-Ninety-Nine-K-Problems)
- [Tutorial](https://github.com/kevinlawler/kona/wiki/Tutorial)
- [Project Euler Code Golf](https://github.com/kevinlawler/kona/wiki/Project-Euler-Code-Golf)
- [Idioms](https://github.com/kevinlawler/kona/wiki/Idioms)
- [hakank's K/Kona Page](http://www.hakank.org/k/) - extensive code examples

### Historical K Resources
- [K Reference Card (K2)](http://www.kx.com/technical/contribs/mikep/ReferenceCard.PDF)
- [K User Manual (K2)](http://web.archive.org/web/20041022042401/http://www.kx.com/technical/documents/kusrlite.pdf)
- [K Reference Manual (K2)](http://web.archive.org/web/20050504070651/http://www.kx.com/technical/documents/kreflite.pdf)
- [Whitney on K](http://archive.vector.org.uk/art10010830)
- [Remarks on Style](http://nsl.com/papers/style.pdf) by Stevan Apter

### Other K Implementations
- **kona** (K3) - This project
- **Q/KDB+** (K4-based) - Commercial from Kx, free 32-bit version available
- **ngn/k** (K6) - Open source: https://codeberg.org/ngn/k
- **oK** (K5/6) - Open source by John Earnest: http://johnearnest.github.io/ok/
- **ktye/k** - Open source with database extensions: https://ktye.github.io/
- **Shakti** (K9) - Commercial, in development: https://shakti.com/

## Pros and Cons Assessment

### Pros
1. **Truly Open Source** - ISC license, fork-friendly
2. **No Cost** - Free for all uses (commercial, personal, educational)
3. **Educational Value** - Learn K without commercial licenses
4. **Platform Support** - More platforms than commercial K (Android, etc.)
5. **Mature Codebase** - 10+ years of development, stable
6. **Active Community** - Wiki, forums, regular contributions
7. **Performance** - Fast for an interpreter (though not as fast as commercial K4)
8. **Small Footprint** - Minimal dependencies, builds to small binary
9. **Readable Source** - Can study implementation (though in terse C)
10. **No Vendor Lock-in** - Community-driven evolution

### Cons
1. **K3 is Old** - Targets 20-year-old language version
2. **Limited Documentation** - Better than commercial K, but still sparse
3. **Steep Learning Curve** - K's terseness is challenging for beginners
4. **No Database** - Lacks KDB+ equivalent
5. **Performance Gap** - Slower than commercial K4/KDB+
6. **Smaller Ecosystem** - Fewer libraries/tools than Q/KDB+
7. **Breaking Changes** - K versions are incompatible (K3 != K4 != K6)
8. **Niche Language** - Small job market compared to mainstream languages
9. **Input Quirks** - May need `rlwrap` for usable REPL
10. **Development Pace** - Slower than commercial alternatives

### Best Use Cases
- **Learning K** - Understanding array/vector programming concepts
- **Data Exploration** - Quick analysis and transformation
- **Algorithm Prototyping** - Rapid iteration on data algorithms
- **Code Golf** - Extremely concise solutions
- **Embedded Systems** - Small binary, minimal dependencies
- **Research** - Experimenting with array language design

### Not Ideal For
- **Production Trading Systems** - Use commercial KDB+ instead
- **Team Projects** - Readability concerns, small talent pool
- **Database Applications** - No built-in database (use Q/KDB+ or add external DB)
- **Mainstream Software Development** - Better options exist
- **Mission-Critical Finance** - Requires commercial support

## Unique Cultural Notes

### The Arthur Whitney Style
Kona's C code deliberately replicates Arthur Whitney's extremely terse coding style. Example from the buddy allocator:
- Whitney's version: 11 lines
- Traditional documented C: ~750 lines

This philosophy extends to K itself - extreme brevity is valued.

### The "Ref Card" Tradition
K dialects are traditionally "documented" via minimal reference cards listing built-ins with zero context. This is both a feature (forces hands-on learning) and a barrier (intimidating to newcomers).

Kona actually has better documentation than commercial K thanks to community wiki contributions.

### Right-to-Left Evaluation
Unlike most languages, K evaluates right-to-left:
```k
2+3*4    / = (2+(3*4)) = 14, NOT ((2+3)*4) = 20
```
This takes getting used to but enables very concise expressions.

### Single-Letter Variables
Idiomatic K uses single-letter variables (`x`, `y`, `z` for arguments, etc.). Longer names are seen as inexperienced. However, for learning, longer names are perfectly fine.

## Summary Recommendation

**Use Kona if you:**
- Want to learn K/array programming without licensing costs
- Need a free, open-source vector language
- Are exploring array language design
- Want to solve Project Euler problems tersely
- Need a minimal, embeddable interpreter
- Are intellectually curious about alternative programming paradigms

**Use Commercial K/Q/KDB+ if you:**
- Need production-grade performance for financial data
- Require database functionality
- Want commercial support
- Are building trading/analytics systems
- Can afford the licensing ($$$)

**Consider ngn/k or oK if you:**
- Want a more modern K variant (K6)
- Prefer active development
- Don't need K3 compatibility
- Want browser-based REPL options

Kona is an excellent starting point for learning K without financial barriers, but be aware you're learning a 20-year-old dialect. The concepts transfer to other K variants, but syntax details may differ.

---

## Quick Start Example

```bash
# Install
git clone https://github.com/kevinlawler/kona.git
cd kona
make
./k

# Try these expressions:
!10              / 0 1 2 3 4 5 6 7 8 9
+/!10            / 45 (sum)
avg:{(+/x)%#x}   / define average function
avg !10          / 4.5
\                / help
\\               / exit
```

## Sources

- [Kona GitHub Repository](https://github.com/kevinlawler/kona)
- [Kona Wiki](https://github.com/kevinlawler/kona/wiki)
- [hakank's K/Kona Page](http://www.hakank.org/k/)
- [What about k? - Introduction](https://xpqz.github.io/kbook/Introduction.html)
- [K Programming Language Wikipedia](https://en.wikipedia.org/wiki/K_(programming_language))
- [Vector Journal Articles](http://archive.vector.org.uk/)
