# Realm Navigator (Omnibox) + Addressing + Realm Control Language + Realm Manifest (Plugin Contract)

**Status:** Draft  
**Version:** 0.1  
**Last updated:** 2026-01-12  
**Primary surfaces:** `apps/desktop/` (Tauri+React), `/realm` immersive view  

## 0) Executive Summary

Cyntra’s Realm experience currently reads as “an app with a 3D homepage.” This spec upgrades it into a **3D operating system** by making navigation and orchestration coherent at scale.

The unifying abstraction is:

> **Realm = a graph of Places + Objects + Actions**  
> **Navigator = how users address and command that graph**

This document specifies:

- A **Realm Navigator** header (browser omnibox + command palette + OS launcher)
- A **shareable addressing model** (URL-like deep links for places/objects)
- A **typed search index** (“Find anything in the empire”)
- A **Realm Control Language (RCL)** (commands that operate on graph targets)
- A **Realm Manifest** contract (installable realm modules that define zones/objects/actions/search/economy/visuals)

---

## 1) Problem Statement

If “the Realm can be anything,” Cyntra needs a single interaction model that:

1. Scales across many worlds, artifacts, runs, listings, and people.
2. Makes 3D spaces *addressable* (selection ↔ link ↔ share).
3. Unifies navigation and operations (go-to, run, verify, publish, buy, hire).
4. Makes monetization feel native (credits/compute/market/status) without becoming “a dashboard app.”

---

## 2) Glossary

- **Realm**: An addressable, navigable graph instance owned by a user/studio/guild (e.g. personal realm, studio realm).
- **Place**: A location/zone/island/room in a realm (Stage, Archive, Market, Arena…).
- **Object**: A targetable entity (structure, agent, artifact, run, verifier, listing, work order, blueprint…).
- **Action**: A verb that operates on a place/object (teleport, pin, run, verify, publish, bid, hire…).
- **Navigator**: The header UI that shows where you are, what’s selected, and lets you search/command.
- **Address**: A shareable string that resolves to a specific place/object (URL model).
- **RCL**: Realm Control Language, a command syntax users can learn and automate.
- **Module / Realm Plugin**: An installable package that adds zones/objects/actions/visual mapping to a realm.

---

## 3) Goals / Non-goals

### Goals (V0–V1)

- One header that unifies **navigation + search + commands + context/economy**.
- Every selection in 3D maps to a **stable address**; every address can “teleport” to the target.
- Search results are **typed objects** with **quick actions** and **facets**.
- Commands operate on the current context or explicit targets and produce an auditable **Intent**.
- “Pins” create persistent bookmarks and in-world portals.
- Monuments are first-class objects: proof + share + credibility.
- Establish a data-first **Realm Manifest** contract for installable realm modules.

### Non-goals (V0)

- Shipping a fully decentralized marketplace/provenance stack (this spec defines hooks only).
- Arbitrary third-party code execution inside the desktop app (module contract is declarative in V0).
- Perfect natural-language understanding; NL is supported as a convenience, with confirmations.
- Replacing existing cockpits/modes immediately; the Navigator layers on top and later can subsume.

---

## 4) Key Abstraction: Realm as a Graph

### 4.1 Node types (minimum set)

- **Place**
  - islands/zones/rooms (Stage, Archive, Market, Arena, Observatory…)
- **Object**
  - structures, artifacts, runs, verifiers, workcells, listings, people, work orders, blueprints
- **Action**
  - run, verify, publish, buy, bid, hire, teleport, pin, share, summon…

### 4.2 Edges (examples)

- `contains(place → place|object)`
- `located_in(object → place)`
- `produced_by(object → object)` (e.g., export produced by run)
- `owns(person/studio → realm|object)`
- `references(object → object)` (e.g., listing references blueprint)

### 4.3 Identity & stability

All nodes must have stable identifiers that survive reloads and can be shared:

- `id` (opaque stable ID)
- `kind` (typed)
- `displayName`
- `address` (canonical shareable link)

---

## 5) Navigator UX Spec (Header → Realm Navigator)

The Navigator replaces the “logo + search button” header with a true omnibox (still compatible with `⌘K`).

### 5.1 Layout

**Left: Realm switcher + traversal**

- Realm icon + name (current realm context)
- Back / Forward (history through places/objects)
- Breadcrumbs (derived from current address):
  - `Realm / Island / Structure / Artifact`

**Center: Omnibox**

One input supports:

- Search: `beacon verifier failures`, `work order: trailer`, `overgrown island`
- Go-to: `@spire`, `#monuments`, `island:stage`, `artifact:run_2049`
- Commands: `/run`, `/verify`, `/publish`, `/bid`, `/hire`, `/teleport`, `/pin`
- Natural language: `launch 3 workcells on cinematic export with strict gate`

