# AG-UI-EXT Pruning Plan

## Executive Summary

| Metric | Before | After (Projected) |
|--------|--------|-------------------|
| **Files** | 411 | ~50 |
| **Lines of Code** | 42,645 | ~7,000 |
| **Dependencies** | 45 | ~20 |
| **Bundle Size** | Heavy | Minimal |
| **Test Coverage** | ~0.5% | Target 80% |

## Phase 1 Complete: Audit Results

See `INVENTORY.yaml` for detailed component-by-component analysis.

### Active Components (Keep)

These are used by `apps/desktop`:

```
components/ui/
├── button.tsx        ← Button, buttonVariants
├── badge.tsx         ← Badge, badgeVariants
├── input.tsx         ← Input
├── textarea.tsx      ← Textarea
├── dialog.tsx        ← Dialog, DialogContent, DialogHeader, DialogTitle

components/atoms/
└── PixelCanvas/      ← PixelCanvas

components/three/
└── Graph3D/          ← Graph3D, types

theme/                ← Theme system
lib/                  ← cn() utility
```

**Total: ~5,500 LOC**

### Candidate Components (Evaluate)

Useful primitives to potentially keep:

```
AlertDialog, Avatar, DropdownMenu, Label, Popover,
ScrollArea, Select, Separator, Skeleton, Switch,
Tabs, Toggle, Tooltip
```

**Total: ~1,500 LOC**

### Archive (Remove from Build)

Everything else: **~35,000 LOC**

Major systems to archive:
- Calendar system (2,933 LOC)
- Doc editors with Liveblocks (1,056 LOC)
- Mission system (3,628 LOC)
- AI Drawboard (2,077 LOC)
- All molecules (4,427 LOC)
- All organisms (6,743 LOC)
- 14 of 15 Three.js components (17,161 LOC)
- 16 of 17 atoms (4,662 LOC)

## Phase 2: Restructure

### Step 1: Create Archive Structure

```bash
mkdir -p _archive/{atoms,molecules,organisms,calendar,doc-editor,missions,three,ai-drawboard,agui,ambient,connections,comms,unit,fixtures}
```

### Step 2: Move Unused Components

```bash
# Atoms (keep only PixelCanvas)
mv src/components/atoms/AuroraBackground _archive/atoms/
mv src/components/atoms/CalmModeToggle _archive/atoms/
mv src/components/atoms/GlitchText _archive/atoms/
mv src/components/atoms/GlowButton _archive/atoms/
mv src/components/atoms/GlowInput _archive/atoms/
mv src/components/atoms/HUDProgressRing _archive/atoms/
mv src/components/atoms/HoverTooltip _archive/atoms/
mv src/components/atoms/IconPulse _archive/atoms/
mv src/components/atoms/ModeToggle _archive/atoms/
mv src/components/atoms/PixelatedCanvas _archive/atoms/
mv src/components/atoms/SpecStatusIndicator _archive/atoms/
mv src/components/atoms/StatBadge _archive/atoms/
mv src/components/atoms/TextGenerateEffect _archive/atoms/
mv src/components/atoms/ThemePicker _archive/atoms/
mv src/components/atoms/ThemedSwitch _archive/atoms/
mv src/components/atoms/TypingAnimation _archive/atoms/

# Molecules (all)
mv src/components/molecules/* _archive/molecules/

# Organisms (all)
mv src/components/organisms/* _archive/organisms/

# Three.js (keep only Graph3D)
mv src/components/three/EpisodeTimeline _archive/three/
mv src/components/three/Glyph _archive/three/
mv src/components/three/GlyphConsole _archive/three/
mv src/components/three/GraphLens _archive/three/
mv src/components/three/HabitsLens _archive/three/
mv src/components/three/LeaksLens _archive/three/
mv src/components/three/ParticleCollector _archive/three/
mv src/components/three/ParticleField _archive/three/
mv src/components/three/QuantumField _archive/three/
mv src/components/three/ScopeBox _archive/three/
mv src/components/three/SleeptimeGlyph _archive/three/
mv src/components/three/StackLens _archive/three/
mv src/components/three/TodayLens _archive/three/
mv src/components/three/WeekLens _archive/three/
mv src/components/three/mvp-lenses _archive/three/

# Major systems (all)
mv src/components/calendar _archive/
mv src/components/doc-editor _archive/
mv src/components/missions _archive/
mv src/components/ai-drawboard _archive/
mv src/missions _archive/

# Other unused
mv src/components/agui _archive/
mv src/components/ambient _archive/
mv src/components/connections _archive/
mv src/components/comms _archive/
mv src/components/unit _archive/
mv src/ag-ui _archive/
mv src/fixtures _archive/
```

### Step 3: Update Exports

**New `src/components/index.ts`:**
```typescript
export * from "./atoms";
export * from "./three";
export * from "./ui";
```

**New `src/components/atoms/index.ts`:**
```typescript
export * from "./PixelCanvas";
```

**New `src/components/three/index.ts`:**
```typescript
export * from "./Graph3D/Graph3D";
export * from "./Graph3D/types";
```

**New `src/components/ui/index.ts`:**
```typescript
// Keep only active + candidate primitives
export * from "./alert-dialog";
export * from "./avatar";
export * from "./badge";
export * from "./button";
export * from "./dialog";
export * from "./dropdown-menu";
export * from "./input";
export * from "./label";
export * from "./popover";
export * from "./scroll-area";
export * from "./select";
export * from "./separator";
export * from "./skeleton";
export * from "./switch";
export * from "./tabs";
export * from "./textarea";
export * from "./toggle";
export * from "./tooltip";
```

