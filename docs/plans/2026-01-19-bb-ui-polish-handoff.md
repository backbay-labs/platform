# bb-ui Polish Handoff

## Context

This prompt is a handoff for continuing polish work on the `packages/bb-ui` library. The library is an agent-native web UI standard and component library for BackBay.

## Current State

### Architecture (3 pillars + primitives + theme)

1. **Protocol** (`src/protocol/`) - Discovery and execution layer
   - `schema.ts`: BBManifest Zod schema
   - `dom.ts`: DOM annotation utilities
   - `branded.ts`: Type-safe IDs (AgentId, RunId, WorkspaceId)
   - `types.ts`: Capability, auth, constraint types

2. **Components** (`src/components/`) - High-level React components
   - `BBProvider.tsx`: Agent state context
   - `SyncDocument.tsx`: Render-prop for synced documents
   - `AgentPanel.tsx`: Agent panel stub
   - `PlaySession.tsx`: External environment integration

3. **Workspace** (`src/workspace/`) - Agent-composable UI runtime
   - `WorkspaceRenderer.tsx`: Renders WorkspaceSpec to React
   - `registry/`: Component manifest registry
   - `types.ts`, `validation.ts`, `componentBindings.ts`

4. **Primitives** (`src/primitives/`) - UI components organized by atomic design
   - **atoms**: GlowButton, GlowInput, GlitchText, HUDProgressRing, IconPulse, PixelCanvas, StatBadge, TextGenerateEffect, TypingAnimation, AuroraBackground
   - **molecules**: KPIStat, NeonToast, ThreeDCard
   - **organisms**: BentoGrid, CommandPalette, Glass (GlassPanel)
   - **three**: AgentConsole, AmbientField, Graph3D, ParticleField, QuantumField, SpatialWorkspace
   - **environment** (NEW): WeatherLayer, FogLayer, VolumetricLight, AuroraLayer, EnvironmentLayer
   - **ambient**: NebulaStarsLayer, DustMotesLayer, ThemedAmbientLayer
   - **ui**: 16 Radix UI wrappers (button, dialog, dropdown-menu, etc.)

5. **Theme** (`src/theme/`) - Design system
   - `nebula.ts`: Clinical cyberpunk theme
   - `solarpunk.ts`: Botanical theme
   - `UiThemeProvider.tsx`, `types.ts`, `registry.ts`

### Recent Additions

- **Environment layer suite** (WeatherLayer, FogLayer, VolumetricLight, AuroraLayer, EnvironmentLayer with presets)
- **Branded types** for type-safe IDs
- **SpatialWorkspace** components (TrustRings, NodeGraph, ReceiptOrbit, JobCluster)
- **QuantumField** with multiple styles (constellation, water, PCB)

## Storybook Coverage

**Has stories (24 components)**:
- atoms: GlowButton, GlowInput, GlitchText, HUDProgressRing, StatBadge, TypingAnimation, TextGenerateEffect
- molecules: KPIStat, NeonToast, ThreeDCard
- organisms: BentoGrid, CommandPalette, GlassPanel
- three: AgentConsole, AmbientField, Graph3D, ParticleField, QuantumField, SpatialWorkspace
- environment: WeatherLayer, FogLayer, VolumetricLight, AuroraLayer, EnvironmentLayer

**Missing stories**:
- atoms: IconPulse, PixelCanvas, AuroraBackground
- ambient: NebulaStarsLayer, DustMotesLayer, ThemedAmbientLayer
- components: BBProvider, SyncDocument, AgentPanel, PlaySession
- workspace: WorkspaceRenderer

## Test Coverage

**Has tests (7 files)**:
- protocol: schema.test.ts, dom.test.ts, branded.test.ts
- hooks: useSync.test.ts, useRunStream.test.ts, usePlaySession.test.ts, useAgentRun.test.ts

**Missing tests**:
- hooks: useIntensity
- workspace: validation, componentBindings, registry
- theme: UiThemeProvider, registry

## Known TODOs

From code review:
- `SpatialWorkspace.tsx:269-270`: `enableZoom` and `enablePan` props not passed to WorkspaceScene

## Polish Opportunities

### Priority 1: Storybook Gaps
1. Add stories for IconPulse, PixelCanvas, AuroraBackground (simple atoms)
2. Add stories for ambient layers (NebulaStarsLayer, DustMotesLayer, ThemedAmbientLayer)
3. Add example-driven stories for WorkspaceRenderer showing spec → UI flow

### Priority 2: Test Coverage
1. Add useIntensity hook tests
2. Add workspace validation tests
3. Add theme provider tests

### Priority 3: Component Polish
1. Fix SpatialWorkspace zoom/pan prop passthrough
2. Review and improve EnvironmentLayer preset compositions
3. Add loading states and error boundaries to higher-level components

### Priority 4: Documentation
1. Update README with new environment layer docs
2. Add JSDoc comments to public APIs
3. Create component composition examples

### Priority 5: Integration Polish
1. Review how environment effects compose with three.js components
2. Test theme switching with all primitives
3. Ensure workspace registry manifests are complete

## Files to Reference

- Entry point: `packages/bb-ui/src/index.ts`
- README: `packages/bb-ui/README.md`
- CHANGELOG: `packages/bb-ui/CHANGELOG.md`
- Tests: `packages/bb-ui/test/`
- Stories: Look for `*.stories.tsx` files in `src/primitives/`

## Recommended First Step

Start with **Priority 1: Storybook Gaps** - specifically adding stories for the missing atoms (IconPulse, PixelCanvas, AuroraBackground). These are simple components and adding stories will:
1. Improve discoverability
2. Serve as visual regression tests
3. Provide documentation for consumers

Then move to the ambient layer stories to showcase the atmospheric effects.
