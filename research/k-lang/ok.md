# oK - JavaScript K5/K6 Interpreter

## Overview

oK is an open-source interpreter for the K programming language, specifically targeting K5 (and evolving K6) implementations. Created by John Earnest, it is written entirely in JavaScript and designed as a "toy interpreter" that prioritizes simplicity and educational value over raw performance.

**Key Characteristics:**
- Implementation language: JavaScript
- Target: K5/K6 dialect
- License: MIT
- Repository: https://github.com/JohnEarnest/ok
- Stars: 619+ (active community)

**Philosophy:**
oK does not intend to be particularly fast or suitable for practical production use beyond learning. Instead, it emphasizes simplicity of implementation and accessibility. JavaScript was chosen as the implementation language because it is familiar to many programmers and has first-class functions.

## Running oK

### Browser-Based REPL (Recommended)

The easiest way to run oK is through the browser-based REPL:

**URL:** http://johnearnest.github.io/ok/index.html

Features:
- No installation required
- Interactive console with multiline support
- Built-in scratchpad editor with localStorage persistence
- Code sharing via URL parameters
- HTTP/HTTPS requests for loading external code
- JSON parsing capabilities

**Special REPL Commands:**
```
\\              Cancel multiline expression
\e              Toggle scratchpad editor pane
\r              Run editor contents (or shift+enter in editor)
\c              Clear output log
\t <expr>       Time execution of expression
\f              List all defined functions
\v              List all defined variables
\u <expr>       Generate shareable code URL
```

**Example Session:**
```k
  +/4 5 6
15

  mean:{(+/x)%#x}
{[x](+/x)%#x}

  mean 4 7 18
9.666667
```

### Node.js Command Line

oK can run via Node.js for server-side or scripting use.

**Installation:**
```bash
git clone https://github.com/JohnEarnest/ok.git
cd ok
node repl.js
```

**Run a K script:**
```bash
node repl.js examples/hangman.k
```

**Interactive REPL:**
```bash
node repl.js
# oK v0.1
#
#   +/4 5 6
# 15
```

**Note:** The Node.js REPL is more limited than the browser version and requires Node v0.11.14+ for proper stdin blocking reads.

**Run tests:**
```bash
node test.js
```

**npm package:**
```json
{
  "name": "ok",
  "version": "0.0.0",
  "license": "MIT",
  "description": "An open-source interpreter for the K5 programming language",
  "scripts": { "start": "node repl.js" },
  "main": "oK.js"
}
```

### Mobile Version

For mobile devices (phones/tablets): http://johnearnest.github.io/ok/mobile.html

**Features:**
- Adaptive keyboard (QWERTY horizontal, calculator-style vertical)
- Built-in graphing: `pl` (plot line) and `ps` (plot scatter)
- Touch-friendly interface
- Tap output history to copy to edit buffer
- Local storage integration
- Custom user menus via `6:` verb

**Mobile-Specific Functionality:**

**Plotting:**
```k
pl[!10; {x*x}]           / Plot y=x² from x=0 to 9
ps[!20; {?1.0}]          / Scatter plot of random points
```

**Local Storage:**
```k
"mydata" 0: "saved text"  / Write to browser localStorage
0:"mydata"                / Read from localStorage
```

