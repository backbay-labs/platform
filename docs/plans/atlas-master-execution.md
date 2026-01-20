# Atlas Master Execution Plan

**Last updated:** 2026-01-20  
**Owner:** Backbay / Atlas  
**Scope:** Atlas terminal UX + Intelligence layer + BFF market data plane  
**Primary reference:** `docs/plans/2026-01-19-atlas-superintelligence-terminal.md`

---

## Executive Summary

This document turns the Atlas “Superintelligence Terminal” vision into an executable, end-to-end plan with concrete phases, dependencies, deliverables, and definitions of done (DoD). It also reconciles the plan doc with the current repo reality: many Phase 0–2 pieces already exist, but there is protocol/type drift between the client WebSocket stack and the BFF WebSocket implementation which must be resolved first.

Key architectural direction (inspired by NautilusTrader’s patterns, **not code**):  
**Adapters → (Bus + Cache) → WS/API → Client Store → Panels → Intelligence Router → Viz/Scenario/Action**

> Note: NautilusTrader is LGPL-3.0. We should copy *ideas/patterns* (ports/adapters discipline, symbology conventions, subscription acks, rate limiting, cache/bus separation) but avoid copying code verbatim.

---

## Current State Snapshot (What Exists Today)

### Client (Backbay Web)
- `AppControlStrip` exists and is used across apps: `apps/backbay/client/web/src/components/shared/AppControlStrip.tsx`
- `ResearchTrail` exists: `apps/backbay/client/web/src/components/apps/Atlas/ResearchTrail.tsx`
- Command classification + mode badge exists: `apps/backbay/client/web/src/components/apps/Atlas/AtlasCommandBar.tsx`
- Anticipation engine exists: `apps/backbay/client/web/src/components/apps/Atlas/hooks/useAnticipations.ts`
- KaTeX equation renderer exists: `apps/backbay/client/web/src/components/apps/Atlas/math/Equation.tsx`
- Panels exist and many already consume live data hooks:
  - `apps/backbay/client/web/src/components/apps/Atlas/panels/QuotePanel.tsx`
  - `apps/backbay/client/web/src/components/apps/Atlas/panels/WatchPanel.tsx`
  - `apps/backbay/client/web/src/components/apps/Atlas/panels/DepthPanel.tsx`
  - `apps/backbay/client/web/src/components/apps/Atlas/panels/ChartPanel.tsx`
- Client WS and market store exist:
  - `apps/backbay/client/web/src/hooks/useAtlasWebSocket.ts`
  - `apps/backbay/client/web/src/state/marketStore.ts`
  - `apps/backbay/client/web/src/hooks/useMarketSubscription.ts`
  - `apps/backbay/client/web/src/providers/AtlasDataProvider.tsx`

### BFF (Backbay Services)
- Atlas WS module exists:
  - `apps/backbay/services/bff/src/modules/atlas/ws.ts` (WS route: `/ws/atlas`)
  - `apps/backbay/services/bff/src/modules/atlas/subscriptionManager.ts`
  - `apps/backbay/services/bff/src/modules/atlas/types.ts` (channels: `ticker|depth|trades|ohlcv`)
- Binance adapter and provider exist:
  - `apps/backbay/services/bff/src/modules/atlas/adapters/binance.ts`
  - `apps/backbay/services/bff/src/modules/atlas/adapters/binanceProvider.ts`
  - `apps/backbay/services/bff/src/modules/atlas/adapters/types.ts`

### Known High-Risk Gap (Must Fix First)
- **Protocol mismatch:** client sends `{ action: 'subscribe'|'unsubscribe'|'ping' }` to `ws://.../ws/market`, while BFF expects `{ type: 'subscribe'|'unsubscribe'|'ping' }` on `/ws/atlas`.
- **Type mismatch:** client `Channel` is `"ticker" | "depth" | "trade" | "kline"`, while BFF uses `"ticker" | "depth" | "trades" | "ohlcv"`.

---

## Goals & Non-Goals

### Goals
- Stable, consistent, typed market data plane (BFF ↔ client) supporting multi-client fanout.
- Keyboard-first terminal UX with predictable focus/shortcuts/layout persistence.
- Real “intelligence layer”: kernels/packs/attribution/routing that changes behavior, not just labels.
- Incremental “Living Math” with strict performance and regression constraints.
- Scenario + Action modes that leverage cached state and are auditable/exportable.

### Non-Goals (for early phases)
- Full production-grade trading/execution engine parity (risk, OMS, reconciliation) — defer.
- Complex options surfaces / full derivs math stack — ship a minimal flagship viz first.
- Perfect visual regression harness before UI stabilizes — introduce when panels stabilize.

