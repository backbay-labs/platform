# Goal: Embeddable K Dialect in Go

Research compiled: 2026-01-24

## Summary

Goal is an embeddable array programming language with a bytecode interpreter, written in Go. It's a K-like language that incorporates ideas from Perl and BQN, with a primary focus on integrating Unicode-aware string-handling functionality into array programming. Goal is designed for scripting tasks, columnar data handling, text processing, and exploratory programming.

**Key Characteristics:**
- **Pure Go implementation** with zero external dependencies
- **Embeddable** via standard Go package imports
- **Bytecode interpreter** for efficient execution
- **SIMD optimizations** (SSE4.2 on amd64, optional)
- **ISC License** (permissive open source)
- **Active development** since 2022

## Repository and Resources

- **Primary Repository**: [Codeberg](https://codeberg.org/anaseto/goal)
- **Mirror**: [GitHub](https://github.com/anaseto/goal)
- **Documentation**: [Online Docs](https://anaseto.codeberg.page/goal-docs/)
- **Interactive REPL**: [Try Goal](https://anaseto.codeberg.page/try-goal/)
- **Go Package**: [pkg.go.dev](https://pkg.go.dev/codeberg.org/anaseto/goal)
- **Array Cast Podcast**: [Episode 102](https://www.arraycast.com/episodes/episode102-goal) (March 2025)

## K Syntax Compatibility

### Major Differences from K

Goal deviates from traditional K dialects (particularly ngn/k) in several significant ways:

#### 1. **Atomic Strings**
Unlike K where strings are character arrays, Goal treats strings as atomic values. This enables more natural string operations:

```goal
s+s      ; concatenate strings
s*i      ; repeat string
s%s      ; match glob pattern
i!s      ; pad string fields with spaces
!s       ; split into Unicode-space-separated fields
=s       ; split into lines (handles \r\n)
-s       ; trim spaces right
s-s      ; trim suffix (if present)
s_s      ; trim prefix (if present)
s^s      ; trim both sides using cutset
s#s      ; count non-overlapping substring instances
&s       ; number of bytes
s?s      ; index of substring
_s       ; to lowercase
uc s     ; to uppercase
```

#### 2. **No Digraphs**
Goal eliminates all adverb digraphs from K:
- Each-left `\:` → `` ` `` (backtick)
- Each-right `/:` → `´` (acute accent) or projection with `f[x;]'`
- Each-prior `':` → windows verb `i^Y` or shift verbs `«` / `»`
- Binsearch now uses `X$y` verb form

#### 3. **Group Semantics**
Group `=` follows BQN semantics, working on indices only and returning arrays instead of dictionaries:
- `=d` - groups dictionary keys using values for indices
- `f=Y` - groups Y using indices from f@Y
- `=I` - index-counting (unwhere)

To get K-style grouping: `{(?x)!=(!#x)!%x}` (see `lib/k.goal` for efficient implementations)

#### 4. **Table Support**
No dedicated table type. Tables are dictionaries with string keys and array values. Field expressions provide concise table manipulation:

```goal
t: ..[name:("Alice";"Bob");age:(25;30)]
..age>27 #t    ; filter where age > 27
```

#### 5. **Domain-swap and Self-dict**
- `+d` swaps keys and values (not table creation)
- `.X` creates self-dict for lists (equivalent to `{x!x}`)

#### 6. **Zero Values vs Nulls**
Outdexing produces type-specific zero values instead of nulls:
- Numeric arrays → `0`
- String arrays → `""`
- `0i` (null integer) still exists but less common
- Null floats `0n` mainly from parsing with `"n"$`

#### 7. **Conditional and Logic**
- Cond uses `?[cond;then;else]` instead of `$[cond;then;else]`
- Short-circuiting `and[x;y;…]` and `or[x;y;…]` keywords

#### 8. **Evaluation Order**
- List syntax uses left-to-right evaluation (unlike K's right-to-left)
- Function arguments still evaluate right-to-left (for dyadic infix consistency)

#### 9. **No Deep-Where**
Monadic `&` is pervasive for strings (byte count), incompatible with deep-where

#### 10. **Rank-Insensitive Find**
`X?Y` always returns flat results with same length as Y, regardless of ranks

### New Features Beyond K

#### Regular Expressions (Built-in Type)
```goal
rx/\s+/              ; regexp literal (compile-time checked)
rx s                 ; runtime compilation
sub[rx/foo/;"bar";s] ; string substitution
```

#### String Quoting Constructs
```goal
"text with $var interpolation"
qq/custom delimiter text $x/
rq/raw string without escapes/
```

#### Error Handling
Distinction between fatal panics and recoverable errors:
```goal
'expr   ; syntax for error propagation (like Rust's ?)
```

Error values can represent arbitrary types and are callable for user-friendly messages.

#### Field Expressions
```goal
..[a:expr1;b:expr2]  ; dict definition syntax
..expr               ; field expression (uses keys as variables)
..p.var              ; project variable
..q.var              ; quote (insert as-is)
```

Access to lambda arguments `x`, `y`, `z` within expressions, making them usable as limited immutable closures.

## Go Integration

### Installation

```bash
go get codeberg.org/anaseto/goal
```

Requirements: Go 1.22 or later (no external dependencies)

### Core API

#### Context Creation and Execution

```go
import "codeberg.org/anaseto/goal"

// Create new execution context
ctx := goal.NewContext()

// Compile Goal code
err := ctx.Compile(source, location, prefix)

// Run compiled code
result, err := ctx.Run()

// Compile + run in one step
result, err := ctx.Eval("1 2 3 + 4 5 6")
```

#### Value Type `V`

The `V` type is Goal's universal value container:

```go
// Constructors
v1 := goal.NewI(42)                    // int64
v2 := goal.NewF(3.14)                  // float64
v3 := goal.NewS("hello")               // string
v4 := goal.NewAI([]int64{1,2,3})      // integer array
v5 := goal.NewAF([]float64{1.5,2.5})  // float array
v6 := goal.NewAS([]string{"a","b"})   // string array
v7 := goal.NewAV([]goal.V{v1,v2})     // generic array
v8 := goal.NewD(keys, values)          // dictionary
v9 := goal.NewError(someValue)         // error value
v10 := goal.NewPanic("fatal error")    // panic

// Type checking
v.Type()          // returns type name string
v.IsI()           // is int64?
v.IsF()           // is float64?
v.IsCallable()    // can be called as function?
v.IsError()       // is error value?
v.IsPanic()       // is panic value?

// Extraction (assumes correct type)
i := v.I()        // get int64
f := v.F()        // get float64
s := v.BV().(*goal.AS).At(0)  // string from array
```

#### Array Types

Specialized array types for performance:

| Type | Element | Type Name | Constructor |
|------|---------|-----------|-------------|
| `AB` | `byte` | "I" | - |
| `AI` | `int64` | "I" | `NewAI([]int64)` |
| `AF` | `float64` | "N" | `NewAF([]float64)` |
| `AS` | `string` | "S" | `NewAS([]string)` |
| `AV` | `V` | "A" | `NewAV([]V)` |

```go
// Array interface (implemented by all array types)
type Array interface {
    At(i int) V           // element at index
    Len() int             // length
    MarkImmutable()       // prevent reuse
    Reusable() bool       // can be modified in-place?
}

// Create canonical array from slice
arr := goal.NewArray([]goal.V{v1, v2, v3})
```

#### Dictionaries

```go
keys := goal.NewAS([]string{"name", "age"})
values := goal.NewAV([]goal.V{
    goal.NewS("Alice"),
    goal.NewI(25),
})
dict := goal.NewD(keys, values)

// Access dictionary
d := dict.BV().(*goal.D)
d.Len()                    // number of entries
d.Keys()                   // keys as V
d.Values()                 // values as V
d.Get(goal.NewS("name"))  // lookup by value
d.GetS("age")             // lookup by string key
```

#### Global Variables

```go
// Set global variable
ctx.AssignGlobal("x", goal.NewI(42))

// Get global variable
if val, ok := ctx.GetGlobal("x"); ok {
    fmt.Println("x =", val.String())
}

// List all global names
names := ctx.GlobalNames(nil)

// Check if last expression was assignment
if ctx.AssignedLast() {
    // don't print result
}
```

#### Custom Functions

```go
type VariadicFunc func(*Context, []V) V

// Register monadic operator (single argument)
ctx.RegisterMonad("double", func(ctx *goal.Context, args []goal.V) goal.V {
    if len(args) != 1 {
        return goal.NewPanic("double expects 1 argument")
    }
    x := args[0]
    if !x.IsI() {
        return goal.NewPanic("double expects an integer")
    }
    return goal.NewI(x.I() * 2)
})

// Register dyadic operator (two arguments)
ctx.RegisterDyad("add", func(ctx *goal.Context, args []goal.V) goal.V {
    if len(args) != 2 {
        return goal.NewPanic("add expects 2 arguments")
    }
    // implementation...
})

// Use in Goal code
ctx.Eval("double 5")  // Returns: 10
```

#### Function Application from Go

```go
// Get function from context
fn, _ := ctx.GetGlobal("myfunc")

// Call with arguments
result := fn.Apply(ctx, goal.NewI(1), goal.NewI(2))

// Call with single argument (faster)
result := fn.ApplyAt(ctx, goal.NewI(42))

// Check arity
arity := fn.Rank(ctx)
```

#### Extension System

```go
// Register extension (appears in ctx.Version())
ctx.RegisterExtension("myext", "1.0.0")

// Get version string (includes extensions)
version := ctx.Version()  // "goal-version +myext [1.0.0]"

// Store arbitrary data in context
ctx.Set("cache", myData)
data := ctx.Get("cache")
```

#### Error Handling

```go
result, err := ctx.Eval("some code")
if err != nil {
    // Handle Go error from compilation/runtime
    return err
}

if result.IsError() {
    // Recoverable Goal error
    e := result.Error()
    msg := e.Msg(ctx)
    val := e.Value()
}

if result.IsPanic() {
    // Fatal Goal panic
    p := result.Panic()
    fmt.Println(p.ErrorStack())  // with locations
}
```

#### String Representation

```go
// Compact representation (valid Goal code)
str := v.String()

// Formatted with context
formatted := v.Sprint(ctx, compact)

// Append to buffer (efficient)
buf := v.Append(ctx, buffer, compact)

// JSON encoding
jsonBytes, err := v.MarshalJSON()
```

#### Math Utilities (for extension writers)

```go
// Apply float function to numeric value(s)
result := goal.ApplyFloatFunc(x, math.Sqrt)
result := goal.Apply2FloatFunc(x, y, math.Pow)

// Create variadic function from float function
sqrtFunc := goal.MonadicFloatFunc("sqrt", math.Sqrt)
ctx.RegisterMonad("sqrt", sqrtFunc)
```

### Complete Example: CSV Processing

```go
package main

import (
    "fmt"
    "log"
    "codeberg.org/anaseto/goal"
)

func main() {
    ctx := goal.NewContext()

    // Define Goal code for CSV processing
    code := `
        data: " " csv "name,age\nAlice,25\nBob,30\n";
        adults: ..age>=25 #data;
        adults
    `

    result, err := ctx.Eval(code)
    if err != nil {
        log.Fatal(err)
    }

    fmt.Println("Result:", result.Sprint(ctx, false))
}
```

### Complete Example: Custom Extension

```go
package main

import (
    "codeberg.org/anaseto/goal"
    "math"
)

func main() {
    ctx := goal.NewContext()

    // Register extension
    ctx.RegisterExtension("math", "1.0")

    // Add custom math functions
    ctx.RegisterMonad("sqrt",
        goal.MonadicFloatFunc("sqrt", math.Sqrt))

    ctx.RegisterDyad("pow", func(ctx *goal.Context, args []goal.V) goal.V {
        if len(args) != 2 {
            return goal.NewPanic("pow expects 2 arguments")
        }
        return goal.Apply2FloatFunc(args[0], args[1], math.Pow)
    })

    // Use in Goal code
    result, _ := ctx.Eval("sqrt 16")
    fmt.Println(result.Sprint(ctx, false))  // 4.0

    result, _ = ctx.Eval("2 pow 8")
    fmt.Println(result.Sprint(ctx, false))  // 256.0
}
```

## I/O and FFI Features

### Built-in I/O

Goal provides I/O through keywords rather than verbs:

```goal
; File operations
data: read "file.txt"
write["output.txt"; data]

; Command execution
output: sh "ls -la"

; Environment
value: env "PATH"

; CSV/JSON processing (built-in)
table: " " csv data
dict: json data
```

### Extensions System

Goal includes optional extension packages:

**Included Extensions:**
- `archive/zip` - ZIP archive handling
- `encoding/base64` - Base64 encoding/decoding
- `io/fs` - Filesystem operations
- `math` - Extra math functions
- `os` - OS-level operations
- `scan` - Scanning utilities

**Third-party Extensions:**
- [ari](https://github.com/semperos/ari) - SQL database support

### Extension Development

Extensions are Go packages that register functions via the Context API:

```go
package myext

import "codeberg.org/anaseto/goal"

func Load(ctx *goal.Context) {
    ctx.RegisterExtension("myext", "1.0.0")

    ctx.RegisterMonad("myfunc", func(ctx *goal.Context, args []goal.V) goal.V {
        // implementation
    })
}
```

See [Writing an Extension](https://anaseto.codeberg.page/goal-docs/chap-writing-an-extension.html) for details.

## Performance Characteristics

### Interpreter Performance

Goal uses a bytecode interpreter without JIT:

- **Scalar performance**: Typical for bytecode interpreters, somewhat slower than C-based interpreters
- **Array operations**: Optimized with SIMD (SSE4.2 on amd64, can be disabled)
- **Unboxed numerics**: Integers and floats stored without boxing for efficiency
- **Reference counting**: Automatic memory management with reusable value optimization

### Design Tradeoffs

**Strengths:**
- Zero-dependency deployment
- Predictable performance (no JIT warmup)
- Small binary size
- Embeddable in Go applications
- Type-specialized array operations

**Limitations:**
- Slower than JIT or native compilation for scalar-heavy code
- Not optimized for time-series database workloads (unlike kdb+)
- No specialized sorting optimizations (yet)

According to [BQN's K performance analysis](https://mlochbaum.github.io/BQN/implementation/kclaims.html), K dialects generally excel at:
- Simple interpreter design (one function type, no lexical closures)
- Efficient scalar code interpretation
- Time-series workloads (particularly kdb+)

Goal inherits some of these characteristics but prioritizes:
- String processing capabilities
- Embeddability and extensibility
- Clear error messages and debugging

### Benchmarking

The repository includes benchmark suite:
```bash
cd goal
go test -bench=. -benchmem
```

Example areas benchmarked:
- Array operations (sorting, searching, grouping)
- String operations
- Compilation and execution
- Memory allocation patterns

## Syntax Comparison: K vs Goal

### Basic Operations

| Operation | K | Goal | Notes |
|-----------|---|------|-------|
| Array creation | `3 5 7` | `3 5 7` | Same |
| Index | `x[2]` | `x[2]` | Same |
| Each | `f'x` | `f'x` | Same |
| Each-left | `x f\\:y` | `x f\`y` | Different symbol |
| Each-right | `x f/:y` | `x f´y` or `f[x;]'y` | Different approach |
| Each-prior | `f':x` | `2^x` or `»[x;fill]` | Uses shift/window |
| Fold | `f/x` | `f/x` | Same |
| Scan | `f\\x` | `f\\x` | Same |
| Find | `x?y` | `x?y` | Rank-insensitive |
| Group | `=x` | `{(?x)!=(!#x)!%x}` | Different semantics |
| Where | `&x` | `&x` | Deep-where removed |
| Cond | `$[c;t;e]` | `?[c;t;e]` | Different symbol |
| Eval | `.s` | `eval s` | Different keyword |

### String Operations (Goal-specific)

```goal
; K approach (arrays of chars)
"hello"," ","world"  ; K: joining char arrays

; Goal approach (atomic strings)
"hello"+" "+"world"  ; Goal: string concatenation
"test"*3             ; "testtesttest" (repeat)
"hello world"%"h*o"  ; 1 (glob match)
_"UPPER"             ; "upper" (lowercase)
"prefix_data"_"_"    ; "data" (trim prefix)
```

### Array Processing

```goal
; Same in both
x: 1 2 3 4 5
2#x              ; 1 2 (take)
2_x              ; 3 4 5 (drop)
x[2 4]           ; 3 5 (index)
#x               ; 5 (count)
!5               ; 0 1 2 3 4 (enumerate)

; Different in Goal
2@x              ; 1 2 0 0 0 (take/pad with zeros)
{2+x}'x          ; map function
x#y              ; intersection (not reshape)
x^y              ; without (reversed args from K)
```

### Functions and Lambdas

```goal
; Explicit lambda
f: {\[a;b\] a+b}     ; K and Goal

; Implicit arguments
g: {x+y}             ; K and Goal (x, y, z)

; Projection
h: 2+                ; K and Goal
h: {2+x}             ; Equivalent

; Tacit composition
f: +/                ; fold with plus (K and Goal)
g: (2*)+             ; compose (Goal returns lambda)
```

## Embedding Feasibility Assessment

### Strengths for Embedding

1. **Zero Dependencies**: No external C libraries or complex build requirements
2. **Clean API**: Well-documented Go package with clear type system
3. **Context Isolation**: Multiple independent contexts possible
4. **Custom Extensions**: Easy to add domain-specific functions
5. **Error Handling**: Distinction between recoverable/fatal errors
6. **JSON Integration**: Built-in JSON marshaling for interop
7. **Concurrent Safe**: Each Context can run independently

### Potential Challenges

1. **No Goroutine Safety**: Context is not thread-safe (must synchronize externally)
2. **Limited FFI**: No C FFI; must implement extensions in Go
3. **No Callbacks**: Cannot easily call Go functions as Goal callbacks
4. **Value Lifetime**: Reference counting requires care with value ownership
5. **Type Conversion**: Manual conversion between Go and Goal types

### Recommended Use Cases

**Excellent fit:**
- Scripting layer for Go applications
- Configuration language with computation
- Data transformation pipelines
- CSV/JSON processing with array operations
- Text processing with array primitives
- Exploratory data analysis in Go tools
- Embedded query language for columnar data

**Poor fit:**
- Real-time systems (interpreter overhead)
- CPU-intensive numerical computation (use Go directly)
- Scenarios requiring Go callback integration
- Thread-heavy concurrent execution
- Applications needing C library integration

### Integration Pattern Example

```go
type ScriptEngine struct {
    ctx *goal.Context
    mu  sync.Mutex
}

func NewScriptEngine() *ScriptEngine {
    ctx := goal.NewContext()

    // Register domain-specific functions
    ctx.RegisterMonad("getData", func(c *goal.Context, args []goal.V) goal.V {
        // Bridge to Go application logic
        return goal.NewAI(fetchData())
    })

    return &ScriptEngine{ctx: ctx}
}

func (e *ScriptEngine) Eval(script string) (goal.V, error) {
    e.mu.Lock()
    defer e.mu.Unlock()
    return e.ctx.Eval(script)
}

func (e *ScriptEngine) RegisterData(name string, data []int64) {
    e.mu.Lock()
    defer e.mu.Unlock()
    e.ctx.AssignGlobal(name, goal.NewAI(data))
}
```

## Comparison with Other Embeddable Array Languages

| Feature | Goal | BQN | Ivy | ngn/k |
|---------|------|-----|-----|-------|
| Host Language | Go | C, JS | Go | JS |
| Dependencies | None | C stdlib | None | None |
| String Type | Atomic | Array | Array | Array |
| Regex Support | Built-in | No | No | No |
| Error Handling | Typed errors | Panics | Panics | Panics |
| Extensions | Go API | C API | Limited | None |
| Table Support | Dict-based | No | No | Dedicated |
| Performance | Interpreter | JIT (CBQN) | Interpreter | Interpreter |
| License | ISC | ISC | BSD | AGPLv3 |

## Conclusion

Goal is a well-designed embeddable K dialect that makes deliberate tradeoffs to support its primary use case: scripting and text processing in Go applications. Its atomic string handling, regex support, and clean embedding API differentiate it from traditional K implementations.

**For embedding in Go projects**, Goal offers:
- Mature, documented API
- Zero-dependency deployment
- Extensibility through Go code
- Active development and community

**Consider Goal when you need:**
- Array programming in a Go application
- Powerful text/CSV/JSON processing
- User-facing scripting capabilities
- Data transformation pipelines

**Look elsewhere if you need:**
- Maximum performance (use Go directly or CBQN)
- Time-series database features (use kdb+)
- Traditional K semantics (use ngn/k or shakti)
- C library integration (would need cgo wrapper layer)

## Sources

- [Goal Codeberg Repository](https://codeberg.org/anaseto/goal)
- [Goal Go Package Documentation](https://pkg.go.dev/codeberg.org/anaseto/goal)
- [Goal Online Documentation](https://anaseto.codeberg.page/goal-docs/)
- [Differences from K](https://anaseto.codeberg.page/goal-docs/chap-from-k.html)
- [The K Language Wiki: Goal](https://wiki.k-language.dev/wiki/Goal)
- [Goal Tutorial](https://anaseto.codeberg.page/goal-docs/chap-tutorial.html)
- [BQN: K Performance Analysis](https://mlochbaum.github.io/BQN/implementation/kclaims.html)
- [Array Cast Episode 102: Goal](https://www.arraycast.com/episodes/episode102-goal)
