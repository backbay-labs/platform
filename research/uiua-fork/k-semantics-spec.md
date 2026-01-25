# K Language Semantics Specification

**Version:** 1.0
**Target Dialect:** K6-like (hybrid K3/K6)
**Date:** 2026-01-24
**Purpose:** Minimal semantics specification for Uiua fork targeting K-like array language

---

## 1. Target Dialect Definition

### 1.1 Which K Version?

This specification targets a **minimal K6-inspired dialect** with selective K3 compatibility where practical.

**Rationale:**
- **K6** (ngn/k) provides the cleanest, most minimal semantics (23 primitives)
- **K3** (Kona) has better documentation and is more accessible for learning
- **Hybrid approach**: Use K6 as the semantic foundation, borrowing K3 syntax where it improves clarity

**What we target:**
- K6 evaluation model (right-to-left, no operator precedence)
- K6 type system (atoms, lists, dictionaries, functions)
- K6 core primitives (verbs and adverbs)
- Simplified I/O verbs (fewer than full K implementations)

### 1.2 Core vs Extended Primitives

**CORE (Required for MVP):**

**Verbs (19 essential):**
```
:  assign/return
+  flip/plus
-  negate/minus
*  first/times
%  reciprocal/divide
!  enumerate/mod-dict
&  where/min
|  reverse/max
<  grade-up/less-than
>  grade-down/greater-than
=  group/equal
~  not/match
,  enlist/join
^  null/fill
#  count/take-reshape
_  floor/drop-cut
$  string/cast
?  unique-random/find
@  type/at-index
```

**Adverbs (6 essential):**
```
'   each (map)
/   over (fold/reduce)
\   scan (running fold)
':  each-prior
/:  each-right
\:  each-left
```

**EXTENDED (Optional for future expansion):**
```
.  eval/apply (n-adic application)
```

### 1.3 Intentional Omissions

The following are **intentionally omitted** to maintain minimalism:

**Omitted from full K:**
- Temporal types (date, time, datetime, timestamp)
- Database features (table joins, SQL-like operations)
- Network I/O verbs (`3:`, `4:`)
- Complex I/O beyond basic file read/write
- Pretty-printing for tables
- Named/unicode verbs (stick to ASCII)
- Reserved functions (`_sin`, `_cos`, etc.) - use standard library instead

**Why omit these?**
- Temporal types add complexity without core value for array semantics
- Database features are orthogonal to array computation
- Network I/O is environment-dependent
- Focus on pure computation first, I/O second

---

## 2. Core Semantics

### 2.1 Right-to-Left Evaluation

K has **no operator precedence**. All expressions evaluate strictly **right-to-left**.

**Rule:** Start at the rightmost element and work left, applying each verb to its arguments.

**Examples:**
```k
2 + 3 * 4     / = 2 + (3 * 4) = 2 + 12 = 14
              / NOT (2 + 3) * 4 = 20

10 - 5 - 2    / = 10 - (5 - 2) = 10 - 3 = 7
              / NOT (10 - 5) - 2 = 3

+/1 2 3       / = +/ applied to (1 2 3)
              / First: 1 2 3 is the noun
              / Then: / is the adverb applied to +
              / Then: (+/) is applied to the list
              / Result: 6
```

**Parentheses override evaluation order:**
```k
(2 + 3) * 4   / = 5 * 4 = 20
```

**Practical implication:** When reading K code, mentally parse from right to left.

### 2.2 Verb Valence Resolution

Every verb in K can have up to **two forms**:
- **Monadic** (1 argument): `f x` or `f[x]`
- **Dyadic** (2 arguments): `x f y` or `f[x;y]`

**Resolution rules:**

1. **Dyadic form takes precedence** when two arguments are available
2. **Monadic form** is used when only one argument is available
3. **Colon suffix** (`:`) forces monadic interpretation: `f: x`

**Examples:**

```k
/ Monadic -
-5            / negate: -5

/ Dyadic -
10 - 5        / subtract: 5

/ Monadic +
+(1 2;3 4)    / flip (transpose): (1 3;2 4)

/ Dyadic +
1 2 + 3 4     / add: 4 6

/ Force monadic with :
+: 1 2 3 4    / flip, even if it looks dyadic in context
```

**Adverbs always take one argument (a verb) and return a new verb:**
```k
+/            / reduce with plus (sum function)
-\            / scan with negate (running negation)
*'            / each multiply (map multiply)
```

### 2.3 Adverb Binding Rules

Adverbs bind to the **verb immediately to their left**.