---

## Milestones (Phase Gates)

Each milestone is an integration checkpoint; do not proceed until it passes.

### M0 — Protocol Unification (1–2 days)
**DoD**
- Client connects to BFF `ws://<bff>/ws/atlas` and receives live ticker/depth/trade updates.
- Subscribe/unsubscribe works and does not leak subscriptions on unmount.
- Channel naming and message schema are identical across BFF + client.

**Primary work**
- Introduce shared protocol types (see Phase 1).
- Update client WS hook + store to match BFF (or vice versa) — pick one and delete drift.

### M1 — Live Data MVP Panels (1–2 days)
**DoD**
- Quote/Watch/Depth panels show live Binance data and handle loading/disconnect states.
- Update rate is throttled to avoid UI thrash.
- BFF handles multiple clients efficiently (one upstream subscription per symbol/channel).

### M2 — Kernel/Packs Become Real (2–4 days)
**DoD**
- Switching kernel changes: suggestions, routing, attribution, and available packs.
- Each executed query is attributed to a pack.
- Deterministic unit tests cover routing + anticipation ranking.

### M3 — Terminal Ergonomics (2–4 days)
**DoD**
- Full keyboard control: focus cycling, panel shortcuts, global shortcuts, help/palette.
- Layout save/restore works with versioned schema.
- Accessibility basics: focus ring, tab order, reduced-motion compliance.

### M4 — Living Math Flagship (4–10 days)
**DoD**
- One flagship visualization (e.g., vol surface) is shipped with perf budget met.
- Stable enough for snapshot/visual regression (or deterministic story renders).

### M5 — Scenario + Action (4–10 days)
**DoD**
- Scenario panels operate on cached state with reproducible inputs/outputs.
- Alerts and staged orders exist as explicit state machines with export/audit metadata.

### M6 — Harden + Ship (ongoing)
**DoD**
- CI proves end-to-end: connect → subscribe → render updates.
- No protocol drift. No unstable tests. No secrets exposure.

---

## Phase 1 — Shared Protocol & Types (Fix Drift at the Root)

### Deliverables
- New shared package (workspace) `packages/atlas-protocol/` exporting:
  - `Channel` enum
  - `ClientMessage` / `ServerMessage` schemas
  - Runtime validation (e.g., Zod) at boundaries
- Refactor BFF and client to import types from this package.

### Tasks
1) Choose canonical WS route + message schema
   - Canonical route: `/ws/atlas` (already in BFF).
   - Canonical command shape: prefer `type: 'subscribe'|'unsubscribe'|'ping'` (already in BFF), or switch both to `action:`—but **one**.
2) Canonicalize channel naming across stack
   - Decide between `trade` vs `trades` and `kline` vs `ohlcv`.
3) Patch client WebSocket manager to match BFF
   - `apps/backbay/client/web/src/hooks/useAtlasWebSocket.ts`
4) Patch client market store channel union to match canonical channels
   - `apps/backbay/client/web/src/state/marketStore.ts`
5) Add integration test for protocol parsing + subscribe lifecycle
   - Prefer a small vitest test that feeds messages into store and asserts updates.

### Risks & Mitigations
- **Risk:** breaking existing dev configs expecting `/ws/market`.  
  **Mitigation:** temporary fallback alias route in BFF or env var mapping; remove after migration.

---

## Phase 2 — Symbology + Domain Types (Make Data Unambiguous)

### Why this matters
Scenario mode, multi-venue support, and kernel routing all become brittle if “symbol” is ambiguous.

### Deliverables
- Defined `InstrumentId` conventions: `SYMBOL[SUFFIX].VENUE` (example: `BTCUSDT.BINANCE`, `BTCUSDT-PERP.BINANCE`)
- Normalized types: `QuoteTick`, `TradeTick`, `OrderBookSnapshot/Delta`, `Bar`
- Adapter converts venue-native identifiers into `InstrumentId`

### Tasks
1) Introduce `InstrumentId` type into `packages/atlas-protocol`
2) Decide timestamp policy (ms number vs ns string)
3) Update BFF adapter/provider to emit normalized types including venue/id
4) Update client store to key by `InstrumentId` (or keep a secondary mapping)

---

## Phase 3 — BFF Data Plane: Adapter Discipline + Internal Bus/Cache

### Deliverables
- Rate-limited subscribe/unsubscribe in Binance adapter
- Subscription ack tracking and reconciliation on reconnect
- Minimal internal bus + cache (latest values + small history) powering:
  - WS streaming
  - REST OHLCV endpoint
  - Scenario engine (later)

