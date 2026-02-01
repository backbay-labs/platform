# Cyntra Canonical JSON (CCJ) v1

**Status:** Draft RFC  
**Version:** 0.1.0  
**Date:** 2026-01-13  
**Audience:** Cyntra/Aegis contributors implementing hashing + signatures across Rust/Python/TypeScript

**Related:**
- `docs/specs/cyntra-aegis-net-design-axioms.md` (commitments, signatures, public verifiability invariants)
- `crates/cyntra-trust/src/receipt.rs` (receipt hashing/signing)
- `kernel/src/cyntra/trust/membrane/receipt.py` (Python receipt canonicalization)
- `packages/membrane/src/lib/canonical.ts` (TypeScript canonicalization + hashing)
- `docs/specs/cyntra-aegis-spine.md` (envelope/fact hashing, checkpoints)

---

## 0. Problem Statement

Cyntra relies on canonical JSON for:
- deterministic hashes (SHA-256 / Keccak-256),
- Ed25519 signatures over canonical bytes,
- cross-language verification (Rust ⇄ Python ⇄ TypeScript).

“Sort keys and remove whitespace” is **not enough**. Implementations diverge on:
- float formatting (`1` vs `1.0`, scientific notation thresholds, exponent padding),
- `-0` handling,
- Unicode escaping (`ensure_ascii` vs UTF-8 output),
- escaping rules for control characters.

If any of these differ, hashes and signatures will not verify across components.

---

## 1. Normative Canonicalization Scheme

**CCJ v1 MUST implement RFC 8785: _JSON Canonicalization Scheme (JCS)_.**

This choice is intentional because:
- TypeScript can use `JSON.stringify()` semantics for numbers and strings.
- JCS defines a single, language-independent representation for JSON data.
- It is designed specifically for signatures/hashes over JSON.

### 1.1 High-level rules (summary)

Implementations MUST:
- serialize JSON objects with keys sorted lexicographically (recursively),
- preserve array order,
- emit the minimal JSON text with no insignificant whitespace,
- emit UTF-8 JSON (do not ASCII-escape all Unicode),
- serialize numbers per JCS (ECMAScript number serialization rules),
- reject or normalize non-JSON values (NaN/Infinity).

### 1.2 Numbers (the critical footgun)

Implementations MUST match JCS number serialization exactly. In particular:
- `1.0` canonicalizes to `1` (not `1.0`).
- `-0` canonicalizes to `0`.
- Scientific notation use is constrained by the JCS/ECMAScript rules (e.g., `1e-6` canonicalizes to `0.000001`, while `1e-7` canonicalizes to `1e-7`).

**Range constraint (cross-language reality):**
- CCJ v1 numbers are ECMAScript Numbers (IEEE-754 doubles). If a field needs **exact integer semantics** across Rust/Python/TS, producers MUST keep values within JS safe integer range (`|n| ≤ 2^53−1`) or encode as a string.

### 1.3 Strings and Unicode

Implementations MUST:
- escape only as required by JSON (quotes, backslashes, control chars),
- NOT force ASCII-only output (no blanket `\uXXXX` escaping).

---

## 2. Reference Test Vectors (MUST match)

These vectors are intended to be copied into Rust/Python/TS tests. Canonical output shown is **CCJ v1**.

### 2.1 Vector A — Unicode + control characters

Input (unordered object):
```json
{"s":"é","u2028":"\u2028","u2029":"\u2029","emoji":"😀","nl":"\n","tab":"\t"}
```

Canonical:
```json
{"emoji":"😀","nl":"\n","s":"é","tab":"\t","u2028":" ","u2029":" "}
```

Notes:
- U+2028/U+2029 are emitted as literal codepoints (not `\\u2028`).

### 2.2 Vector B — Number edge cases

Input:
```json
{"a":1.0,"b":0.0,"c":-0.0,"d":1e21,"e":1e20,"f":1e-6,"g":1e-7}
```

Canonical:
```json
{"a":1,"b":0,"c":0,"d":1e+21,"e":100000000000000000000,"f":0.000001,"g":1e-7}
```

Notes:
- This vector exists specifically to catch float-format drift between implementations.

### 2.3 Vector C — Escape shortcuts (`\\b`, `\\f`) and control bytes

Input:
```json
{"b":"\b","f":"\f","ctl":"\u000f","quote":"\"","backslash":"\\"}
```

Canonical:
```json
{"b":"\b","backslash":"\\","ctl":"\u000f","f":"\f","quote":"\""}
```

Notes:
- JCS follows ECMAScript `JSON.stringify()` escaping, including `\\b` and `\\f` (not `\\u0008` / `\\u000c`).

### 2.4 Vector D — Numeric-string keys (array-index enumeration hazard)

Input (unordered object):
```json
{"2":"b","10":"a","a":0}
```

Canonical:
```json
{"10":"a","2":"b","a":0}
```

Notes:
- Some JavaScript runtimes enumerate keys like `"2"` and `"10"` as **array indices** and reorder them numerically during `JSON.stringify()`.
- CCJ/JCS requires **lexicographic** ordering, so TypeScript implementations MUST render objects manually (or forbid numeric-string keys in schemas).

---

## 3. Implementation Guidance (Per Language)

### 3.1 TypeScript

- Sorting keys is still required (JCS does not “sort for you”).
- Do **not** rely on `JSON.stringify(sortedObj)` to preserve object key order: integer-like keys are reordered numerically (Vector D).
- Use `JSON.stringify()` only for primitives (string escaping + number formatting), and render objects manually with lexicographically sorted keys.
- Ensure you never emit `undefined` values (omit them before canonicalization).

### 3.2 Python

- `json.dumps(sort_keys=True, separators=(',', ':'))` is **insufficient** for JCS because Python’s float formatting diverges (e.g., `1.0`, `1e-06`, `-0.0`).
- Implement a JCS-compliant serializer (or use a JCS library) and add tests against the vectors above.

### 3.3 Rust

- `serde_json::to_string()` and `serde_json::Number` formatting are **not JCS** (notably `1.0` stays `1.0`, `1e-6` stays `1e-6`).
- Use a JCS implementation (or implement number/string formatting per RFC 8785) and add tests against the vectors above.

---

## 4. Where CCJ v1 is Required

CCJ v1 MUST be used for:
- receipt hashing/signing (`RunReceipt`, `SignedRunReceipt`),
- spine envelope hashes and signatures (`SignedEnvelope`),
- checkpoint statements and witness signatures,
- any content-addressed “fact” or “pointer” object where cross-language verification is required.
