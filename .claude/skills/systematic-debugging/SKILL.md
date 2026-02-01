---
name: systematic-debugging
description: |
  4-phase structured debugging workflow for complex bugs.
  Inspired by obra/superpowers systematic-debugging skill.
  
  Phases:
  1. OBSERVE - Gather evidence without assumptions
  2. HYPOTHESIZE - Form testable theories
  3. TEST - Validate hypotheses minimally
  4. FIX - Apply targeted fix with verification
  
  Progressive disclosure: Start with minimal context, reveal complexity as needed.
  
  Use when working on development tasks.
metadata:
  version: "1.0.0"
  category: "development"
  priority: "high"
---

# Systematic Debugging

4-phase structured debugging workflow for complex bugs.

## Inputs

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `error_description` | string | Yes | - | Description of the bug or error output |
| `reproduction_steps` | array | No | - | Steps to reproduce the bug (if known) |
| `files_involved` | array | No | - | Files likely involved in the bug |
| `disclosure_level` | integer | No | 1 | Disclosure level (1-3). Higher = more thorough. Default: 1 |
| `trap_context` | object | No | - | Trap warnings from dynamics layer (auto-injected if available) |
| `learned_patterns` | array | No | - | Relevant learned anti-patterns (auto-injected if available) |

## Outputs

| Field | Type | Description |
|-------|------|-------------|
| `phase_log` | array | Log of each debugging phase with findings |
| `root_cause` | string | Identified root cause |
| `hypotheses_tested` | array | All hypotheses tested with results |
| `fix_applied` | object | The fix applied (files, changes, verification) |
| `confidence` | number | Confidence in the fix (0-1) |
| `should_escalate` | boolean | Whether to escalate to higher disclosure level |

## Usage

```bash
python scripts/main.py [arguments]
```

## Examples

### Simple test failure (level 1)

**Inputs:**
```yaml
disclosure_level: 1
error_description: 'AssertionError: expected 5, got 4'
files_involved:
- src/calculator.py
- tests/test_calculator.py
```

**Outputs:**
```yaml
confidence: 0.95
phase_log:
- findings: Off-by-one error in calculator.add()
  phase: OBSERVE
- hypothesis: add() returns n-1 instead of n
  phase: HYPOTHESIZE
- phase: TEST
  result: 'Confirmed: return x + y - 1 instead of x + y'
- fix: Changed return x + y - 1 to return x + y
  phase: FIX
root_cause: Typo in arithmetic expression
should_escalate: false
```

### Complex async bug (escalates to level 2)

**Inputs:**
```yaml
disclosure_level: 1
error_description: Race condition causing intermittent failures
```

**Outputs:**
```yaml
confidence: 0.3
phase_log:
- findings: Non-deterministic failure in async handler
  phase: OBSERVE
- hypothesis: Missing await on async call
  phase: HYPOTHESIZE
- phase: TEST
  result: Inconclusive - still intermittent
should_escalate: true
```

---

*Generated from [`skills/development/systematic-debugging.yaml`](../../skills/development/systematic-debugging.yaml)*