**Binding precedence:**
1. Adverbs bind tighter than verb application
2. Multiple adverbs stack: `f'/` = each then reduce

**Examples:**

```k
+/1 2 3 4     / (+ /) applied to (1 2 3 4)
              / +/ is the derived verb "sum"
              / Result: 10

#'(1 2;3 4 5) / (# ') applied to list
              / #' is "count each"
              / Result: 2 3

*/'(1 2;3 4)  / (* / ') applied to list
              / first: *' = multiply-each
              / then: (*')/ = reduce with multiply-each
              / Result: nested product
```

**Stacking adverbs:**
```k
+/'(1 2 3;4 5 6)  / sum-each: (6;15)
                   / ' binds to +, creating +' (add-each)
                   / / binds to +', creating +/' (sum-each)
```

### 2.4 Noun Types

K has **four fundamental types**:

#### 2.4.1 Atoms

**Definition:** Indivisible scalar values.

**Atom types:**
- **Integer**: `42`, `-17`, `0`
- **Float**: `3.14`, `-2.5`, `1e6`, `0n` (null float)
- **Character**: `"a"`, `"Z"`, `" "`
- **Symbol**: `` `symbol``, `` `hello``

**Type checking:**
```k
@42           / type: "i" (integer) or 0 (type code)
@3.14         / type: "f" (float) or 1
@"a"          / type: "c" (char) or 2
@`sym         / type: "s" (symbol) or 3
```

**Atom test:**
```k
0=@x          / 1 if x is atom, 0 if list (in some K dialects)
```

#### 2.4.2 Lists

**Definition:** Ordered sequence of items (atoms or lists).

**List types:**
- **Simple list**: All items are atoms: `1 2 3 4`
- **Homogeneous list**: All atoms same type: `1 2 3` (integers)
- **Heterogeneous list**: Mixed atom types: `(1;2.5;"a")`
- **Nested list**: Contains sublists: `(1 2;3 4;5 6)`

**List construction:**
```k
1 2 3 4           / space-separated numeric stranding
(1;2;3;4)         / semicolon-separated general list
!5                / enumerate: 0 1 2 3 4
,1                / enlist: make atom into 1-item list
```

**Empty list:**
```k
()                / empty list
!0                / empty list via enumerate
```

**List rank and depth:**
- **Rank** and **depth** are unified in K (unlike APL)
- Atoms have depth 0
- Simple lists have depth 1
- Nested lists have depth 2+

```k
1 2 3             / depth 1
(1 2;3 4)         / depth 2
(1;(2;(3;4)))     / depth varies by path
```

#### 2.4.3 Dictionaries

**Definition:** Mapping from keys to values.

**Dictionary construction:**
```k
`a`b`c!1 2 3      / keys: `a`b`c, values: 1 2 3
                   / Result: `a`b`c!(1;2;3)

!0                / empty dict (in some contexts)
```

**Dictionary access:**
```k
d:`a`b!10 20
d[`a]             / 10
d `a              / 10 (alternate syntax)
```

**Keys and values:**
```k
!d                / keys: `a`b
d[]               / values: 10 20 (in some dialects)
```

**Dictionaries are functions:**
```k
d:`a`b!10 20
d `a              / apply dict as function: 10
```

#### 2.4.4 Functions

**Definition:** First-class values that can be applied to arguments.

**Function types:**
- **Primitive verbs**: `+`, `-`, `*`, etc.
- **Derived verbs**: `+/`, `*'`, etc.
- **Lambdas**: `{x+1}`, `{x+y}`
- **Projections**: `10+` (partial application)

**Lambda syntax:**
```k
{x}               / identity function
{x+1}             / increment
{x+y}             / dyadic add
{x+y+z}           / triadic add
{[a;b;c]a+b*c}    / named parameters (optional)
```

**Implicit parameters:**
- `x` = first argument
- `y` = second argument
- `z` = third argument

**Projection (partial application):**
```k
10+               / function that adds 10
(10+) 5           / 15
```

**Functions as values:**
```k
f:{x*x}           / assign function to variable
f 5               / 25
(+;-;*)           / list of functions
```

---

## 3. Primitive Reference

### 3.1 Verb Semantics Table

