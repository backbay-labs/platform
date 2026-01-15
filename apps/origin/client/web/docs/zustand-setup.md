-• 1. Recon: Existing State Patterns

From the scan of apps/web:

- Dock / HUD & home page (src/app/page.tsx, src/components/dock/\*\*, src/components/layout/
  SessionRail.tsx)
  - Global-feeling state held locally in Home:
    - activeSection (current hero/scene section).
    - sidebarOpen (main shell sidebar).
    - Dock state:
      - shelf: ShelfState – open/closed + mode.
      - capsules: DockCapsuleState[] – list of dock capsules plus view mode,
        minimized state, etc.
      - Derived capsuleTabs from capsules.
    - HUD state:
      - isHudHovered (used to drive NebulaRipple overlay).
    - Missions:
      - missionModalOpen, missionToast.
      - Interacts with mission manager but UI state is local.
  - Within DockSystem.tsx:
    - FocusShelf has local hover state only (fine to keep local).
    - DockCapsule has isHovered and inputValue local (fine).
    - DockCapsules/FullViewContainer are purely controlled via props.
  - SessionRail:
    - Several hover states, but no global selection; it relies on props for sessions
      and capsule tabs.
- Comms (src/app/comms/page.tsx, src/components/comms/\*\*)
  - CommsPage local:
    - sidebarOpen – left nav drawer.
    - selectedCircleId – which circle is active.
    - selectedPodId – which pod is active.
    - shieldSettings – who is allowed through the shield (who, events, mentions,
      emergency).
  - ConduitMap:
    - Local isShieldOpen controls ShieldOverlay; shield settings themselves are props.
  - CommsDetailPanel:
    - Local activeTab: "chat" | "call" | "board".
    - Local draft for chat input.
    - Media:
      - Accepts mediaProps and constructs a mediaController via useMediaRoom.
      - Renders MediaDock + an Expand button + RoomMediaPane.
      - “Expand” is currently a local button – no app-wide notion of “expanded media
        view.”
- Mission HUD (src/app/mission/[id]/page.tsx, src/components/mission/\*\*)
  - Mission and Rivet/media wiring use hooks (good):
    - useMissionManager() for mission data & core mission behaviors.
    - useLobby(), useChatRoom(), useUserSession(), useMediaRoom() for lobby/chat/media.
  - Large amount of UI state is local to MissionHudPage:
    - Macro view:
      - viewMode: ViewMode ("HUD_FOCUS" | "CONSOLE" | "REALM_VIEW").
      - activeMediaPane: "mission" | "lobby" – which media context is primary.
      - portalState: PortalState, lastPortalToggleAt, ESC-to-exit behavior.
    - Time & progress:
      - remainingSeconds.
      - consoleLastAction, consoleOpenedAt (auto-close console).
    - Modals & overlays:
      - lockOpen, lockTab (“micro” vs “offload”).
      - debriefOpen, driftOpen.
    - Drift/offload details:
      - driftType, driftNote, driftJustLogged, offloadText, etc.
    - UX messaging:
      - focusToast, milestoneMessage.
      - agentPrompt, agentModeState.
  - Many of these fields are pure UI coordination and could live in a mission‑UI store
    rather than a single monolithic page component.
- Media hooks and components
  - useMediaRoom:
    - Local state for per-room media:
      - isMicOn, isCameraOn, isScreenSharing.
      - status, participants, error.
    - Hook is a good boundary, but defaults are baked in (mic on, camera off) and not
      influenced by user preferences.
  - MediaDock and RoomMediaPane:
    - Stateless with respect to cross-page UI: they receive a controller (hook) from
      parents.
- Other pages & layout
  - Multiple pages have duplicated patterns:
    - sidebarOpen in /, /comms, /discover, /co-conspirators, /connections, /syndicates.
    - Local filters: activeFilter, activeCategory, searchQuery, etc.
  - Toasts:
    - /lab, / and some others have ad‑hoc toast/missionToast state.

State categories that would benefit from Zustand

- Global HUD shell:
  - Main sidebar open/closed.
  - Dock shelf open/closed + mode.
  - Dock capsules list and view modes.
  - HUD “hover/active” signals (for global treatments like NebulaRipple).
- Comms UX:
  - Selected pod / circle.
  - Shield configuration.
  - Active comms tab per pod (“chat/call/board”).
  - Whether comms media pane is expanded/full.
