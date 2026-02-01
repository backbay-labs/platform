# Glyph Sentinel Dispatch System

> Design for draggable task dispatchers in the Realm 3D environment

## Overview

Glyph Sentinels are abstract energy orbs that users charge with ideas and drop onto Provider Monuments to dispatch work to kernel toolchains. The system provides a spatial, game-like interface for AI task orchestration.

## Core Concepts

| Concept | Description |
|---------|-------------|
| **Glyph Sentinel** | Draggable energy orb charged with a task/idea |
| **Provider Monument** | 3D structure representing a kernel toolchain (Claude, Codex, OpenCode, Crush) |
| **Dispatch** | Dropping a charged sentinel onto a monument to start work |
| **Observation** | Visual feedback showing agent work in progress |

## Components

### 1. HUD Sentinel Hotbar

**Location:** Bottom center of screen, always visible when HUD shown

**Layout:**
- 4 horizontal slots styled with realm aesthetic (dark glass, glowing edges)
- Each slot contains a glyph sentinel orb
- Slots numbered 1-4 with subtle key hints

**Sentinel States:**

| State | Visual |
|-------|--------|
| Idle | Soft glow, slow rotation, ready to grab |
| Charging | Pulsing brighter, particles swirling inward (idea loaded) |
| Deployed | Dimmed/empty slot with cooldown indicator |
| Returning | Slot pulses as companion returns with results |

**Interactions:**
- Click or press 1-4 to select sentinel
- Drag sentinel out of slot into 3D scene
- Keyboard selection opens command bar above hotbar

### 2. Dispatch Flow

**Path A: Drag & Drop**

1. Grab sentinel from hotbar (cursor changes, sentinel follows mouse)
2. Drag into 3D scene - valid drop targets (monuments) highlight
3. Release on monument → input popover appears at drop point
4. Type idea/task in floating input
5. Press Enter → dispatch sequence begins

**Path B: Keyboard Quick-Dispatch**

1. Press 1-4 to select sentinel slot
2. Command bar slides up above hotbar (single-line input)
3. Type idea, press Enter
4. Sentinel auto-targets last-used monument, or Tab to cycle
5. Press Enter again to confirm (or drag for manual targeting)

**Input Popover:**
- Floating dark glass panel at drop point
- Single text input: "Charge with an idea..."
- Auto-focuses, Enter to dispatch, Escape to cancel
- Shows target monument name/icon

### 3. Provider Monuments

**Placement:** 4 monuments at platform perimeter, evenly spaced

| Toolchain | Monument | Visual |
|-----------|----------|--------|
| Claude | Amber Obelisk | Warm gold/orange, smooth monolith, inner flame, organic curves |
| Codex | Emerald Spire | Green crystalline tower, sharp geometric facets, data streams |
| OpenCode | Azure Node | Blue compact sphere on pedestal, clean/minimal |
| Crush | Prismatic Nexus | Multi-colored shifting crystal, unstable energy |

**Monument States:**

| State | Visual |
|-------|--------|
| Idle | Subtle ambient glow, slow rotation/pulse |
| Targeted | Brightens when sentinel dragged nearby, beacon effect |
| Active | Intense glow, particles emanating, tether connected |
| Saturated | All slots busy, dimmed, "at capacity" |

**Interactions:**
- Hover shows monument name + current queue
- Click focuses camera on monument
- Drop sentinel triggers dispatch

### 4. Dispatch Sequence

**Launch (drop + enter):**

1. Sentinel streaks from drop point to monument with particle trail
2. Monument ignites - flare of light, energy absorbed
3. Energy tether forms connecting avatar to monument
4. Companion creature spawns at monument base
5. Work projection (holographic panel) rises beside monument

**During Work:**

| Element | Behavior |
|---------|----------|
| Tether | Particles flow avatar↔monument, intensity = activity |
| Companion | Orbits monument, thought bubble shows current step |
| Projection | Streaming terminal output, collapsible panel |
| Monument | Pulsing glow synced to activity |

**On Completion:**

1. Projection flashes success (green) or failure (red)
2. Structure manifests from ground near monument
3. Companion returns to avatar with result orb
4. Tether dissolves, particles scatter
5. Sentinel slot refills in hotbar

### 5. Structure Manifestation

Work output becomes physical structures in the realm.

| Result Type | Structure Form |
|-------------|----------------|
| Code/feature | Crystalline tower - height = complexity, facets = files |
| Fix/patch | Repair node - glowing suture on existing structure |
| Documentation | Tome pedestal - floating book with glowing pages |
| Test/validation | Shield obelisk - protective barrier aesthetic |
| Failed task | Fractured shard - cracked, dim, can retry |

**Animation Sequence:**

1. Ground glows at spawn point
2. Geometric wireframe rises (blueprint phase)
3. Material fills in, solidifies
4. Final flash, structure settles
5. Name label appears

**Structure Interaction:**
- Click to see task details, output summary, linked files
- Structures persist as realm history
- Can archive/hide but not delete

## Technical Integration

### Kernel Connection

Dispatch calls kernel API:
```
POST /api/dispatch
{
  "toolchain": "claude" | "codex" | "opencode" | "crush",
  "task": "<user idea>",
  "context": { /* realm state, selected structures */ }
}
```

Returns run ID for observation websocket.

### State Management

RealmContext additions:
- `sentinels[]` - 4 slots with state (idle/charging/deployed/returning)
- `activeDispatches[]` - current work with run IDs
- `monuments[]` - monument state and queue

### File Structure

```
src/features/realm/
  components/
    hud/
      SentinelHotbar.tsx
      SentinelSlot.tsx
      CommandBar.tsx
    monuments/
      ProviderMonument.tsx
      ClaudeMonument.tsx
      CodexMonument.tsx
      OpenCodeMonument.tsx
      CrushMonument.tsx
    dispatch/
      DispatchTether.tsx
      WorkProjection.tsx
      StructureManifestor.tsx
    sentinels/
      GlyphSentinel.tsx
      DraggableSentinel.tsx
```

## Open Questions

- Should sentinels have specializations or are all 4 identical?
- Limit concurrent dispatches per monument?
- How to handle very long-running tasks (hours)?
- Structure density management (auto-archive old structures)?