| Verb | Monadic | Dyadic | Examples |
|------|---------|--------|----------|
| `:` | return | assign | `x:5` assigns 5 to x |
| `+` | flip (transpose) | plus | `+(1 2;3 4)` → `(1 3;2 4)` |
| `-` | negate | minus | `-5` → `-5`, `10-3` → `7` |
| `*` | first | times | `*1 2 3` → `1`, `2*3` → `6` |
| `%` | reciprocal | divide | `%4` → `0.25`, `10%2` → `5` |
| `!` | enumerate/mod | mod/dict | `!5` → `0 1 2 3 4`, `5!3` → `2` |
| `&` | where | min/and | `&1 0 1 1 0` → `0 2 3` |
| `\|` | reverse | max/or | `\|1 2 3` → `3 2 1` |
| `<` | grade-up | less-than | `<3 1 2` → `1 2 0` |
| `>` | grade-down | greater-than | `>3 1 2` → `0 2 1` |
| `=` | group | equal | `="abaac"` → dict |
| `~` | not | match | `~1` → `0`, `1 2~1 2` → `1` |
| `,` | enlist | join | `,5` → `,5`, `1 2,3 4` → `1 2 3 4` |
| `^` | null (sort) | fill/except | `^1 0 3 2` → `0 1 2 3` |
| `#` | count | take/reshape | `#1 2 3` → `3`, `5#2` → `2 2 2 2 2` |
| `_` | floor | drop/cut | `_3.7` → `3`, `2_1 2 3 4` → `3 4` |
| `$` | string (format) | cast/pad | `$123` → `"123"` |
| `?` | unique/random | find | `?1 2 1 3` → `1 2 3` |
| `@` | type | at-index | `@42` → `"i"`, `(1 2 3)@1` → `2` |

**Notes:**
- Some monadics have variant semantics across K dialects (e.g., `^` for null vs sort)
- We target K6 semantics where available, falling back to K3 where clearer

### 3.2 Detailed Verb Behavior

#### 3.2.1 `:` Assign/Return

**Monadic:** Return value (exit function early)
```k
f:{:10; 20}       / returns 10, never reaches 20
```

**Dyadic:** Assign value to variable
```k
x:42              / assign 42 to x
a:b:c:0           / chain assignment: a=b=c=0
```

**Scope:**
- Assignment is **global by default** in REPL
- Inside functions, assignment is **local** unless forced global

#### 3.2.2 `+` Flip/Plus

**Monadic:** Transpose (flip rows and columns)
```k
+(1 2;3 4)        / (1 3;2 4)
+(1 2 3;4 5 6)    / (1 4;2 5;3 6)
```

**Dyadic:** Add (element-wise)
```k
1 2 3 + 4 5 6     / 5 7 9
10 + 5            / 15
```

**Conforming extension:**
```k
1 + 2 3 4         / 3 4 5 (scalar extends)
```

#### 3.2.3 `-` Negate/Minus

**Monadic:** Negate
```k
-5                / -5
-1 2 3            / -1 -2 -3
```

**Dyadic:** Subtract
```k
10 - 3            / 7
5 4 3 - 1 2 3     / 4 2 0
```

#### 3.2.4 `*` First/Times

**Monadic:** First element
```k
*1 2 3            / 1
*()               / error or null (empty list)
*(1 2;3 4)        / 1 2 (first sublist)
```

**Dyadic:** Multiply
```k
2 * 3             / 6
1 2 3 * 4 5 6     / 4 10 18
```

#### 3.2.5 `%` Reciprocal/Divide

**Monadic:** Reciprocal
```k
%4                / 0.25
%2                / 0.5
```

**Dyadic:** Divide
```k
10 % 2            / 5
9 % 4             / 2.25
```

**Division by zero:** Returns infinity `0w` or null `0n` (dialect-dependent)

#### 3.2.6 `!` Enumerate/Mod-Dict

**Monadic:** Enumerate (create range)
```k
!5                / 0 1 2 3 4
!0                / () (empty list)
!3                / 0 1 2
```

**Dyadic (integer left):** Modulo
```k
5 ! 12            / 2 (12 mod 5)
3 ! 10            / 1
```

**Dyadic (list left):** Create dictionary
```k
`a`b`c ! 1 2 3    / `a`b`c!(1;2;3)
```

#### 3.2.7 `&` Where/Min

**Monadic:** Where (indices of non-zero elements)
```k
&1 0 1 1 0        / 0 2 3
&3                / 0 0 0 (replicate index)
&3 1 2            / 0 0 0 1 2 2
```

**Dyadic:** Minimum / AND
```k
3 & 5             / 3
1 2 3 & 3 2 1     / 1 2 1
1 0 1 & 1 1 0     / 1 0 0 (logical AND)
```

#### 3.2.8 `|` Reverse/Max

**Monadic:** Reverse
```k
|1 2 3            / 3 2 1
|"abc"            / "cba"
|(1 2;3 4)        / (3 4;1 2)
```