- Mission HUD UX:
  - Mission view mode (HUD_FOCUS vs CONSOLE vs REALM_VIEW).
  - Active mission media pane ("mission" vs "lobby").
  - Portal state & auto-close console behavior.
  - Lock/offload modal open state and current tab.
  - Drift modal open state.
  - HUD toasts (focusToast, milestoneMessage) and agent prompt visibility.
- Media UI preferences (not room state):
  - Defaults for mic/camera/screen on join.
  - Auto-join preference.
  - Last media context joined (for HUD-level hints).
- Global UI preferences:
  - Theme / HUD variant (if/when there are options).
  - “Hints”/coach marks toggles.
  - Possibly per-user “remember my media defaults.”

———

2. Proposed Zustand Store Topology

Choice: A small set of separate stores under src/state/, not one monolithic root.

- Rationale:
  - Keeps mental model tight: HUD vs Comms vs Mission vs Media preferences.
  - Limits bundle impact per route: /comms doesn’t need mission‑UI state until it imports
    that store.
  - Cross-cutting coordination (e.g. mission/media/dock) is still easy: components can
    read from multiple stores as needed.

Proposed stores:

- src/state/hudStore.ts – global HUD & dock shell.
- src/state/commsStore.ts – /comms selection & media view.
- src/state/missionStore.ts – mission HUD UI state per mission.
- src/state/mediaUiStore.ts – media preferences & last-used context.
- src/state/uiPreferencesStore.ts – global UI theme/preferences.

Below, types are conceptual (design targets), not implementation code.

———

2.1 hudStore – Dock & Global HUD Shell

- Path: apps/web/src/state/hudStore.ts
- Responsibilities:
  - Cross-route HUD layout state.
  - Dock shelf state, capsules, and capsule tabs.
  - Main app sidebar open/closed (so /, /comms, /discover, etc. can share).
  - Global HUD hover/active signals and simple global toasts.
- State shape (conceptual):
  - sidebarOpen: boolean
    - Controls main left sidebar across routes.
  - activeRealmId: string (e.g. "outora", "astren")
    - Current realm selection in the home sidebar shard.
  - activeSection: number
    - Current hero/scene section index (e.g. from OutOfScopeScene.onSectionChange).
  - dockShelf: ShelfState
    - { isOpen: boolean; mode: ShelfMode | null } from dock types.
  - dockCapsules: DockCapsuleState[]
    - Same type as DockSystem uses today.
  - hudHoverActive: boolean
    - Drives effects like NebulaRipple.
  - toast?: { id: string; message: string; kind?: "info" | "mission" | "error";
    expiresAt?: number } | null
- Key actions (examples):
  - setSidebarOpen(open: boolean)
  - setActiveRealm(realmId: string)
  - setActiveSection(index: number)
  - openShelf(mode: ShelfMode)
  - closeShelf()
  - openCapsule(capsule: DockCapsuleState) – add or “restore” an existing capsule.
  - closeCapsule(id: string)
  - minimizeCapsule(id: string)
  - setCapsuleViewMode(id: string, mode: CapsuleViewMode)
  - openCapsuleFullView(id: string)
  - setHudHoverActive(boolean)
  - showToast(message, kind?) / clearToast(id?)
- Primary readers/writers:
  - Readers:
    - Home (src/app/page.tsx) – sidebarOpen, activeRealmId, activeSection, dock state,
      HUD hover.
    - Layout components that want to show capsule tabs or global toasts.
  - Writers:
    - Home and HUD shell components (sidebars, SessionRail, DockSystem).
    - Potential future writers from other routes (e.g. mission/comms can open a dock
      capsule).

———

2.2 commsStore – /comms Selection & Call UI

- Path: apps/web/src/state/commsStore.ts
- Responsibilities:
  - Track which circle and pod are selected.
  - Shield config.
  - Active tab per pod.
  - Comms media pane expansion state.
- State shape (conceptual):
  - selectedCircleId: string | null
  - selectedPodId: string | null
  - shieldSettings: { who: "all" | "inner" | "syndicates"; events: boolean; mentions:
    boolean; emergency: boolean }
  - activeTabByPodId: Record<string, "chat" | "call" | "board">
    - Allows remembering tab choice per pod.
  - mediaExpandedByPodId: Record<string, boolean>
    - Controls whether RoomMediaPane is expanded for each pod.
