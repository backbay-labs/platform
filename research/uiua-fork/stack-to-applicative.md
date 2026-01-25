# Transforming Uiua's Stack-Based Execution to K's Applicative Model

Research conducted: 2026-01-24

## Executive Summary

This research explores the feasibility and strategy for transforming Uiua's stack-based execution model to K's applicative right-to-left evaluation model. The core challenge is bridging two fundamentally different computational paradigms while preserving Uiua's array-oriented features and tacit programming capabilities.

**Key Finding**: The transformation is feasible but represents a significant architectural shift. The most practical approach would be to maintain an internal stack-based IR/bytecode while presenting an applicative surface syntax, similar to how BQN compiles to stack-based bytecode while offering a non-stack surface language.

**Estimated Effort**: High (6-12 months of core development)
**Risk Level**: Medium-High (breaks backward compatibility, requires VM rewrite)

---

## 1. Uiua's Stack-Based Execution Model

### 1.1 Core Execution Characteristics

Uiua is a **stack-based, array-oriented programming language** that combines:
- Stack-based data flow (inspired by Forth, Factor, Joy)
- Array programming primitives (inspired by APL, J, BQN)
- Tacit/point-free programming via stack manipulation

**Key execution properties**:

1. **Right-to-left parsing, left-to-right execution**: Code is parsed RTL but executes LTR on the stack
2. **Implicit stack threading**: Every function consumes arguments from the stack and pushes results back
3. **No explicit function parameters**: Functions are defined using stack manipulation combinators
4. **Single precedence rule**: All operations have equal precedence; only modifier arity matters

### 1.2 Stack Flow Example

```uiua
Mean ← ÷⊃⧻∑
Mean [1 2 3 4 5]
```

Execution trace:
1. `[1 2 3 4 5]` → Stack: `[[1 2 3 4 5]]`
2. `⊃⧻∑` (fork) → Calls both `⧻` (length) and `∑` (sum) on same array
3. Stack after fork: `[5, 15]` (length=5, sum=15)
4. `÷` → Pops both, divides: `15 ÷ 5 = 3`
5. Final stack: `[3]`

### 1.3 Stack Manipulation Modifiers (Combinators)

Uiua provides a rich set of stack manipulation primitives:

| Glyph | Name | Function | Stack Effect |
|-------|------|----------|--------------|
| `⊃` | fork | Call multiple functions on same arguments | `(f g) x → (f x) (g x)` |
| `∩` | both | Apply function to top two stack elements | `f x y → (f x) (f y)` |
| `⊙` | dip | Apply function under top element | `f x y → (f y) x` |
| `⋅` | gap | Skip/ignore a value | `x y → y` |
| `∘` | identity | Keep a value on stack | `x → x` |
| `.` | duplicate | Duplicate top of stack | `x → x x` |
| `,` | over | Copy second element to top | `x y → x y x` |
| `˜` | flip | Swap top two elements | `x y → y x` |

These combinators enable **tacit composition without named variables**, creating dense, point-free code.

### 1.4 VM Implementation Notes

From the Uiua GitHub repository, interesting implementation considerations:
- Current VM is implemented in Rust with traditional stack execution
- Development roadmap mentions exploring "stackless execution trees"
- Possibility of making "the stack only exist at compile time"
- This suggests the maintainers are already considering compile-time stack elimination optimizations