**Dyadic:** Maximum / OR
```k
3 | 5             / 5
1 2 3 | 3 2 1     / 3 2 3
1 0 1 | 0 1 0     / 1 1 1 (logical OR)
```

#### 3.2.9 `<` Grade-Up/Less-Than

**Monadic:** Grade-up (indices that would sort ascending)
```k
<3 1 4 1 5        / 1 3 0 2 4
<"cab"            / 2 0 1
```

**Usage for sorting:**
```k
x:3 1 4 1 5
x[<x]             / 1 1 3 4 5 (sorted)
```

**Dyadic:** Less-than comparison
```k
3 < 5             / 1 (true)
5 < 3             / 0 (false)
1 2 3 < 2 2 2     / 1 0 0
```

#### 3.2.10 `>` Grade-Down/Greater-Than

**Monadic:** Grade-down (indices that would sort descending)
```k
>3 1 4 1 5        / 4 2 0 1 3
```

**Dyadic:** Greater-than comparison
```k
5 > 3             / 1
3 > 5             / 0
```

#### 3.2.11 `=` Group/Equal

**Monadic:** Group (create dict mapping unique values to their indices)
```k
="abracadabra"    / "abrcd"!(0 3 5 7 10;1 8;2 9;,4;,6)
=1 2 1 3 2        / 1 2 3!(0 2;1 4;,3)
```

**Dyadic:** Equal comparison
```k
3 = 3             / 1
3 = 5             / 0
1 2 3 = 1 2 4     / 1 1 0
```

#### 3.2.12 `~` Not/Match

**Monadic:** Logical NOT
```k
~1                / 0
~0                / 1
~1 0 1            / 0 1 0
```

**Dyadic:** Deep equality (match)
```k
1 2 ~ 1 2         / 1 (match)
1 2 ~ 1 3         / 0 (no match)
(1 2;3 4) ~ (1 2;3 4)  / 1
```

**Difference from `=`:**
- `=` is element-wise comparison (returns list)
- `~` is deep equality (returns single boolean)

#### 3.2.13 `,` Enlist/Join

**Monadic:** Enlist (make 1-item list)
```k
,5                / ,5 (list with one item)
,1 2 3            / ,1 2 3 (list of one list)
```

**Dyadic:** Join (concatenate)
```k
1 2 , 3 4         / 1 2 3 4
"ab" , "cd"       / "abcd"
```

#### 3.2.14 `^` Null/Fill

**Monadic:** Null check / Sort (dialect-dependent)
```k
/ K6: null check
^0n               / 1 (is null)
^42               / 0 (not null)

/ Some dialects: ascending sort
^3 1 4 1 5        / 1 1 3 4 5
```

**Dyadic:** Fill nulls / Except
```k
/ Fill nulls with default
1 2 0n 4 ^ 0      / 1 2 0 4

/ Except (remove y from x)
1 2 3 4 ^ 2 4     / 1 3
```

#### 3.2.15 `#` Count/Take-Reshape

**Monadic:** Count (length)
```k
#1 2 3 4          / 4
#"abc"            / 3
#()               / 0
```

**Dyadic:** Take or Reshape
```k
/ Take n elements
3 # 1 2 3 4 5     / 1 2 3
5 # 1 2           / 1 2 1 2 1 (wrap around)

/ Reshape (when left is list)
2 3 # !6          / (0 1 2;3 4 5)
```

#### 3.2.16 `_` Floor/Drop-Cut

**Monadic:** Floor
```k
_3.7              / 3
_-2.3             / -3
_1 2.5 3.9        / 1 2 3
```

**Dyadic:** Drop or Cut
```k
/ Drop n elements
2 _ 1 2 3 4       / 3 4

/ Cut at indices
2 5 _ !10         / (2 3 4;5 6 7 8 9)
```

#### 3.2.17 `$` String/Cast

**Monadic:** Convert to string
```k
$123              / "123"
$3.14             / "3.14"
$`sym             / "sym"
```

**Dyadic:** Cast or Pad
```k
/ Cast type
"i"$"123"         / 123 (string to int)
"f"$"3.14"        / 3.14 (string to float)
```

#### 3.2.18 `?` Unique-Random/Find

**Monadic:** Unique (distinct) or Random
```k
/ Unique
?1 2 1 3 2        / 1 2 3
?"abracadabra"    / "abrcd"