- Key actions:
  - setSelectedCircle(id: string | null)
  - setSelectedPod(id: string | null)
  - setShieldSettings(partial: Partial<ShieldSettings>)
  - setActiveTab(podId: string, tab: "chat" | "call" | "board")
  - toggleMediaExpanded(podId: string)
  - setMediaExpanded(podId: string, expanded: boolean)
- Primary readers/writers:
  - Readers:
    - CommsPage (pods filter, details).
    - CommsPeopleRail and ConduitMap for selection state.
    - CommsDetailPanel for active tab and media expanded state.
  - Writers:
    - CommsPage when user selects circle/pod.
    - ConduitMap when clicking a pod.
    - ShieldOverlay to update shield settings.
    - CommsDetailPanel to change tab or expand/collapse media pane.

———

2.3 missionStore – Mission HUD UI State

- Path: apps/web/src/state/missionStore.ts
- Responsibilities:
  - Mission HUD view mode.
  - Mission vs lobby media pane selection.
  - Portal and console behavior.
  - Mission-specific modals and HUD toasts.
  - Agent prompt visibility (UI layer only; mission logic still in useMissionManager &
    agent systems).
- State shape:

  Because there may be multiple missions over time, model per-mission UI state:
  - activeMissionId: string | null
  - byMissionId: Record<string, MissionUiState>, where MissionUiState includes:
    - viewMode: "HUD_FOCUS" | "CONSOLE" | "REALM_VIEW"
    - activeMediaPane: "mission" | "lobby"
    - portalState: PortalState
    - lastPortalToggleAt?: number
    - lockOpen: boolean
    - lockTab: "micro" | "offload"
    - debriefOpen: boolean
    - driftOpen: boolean
    - focusToast?: string | null
    - milestoneMessage?: string | null
    - agentPrompt?: AgentPrompt | null
    - agentModeUi?: AgentMode (the local reflection of agent mode)
    - consoleLastAction?: number | null
    - consoleOpenedAt?: number | null

- Key actions:
  - setActiveMission(missionId: string)
  - setViewMode(missionId, mode)
  - setActiveMediaPane(missionId, pane)
  - setPortalState(missionId, state)
  - setLockOpen(missionId, open)
  - setLockTab(missionId, tab)
  - setDebriefOpen(missionId, open)
  - setDriftOpen(missionId, open)
  - setFocusToast(missionId, message | null)
  - setMilestoneMessage(missionId, message | null)
  - setAgentPrompt(missionId, prompt | null)
  - setAgentModeUi(missionId, mode)
  - touchConsole(missionId) – updates consoleLastAction.
  - markConsoleOpened(missionId) – sets consoleOpenedAt.
- Primary readers/writers:
  - Readers:
    - MissionHudPage (instead of a huge bundle of local useState).
    - RealmViewShell, RealmMissionBar, RealmPortalMinimap, etc, for view mode and
      portal state.
    - Mission console and footer components for modals/prompts.
  - Writers:
    - MissionHudPage when user toggles view mode, media pane, modals, etc.
    - Components that trigger prompts / toasts.

———

2.4 mediaUiStore – Media UI Preferences (Not LiveKit State)

- Path: apps/web/src/state/mediaUiStore.ts
- Responsibilities:
  - Persist default media behavior across contexts (pods, missions, lobbies).
  - Track last-joined media context for subtle HUD affordances.
- State shape:
  - defaultMicOn: boolean (e.g. true).
  - defaultCameraOn: boolean (e.g. false).
  - defaultScreenShareOn: boolean (likely false).
  - autoJoinPreferred: boolean (opt-in).
  - rememberDefaults: boolean (toggle whether to persist changes from current session
    back to defaults).
  - lastMediaContext?: { kind: MediaRoomKind; podId?: string; missionId?: string;
    lobbyId?: string; joinedAt: number }
  - lastDevices?: { audioInputId?: string; audioOutputId?: string; videoInputId?:
    string } (optional v2.5+).
- Key actions:
  - setDefaultMicOn(boolean)
  - setDefaultCameraOn(boolean)
  - setDefaultScreenShareOn(boolean)
  - setAutoJoinPreferred(boolean)
  - setRememberDefaults(boolean)
  - setLastMediaContext(context)
  - setLastDevices(devices)
