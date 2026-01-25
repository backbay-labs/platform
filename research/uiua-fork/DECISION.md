# K-in-Rust Decision Document

**Date:** 2026-01-24
**Status:** Research Complete - Ready for Decision

## Research Summary

| Document | Key Finding |
|----------|-------------|
| `architecture.md` | Uiua: 85K LOC, 65% reusable, clean module separation |
| `verb-mapping.md` | 70% K↔Uiua semantic overlap, `/` `\` identical |
| `stack-to-applicative.md` | BQN proves viability, requires evaluator work |
| `feasibility.md` | **Transpiler beats fork** on risk/reward |
| `k-semantics-spec.md` | 19 verbs, 6 adverbs, full conformance suite |

## The Core Insight

**Stack-based ≠ Applicative** is a semantic gap, not just syntax:

```
K:     +/ 2 * !10       (right-to-left, applicative)
Uiua:  /+ × 2 ⇡ 10      (stack-based, different eval)
```

Forking Uiua to K requires rewriting the evaluator, not just the parser.

## Three Paths Forward

### Option A: Direct Fork (Original Plan)
```
Uiua source → Fork → Rewrite parser + evaluator → K dialect
```
- **Effort:** 12+ months, 2 FTE
- **Risk:** HIGH (evaluator rewrite, upstream divergence)
- **Reward:** 95% K fidelity, full control
- **Verdict:** ❌ Too risky for uncertain payoff

### Option B: Transpiler (Recommended)
```
K source → K Parser (new) → Uiua IR → Uiua VM (existing)
```
- **Effort:** 6-9 months, 1-2 FTE
- **Risk:** MEDIUM (new parser, IR mapping)
- **Reward:** 85% K fidelity, inherit Uiua's VM/SIMD/WASM
- **Verdict:** ✅ Best risk/reward ratio

### Option C: Goal Integration
```
Goal (Go) → FFI wrapper → Rust API
```
- **Effort:** 3-6 months, 1 FTE
- **Risk:** LOW (proven K dialect)
- **Reward:** 90% K fidelity, but Go runtime overhead
- **Verdict:** ⚠️ Good fallback, FFI complexity

## Recommendation

**Proceed with Option B (Transpiler)** with Option C as fallback.

### Phase 1: K Parser (Months 1-3)
- Build K lexer/parser in Rust
- Target: parse all examples in k-semantics-spec.md
- Output: K AST

### Phase 2: IR Compiler (Months 4-6)
- Map K AST → Uiua bytecode
- Handle right-to-left evaluation
- Implement monadic/dyadic resolution

### Phase 3: Integration (Months 7-9)
- Connect to Uiua VM
- Port conformance suite
- Performance benchmarking

### Exit Criteria
- Pass 90% of conformance tests
- Performance within 2x of ngn/k
- WASM build works

## Naming Candidates

| Name | Pros | Cons |
|------|------|------|
| `rk` | Simple, "Rust K" | Generic |
| `krust` | Playful, memorable | Sounds like "crust" |
| `lark` | "Little Array Rust K", cute | Bird name collision |
| `quay` | Sounds like K, nautical | Obscure |
| `cynk` | Cyntra K, branded | "Cynic" pronunciation |
| `ark` | "Array Rust K", strong | Common word |

**Suggestion:** `lark` - memorable, unique, suggests lightness.

## Next Steps

1. [ ] **Decision:** Approve transpiler approach
2. [ ] **Kickoff:** Create `crates/lark/` skeleton
3. [ ] **Parser:** Port k-semantics-spec.md examples to test suite
4. [ ] **Milestone:** Parse `+/!10` and emit Uiua IR

## Files Delivered

```
research/uiua-fork/
├── DECISION.md           (this file)
├── README.md             (5KB - project overview)
├── architecture.md       (4KB - Uiua codebase analysis)
├── feasibility.md        (16KB - risk assessment)
├── k-semantics-spec.md   (30KB - language specification)
├── stack-to-applicative.md (27KB - eval model research)
└── verb-mapping.md       (14KB - primitive mapping)
                          ────────
                          ~96KB total research
```

## Decision Required

- [ ] Approve Option B (Transpiler)
- [ ] Approve name: `lark`
- [ ] Allocate resources: 1-2 FTE for 6-9 months
- [ ] Create tracking bead in `.beads/issues.jsonl`
