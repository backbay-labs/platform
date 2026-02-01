# Cockpits (Workspace Manifests) — Desktop Spec

## Summary
Cockpits are **project-scoped, mode-scoped workspace manifests** that replace the “mode sub-tabs” (e.g. Universe/Stage/Evolution) as the primary way to enter and operate in a workspace.

A cockpit defines:
- **App surface area + layout** using existing desktop **plugin IDs** (`AppId`).
- A **resource graph** (kernels, workcell pools, knowledge bases, packages, mounts, etc) with **bindings** for “active” selections.
- **Tunnels** (structured comms channels) for logs/events/artifacts/chat/RPC.
- **Sync/sharing policy** (membrane/sleeptime orchestration target).
- **Cockpit-scoped runtime state** (versioned envelopes + migration hooks).

This spec describes the end-state architecture and the incremental Phases A–D implemented in the desktop app.

---

## Goals
- Replace mode sub-tabs with **cockpit selection** as the user’s workspace entrypoint.
- Treat cockpits as **first-class workspaces**, not just tab presets.
- Cockpits “run on” a **node type**: `command | creation | intelligence`.
- Cockpits bind to **multiple kernel profiles** and **workcell pool(s)** per cockpit.
- Provide a **share/export/import** flow with **conflict resolution UI** and configurable policies.

## Non-goals (for now)
- Dynamic loading/sandboxing of third-party cockpit app bundles at runtime.
- Full multi-pane compositor (multiple plugin views rendered simultaneously).
- Cloud-native cockpit sync (server schema + backend routes).

---

## Conceptual Model

### Node Types ↔ Modes
The desktop currently presents a 3-mode rail:
- `dashboard` → `command` (“Nexus”)
- `workshop` → `creation` (“Forge”)
- `library` → `intelligence` (“Archive”)

Cockpits are **mode-scoped** today (one active cockpit per mode), but the manifest is designed to evolve toward node-type-first selection.

### Cockpit as a Workspace Manifest
Think of a cockpit as the “workspace envelope” around a project:
- **Apps**: which tools/views are exposed for this workspace (plugin IDs).
- **Resources**: which kernel(s) and workcell pool(s) back the workspace; what KBs/skills/models it can access.
- **Tunnels**: where events/logs/artifacts/chat flow; how apps coordinate.
- **State**: cockpit-local UI and operational state; migratable, sharable, and conflict-resolvable.

---

## Data Model

### CockpitManifest (persisted)
Key fields (see `apps/desktop/src/shell/cockpits/types.ts`):
- `id: CockpitId`
- `mode: ShellMode`
- `nodeType: "command" | "creation" | "intelligence"`
- `name`, `icon`, `isBuiltIn`
- `apps: CockpitAppRef[]` (ordered, enabled/disabled, role hints)
- `layout: CockpitWorkspaceLayout` (currently `kind: "stack"` + `homeAppId`)
- `resources: CockpitResourceGraph` (nodes + edges)
- `bindings: CockpitResourceBindings` (active kernel/pool/etc)
- `tunnels: CockpitTunnel[]`
- `sync: CockpitSyncPolicy`

### Resource Graph
- Nodes are typed by `CockpitResourceKind` (kernel, workcellPool, knowledgeBase, …).
- Edges express relationships (`uses`, `dependsOn`, `mounts`, `feeds`, `syncs`).
- Bindings select the active node IDs (e.g. which kernel profile is currently active).

### Tunnels
Explicit tunnel objects (`rpc`, `events`, `artifacts`, `logs`, `chat`, `custom`) describe:
- logical endpoint,
- config for adapters,
- human meaning (label/description).

### Runtime State (persisted, cockpit-scoped)
Cockpit runtime state is stored separately from the manifest:
- `schemaVersion` (cockpit runtime state schema)
- `appStates[appId] = { version, data }` (versioned per-app envelope)
- `resourceState` (opaque per-cockpit operational cursors)

### Migrations
State migration is supported via:
- cockpit runtime state `schemaVersion` gating,
- per-app state envelope `version`,
- a migration registry: `registerAppStateMigration(appId, from, to, migrateFn)`
  - used by apps to migrate cockpit-scoped state as schemas evolve.

---

## Persistence & Versioning

### Storage
Local storage key: `cyntra:cockpits`