- Primary readers/writers:
  - Readers:
    - useMediaRoom for initial state (isMicOn, isCameraOn, isScreenSharing defaults).
    - Media-related UI settings panes.
  - Writers:
    - MediaDock when the user toggles mic/camera and rememberDefaults is enabled.
    - useMediaRoom when join succeeds (update lastMediaContext).

———

2.5 uiPreferencesStore – Global UI Preferences

- Path: apps/web/src/state/uiPreferencesStore.ts
- Responsibilities:
  - Per-user UI preferences that outlive a session.
  - Theme/layout settings (beyond just HUD state).
- State shape (initially small):
  - themeVariant: "default" | "neon" | "low_contrast" (example).
  - reducedMotion: boolean (can be derived from prefers-reduced-motion but allow
    override).
  - showHints: boolean (show/hide tips / help overlays).
  - media: { showAdvancedControls: boolean } (optional cross-cutting media UI
    preference).
- Key actions:
  - setThemeVariant(theme)
  - setReducedMotion(boolean)
  - setShowHints(boolean)
  - setMediaPreferences(partial)
- Primary readers/writers:
  - Readers:
    - App layout, theme wrapper, any UI that needs to know hints/theme.
  - Writers:
    - Settings panels, HUD “System Override” controls in the dock.
- Persistence:
  - Use Zustand’s persistence middleware with localStorage in a client-only way (see
    SSR section).

———

3. Integration Points & Refactor Targets

Below: what changes, where, and which store is involved.

———

3.1 Dock / HUD System

Targets:

- src/app/page.tsx (home).
- src/components/dock/\*\* (FocusShelf, DockCapsules, FullViewContainer).
- src/components/layout/SessionRail.tsx (session control, capsule tabs).
- Other routes with sidebarOpen (e.g. /comms, /discover, /co-conspirators, /connections, /
  syndicates).

Planned changes:

- Move home-page dock & shelf state into hudStore:
  - Replace:
    - const [shelf, setShelf] = useState<ShelfState>(...)
    - const [capsules, setCapsules] = useState<DockCapsuleState[]>([])
    - const [isHudHovered, setIsHudHovered] = useState(false)
  - With selectors/actions:
    - const { dockShelf, dockCapsules, hudHoverActive, ...actions } = useHudStore(...).
- createCapsuleTabs remains a helper, but uses dockCapsules from the store.
- Keep DockSystem + SessionRail mostly as presentational:
  - Home still passes capsuleTabs and callbacks:
    - onRestoreCapsule, onCloseCapsule, etc., which call into hudStore actions.
  - Alternatively, in a later phase, let DockCapsules read from the store directly
    instead of props (but initial plan can keep prop-based).
- Sidebar open state:
  - Replace per-page sidebarOpen useState with hudStore.sidebarOpen:
    - Home, /comms, /discover, /co-conspirators, /connections, /syndicates all use the
      same setSidebarOpen.
  - This ensures the sidebar state is preserved when navigating between those routes
    (nice UX).

Read/write boundaries:

- Writers:
  - Home for shelf/capsule creation and global HUD hover.
  - SessionRail interactions (mission pill, notifications/messages icons) call openShelf
    and openCapsule via callbacks that delegate to hudStore.
- Readers:
  - Home for shelf/capsule state and HUD hover.
  - A future global DockSystem wrapper could read dockCapsules directly from the store
    if desired.

———

3.2 /comms Page

Targets:

- src/app/comms/page.tsx
- src/components/comms/CommsPeopleRail.tsx
- src/components/comms/ConduitMap.tsx
- src/components/comms/ShieldOverlay.tsx
- src/components/comms/CommsDetailPanel.tsx

Planned changes:

- Move selection and shield state to commsStore:
  - Replace in CommsPage:
    - selectedCircleId, setSelectedCircleId.
    - selectedPodId, setSelectedPodId.
    - shieldSettings, setShieldSettings.
  - Use:
    - const { selectedCircleId, selectedPodId, shieldSettings, setSelectedCircle,
      setSelectedPod, setShieldSettings } = useCommsStore(...).