**New `src/index.ts`:**
```typescript
export * from "./components";
export * from "./lib/utils";
export * from "./theme";
```

### Step 4: Prune Dependencies

Remove from `package.json`:

```json
{
  "dependencies": {
    // REMOVE - Editors
    "@blocknote/core": "^0.44.0",
    "@blocknote/mantine": "^0.44.0",
    "@blocknote/react": "^0.44.0",
    "@liveblocks/client": "^3.11.0",
    "@liveblocks/react": "^3.11.0",
    "@liveblocks/yjs": "^3.11.0",
    "@mantine/core": "^8.3.9",
    "@mantine/hooks": "^8.3.9",
    "yjs": "^13.6.27",

    // REMOVE - Unused features
    "@ag-ui/client": "^0.0.42",
    "@ag-ui/core": "^0.0.42",
    "@_unit/unit": "^1.0.81",
    "cmdk": "^1.1.1",
    "pako": "^2.1.0",
    "react-drawio": "^1.0.7",
    "re-resizable": "^6.11.2",
    "sonner": "^2.0.7",
    "vaul": "^1.1.2",

    // REMOVE - Calendar (if not keeping primitives)
    "react-day-picker": "^9.11.2"
  }
}
```

**Keep:**
```json
{
  "dependencies": {
    "@hookform/resolvers": "^5.2.2",
    "@radix-ui/react-alert-dialog": "^1.1.15",
    "@radix-ui/react-avatar": "^1.1.11",
    "@radix-ui/react-dialog": "^1.1.15",
    "@radix-ui/react-dropdown-menu": "^2.1.16",
    "@radix-ui/react-icons": "^1.3.2",
    "@radix-ui/react-label": "^2.1.8",
    "@radix-ui/react-popover": "^1.1.15",
    "@radix-ui/react-scroll-area": "^1.2.10",
    "@radix-ui/react-select": "^2.2.6",
    "@radix-ui/react-separator": "^1.1.8",
    "@radix-ui/react-slot": "^1.2.4",
    "@radix-ui/react-switch": "^1.2.6",
    "@radix-ui/react-tabs": "^1.1.13",
    "@radix-ui/react-toggle": "^1.1.10",
    "@radix-ui/react-tooltip": "^1.2.8",
    "@react-three/postprocessing": "3.0.4",
    "@tabler/icons-react": "^3.35.0",
    "class-variance-authority": "^0.7.1",
    "clsx": "^2.1.1",
    "date-fns": "^4.1.0",
    "framer-motion": "^12.23.24",
    "lucide-react": "^0.555.0",
    "motion": "^12.23.24",
    "next-themes": "^0.4.6",
    "react": "^19.1.1",
    "react-dom": "^19.1.1",
    "react-hook-form": "^7.66.1",
    "tailwind-merge": "^3.4.0",
    "three": "0.179.1",
    "three-stdlib": "2.36.1",
    "zod": "^3.25.76"
  }
}
```

### Step 5: Update tsconfig

Exclude `_archive/` from compilation:

```json
{
  "exclude": ["_archive", "node_modules", "dist"]
}
```

### Step 6: Update .gitignore

Keep archive in git but excluded from build:

```
# Build outputs
dist/

# Archive is tracked but not built
# (no gitignore entry - we want to preserve it)
```

## Phase 3: Testing

### Add Component Tests

Create tests for active components:

```
src/components/ui/__tests__/
├── button.test.tsx
├── badge.test.tsx
├── input.test.tsx
├── textarea.test.tsx
└── dialog.test.tsx

src/components/atoms/__tests__/
└── PixelCanvas.test.tsx

src/components/three/__tests__/
└── Graph3D.test.tsx
```

### Integrate with UI-Fab Gate

1. Add ag-ui-ext stories to fab-ui-render pipeline
2. Run fab-ui-gate on the package
3. Target 80% coverage on active components

## Phase 4: Documentation

Update README.md to reflect the new minimal scope:

```markdown
# @oos/ag-ui-ext

Minimal UI component library for Cyntra desktop app.

## Components

### UI Primitives
- Button, Badge, Input, Textarea, Dialog
- AlertDialog, Avatar, DropdownMenu, Label, Popover
- ScrollArea, Select, Separator, Skeleton, Switch
- Tabs, Toggle, Tooltip

### Specialized
- PixelCanvas - Animated pixel background
- Graph3D - Force-directed 3D graph visualization

### Utilities
- `cn()` - Class name merger
- Theme system

## Archived Components

Legacy components are preserved in `_archive/` for reference.
To restore a component, move it back to `src/` and update exports.
```

## Verification Checklist

After restructuring:

- [ ] `bun run build` succeeds
- [ ] `bun run typecheck` passes
- [ ] Desktop app builds without errors
- [ ] Desktop app runs correctly
- [ ] All used components render properly
- [ ] Bundle size reduced significantly
- [ ] `bun install` is faster (fewer deps)

## Rollback Plan

If issues arise:

1. Git history preserves all changes
2. `_archive/` contains all removed code
3. Can restore individual components by moving back and updating exports
4. Dependencies can be re-added to package.json

## Timeline

| Phase | Effort | Description |
|-------|--------|-------------|
| Phase 2 | 2-3 hours | Move files, update exports, prune deps |
| Phase 3 | 1 day | Add tests for active components |
| Phase 4 | 1 hour | Update documentation |
| Verification | 1 hour | Full testing and validation |