/ Random (when arg is integer)
?10               / random float [0,10)
-10?100           / 10 distinct random ints [0,100)
```

**Dyadic:** Find (index of y in x)
```k
1 2 3 ? 2         / 1 (index of 2)
"abcd" ? "c"      / 2
1 2 3 ? 9         / 3 (not found = length)
```

#### 3.2.19 `@` Type/At-Index

**Monadic:** Type
```k
@42               / 0 or "i" (integer type)
@3.14             / 1 or "f" (float)
@"a"              / 2 or "c" (char)
@`sym             / 3 or "s" (symbol)
@1 2 3            / 0 or "I" (integer list)
```

**Dyadic:** Index (apply at)
```k
1 2 3 @ 1         / 2
"abc" @ 0         / "a"
(`a`b!10 20) @ `a / 10
```

**Function application:**
```k
{x+1} @ 5         / 6 (apply function)
```

### 3.3 Adverb Semantics

#### 3.3.1 `'` Each (Map)

**Signature:** `f' x` → apply `f` to each element of `x`

**Monadic:**
```k
-'1 2 3           / -1 -2 -3
#'(1 2;3 4 5)     / 2 3
```

**Dyadic:**
```k
1 2 3 +'4 5 6     / 5 7 9 (same as +, but explicit)
```

**Nested application:**
```k
(+;-;*)'3 4 5     / 7 -1 20 (apply each function)
```

#### 3.3.2 `/` Over (Reduce/Fold)

**Signature:** `f/ x` → fold left-to-right with `f`

**Reduce list:**
```k
+/1 2 3 4         / 10 (sum)
*/1 2 3 4         / 24 (product)
,/("a";"b";"c")   / "abc" (join all)
```

**With seed:**
```k
100+/1 2 3        / 106 (fold with initial 100)
```

**Converge (repeat until stable):**
```k
{x%2}/100         / converge: keep halving until no change
```

**For (repeat n times):**
```k
5{x*2}/1          / repeat 5 times: 32
```

#### 3.3.3 `\` Scan (Running Fold)

**Signature:** `f\ x` → return all intermediate fold results

**Running sum:**
```k
+\1 2 3 4         / 1 3 6 10 (cumulative sum)
```

**Running product:**
```k
*\1 2 3 4         / 1 2 6 24
```

**Running max:**
```k
|\3 1 4 1 5       / 3 3 4 4 5
```

#### 3.3.4 `':` Each-Prior

**Signature:** `f': x` → apply `f` to consecutive pairs

**Differences:**
```k
-':5 2 9 3        / 5 -3 7 -6 (each minus prior)
```

**With default:**
```k
0-':5 2 9 3       / 5 -3 7 -6 (same, explicit first)
```

**Windows:**
```k
,':1 2 3 4        / (,1;1 2;2 3;3 4)
```

#### 3.3.5 `/:` Each-Right

**Signature:** `x f/: y` → for each item in y, apply `f[x;y_i]`

**Example:**
```k
1 2 +/:10 20      / (11 21;12 22)
                   / = (1+10 20; 2+10 20)
```

#### 3.3.6 `\:` Each-Left

**Signature:** `x f\: y` → for each item in x, apply `f[x_i;y]`

**Example:**
```k
1 2 +\:10 20      / (11 12;21 22)
                   / = (1 2+10; 1 2+20)
```

---

## 4. Execution Model

### 4.1 REPL Behavior

**Read-Eval-Print Loop:**

1. **Read:** Parse input line as expression
2. **Eval:** Evaluate expression right-to-left
3. **Print:** Display result (unless terminated with `;`)
4. **Loop:** Wait for next input

**Suppressing output:**
```k
x:42              / no output (assignment)
42;               / no output (semicolon)
42                / output: 42
```

**Multi-line input:**
```k
/ Use \ at end of line to continue
x:1+2+\
  3+4             / x = 10
```

**REPL-specific variables:**
```k
\                 / help (dialect-dependent)
\\                / exit
```

### 4.2 Script Execution

**File structure:**
```k
/ comment
x:42              / top-level assignment
f:{x+y}           / function definition
f[10;20]          / expression (result not printed in script)
```

**Execution order:**
- Parse entire file
- Execute top-to-bottom
- No output unless explicit (e.g., `0:` I/O verb)

**Running scripts:**
```
k script.k        / execute script
k                 / then enter REPL with definitions loaded
```

### 4.3 Error Handling

**Error types:**

1. **Type error:** Incompatible types
   ```k
   "abc" + 1       / type error
   ```

2. **Length error:** Mismatched lengths
   ```k
   1 2 + 3 4 5     / length error (2 vs 5)
   ```

