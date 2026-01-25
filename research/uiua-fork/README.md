# Uiua Fork Research

**Research Date:** 2026-01-24
**Status:** Planning phase

## Overview

This directory contains research and specifications for forking [Uiua](https://www.uiua.org/) to target a minimal K-like array language instead of stack-based semantics.

**Goal:** Create a K dialect implementation by leveraging Uiua's existing infrastructure (bytecode VM, standard library structure, LSP, formatter) while replacing the stack-based semantics with K's register-based model.

## Contents

- **[k-semantics-spec.md](./k-semantics-spec.md)** - Complete K language semantics specification

## What is Uiua?

Uiua is a modern stack-based array programming language with:
- Clean Rust implementation (~30k LOC)
- Bytecode interpreter with JIT potential
- Excellent tooling (LSP, formatter, playground)
- Strong array primitives
- Growing community

## Why Fork Uiua?

**Advantages:**
1. **Mature infrastructure** - VM, parser, tooling already built
2. **Active development** - Modern, well-maintained codebase
3. **Array DNA** - Already designed for array operations
4. **Rust** - Memory-safe, fast, embeddable
5. **Good UX** - Formatter, LSP, error messages

**Challenges:**
1. **Stack semantics** - Need to replace with register model
2. **Syntax** - Uiua uses Unicode, K uses ASCII
3. **Evaluation order** - Uiua is left-to-right, K is right-to-left

## Approach

### Phase 1: Understand Uiua Internals
- Study VM architecture
- Analyze bytecode instruction set
- Understand primitive implementation
- Map syntax → AST → bytecode pipeline

### Phase 2: Define K Target
- ✅ Document K semantics (see k-semantics-spec.md)
- Create conformance test suite
- Define K → Uiua bytecode mapping

### Phase 3: Minimal Prototype
- Fork Uiua repository
- Replace parser with K syntax
- Modify evaluator for right-to-left + register semantics
- Implement core K primitives (19 verbs, 6 adverbs)
- Pass conformance tests

### Phase 4: Polish
- Add remaining K primitives
- Optimize performance
- Port/adapt tooling (LSP, formatter)
- Documentation

## K Semantics Summary

See [k-semantics-spec.md](./k-semantics-spec.md) for full details.

**Target dialect:** K6-inspired minimal dialect

**Core primitives:**
- **19 verbs:** `: + - * % ! & | < > = ~ , ^ # _ $ ? @`
- **6 adverbs:** `' / \ ': /: \:`

**Key semantics:**
- Right-to-left evaluation (no operator precedence)
- Verb valence (monadic/dyadic based on argument count)
- First-class functions
- Unified rank/depth model (nested lists)

**Types:**
- Atoms: int, float, char, symbol
- Lists: homogeneous and nested
- Dictionaries: key→value mappings
- Functions: lambdas and primitives

**Execution model:**
- REPL for interactive development
- Script execution for batch processing
- Minimal error handling (type, length, rank, domain errors)

## Example K Code

```k
/ Fibonacci sequence
fib:{$[x<2;x;+/o'x-1 2]}
fib 10                    / 55

/ Quicksort
qsort:{$[2>#x;x;,/(_f x@&x<p),x@&x=p,_f x@&x>p:x@#x]}
qsort 3 1 4 1 5 9 2 6     / 1 1 2 3 4 5 6 9

/ Sum of squares
+/*\:!10                  / 285
```

## Related Research

- [../k-lang/](../k-lang/) - Survey of existing K implementations
  - Kona (K3, C, ISC license)
  - ngn/k (K6, C, AGPL)
  - oK (K5/6, JavaScript, MIT)
  - Goal (K-like, Go, ISC license)

## Next Steps

1. ✅ Document K semantics specification
2. [ ] Clone and study Uiua codebase
3. [ ] Create K conformance test suite
4. [ ] Design K→Uiua bytecode mapping
5. [ ] Prototype parser replacement
6. [ ] Prototype evaluator modifications
7. [ ] Benchmark performance vs native K implementations

## Resources

### K Language
- [ngn/k Online REPL](https://ngn.codeberg.page/k/)
- [What about k? Book](https://xpqz.github.io/kbook/)
- [K Language Wiki](https://wiki.k-language.dev/)
- [razetime's ngn/k Tutorial](https://github.com/razetime/ngn-k-tutorial)

### Uiua
- [Uiua Website](https://www.uiua.org/)
- [Uiua GitHub](https://github.com/uiua-lang/uiua)
- [Uiua Documentation](https://www.uiua.org/docs)

### Array Languages
- [APL Wiki](https://aplwiki.com/)
- [Array Cast Podcast](https://www.arraycast.com/)
- [BQN Documentation](https://mlochbaum.github.io/BQN/)

## Open Questions

1. **Bytecode compatibility:** Can K semantics map cleanly to Uiua's stack-based bytecode?
   - Likely need to add register-based instructions
   - Or emulate registers via stack manipulation

2. **Performance:** Will the fork perform comparably to native K?
   - Uiua is already fast (Rust, good array ops)
   - K's right-to-left may enable different optimizations

3. **Tooling:** Can we preserve Uiua's excellent tooling?
   - LSP should be adaptable
   - Formatter needs K syntax knowledge
   - Playground requires web build

4. **Community:** Will this be useful beyond personal experimentation?
   - K community is small but dedicated
   - Modern tooling could attract new users
   - Embedding story matters (Rust FFI vs WASM)

## License Considerations

**Uiua:** MIT license (permissive)
**Target:** ISC or MIT (permissive, compatible)

Fork can maintain MIT license, making it commercial-friendly and easy to embed.

---

**Status:** Specification complete, ready for prototyping phase.
