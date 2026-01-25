# K to Uiua Verb Mapping

This document maps K's ASCII verbs to Uiua primitives, identifies semantic mismatches, and designs an ASCII syntax for a K-like layer over Uiua.

## Executive Summary

**Key Findings:**
- ~70% semantic overlap between K and Uiua primitives
- Major gap: K's overloaded monadic/dyadic verbs vs Uiua's single-purpose glyphs
- Uiua lacks: group (=), odometer (!), deep structural operations
- K lacks: many of Uiua's modifiers (under, obverse, content, etc.)
- ASCII syntax is viable but requires careful handling of monadic/dyadic overloading

## Complete Verb Mapping

### Arithmetic & Math

| K Verb | K Monadic | K Dyadic | Uiua Glyph | Uiua Function | Match? | Notes |
|--------|-----------|----------|------------|---------------|---------|-------|
| `+` | transpose | add | `+` / `⍉` | add / transpose | ⚠️ | Split in Uiua |
| `-` | negate | subtract | `¯` / `-` | negate / subtract | ✅ | Perfect match |
| `*` | first | multiply | `⊢` / `×` | first / multiply | ✅ | Perfect match |
| `%` | sqrt | divide | `√` / `÷` | sqrt / divide | ✅ | Perfect match |
| `!` | enum/odometer/keys | mod/dict | - / `◿` | - / modulo | ❌ | Uiua lacks enum, odometer |
| `^` | null? (K6), sort (K9) | except/fill/cut | - / - | - | ❌ | No direct equivalent |

**Missing in Uiua:**
- `!n` (enum/range with negative support) - Uiua `⇡` only does positive
- `!I` (odometer/cartesian product) - critical for combinatorics
- `^x` (null check) - type system handles differently
- `^X` (sort ascending) - Uiua uses `⍆`

### Comparison & Logic

| K Verb | K Monadic | K Dyadic | Uiua Glyph | Uiua Function | Match? | Notes |
|--------|-----------|----------|------------|---------------|---------|-------|
| `<` | grade up | less than | `⍏` / `<` | rise / less than | ✅ | Different names |
| `>` | grade down | greater than | `⍖` / `>` | fall / greater than | ✅ | Different names |
| `=` | group/identity matrix | equal | - / `=` | - / equals | ⚠️ | Uiua lacks group! |
| `~` | not | match | `¬` / `≍` | not / match | ✅ | Perfect match |
| `&` | where | min/and | `⊚` / `↧` | where / minimum | ✅ | Perfect match |
| `|` | reverse | max/or | `⇌` / `↥` | reverse / maximum | ✅ | Perfect match |

**Critical Gap:**
- `=x` (group) - returns indices grouped by unique values. Uiua has `⊕group` modifier but not as a simple verb. This is a **major** operation in K for data analysis.

### Structural Operations

| K Verb | K Monadic | K Dyadic | Uiua Glyph | Uiua Function | Match? | Notes |
|--------|-----------|----------|------------|---------------|---------|-------|
| `,` | enlist | concatenate | - / `⊂` | - / join | ⚠️ | Uiua `⊂` is more general |
| `#` | length/count | take/reshape/filter | `⧻` / `↙`/`↯`/`▽` | length / take/reshape/keep | ⚠️ | Split across functions |
| `_` | floor/lowercase | drop/delete/cut | `⌊` / `↘` | floor / drop | ⚠️ | K overloads more |
| `?` | distinct/random | find/random | `◴` / `⌕` | deduplicate / find | ⚠️ | Similar but not exact |
| `@` | type | at/index | - / - | - | ❌ | Different type systems |
| `.` | eval/values | dot product | - / - | - | ❌ | Uiua eval via system |

**Missing in Uiua:**
- Enlist as separate operation (Uiua arrays are implicit)
- `#` as filter with predicate (Uiua uses `▽keep`)
- Type introspection similar to K's `@`

### Advanced Array Operations

| K Verb | K Monadic | K Dyadic | Uiua Glyph | Uiua Function | Match? | Notes |
|--------|-----------|----------|------------|---------------|---------|-------|
| `$` | string | pad/cast | - / - | - | ❌ | Different approach |
| - | - | - | `⊟` | couple | - | Uiua-specific |
| - | - | - | `⊏` | select | - | Uiua-specific (powerful!) |
| - | - | - | `⊡` | pick | - | Uiua-specific |
| - | - | - | `↻` | rotate | - | Uiua-specific |
| - | - | - | `◫` | windows | - | Uiua-specific |
| - | - | - | `△` | shape | - | More explicit in Uiua |

