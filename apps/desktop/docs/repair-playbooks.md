# UI Quality Gate Repair Playbooks

When the UI Quality Gate fails, use these playbooks to diagnose and fix issues.

## Hard Failures

### TYPECHECK_ERROR

TypeScript compilation failed with type errors.

**Symptoms:**
- `bun run typecheck` exits with non-zero code
- Error messages like `Type 'X' is not assignable to type 'Y'`

**Diagnosis:**
```bash
bun run typecheck 2>&1 | head -50
```

**Common Fixes:**

1. **Missing type imports**
   ```tsx
   // Before
   const handler: ChangeEventHandler = ...

   // After
   import type { ChangeEventHandler } from "react";
   const handler: ChangeEventHandler = ...
   ```

2. **Incorrect prop types**
   ```tsx
   // Before
   interface Props {
     count: string;  // Wrong type
   }

   // After
   interface Props {
     count: number;  // Correct type
   }
   ```

3. **Missing null checks**
   ```tsx
   // Before
   const name = user.profile.name;  // Error if profile is null

   // After
   const name = user?.profile?.name ?? "Unknown";
   ```

---

### LINT_ERROR

ESLint found errors (not just warnings).

**Symptoms:**
- `bun run lint` exits with non-zero code
- Error messages with rule names like `@typescript-eslint/no-unused-vars`

**Diagnosis:**
```bash
bun run lint 2>&1 | grep "error"
```

**Common Fixes:**

1. **Unused variables**
   ```tsx
   // Before
   const unused = "value";  // Error

   // After - prefix with underscore to ignore
   const _unused = "value";

   // Or remove if truly unused
   ```

2. **Design token violations**
   ```tsx
   // Before - hardcoded color
   <div style={{ color: "#ff0000" }}>Error</div>

   // After - use token
   <div className="text-error">Error</div>
   // Or
   <div style={{ color: "var(--signal-error)" }}>Error</div>
   ```

3. **Hardcoded spacing**
   ```tsx
   // Before
   <div style={{ padding: "17px" }}>Content</div>

   // After
   <div className="p-4">Content</div>  // 16px
   // Or
   <div style={{ padding: "var(--space-4)" }}>Content</div>
   ```

**Auto-fix available:**
```bash
bun run lint:fix
```

---

### TEST_FAILURE

Unit tests failed with more than 50% failure rate.

**Symptoms:**
- `bun run test -- --run` exits with non-zero code
- Test failure output showing failed assertions

**Diagnosis:**
```bash
bun run test -- --run 2>&1 | grep -A 5 "FAIL\|AssertionError"
```

**Common Fixes:**

1. **Component output changed**
   - Update test expectations to match new output
   - Use snapshot testing for complex output

2. **Mock data outdated**
   ```tsx
   // Update fixture data to match new types
   const mockAgent = {
     id: "wc-claude",
     toolchain: "claude",
     status: "running",
     fitness: 0.78,  // Add missing field
   };
   ```

3. **Accessibility violation**
   ```tsx
   // Before - button without accessible name
   <button onClick={handleClick}>
     <IconClose />
   </button>

   // After - add aria-label
   <button onClick={handleClick} aria-label="Close dialog">
     <IconClose aria-hidden="true" />
   </button>
   ```

---

### BUNDLE_EXCEEDED

Bundle size exceeds configured limits.

**Symptoms:**
- `node scripts/bundle-report.js` exits with non-zero code
- Report shows sizes exceeding limits

**Limits:**
- JavaScript: 500 kB (gzipped)
- CSS: 50 kB (gzipped)
- Total: 600 kB (gzipped)

**Diagnosis:**
```bash
bun run build && node scripts/bundle-report.js
```

**Common Fixes:**

1. **Large dependency added**
   - Check if dependency is necessary
   - Look for lighter alternatives
   - Use dynamic imports for rarely-used features
   ```tsx
   // Before - static import
   import { HeavyLibrary } from "heavy-library";

   // After - dynamic import
   const HeavyLibrary = React.lazy(() => import("heavy-library"));
   ```

2. **Duplicate dependencies**
   ```bash
   # Check for duplicates
   bun pm ls | grep -E "^\s+[├└]"
   ```

3. **Unused exports**
   - Enable tree-shaking
   - Use named exports instead of default exports

4. **Large images/assets**
   - Move to CDN or lazy load
   - Compress images
   - Use WebP format

---

## Soft Failures (Warnings)

### Design Token Warnings

ESLint warnings for hardcoded values.

**Diagnosis:**
```bash
bun run lint 2>&1 | grep "design-tokens"
```

**Fix:**
Replace hardcoded values with design tokens. See `src/styles/tokens.css` for available tokens.

| Hardcoded | Token |
|-----------|-------|
| `#ff0000` | `var(--signal-error)` |
| `rgba(255,255,255,0.9)` | `var(--text-primary)` |
| `padding: 8px` | `var(--space-2)` |
| `font-size: 14px` | `var(--text-sm)` |

### Accessibility Warnings

A11y issues detected by vitest-axe.

**Common issues and fixes:**

| Issue | Fix |
|-------|-----|
| Missing alt text | Add `alt="Description"` to images |
| Low color contrast | Use token colors with sufficient contrast |
| Missing form labels | Add `<label>` or `aria-label` |
| Missing button text | Add text content or `aria-label` |
| Non-interactive element with handler | Use `<button>` instead of `<div onClick>` |

---

## Running Individual Critics

For debugging, run critics individually:

```bash
# TypeScript only
bun run typecheck

# ESLint only
bun run lint

# Unit tests only
bun run test -- --run

# Bundle size only
bun run build && node scripts/bundle-report.js

# Full gate with skip options
bun run ui-gate --skip=bundle
```

## Getting Help

1. Check the component guidelines: `bun run storybook` → "Getting Started"
2. Review design tokens: `src/styles/tokens.css`
3. See test examples: `src/components/ui/Button.test.tsx`