- Move comms tab & media expansion to commsStore:
  - In CommsDetailPanel:
    - Replace const [activeTab, setActiveTab] = useState("chat") with:
      - const { activeTab, setActiveTab, isMediaExpanded, toggleMediaExpanded } =
        useCommsStore(...) keyed by pod.id.
    - Use activeTab for tab rendering.
    - Wire Expand button to toggleMediaExpanded(pod.id) and conditionally show
      RoomMediaPane or move it to a larger surface.
  - CommsPage or a parent can decide whether expanded media is inline or shown in a dock
    capsule, based on commsStore.mediaExpandedByPodId.
- Simplify prop drilling:
  - CommsPeopleRail:
    - Read selectedCircleId directly from the store if desired, or keep props but
      reduce duplication.
  - ConduitMap:
    - Could read selectedPodId and shieldSettings from the store instead of props,
      or keep them for clarity; important piece is that the single source of truth
      is commsStore.

Read/write boundaries:

- Writers:
  - CommsPage (initial load / resets).
  - CommsPeopleRail (circle selection).
  - ConduitMap + ShieldOverlay (pod selection + shield configuration).
  - CommsDetailPanel (tab switching, media expansion).
- Readers:
  - CommsPage to compute derived filteredPods and selectedPod.
  - All comms components that need to reflect current selection/tab/expansion.

———

3.3 Mission HUD & Media

Targets:

- src/app/mission/[id]/page.tsx
- Mission console & HUD components under src/components/mission/\*\*
- Media surfaces (MediaDock, RoomMediaPane) when used in mission context.

Planned changes:

- Move mission view & pane state into missionStore:
  - Replace viewMode, activeMediaPane, portalState, lastPortalToggleAt in MissionHudPage
    with missionStore fields keyed by missionId.
  - Replace manual ESC/auto-close console logic to consult missionStore state:
    - viewMode from store.
    - consoleLastAction, consoleOpenedAt also in store; touchConsole action lives
      there.
- Move modal & toast state into missionStore:
  - lockOpen, lockTab, debriefOpen, driftOpen, focusToast, milestoneMessage, agentPrompt,
    agentModeState → MissionUiState.
  - MissionHudPage and mission console components call actions (e.g. setDebriefOpen,
    setLockOpen, setAgentPrompt).
- Coordinate media pane selection:
  - activeMediaPane: "mission" | "lobby" lives in missionStore.
  - MissionHudPage decides which MediaDock/RoomMediaPane is primary vs secondary based on
    the store.
  - Future: mission HUD can use this state to drive dock capsules or badges.
- Keep mission domain data in useMissionManager and Rivet/LiveKit:
  - Do not move mission objects, lobby state, or participants into Zustand.
  - Zustand only tracks UI around that data (view modes, which pane is visible, etc.).

Read/write boundaries:

- Writers:
  - MissionHudPage sets activeMissionId and updates view mode, pane selection, modals,
    prompts and console activity.
  - Mission-specific components (e.g. console header, footer, portal button) call
    missionStore actions instead of local useState setters.
- Readers:
  - MissionHudPage for rendering.
  - RealmViewShell / RealmMissionBar / MissionMinimap to reflect view mode & portal state
    without extra props.

———

3.4 Media UI Defaults & Preferences

Targets:

- src/hooks/useMediaRoom.ts
- src/components/media/MediaDock.tsx
- Any future media settings UI.

Planned changes:

- Use mediaUiStore to choose initial useMediaRoom state:
  - At hook initialization, instead of hard-coded:
    - isMicOn = true, isCameraOn = false, isScreenSharing = false
  - Derive from mediaUiStore:
    - defaultMicOn, defaultCameraOn, defaultScreenShareOn.
- When a user joins a room successfully, update lastMediaContext:
  - useMediaRoom calls setLastMediaContext({ kind, podId/missionId/lobbyId, joinedAt:
    Date.now() }).
- Optionally, if rememberDefaults is enabled:
  - When user toggles mic/camera and leaves the call, useMediaRoom (or MediaDock) updates
    defaultMicOn/defaultCameraOn so future joins reflect their current preference.

Read/write boundaries:

- Readers:
  - useMediaRoom and any media settings panels.
- Writers:
  - useMediaRoom on join/leave.
  - MediaDock when toggles are meant to shift defaults.

———

3.5 Global UI Preferences

Targets:

- The “System Override” area in the dock (DockSystem).
- Any theme/toggle UI in the HUD.

Planned changes:

- Map “Focus Mode”, “Do Not Disturb”, etc. in the dock UI onto uiPreferencesStore fields
  instead of local useState.
- Start minimal:
  - Focus mode → e.g. uiPreferences.showHints or a hudMode flag.
  - DND → a field that could later gate notifications/ambient effects.

———

4. SSR & Client Boundary Strategy

- Zustand stores live in regular TS modules under src/state/ and must not touch window/
  document at module scope.
- Hooks that use useStore must only be called from client components:
  - The routes we care about are already 'use client':
    - src/app/page.tsx, src/app/comms/page.tsx, src/app/mission/[id]/page.tsx.
  - Components that adopt Zustand (CommsDetailPanel, ConduitMap, mission HUD components,
    dock/HUD shells) should have 'use client' at the top if they don’t already.
- For persisted stores (uiPreferencesStore, mediaUiStore):
  - Use Zustand’s persist middleware with localStorage.
  - Guard hydration by:
    - Providing a safe server default and letting client rehydrate.
    - Avoiding any logic that would cause inconsistent initial render vs hydrated state
      to change layout in a way that causes flicker (fine here, as these are mostly
      toggles).
- No provider component is strictly required:
  - However, introducing a top-level ClientShell wrapper in src/components/layout is
    an option:
    - 'use client' component that renders dock, SessionRail, and HUD overlays.
    - Server-only layout can render ClientShell as a child, and only ClientShell uses
      Zustand.

Guidelines:

- Any component that touches stores: declare 'use client' and be careful not to import it
  into purely server code paths.
- Domain hooks (useMissionManager, useLobby, useMediaRoom, useChatRoom, etc.) remain client
  hooks; that doesn’t change.

———

5. Migration Plan (Phased & Shippable)

Each phase is a PR-sized unit that can ship independently.

———

Phase A – Introduce Base Stores

- Files:
  - Add empty-but-typed stores:
    - src/state/hudStore.ts
    - src/state/commsStore.ts
    - src/state/missionStore.ts
    - src/state/mediaUiStore.ts
    - src/state/uiPreferencesStore.ts
- Contents:
  - Define TypeScript state interfaces and action signatures as above.
  - Provide initial no-op default state (e.g. sidebarOpen: false, selectedPodId: null,
    etc.).
  - Include minimal unit tests to ensure store state updates as expected.
- No components change yet.
- Verification:
  - App builds and runs.
  - Store tests pass.

Progress (2024-xx-xx):
- Implemented all five base stores with typed state/actions and default values.
- Added minimal Vitest coverage for each store; store tests pass.
- Hud store default realm set to "outora" to match current UI defaults.
- Phase B refactor in-flight: home + sidebar routes now consume hudStore for sidebar/dock/shelf/hover/toast state.

Open issues from test run (pre-existing):
- Several Vitest suites error because `vi.mock` is undefined (CommsDetailPanel, MediaDock, useMediaRoom, hooks).
- `server-only` module missing for tests; Supabase client import needs a test-safe shim.
- JSDOM globals missing `document` in RoomMediaPane test.
- Rivet client test uses `/api/rivet` which fails URL parsing in Node.

Next steps:
- Finish Phase B wiring for any remaining HUD consumers and clean up test setup (provide `vi` via Vitest globals, mock server-only, JSDOM setup, Rivet URL config).
- Proceed to Phase C–F per plan once test harness is stable.

———

Phase B – HUD/Dock State → hudStore

- Files:
  - src/app/page.tsx
  - src/components/dock/\*\* (if needed)
  - Pages with sidebarOpen (/discover, /co-conspirators, /comms, /connections, /
    syndicates).
- Changes:
  - Replace sidebarOpen in affected pages with hudStore.sidebarOpen + setSidebarOpen.
  - Move shelf, capsules, isHudHovered, and missionToast from Home into hudStore.
    - createCapsuleTabs uses hudStore.dockCapsules.
    - Dock callbacks call hudStore actions.
  - Keep FocusShelf/DockCapsules as prop-driven; they still receive state + callbacks
    from Home, but source of truth is now the store.
- Verification:
  - Home page dock behaves exactly as before.
  - Sidebar open state is preserved when navigating between routes that share it.
  - No runtime errors from store usage.

———

Phase C – /comms Selection & Media Expansion → commsStore

