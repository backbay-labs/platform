# BAIA Phase 4 Fixes

> **Fix issues from BAIA code review**

## Overview

Address code review findings from the BAIA Living Sigil Network implementation.

**Duration:** 1-2 hours
**Working directory:** Main branch (direct fixes)

## Workstreams

### Workstream B1: React Hook Fixes

**Location:** `packages/baychat-react/src/`

Tasks:
1. Fix `useTransport.ts:141` - Add config to dependency array or use ref
2. Fix `useMessages.ts:84` - Implement LRU cache for seenIds Set
3. Add proper cleanup/dispose for audio layers

### Workstream B2: Configuration Fixes

**Location:** `apps/backbay/client/web/src/lib/sigil/`

Tasks:
1. Move hardcoded EAS schema UIDs to environment variables in `crystallize/config.ts`
2. Separate mainnet/testnet schema UIDs
3. Add IndexedDB error handling improvements in `baychat-core/src/identity.ts:156-157`

### Workstream B3: Missing Components

Tasks:
1. Document or stub the Epoch Engine module (`lib/sigil/epoch/`)
2. Document game integration status (Phase 4 GDScript location)

### Workstream B4: Test Coverage

**Location:** `packages/baychat-react/src/__tests__/`

Tasks:
1. Add tests for useIdentity hook
2. Add tests for useTransport hook
3. Add tests for useMessages hook
4. Add verification layer tests

## Execution

```bash
# Run tests
cd packages/baychat-react && bun test

# Commit incrementally
git add -A && git commit -m "fix(baia): <specific fix>"
```

## Exit Criteria

- [ ] React hook memory issues fixed
- [ ] Configuration externalized
- [ ] Missing components documented
- [ ] Hook tests added