3. **Rank error:** Incompatible ranks/shapes
   ```k
   (1 2;3 4) + 5 6 / rank error
   ```

4. **Domain error:** Invalid input for operation
   ```k
   %0              / domain error (divide by zero)
   ```

5. **Index error:** Out of bounds
   ```k
   (1 2 3)@10      / index error
   ```

6. **Syntax error:** Parse failure
   ```k
   1 + +           / syntax error
   ```

**Error reporting:**
```
error_type
  expression
    ^
```

**Error recovery:**
- REPL: Print error, continue
- Script: Halt execution (or continue if error handler defined)

**No exception handling** in minimal K (some dialects add `.z.pg` global error trap)

---

## 5. Test Cases (Conformance Suite)

### 5.1 Golden Examples (Primitives)

**Assignment:**
```k
x:42
x             / → 42
```

**Arithmetic:**
```k
2+3           / → 5
10-3          / → 7
2*3           / → 6
10%2          / → 5
```

**Monadic arithmetic:**
```k
-5            / → -5
%4            / → 0.25
*1 2 3        / → 1
```

**Enumerate:**
```k
!5            / → 0 1 2 3 4
!0            / → ()
```

**List operations:**
```k
#1 2 3        / → 3
|1 2 3        / → 3 2 1
,5            / → ,5
1 2,3 4       / → 1 2 3 4
```

**Grade/sort:**
```k
<3 1 4 1 5    / → 1 3 0 2 4
x:3 1 4 1 5
x[<x]         / → 1 1 3 4 5
```

**Group:**
```k
="aaa"        / → ,"a"!,0 1 2
```

**Where:**
```k
&1 0 1 1 0    / → 0 2 3
&3            / → 0 0 0
```

**Adverbs:**
```k
+/1 2 3 4     / → 10
+\1 2 3 4     / → 1 3 6 10
-'1 2 3       / → -1 -2 -3
-':5 2 9 3    / → 5 -3 7 -6
```

**Lambdas:**
```k
{x+1}5        / → 6
{x+y}[10;20]  / → 30
```

### 5.2 Edge Cases

**Empty lists:**
```k
#()           / → 0
+/()          / → 0 (identity for +)
*/()          / → 1 (identity for *)
*()           / → error or null
```

**Type coercion:**
```k
1 + 1.5       / → 2.5 (int → float)
"a" + 1       / → error (no implicit coercion)
```

**Length mismatches:**
```k
1 + 2 3       / → 3 4 (scalar extension)
1 2 + 3 4 5   / → length error
```

**Nested structures:**
```k
+(1 2;3 4)    / → (1 3;2 4)
#'(1 2;3 4 5) / → 2 3
```

**Division by zero:**
```k
1%0           / → 0w (infinity) or error
0%0           / → 0n (null) or error
```

**Index out of bounds:**
```k
(1 2 3)@10    / → error or null
```

**Null handling:**
```k
^0n           / → 1 (is null)
^42           / → 0 (not null)
0n+1          / → 0n (null propagates)
```

**Unicode:**
```k
"hello"       / ASCII chars
"こんにちは"  / UTF-8 support (dialect-dependent)
```

### 5.3 Conformance Test Suite

**Minimal test harness:**
```k
/ test: description, expression, expected
test:{[desc;expr;expect]
  result:expr[];
  match:result~expect;
  $[match; "PASS: "; "FAIL: "], desc}

/ tests
test["add";        {2+3};           5]
test["sum";        {+/1 2 3 4};     10]
test["grade up";   {<3 1 4 1 5};    1 3 0 2 4]
test["each";       {-'1 2 3};       -1 -2 -3]
test["flip";       {+(1 2;3 4)};    (1 3;2 4)]
```

**Test categories:**
1. **Primitive verbs** (monadic and dyadic for each of 19 verbs)
2. **Primitive adverbs** (each, over, scan, each-prior, each-left, each-right)
3. **Edge cases** (empty lists, nulls, type coercion)
4. **Evaluation order** (right-to-left)
5. **Lambdas and application**
6. **Dictionaries**
7. **Error conditions**

**Minimum passing score:** 95% of core tests (primitive tests are mandatory)

---

## 6. I/O Verbs (Optional Extension)

**Minimal I/O for practical use:**

### 6.1 `0:` Read/Write Text

**Read file:**
```k
0: "file.txt"     / → list of lines
```

**Write file:**
```k
"file.txt" 0: data / write data to file
```

**Parse CSV:**
```k
("S*";",") 0: "data.csv"  / parse with types
```

### 6.2 `1:` Read/Write Binary