**Right: Context + economy + identity**

- Energy / Compute Credits (+ burn rate when active)
- Notifications (Beacon feed)
- Studio/Guild badge (active org context)
- Mode toggle: `Explore | Build | Operate` (aka Play/Edit/Admin)

### 5.2 Modes: Explore / Build / Operate

Modes gate both UI affordances and command defaults.

- **Explore**
  - Primary: navigation, viewing, visiting, browsing marketplace/monuments
  - Commands that mutate state require extra confirmation
- **Build**
  - Primary: place/edit structures, configure portals, assemble pipelines/blueprints
  - Commands default to “draft” outputs unless explicitly published
- **Operate**
  - Primary: dispatch runs, manage verifiers, budgets, work orders, permissions
  - Commands default to “execute” (with safety rails for destructive actions)

Mode should be visible in the address context (e.g., `?mode=operate`) only if needed for shareable behavior; otherwise it is local UI state.

### 5.3 Breadcrumb + selection coupling

When the user clicks a structure in 3D (RealmView):

1. Camera performs a short cinematic move to frame the target.
2. The target highlights and becomes the current selection.
3. The Navigator updates breadcrumbs and omnibox “current address.”
4. A shareable link is available (Copy Link).

When the user types an address into the omnibox and confirms:

1. The target is resolved.
2. The app navigates (teleports camera if 3D target; opens a pane/route if 2D target).
3. Selection + breadcrumbs update.

### 5.4 Pane vs teleport

Every entity supports two primary open modes:

- **Teleport**: move the camera to the target in-world (preferred for places/structures).
- **Pane**: open a detail overlay without leaving the place (preferred for artifacts/runs/listings).

The omnibox defaults:

- If the resolved entity is a **Place** or **Structure** → Teleport.
- If the resolved entity is an **Artifact/Run/Listing/Person/WorkOrder** → Pane.

Users can override with modifiers:

- `Enter` = default open
- `⌘Enter` = open as pane
- `Shift+Enter` = teleport (when possible)

### 5.5 Omnibox interaction states (exact UX)

The omnibox behaves like a browser omnibox + command palette. It has a small, explicit state machine:

1. **Idle (unfocused)**
   - Shows current breadcrumbs or address (truncated) + placeholder hint.
2. **Focused, empty**
   - Shows “Start typing to search…” plus pinned destinations and recent history.
3. **Search mode** (default when text does not start with `/`)
   - Live results list with typed grouping + facets.
4. **Command mode** (text starts with `/`)
   - Shows verb completions, then target completions, then argument completions.
5. **Go-to mode** (text starts with `@` or `cyntra://`)
   - Shows direct resolution candidates and then navigates.
6. **Preview**
   - For commands that have cost/side-effects, show an intent preview card:
     - “This will dispatch 4 workcells with strict cinematic gate; estimated cost: 25 credits.”
7. **Executing**
   - Shows an inline progress indicator + routes status events to Beacon/notifications.
8. **Error**
   - Inline error banner with recovery actions:
     - “Target not found” → show closest matches
     - “Permission denied” → request capability / switch org
     - “Offline” → use cached results

### 5.6 Keyboard & shortcuts

- `⌘K` focuses omnibox (global).
- `Esc` clears results, then blurs omnibox on second press.
- `↑/↓` navigates results; `Enter` selects.
- `Tab` accepts the current completion (command mode).
- `⌘Enter` forces “open as pane”; `Shift+Enter` forces teleport (when possible).
- `⌘← / ⌘→` triggers Navigator Back/Forward (if available).

### 5.7 Result actions (minimum)

Every result row must support these actions where applicable:

- `Go` (teleport/open default)
- `Open in pane`
- `Pin`
- `Share`

Domain-specific actions (only when applicable):

- `Run`, `Verify`, `Publish`
- `Buy`, `Bid`
- `Hire`, `Accept` (work orders)

---

## 6) Addressing Model (Shareable Paths)

### 6.1 Requirements

- Stable and shareable (copy/paste, chat, docs).
- Human-readable enough for trust and recall.
- Resolves deterministically to a target, even if display names change.
- Supports both local-first (desktop) and online (hosted) resolution.

### 6.2 Canonical address format

**Canonical URI form (preferred for sharing):**

`cyntra://realm/<realmRef>/<pathSegments>?<query>#<fragment>`

Where:

- `realmRef` identifies the realm owner/scope:
  - `u/<username>` (personal)
  - `studio/<slug>` (studio)
  - `guild/<slug>` (guild)
  - `atlas` (global/public meta realm)