**Uiua Advantages:**
- `⊏select` - powerful resequencing (K uses indexing `x[i]`)
- `◫windows` - sliding windows (K uses adverbs)
- `⊟couple` - explicit pairing operation

## Adverb Mapping

### Basic Adverbs

| K Adverb | K Meaning | Uiua Modifier | Uiua Glyph | Match? | Notes |
|----------|-----------|---------------|------------|---------|-------|
| `'` | each | each | `∵` | ✅ | Perfect match |
| `/` | fold/over | reduce | `/` | ✅ | Perfect match! ASCII too |
| `\` | scan | scan | `\` | ✅ | Perfect match! ASCII too |
| `':` | each-prior | - | - | ❌ | Missing in Uiua |
| `/:` | each-right | - | - | ❌ | Missing in Uiua |
| `\:` | each-left | - | - | ❌ | Missing in Uiua |

**Uiua-Specific Modifiers:**
- `≡rows` - like each but preserves structure
- `⍚inventory` - each on inventory (multidimensional each)
- `⊞table` - outer product (like K's `/:` + `\:` combined)
- `⧅tuples` - sliding pairs
- `⧈stencil` - windowed reduction (K's `i f':`)
- `⊕group` - group by key (closer to K's `=` but as modifier)
- `⊜partition` - partition by sequential keys

### Iteration & Control

| K Adverb | K Meaning | Uiua Modifier | Uiua Glyph | Match? | Notes |
|----------|-----------|---------------|------------|---------|-------|
| `i f/` | n-do (for loop) | repeat | `⍥` | ✅ | Perfect semantic match |
| `f f/` | while | do | `⍢` | ✅ | Similar (Uiua more powerful) |
| `f/` | converge | repeat with condition | `⍥`/`⍢` | ⚠️ | Can simulate |
| `i f\` | n-do scan | - | - | ⚠️ | Compose `⍥` + `\` |

### Special Adverb Overloads

| K Syntax | K Meaning | Uiua Equivalent | Notes |
|----------|-----------|-----------------|-------|
| `C/` | join (string) | - | Use `⊂join` |
| `C\` | split (string) | - | Use partition |
| `I/` | decode (base) | `⊥base` | Uiua has dedicated glyph! |
| `I\` | encode (base) | `°⊥` (un base) | Uiua uses inversion |
| `X'` | binary search | - | Missing in Uiua |

**Critical Missing:**
- Binary search (`X'`) - K's interval index. Very useful for binning/classification.
- Each-prior, each-left, each-right - Uiua uses `⊞table` for outer products but lacks windowing modifiers.

## Semantic Mismatches

### 1. Monadic/Dyadic Overloading

**K's Approach:**
```k
  +3 4 5        / transpose: [3,4,5] -> [[3],[4],[5]]
2++3 4 5        / add: 2+[3,4,5] -> [5,6,7]
```

**Uiua's Approach:**
```uiua
⍉ 3_4_5         # transpose (dedicated glyph)
+ 2 3_4_5       # add (different glyph)
```

**Design Decision:** ASCII K-on-Uiua must disambiguate. Options:
1. Context-based (count stack items) - fragile
2. Explicit prefix (`:+` for monadic) - K6 style
3. Different symbols (K3 style) - breaks compatibility

**Recommendation:** Use `:` prefix for forcing monadic, like K6.

### 2. Array Construction

**K:**
- `!n` creates range `0..n-1`
- `!-n` creates range `-n..-1`
- `!I` creates odometer (cartesian index)

**Uiua:**
- `⇡n` creates range `0..n-1` only
- No built-in odometer

**Gap:** Need to implement odometer in terms of Uiua primitives.

### 3. Type Systems

**K:**
- `@x` returns type atom (`` `i``, `` `f``, `` `c``, etc.)
- Types are first-class values

**Uiua:**
- `type x` returns type name as string
- No type atoms

**Gap:** Different philosophy. K-on-Uiua should use Uiua's approach.

### 4. Grouping & Aggregation

**K's `=x` (group):**
```k
="abracadabra"
/ returns: "abrcd"!(0 3 5 7 10;1 8;2 9;,4;,6)
```

**Uiua's `⊕group`:**
```uiua
⊕∘ ⊛"abracadabra"  # group requires indices from classify
```

**Gap:** Uiua's approach is more verbose but more explicit. Need wrapper function.

## Missing K Primitives (Must Implement)

### High Priority

1. **`=x` (group)** - Critical for data analysis
   ```uiua
   # Implement as:
   Group ← ⊕∘⊛
   ```

2. **`!I` (odometer)** - Cartesian product of ranges
   ```uiua
   # Implement using nested ranges and table
   Odometer ← ⍉⊞⊟⊃(⇡⊢|⇡⊃⊢(↘1))/↘1.⊂⇡⊢
   ```

3. **`X'` (binary search / interval index)** - Binning operation
   ```uiua
   # Need efficient binary search implementation
   # Uiua has ⌕find but not bin search
   ```

4. **`f':` (each-prior)** - Windowed operations
   ```uiua
   # Can implement as:
   EachPrior ← ≡∘ ◫2
   ```

5. **`C\` and `C/` (split/join)** - String operations
   ```uiua
   # Uiua has these but different syntax
   # Map to ⊜partition and fold with ⊂join
   ```

### Medium Priority

6. **`^x` (null check)** - Uiua handles differently
7. **`@x` (type)** - Map to Uiua's `type` function
8. **`.x` (eval)** - Limited in Uiua
9. **Negative ranges** - `!-5` in K
10. **`f/:` and `f\:` (each-right/left)** - Use `⊞table`

### Low Priority (Can Defer)

11. Dict/namespace operations (`!` on dicts)
12. K4/qdb table operations
13. Amend operations (`@[x;i;f]`)
14. Apply operations (`.` family)

## ASCII Syntax Design

### Goals
1. Typeable on standard keyboard
2. Visual similarity to K
3. Unambiguous parsing
4. Maps cleanly to Uiua semantics

### Proposed Syntax

#### Verbs (Monadic/Dyadic)

```
# Use : prefix to force monadic (K6 style)
:+ x        # transpose (not add)
x + y       # add (dyadic)

# Symbols
+ - * %     # arithmetic (same as K and Uiua)
& | < >     # logic/comparison (same)
~ = !       # not/equal/enum (same)
, # _ $ @ . # structural (same)
? ^         # find/except (same)
```

#### Adverbs

```
' / \       # each, reduce, scan (same as K!)
': /: \:    # each-prior, each-right, each-left
```

**Problem:** `/` and `\` are already used by Uiua and work the same way!
**Solution:** Direct passthrough for `/` and `\`. Beautiful!

#### Monadic/Dyadic Disambiguation

**Option 1: Stack-based (context)**
```
+          # if 2 on stack: add, if 1: transpose
```
**Pros:** Terse, matches K
**Cons:** Fragile, hard to parse

**Option 2: Explicit monadic prefix (`:`)** ⭐ RECOMMENDED
```
:+ x       # transpose (forced monadic)
x + y      # add (dyadic by default)
+ x y      # also add (2 args = dyadic)
```
**Pros:** Unambiguous, K6-compatible
**Cons:** Extra character for monadic

**Option 3: Different symbols (K3)**
```
+ flip     # monadic only
+ add      # dyadic only
```
**Pros:** No ambiguity
**Cons:** More symbols to learn

**Decision:** Use Option 2 (`:` prefix). Matches K6, unambiguous.

#### String Literals

```
"hello"    # string (same as K)
`symbol    # symbol (same as K)
```

#### Array Construction

```
1 2 3      # list literal (space-separated, like K)
(1;2;3)    # explicit list with semicolons
!5         # range 0..4 (enum)
!2 3       # odometer [[0,0,0,1,1,1],[0,1,2,0,1,2]]
```

#### Function Definition

```
{x+y}      # lambda with implicit args (same as K)
{[a;b] a*b+1}  # explicit args
```

### Example Translations

#### Example 1: Sum of factorial
**K:**
```k
+/!10      # sum(range(10)) = 0+1+2+...+9 = 45
```

**ASCII-Uiua:**
```
+/!10      # WORKS DIRECTLY! / is reduce, ! is enum
```

**Pure Uiua:**
```uiua
/+⇡10      # same thing
```

#### Example 2: Fibonacci with each-prior

**K:**
```k
{x*x}'!10  # square each: [0,1,4,9,16,25,36,49,64,81]
```

**ASCII-Uiua:**
```
{x*x}'!10  # ' is each, ! is enum
```

**Pure Uiua:**
```uiua
∵(×.)⇡10   # or ×.⇡10 (pervasive)
```

#### Example 3: Each-prior differences

**K:**
```k
-':1 2 3 4 5   # [1, 1, 1, 1, 1] (each-prior subtraction)
```

**ASCII-Uiua:**
```
-':1 2 3 4 5   # need to implement ': as ◫2 windows + subtract
```

**Pure Uiua:**
```uiua
⧅(-)1_2_3_4_5  # tuples modifier (sliding pairs)
```

#### Example 4: Grade (sort indices)

**K:**
```k
<"abracadabra"   # [0,3,5,7,10,1,8,2,9,4,6] (ascending grade)
```

**ASCII-Uiua:**
```
<"abracadabra"   # maps to ⍏rise
```

**Pure Uiua:**
```uiua
⍏"abracadabra"   # rise (grade up)
```

#### Example 5: Group

**K:**
```k
="abracadabra"   # groups indices by character
```

**ASCII-Uiua:**
```
="abracadabra"   # need to implement as ⊕∘⊛
```

**Pure Uiua:**
```uiua
⊕∘⊛"abracadabra" # classify then group
```

## Implementation Strategy

### Phase 1: Core Verbs (Direct Mapping)
Map K verbs that have 1:1 Uiua equivalents:
- `+ - * % < > & | ~ ,` (arithmetic, logic, structural)
- Stack-based execution (right-to-left like K)

### Phase 2: Adverbs (Mostly Direct)
- `/` → direct passthrough to Uiua `/`
- `\` → direct passthrough to Uiua `\`
- `'` → implement as `∵each` or inline

### Phase 3: Disambiguation
- Implement `:` prefix for monadic forcing
- Detect dyadic via stack depth

### Phase 4: Missing Primitives
Implement in pure Uiua:
- `=` (group) → `⊕∘⊛`
- `!I` (odometer) → nested ranges + table
- `':` (each-prior) → `⧅tuples` wrapper
- `/:` `\:` (each-right/left) → `⊞table`
- `X'` (bin search) → custom implementation

### Phase 5: Syntactic Sugar
- Array literals: `1 2 3` → `1_2_3`
- Function syntax: `{x+y}` → bind to Uiua function
- Symbol literals: `` `abc`` → symbol handling

## Open Questions

1. **Negative ranges:** K's `!-5` gives `-5 -4 -3 -2 -1`. Uiua only does positive ranges. Implement or omit?

2. **Dict operations:** K's `!` creates dicts. Uiua has `map` functions. Direct mapping or different abstraction?

3. **Eval:** K's `.` evals strings. Uiua doesn't support runtime eval. Omit or error?

4. **Amend syntax:** K's `@[x;i;f;y]` modifies in place. Uiua uses `⍜under`. Map or different syntax?

5. **Performance:** Some K idioms (like `=x`) may be slower when implemented in Uiua primitives. Acceptable?

## Conclusion

**Feasibility: HIGH** ✅

The mapping is viable because:
1. **Core semantics align:** Both are array languages with similar primitive operations
2. **Adverbs match beautifully:** `/` and `\` work the same way!
3. **Gaps are fillable:** Missing primitives can be implemented in pure Uiua
4. **ASCII is sufficient:** No need for Unicode keyboard support

**Biggest Challenges:**
1. Implementing `=` (group) efficiently
2. Odometer `!I` for cartesian products
3. Binary search `X'` for interval indexing
4. Each-prior/left/right modifiers

**Biggest Wins:**
1. `/` and `\` are identical! 🎉
2. Most arithmetic/logic operators map directly
3. Stack-based execution is natural
4. Can leverage Uiua's powerful modifiers (`⍜under`, `⊞table`, etc.)

**Recommended Approach:**
Build a transpiler that:
- Parses K-like ASCII syntax
- Emits Uiua code with filled-in gaps
- Provides a REPL that feels like K but runs on Uiua

This gives you K's terseness with Uiua's modern features and performance.