**Read binary:**
```k
1: "file.bin"     / → byte array
```

**Write binary:**
```k
"file.bin" 1: bytes
```

### 6.3 Display (stdout)

**K6 uses backtick I/O:**
```k
`0: "Hello"       / print with newline
`1: "Hello"       / print without newline
```

**Alternative (simpler):**
```k
`"Hello"          / print to stdout (implicit)
```

---

## 7. Design Decisions and Rationale

### 7.1 Why K6 over K3?

**Advantages of K6:**
- **Simpler:** 23 primitives vs K3's larger set
- **Cleaner semantics:** Fewer special cases
- **Better documentation:** ngn/k tutorial ecosystem
- **Modern:** Designed with hindsight from K3/K4/K5

**Compromises:**
- **Less mature:** K3 (Kona) is production-tested
- **Fewer resources:** K3 has more historical documentation
- **Compatibility:** K6 code won't run on K3 systems

**Hybrid solution:** Use K6 semantics, borrow K3 syntax where clearer.

### 7.2 Minimal vs Full K

**Omitted from full K:**
- **Temporal types:** Add complexity, not essential for array semantics
- **Database features:** Orthogonal to core language
- **Extended I/O:** Network, async, etc. - add later if needed
- **Reserved functions:** Math functions can be library code

**Included:**
- **Core primitives:** 19 verbs + 6 adverbs
- **Essential types:** atoms, lists, dicts, functions
- **Basic I/O:** Read/write files (optional extension)
- **REPL:** Interactive development essential

### 7.3 Evaluation Strategy

**Right-to-left** chosen for:
- **Simplicity:** No operator precedence table
- **Consistency:** Same rule everywhere
- **Composability:** Natural function composition

**Tradeoff:** Unfamiliar to most programmers (trained on left-to-right)

### 7.4 Type System

**Unified rank/depth** (vs APL's separate concepts):
- **Simpler:** One concept instead of two
- **Flexible:** Nested lists handle all cases
- **Tradeoff:** Slightly less efficient for true multi-dimensional arrays

**First-class functions:**
- **Essential:** Enables adverbs, higher-order programming
- **Consistent:** Functions are values like any other

---

## 8. Implementation Notes

### 8.1 Parsing

**Tokenization:**
1. Whitespace separates tokens (except in strings)
2. Verbs are single characters: `+ - * % ! & | < > = ~ , ^ # _ $ ? @ . :`
3. Adverbs are: `' / \ and combinations`
4. Numbers: `42`, `3.14`, `1e6`, `0n`, `0w`
5. Strings: `"hello"`
6. Symbols: `` `symbol``
7. Lists: `(1;2;3)` or `1 2 3`
8. Lambdas: `{x+y}`

**Grammar (simplified BNF):**
```
expr    := noun | verb | adverb | application
noun    := number | string | symbol | list | lambda
list    := '(' exprs ')' | exprs
exprs   := expr (';' expr)*
verb    := '+' | '-' | '*' | ...
adverb  := "'" | '/' | '\' | "':" | "/:" | "\:"
application := expr expr | expr '[' exprs ']'
lambda  := '{' exprs '}'
```

**Evaluation:**
1. Parse tokens into AST
2. Evaluate right-to-left
3. Resolve verb valence based on argument count
4. Apply adverbs to verbs before application

### 8.2 Performance Considerations

**Vector operations:**
- Primitives should operate on entire arrays (no element-wise loops in interpreter)
- Use SIMD where available

**Memory layout:**
- Homogeneous arrays: contiguous memory (fast)
- Heterogeneous/nested: boxed (slower, more flexible)

**Lazy evaluation:**
- Not required for MVP
- Can add later for operations like `!1000000000`

### 8.3 Error Messages

**Good error message:**
```
length error
  1 2 + 3 4 5
      ^
  left:  2 elements
  right: 5 elements
