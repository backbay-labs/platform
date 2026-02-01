# [Feature Name] - Autonomous Spec Template

> **This template enforces outcome-based specs that prevent the "built but not wired" failure mode.**

## Overview

[One paragraph describing the user-observable goal]

**Goal:** [Single sentence starting with "User can..." or describing observable behavior]

## Outcomes (REQUIRED)

Every spec MUST define observable outcomes. These are verified by canary tests.

| ID | Outcome | Verification | Critical |
|----|---------|--------------|----------|
| O1 | User sees [X] in [location] | screenshot | ✅ |
| O2 | User can [action] and [result] | manual | ✅ |
| O3 | [Feature] responds to [input] | canary | ❌ |

## Workstreams

### Workstream A: [Library Name]

**Type:** library
**Location:** `path/to/directory/`

Tasks:
1. Create [Component/Hook/Function]
2. Add [feature]
3. Write tests

**Outputs:** (new exports from this workstream)
- `ExportName1`
- `ExportName2`

### Workstream B: [Another Library]

**Type:** library
**Location:** `path/to/directory/`
**Depends on:** A

Tasks:
1. ...

**Outputs:**
- `ExportName3`

### Workstream Z: Integration (REQUIRED)

**Type:** integration
**Location:** `path/to/target/file.tsx`
**Depends on:** A, B, ...

> ⚠️ **This workstream is MANDATORY.** The spec is incomplete without it.

Tasks:
1. Import [Export1] in [target file]
   - Verification: `grep 'import.*Export1' target.tsx`
2. Use [Export1] in [specific location]
   - Verification: `grep '<Export1' target.tsx`
3. Wire [Hook] to [event/lifecycle]
   - Verification: `grep 'useHook(' target.tsx`

## Integrations (REQUIRED)

Explicit integration points. Each new export MUST have a target.

| New Export | Source File | Target File | Usage |
|------------|-------------|-------------|-------|
| Component1 | lib/thing.tsx | App.tsx | Render in sidebar |
| useHook1 | hooks/useX.ts | Component.tsx | Call in component body |
| Provider1 | contexts/X.tsx | _app.tsx | Wrap root component |

## Acceptance Criteria

### L1: Compiles
- [ ] No TypeScript errors
- [ ] Build succeeds

### L2: Tested
- [ ] Unit tests pass
- [ ] [N]+ new tests added
- [ ] Coverage > [X]% for new files

### L3: Integrated (REQUIRED)
- [ ] All new exports have importers
- [ ] All new components are rendered
- [ ] All new hooks are called
- [ ] Integration workstream complete

### L4: Functional (REQUIRED)
- [ ] App starts without errors
- [ ] Feature is accessible in UI
- [ ] No console errors when using feature

### L5: Accepted
- [ ] Matches all outcomes above
- [ ] Screenshots attached
- [ ] User can complete intended flow

## Verification

### Manual Steps
1. Start app: `bun dev`
2. Navigate to [location]
3. [Action] → expect [result]
4. [Action] → expect [result]

### Canary Test
```yaml
name: [feature]-canary
steps:
  - action: navigate
    url: "http://localhost:3000/[path]"
  - action: assert_visible
    selector: "[data-testid='[component]']"
  - action: click
    selector: "[data-testid='[button]']"
  - action: assert_no_console_errors
```

## Review Requirements

- [x] Integration review (verify exports → imports chain)
- [ ] Adversarial review (try to break it)
- [ ] Visual evidence (screenshots of feature)

## Execution

```bash
# Run tests
bun test [path]

# Verify integration
rg "import.*[ExportName]" --type ts

# Run canary
cyntra canary run [feature]-canary

# Commit
git add -A && git commit -m "feat([scope]): [description]"
```

## Anti-Patterns to Avoid

❌ **Library-only workstreams** - Creating libraries without integration workstream
❌ **Test-only verification** - "Tests pass" doesn't mean feature works
❌ **Implicit integration** - "The component is exported" doesn't mean it's used
❌ **Missing outcomes** - "Create X" instead of "User can see/do X"

## Exit Criteria

- [ ] All outcomes verified
- [ ] L4 (Functional) acceptance complete
- [ ] Canary test passes
- [ ] Integration review approved
- [ ] No orphaned exports
