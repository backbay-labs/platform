# Uiua Architecture Analysis for K-ification Fork

**Research Date:** 2026-01-24
**Feasibility Rating:** HIGH (7/10)

## Executive Summary

Uiua's architecture is favorable for forking into K-semantics. The codebase has clean module separation, macro-driven primitives, and well-defined bytecode that can be adapted.

## Key Metrics

| Metric | Value |
|--------|-------|
| Total codebase | 85,250 LOC (Rust) |
| Reusable code | ~65% (55K LOC) |
| Estimated K-fork effort | 85,800 LOC |
| Timeline estimate | 10-12 weeks, 1-2 engineers |

## Architecture Strengths

1. **Clean module separation** - Parser, compiler, runtime are distinct
2. **Macro-driven primitives** - Easy to register new operations
3. **Well-defined bytecode** - Assembly structure is introspectable
4. **System backend trait** - I/O is abstracted and replaceable
5. **Extensive algorithms** - 14.6K LOC of reusable array operations

## Major Challenges

### 1. Type System Mismatch (+15K LOC effort)
- **Uiua**: Runtime-typed, all values are boxed Arrays
- **K**: More static/compile-time typing
- Requires type inference changes

### 2. Inversion System (3,384 LOC to remove)
- Uiua's `un`/`under` operations have no K equivalent
- Recommendation: Accept as feature loss or omit

### 3. Syntax Divergence (11.4K LOC parser rewrite)
- **Uiua**: Glyph-based (⇡, ⊟, ↯)
- **K**: ASCII-based (+, -, *, %, !)
- Need complete lexer/parser replacement

### 4. Modifier/Operator Semantics (2,509 LOC rewrite)
- Different composition rules and fill behavior
- K adverbs work differently from Uiua modifiers

### 5. Broadcasting Rules (1,843 LOC adaptation)
- Uiua: Explicit pervade
- K: Implicit scalar extension

## Component Breakdown

| Component | Uiua LOC | K-Fork LOC | Action |
|-----------|----------|------------|--------|
| Parser/Lexer | 11,386 | 10,400 | Replace glyphs→ASCII |
| Compiler | 8,875 | 10,500 | Rewrite modifiers/types |
| Algorithms | 14,598 | 12,000 | Adapt semantics |
| Runtime/Execution | 4,546 | 3,200 | Refactor |
| Value/Array Types | 3,900 | 4,700 | Add type inference |
| Type Checking | 25,407 | 38,000 | **MAJOR** rewrite |
| Inversion | 3,384 | 0 | Remove entirely |
| Other | 13,554 | 7,000 | Keep/adapt |

## Key Files

### Must Understand First
```
src/value.rs     - Value type system (core data model)
src/array.rs     - Array implementation
parser/src/defs.rs - Primitive definitions (verbs)
```

### Replace Immediately
```
parser/src/lex.rs   → K lexer
parser/src/parse.rs → K parser
src/run_prim.rs     → K primitives
```

### Reuse As-Is
```
src/assembly.rs  - Bytecode structure
src/run.rs       - VM execution loop
src/sys/         - System backend trait (I/O)
```

## Recommended Fork Strategy

### Phase 1: Foundation (Weeks 1-2)
- Remove inversion system
- Rename all glyph references to ASCII
- Replace primitive dispatch macros

### Phase 2: Compiler Adaptation (Weeks 3-5)
- Rewrite modifier system for K adverbs
- Add K-style scoping (global by default)
- Implement right-to-left evaluation

### Phase 3: Algorithm Library (Weeks 6-8)
- Adapt monadic/dyadic operation semantics
- Rewrite broadcasting for K semantics
- Implement grade, group, cut, etc.

### Phase 4: Integration (Weeks 9-10)
- K-compatible FFI/embedding API
- REPL with K syntax
- Test suite from k-semantics-spec

## Stack vs Applicative Model

**Critical question**: Can we keep Uiua's stack-based VM internally while presenting K's applicative syntax externally?

**Answer**: Possibly. The parser could desugar K syntax to stack operations:
```
K:     +/ 1 2 3 4
Stack: [1 2 3 4] reduce(+)
```

This would minimize VM changes but requires careful parser design.

## Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| Type system incompatibility | Medium | High | Start with runtime typing |
| Performance regression | Medium | Medium | Keep SIMD paths |
| Scope creep | High | Medium | Define minimal K subset |
| Upstream divergence | Low | Low | Fork completely, don't track |

## Conclusion

Forking Uiua for K-ification is **feasible** with moderate effort. The main work is:
1. Parser replacement (ASCII verbs)
2. Evaluation order (right-to-left)
3. Primitive semantics alignment

The VM, array algorithms, and system backend can largely be reused.