- `pathSegments` are typed segments:
  - `place/<placeIdOrSlug>`
  - `structure/<structureId>`
  - `artifact/<artifactId>`
  - `run/<runId>`
  - `workcell/<workcellId>`
  - `listing/<listingId>`
  - `workorder/<workorderId>`
  - `monument/<monumentId>`

**Examples**

- `cyntra://realm/u/connor/place/stage`
- `cyntra://realm/guild/nullgrave/place/market/listing/sky-bridge-v2`
- `cyntra://realm/atlas/place/observatory/monument/verified-export-ep1`
- `cyntra://realm/u/you/structure/spire-render-pipeline/run/2049`

### 6.3 Display form (breadcrumbs)

Breadcrumb labels should use **display names**, while the underlying address retains stable IDs.

Example breadcrumb:

`Connor’s Realm / Stage / Spire: Render Pipeline / Run 2049`

### 6.4 Shorthand addressing (omnibox grammar)

Shorthands are expanded into canonical addresses:

- `@<handle>`: a named object/structure/agent handle in the current realm (or org scope)
  - `@spire.render-pipeline`
- `#<tag>`: a tag/collection view (expands to a search query)
  - `#monuments`, `#failures`
- `kind:value` filters (expand to a structured query)
  - `island:stage`, `artifact:run_2049`, `workorder:219`

### 6.5 Routing in the desktop app

The desktop app must be able to resolve an address into either:

- a 3D teleport target in `/realm`, or
- a 2D route/pane in other shell apps.

Implementation detail (suggested):

- Add a single internal route that can host an address:
  - `/go/<base64url(address)>` (internal)
- And/or extend realm route:
  - `/realm/:realmRef/*` (for in-world navigation)

Tauri deep-link handling should map `cyntra://…` to the internal route.

### 6.6 History model

Navigator back/forward is browser-like:

- Every confirmed address navigation pushes an entry.
- Selection changes from clicking in 3D *also* push entries (debounced to avoid noise).
- Pane opens can either:
  - push history (if they represent meaningful navigation), or
  - be treated as local UI state (V0).

### 6.7 Address resolution rules

Resolution must be deterministic and debuggable:

- If an address includes an **opaque ID** segment (e.g. `structure/<id>`), resolve by ID.
- If an address includes a **slug** (e.g. `place/stage`), resolve by slug within the realm module that owns it.
- If multiple candidates exist:
  - prefer exact ID matches
  - otherwise prefer items in the current org scope
  - otherwise prompt the user with disambiguation

### 6.8 Share formats

The UI exposes:

- **Copy Cyntra Link**: `cyntra://…` (preferred)
- **Copy Web Link** (optional, when hosted): `https://cyntra.app/go?addr=<…>`
- **Copy Address Only**: canonical string without UI tracking params

---

## 7) Typed Search (“Find anything in the empire”)

### 7.1 Result types

Search results are typed entities with consistent metadata and actions:

- Places
- Structures
- Artifacts (runs, exports, scenes, meshes)
- Modules (workcells, verifiers, companions, realm modules)
- Market (listings, auctions)
- People (studios, guilds, creators)
- Work Orders (contracts, milestones)
- Monuments (public proofs)

### 7.2 Result row schema (UI)

Each row:

- Icon + title
- Subtitle (type-specific, e.g. realm scope, owner, status, price)
- Badges (verified, passes cinematic gate, compatible with Godot, rating, etc.)
- Quick actions (one-click verbs), typically:
  - `Go` (teleport / open)
  - `Pin`
  - `Run` / `Verify`
  - `Buy` / `Bid`
  - `Hire`
  - `Share`

### 7.3 Filters as “strategy controls” (facets)

Facets must be consistent across sources where possible:

- `scope`: my realm | my studio | public
- `verified`: verified-only
- `quality`: passes-cinematic | passes-realtime
- `compat`: godot | blender | unity | gltf
- `economy`: cheapest | fastest | highest-rated
- `time`: recent | last 24h | last 7d

### 7.4 Ranking principles (V0)

Default ranking should feel like “commanding a civilization”:

- Exact/handle matches first (`@spire`, exact IDs).
- Recency: recently visited/used items rise.
- Ownership: “my realm / my studio” items rank higher.
- Verified/quality: verified-first when query implies quality (`verify`, `gate`, `cinematic`).
- Marketplace: featured/promoted items only in explicit marketplace scopes (avoid spam in core nav).

### 7.5 Data sources (incremental)

V0 sources (local-first):

- Realm structures/portals (from `apps/desktop/src/features/realm/types.ts`)
- Kernel snapshot entities (issues, workcells, runs) where available
- Marketplace cached catalog (if present locally)
- Pinned destinations

V1+ sources (networked):

- Remote marketplace search
- Studio/guild directories
- Work order listings and escrow state

### 7.6 Query grammar (omnibox search)