- Files:
  - src/app/comms/page.tsx
  - src/components/comms/CommsPeopleRail.tsx
  - src/components/comms/ConduitMap.tsx
  - src/components/comms/ShieldOverlay.tsx
  - src/components/comms/CommsDetailPanel.tsx
- Changes:
  - Replace local selectedCircleId, selectedPodId, shieldSettings with commsStore.
  - Replace local activeTab in CommsDetailPanel with per-pod state in commsStore.
  - Implement mediaExpandedByPodId:
    - Wire the “Expand” button in the Call tab to toggleMediaExpanded(pod.id).
    - Decide whether expansion just toggles RoomMediaPane visibility or will later
      drive a full-screen view.
- Verification:
  - Selecting pods and circles still works; state persists when navigating away/back.
  - Active tab and expanded media state follow per-pod behavior as expected.

Progress (2024-xx-xx):
- Comms page now reads/writes selection + shield from commsStore.
- ConduitMap/ShieldOverlay accept typed ShieldSettings and update via store.
- CommsDetailPanel uses commsStore per-pod activeTab and mediaExpanded with Expand/Collapse toggle; RoomMediaPane shows when expanded.
- Tests updated and passing via `bunx vitest run`.

———

Phase D – Mission HUD UI → missionStore

- Files:
  - src/app/mission/[id]/page.tsx
  - Mission-related components using view mode / modals / prompts under src/components/
    mission/\*\*.
- Changes:
  - Move viewMode, activeMediaPane, portalState, lockOpen, lockTab, debriefOpen,
    driftOpen, focusToast, milestoneMessage, agentPrompt, agentModeState,
    consoleLastAction, consoleOpenedAt into missionStore keyed by missionId.
  - Create helpers in the store for:
    - Changing view mode and portal state.
    - Opening/closing lock/debrief/drift.
    - Setting prompts and toasts.
    - Tracking console activity.
  - Refactor MissionHudPage to:
    - Use selectors/actions from missionStore instead of a large useState bundle.
    - Pass minimal props down to child components, or let them read from the store.
- Verification:
  - Mission view modes and modals behave as before.
  - Switching missions (if possible) updates activeMissionId and uses separate state
    per mission.
  - Console auto-close and portal behavior still work.

Progress (2024-xx-xx):
- missionStore:
  - Added selectMissionState (safe defaults for view mode, portal, agent mode).
  - Portal default set to UNLOCKED; agentModeUi default set to COPILOT.
  - Added resetConsoleTimers and extended tests (defaults + timer reset).
- Mission HUD page (src/app/mission/[id]/page.tsx):
  - All mission UI state (viewMode, activeMediaPane, portalState, lock/debrief/drift, agent prompts/mode, toasts, console timers) now sourced from missionStore.
  - Media focus toggles, console timers, portal toggles, and lock/drift/debrief overlays call store actions; AgentDock/MissionFooter use store-backed callbacks.
  - Focus/milestone toasts now use store-set helpers instead of local state setters.
- Child components:
  - RealmPortalMinimap now reads missionStore for portal/view state, gates clicks when locked/disabled, and triggers focus toast + toggle timestamps directly.
  - RealmMissionBar uses missionStore for lock/drift/back-to-HUD actions to trim prop threading.
- Tests: missionStore unit tests expanded; mission HUD tests not run.
- Type/lint status:
  - moon web:test passes.
  - moon web:lint had only warnings (pending re-run after latest changes).
  - moon web:typecheck currently blocked by sandbox crash; last known remaining issue was AgentPrompt phase typing (now aligned to MissionPhase).

Remaining TODOs for Phase D:
- Continue sweeping remaining mission children (RealmViewShell/MissionMinimap/console header/footer) for direct missionStore reads if it reduces props.
- Manual pass on Realm portal UX after new UNLOCKED default + launch lock to confirm the gating feels right.
- Run mission HUD/Vitest suites once harness issues are resolved to catch regressions; update mocks if they assume local useState.

Execution checklist (current phase):

- Store surface:
  - Add `selectMissionState(missionId)` helper that returns the full MissionUiState with sensible defaults so components can safely destructure even before setActiveMission runs.
  - Add small helpers for console timing:
    - `touchConsole(missionId)` (sets consoleLastAction = Date.now()).
    - `markConsoleOpened(missionId)` (sets consoleOpenedAt = Date.now()).
    - `resetConsoleTimers(missionId)` (sets both to null) to mirror existing cleanup.
