# K Language Implementations Research

**Research Date:** 2026-01-24

## Executive Summary

This research explores open-source K language implementations for potential integration with Cyntra. K is a vector-oriented programming language in the APL lineage, known for extreme conciseness and high performance on array operations.

### Quick Comparison

| Implementation | Language | License | K Version | Active | Best Use Case |
|----------------|----------|---------|-----------|--------|---------------|
| **Kona** | C | ISC | K3 | Moderate | Learning K fundamentals |
| **ngn/k** | C | AGPL | K6 | Fork only | Browser WASM demos |
| **oK** | JavaScript | MIT | K5/K6 | Yes | Education, web embedding |
| **Goal** | Go | ISC | K-like | **Yes** | **Go embedding, CLI tools** |
| **Shakti** | Proprietary | Commercial | K9 | Yes | Production finance |

### Recommendation for Cyntra Integration

**Goal** is the strongest candidate for embedding:

1. **Pure Go** - No CGO, easy cross-compilation, fits Cyntra's Rust+Go stack
2. **ISC License** - Permissive, commercial-friendly
3. **Actively maintained** - Regular updates, responsive maintainer
4. **Embedding API** - Clean `goal.NewContext()` interface
5. **SIMD optimizations** - SSE4.2 on amd64
6. **Unicode-first** - Better string handling than traditional K

**Use cases for Goal in Cyntra:**
- Kernel configuration DSL
- Data transformation pipelines
- Concise filter/map/reduce expressions
- REPL for interactive exploration

## Detailed Findings

### 1. Kona (K3)
**File:** [kona.md](./kona.md)

- Open-source reimplementation of K3 (discontinued ~20 years ago)
- `brew install kona` on macOS
- Mature, stable, but targets old K dialect
- Good for learning K concepts
- Missing: database features, modern optimizations

### 2. ngn/k (K6)
**File:** [ngn-k.md](./ngn-k.md)

- Modern K6 implementation with WASM support
- Browser REPL: https://ngn.codeberg.page/k/
- **No longer maintained** by original author (Jan 2024)
- Active fork: https://codeberg.org/growler/k
- AGPL license may be problematic for embedding

### 3. oK (K5/K6)
**File:** [ok.md](./ok.md)

- Pure JavaScript, runs in browser and Node.js
- MIT license
- Mobile-friendly REPL with plotting
- Educational focus, not performance-optimized
- Good for: tutorials, demos, learning
- Not for: production workloads

### 4. Goal
**File:** [goal.md](./goal.md)

- K-like language with Perl/BQN influences
- **Pure Go, zero dependencies**
- ISC license (permissive)
- Bytecode interpreter with SIMD
- Clean embedding API
- Atomic strings (better than K's char arrays)
- Active development, good docs

**Embedding example:**
```go
import "codeberg.org/anaseto/goal"

ctx := goal.NewContext()
ctx.RegisterMonad("custom", customFunc)
result, err := ctx.Eval(`+/!10`)
```

### 5. Shakti/k9
**File:** [shakti.md](./shakti.md)

- Arthur Whitney's latest K evolution
- Integrated columnar database
- Commercial license, limited free tier
- Fastest implementation
- Not practical for embedding (proprietary)

## K Syntax Cheat Sheet

```k
/ Comments start with /
!10           / enumerate: 0 1 2 3 4 5 6 7 8 9
+/!10         / sum (fold with +): 45
2*!10         / multiply: 0 2 4 6 8 10 12 14 16 18
|!10          / reverse: 9 8 7 6 5 4 3 2 1 0
<3 1 4 1 5    / grade up (sort indices): 1 3 0 2 4
{x*x}         / lambda: square function
avg:{(+/x)%#x} / define average function
```

**Verbs (operators):**
- `+` flip/plus, `-` negate/minus, `*` first/times, `%` sqrt/divide
- `!` enumerate/mod, `#` count/take, `@` type/index, `.` eval/apply
- `<>` grade/compare, `=~` group/match, `,` enlist/join

**Adverbs (modifiers):**
- `/` over (reduce), `\` scan (running), `'` each (map)

## Next Steps

1. **Prototype Goal embedding** in a Cyntra workcell
2. **Test performance** on typical kernel data transformations
3. **Evaluate DSL potential** for config/routing rules
4. **Consider WASM** if browser-side K needed (ngn/k or oK)

## Files

- [kona.md](./kona.md) - Kona K3 implementation
- [ngn-k.md](./ngn-k.md) - ngn/k K6 implementation
- [ok.md](./ok.md) - oK JavaScript implementation
- [goal.md](./goal.md) - Goal Go implementation
- [shakti.md](./shakti.md) - Shakti k9 commercial
- [examples/](./examples/) - Code examples directory