Search mode supports free text plus lightweight structured tokens.

**Tokens**

- `kind:<value>` (filter by entity kind)
  - `kind:place`, `kind:artifact`, `kind:listing`, `kind:person`
- `tag:<value>` (tag filter)
- `scope:<value>` (`my`, `studio`, `public`)
- `verified:true|false`
- `gate:<name>` (e.g. `gate:cinematic-v3`)
- `compat:<name>` (e.g. `compat:godot`)

**Sigils**

- `@handle` → resolves to a target (go-to semantics)
- `#tag` → expands to `tag:<tag>`

**Examples**

- `beacon failures verified:true`
- `kind:listing gate:cinematic-v3 compat:godot cheapest`
- `#monuments scope:studio`

### 7.7 Entity schema (shared between search + navigation)

All sources normalize into a common entity shape:

```ts
export type NavigatorEntityKind =
  | "place"
  | "structure"
  | "artifact"
  | "run"
  | "workcell"
  | "module"
  | "listing"
  | "person"
  | "workorder"
  | "monument";

export interface NavigatorEntity {
  kind: NavigatorEntityKind;
  id: string;
  title: string;
  subtitle?: string;
  address: string; // canonical
  tags?: string[];
  badges?: string[];
  score?: number; // ranking
  actions?: Array<{
    id: "go" | "open_pane" | "pin" | "share" | "run" | "verify" | "buy" | "bid" | "hire";
    label: string;
    requiresConfirm?: boolean;
  }>;
}
```

### 7.8 Default actions by kind

| Kind | Default actions | Notes |
|------|------------------|------|
| `place` | Go, Pin, Share | Go = teleport |
| `structure` | Go, Open in pane, Pin, Share | Go = teleport + select |
| `artifact` | Open in pane, Verify, Publish, Pin, Share | Pane-first |
| `run` | Open in pane, Verify, Pin, Share | Show gate status badges |
| `workcell` | Open in pane, Pin, Share | Show status + owner issue |
| `module` | Open in pane, Pin, Share | Install/uninstall is gated |
| `listing` | Open in pane, Buy/Bid, Pin, Share | Price + rating badges |
| `person` | Open in pane, Hire, Share | Studio/guild context switching |
| `workorder` | Open in pane, Accept/Hire, Pin, Share | Escrow + milestone badges |
| `monument` | Go, Open in pane, Pin, Share | Go = teleport to monument structure |

### 7.9 Facet schema (recommended)

Facets should be represented in a single normalized shape so multiple providers (kernel/realm/market) can contribute:

```ts
export interface SearchFacet {
  id: "scope" | "verified" | "quality" | "compat" | "economy" | "time";
  label: string;
  values: Array<{
    id: string;
    label: string;
    count?: number; // optional in V0
  }>;
}
```

---

## 8) Realm Control Language (RCL)

RCL is a learnable, power-user command syntax. It must be autocompleteable and safe by default.

### 8.1 Command shape

General form:

`/<verb> [<target>] [arg=value ...] [--flag ...]`

Target resolution order:

1. Explicit target in command (`/teleport cyntra://…`, `/pin @spire`)
2. Current selection (if applicable)
3. Current place (fallback)
4. Prompt for target

### 8.2 Canonical verbs (initial set)

Navigation + curation:

- `/open <target>`
- `/teleport <target>`
- `/pin <target>`
- `/unpin <target>`
- `/share <target>`

Operations:

- `/run <target> [budget=…] [strict=true|false]`
- `/dispatch <n> <target> [budget=…] [strict=true|false]` (batch dispatch)
- `/verify <target> [gate=cinematic-v3]`
- `/publish <target> [price=…] [royalty=…]`

Economy + marketplace:

- `/buy <listing>`
- `/bid <listing> [amount=…]`
- `/hire <guild|creator> [for=<workorder>]`

Swarm control (“Ralph mode”):

- `/continue`
- `/escalate [budget=…] [tries=…]`
- `/freeze <target>`
- `/fork <target>`
- `/canonize <target>` (turn result into monument / crystal memory)

Summoning:

- `/summon <kind> <name>` (e.g., `verifier cinematic-v3`)

### 8.3 Examples

- `/summon verifier cinematic-v3`
- `/open @beacon failures`
- `/dispatch 4 workcells "worldgen" budget=25 energy strict=true`
- `/publish blueprint "Overgrown Isles Pack" price=49 royalty=15`
- `/hire guild:atlas for=workorder:219`
- `/teleport #monuments/verified-export-ep1`
- `/pin @spire.render-pipeline`

### 8.4 Intent model (auditable core)

All RCL and NL inputs compile into an **Intent** object:

- `intentId` (uuid)
- `source` (`omnibox`, `context-menu`, `result-row`)
- `verb`
- `targets[]` (addresses)
- `args` (typed)
- `capabilitiesRequired[]`
- `costEstimate` (credits/compute)
- `preview` (human-readable summary)
- `createdAt`

The UI should support:

- Preview → confirm → execute (for costly/destructive commands)
- Immediate execute for safe actions (teleport, open, pin)

### 8.5 RCL grammar (minimal)

RCL intentionally stays small and composable:

```text
command        := "/" verb (ws target)? (ws arg)* ;
verb           := ident ;
target         := address | handle | kindValue | quoted ;
address        := "cyntra://" ... ;
handle         := "@" ident ("." ident)* ;
kindValue      := ident ":" (ident | quoted) ;
arg            := ident "=" (ident | number | quoted | bool) | flag ;
flag           := "--" ident ;
quoted         := "\"" .*? "\"" ;
ws             := " "+ ;
```

### 8.6 Safety policies

Commands are classified:

- **Safe** (no cost, no mutation): `open`, `teleport`, `pin`, `share`
  - execute immediately
- **Costly** (credits/compute): `run`, `verify`, `dispatch`, `publish`, `buy`, `bid`, `hire`
  - require preview + confirm (unless user has enabled “fast execute” in Operate mode)
- **Destructive** (delete/uninstall/unpublish): not in V0 default verbs
  - always require explicit confirmation and/or typed “confirm”

### 8.7 Natural language inputs

NL inputs compile into the same Intent model.

Rules:

- If NL confidently maps to a single intent, show a one-line preview before execution.
- If ambiguity exists, present 2–4 candidate intents and ask for confirmation.
- If offline/no NL parser available, fall back to:
  - keyword extraction → structured search query, or
  - prompt the user to use `/` commands.

### 8.8 Autocomplete contract

Autocomplete must be context-aware:

- After `/`:
  - complete known verbs (plus module-contributed verbs mapped to built-ins)
- After verb:
  - complete likely targets (selection first, then pins, then recent, then search)
- After `arg=`:
  - complete expected enum values (e.g. `gate=`, `scope=`, `compat=`)

---

## 9) 3D Realm Integration (Selection ↔ Address ↔ Camera)

### 9.1 Selection drives addressing

When selecting a 3D structure:

- Resolve to an address:
  - `cyntra://realm/<realmRef>/structure/<structureId>`
- Update Navigator breadcrumbs and context actions.
- Add history entry (debounced).

### 9.2 Address drives camera

When navigating to a structure/place address:

- If the target exists in the currently loaded realm scene:
  - animate camera target/position toward the object
  - apply highlight state (e.g. `StructureState = highlighted`)
- If the target belongs to another realm:
  - switch realms (with a transition) then navigate

### 9.3 Pinning → portals

Pinning creates:

- a global “pins” list in Navigator (quick jump)
- an optional in-world **portal surface** that:
  - shows the pinned destination label/icon
  - teleports/open-pane on interaction

Pins have policies:

- `pinScope`: local (this realm) | org | global
- `pinSurface`: navigator only | navigator + world portal

---

## 10) Ownership, Studios, Guilds, Permissions

### 10.1 Realm scopes

- Personal realm (default)
- Studio realm (shared assets, shared permissions)
- Guild realm (operations + contracts)
- Atlas realm (public maps like Observatory/Arena/Bazaar)

### 10.2 Permission model (V0)

Use a capability-based approach consistent with other programmable surfaces:

- `realm:read`, `realm:write`
- `kernel:read`, `kernel:dispatch`
- `market:read`, `market:buy`, `market:sell`
- `workorders:read`, `workorders:accept`
- `org:manage` (studio/guild admin)

Commands and module actions declare required capabilities; the UI prompts once per org/project realm context.

### 10.3 Land parcels / islands as navigation primitives

Land is not cosmetic; it is a capability surface expressed as navigation:

- **Land parcel** = “slot budget” (capacity), plus a physical **portal surface** in-world.
- Owning land increases:
  - concurrent runs (more active spires)
  - vault size (storage)
  - available portal surfaces / stall slots (distribution)

Anti pay-to-win constraints:

- Land never grants “quality hacks” (no bypass of verifiers/gates).
- Quality is always demonstrated via proofs/monuments and reputation.

UI behavior:

- Each parcel appears as a pinned destination (e.g., “My Stage Isle”).
- Parcels host install surfaces:
  - marketplace stalls, galleries, contract boards, compute towers.

### 10.4 Monuments as first-class objects

Monuments are public proofs you can jump to and share.

**Monument fields (minimum):**