### Tasks
1) Hardening Binance adapter
   - Rate-limit outbound subscription ops (Binance 5 msg/sec)
   - Track pending subscribe requests and confirm via response IDs
   - Backoff + jitter for reconnect storms
2) Add fixture-based parser tests
   - Capture representative Binance payloads as fixtures
   - Unit tests validate parsing → normalized type
3) Add cache layer in BFF
   - Store latest quote, latest book snapshot, recent trades, rolling OHLCV
   - Add “staleness” timestamps for client UI

---

## Phase 4 — Client Data Plane: Performance + Correctness

### Deliverables
- Update batching/throttling (avoid rerender per tick)
- Connection status surfaced in UI consistently
- Panels rely only on store selectors (no direct WS logic inside panels)

### Tasks
1) Frame-batched store updates (e.g., coalesce updates and apply at ~60fps max)
2) Robust subscription dedupe across components (ref counting)
3) Standard loading/empty/stale UI primitives for panels

---

## Phase 5 — Terminal UX: Keyboard, Focus, Layouts, Help/Palette

### Deliverables
- Global shortcut layer and panel-local shortcut layer
- Focus model (Tab cycles panels, Esc closes focused panel, Cmd+K focuses command bar)
- Layout save/restore with versioned schema + migration
- Help overlay (F1) + command palette (F2)

### Files of interest
- `apps/backbay/client/web/src/components/apps/Atlas/Atlas.tsx`
- `apps/backbay/client/web/src/components/apps/Atlas/hooks/*`
- `apps/backbay/client/web/src/components/apps/Atlas/AtlasHelp.tsx`

---

## Phase 6 — Intelligence Layer: Kernels, Packs, Router, Attribution

### Deliverables
- Pack interface: `suggest(context)`, `canHandle(query)`, `execute(query, context)`
- Kernel is a bundle of packs; switching kernel changes available packs and routing
- Attribution everywhere (panel footer, response header, or metadata)

### Tasks
1) Unify kernel/pack definitions (single source of truth)
2) Implement kernel context + persistence
3) Implement query router → pack executor
4) Extend anticipation engine to be pack-aware and deterministic
5) Tests:
   - classification and routing tests
   - anticipation ranking tests

---

## Phase 7 — Living Math: Incremental, Budgeted, Testable

### Strategy
Ship in increasing risk order:
1) KaTeX explainers (already present)
2) Lightweight 2D charts (D3 / lightweight-charts)
3) One flagship 3D viz (R3F + MathBox) with strict perf budgets

### Deliverables
- `<MathScene>` wrapper
- `<VolatilitySurface>` (or equivalent flagship) with:
  - decimated data
  - stable camera controls
  - reduced-motion support
- Visual regression approach (only once stable):
  - deterministic renders or story snapshots

---

## Phase 8 — Scenario + Action Modes (Operate on Cached State)

### Deliverables
- Scenario panels with reproducible inputs/outputs
- Alerts DSL + persistence + triggering
- Staged orders as a state machine (no direct “send order” early)
- Export system with metadata (inputs, timestamps, source)

---

## Phase 9 — Quality Gates, CI, Security, Release

### Gates
- Typecheck + lint + unit tests on every PR
- Integration test: WS connect → subscribe → verify store updates
- E2E smoke test (Playwright) once stable

### Security checklist
- No secrets in client
- Input sanitization for command bar
- CSP compatibility

---

## Work Breakdown (Recommended Order)

1) **M0:** Protocol unification + shared types  
2) **M1:** Live data panels stable + throttled  
3) **M2:** Kernel/packs/router/attribution real  
4) **M3:** Keyboard/focus/layout/help/palette  
5) **M4:** Living Math flagship viz  
6) **M5:** Scenario + action + export  
7) **M6:** Harden + CI + ship gates

---

## Appendix: NautilusTrader Patterns To Emulate (Not Copy)

- Ports/adapters discipline + documented adapter structure:
  - `/tmp/nautilus_trader/docs/developer_guide/adapters.md`
- Message bus concept (internal topics, publish/subscribe) to decouple components:
  - `/tmp/nautilus_trader/docs/concepts/message_bus.md`
- Cache concept (system memory) to support scenario/replay and UI queries:
  - `/tmp/nautilus_trader/docs/concepts/cache.md`
- Symbology conventions (e.g., `-PERP`):
  - `/tmp/nautilus_trader/docs/integrations/binance.md`

