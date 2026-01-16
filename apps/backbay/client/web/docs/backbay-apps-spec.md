# Backbay Apps Specification v0

> **Fantasy:** A desktop OS for realm operators—hedge fund terminals, factory desks, truth verification, and discovery surfaces woven into a coherent economic operating system.

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [App Specifications](#2-app-specifications)
   - [2.1 PORTFOLIO](#21-portfolio)
   - [2.2 VAULT](#22-vault)
   - [2.3 NODES](#23-nodes)
   - [2.4 LIVE](#24-live)
   - [2.5 PLAY](#25-play)
   - [2.6 ATLAS](#26-atlas)
   - [2.7 OPS](#27-ops)
   - [2.8 VERIFY](#28-verify)
   - [2.9 EXCHANGE](#29-exchange-seller-app)
3. [Shared Systems](#3-shared-systems)
   - [3.1 Global Search & Command Routing](#31-global-search--command-routing)
   - [3.2 Event Model (LIVE Feed)](#32-event-model-live-feed)
   - [3.3 Deep-Link Protocol](#33-deep-link-protocol)
4. [Visual & Brand Rules](#4-visual--brand-rules)
5. [Data Models](#5-data-models)
6. [Implementation Plan](#6-implementation-plan)
7. [Component Library](#7-component-library)

---

## 1. Architecture Overview

### 1.1 App Relationship Diagram

```
                              ┌─────────────┐
                              │    LIVE     │ ◄── Event aggregator
                              │  (unified   │     (reads from all)
                              │   feed)     │
                              └──────┬──────┘
                                     │ events from
        ┌────────────────────────────┼────────────────────────────┐
        │                            │                            │
        ▼                            ▼                            ▼
┌───────────────┐           ┌───────────────┐           ┌───────────────┐
│   EXCHANGE    │◄─────────►│     OPS       │──────────►│    VERIFY     │
│  (listings,   │  job refs │  (job queue,  │  proofs   │  (receipts,   │
│   leases,     │           │   execution)  │           │   gates,      │
│   venues)     │           └───────────────┘           │   disputes)   │
└───────┬───────┘                   │                   └───────────────┘
        │                           │                           ▲
        │ positions                 │ runs                      │ attestations
        ▼                           ▼                           │
┌───────────────┐           ┌───────────────┐                   │
│   PORTFOLIO   │           │    NODES      │───────────────────┘
│  (holdings,   │           │  (operators,  │  trust verification
│   PnL,        │           │   fabs,       │
│   exposure)   │           │   verifiers)  │
└───────────────┘           └───────────────┘
        │                           │
        │ stake                     │ node offers
        ▼                           ▼
┌───────────────┐           ┌───────────────┐
│    VAULT      │           │    ATLAS      │
│  (collateral, │           │  (discovery,  │
│   credits,    │           │   trending,   │
│   staking)    │           │   routes)     │
└───────────────┘           └───────────────┘
                                    │
                                    │ demand signals
                                    ▼
                            ┌───────────────┐
                            │     PLAY      │
                            │  (realms,     │
                            │   contracts,  │
                            │   missions)   │
                            └───────────────┘
```

### 1.2 Ownership Matrix

| App | Owns | Reads From | Deep-Links To |
|-----|------|------------|---------------|
| **PORTFOLIO** | Positions, PnL, exposure | EXCHANGE (listings) | EXCHANGE |
| **VAULT** | Collateral, credits, staking | PORTFOLIO (exposure) | — |
| **NODES** | Node directory, trust tiers | VERIFY (attestations) | EXCHANGE |
| **LIVE** | Event aggregation, alerts | All apps | All apps |
| **PLAY** | Realms, contracts, missions | ATLAS (demand) | OPS |
| **ATLAS** | Discovery, trending, routes | EXCHANGE, NODES | EXCHANGE, PLAY, NODES |
| **OPS** | Job queue, execution | NODES (capacity) | VERIFY |
| **VERIFY** | Receipts, proofs, disputes | OPS (runs) | — |
| **EXCHANGE** | Listings, leases, venues | VAULT, VERIFY | VAULT, VERIFY |

### 1.3 Process Registry Structure

All apps are **singletons** (one instance at a time) for cognitive clarity:

```typescript
// New registry entries
portfolio: { singleton: true, title: 'PORTFOLIO', icon: '◈' }
vault:     { singleton: true, title: 'VAULT',     icon: '⬡' }
nodes:     { singleton: true, title: 'NODES',     icon: '⬢' }
live:      { singleton: true, title: 'LIVE',      icon: '◉' }
play:      { singleton: true, title: 'PLAY',      icon: '▣' }
atlas:     { singleton: true, title: 'ATLAS',     icon: '◬' }
ops:       { singleton: true, title: 'OPS',       icon: '⚙' }
verify:    { singleton: true, title: 'VERIFY',    icon: '✓' }
exchange:  { singleton: true, title: 'EXCHANGE',  icon: '⬡' } // exists
```

---

## 2. App Specifications

---

### 2.1 PORTFOLIO

> **Fantasy:** Hedge fund terminal for a realm.

#### Ownership

| Owns | Does NOT Own |
|------|--------------|
| Positions / holdings (assets, leases, indices) | Collateral deposit mechanics (VAULT) |
| PnL, alpha, efficiency (profit per compute) | Job execution (OPS) |
| Exposure by theme, engine badge, trust tier | Receipt truth (VERIFY) |
| Season/leaderboard metrics (read-only v0) | |

#### v0 Screens

**Screen 1: Positions Table**
```
┌─────────────────────────────────────────────────────────────────┐
│ PORTFOLIO                                              [_][□][×]│
├─────────────────────────────────────────────────────────────────┤
│ ◈ POSITIONS   │ EXPOSURE   │ PERFORMANCE                       │
├───────────────┴─────────────────────────────────────────────────┤
│                                                                 │
│  ASSET              TYPE      QTY    VALUE      PNL    ACTION   │
│  ─────────────────────────────────────────────────────────────  │
│  SKY-CITADEL-001    Asset     1      2,400 ◈   +12%   [OPEN]    │
│  FORGE-LEASE-042    Lease     —      180 ◈/mo  +3%    [OPEN]    │
│  IDX-REALM-ALPHA    Index     10     890 ◈     -2%    [OPEN]    │
│  VERIFIER-NODE-07   Node      1      —         +8%    [OPEN]    │
│                                                                 │
│  ─────────────────────────────────────────────────────────────  │
│  TOTAL PORTFOLIO VALUE: 12,450 ◈        NET PNL: +847 ◈ (+7.2%) │
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│  ◈ PORTFOLIO v0.1.0 │ LAST SYNC: 00:42:17 │ INSTANCE: PRT-8a3f  │
└─────────────────────────────────────────────────────────────────┘
```

**Screen 2: Exposure Breakdown**
```
┌─────────────────────────────────────────────────────────────────┐
│  EXPOSURE BY THEME              EXPOSURE BY TRUST TIER          │
│  ─────────────────              ────────────────────            │
│  ▓▓▓▓▓▓▓░░░ CITADEL    42%     ▓▓▓▓▓▓▓▓░░ GOLD      65%        │
│  ▓▓▓▓░░░░░░ FORGE      28%     ▓▓▓░░░░░░░ SILVER    22%        │
│  ▓▓░░░░░░░░ VESSEL     15%     ▓░░░░░░░░░ BRONZE    13%        │
│  ▓░░░░░░░░░ OTHER      15%                                      │
│                                                                 │
│  EXPOSURE BY ENGINE BADGE                                       │
│  ─────────────────────                                          │
│  ▓▓▓▓▓▓░░░░ DETERMINISTIC   52%                                 │
│  ▓▓▓░░░░░░░ PROCEDURAL      31%                                 │
│  ▓▓░░░░░░░░ GENERATIVE      17%                                 │
└─────────────────────────────────────────────────────────────────┘
```

**Screen 3: PnL Chart (Stub)**
```
┌─────────────────────────────────────────────────────────────────┐
│  PERFORMANCE                                                    │
│  ───────────                                                    │
│                                                                 │
│   ◈ 900 ┤                                            ╭──●       │
│         │                                      ╭─────╯          │
│   ◈ 600 ┤                              ╭───────╯                │
│         │                        ╭─────╯                        │
│   ◈ 300 ┤              ╭─────────╯                              │
│         │        ╭─────╯                                        │
│   ◈   0 ┼────────╯                                              │
│         └─────────────────────────────────────────────────────  │
│           W1    W2    W3    W4    W5    W6    W7    W8          │
│                                                                 │
│  ALPHA: +4.2%   EFFICIENCY: 0.82 ◈/compute                      │
└─────────────────────────────────────────────────────────────────┘
```

#### Components

| Component | Description |
|-----------|-------------|
| `PositionsTable` | Sortable table with asset rows |
| `ExposureChart` | Bar charts for theme/tier/badge breakdown |
| `PnLSparkline` | Simple line chart component |
| `PositionRow` | Single position with "Open in Exchange" action |

#### Actions

| Action | Description | Deep-Link |
|--------|-------------|-----------|
| Open Position | View asset in Exchange | `exchange://listing/{id}` |
| Refresh | Sync positions from state | — |

---

### 2.2 VAULT

> **Fantasy:** Collateral is capability.

#### Ownership

| Owns | Does NOT Own |
|------|--------------|
| Collateral deposit/withdraw (with cooldown) | Job execution (OPS) |
| Credits balance + burn rate | Receipt truth (VERIFY) |
| Risk budget / concurrency caps | Positions (PORTFOLIO) |
| Staking for trust tier, slashing exposure (read-only v0) | |

#### v0 Screens

**Screen 1: Collateral + Credits Panel**
```
┌─────────────────────────────────────────────────────────────────┐
│ VAULT                                                  [_][□][×]│
├─────────────────────────────────────────────────────────────────┤
│ ⬡ COLLATERAL   │ STAKING   │ LIMITS                            │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌──────────────────────────┐  ┌──────────────────────────┐     │
│  │  COLLATERAL DEPOSITED    │  │  CREDITS BALANCE         │     │
│  │  ════════════════════    │  │  ═══════════════         │     │
│  │                          │  │                          │     │
│  │  ◈ 5,000                 │  │  ⬡ 2,340                 │     │
│  │                          │  │                          │     │
│  │  LOCKED: ◈ 1,200         │  │  BURN RATE: 12.4/day     │     │
│  │  AVAILABLE: ◈ 3,800      │  │  RUNWAY: ~188 days       │     │
│  │                          │  │                          │     │
│  │  [DEPOSIT]  [WITHDRAW]   │  │  [PURCHASE CREDITS]      │     │
│  └──────────────────────────┘  └──────────────────────────┘     │
│                                                                 │
│  COOLDOWN STATUS                                                │
│  ───────────────                                                │
│  WITHDRAW REQUEST: ◈ 500 → Available in 23:42:18                │
│  ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░░░░░░░░░ 52% complete                   │
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│  ⬡ VAULT v0.1.0 │ TRUST TIER: SILVER │ INSTANCE: VLT-2c9e       │
└─────────────────────────────────────────────────────────────────┘
```

**Screen 2: Caps & Limits**
```
┌─────────────────────────────────────────────────────────────────┐
│  RISK BUDGET                    CONCURRENCY CAPS                │
│  ───────────                    ────────────────                │
│  MAX EXPOSURE: ◈ 10,000         MAX PARALLEL JOBS: 4            │
│  CURRENT: ◈ 7,200 (72%)         ACTIVE: 2                       │
│  ▓▓▓▓▓▓▓░░░                     ▓▓░░                            │
│                                                                 │
│  SLASHING EXPOSURE (read-only)                                  │
│  ─────────────────────────────                                  │
│  AT RISK: ◈ 240 (4.8% of collateral)                            │
│  POLICY VIOLATIONS: 0                                           │
│  DISPUTES PENDING: 1                                            │
│                                                                 │
│  ┌────────────────────────────────────────────────────────┐     │
│  │  UPGRADE TRUST TIER                                    │     │
│  │  ──────────────────                                    │     │
│  │  Current: SILVER    Next: GOLD                         │     │
│  │  Requirements:                                         │     │
│  │  • Stake ◈ 2,500 additional collateral                 │     │
│  │  • Maintain 30-day clean record                        │     │
│  │  • Complete 50 verified runs (42/50)                   │     │
│  │                                                        │     │
│  │  [UPGRADE TIER] (stub)                                 │     │
│  └────────────────────────────────────────────────────────┘     │
└─────────────────────────────────────────────────────────────────┘
```

#### Components

| Component | Description |
|-----------|-------------|
| `CollateralCard` | Deposit/withdraw with balance display |
| `CreditsCard` | Balance, burn rate, runway calculation |
| `CooldownProgress` | Visual timer for pending operations |
| `RiskBudgetMeter` | Progress bar with threshold warnings |
| `TierUpgradePanel` | Requirements checklist for next tier |

#### Actions

| Action | Description | State |
|--------|-------------|-------|
| Deposit | Add collateral | Opens modal (stub) |
| Withdraw | Remove collateral (starts cooldown) | Opens modal (stub) |
| Purchase Credits | Buy operational credits | Opens modal (stub) |
| Upgrade Tier | Initiate tier upgrade | Disabled (stub) |

---

### 2.3 NODES

> **Fantasy:** Open mesh of trusted operators.

#### Ownership

| Owns | Does NOT Own |
|------|--------------|
| Node directory (Operators / Fabs / Verifiers / Relays) | Job execution (OPS) |
| Trust tier badges + policy envelopes | Receipt truth (VERIFY) |
| Connectivity/status | Collateral (VAULT) |
| Provider "offers" (capacity/lease listings) | |

#### v0 Screens

**Screen 1: Node List**
```
┌─────────────────────────────────────────────────────────────────┐
│ NODES                                                  [_][□][×]│
├─────────────────────────────────────────────────────────────────┤
│ ⬢ DIRECTORY   │ DETAIL                                         │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  FILTER: [ALL ▼]  [OPERATORS]  [FABS]  [VERIFIERS]  [RELAYS]   │
│  TIER:   [ALL ▼]  [GOLD]  [SILVER]  [BRONZE]                   │
│                                                                 │
│  NODE ID           TYPE        TIER     STATUS    UPTIME  ACT  │
│  ─────────────────────────────────────────────────────────────  │
│  OP-CITADEL-001    Operator    GOLD     ONLINE    99.8%   [→]  │
│  FAB-FORGE-042     Fab         SILVER   ONLINE    97.2%   [→]  │
│  VER-ANCHOR-007    Verifier    GOLD     ONLINE    99.9%   [→]  │
│  REL-NEXUS-003     Relay       BRONZE   DEGRADED  94.1%   [→]  │
│  OP-VESSEL-019     Operator    SILVER   OFFLINE   —       [→]  │
│  FAB-REALM-088     Fab         GOLD     ONLINE    98.7%   [→]  │
│                                                                 │
│  SHOWING 6 of 142 NODES                              [LOAD MORE]│
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│  ⬢ NODES v0.1.0 │ MESH HEALTH: 98.2% │ INSTANCE: NOD-4f1a      │
└─────────────────────────────────────────────────────────────────┘
```

**Screen 2: Node Detail**
```
┌─────────────────────────────────────────────────────────────────┐
│  NODE: OP-CITADEL-001                                           │
│  ─────────────────────                                          │
│                                                                 │
│  TYPE: Operator                 TRUST TIER: GOLD                │
│  STATUS: ONLINE                 UPTIME (30d): 99.8%             │
│  JOINED: 2024-08-15             RUNS COMPLETED: 2,847           │
│                                                                 │
│  CAPABILITIES                                                   │
│  ────────────                                                   │
│  • Deterministic rendering (Blender 4.2)                        │
│  • Gate verification (pytest, mypy, ruff)                       │
│  • Proof anchoring (IPFS, Arweave)                              │
│                                                                 │
│  ACCEPTED POLICIES (stub)                                       │
│  ─────────────────────                                          │
│  • POL-CLEANROOM-v2                                             │
│  • POL-DETERMINISTIC-v1                                         │
│  • POL-ESCROW-STANDARD                                          │
│                                                                 │
│  OFFERS                                                         │
│  ──────                                                         │
│  ┌────────────────────────────────────────────────────────┐     │
│  │  CAPACITY LEASE: 4 GPU-hours available                 │     │
│  │  RATE: 12 ◈/hour    MIN: 1 hour    MAX: 24 hours       │     │
│  │  [VIEW IN EXCHANGE]                                    │     │
│  └────────────────────────────────────────────────────────┘     │
│                                                                 │
│  [BACK TO LIST]                                                 │
└─────────────────────────────────────────────────────────────────┘
```

#### Components

| Component | Description |
|-----------|-------------|
| `NodeTable` | Filterable list with type/tier/status columns |
| `NodeFilters` | Toggle buttons for type and tier |
| `NodeRow` | Single node with status indicator |
| `NodeDetail` | Full node profile with capabilities |
| `OfferCard` | Capacity/lease offer with Exchange link |
| `TrustBadge` | Colored badge for trust tier |
| `StatusIndicator` | Online/Offline/Degraded dot |

#### Actions

| Action | Description | Deep-Link |
|--------|-------------|-----------|
| View Node | Open node detail panel | — |
| View Offer | Open offer in Exchange | `exchange://lease/{id}` |

---

### 2.4 LIVE

> **Fantasy:** The pulse of the realm economy + security.

#### Ownership

| Owns | Does NOT Own |
|------|--------------|
| Event stream aggregator | Underlying event sources |
| Alerts, anomalies, disputes, gate regressions | Event resolution |
| Quick actions to underlying apps | |

#### v0 Screens

**Main Screen: Feed + Strips**
```
┌─────────────────────────────────────────────────────────────────┐
│ LIVE                                                   [_][□][×]│
├─────────────────────────────────────────────────────────────────┤
│ ◉ FEED   │ NOW RUNNING   │ AT RISK                             │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  FILTER: [ALL ▼]  [MARKET]  [OPS]  [VERIFY]  [SECURITY]        │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │  NOW RUNNING                                            │    │
│  │  ───────────                                            │    │
│  │  ▶ JOB-4a2f: Citadel render batch (2/8 complete)  [→]   │    │
│  │  ▶ JOB-7c1e: Gate verification suite              [→]   │    │
│  │  ▶ JOB-9d3b: Proof anchoring (pending)            [→]   │    │
│  └─────────────────────────────────────────────────────────┘    │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │  AT RISK                                                │    │
│  │  ───────                                                │    │
│  │  ⚠ NODE-REL-003: Policy violation detected        [→]   │    │
│  │  ⚠ DISPUTE-042: Pending adjudication              [→]   │    │
│  └─────────────────────────────────────────────────────────┘    │
│                                                                 │
│  EVENT FEED                                                     │
│  ──────────                                                     │
│  00:42:17  MARKET   NEW LISTING VERIFIED.              [→]      │
│  00:41:52  OPS      JOB-4a2f: Step 3/8 complete.       [→]      │
│  00:41:23  VERIFY   GATE PASS RATE +3.2%.              [→]      │
│  00:40:58  SECURITY NODE QUARANTINED.                  [→]      │
│  00:40:12  MARKET   LEASE CONTRACT ANCHORED.           [→]      │
│  00:39:47  OPS      JOB-7c1e: Gate verification start. [→]      │
│  00:39:02  VERIFY   RECEIPT PUBLISHED: RCP-8a3f.       [→]      │
│                                                                 │
│  [LOAD MORE]                                                    │
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│  ◉ LIVE v0.1.0 │ EVENTS: 847 (24h) │ INSTANCE: LIV-9c2d        │
└─────────────────────────────────────────────────────────────────┘
```

#### Components

| Component | Description |
|-----------|-------------|
| `EventFeed` | Scrollable list of events with filters |
| `EventRow` | Single event with category badge and action |
| `NowRunningStrip` | Horizontal strip of active jobs |
| `AtRiskStrip` | Horizontal strip of violations/disputes |
| `CategoryFilter` | Toggle buttons for event categories |
| `SeverityBadge` | Info/Warn/Critical indicator |

#### Event Schema

```typescript
interface LiveEvent {
  event_id: string;
  category: 'MARKET' | 'OPS' | 'VERIFY' | 'SECURITY' | 'PLAY';
  title: string;
  severity: 'info' | 'warn' | 'critical';
  timestamp: string;
  ref: {
    app: string;
    entity_id: string;
  };
}
```

#### Actions

| Action | Description | Deep-Link |
|--------|-------------|-----------|
| Open Event | Navigate to source app | Dynamic based on `ref` |

---

### 2.5 PLAY

> **Fantasy:** The world. Contracts, missions, progression.

#### Ownership

| Owns | Does NOT Own |
|------|--------------|
| Enter realm HQ (3D surface later) | Asset listings (EXCHANGE) |
| Contracts/missions to produce outputs | Job execution (OPS) |
| "Quest" loop that generates demand signals | Discovery (ATLAS) |

#### v0 Screens

**Screen 1: Realm List**
```
┌─────────────────────────────────────────────────────────────────┐
│ PLAY                                                   [_][□][×]│
├─────────────────────────────────────────────────────────────────┤
│ ▣ REALMS   │ CONTRACTS   │ MISSIONS                            │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  YOUR REALMS                                                    │
│  ───────────                                                    │
│  ┌────────────────────────────────────────────────────────┐     │
│  │  CITADEL PRIME                                         │     │
│  │  ═══════════════                                       │     │
│  │  Status: ACTIVE         Population: 12,847             │     │
│  │  Treasury: ◈ 24,500     Active Contracts: 7            │     │
│  │                                                        │     │
│  │  [ENTER HQ]  [VIEW CONTRACTS]  [LAUNCH MISSION]        │     │
│  └────────────────────────────────────────────────────────┘     │
│                                                                 │
│  ┌────────────────────────────────────────────────────────┐     │
│  │  FORGE DEPTHS                                          │     │
│  │  ════════════                                          │     │
│  │  Status: BUILDING       Population: 2,103              │     │
│  │  Treasury: ◈ 8,200      Active Contracts: 3            │     │
│  │                                                        │     │
│  │  [ENTER HQ]  [VIEW CONTRACTS]  [LAUNCH MISSION]        │     │
│  └────────────────────────────────────────────────────────┘     │
│                                                                 │
│  [CREATE NEW REALM] (stub)                                      │
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│  ▣ PLAY v0.1.0 │ REALMS: 2 │ INSTANCE: PLY-5e7f                 │
└─────────────────────────────────────────────────────────────────┘
```

**Screen 2: Contracts Board (Stub)**
```
┌─────────────────────────────────────────────────────────────────┐
│  CONTRACTS: CITADEL PRIME                                       │
│  ────────────────────────                                       │
│                                                                 │
│  CONTRACT             TYPE       REWARD     STATUS    DUE       │
│  ─────────────────────────────────────────────────────────────  │
│  Watchtower Models    Asset      ◈ 500      OPEN      3d        │
│  Guard Animations     Asset      ◈ 240      CLAIMED   5d        │
│  Dungeon Tileset      Asset      ◈ 800      OPEN      7d        │
│  Defense AI Agent     Compute    ◈ 120/mo   ACTIVE    —         │
│                                                                 │
│  [CLAIM CONTRACT] (stub)                                        │
└─────────────────────────────────────────────────────────────────┘
```

**Screen 3: Launch Mission (Stub)**
```
┌─────────────────────────────────────────────────────────────────┐
│  LAUNCH MISSION                                                 │
│  ──────────────                                                 │
│                                                                 │
│  MISSION TYPE: [Asset Production ▼]                             │
│                                                                 │
│  DESCRIPTION:                                                   │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │  Generate 12 citadel wall segments with gate variants.  │    │
│  │                                                         │    │
│  └─────────────────────────────────────────────────────────┘    │
│                                                                 │
│  BUDGET: ◈ 600                                                  │
│  DEADLINE: 7 days                                               │
│  QUALITY TIER: GOLD                                             │
│                                                                 │
│  [CREATE WORK ORDER] (stub) → Opens OPS                         │
└─────────────────────────────────────────────────────────────────┘
```

#### Components

| Component | Description |
|-----------|-------------|
| `RealmCard` | Realm summary with stats and actions |
| `ContractsTable` | List of available/active contracts |
| `MissionLauncher` | Form to create work orders |
| `RealmHQ` | 3D viewport placeholder (stub) |

#### Actions

| Action | Description | Deep-Link |
|--------|-------------|-----------|
| Enter HQ | Open 3D realm view | — (stub) |
| View Contracts | Show contracts for realm | — |
| Launch Mission | Create work order | `ops://create` |
| Claim Contract | Accept contract | — (stub) |

---

### 2.6 ATLAS

> **Fantasy:** Discovery + navigation + trade routes.

#### Ownership

| Owns | Does NOT Own |
|------|--------------|
| Explore realms / venues / markets | Listings (EXCHANGE) |
| Trending assets, indices, styles | Node directory (NODES) |
| Demand signals and "alpha inputs" | Realm ownership (PLAY) |

#### v0 Screens

**Main Screen: Search + Discovery**
```
┌─────────────────────────────────────────────────────────────────┐
│ ATLAS                                                  [_][□][×]│
├─────────────────────────────────────────────────────────────────┤
│ ◬ DISCOVER   │ TRENDING   │ ROUTES                             │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │  🔍 Search realms, venues, assets, styles...            │    │
│  └─────────────────────────────────────────────────────────┘    │
│                                                                 │
│  CATEGORIES                                                     │
│  ──────────                                                     │
│  [REALMS]  [VENUES]  [ASSETS]  [INDICES]  [STYLES]             │
│                                                                 │
│  TRENDING ASSETS                                                │
│  ───────────────                                                │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │  ▲ +24%      │  │  ▲ +18%      │  │  ▲ +12%      │          │
│  │  CITADEL     │  │  FORGE       │  │  VESSEL      │          │
│  │  WALLS       │  │  HAMMERS     │  │  HULLS       │          │
│  │  ◈ 2,400     │  │  ◈ 890       │  │  ◈ 1,200     │          │
│  │  [VIEW]      │  │  [VIEW]      │  │  [VIEW]      │          │
│  └──────────────┘  └──────────────┘  └──────────────┘          │
│                                                                 │
│  TRENDING VENUES                                                │
│  ───────────────                                                │
│  CITADEL EXCHANGE     Vol: ◈ 124K     Listings: 847    [→]     │
│  FORGE MARKET         Vol: ◈ 89K      Listings: 423    [→]     │
│  REALM NEXUS          Vol: ◈ 67K      Listings: 312    [→]     │
│                                                                 │
│  OPPORTUNITY SIGNALS (alpha inputs)                             │
│  ──────────────────────────────────                             │
│  • High demand for defensive structures (+42% searches)         │
│  • Forge-style assets underpriced vs. demand                    │
│  • New realm "DEPTHS" seeking founding operators                │
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│  ◬ ATLAS v0.1.0 │ INDEXED: 12,847 │ INSTANCE: ATL-3b8c         │
└─────────────────────────────────────────────────────────────────┘
```

#### Components

| Component | Description |
|-----------|-------------|
| `SearchBar` | Global search with category hints |
| `CategoryTabs` | Filter by realm/venue/asset/index/style |
| `TrendingGrid` | Cards showing trending items with delta |
| `VenueRow` | Venue with volume and listing count |
| `OpportunityCard` | Alpha signal with action |

#### Actions

| Action | Description | Deep-Link |
|--------|-------------|-----------|
| View Asset | Open in Exchange | `exchange://listing/{id}` |
| View Venue | Open in Exchange | `exchange://venue/{id}` |
| View Realm | Open in Play | `play://realm/{id}` |
| View Node | Open in Nodes | `nodes://node/{id}` |

---

### 2.7 OPS

> **Fantasy:** Factory operations desk.

#### Ownership

| Owns | Does NOT Own |
|------|--------------|
| Job queue + running jobs + blocked/quarantined | Asset listings (EXCHANGE) |
| Throughput, cost, gate status | Proof verification (VERIFY) |
| Rerun, pause, quarantine actions | Collateral (VAULT) |

#### v0 Screens

**Screen 1: Queue List**
```
┌─────────────────────────────────────────────────────────────────┐
│ OPS                                                    [_][□][×]│
├─────────────────────────────────────────────────────────────────┤
│ ⚙ QUEUE   │ RUNNING   │ COMPLETED   │ BLOCKED                  │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  THROUGHPUT: 42 jobs/day    COST (24h): ◈ 847    PASS: 94.2%   │
│                                                                 │
│  JOB ID        TYPE       STATUS      PROGRESS   GATE    ACT   │
│  ─────────────────────────────────────────────────────────────  │
│  JOB-4a2f      Render     RUNNING     ▓▓▓▓▓░░░   —       [→]   │
│  JOB-7c1e      Verify     RUNNING     ▓▓░░░░░░   —       [→]   │
│  JOB-9d3b      Anchor     PENDING     ░░░░░░░░   —       [→]   │
│  JOB-2e5a      Render     QUEUED      ░░░░░░░░   —       [→]   │
│  JOB-8f4c      Export     QUEUED      ░░░░░░░░   —       [→]   │
│                                                                 │
│  ─────────────────────────────────────────────────────────────  │
│  JOB-1b3d      Render     BLOCKED     ▓▓▓▓░░░░   FAIL    [→]   │
│  JOB-6a9e      Verify     QUARANTINE  ░░░░░░░░   —       [→]   │
│                                                                 │
│  [CREATE JOB]                                                   │
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│  ⚙ OPS v0.1.0 │ QUEUE: 5 │ RUNNING: 2 │ INSTANCE: OPS-7d4e     │
└─────────────────────────────────────────────────────────────────┘
```

**Screen 2: Job Detail**
```
┌─────────────────────────────────────────────────────────────────┐
│  JOB: JOB-4a2f                                                  │
│  ────────────                                                   │
│                                                                 │
│  TYPE: Render              STATUS: RUNNING                      │
│  CREATED: 00:38:42         NODE: FAB-FORGE-042                  │
│  COST: ◈ 24 (est.)         PRIORITY: NORMAL                     │
│                                                                 │
│  STEPS                                                          │
│  ─────                                                          │
│  ✓ 1. Initialize workspace                    00:00:12          │
│  ✓ 2. Load asset bundle                       00:00:45          │
│  ✓ 3. Configure render settings               00:00:08          │
│  ▶ 4. Render frame batch 1/3                  00:02:17...       │
│  ○ 5. Render frame batch 2/3                                    │
│  ○ 6. Render frame batch 3/3                                    │
│  ○ 7. Composite outputs                                         │
│  ○ 8. Generate proof bundle                                     │
│                                                                 │
│  LOGS (last 10 lines)                                           │
│  ────────────────────                                           │
│  [00:02:14] Rendering frame 12/36...                            │
│  [00:02:15] Rendering frame 13/36...                            │
│  [00:02:17] Rendering frame 14/36...                            │
│                                                                 │
│  GATE RESULTS                                                   │
│  ────────────                                                   │
│  (pending - job not complete)                  [VIEW IN VERIFY] │
│                                                                 │
│  [PAUSE]  [RERUN]  [QUARANTINE]                [BACK TO QUEUE]  │
└─────────────────────────────────────────────────────────────────┘
```

#### Components

| Component | Description |
|-----------|-------------|
| `JobQueue` | Tabbed list of jobs by status |
| `JobRow` | Single job with progress bar |
| `JobDetail` | Full job view with steps and logs |
| `StepList` | Ordered steps with status indicators |
| `LogViewer` | Scrollable log tail |
| `GateResults` | Summary of gate outcomes |
| `ThroughputBar` | Stats strip at top |

#### Actions

| Action | Description | Deep-Link |
|--------|-------------|-----------|
| View Job | Open job detail | — |
| Pause | Pause running job | — |
| Rerun | Restart failed job | — |
| Quarantine | Isolate problematic job | — |
| View in Verify | Open proof in Verify | `verify://receipt/{id}` |
| Create Job | Open job creation form | — |

---

### 2.8 VERIFY

> **Fantasy:** Truth and settlement conditions.

#### Ownership

| Owns | Does NOT Own |
|------|--------------|
| RunReceipts, proof bundles, attestations | Job execution (OPS) |
| Gate reports (QA, compatibility, cleanroom) | Asset listings (EXCHANGE) |
| Disputes and adjudication state | |

#### v0 Screens

**Screen 1: Receipt List**
```
┌─────────────────────────────────────────────────────────────────┐
│ VERIFY                                                 [_][□][×]│
├─────────────────────────────────────────────────────────────────┤
│ ✓ RECEIPTS   │ DISPUTES   │ ANCHORED                           │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  FILTER: [ALL ▼]  [PASSED]  [FAILED]  [PENDING]                │
│                                                                 │
│  RECEIPT ID      JOB          GATES    STATUS     ANCHORED     │
│  ─────────────────────────────────────────────────────────────  │
│  RCP-8a3f        JOB-4a2f     3/3      PASSED     ✓ IPFS       │
│  RCP-7b2e        JOB-7c1e     2/3      FAILED     —            │
│  RCP-6c1d        JOB-9d3b     —        PENDING    —            │
│  RCP-5d0c        JOB-2e5a     3/3      PASSED     ✓ ARWEAVE    │
│  RCP-4e9b        JOB-8f4c     3/3      PASSED     ✓ IPFS       │
│                                                                 │
│  DISPUTES                                                       │
│  ────────                                                       │
│  DSP-042: RCP-7b2e gate failure contested    STATUS: PENDING   │
│           [VIEW DISPUTE]                                        │
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│  ✓ VERIFY v0.1.0 │ RECEIPTS: 847 │ INSTANCE: VER-2a5f          │
└─────────────────────────────────────────────────────────────────┘
```

**Screen 2: Receipt Detail**
```
┌─────────────────────────────────────────────────────────────────┐
│  RECEIPT: RCP-8a3f                                              │
│  ─────────────────                                              │
│                                                                 │
│  JOB: JOB-4a2f                 NODE: FAB-FORGE-042              │
│  CREATED: 00:42:17             STATUS: PASSED                   │
│                                                                 │
│  HASHES                                                         │
│  ──────                                                         │
│  Input:  sha256:a3f8c2e1...                                     │
│  Output: sha256:7b4d9e2f...                                     │
│  Proof:  sha256:1c5a8b3e...                                     │
│                                                                 │
│  POLICY ENVELOPE                                                │
│  ───────────────                                                │
│  POL-CLEANROOM-v2     ✓ Verified                                │
│  POL-DETERMINISTIC-v1 ✓ Verified                                │
│                                                                 │
│  GATE OUTCOMES                                                  │
│  ─────────────                                                  │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │  GATE              RESULT    SCORE    THRESHOLD         │    │
│  │  ───────────────────────────────────────────────────    │    │
│  │  pytest            PASS      42/42    100%              │    │
│  │  mypy              PASS      0 errors 0                 │    │
│  │  realism-critic    PASS      0.847    > 0.75            │    │
│  └─────────────────────────────────────────────────────────┘    │
│                                                                 │
│  ANCHOR STATUS                                                  │
│  ─────────────                                                  │
│  IPFS: ipfs://Qm...8a3f                    [COPY]               │
│  ARWEAVE: (not anchored)                   [ANCHOR] (stub)      │
│                                                                 │
│  [OPEN DISPUTE] (stub)                     [BACK TO LIST]       │
└─────────────────────────────────────────────────────────────────┘
```

#### Components

| Component | Description |
|-----------|-------------|
| `ReceiptList` | Filterable list of receipts |
| `ReceiptRow` | Single receipt with status badge |
| `ReceiptDetail` | Full receipt with hashes and gates |
| `HashDisplay` | Truncated hash with copy button |
| `GateOutcomeTable` | Gate results with scores |
| `PolicyEnvelope` | List of verified policies |
| `DisputeCard` | Dispute summary with action |
| `AnchorStatus` | Anchor state with action buttons |

#### Actions

| Action | Description | Deep-Link |
|--------|-------------|-----------|
| View Receipt | Open receipt detail | — |
| Copy Hash | Copy to clipboard | — |
| Anchor Proof | Publish to storage | — (stub) |
| Open Dispute | Contest gate result | — (stub) |
| View Dispute | Open dispute detail | — |

---

### 2.9 EXCHANGE (Seller App)

> **Fantasy:** You're running a market venue.

*Note: EXCHANGE already exists. This spec extends it with seller-focused features.*

#### Ownership

| Owns | Does NOT Own |
|------|--------------|
| Listings (fixed price, auction, negotiated) | Collateral deposit (VAULT) |
| Leasing (agents/fabs/verifiers/capacity) | Job execution (OPS) |
| Venue creation/config | Receipt truth (VERIFY) |
| Royalties + lineage (stub) | |

#### v0 Tabs

**Tab 1: Listings (Create Listing)**
```
┌─────────────────────────────────────────────────────────────────┐
│  YOUR LISTINGS                                                  │
│  ─────────────                                                  │
│                                                                 │
│  LISTING ID    ASSET           PRICE    TYPE      STATUS       │
│  ─────────────────────────────────────────────────────────────  │
│  LST-001       Citadel Wall    ◈ 240    FIXED     ACTIVE       │
│  LST-002       Forge Hammer    ◈ 180    AUCTION   BIDDING      │
│  LST-003       Vessel Hull     ◈ 500    NEGOT.    PENDING      │
│                                                                 │
│  [CREATE LISTING]                                               │
└─────────────────────────────────────────────────────────────────┘
```

**Tab 2: Lease Desk (Create Lease Offer)**
```
┌─────────────────────────────────────────────────────────────────┐
│  YOUR LEASE OFFERS                                              │
│  ─────────────────                                              │
│                                                                 │
│  OFFER ID    RESOURCE        RATE        TERM      STATUS      │
│  ─────────────────────────────────────────────────────────────  │
│  LEA-001     GPU Capacity    ◈ 12/hr    1-24h     AVAILABLE    │
│  LEA-002     Verifier Node   ◈ 50/day   7-30d     LEASED       │
│  LEA-003     Fab Agent       ◈ 8/hr     1-8h      AVAILABLE    │
│                                                                 │
│  [CREATE LEASE OFFER]                                           │
└─────────────────────────────────────────────────────────────────┘
```

**Tab 3: Venue (Create Your Market Venue)**
```
┌─────────────────────────────────────────────────────────────────┐
│  YOUR VENUES                                                    │
│  ───────────                                                    │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │  CITADEL EXCHANGE                                       │    │
│  │  ════════════════                                       │    │
│  │  Status: ACTIVE         Listings: 142                   │    │
│  │  Volume (24h): ◈ 24,500 Fee Rate: 2.5%                  │    │
│  │                                                         │    │
│  │  ALLOWED TIERS: Gold, Silver                            │    │
│  │  ESCROW RULES: Standard (stub)                          │    │
│  │                                                         │    │
│  │  [EDIT CONFIG]  [VIEW ANALYTICS]                        │    │
│  └─────────────────────────────────────────────────────────┘    │
│                                                                 │
│  [CREATE VENUE]                                                 │
└─────────────────────────────────────────────────────────────────┘
```

**Tab 4: Verification (Links to VERIFY)**
```
┌─────────────────────────────────────────────────────────────────┐
│  LISTING VERIFICATION                                           │
│  ────────────────────                                           │
│                                                                 │
│  Recent proof bundles for your listings:                        │
│                                                                 │
│  LISTING       RECEIPT      STATUS     ANCHORED                 │
│  ─────────────────────────────────────────────────────────────  │
│  LST-001       RCP-8a3f     VERIFIED   ✓ IPFS     [VIEW]        │
│  LST-002       RCP-7b2e     PENDING    —          [VIEW]        │
│                                                                 │
│  [OPEN VERIFY APP]                                              │
└─────────────────────────────────────────────────────────────────┘
```

**Tab 5: Vault (Read-only, Links to VAULT)**
```
┌─────────────────────────────────────────────────────────────────┐
│  VAULT QUICK VIEW                                               │
│  ────────────────                                               │
│                                                                 │
│  COLLATERAL: ◈ 5,000        CREDITS: ⬡ 2,340                    │
│  TRUST TIER: SILVER         RUNWAY: ~188 days                   │
│                                                                 │
│  [OPEN VAULT APP]                                               │
└─────────────────────────────────────────────────────────────────┘
```

#### Components (New)

| Component | Description |
|-----------|-------------|
| `CreateListingModal` | Form for new listing |
| `CreateLeaseModal` | Form for lease offer |
| `CreateVenueModal` | Form for venue creation |
| `VenueCard` | Venue summary with config |
| `ListingVerificationTable` | Receipts for listings |
| `VaultQuickView` | Read-only vault summary |

---

## 3. Shared Systems

### 3.1 Global Search & Command Routing

#### Query Intent Mapping

| Query Contains | Routes To |
|----------------|-----------|
| `listing`, `sell`, `lease`, `venue` | EXCHANGE |
| `collateral`, `credits`, `stake` | VAULT |
| `pnl`, `positions`, `exposure` | PORTFOLIO |
| `job`, `queue`, `run` | OPS |
| `receipt`, `proof`, `attestation`, `dispute` | VERIFY |
| `node`, `operator`, `fab`, `verifier` | NODES |
| `realm`, `mission`, `contract` | PLAY |
| `discover`, `trending`, `atlas`, `routes` | ATLAS |
| `live`, `alerts`, `feed` | LIVE |

#### Command Palette Suggestions (v0 Optional)

```
open portfolio
open vault
open nodes
sell                    → opens EXCHANGE
run fab                 → opens OPS with create job
verify latest           → opens VERIFY filtered to recent
```

#### Implementation

```typescript
// src/lib/commandRouter.ts
interface CommandRoute {
  pattern: RegExp;
  app: string;
  action?: string;
  params?: Record<string, string>;
}

const routes: CommandRoute[] = [
  { pattern: /^open\s+portfolio$/i, app: 'portfolio' },
  { pattern: /^open\s+vault$/i, app: 'vault' },
  { pattern: /^open\s+nodes$/i, app: 'nodes' },
  { pattern: /^sell$/i, app: 'exchange', action: 'create-listing' },
  { pattern: /^run\s+fab$/i, app: 'ops', action: 'create-job' },
  { pattern: /^verify\s+latest$/i, app: 'verify', params: { filter: 'recent' } },
  // ... search intents
];

export function routeCommand(query: string): CommandRoute | null {
  for (const route of routes) {
    if (route.pattern.test(query)) {
      return route;
    }
  }
  return null;
}
```

### 3.2 Event Model (LIVE Feed)

#### Unified Event Schema

```typescript
// src/types/events.ts
interface LiveEvent {
  event_id: string;
  category: EventCategory;
  title: string;
  severity: 'info' | 'warn' | 'critical';
  timestamp: string; // ISO 8601
  ref: EventRef;
}

type EventCategory = 'MARKET' | 'OPS' | 'VERIFY' | 'SECURITY' | 'PLAY';

interface EventRef {
  app: string;        // e.g., 'exchange', 'ops', 'verify'
  entity_type: string; // e.g., 'listing', 'job', 'receipt'
  entity_id: string;
}
```

#### Example Events

| Category | Title | Severity |
|----------|-------|----------|
| MARKET | NEW LISTING VERIFIED. | info |
| MARKET | LEASE CONTRACT ANCHORED. | info |
| OPS | JOB-4a2f: Step 3/8 complete. | info |
| OPS | JOB-1b3d: Gate failure. | warn |
| VERIFY | GATE PASS RATE +3.2%. | info |
| VERIFY | DISPUTE OPENED. | warn |
| SECURITY | NODE QUARANTINED (POLICY VIOLATION). | critical |
| SECURITY | TRUST TIER DOWNGRADE. | warn |
| PLAY | REALM FOUNDED: DEPTHS. | info |
| PLAY | CONTRACT CLAIMED. | info |

#### Event Store

```typescript
// src/state/eventStore.ts
import { create } from 'zustand';

interface EventStore {
  events: LiveEvent[];
  filters: EventCategory[];
  addEvent: (event: LiveEvent) => void;
  setFilters: (filters: EventCategory[]) => void;
  getFilteredEvents: () => LiveEvent[];
}

export const useEventStore = create<EventStore>((set, get) => ({
  events: [],
  filters: [],
  addEvent: (event) => set((state) => ({
    events: [event, ...state.events].slice(0, 1000) // Keep last 1000
  })),
  setFilters: (filters) => set({ filters }),
  getFilteredEvents: () => {
    const { events, filters } = get();
    if (filters.length === 0) return events;
    return events.filter((e) => filters.includes(e.category));
  },
}));
```

### 3.3 Deep-Link Protocol

#### URL Scheme

```
{app}://{action}/{entity_id}?{params}
```

#### Examples

```
exchange://listing/LST-001
exchange://lease/LEA-002
exchange://venue/VEN-001
ops://job/JOB-4a2f
ops://create
verify://receipt/RCP-8a3f
verify://dispute/DSP-042
nodes://node/OP-CITADEL-001
play://realm/CITADEL-PRIME
play://contract/CTR-001
portfolio://position/POS-001
vault://collateral
atlas://search?q=citadel
live://event/EVT-001
```

#### Implementation

```typescript
// src/lib/deepLink.ts
interface DeepLink {
  app: string;
  action: string;
  entityId?: string;
  params?: Record<string, string>;
}

export function parseDeepLink(url: string): DeepLink | null {
  const match = url.match(/^(\w+):\/\/(\w+)(?:\/([^?]+))?(?:\?(.+))?$/);
  if (!match) return null;

  const [, app, action, entityId, queryString] = match;
  const params = queryString
    ? Object.fromEntries(new URLSearchParams(queryString))
    : undefined;

  return { app, action, entityId, params };
}

export function navigateToDeepLink(link: DeepLink) {
  const processStore = useProcessStore.getState();
  processStore.open(link.app, {
    action: link.action,
    entityId: link.entityId,
    ...link.params,
  });
}
```

---

## 4. Visual & Brand Rules

### 4.1 Typography

| Element | Font | Size | Weight | Case |
|---------|------|------|--------|------|
| App titles | Cinzel | 1.25rem | 600 | UPPERCASE |
| Section headers | Rajdhani | 0.875rem | 600 | UPPERCASE |
| Body text | Rajdhani | 0.875rem | 400 | Sentence |
| Data/mono | JetBrains Mono | 0.75rem | 400 | — |
| Labels | Rajdhani | 0.65rem | 500 | UPPERCASE |

### 4.2 Color Usage

| Purpose | Color | Token |
|---------|-------|-------|
| Primary CTA | Gold (#d4a84b) | `theme.colors.gold` |
| Secondary accent | Steel (#4a6fa5) | `theme.colors.steel` |
| Live/actionable | Steel bright (#6b8cbe) | `theme.colors.steelBright` |
| Trust tier: Gold | Gold | `theme.colors.gold` |
| Trust tier: Silver | Steel | `theme.colors.steel` |
| Trust tier: Bronze | #8b6914 | (new token) |
| Verified badge | Gold | `theme.colors.gold` |
| Warning | #c9a227 | (new token) |
| Critical | #a33 | (new token) |

### 4.3 Terminology

| Avoid | Use Instead |
|-------|-------------|
| Store | Exchange / Venue / Desk |
| Buy | Acquire / Claim |
| Cart | — (no cart concept) |
| Checkout | Settlement |
| User | Operator |
| Account | Vault |

### 4.4 UI Patterns

- **Single-word uppercase labels** in nav and window titles
- **Operator clearance/status** visible in Start Menu and EXCHANGE header
- **Gold accents** reserved for CTAs, trust tier, verified states
- **Steel/blue accents** for live indicators, update/run buttons
- **Progress bars** use 10-segment blocks: `▓▓▓▓░░░░░░`
- **Status dots**: ONLINE (green), OFFLINE (red dim), DEGRADED (yellow)

---

## 5. Data Models

### 5.1 Core Entities

```typescript
// src/types/entities.ts

// PORTFOLIO
interface Position {
  id: string;
  asset_type: 'asset' | 'lease' | 'index' | 'node';
  asset_id: string;
  asset_name: string;
  quantity: number;
  value: number;
  pnl_percent: number;
  pnl_absolute: number;
}

// VAULT
interface VaultState {
  collateral_deposited: number;
  collateral_locked: number;
  collateral_available: number;
  credits_balance: number;
  burn_rate: number; // per day
  trust_tier: 'bronze' | 'silver' | 'gold';
  pending_withdrawals: PendingWithdrawal[];
}

interface PendingWithdrawal {
  amount: number;
  requested_at: string;
  available_at: string;
}

// NODES
interface Node {
  id: string;
  type: 'operator' | 'fab' | 'verifier' | 'relay';
  trust_tier: 'bronze' | 'silver' | 'gold';
  status: 'online' | 'offline' | 'degraded';
  uptime_percent: number;
  capabilities: string[];
  policies: string[];
  offers: NodeOffer[];
}

interface NodeOffer {
  id: string;
  resource_type: string;
  rate: number;
  rate_unit: string;
  min_term: string;
  max_term: string;
}

// PLAY
interface Realm {
  id: string;
  name: string;
  status: 'active' | 'building' | 'archived';
  population: number;
  treasury: number;
  active_contracts: number;
}

interface Contract {
  id: string;
  realm_id: string;
  title: string;
  type: 'asset' | 'compute' | 'service';
  reward: number;
  reward_unit: string;
  status: 'open' | 'claimed' | 'active' | 'completed';
  due_date?: string;
}

// OPS
interface Job {
  id: string;
  type: 'render' | 'verify' | 'anchor' | 'export' | 'generate';
  status: 'queued' | 'running' | 'completed' | 'blocked' | 'quarantine';
  progress: number; // 0-100
  node_id?: string;
  cost_estimate: number;
  steps: JobStep[];
  gate_status?: 'pass' | 'fail' | 'pending';
  receipt_id?: string;
}

interface JobStep {
  index: number;
  name: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  duration_ms?: number;
}

// VERIFY
interface Receipt {
  id: string;
  job_id: string;
  node_id: string;
  status: 'pending' | 'passed' | 'failed';
  created_at: string;
  hashes: {
    input: string;
    output: string;
    proof: string;
  };
  policies: PolicyVerification[];
  gates: GateOutcome[];
  anchors: Anchor[];
}

interface PolicyVerification {
  policy_id: string;
  verified: boolean;
}

interface GateOutcome {
  gate_name: string;
  result: 'pass' | 'fail';
  score?: number;
  threshold?: number;
}

interface Anchor {
  provider: 'ipfs' | 'arweave';
  uri: string;
  anchored_at: string;
}

interface Dispute {
  id: string;
  receipt_id: string;
  status: 'pending' | 'resolved' | 'rejected';
  opened_at: string;
  reason: string;
}

// EXCHANGE
interface Listing {
  id: string;
  asset_id: string;
  asset_name: string;
  price: number;
  price_type: 'fixed' | 'auction' | 'negotiated';
  trust_tier: 'bronze' | 'silver' | 'gold';
  verified: boolean;
  status: 'active' | 'sold' | 'cancelled';
}

interface LeaseOffer {
  id: string;
  resource_type: string;
  rate: number;
  rate_unit: string;
  min_term: string;
  max_term: string;
  status: 'available' | 'leased';
}

interface Venue {
  id: string;
  name: string;
  status: 'active' | 'paused';
  listings_count: number;
  volume_24h: number;
  fee_rate: number;
  allowed_tiers: string[];
}
```

### 5.2 Stub Data

Each app will include a `stubData.ts` file with realistic mock data for v0 development:

```typescript
// src/components/apps/Portfolio/stubData.ts
export const stubPositions: Position[] = [
  {
    id: 'POS-001',
    asset_type: 'asset',
    asset_id: 'AST-001',
    asset_name: 'SKY-CITADEL-001',
    quantity: 1,
    value: 2400,
    pnl_percent: 12,
    pnl_absolute: 288,
  },
  // ...
];
```

---

## 6. Implementation Plan

### Phase 1: Foundation (Week 1)

1. **Shared Infrastructure**
   - [ ] Create `src/types/entities.ts` with all type definitions
   - [ ] Create `src/types/events.ts` with event schema
   - [ ] Create `src/lib/deepLink.ts` with parsing/navigation
   - [ ] Create `src/lib/commandRouter.ts` with intent mapping
   - [ ] Create `src/state/eventStore.ts` for LIVE feed

2. **Component Library Extensions**
   - [ ] `StatusIndicator` - Online/Offline/Degraded dot
   - [ ] `TrustBadge` - Gold/Silver/Bronze tier badge
   - [ ] `SeverityBadge` - Info/Warn/Critical indicator
   - [ ] `ProgressBlocks` - 10-segment progress bar
   - [ ] `HashDisplay` - Truncated hash with copy
   - [ ] `DataTable` - Sortable table with consistent styling
   - [ ] `FilterBar` - Toggle button group for filters
   - [ ] `StatCard` - Metric display card
   - [ ] `QuickViewPanel` - Read-only summary with link

3. **Process Registry Updates**
   - [ ] Add all 8 new app definitions (stubs)
   - [ ] Update desktop icon groups
   - [ ] Add to pinned/market apps

### Phase 2: Core Apps (Week 2)

4. **PORTFOLIO**
   - [ ] `PositionsTable` component
   - [ ] `ExposureChart` component
   - [ ] `PnLSparkline` component
   - [ ] Stub data integration
   - [ ] Deep-link to Exchange

5. **VAULT**
   - [ ] `CollateralCard` component
   - [ ] `CreditsCard` component
   - [ ] `CooldownProgress` component
   - [ ] `TierUpgradePanel` component
   - [ ] Stub modals for deposit/withdraw

6. **OPS**
   - [ ] `JobQueue` component with tabs
   - [ ] `JobRow` component
   - [ ] `JobDetail` component
   - [ ] `StepList` component
   - [ ] `LogViewer` component
   - [ ] Deep-link to Verify

7. **VERIFY**
   - [ ] `ReceiptList` component
   - [ ] `ReceiptDetail` component
   - [ ] `GateOutcomeTable` component
   - [ ] `AnchorStatus` component
   - [ ] `DisputeCard` component

### Phase 3: Network Apps (Week 3)

8. **NODES**
   - [ ] `NodeTable` component
   - [ ] `NodeFilters` component
   - [ ] `NodeDetail` panel
   - [ ] `OfferCard` component
   - [ ] Deep-link to Exchange

9. **LIVE**
   - [ ] `EventFeed` component
   - [ ] `EventRow` component
   - [ ] `NowRunningStrip` component
   - [ ] `AtRiskStrip` component
   - [ ] Event store integration
   - [ ] Deep-link routing

10. **ATLAS**
    - [ ] `SearchBar` component
    - [ ] `CategoryTabs` component
    - [ ] `TrendingGrid` component
    - [ ] `VenueRow` component
    - [ ] `OpportunityCard` component
    - [ ] Deep-links to Exchange/Play/Nodes

### Phase 4: World Apps (Week 4)

11. **PLAY**
    - [ ] `RealmCard` component
    - [ ] `ContractsTable` component
    - [ ] `MissionLauncher` component
    - [ ] Stub realm data
    - [ ] Deep-link to OPS

12. **EXCHANGE Extensions**
    - [ ] `CreateListingModal`
    - [ ] `CreateLeaseModal`
    - [ ] `CreateVenueModal`
    - [ ] `VenueCard` component
    - [ ] `VaultQuickView` component
    - [ ] Verification tab integration

### Phase 5: Integration (Week 5)

13. **Cross-App Features**
    - [ ] Global search implementation
    - [ ] Command palette integration
    - [ ] Event propagation system
    - [ ] Deep-link testing

14. **Polish**
    - [ ] Consistent animations
    - [ ] Loading states
    - [ ] Error states
    - [ ] Empty states
    - [ ] Accessibility audit

---

## 7. Component Library

### 7.1 New Shared Components

```typescript
// src/components/shared/StatusIndicator.tsx
interface StatusIndicatorProps {
  status: 'online' | 'offline' | 'degraded';
}

// src/components/shared/TrustBadge.tsx
interface TrustBadgeProps {
  tier: 'bronze' | 'silver' | 'gold';
  size?: 'sm' | 'md';
}

// src/components/shared/SeverityBadge.tsx
interface SeverityBadgeProps {
  severity: 'info' | 'warn' | 'critical';
}

// src/components/shared/ProgressBlocks.tsx
interface ProgressBlocksProps {
  value: number; // 0-100
  segments?: number; // default 10
}

// src/components/shared/HashDisplay.tsx
interface HashDisplayProps {
  hash: string;
  truncate?: number; // chars to show
  copyable?: boolean;
}

// src/components/shared/DataTable.tsx
interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  sortable?: boolean;
  onRowClick?: (item: T) => void;
}

// src/components/shared/FilterBar.tsx
interface FilterBarProps {
  filters: { id: string; label: string }[];
  selected: string[];
  onChange: (selected: string[]) => void;
}

// src/components/shared/StatCard.tsx
interface StatCardProps {
  label: string;
  value: string | number;
  unit?: string;
  trend?: { value: number; direction: 'up' | 'down' };
}

// src/components/shared/QuickViewPanel.tsx
interface QuickViewPanelProps {
  title: string;
  linkLabel: string;
  onLink: () => void;
  children: ReactNode;
}
```

### 7.2 File Structure

```
src/components/
├── apps/
│   ├── Portfolio/
│   │   ├── Portfolio.tsx
│   │   ├── PositionsTable.tsx
│   │   ├── ExposureChart.tsx
│   │   ├── PnLSparkline.tsx
│   │   ├── stubData.ts
│   │   └── index.ts
│   ├── Vault/
│   │   ├── Vault.tsx
│   │   ├── CollateralCard.tsx
│   │   ├── CreditsCard.tsx
│   │   ├── CooldownProgress.tsx
│   │   ├── TierUpgradePanel.tsx
│   │   ├── stubData.ts
│   │   └── index.ts
│   ├── Nodes/
│   │   ├── Nodes.tsx
│   │   ├── NodeTable.tsx
│   │   ├── NodeFilters.tsx
│   │   ├── NodeDetail.tsx
│   │   ├── OfferCard.tsx
│   │   ├── stubData.ts
│   │   └── index.ts
│   ├── Live/
│   │   ├── Live.tsx
│   │   ├── EventFeed.tsx
│   │   ├── EventRow.tsx
│   │   ├── NowRunningStrip.tsx
│   │   ├── AtRiskStrip.tsx
│   │   ├── stubData.ts
│   │   └── index.ts
│   ├── Play/
│   │   ├── Play.tsx (existing, extend)
│   │   ├── RealmCard.tsx
│   │   ├── ContractsTable.tsx
│   │   ├── MissionLauncher.tsx
│   │   ├── stubData.ts
│   │   └── index.ts
│   ├── Atlas/
│   │   ├── Atlas.tsx
│   │   ├── SearchBar.tsx
│   │   ├── CategoryTabs.tsx
│   │   ├── TrendingGrid.tsx
│   │   ├── VenueRow.tsx
│   │   ├── OpportunityCard.tsx
│   │   ├── stubData.ts
│   │   └── index.ts
│   ├── Ops/
│   │   ├── Ops.tsx
│   │   ├── JobQueue.tsx
│   │   ├── JobRow.tsx
│   │   ├── JobDetail.tsx
│   │   ├── StepList.tsx
│   │   ├── LogViewer.tsx
│   │   ├── stubData.ts
│   │   └── index.ts
│   ├── Verify/
│   │   ├── Verify.tsx
│   │   ├── ReceiptList.tsx
│   │   ├── ReceiptDetail.tsx
│   │   ├── GateOutcomeTable.tsx
│   │   ├── AnchorStatus.tsx
│   │   ├── DisputeCard.tsx
│   │   ├── stubData.ts
│   │   └── index.ts
│   └── Exchange/
│       ├── Exchange.tsx (existing, extend)
│       ├── CreateListingModal.tsx
│       ├── CreateLeaseModal.tsx
│       ├── CreateVenueModal.tsx
│       ├── VenueCard.tsx
│       ├── VaultQuickView.tsx
│       └── index.ts
├── shared/
│   ├── StatusIndicator.tsx
│   ├── TrustBadge.tsx
│   ├── SeverityBadge.tsx
│   ├── ProgressBlocks.tsx
│   ├── HashDisplay.tsx
│   ├── DataTable.tsx
│   ├── FilterBar.tsx
│   ├── StatCard.tsx
│   ├── QuickViewPanel.tsx
│   └── index.ts
└── ...
```

---

## Appendix A: Desktop Icon Groups

```typescript
// Updated iconGroups for processRegistry.ts
export const iconGroups: IconGroup[] = [
  {
    name: 'CORE',
    icons: [
      { processId: 'terminal', label: 'TERMINAL' },
      { processId: 'dossier', label: 'DOSSIER' },
      { processId: 'brief', label: 'BRIEF' },
    ],
  },
  {
    name: 'ECONOMY',
    icons: [
      { processId: 'exchange', label: 'EXCHANGE' },
      { processId: 'portfolio', label: 'PORTFOLIO' },
      { processId: 'vault', label: 'VAULT' },
    ],
  },
  {
    name: 'OPERATIONS',
    icons: [
      { processId: 'ops', label: 'OPS' },
      { processId: 'verify', label: 'VERIFY' },
      { processId: 'nodes', label: 'NODES' },
    ],
  },
  {
    name: 'WORLD',
    icons: [
      { processId: 'play', label: 'PLAY' },
      { processId: 'atlas', label: 'ATLAS' },
      { processId: 'live', label: 'LIVE' },
    ],
  },
  {
    name: 'MEDIA',
    icons: [
      { processId: 'musicae', label: 'MUSICAE' },
      { processId: 'baia', label: 'BAIA' },
    ],
  },
];
```

---

## Appendix B: Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl+Shift+P` | Open command palette |
| `Ctrl+Shift+L` | Open LIVE |
| `Ctrl+Shift+O` | Open OPS |
| `Ctrl+Shift+V` | Open VERIFY |
| `Ctrl+Shift+E` | Open EXCHANGE |

---

*Document version: 0.1.0*
*Last updated: 2025-01-15*