- `id`, `title`, `owner`, `createdAt`
- `address` (shareable)
- `proofRefs[]` (links to manifests/proofs/run receipts)
- `metrics` (pass rate, defect-free streak, delivery counts, etc.)
- `badges` (trusted seller, cinematic certified, etc.)

**UI surfaces:**

- Pinned bookmarks in Navigator
- Badges on studio cards
- Entries in Observatory/Arena leaderboards
- Credibility signals on marketplace listings (“verified by monument”)

### 10.5 “Status loops as places” (Atlas modules)

Instead of abstract leaderboards, status loops are places in the **Atlas realm**:

- **Observatory** (quality leaderboards)
  - constellations represent top verifiers/workcells
  - click a star → open listing + pass-rate metrics
- **Arena** (guild rankings / contests)
  - time-boxed tournaments; winners get monuments/featured stalls (visibility, not power)
- **Bazaar** (market charts)
  - top charts are central stalls; browsing can be walking but search remains primary

---

## 11) Economy + “Money Moments”

### 11.1 Principles

- **Capacity, not quality hacks**: paid upgrades increase throughput/slots/space, not gate bypasses.
- Quality comes from verifiers + reputation (monuments, pass-rates).
- Monetization feedback must be *diegetic* (visible in-world) and fast.

### 11.2 Immediate money moments (event → effect)

1. Buy a verifier → beacon upgrades + emergence effect
2. Subscribe to tier → new island parcel unlocks (utility)
3. Win a work order → monument appears (public proof)
4. Hire a guild → their banner appears in your realm
5. List a blueprint → market stall spawns on your land
6. Top-10 charted → stall moves toward center (visibility)
7. Increase compute budget → energy streams intensify + more spires activate
8. Pass cinematic gate → sky clears + aurora + monument stamp
9. Arbitration resolved → atmosphere shifts (storm clears / fog thickens)
10. Earn land via achievements → new parcel materializes

These are implemented via Realm events that drive `RealmAtmosphere` and structure state transitions.

---

## 12) Realm Manifest (Plugin Contract)

Realms “can be anything” only if they share a contract. Modules are installable packages that define:

- Zones (places)
- Object types + metadata
- Actions (verbs + permissions)
- Search adapters (what the module indexes/returns)
- Economy hooks (what costs credits, what’s sellable)
- Visual mapping (how objects appear in 3D: structures/agents/atmosphere)

### 12.1 Design options (and decision)

**Option A: Data-only JSON manifests (declarative)**

- Pros: safe, deterministic, easy to validate, easy marketplace distribution
- Cons: less dynamic behavior, complex actions must map to built-in verbs

**Option B: Scriptable modules (JS/WASM)**

- Pros: flexible behavior, custom search/adapters, richer interactions
- Cons: sandboxing complexity, security risk, harder determinism/repro

**Decision (V0): Option A**

Start with a **data-only manifest** plus a fixed set of built-in verbs (RCL intents). Expand to scriptable modules only after we have a capability+isolation model.

### 12.2 Manifest file

**Filename (recommended):** `realm.manifest.json`  
**Format id:** `cyntra.realm.manifest`  
**Schema version:** `1`

### 12.3 Manifest schema (v1)

```json
{
  "format": "cyntra.realm.manifest",
  "version": 1,
  "id": "cyntra.realm.cinematic-studio",
  "name": "Cinematic Studio Realm",
  "description": "A realm optimized for cinematic export pipelines and verification.",
  "author": { "name": "Studio Name", "id": "studio/nullgrave" },
  "compat": {
    "cyntraDesktopMin": "0.1.0",
    "cyntraKernelMin": "0.1.0"
  },
  "zones": [
    {
      "id": "stage",
      "name": "Stage",
      "kind": "place",
      "entrypoint": true,
      "tags": ["build", "cinematic"],
      "visual": { "biome": "floating_islands", "sky": "ethereal" }
    }
  ],
  "objectKinds": [
    {
      "kind": "verifier",
      "name": "Verifier",
      "tags": ["quality", "gate"],
      "defaultActions": ["verify", "pin", "share"],
      "visualMapping": { "structureType": "beacon", "mood": "technical" }
    }
  ],
  "actions": [
    {
      "id": "verify",
      "label": "Verify",
      "verb": "verify",
      "requires": ["kernel:dispatch"],
      "cost": { "credits": 0, "compute": "estimate" }
    }
  ],
  "search": {
    "exposes": ["zones", "objects", "listings", "monuments"],
    "defaultFacets": ["scope", "verified", "quality", "compat"]
  },
  "economy": {
    "sellables": ["verifier", "blueprint", "biomePack"],
    "currency": ["credits", "usdc"],
    "pricing": { "defaultRoyaltyPercent": 15 }
  },
  "visual": {
    "structures": {
      "beacon": { "glow": 0.8, "palette": "studio" },
      "spire": { "glow": 0.4, "palette": "realm" }
    },
    "events": {
      "gate_passed_cinematic": { "sky": "aurora", "particles": "intensify" },
      "arbitration_resolved": { "fog": "clear" }
    }
  }
}
```