**Sources**:
- [Uiua official site](https://www.uiua.org/)
- [Exploring Uiua - citizen428.net](https://citizen428.net/blog/exploring-uiua/)
- [Uiua stack modifiers search results](https://rfc1149.net/blog/2024/02/12/uiua/)
- [Uiua VM implementation discussions](https://news.ycombinator.com/item?id=42590483)

---

## 2. K's Applicative Execution Model

### 2.1 Core Execution Characteristics

K is an **applicative, array-oriented programming language** characterized by:
- Strictly right-to-left evaluation (no operator precedence)
- Function application (not composition) as primary operation
- Monadic/dyadic verb distinction (same glyph, different arities)
- Train-based tacit programming (linear, not fork/hook based)

**Key execution properties**:

1. **Pure right-to-left evaluation**: Everything evaluates RTL, no exceptions
2. **Applicative order**: Functions apply to arguments, not to each other
3. **Verb valence**: Each verb has monadic (1-arg) and dyadic (2-arg) forms
4. **Train composition**: Sequential verb chains for tacit code

### 2.2 Right-to-Left Evaluation Example

```k
2 ! 3 ! 7 % 4
```

Evaluation order (RTL):
1. `7 % 4` → `3` (modulo division)
2. `3 ! 3` → `0 1 2` (enumeration up to 3)
3. `2 ! 0 1 2` → `2 0 1` (rotate left 2 times)

**Critical difference from Uiua**: In K, arguments are passed directly to functions. In Uiua, values sit on a stack until consumed.

### 2.3 Monadic vs Dyadic Verb Resolution

K verbs have two forms based on argument count:

```k
+ 5        / monadic: identity → 5
3 + 5      / dyadic: addition → 8

! 5        / monadic: enumerate → 0 1 2 3 4
3 ! 10     / dyadic: modulo → 1
```

**Resolution rule**: K looks to the left. If there's a noun (data), the verb is dyadic. If not (or it's another verb), it's monadic.

This is **fundamentally different from Uiua**, where:
- No single glyph has multiple arities
- Arity is always explicit from the glyph itself
- Stack consumption is predictable from function signatures

### 2.4 Trains (Tacit Composition in K)

K supports tacit programming through **trains**, but they work differently from APL/BQN forks and hooks.

From the research: "An expression ending in a verb may form a train; unlike in APL, the flow is strictly linear, to be evaluated as though the argument were placed at the end of the expression."

**K trains are simpler than APL/BQN**:
- No fork/hook pattern recognition
- Strictly linear, right-to-left evaluation
- Argument is conceptually placed at the end

Example (conceptual):
```k
avg: (+/ % #)    / K-style train for average
```

The train `(+/ % #)` evaluates RTL on argument `x`:
1. `# x` → length of x
2. `+/ x` → sum of x
3. `sum % length` → average

Compare to Uiua's explicit fork:
```uiua
Avg ← ÷⊃⧻∑    / fork: calls both length and sum, then divides
```

**Sources**:
- [K Programming Language - Wikipedia](https://en.wikipedia.org/wiki/K_(programming_language))
- [K right-to-left evaluation search](https://xpqz.github.io/kbook/Introduction.html)
- [K tutorial gist](https://gist.github.com/razetime/f6713f488bc26a3b618e85ba0f8069de)

---

## 3. BQN as a Reference Point

BQN provides a critical data point for this transformation because:
1. BQN has an applicative surface language (like K)
2. BQN compiles to **stack-based bytecode** internally
3. BQN successfully supports tacit programming without stack exposure

### 3.1 BQN's Execution Model

**Surface language**: Applicative with trains, forks, and hooks
```bqn
Mean ← (+´÷≠)    # Fork: sum divided by length
```

**Internal implementation**: "BQN source code is compiled to stack-based object code" (from search results)

This demonstrates that **stack-based execution can be hidden behind an applicative syntax**.

### 3.2 BQN's Tacit Programming Features

BQN supports tacit programming through:
- **Trains**: Function compositions (2-train = Atop, 3-train = Fork)
- **Combinators**: Special operators for point-free construction
- **Nothing (·)**: Placeholder for partial application

**BQN's 2-train and 3-train**:
- **2-train (Atop)**: `(F G) x ≡ F (G x)` — composition
- **3-train (Fork)**: `(F G H) x ≡ (F x) G (H x)` — fork pattern

This is more structured than K's linear trains but less explicit than Uiua's stack combinators.

### 3.3 Why BQN's Approach Works

BQN proves that you can:
1. Present a clean applicative syntax to users
2. Compile to efficient stack-based bytecode
3. Support full tacit programming without exposing the stack

**Key insight**: The stack is an **implementation detail**, not a language feature. BQN abstracts it away through:
- Compile-time analysis of data flow
- Train pattern recognition
- Automatic combinator insertion

**Sources**:
- [BQN: Tacit programming](https://mlochbaum.github.io/BQN/doc/tacit.html)
- [BQN vs stack-based execution models](https://github.com/mlochbaum/BQN/blob/master/implementation/vm.md)
- [BQN in programming paradigms](https://mlochbaum.github.io/BQN/doc/paradigms.html)

---

## 4. Transformation Strategy Options

### Option A: Maintain Stack IR, Add Applicative Surface Syntax (Recommended)

**Approach**: Keep Uiua's current stack-based VM and bytecode, but add a new applicative syntax layer that compiles to the existing IR.

**Architecture**:
```
Applicative K-style syntax
    ↓
Parser/Type Checker
    ↓
Stack IR (current Uiua bytecode)
    ↓
Stack VM (current Uiua VM)
```

**Advantages**:
- Leverages existing VM implementation
- Proven approach (BQN does this successfully)
- Can maintain backward compatibility with stack syntax
- Lower risk: existing optimizations, debugging, etc. remain valid

**Challenges**:
- Need to build a new parser for applicative syntax
- Must infer stack operations from applicative code
- Requires sophisticated type/arity inference (for monadic vs dyadic forms)
- Train pattern recognition and decomposition

**Code transformation examples**:

K-style input:
```k
avg: (+/ % #)
```

Internal representation (conceptual):
```uiua
Avg ← ÷⊃(/(+))(⧻)
```

The compiler would:
1. Parse `(+/ % #)` as a train
2. Recognize the fork pattern
3. Generate stack IR with explicit fork (`⊃`)

### Option B: Rewrite VM to True Applicative Execution

**Approach**: Replace stack-based execution with applicative evaluation (like the K interpreter).

**Architecture**:
```
Applicative K-style syntax
    ↓
Parser/Type Checker
    ↓
AST-based Interpreter
    ↓
Direct evaluation (no stack)
```

**Advantages**:
- Clean conceptual model matching surface syntax
- Potentially simpler debugging (no stack/IR mismatch)
- Direct execution of applicative code

**Challenges**:
- **Requires complete VM rewrite** (high effort)
- Lose all existing VM optimizations
- Must re-implement all Uiua built-ins in applicative style
- Backward compatibility essentially impossible
- Performance characteristics completely change

**Assessment**: This is a from-scratch rewrite, not a transformation.

### Option C: Hybrid Model (Stack for Complex, Applicative for Simple)

**Approach**: Use applicative evaluation where possible, fall back to stack for complex combinators.

**Challenges**:
- Complex semantics (two evaluation models)
- Difficult to reason about
- Performance unpredictability
- **Not recommended**

---

## 5. Key Transformation Challenges

### 5.1 Monadic/Dyadic Verb Ambiguity

**Problem**: K-style languages use context to determine verb valence. The same symbol `+` means:
- Monadic: identity (`+ 5` → `5`)
- Dyadic: addition (`3 + 5` → `8`)

Uiua has **no such ambiguity**. Every glyph has a fixed signature.

**Resolution strategies**:

1. **Type inference**: Use static analysis to determine arity
   - Look left: if there's a value, it's dyadic; if not, monadic
   - Similar to how K's interpreter works, but at compile time

2. **Explicit arity markers**: Require users to disambiguate
   - Use different syntax for monadic vs dyadic (defeats the purpose)
   - Not K-like

3. **Context-free resolution** (like Uiua currently does):
   - Each primitive has only one arity
   - Requires abandoning true K semantics

**Recommendation**: Implement compile-time arity inference (option 1).

### 5.2 Train Pattern Recognition and Decomposition

**Problem**: K trains are "strictly linear" — they don't have fork/hook patterns like APL/BQN. How do we map K's simpler trains to Uiua's explicit fork combinators?

**K train**:
```k
(+/ % #) x
```

Conceptual expansion:
```k
(+/ x) % (# x)
```

This looks like a fork: two functions applied to same argument, results combined.

**Uiua equivalent**:
```uiua
⊃(/(+))(⧻) / fork: sum and length
÷          / divide
```

**Challenge**: K doesn't explicitly mark forks. The compiler must:
1. Identify that `+/` and `#` both need `x`
2. Recognize this as a fork pattern
3. Insert `⊃` combinator in stack IR

**Algorithm** (conceptual):
```
Parse train: (v1 v2 v3)
  If v1 and v3 are verbs, v2 is verb:
    This is a fork: (v1 x) v2 (v3 x)
    Emit: v2 ⊃(v1)(v3)
  Else if v1 and v2 are verbs:
    This is a hook: v1 (v2 x)
    Emit: v1 v2
  ...
```

This is similar to how BQN recognizes train patterns.

### 5.3 Stack Combinator Elimination

**Problem**: Many Uiua programs use explicit stack manipulators like `dip`, `over`, `gap`. These don't have direct K equivalents.

**Example**:
```uiua
⊙(+1) / dip: apply +1 to second element
```

In applicative style, this would be expressed through explicit argument passing:
```k
{y, x+1}
```

**Challenge**: Automatically eliminating stack combinators requires sophisticated analysis:
- Data flow tracking
- Variable introduction
- Lambda lifting

**Recommendation**: For Option A (stack IR), these combinators can remain in the IR. The applicative syntax simply wouldn't expose them.

### 5.4 Backward Compatibility

**Problem**: Existing Uiua code is fundamentally stack-based. How do we handle migration?

**Options**:

1. **Two syntaxes, one IR**:
   - Keep stack syntax as primary
   - Add applicative syntax as alternative
   - Both compile to same IR
   - Users can mix and match

2. **Clean break**:
   - New language version with only applicative syntax
   - Provide automated migration tool (where possible)
   - Many programs won't be auto-migrateable

3. **Gradual deprecation**:
   - Support both for several versions
   - Encourage migration over time
   - Eventually sunset stack syntax

**Recommendation**: Option 1 (dual syntax) for Option A approach. Option 2 (clean break) if pursuing Option B.

---

## 6. Prior Art and Related Work

### 6.1 Concatenative to Applicative Bridges

Research question: Has anyone else bridged stack and applicative models?

**Findings**:

From Lambda the Ultimate discussion on concatenative vs. applicative:
> "Programming languages can be categorized as either 'concatenative' or 'applicative,' where in applicative languages, things are evaluated by applying functions to arguments, while in concatenative programming languages, things are evaluated by composing several functions which all operate on a single piece of data, usually in the form of a stack."

**Key insight**: "Words in concatenative languages can be viewed as functions which take a stack as input and return a whole new stack as output."

This functional view suggests a transformation strategy:
- View stack operations as state transformers
- Compile applicative syntax to stack state transformations
- Keep the stack as implicit threading, not explicit

**Example systems**:

1. **Factor**: Concatenative language with strong type inference
   - Factor's stack checker is "similar to the Java Virtual Machine's bytecode verifier pass"
   - Uses static analysis to verify stack effects
   - Could inform arity inference for applicative syntax

2. **Joy**: Pure concatenative, inspired K's creator Arthur Whitney
   - Quote combinators (`i`, `x`, `dip`) map roughly to K idioms
   - Limited practical adoption

3. **PostScript**: Stack-based, but primarily for graphics
   - Not relevant to array language transformation

**Assessment**: No direct prior art for stack→applicative transformation in array languages. BQN went applicative→stack (compilation), not the reverse.

### 6.2 Array Language Evolution

**Historical perspective**:

- **APL (1960s)**: Applicative, monadic/dyadic verbs, RTL evaluation
- **J (1990)**: Added trains for tacit programming (forks and hooks)
- **K (1993)**: Simplified trains, strict RTL, removed some APL complexity
- **BQN (2020)**: Modern APL variant, cleaner syntax, stack IR
- **Uiua (2023)**: Stack-based, array-oriented, novel synthesis

**Trend**: Most array languages are applicative with tacit features. Uiua is unique in being stack-based.

**Implication**: Transforming Uiua to applicative would make it more aligned with the array language mainstream, but would lose its unique stack-based character.

### 6.3 APL/J/BQN Train Systems

Understanding train systems is critical for the transformation.

**APL/BQN trains**:
- **2-train (Atop)**: `(F G) x ≡ F (G x)` — function composition
- **3-train (Fork)**: `(F G H) x ≡ (F x) G (H x)` — parallel application

**J trains**: Same as APL/BQN (J invented them in 1990)

**K trains**: "Strictly linear, to be evaluated as though the argument were placed at the end"

**Key difference**:
- APL/BQN have structured patterns (atop, fork) recognized by parser
- K has no pattern recognition — just sequential RTL application

**Implication for transformation**:
- If targeting K-style: simpler (no fork pattern recognition needed)
- If targeting BQN-style: more complex (need pattern matching)

**Recommendation**: Start with K-style linear trains, potentially add BQN-style forks later.

**Sources**:
- [Concatenative programming](https://concatenative.org/wiki/view/Concatenative%20language)
- [Concatenative vs applicative case study](http://lambda-the-ultimate.org/node/5686)
- [Why Concatenative Programming Matters](http://lambda-the-ultimate.org/node/4448)
- [APL/J/BQN trains](https://aplwiki.com/wiki/Train)
- [BQN function trains](https://mlochbaum.github.io/BQN/doc/train.html)
- [Factor VM and bytecode](https://factorcode.org/littledan/dls.pdf)

---

## 7. Technical Implementation Roadmap

### Phase 1: Research & Prototyping (2-3 months)

1. **Design applicative syntax**:
   - Decide on exact K compatibility level
   - Choose which K features to adopt
   - Design verb table (monadic/dyadic forms)

2. **Build proof-of-concept parser**:
   - Simple applicative expression parser
   - Arity inference for basic cases
   - Emit stack IR for subset of language

3. **Validate approach**:
   - Can we handle common patterns?
   - What edge cases break?
   - Performance implications?

### Phase 2: Core Transformation (4-6 months)

1. **Implement full applicative parser**:
   - Complete K-style syntax support
   - Monadic/dyadic resolution
   - Train parsing

2. **Build stack IR compiler**:
   - Transform applicative AST to stack bytecode
   - Optimize for common patterns
   - Minimize stack manipulator overhead

3. **Extend VM if needed**:
   - Add any missing stack operations
   - Optimize hot paths
   - Ensure performance parity

### Phase 3: Tooling & Migration (2-3 months)

1. **Build migration tools**:
   - Stack-to-applicative syntax converter (heuristic-based)
   - Bidirectional pretty-printer
   - Compatibility shims

2. **Update language infrastructure**:
   - LSP support for new syntax
   - Documentation and tutorials
   - Example code in both styles

3. **Testing and validation**:
   - Comprehensive test suite
   - Benchmark performance
   - User beta testing

### Effort Estimation

| Phase | Duration | FTE | Risk |
|-------|----------|-----|------|
| Phase 1 | 2-3 months | 1-2 | Medium |
| Phase 2 | 4-6 months | 2-3 | High |
| Phase 3 | 2-3 months | 1-2 | Medium |
| **Total** | **8-12 months** | **~2 avg** | **Medium-High** |

---

## 8. Breaking Changes and Feature Incompatibilities

### 8.1 Features That Work Differently

| Feature | Uiua (Stack) | K (Applicative) | Compatibility |
|---------|--------------|-----------------|---------------|
| Verb arity | Fixed per glyph | Context-dependent | **Breaking** |
| Tacit composition | Stack combinators | Trains | **Breaking** |
| Evaluation order | Parse RTL, execute LTR | Evaluate RTL | **Breaking** |
| Stack manipulators | `⊙`, `⋅`, `∘`, etc. | No direct equivalent | **Breaking** |
| Fork pattern | Explicit `⊃` | Implicit in trains | Different |

### 8.2 Features That Break Completely

Some Uiua patterns have no clean K equivalent:

1. **Dip (`⊙`)**: Apply function to second stack element
   ```uiua
   ⊙(×2) 3 5  # Multiply 5 by 2, keep 3 → [3, 10]
   ```
   No K equivalent. Would require lambda: `{x, 2*y}`

2. **Gap (`⋅`)**: Ignore/skip a value
   ```uiua
   ⋅(+) 1 2 3  # Add 2 and 3, ignore 1 → [5]
   ```
   No K equivalent. Would require explicit argument selection.

3. **Arbitrary stack manipulation**: Uiua allows complex stack shuffling
   ```uiua
   ⊙⊙⊙(+)  # Add top and fourth element
   ```
   No direct K translation. Requires named arguments.

**Mitigation**: These patterns wouldn't be exposed in applicative syntax. Users would write K-style code instead.

### 8.3 Performance Implications

**Stack-based Uiua strengths**:
- Zero allocation for simple pipelines
- Direct stack manipulation (very fast)
- Minimal function call overhead

**Applicative layer costs**:
- Type/arity inference at compile time (one-time cost)
- Potential extra stack operations for pattern matching
- Larger bytecode (explicit combinators)

**Expected performance**: Negligible impact if compilation is efficient. BQN demonstrates this works.

---

## 9. Recommendations

### Primary Recommendation: Option A with K-Style Trains

**Rationale**:
1. **Proven approach**: BQN demonstrates stack IR with applicative syntax works
2. **Preserves investment**: Existing VM and optimizations remain valid
3. **Manageable scope**: 8-12 month project vs. multi-year rewrite
4. **Dual syntax**: Can keep stack syntax for power users, add applicative for accessibility

### Implementation Priorities:

1. **Start simple**: K-style linear trains, no fork pattern recognition initially
2. **Incremental**: Build parser and IR compiler in stages, validate each
3. **Measure**: Benchmark performance at each stage to catch regressions
4. **Tooling**: Invest in migration and dual-syntax support early

### What to Avoid:

1. **Don't rewrite the VM** (Option B) — too risky, too much effort
2. **Don't try to support all Uiua stack patterns** in applicative syntax — accept that some constructs are stack-only
3. **Don't aim for 100% K compatibility** — take the good ideas, leave the legacy

### Success Criteria:

1. Can express common array patterns naturally in applicative syntax
2. Compiled applicative code performs within 10% of hand-written stack code
3. LSP and tooling provide good developer experience
4. Migration path exists for majority of existing codebases

---

## 10. Open Questions and Future Research

### 10.1 Syntax Design

- What should applicative Uiua actually look like?
- Keep Unicode glyphs or switch to ASCII (like K)?
- How to handle Uiua's current modifier system in applicative style?

### 10.2 Type System

- Does applicative syntax enable better type inference?
- Can we infer array ranks more easily without stack?
- Should we add optional type annotations?

### 10.3 Optimization

- Can we optimize applicative code better than stack code?
- Does removing explicit stack manipulation enable new optimizations?
- What's the performance ceiling?

### 10.4 Ecosystem

- How does this affect the Uiua community?
- Will this attract new users from APL/K/J communities?
- Will it alienate existing stack-oriented Uiua users?

---

## 11. Conclusion

Transforming Uiua from stack-based to applicative execution is **feasible but represents a major language evolution**. The recommended approach is:

1. **Keep the stack-based VM and IR** (proven to work well)
2. **Add an applicative surface syntax** (K-style RTL evaluation with trains)
3. **Build a compiler** from applicative syntax to stack IR (like BQN does)
4. **Support both syntaxes** initially for migration

This approach:
- ✅ Preserves existing VM investment
- ✅ Proven by BQN's success
- ✅ Manageable 8-12 month timeline
- ✅ Allows gradual migration
- ⚠️ Breaks backward compatibility at syntax level
- ⚠️ Requires sophisticated parser and type inference
- ⚠️ Medium-high technical risk

**Final assessment**: This is a viable path forward if the goal is to make Uiua more accessible to the broader array language community while maintaining its performance characteristics. However, it would fundamentally change the language's character and require careful management of the existing community and codebase.

---

## Sources

### Uiua Resources
- [Uiua Official Website](https://www.uiua.org/)
- [Exploring Uiua - citizen428.net](https://citizen428.net/blog/exploring-uiua/)
- [Uiua: an array and stack language](https://rfc1149.net/blog/2024/02/12/uiua/)
- [Uiua – A stack-based array programming language | Hacker News](https://news.ycombinator.com/item?id=42590483)
- [Uiua: A minimal stack-based, array-based language | Hacker News](https://news.ycombinator.com/item?id=37673127)
- [Uiua - APL Wiki](https://aplwiki.com/wiki/Uiua)

### K Resources
- [K (programming language) - Wikipedia](https://en.wikipedia.org/wiki/K_(programming_language))
- [Introduction — What about k?](https://xpqz.github.io/kbook/Introduction.html)
- [K tutorial on GitHub](https://gist.github.com/razetime/f6713f488bc26a3b618e85ba0f8069de)
- [K - APL Wiki](https://aplwiki.com/wiki/K)

### BQN Resources
- [BQN: Tacit programming](https://mlochbaum.github.io/BQN/doc/tacit.html)
- [BQN: Function trains](https://mlochbaum.github.io/BQN/doc/train.html)
- [BQN in programming paradigms](https://mlochbaum.github.io/BQN/doc/paradigms.html)
- [BQN/implementation/vm.md](https://github.com/mlochbaum/BQN/blob/master/implementation/vm.md)
- [BQN - APL Wiki](https://aplwiki.com/index.php?title=BQN&mobileaction=toggle_view_desktop)

### Array Language Theory
- [Train - APL Wiki](https://aplwiki.com/wiki/Train)
- [Tacit programming - APL Wiki](https://aplwiki.com/wiki/Tacit_programming)
- [Hook - APL Wiki](https://aplwiki.com/wiki/Hook)
- [Why Tacit? — The Array Cast](https://www.arraycast.com/episode-11-transcript)
- [Trainspotting — Learning APL](https://xpqz.github.io/learnapl/tacit.html)

### Concatenative Programming
- [Concatenative language](https://concatenative.org/wiki/view/Concatenative%20language)
- [Concatenative programming language - Wikipedia](https://en.wikipedia.org/wiki/Concatenative_programming_language)
- [A case study of concatenative v.s. applicative syntax design | Lambda the Ultimate](http://lambda-the-ultimate.org/node/5686)
- [Why Concatenative Programming Matters | Lambda the Ultimate](http://lambda-the-ultimate.org/node/4448)
- [Comma is a Product: the Algebra of Concatenative Programming](https://suhr.github.io/papers/calg.html)

### Factor and Forth
- [Factor: A Dynamic Stack-based Programming Language](https://factorcode.org/littledan/dls.pdf)
- [Factor/FAQ/Implementation](https://concatenative.org/wiki/view/Factor/FAQ/Implementation)
- [Forth (programming language) - Wikipedia](https://en.wikipedia.org/wiki/Forth_(programming_language))
- [Compiling a Forth — Andrew Healey](https://healeycodes.com/compiling-a-forth)