```

**Bad error message:**
```
error
```

**Balance:** K tradition is terse errors, but helpful errors aid learning.

---

## 9. Future Extensions

**Not in MVP, but possible:**

### 9.1 Additional Primitives

- `.` (dot): General apply (n-adic)
- `?` extensions: Probabilistic operations
- `$` extensions: More type casts

### 9.2 Advanced Features

- **Error handling:** `.z.pg` global error trap
- **Namespaces:** `.pkg.fn` syntax
- **Modules:** Import/export system
- **Debugging:** Trace, breakpoints

### 9.3 Optimizations

- **JIT compilation:** Hot loop optimization
- **Parallel primitives:** Auto-parallelize reductions
- **Lazy sequences:** Infinite lists

---

## 10. Comparison to Other Array Languages

### K vs APL

| Feature | K | APL |
|---------|---|-----|
| Syntax | ASCII | Unicode glyphs |
| Rank model | Unified depth | Separate rank |
| Right-to-left | Yes | Yes |
| Verbs/Adverbs | Yes | Yes |
| First-class fns | Yes | Yes |
| Terseness | Very high | High |

### K vs J

| Feature | K | J |
|---------|---|-----|
| Syntax | Symbols | ASCII digraphs |
| Rank model | Depth | Rank |
| Trains | No (explicit composition) | Yes |
| Hooks/Forks | No | Yes |

### K vs BQN

| Feature | K | BQN |
|---------|---|-----|
| Syntax | ASCII | Unicode |
| Functions | Verbs | Functions |
| Modifiers | Adverbs | 1-modifiers, 2-modifiers |
| Arrays | Nested lists | True multi-dimensional |

---

## 11. References

### Primary Sources

- [ngn/k](https://codeberg.org/ngn/k) - K6 implementation
- [Kona](https://github.com/kevinlawler/kona) - K3 implementation
- [What about k?](https://xpqz.github.io/kbook/Introduction.html) - K tutorial book
- [K Language Wiki - Primitives](https://wiki.k-language.dev/wiki/Primitives)
- [APL Wiki - K](https://aplwiki.com/wiki/K)

### Tutorials

- [razetime's ngn/k Tutorial](https://github.com/razetime/ngn-k-tutorial)
- [K Tutorial Gist](https://gist.github.com/razetime/f6713f488bc26a3b618e85ba0f8069de)
- [K for Joy Programmers](https://nsl.com/papers/k.htm)

### Historical K Documentation

- [K Reference Manual (K2)](https://nsl.com/k/training/kreflite.pdf)
- [Learning K by Idiom](https://nsl.com/papers/idioms_K3.pdf)
- [Remarks on Style](https://nsl.com/papers/style.pdf)

### Research

- [K Programming Language - Wikipedia](https://en.wikipedia.org/wiki/K_(programming_language))
- [Comparing J and K Arrays](https://www.nicholasmhancock.com/posts/comparing-j-k-arrays/)
- [Array-Oriented Language with Static Rank Polymorphism](https://www.ccs.neu.edu/home/jrslepak/typed-j.pdf)

---

## Appendix A: Quick Reference Card

```
VERBS
:  assign/return     +  flip/plus        -  negate/minus
*  first/times       %  reciprocal/div   !  enumerate/mod-dict
&  where/min         |  reverse/max      <  grade-up/lt
>  grade-down/gt     =  group/equal      ~  not/match
,  enlist/join       ^  null/fill        #  count/take-reshape
_  floor/drop-cut    $  string/cast      ?  unique-random/find
@  type/at-index

ADVERBS
'   each             /   over (reduce)   \   scan
':  each-prior       /:  each-right      \:  each-left

TYPES
integer    42
float      3.14
char       "a"
symbol     `sym
list       1 2 3 or (1;2;3)
dict       `a`b!1 2
lambda     {x+y}

EXAMPLES
!10              / 0 1 2 3 4 5 6 7 8 9
+/!10            / 45 (sum 0..9)
{x*x}'1 2 3      / 1 4 9 (square each)
<3 1 4 1 5       / 1 3 0 2 4 (grade up)
```

---

## Appendix B: Example Programs

### Fibonacci

```k
/ Recursive
fib:{$[x<2;x;+/o'x-1 2]}
fib 10            / 55

/ Iterative (scan)
fibN:{(x(|+\)\1 1)[;1]}
fibN 10           / 0 1 1 2 3 5 8 13 21 34 55
```

### Quicksort

```k
qsort:{$[2>#x;x;,/(_f x@&x<p),x@&x=p,_f x@&x>p:x@#x]}
qsort 3 1 4 1 5 9 2 6  / 1 1 2 3 4 5 6 9
```

### Prime Numbers (Sieve)

```k
primes:{x@&~|/x!/:x}
primes 2_!20      / 2 3 5 7 11 13 17 19
```

### Histogram

```k
hist:{m@'!1+|/m:|/'=x}
hist "abracadabra"
/ a: 5
/ b: 2
/ r: 2
/ c: 1
/ d: 1
```

### Moving Average

```k
mavg:{(+/'x#':y)%x}
mavg[3;1 2 3 4 5]  / 2 3 4 (3-period moving average)
```

---

**End of K Semantics Specification v1.0**