### 12.4 Installation model

Installing a module:

1. Validates manifest schema + compatibility.
2. Requests declared capabilities (if any actions require them).
3. Registers zones/object kinds/actions in the realm graph.
4. Optionally spawns initial structures/portals defined by the module.

Uninstalling:

- Removes zones and actions.
- Handles objects created by the module via policy:
  - delete | orphan (keep as inert structure) | migrate (if replacement exists)

### 12.5 Namespacing & addresses

Module-local identifiers must be namespaced so multiple modules can coexist.

Rules:

- `module.id` is globally unique (reverse-DNS style recommended).
- `zone.id` and `objectKinds[].kind` are unique **within the module**.
- Canonical addresses should avoid collisions by using an **opaque ID** (preferred) or a
  namespaced identifier.

Recommended canonical forms:

- Places:
  - `cyntra://realm/<realmRef>/place/<placeUid>`
  - Where `placeUid = "<moduleId>:<zoneId>"`
- Objects:
  - `cyntra://realm/<realmRef>/<kind>/<objectUid>`
  - Where `objectUid` is realm-instance-scoped and stable.

Display-friendly forms (omnibox) can continue to use slugs (`place/stage`) as long as resolution
disambiguates when needed.

### 12.6 Realm instance state (separate from module definition)

The manifest defines *types*; the realm stores *instances*.

Minimum realm instance fields (conceptual):

- `realmId`, `ownerRef`, `installedModules[]`
- `places[]` (resolved from modules + realm customizations)
- `objects[]` (structures, portals, monuments, stalls…)
- `pins[]`
- `permissions` (org roles)

### 12.7 Actions: binding, permissions, and targets

Every action entry should specify:

- `verb`: must map to a built-in RCL verb (V0)
- `requires`: capabilities required to execute
- `targetKinds`: which entity kinds it can apply to (optional but recommended)
- `cost`: fixed cost or “estimate”

The UI should only show actions that:

- are valid for the selected entity kind, and
- the user has capability grants for.

### 12.8 Visual mapping contract

Modules define how their objects appear in 3D without running code.

Minimum mapping:

- map object kind → `StructureType` (`spire`, `beacon`, `monument`, `portal`, …)
- map object kind → visual mood/palette (`technical`, `mystical`, …)
- optional: specify meshes or generation prompts (if an asset pipeline exists)

### 12.9 Validation

Validation is required at install time:

- JSON schema validation (`format`, `version`, required keys)
- compatibility checks (`compat.cyntraDesktopMin`, `compat.cyntraKernelMin`)
- capability declaration sanity checks (unknown capabilities rejected)

Later phases can add:

- signature verification (publisher identity)
- content hashing for reproducibility

### 12.10 Relationship to Marketplace installs (current `RealmInstallManifest`)

Marketplace items already describe how they install into a realm via a per-item `realmManifest`
(`apps/desktop/src/features/marketplace/types.ts`).

This spec generalizes that:

- **Item install manifests** become *one of the ways* a module can spawn objects/structures.
- A marketplace item can ship either:
  - a single structure install manifest (simple), or
  - a full realm module manifest (richer, with zones/actions/search hooks).

---

## 13) Technical Design (Desktop + Kernel Integration)

### 13.1 Where this fits in the current codebase

Existing relevant surfaces:

- Header: `apps/desktop/src/components/layout/CommandBar.tsx`
- Realm scene + HUD: `apps/desktop/src/features/realm/RealmView.tsx`
- Realm state: `apps/desktop/src/features/realm/RealmContext.tsx`
- Marketplace install bridge: `apps/desktop/src/features/marketplace/useRealmInstall.ts`
- Existing command palette overlay: `apps/desktop/src/components/shared/CommandPalette.tsx`

Proposed additions (V0):

- `apps/desktop/src/features/navigator/`
  - `RealmNavigator.tsx` (header UI)
  - `omnibox/` (input, results list, preview card)
  - `model/` (address parser, entity types, intent types)
  - `providers/` (realm provider, kernel provider, marketplace provider)

### 13.2 Address + entity resolution pipeline

1. User input (omnibox) → determine mode:
   - command (`/…`), go-to (`@…` or `cyntra://…`), or search (default)
2. Parse into:
   - `Address` (go-to), or
   - `SearchQuery` (search mode), or
   - `Intent` (command/NL)
3. Resolve using the entity registry:
   - `resolveAddress(address) -> NavigatorEntity | NotFound`
   - `search(query) -> NavigatorEntity[]`