**Custom Menus:**
```k
"simple" 6: ("foo";`bar;`baz)                      / Button menu
"my menu" 6: `a`b!({`0:"pressed A";0};{`0:x;0})   / Callback menu
```

**Async HTTP:**
```k
`v 1: "http://example.com/data.json"  / Async GET into variable v
"http://example.com/save" 2: "data"   / Async POST
```

**Boot Scripts:**
- Store K code in localStorage variable `boot` to auto-execute on startup
- Store dictionary in localStorage variable `env` to replace default environment
- Set either to `()` to disable

## K5/K6 Syntax Features

### Data Types

**Atomic Types:**
- **Numbers:** `123`, `-45`, `3.14`, `0N` (null)
- **Characters:** `"a"`, escaped: `"\n"`, `"\t"`, `"\""`, `"\\"`
- **Symbols:** `` `foo``, `` `a.b.c``, `` ` `` (empty symbol)

**Lists:**
- **Numbers:** `2 78 3` (space-separated)
- **Symbols:** `` `bread`apples`soap`` (no spaces needed)
- **Booleans:** `10010b` (no spaces)
- **Bytes/Hex:** `0x414243` → "ABC", `0x6a` → "j"
- **Strings:** `"Hello, world!"`
- **Mixed:** `(1 2 3;"food";`b)`

**Dictionaries:**
```k
[a:34; b:"feed me"]
`a`b!3 4
```

**Functions:**
```k
{x*x}                          / Implicit argument x (monadic)
{x+y}                          / Implicit x,y (dyadic)
{x*2+y}                        / Implicit x,y,z (triadic)
{[apple;square] apple*2+square}  / Explicit arguments

/ Special variables:
/   x, y, z - implicit arguments
/   o - reference to current function (for recursion)
```

### Verbs (19 Primitives)

Each verb has monadic (one argument) and dyadic (two argument) forms:

| Verb | Monadic | Dyadic |
|------|---------|--------|
| `+` | flip (transpose) | plus |
| `-` | negate | minus |
| `*` | first | times |
| `%` | sqrt | divide |
| `!` | int (range), odometer, keys | mod, map |
| `&` | where | min/and |
| `\|` | reverse | max/or |
| `<` | asc (grade up) | less than |
| `>` | desc (grade down) | greater than |
| `=` | group, identity matrix | equal |
| `~` | not | match |
| `,` | enlist | concat |
| `^` | null check | except, fill |
| `#` | count | take, reshape, filter |
| `_` | floor, lowercase | drop, cut, filter-out |
| `$` | string, cond (3+ args) | pad, cast |
| `?` | distinct, random | find, random from |
| `@` | type | at (index) |
| `.` | value, eval | dot-apply |

**Examples:**
```k
  +/4 5 6              / Sum (plus over)
15

  +(1 2;3 4)          / Flip (transpose)
(1 3
 2 4)

  !5                  / Range
0 1 2 3 4

  3#"ABCDE"           / Take
"ABC"

  3 2#!6              / Reshape to 3x2 matrix
(0 1
 2 3
 4 5)

  "ABC"?"ABXCB"       / Find indices
0 1 0N 2 1

  @`foo               / Type of symbol
-11
```

### Adverbs (6 Primitives)

Adverbs modify verbs to create new operations:

| Adverb | Name | Description |
|--------|------|-------------|
| `'` | each | Apply to each element |
| `':` | eachprior, stencil, window | Apply with previous element or sliding window |
| `/:` | eachright | Right argument each |
| `\:` | eachleft | Left argument each |
| `/` | over (fold) | Reduce from left, fixedpoint, for, while |
| `\` | scan | Like over but accumulate intermediate results |

**Examples:**
```k
  {x*x}'1 2 3 4        / Each: square each element
1 4 9 16

  -':1 3 5 2 9         / Eachprior: deltas
1 2 2 -3 7

  1 2,/:3 4            / Eachright
(1 2 3
 1 2 4)

  +/4 5 6              / Over: sum
15

  +\4 5 6              / Scan: running sum
4 9 15

  3'4 8 9 10 22 3      / Window: sliding window of length 3
(4 8 9
 8 9 10
 9 10 22
 10 22 3)
```

### Special Forms

**Conditional (`cond`):**
```k
$[condition1; result1;
  condition2; result2;
  defaultResult]

/ Example:
{$[x<0; "negative"; x=0; "zero"; "positive"]}
```

**Error Trap:**
```k
.[function; arguments; :]  / Returns (0;result) or (1;errorMsg)

  .[1+;,1;:]
0 2

  .[1+;,`a;:]
(1; "number expected, found symbol.")
```

**Splice:**
```k
?[list; interval; replacement]

  ?[1 2 3; 1 1; 4]       / Insert 4 at position 1
1 4 2 3

  ?["test"; 1 3; "u"]    / Replace characters 1-3 with "u"
"tut"
```

### IO Verbs

**`0:` - File/HTTP/Console IO:**
```k
/ Browser: HTTP GET (returns (statusCode; responseText))
0:"https://example.com/data.txt"

/ Write to console (browser) or file (Node.js)
`0:"output text"
"filename.txt" 0: "data"

/ Node.js: read file or directory listing
0:"path/to/file.txt"
```

**`1:` - JSON IO:**
```k
/ Browser: Parse JSON from HTTP response
1:"http://api.example.com/data"

/ Mobile: Async HTTP GET
`resultVar 1: "http://example.com/data"
```

**`2:` - Mobile Async POST:**
```k
"http://example.com/save" 2: "data to send"
```

**`5:` - String Representation:**
```k
  5: 1 2 3
"1 2 3"

  5: {x+2*y}
"{[x;y]x+2*y}"
```

**`6:` - Mobile Custom Menus:**
```k
"menuTitle" 6: buttonList     / Simple button menu
"menuTitle" 6: buttonDict     / Callback menu
```

### Built-in Functions

Beyond primitive verbs, K includes named functions:

**Math:**
- `sin x`, `cos x` - Trigonometric functions
- `exp x` - Exponential (e^x)
- `log x` - Natural logarithm

**List Operations:**
- `prm x` - All permutations
- `x in y` - Membership test (left-atomic)

**Examples:**
```k
  sin 0 .5 3.141
0 0.4794 0.0006

  prm "AB"
("AB"; "BA")

  1 3 7 in 1 2 3 4 5
1 1 0
```

### Encode/Decode (Mixed Radix)

**`/` - Encode (base → decimal):**
```k
  2 2 2/1 0 1          / Binary to decimal
5

  16 16/11 3           / Hex to decimal
179

  365 24 60/7 4 37     / Mixed radix: days,hours,mins → minutes
10357
```

**`\` - Decode (decimal → base):**
```k
  2 2 2\5              / Decimal to binary
1 0 1

  16 16\179            / Decimal to hex
11 3

  365 24 60\10357      / Minutes → days,hours,mins
7 4 37
```

## Graphics and Visualization

### Mobile Plotting

The mobile version includes built-in plotting functions:

**`pl` - Plot Line:**
```k
pl[domain; range]

pl[!10; {x*x}]           / y = x² from 0 to 9
pl[10; {sin x}]          / Sine wave, 10 points
```

**`ps` - Plot Scatter:**
```k
ps[domain; range]

ps[!20; {?1.0}]          / Random scatter
```

Features:
- Automatic rescaling to fit data
- Domain can be list of numbers or count n (treated as `!n`)
- Range can be list of numbers or function f (treated as `f'domain`)

### iKe Graphics Environment

oK includes "iKe" - an interactive graphics environment available at:
- http://johnearnest.github.io/ok/ike/ike.html

**Features:**
- Canvas-based drawing
- Interactive programming environment
- Real-time visualization
- Suitable for creative coding and visual experiments

**Use cases:**
- N-body simulations
- Generative art
- Algorithm visualization
- Interactive demonstrations

## Web Integration Potential

### Embedding oK

**Include in Web Page:**
```html
<script src="oK.js"></script>
<script>
  var env = baseEnv();
  var result = run(parse("1+2+3"), env);
  console.log(format(result));  // "6"
</script>
```

**Key Functions:**
- `parse(sourceCode)` - Parse K source to AST
- `run(ast, environment)` - Execute K code
- `format(kValue)` - Pretty-print K value
- `baseEnv()` - Create default environment

### Architecture

oK's interpreter is structured around k-values (objects representing K datatypes):

**Core Components:**
1. **K-values:** Objects with `t` (type) and `v` (value) fields
2. **Primitive Verbs:** Functions operating on/returning k-values
3. **Primitive Adverbs:** Functions modifying verbs
4. **Interpreter:** Verb dispatch, conforming, evaluation
5. **Tokenizer:** Regular expression-based lexer
6. **Parser:** Recursive-descent with desugaring
7. **Prettyprinter:** AST → formatted source

**Type Magic Numbers:**
```
General lists:  0
Listy types:    positive numbers
Atomic types:   negative numbers
  -11: symbol
  -10: character
```

### Use Cases for Web Integration

**Data Analysis Dashboards:**
- Embed K expressions for real-time data transformations
- Compact query language for web analytics
- Client-side data processing without server round-trips

**Educational Tools:**
- Interactive array programming tutorials
- Visual algorithm demonstrations
- Code playground for K learning

**Creative Coding:**
- Generative art via canvas manipulation
- Live-coded visuals (similar to TidalCycles/Hydra)
- Compact notation for audio/visual patterns

**RESTful API Client:**
- Leverage HTTP verbs for API exploration
- JSON parsing with `1:` for data manipulation
- Compact data transformation pipeline

## Example Code

### Data Processing

```k
/ Filter even numbers
&~2!!10
1 3 5 7 9

/ Running average (window size 3)
{(+/x)%#x}'3'!10
1 2 3 4 5 6 7 8

/ Group by parity
=2!!10
0 1!0 2 4 6 8 9;1 3 5 7 9

/ Fibonacci (first 10)
10{x,+/-2#x}\1 1
```

### Text Processing

```k
/ Word count
#" "\\"the quick brown fox"
4

/ Reverse words
" "/|'" "\\"the quick brown fox"
"fox brown quick the"

/ Remove duplicates
?\"Mississippi"
"Misp"

/ Character frequency
=#"Mississippi"
"M":,0;"i":1 4 7 10;"s":2 3 5 6;"p":8 9
```

### Algorithmic

```k
/ Quicksort
qs:{$[2>#x;x;,/(o@x@&x<v),o@x@&x>=v:x@#x]}/

/ Prime sieve (Eratosthenes)
{x@&~|/x='/:x*\:2+!_sqrt *|x}2+!100

/ Collatz sequence
{x<100}{$[2!x;1+3*x;x%2]}\1
```

### Web Interaction (Browser)

```k
/ Fetch and parse JSON
data:1:"https://api.example.com/data"

/ Load external K code
.*|0:"https://gist.githubusercontent.com/.../raw/code.k"

/ Share code via URL
\u {x*x}'!10
/ Generates: http://johnearnest.github.io/ok/index.html?run=%20%7Bx*x%7D'!10
```

## Comparison to Other K Implementations

| Feature | oK | Kona | kdb+ |
|---------|-----|------|------|
| Language | JavaScript | C | C |
| Version | K5/K6 | K3/K4 | K4 |
| License | MIT | ISC | Commercial |
| Platform | Browser/Node | Linux/Mac/Win | Linux/Mac/Win |
| Performance | Toy | Production | High-performance |
| Graphics | Mobile plots, iKe | No | Limited |
| Purpose | Learning | Open-source K4 | Professional database |

**When to use oK:**
- Learning K programming concepts
- Browser-based K experiments
- Educational demonstrations
- Prototyping K algorithms
- Mobile K playground
- Web integration projects

**When NOT to use oK:**
- Production data processing
- Performance-critical applications
- Large dataset analysis
- Financial time-series (use kdb+)

## Resources

**Official:**
- GitHub: https://github.com/JohnEarnest/ok
- Browser REPL: http://johnearnest.github.io/ok/index.html
- Mobile: http://johnearnest.github.io/ok/mobile.html
- iKe Graphics: http://johnearnest.github.io/ok/ike/ike.html

**Documentation:**
- Manual: https://github.com/JohnEarnest/ok/blob/gh-pages/docs/Manual.md
- Programming Guide: https://github.com/JohnEarnest/ok/blob/gh-pages/docs/Programming.md
- K Reference Card: http://kparc.com/k.txt

**Community:**
- K Language Wiki: https://wiki.k-language.dev/
- "What about k?" (Tutorial): https://xpqz.github.io/kbook/Introduction.html

**Related:**
- Kona (K3/K4 open-source): https://github.com/kevinlawler/kona
- kdb+ (commercial K4): http://kx.com/
- ngn/k (K6 interpreter): https://codeberg.org/ngn/k

## Assessment for glia-fab Integration

### Strengths for Web Integration

1. **Pure JavaScript:** No compilation, runs anywhere JS runs
2. **Compact syntax:** Ideal for embedded DSL or query language
3. **First-class in browser:** Built for web from the ground up
4. **Array-oriented:** Natural fit for graphics/data visualization
5. **MIT licensed:** Can be freely integrated

### Potential Applications

**In-browser Data Processing:**
```javascript
// Integrate oK for data transformations
import { parse, run, baseEnv } from './oK.js';
const env = baseEnv();
const processData = (kExpr, data) => {
  env.bind('data', data);
  return run(parse(kExpr), env);
};
```

**Visual Programming:**
```javascript
// Use oK for generative patterns
const pattern = run(parse("10 10#100?2"), env);
// Render pattern to canvas
```

**Query Interface:**
```javascript
// K as query language for web analytics
const query = "avg each category group data";
const result = run(parse(query), dataEnv);
```

### Challenges

1. **Performance:** Not optimized, unsuitable for large datasets
2. **Documentation:** K is notoriously terse and difficult to learn
3. **Type system:** Dynamic and implicit, harder to debug
4. **Error messages:** Often cryptic compared to modern languages
5. **Community:** Smaller than mainstream languages

### Recommendation

**Good fit for:**
- Embedded domain-specific calculations
- Interactive data exploration tools
- Teaching array programming concepts
- Compact notation for mathematical patterns

**Not recommended for:**
- Core business logic
- Performance-critical paths
- Non-technical user-facing features

## Conclusion

oK represents a well-crafted educational implementation of K5/K6 that brings the power of array programming to the browser. Its pure JavaScript implementation, MIT license, and thoughtful design make it an excellent choice for learning K, experimenting with array-oriented algorithms, and building interactive web-based demonstrations.

For the glia-fab project, oK could serve as an interesting complement for specialized use cases requiring compact mathematical notation or array transformations, but should not be considered a replacement for TypeScript/JavaScript for general application logic.
