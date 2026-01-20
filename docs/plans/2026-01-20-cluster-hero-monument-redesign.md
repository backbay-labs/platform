# Cluster Hero Monument Redesign

Redesign ClusterHero from minimal video background to information-dense "Monument + Briefing" layout.

## Goal

Communicate in 5 seconds: Identity, Promise, State, Action.

## Layout (12-col grid)

```
┌─────────────────────────────────────────────────────────────────────┐
│ ALEXANDRIA — CLUSTER                                                │
├──────────────────┬────────────────────────┬─────────────────────────┤
│  BRIEFING PANEL  │     (empty space)      │    SIGIL MONUMENT       │
│  cols 1-4        │     cols 5-8           │    cols 9-12            │
│  rows 2-5        │     (mood/atmosphere)  │    rows 2-8             │
│                  │                        │                         │
│  • description   │                        │    [Large SVG emblem]   │
│  • capabilities  │                        │    parallax drift       │
│  • fast path     │                        │                         │
│  • status line   │                        │    ALEXANDRIA           │
│                  │                        │    Where knowledge      │
│                  │                        │    compounds            │
├──────────────────┴────────────────────────┴─────────────────────────┤
│                         LIVE STRIP (cols 5-12, row 9)               │
├─────────────────────────────────────────────────────────────────────┤
│  CLUSTER RAIL (bottom-left)                                         │
│  Name + motto + metrics + stacked CTAs                              │
└─────────────────────────────────────────────────────────────────────┘
```

Left margin: 48-72px safe zone.

## Components

### BriefingPanel (top-left)
- One-sentence description (max 110 chars)
- Three capability chips: `PUBLISH` `LEASE` `COMPOUND`
- Fast path row: "Start a Knowledge Compound →"
- Status line: `Network: STABLE • Verification: ON • Fees: 2%`

### SigilMonument (mid-right)
- Large cluster emblem SVG (35-45% viewport height)
- Slow parallax drift (2-6px) on mouse move
- Subtle specular shimmer (8-12s CSS animation)
- Plaque: name (small caps) + motto (italic) + optional Latin tagline

### LiveStrip (bottom-center)
- Single horizontal line: icon + message + right arrow
- Module types: market, live, governance, progress

### ClusterRail (bottom-left, upgraded)
- Cluster name + motto
- Micro-metrics: `847 realms • 2.4M output • Rank #12`
- Stacked CTAs: LAUNCH (filled) / DOCS (outline) / GOVERNANCE (ghost)

### StructuralElements (atmosphere)
- Corner brackets (top-left, bottom-right) with accent line
- Radial vignette behind sigil
- Subtle grid/constellation overlay per cluster

## Data Model

```typescript
interface ClusterHeroConfig {
  id: ClusterId;
  name: string;
  tagline: string;
  latinMotto?: string;
  sigilSrc: string;

  description: string;
  capabilities: [string, string, string];
  fastPath: { label: string; href: string };
  status: { network: string; verification: string; fees: string };

  liveModule: 'market' | 'live' | 'governance' | 'progress';

  metrics: {
    realms: number;
    output24h: string;
    rank?: number;
  };

  accentColor: string;
  accentColorRGB: string;
  buttons: ButtonConfig[];
  atmosphere: AtmosphereConfig;
}
```

## Module Assignments

| Cluster | Modules |
|---------|---------|
| Alexandria | Start + Market |
| Alpha | Start + Live |
| Opus | Start + Live |
| Baia | Start + Governance |
| KDoT | Live + Your Standing |
| Aegis | Governance + Your Standing |

## Typography

| Element | Style |
|---------|-------|
| Cluster title | Small caps, tracking +0.12em |
| Motto | Italic serif, lighter weight |
| Metrics | Monospace tiny, dot separators |
| Chips | Small caps, pill background |
| Buttons | Small caps, generous padding |

## Implementation Order

1. Extend types.ts with new config shape
2. Build StructuralElements.tsx
3. Build SigilMonument.tsx with parallax
4. Build BriefingPanel.tsx
5. Build LiveStrip.tsx with module variants
6. Refactor HeroContent.tsx → ClusterRail.tsx
7. Update ClusterHero.tsx with grid layout
8. Populate config.ts with per-cluster data

## Files

```
packages/bb-ui/src/components/ClusterHero/
├── ClusterHero.tsx          # Update - grid composer
├── config.ts                # Update - extended data
├── types.ts                 # Update - new interfaces
├── BriefingPanel.tsx        # NEW
├── SigilMonument.tsx        # NEW
├── LiveStrip.tsx            # NEW
├── ClusterRail.tsx          # NEW
├── StructuralElements.tsx   # NEW
└── HeroContent.tsx          # REMOVE
```