4. Execute:
   - navigation: teleport/pane/route
   - command: preview/confirm → dispatch intent

### 13.3 Search indexing options (and decision)

**Option A: Frontend-only fuzzy search (current CommandPalette pattern)**

- Pros: minimal work, works offline, easy iteration
- Cons: limited scale, no full-text facets, hard to rank across many sources

**Option B: Local persistent index in Tauri (SQLite FTS5 or Tantivy)**

- Pros: fast, scalable, supports facets and ranking, survives restarts, offline-friendly
- Cons: requires Rust-side implementation and schema migrations

**Option C: Remote-first search service**

- Pros: global results, shared indexes, low client complexity
- Cons: requires network, weak offline story, higher infra cost

**Decision (V0): Option A → V1: Option B**

- Start with in-memory typed results + fuzzy scoring (fast UX iteration).
- Move to a persistent local index once the entity count grows or facets become critical.

### 13.4 Intent execution mapping

RCL/NL intents must map to one of:

- Realm-local mutations (pin/unpin, portal spawn, UI mode changes)
- Kernel operations (dispatch, verify, publish, run)
- Marketplace operations (buy/bid/list)

V0 should implement a **thin mapping layer** that converts intents into existing Tauri commands
or file-first kernel actions, with a uniform success/error reporting surface in the Beacon feed.

### 13.5 Persistence

V0 persistence targets:

- `navigationHistory` (per realm scope)
- `pins` (global + per realm)
- `recents` (shared with command palette recents)

Storage may be localStorage in V0, then migrated to a cockpit/project scoped store (or `.cyntra/`)
when multi-project sync and portability matter.

### 13.6 Telemetry

Log (locally) for iterative UX tuning:

- omnibox queries (anonymized locally; never auto-upload without consent)
- selected results + action clicks
- command executions + confirmation rates
- “not found” and disambiguation events

---

## 14) Phased Delivery Plan

### Phase 0 (UI foundation)

- Replace `CommandBar` with `RealmNavigator` UI skeleton.
- Preserve existing `⌘K` overlay palette; omnibox focuses input and can open overlay as needed.

**Exit criteria**

- Omnibox renders in header on all routes, including `/realm`.
- `⌘K` focuses omnibox; existing command palette still reachable.

### Phase 1 (Addressing + selection)

- Implement canonical address model + history + breadcrumbs.
- Wire Realm selection → address updates.
- Implement address → teleport/pane behavior.

**Exit criteria**

- Clicking a 3D structure updates breadcrumbs and produces a copyable `cyntra://…` link.
- Pasting a valid `cyntra://…` link into omnibox navigates to the same target.

### Phase 2 (Typed search + quick actions)

- Introduce unified entity registry and typed result rendering.
- Add facets and strategy controls (initial set).
- Add pinning + portal spawning.

**Exit criteria**

- Search results show at least: places, structures, runs/artifacts, marketplace listings, people.
- Each result row exposes `Go`, `Pin`, and `Share` consistently.

### Phase 3 (RCL + intents)

- Implement RCL parser + autocomplete + intent preview.
- Map intents to existing kernel/market/realm actions.

**Exit criteria**

- `/teleport`, `/pin`, `/verify`, `/run` work with both explicit targets and current selection.
- Costly commands show intent preview before execution (unless explicitly fast-executed).

### Phase 4 (Realm manifest modules)

- Validate and load `realm.manifest.json` packages.
- Expose module zones/object kinds/actions into search + navigation.

**Exit criteria**

- Installing a module adds new zones/objects visible in search and addressable via `cyntra://…`.
- Module-contributed actions appear in the omnibox as completions (mapped to built-in verbs).

---

## 15) Open Questions / Risks

- **Indexing scale:** do we need local persistent search (SQLite FTS) in Tauri early, or is in-memory enough for V0?
  - Mitigation: start with in-memory + metrics; switch to local persistent once entity count or query latency crosses thresholds.
- **Deep links:** should `cyntra://` be a custom protocol only (desktop), or also map to hosted `https://` URLs?
  - Mitigation: always support copy/share of the canonical URI; add web mapping later without changing the canonical form.
- **Permissions UX:** capability prompts can become noisy; need a good “trust this studio/module” flow.
  - Mitigation: introduce org/module “trust levels” (prompt once, reviewable in settings) with clear scoping.
- **Determinism vs delight:** visual effects should be deterministic when tied to proofs, but can still feel alive.
  - Mitigation: seed visual effects from stable IDs + proof hashes so they replay consistently while still animating.
- **Multi-user presence:** how do we represent collaborators in the address model (same place, different camera)?
  - Mitigation: keep address as the shared place/object; treat camera as per-user state and represent others via presence overlays.
