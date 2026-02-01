# Aegis Phase 3 Fixes

> **Fix critical and major issues from Phase 3 code review**

## Overview

Address code review findings in the Aegis Phase 3 Capitalization layer.

**Duration:** 1-2 hours
**Working directory:** Main branch (direct fixes)

## Workstreams

### Workstream F1: Critical Division by Zero Fixes

**Location:** `kernel/src/cyntra/trust/`

Tasks:
1. Fix `economics/loss_curves.py:367` - Guard interpolation division
2. Fix `underwriting/tranches.py:94` - Guard thickness_bps=0 case
3. Add positive amount validation to:
   - `underwriting/collateral.py:269` - deposit()
   - `underwriting/tranches.py:376` - TranchingEngine.deposit()
   - `protocol/challenges.py:270` - submit_challenge()

### Workstream F2: Major Security Fixes

**Location:** `kernel/src/cyntra/trust/`

Tasks:
1. Fix `governance/config.py:219` - Handle zero-value rate limiting bypass
2. Fix `governance/audit.py:243` - Verify hash chain on load
3. Fix `underwriting/collateral.py:343` - Strengthen lock validation
4. Add per-challenger rate limiting to `protocol/challenges.py:306`
5. Add bounds checking for large wei amounts in `economics/loss_curves.py:265`

### Workstream F3: Missing Tests

**Location:** `kernel/tests/unit/trust/`

Tasks:
1. Create `test_challenges.py` for `protocol/challenges.py`
2. Add edge case tests:
   - Empty pool loss processing
   - Zero coverage premium calculation
   - Timezone-aware datetime parsing

### Workstream F4: Code Quality

Tasks:
1. Remove unused `import hashlib` from `economics/pricing.py:10`
2. Extract magic numbers to constants (expense ratio, max haircut)
3. Add missing docstrings
4. Standardize error message format
5. Ensure timezone-aware datetime parsing in `from_dict()` methods

## Execution

```bash
# Run tests after each fix
cd kernel && python -m pytest tests/unit/trust/ -v

# Commit incrementally
git add -A && git commit -m "fix(aegis): <specific fix>"
```

## Exit Criteria

- [ ] All 3 critical issues fixed
- [ ] All 5 major issues fixed
- [ ] test_challenges.py created with full coverage
- [ ] All 174+ tests still passing