- Page refactor (src/app/mission/[id]/page.tsx):
  - Replace local useState bundle with missionStore selectors (viewMode, activeMediaPane, portalState, lock/debrief/drift/agentPrompt/toasts, console timers).
  - Call `setActiveMission(missionId)` once mission data is loaded; guard with useEffect to avoid SSR mismatches.
  - Replace handlers (onPortalToggle, onViewModeChange, onLockOpen, etc.) to call missionStore actions.
- Child components:
  - Console/portal controls (RealmViewShell, RealmMissionBar, MissionMinimap, console header/footer) should read/write missionStore directly or receive slim props derived from missionStore.
  - Ensure components that call missionStore are marked `'use client'` and not imported by server-only paths.
- Cleanup:
  - Remove redundant props/state passed through MissionHudPage now sourced from the store; keep mission data + media controllers as props.
  - Align TypeScript types by importing MissionUiState/Slice types from missionStore to avoid drift.
- Tests:
  - Add/extend Vitest for missionStore: viewMode changes, pane switches, portal state, console timers, and modal toggles.
  - Update existing mission HUD tests to mock missionStore state instead of local useState; verify viewMode/pane/portal toggles still drive the rendered layout.

———

Phase E – Media Defaults & Preferences → mediaUiStore

- Files:
  - src/hooks/useMediaRoom.ts
  - src/components/media/MediaDock.tsx
  - Optional: settings surfaces that expose media preferences.
- Changes:
  - Update useMediaRoom to pull initial isMicOn, isCameraOn, isScreenSharing from
    mediaUiStore.
  - On successful join, set lastMediaContext.
  - As a follow-up, add a small setting in the dock or HUD that toggles defaultMicOn/
    defaultCameraOn using mediaUiStore.
- Verification:
  - Media behavior stays the same by default (values in mediaUiStore initialized to
    current defaults).
  - Future toggles correctly influence new media sessions.

———

Phase F – UI Preferences & Dock “System Override” → uiPreferencesStore

- Files:
  - src/components/dock/DockSystem.tsx (System Override section).
  - Any other settings components.
- Changes:
  - Map “Focus Mode” / “Do Not Disturb” toggles to persistent values in
    uiPreferencesStore.
  - Optionally tie DND to HUD toasts or notification capsules and focus mode to ambient
    effects.
- Verification:
  - Toggling overrides persists across reloads.
  - No regression in existing dock visuals.

———

6. Testing & Developer Experience

Unit testing stores:

- Each store exposes a plain state + actions object; tests can:
  - Initialize the store.
  - Call actions (e.g. setSelectedPod, openCapsule).
  - Assert new state snapshots.
- Keep selectors simple (no heavy derived selectors inside tests; compute derived view
  state in components as needed).

Integration testing key flows:

- /comms:
  - Selecting a pod updates:
    - Detail panel pod info.
    - liveMessages mapping.
  - Switching tabs to “Call” and hitting “Expand” toggles the shared media-expanded flag.
- Mission HUD:
  - Switching view mode from HUD ↔ Console ↔ Realm updates both the HUD layout and dock/
    banners consistently.
  - Switching active media pane between mission and lobby uses the same store; MediaDock/
    RoomMediaPane follow.
- Dock/HUD:
  - Opening a capsule via FocusShelf or SessionRail appears in dock capsules and capsule
    tabs.
  - Sidebar open state is preserved across navigation.

Debugging pattern (dev only):

- Optionally wrap stores with zustand/middleware devtools in development:
  - e.g., devtools middleware with a clear naming convention: "hudStore", "commsStore",
    etc.
- Consider a Debug HUD component (dev-only) that:
  - Reads a summary of store state (active pod, mission view mode, dock capsules).
  - Renders a small overlay to help visualize current app state.

Guidelines for future developers:

- Use local component state for:
  - Purely visual/ephemeral UI (hover, small input drafts, one-off animations).
- Use Zustand stores for:
  - State that is:
    - Shared across multiple components or routes, or
    - Needs to persist when a component unmounts/remounts.
- Do not mirror backend/Rivet/LiveKit source-of-truth data in stores:
  - Keep network/resource state in their existing hooks.
  - Use stores only to orchestrate which pieces of that data the UI is currently focused
    on.