Current shape:
- `CockpitStorageDataV2` stores a `projects` map keyed by `projectRoot` (fallback key `"default"`).
- Each project has:
  - `activeByMode`
  - `userCockpits`
  - `stateByCockpitId`

### Migration
- `v1 → v2` migration converts the old “tab preset” shape into a cockpit manifest:
  - `tabs → apps` (visible → enabled)
  - sets `layout.homeAppId` and default resources/bindings/tunnels/sync

---

## Execution & Binding (Multi-kernel + Workcell Pools)

### Active Kernel Profile
The active kernel node (`kind: "kernel"`) can supply:
- `command` (base executable, default `"cyntra"`)
- `version` (optional informational pin)
- `env` (env injected into job runs)

Kernel job commands are built as:
`<kernel.command> run --once|--watch|...`

### Workcell Pool Binding
The active pool node (`kind: "workcellPool"`) supplies:
- `root` (workcells dir override)
- `maxConcurrent` (concurrency hint)

Bindings are threaded through:
- **Job env injection** for kernel runs:
  - `CYNTRA_WORKCELLS_DIR`
  - `CYNTRA_MAX_CONCURRENT_WORKCELLS`
- **Desktop snapshot/inspection**:
  - Tauri commands accept `workcellsRoot` and read the correct pool root:
    - `kernel_snapshot(workcellsRoot?)`
    - `workcell_get_info(workcellsRoot?)`
    - `workcell_get_telemetry(workcellsRoot?)`

### Kernel-side overrides
Kernel respects env overrides:
- `CYNTRA_CONFIG` / `CYNTRA_CONFIG_PATH` can override config default.
- `CYNTRA_WORKCELLS_DIR`, `CYNTRA_ARCHIVES_DIR`, `CYNTRA_BEADS_PATH` override config paths.
- `CYNTRA_MAX_CONCURRENT_WORKCELLS` overrides concurrency.

---

## UX Surfaces

### Phase A: Cockpit replaces mode sub-tabs
- The context drawer no longer renders a mode “apps tab strip”.
- The cockpit switcher becomes the primary workspace selector.
- App navigation is exposed from the cockpit switcher menu under “Apps”.

### Cockpit Manager (modal)
Provides:
- Create/duplicate/rename/delete cockpits
- Configure enabled apps + ordering + home app
- Edit resources (kernel profiles, workcell pools) and tunnels
- Share/export/import + sync policy configuration

---

## Packaging, Sharing, Sync Policies, Conflicts

### Cockpit Package (v1)
JSON shape:
```json
{
  "format": "cyntra.cockpit.package",
  "version": 1,
  "exportedAt": "2026-01-01T00:00:00.000Z",
  "cockpit": { "id": "...", "mode": "...", "...": "..." }
}
```

Notes:
- The package currently exports the **manifest** only (not runtime state).
- Apps are referenced by plugin IDs; missing apps are detected on import.

### Import Conflict Resolution
When importing:
- If the cockpit ID collides with a **built-in**, import is forced as a **copy** (built-ins are read-only).
- If the cockpit ID collides with a **user cockpit**, user chooses:
  - **Import as copy** (new ID)
  - **Overwrite existing**

### Sync Policy (per cockpit)
Cockpits carry intent, used by sleeptime/membrane/agents:
- `scope: private | project | team | public`
- `autoShare`, `autoPull`, `autoPush`
- `conflictStrategy: prompt | local-wins | remote-wins | merge`

The desktop provides UI controls for this policy; actual network sync is a separate backend capability.

---

## Integration Points
- **Plugin system**: cockpits reference existing plugin IDs; no dynamic plugin loading yet.
- **Dock system**: cockpits define tunnels and runtime state that can drive dock capsules in future (events/output/artifacts/chat).
- **Kernel + workcells**: cockpit bindings control job env and what directories the desktop reads for workcells.

---

## Future Work
- Multi-pane cockpit compositor (render multiple plugin views simultaneously).
- Cockpit-scoped beads/issue stores (per cockpit graph overlays).
- First-class tunnel adapters (events/logs/artifacts/chat backed by membrane + kernel).
- Cloud cockpit sync (server schema + conflict resolution beyond import/export).
- Packaged cockpit app bundles (capabilities, signing, sandboxing).

