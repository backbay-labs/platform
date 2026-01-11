# LiveKit Media – Out-of-Scope Plan

This doc designs how the Out-of-Scope app will use **LiveKit** for real-time media: audio huddles, group video, and screen sharing layered on top of the existing Rivet comms model. It assumes familiarity with `comms-rivet-plan.md` and focuses on how LiveKit plugs into this specific repo and HUD.

---

## 1. Overview

Out-of-Scope already has a strong **comms surface** and **Rivet actor model** for chat, lobbies, and presence:

- `/comms` – pods, people rail, and a three-pane console.
- Mission HUD (`/mission/[id]`) – mission timer, drift/offload flows, lobby console, and “agent chat”.
- HUD / dock components – `DockSystem`, focus shelf, and capsules that can host comms surfaces.

This plan extends that model with LiveKit-based media:

- **Audio-only huddles** tied to pods and lobbies.
- **Group video calls** surfaced in the comms console and mission HUD.
- **Screen sharing + “roam workspace” focus**, coordinated through Rivet lobbies.

We’ll start with **LiveKit Cloud** (no self-hosted SFU) and design the integration so it can later move to a self-hosted LiveKit cluster on DigitalOcean without rewriting the UI.

---

## 2. Current State (media)

### 2.1 Media integration footprint

- LiveKit/webRTC dependencies
  - `apps/web/package.json` now includes `livekit-client`, `@livekit/components-react`, and `livekit-server-sdk`.
- Media configuration and helpers
  - `apps/web/src/lib/media/livekitConfig.ts` provides typed accessors for `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `LIVEKIT_WS_URL`, and `NEXT_PUBLIC_LIVEKIT_WS_URL`, with server-only guards for secrets.
  - `apps/web/src/lib/media/mediaRoom.ts` centralizes media room IDs via helpers like `podMediaRoomId`, `missionMediaRoomId`, `missionLobbyMediaRoomId`, and `lobbyMediaRoomId`.
- Media types
  - `apps/web/src/types/media.ts` defines `MediaRoomKind`, `MediaRole`, `MediaRoomConfig`, `MediaParticipantState`, and the `MediaJoinRequest` / `MediaJoinResponse` shapes used throughout this plan.
- Join/token endpoint
  - `apps/web/src/app/api/media/join/route.ts` implements `POST /api/media/join`, resolving a current user, deriving `mediaRoomId`, and issuing LiveKit access tokens via `livekit-server-sdk`.
  - `apps/web/src/lib/media/joinMediaRoom.ts` wraps `fetch("/api/media/join")` to return a typed `MediaJoinResponse` on the client.
- Media client surface
  - `apps/web/src/lib/media/livekitClient.ts` wraps the LiveKit `Room` and participants with a small adapter (`connect`, `disconnect`, `toggleMicrophone`, `toggleCamera`, `toggleScreenShare`, getters for state/participants).
  - `apps/web/src/hooks/useMediaRoom.ts` builds on that adapter to manage join/leave, connection status, participants, and local media state.
  - `apps/web/src/components/media/MediaDock.tsx` and `apps/web/src/components/media/RoomMediaPane.tsx` provide dock-style controls and an expanded media surface (currently with placeholder track rendering).

### 2.2 Rivet comms primitives (chat, lobbies, sessions)

The Rivet plan is implemented and wired into real UI:

- Types and actors
  - `apps/web/src/types/comms.ts`
    - Defines `RoomKind`, `ChatMessage`, `ChatParticipant`, `LobbyState`, `UserSessionActorState`, and media-related lobby fields like `activeMediaRoomId`, `currentPresenterId`, and `roamFocus`, etc.
  - `apps/web/src/rivet/registry.ts`
    - `chatRoom` – `ChatRoomActor` with `ChatRoomState` and actions: `init`, `join`, `leave`, `sendMessage`, `editMessage`, `deleteMessage`, `loadHistory`, `setTyping`.
    - `lobby` – `LobbyActor` with `LobbyActorState`, `LobbyMember`, `LobbyStatus`, `LobbyType`, and actions: `init`, `join`, `leave`, `setReady`, `setStatus`, `updateMetadata`.
    - `userSession` – `UserSessionActor` with `UserSessionActorState` and actions: `connect`, `disconnect`, `setPresence`, `joinRoom`, `leaveRoom`, `setActiveLobby`, `setActiveRealm`.
    - Legacy `commsChannel`, `missionSession`, and `realm` actors remain for compatibility but are not central to media.
- Hooks
  - `apps/web/src/lib/rivetClient.ts`
    - Exposes `useActor` via `createRivetKit<Registry>(endpoint)` where `endpoint` is `NEXT_PUBLIC_RIVET_ENDPOINT ?? "/api/rivet"`.
  - `apps/web/src/hooks/useChatRoom.ts`
    - Wraps `chatRoom` actor: reacts to `roomUpdated`, `messageCreated`, `messageUpdated`, `historyLoaded`, `typingUpdated`.
    - Performs `init`, `join`, and `loadHistory` on mount (when `enabled`).
  - `apps/web/src/hooks/useLobby.ts`
    - Wraps `lobby` actor: reacts to `lobbyUpdated`, `memberJoined`, `memberLeft`, `readyStateChanged`, `statusChanged`.
  - `apps/web/src/hooks/useUserSession.ts`
    - Wraps `userSession` actor: connects per-user session, sets presence and active rooms/lobbies.
- Identity
  - `apps/web/src/lib/currentUser.ts`
    - `getCurrentUser()` returns a deterministic mock user based on `NEXT_PUBLIC_MOCK_USER_ID/NAME` (or defaults).
  - `src/app/api/rivet/[...all]/route.ts`
    - Injects this identity into headers so Rivet can treat `userId` consistently across actors.

### 2.3 Comms & HUD surfaces that should host media

- `/comms`
  - `apps/web/src/app/comms/page.tsx`
    - Uses `useChatRoom` with `roomId = "pod:" + selectedPod.id` and `kind = "pod"`.
    - Uses `useUserSession` and `joinRoom(activeRoomId)` / `leaveRoom(activeRoomId)` for the current pod.
  - `apps/web/src/components/comms/CommsDetailPanel.tsx`
    - Tabs: `"chat" | "call" | "board"`.
    - `chat` tab shows real-time chat backed by `useChatRoom`.
    - `call` tab now renders a `MediaDock` wired via `useMediaRoom` for the selected pod, along with an “Expand” control that opens `RoomMediaPane` for a richer view.
    - Receives `participants?: ChatParticipant[]` and displays a small “online” strip – still a natural place to surface “in call” badges, which have not yet been implemented.
- Mission HUD (`/mission/[id]`)
  - `apps/web/src/app/mission/[id]/page.tsx`
    - Missions are managed by `useMissionManager`.
    - Constructs `lobbyId = "mission-lobby:" + missionId` and uses `useLobby` with `type: "mission"`.
    - Constructs `missionRoomId = "mission:" + missionId` and uses `useChatRoom` for “agent chat” / console system messages.
    - Uses `useUserSession` to `joinRoom(missionRoomId)` and `setActiveLobby(lobbyId)`.
    - Lobby panel in the mission console shows members, “ready” toggles, and lobby status; the HUD now also surfaces a simple “Now presenting: {ownerId}” banner when `roamFocus.type === "screen"`.
    - A dedicated MediaDock entrypoint for mission and mission-lobby huddles remains a good follow-up improvement.
- HUD / Dock
  - `apps/web/src/components/dock/DockSystem.tsx`
    - Implements the dock, focus shelf, and capsules for signals, comms threads, and profile.
    - Visual language (glass, glows, capsules) is ideal for a compact **Media Dock capsule** that shows call state and basic controls.
- Co-conspirators live runs
  - `apps/web/src/components/co-conspirators/CoConspiratorDetailPanel.tsx`
    - Shows a “Join Live Run” button (with a `Video` icon) when a co-conspirator has a live session.
    - Currently this is purely visual; it’s a natural future entrypoint to a LiveKit-powered session room.

### 2.4 Current state summary (media)

- Rivet chat/lobby/session wiring is **live** and backed by types and tests.
- Comms and mission HUD surfaces already consume `useChatRoom`, `useLobby`, and `useUserSession`.
- LiveKit media integration is in place through early Phase 5:
  - LiveKit deps, env helpers, media room helpers, and media types are wired into `apps/web`.
  - `/api/media/join` issues LiveKit tokens using `livekit-server-sdk`, with `joinMediaRoom` as the client helper.
  - `livekitClient`, `useMediaRoom`, `MediaDock`, and `RoomMediaPane` support audio, camera, and screen-share toggles plus basic error and retry handling.
  - `/comms` wires pods into media via `CommsDetailPanel`, and the mission HUD surfaces a “Now presenting” banner driven by lobby `roamFocus`.
- Still missing / needs improvement:
  - Supabase-backed identity and membership checks (media endpoints still use `getCurrentUser()`; no Rivet/BFF enforcement yet).
  - BFF-based `/media` endpoints and any Prisma-backed media preferences/events.
  - Real LiveKit track rendering in `RoomMediaPane` (currently placeholder tiles) and stronger reconnection / token-refresh logic.
  - UX polish such as in-call indicators in `CommsPeopleRail` / `ConduitMap`, richer error states, and basic logging/observability.

---

## 3. Requirements

### 3.1 MVP

MVP focuses on **audio-first huddles** that feel native to the existing HUD:

- Audio huddles tied to existing entities
  - Pods on `/comms`:
    - Each pod should support a “frequency” / huddle that participants can join/leave.
  - Mission lobbies on `/mission/[id]`:
    - A mission lobby should support a shared audio huddle for people “in the room”.
- Core behaviors
  - Join/leave a room via a **MediaDock** control.
  - Mic mute/unmute and audio device selection (basic).
  - Show who is in the call (avatars + state).
- Permissions
  - Only users who are members of the relevant pod/lobby/mission (per Rivet and domain data) should receive a valid media token.
  - A simple role model initially:
    - `host` (typically lobby host / pod owner).
    - `speaker` (can publish audio/video/screen).
    - `listener` (join as subscriber only; can speak if upgraded).
- UX fit
  - Media controls should feel like part of the existing HUD:
    - A compact MediaDock anchored near the DockSystem or Comms detail panel.
    - Minimal overlays; default to audio-only for low friction.

### 3.2 Beyond MVP (nice-to-have / later)

- Group video calls
  - Support multiple video tiles with basic layout and active speaker highlighting.
  - Allow switching between **audio-only** and **full AV** per user.
- Screen sharing
  - Exactly one **active presenter** per media room.
  - Visual affordances in the HUD to show who is presenting and what.
  - A “Follow presenter” mode that makes it easy to see the current screen.
- Roam / “follow presenter” behavior
  - Align with mission and realm views:
    - When a presenter shares a screen, the lobby’s `roamFocus` should point to that user/room.
    - HUD components (e.g. mission console, realm minimap) should highlight the active presenter and shared content.
- Multi-surface entrypoints
  - Ability to start/join a huddle from:
    - `/comms` pods.
    - Mission HUD.
    - Co-conspirator “Join Live Run” CTA.
    - Potentially from the dock/focus shelf (e.g. open a Media capsule).

---

## 4. Target Architecture

### 4.1 Media room model

Media rooms are **derived** from existing chat/lobby identifiers so that Rivet remains the source of truth for membership and roles. We’ll introduce a small media model on top:

- Media room identifiers
  - Pods (`/comms`):
    - Chat room: `roomId = "pod:" + podId` (already in use by `useChatRoom`).
    - Media room: `mediaRoomId = "pod:" + podId` (reuse the same identifier for LiveKit room name).
  - Mission chat:
    - Chat room: `roomId = "mission:" + missionId`.
    - Media room: `mediaRoomId = "mission:" + missionId` (for a mission-specific huddle).
  - Mission lobby:
    - Lobby: `lobbyId = "mission-lobby:" + missionId`.
    - Media room: `mediaRoomId = "lobby:" + lobbyId`.
  - Co-conspirator live runs (future):
    - `mediaRoomId = "run:" + sessionId` or `mediaRoomId = "dm:" + sorted(userA,userB)` depending on whether it’s 1:many or 1:1.
- Media configuration and state (conceptual)
  - Extend comms types to carry media-related metadata:
    - Either extend `LobbyState` / introduce `MediaConfig` in `apps/web/src/types/comms.ts`.
    - Or define a dedicated media types file, e.g. `apps/web/src/types/media.ts`.
  - Example conceptual types:

```ts
export type MediaRoomKind = "pod" | "mission" | "lobby" | "run";

export interface MediaRoomConfig {
  id: string;             // LiveKit room name (mediaRoomId)
  kind: MediaRoomKind;
  maxParticipants?: number;
  allowScreenShare?: boolean;
  recordingEnabled?: boolean;
}

export type MediaRole = "host" | "speaker" | "listener";

export interface MediaParticipantState {
  userId: string;
  role: MediaRole;
  isInMediaRoom: boolean;
  isMuted: boolean;
  isCameraOn: boolean;
  isScreenSharing: boolean;
}
```

- Rivet as media coordination layer
  - `LobbyActor` and `UserSessionActor` remain the **truth** for:
    - Who is in a given lobby/mission/pod.
    - Roles (`host`, `member`, `observer`) and “ready” state.
    - Which rooms a user is currently active in (`activeRoomIds`, `activeLobbyId`).
  - Media-specific information can be reflected back into Rivet state gradually:
    - `LobbyState` gains fields like:
      - `mediaEnabled: boolean`.
      - `activeMediaRoomId?: string`.
      - `currentPresenterId?: string`.
      - `roamFocus?: { type: "screen"; ownerId: string; roomId: string } | null`.
    - `UserSessionActorState` can later track `activeMediaRoomIds` if needed.

### 4.2 Backend join/token flow

We will introduce a **token issuance endpoint** for LiveKit, initially implemented inside the Out-of-Scope Next.js app for simplicity, with a clear path to relocating it into the `apps/bff` BFF or a DO-hosted service later.

- Environment & configuration
  - New env vars (referenced but not yet created):
    - `LIVEKIT_API_KEY` – LiveKit API key (server secret).
    - `LIVEKIT_API_SECRET` – LiveKit API secret (server secret).
    - `LIVEKIT_WS_URL` – WebSocket URL for LiveKit Cloud (e.g. `wss://<instance>.livekit.cloud`).
    - `NEXT_PUBLIC_LIVEKIT_WS_URL` – public WS URL exposed to the frontend (same as `LIVEKIT_WS_URL` in Cloud mode).
  - Configuration helper (server + client)
    - `apps/web/src/lib/media/livekitConfig.ts`
      - Server-side helpers to read `LIVEKIT_*` (throw on misconfig).
      - Client-side helper to read `NEXT_PUBLIC_LIVEKIT_WS_URL`.

- Token issuance endpoint (Next.js, initial)
  - Route path:
    - `apps/web/src/app/api/media/join/route.ts`
  - Request shape (MVP):

```ts
// POST /api/media/join
type MediaJoinRequest =
  | { kind: "pod"; podId: string }
  | { kind: "mission"; missionId: string }
  | { kind: "lobby"; lobbyId: string };
```

  - Handler steps:
    1. **Resolve user**
       - Use `getCurrentUser()` for now (same as Rivet handler).
       - Later, replace with real auth (session/cookie/JWT) and/or re-use whatever Out-of-Scope uses once auth lands.
    2. **Derive mediaRoomId + role**
       - Use a shared helper (e.g. `apps/web/src/lib/media/mediaRoom.ts`) to map:
         - `kind: "pod"` → `roomId = "pod:" + podId`.
         - `kind: "mission"` → `roomId = "mission:" + missionId`.
         - `kind: "lobby"` → `roomId = "lobby:" + lobbyId`.
       - Decide media role:
         - Mission lobby host → `role: "host"`.
         - Other lobby members → `role: "speaker"` (MVP).
         - Future: treat some participants as `listener` only.
    3. **Consult Rivet/domain for permissions**
       - For now (MVP): trust that the frontend only calls for valid contexts, but design the endpoint to **optionally**:
         - Call into Rivet (via a server helper) to read `LobbyActorState` or `ChatRoomState` and verify `userId` membership.
         - Or call the `apps/bff` BFF once it exposes a `GET /lobbies/:id` / `GET /pods/:id` membership endpoint.
       - If the user is not a member or lacks permission, return `403`.
    4. **Generate LiveKit token**
       - Use `livekit-server-sdk` in `route.ts` (server-only import).
       - Create an `AccessToken` for `identity = user.id`, `name = user.name`, with grants:
         - `roomJoin: true`.
         - `room: mediaRoomId`.
         - Publisher/subscribe capabilities derived from `MediaRole`.
    5. **Respond to client**

```ts
type MediaJoinResponse = {
  token: string;
  url: string;       // LiveKit WS URL to connect to
  roomName: string;  // roomName/mediaRoomId
  identity: string;  // user.id
  role: MediaRole;
};
```

- Future: move token issuance to BFF/DO
  - Once we have a central auth and membership service in `apps/bff` or `apps/agents-api`:
    - Expose `POST /media/join` from the BFF, secured via first-party auth.
    - Have the Out-of-Scope Next app call it via `src/lib/api.ts` instead of `/api/media/join`.
  - The Next.js `api/media/join` route can:
    - Either become a thin dev-only proxy to the BFF.
    - Or be removed once all clients use the central token endpoint.

### 4.3 Frontend integration & components

We’ll treat LiveKit as an **internal client** beneath a small media helper + hook layer, so that most UI code does not deal with LiveKit primitives directly.

- Client helper
  - `apps/web/src/lib/media/joinMediaRoom.ts`
    - Small wrapper around `fetch("/api/media/join")` returning a typed `MediaJoinResponse`.
  - `apps/web/src/lib/media/livekitClient.ts`
    - Lightweight helper (~adapter) that:
      - Accepts `{ token, url }`.
      - Creates a LiveKit `Room` / `Participant` objects using `livekit-client`.
      - Exposes methods like `connect()`, `disconnect()`, `toggleMicrophone()`, `toggleCamera()`, `toggleScreenShare()`.

- Hook: `useMediaRoom`
  - New hook in `apps/web/src/hooks/useMediaRoom.ts`:
    - Inputs:
      - `kind: MediaRoomKind`.
      - `podId?`, `missionId?`, or `lobbyId?`.
      - `autoJoin?: boolean`.
    - Responsibilities:
      - Call `joinMediaRoom()` when the user clicks “Join” (or when `autoJoin` is true).
      - Use `livekit-client` to connect to the room and manage tracks.
      - Surface state:
        - `isJoining`, `isConnected`, `isReconnecting`, `error`.
        - `participants` (mapped to UI-friendly shape).
        - Local media state (`isMicOn`, `isCameraOn`, `isScreenSharing`).
      - Optionally inform Rivet:
        - On join/leave, call `useUserSession().joinRoom(mediaRoomId)` / `leaveRoom(mediaRoomId)` if we want to track media separately.

- MediaDock component
  - `apps/web/src/components/media/MediaDock.tsx`
    - A small, HUD-style dock for media controls:
      - Shows current status: `Idle`, `Joining…`, `On frequency`, `Reconnecting…`.
      - Controls:
        - Join / Leave.
        - Mic toggle.
        - (Later) Camera toggle.
        - (Later) Screen share toggle.
      - Compact participant strip with avatars and active speaker indicator.
    - Should reuse dock visual tokens from `DockSystem` where possible.

- Larger media surfaces
  - `apps/web/src/components/media/RoomMediaPane.tsx`
    - Expanded view with:
      - Grid of video tiles.
      - Dedicated area for an active screen share.
    - This can be rendered:
      - Inside the `/comms` “Call” tab when the user wants a full call view.
      - As a Dock capsule (e.g. a “Media” capsule) when launched from elsewhere.

- Where media attaches in existing pages
  - `/comms` (`src/app/comms/page.tsx` + `components/comms/CommsDetailPanel.tsx`)
    - For the selected pod:
      - Compute `mediaRoomId` the same way as chat (`"pod:" + pod.id`).
      - Pass media props into `CommsDetailPanel` on the “Call” tab:
        - `mediaRoomKind="pod"`.
        - `mediaKey={pod.id}`.
      - Inside the “Call” tab:
        - Replace the placeholder “Join Frequency” button with `MediaDock` wired to `useMediaRoom({ kind: "pod", podId: pod.id })`.
        - Optionally show a “Expand” button that opens `RoomMediaPane` in a full-height panel.
  - Mission HUD (`src/app/mission/[id]/page.tsx`)
    - Mission huddle:
      - Define `mediaRoomId = "mission:" + missionId` for the mission itself.
      - Expose a MediaDock near the mission footer or in the console for focused sessions.
    - Lobby huddle:
      - Alternatively/also use `mediaRoomId = "lobby:" + lobbyId` (mission lobby).
      - Surface this in the mission console lobby card, e.g. a “Start Lobby Huddle” button that drives `useMediaRoom({ kind: "lobby", lobbyId })`.
    - The mission page already has a strong **agent chat** and lobby UX; media should feel additive, not overwhelming (likely opt-in join).
  - Co-conspirator “Join Live Run”
    - `CoConspiratorDetailPanel` can later call `useMediaRoom({ kind: "run", runId })` and open a Media capsule / pane.

### 4.4 “Roam workspace” behavior

Roam / “follow presenter” behavior should be coordinated via Rivet so that **all clients** (web, desktop, future mobile) can react consistently.

- New focus model in `LobbyActor`
  - Extend `LobbyActorState` (in `src/types/comms.ts`) with:

```ts
export type RoamFocus =
  | { type: "none" }
  | { type: "screen"; ownerId: string; roomId: string }
  | { type: "speaker"; userId: string; roomId: string };

export interface LobbyState {
  // existing fields...
  activeMediaRoomId?: string;
  currentPresenterId?: string;
  roamFocus?: RoamFocus;
}
```

  - Extend `apps/web/src/rivet/registry.ts` lobby actor with actions:
    - `setMediaState({ activeMediaRoomId })`.
    - `setRoamFocus({ roamFocus })`.
  - Emitted events:
    - `mediaStateChanged` – broadcast when `activeMediaRoomId` changes.
    - `focusChanged` – broadcast when `roamFocus` changes.

- Interaction with LiveKit
  - When a user in a mission lobby starts screen sharing:
    - Frontend:
      - `useMediaRoom` starts screen share via LiveKit (`toggleScreenShare(true)`).
      - Calls `useLobby().updateMetadata({ ... })` or a dedicated `setRoamFocus` action with:
        - `{ type: "screen", ownerId: currentUser.id, roomId: mediaRoomId }`.
    - All clients subscribed via `useLobby`:
      - See `roamFocus` update.
      - Highlight the presenter’s tile in `RoomMediaPane`.
      - Optionally trigger a subtle UI hint (“Connor is presenting”).
  - When screen share stops:
    - LiveKit event fires; `useMediaRoom` clears local screen share state.
    - `useLobby().setRoamFocus({ type: "none" })` clears focus so UIs fall back to normal layout.

- Roam across surfaces
  - In mission HUD:
    - The Realm portal minimap or mission console can include a small “Now presenting” indicator based on `roamFocus`.
  - In `/comms`:
    - Pods associated with the active media room can show a “live” badge when `activeMediaRoomId` matches `roomId`.
  - In the dock:
    - A Media capsule can highlight when there is an active presenter in the user’s current lobby.

### 4.5 Error handling, reconnection, and future self-host

- Token and backend errors
  - The `/api/media/join` route should:
    - Return `4xx` on bad input or permission issues (`403` for unauthorized access to a room).
    - Return `5xx` and log details on LiveKit or configuration failures.
  - `joinMediaRoom()` should surface errors to `useMediaRoom` as `error` plus a user-friendly message (“Media unavailable right now”).

- LiveKit connection lifecycle
  - `useMediaRoom` should:
    - Track `connecting`, `connected`, `reconnecting`, `disconnected` from LiveKit.
    - Expose those states to the UI (status chips / subtle banners).
    - On reconnect:
      - Automatically re-join the same `mediaRoomId` using a **fresh token** if the old one expired (requires a “refresh token” path in a later phase).
  - MVP: a simple “Retry” button that calls `/api/media/join` again and reconnects is sufficient.

- Logging & observability
  - Minimal instrumentation for media:
    - Log join/leave events (user id, mediaRoomId, role, success/failure).
    - Log media errors (token failure, connection timeouts, screen share failures).
  - Storage:
    - Initially console logs and dev tooling only.
    - Later, forward to whatever logging/metrics stack is used by Out-of-Scope (and/or the DO stack).

- Future self-host path
  - To move from LiveKit Cloud to self-host on DigitalOcean:
    - Run LiveKit server in DO (Kubernetes or droplet).
    - Update:
      - `LIVEKIT_WS_URL` and `NEXT_PUBLIC_LIVEKIT_WS_URL` to point at the DO-hosted cluster.
      - `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` to match the new deployment.
    - Optionally move the token endpoint to a DO service (e.g. `apps/bff` or `apps/agents-api`).
  - Because all client code goes through:
    - `/api/media/join` (or `api("/media/join")` later).
    - `livekitConfig.ts` for URLs and keys.
    - The UI should not care whether the SFU is Cloud or self-hosted.

---

## 5. Phased Implementation Plan

### Phase 0 – Pre-flight (deps, env, scaffolding)

_Status: Partially implemented – LiveKit deps/env helpers and media types are in place; Supabase auth wiring and identity alignment are still TODO (current media endpoints rely on `getCurrentUser()`)._

- Dependencies
  - Add LiveKit packages to `apps/web/package.json`:
    - `livekit-client` – browser SDK.
    - `@livekit/components-react` – optional React components (can be introduced in later phases).
    - `livekit-server-sdk` – server-side token generation (ensure it is only imported from server files like `route.ts`).
- Auth pre-work (Supabase)
  - Wire Supabase auth as the **single source of truth** for user identity:
    - Add `@supabase/supabase-js` and (optionally) `@supabase/auth-helpers-nextjs` to `apps/web`.
    - Create a small client/helper in `src/lib/supabaseClient.ts` or similar, using credentials already present in `apps/web/.env`.
    - Expose a typed `getSupabaseUser()` helper that returns the authenticated Supabase user (or `null`).
  - Align identity across systems:
    - Treat `SupabaseUser.id` as the canonical `userId` for:
      - Rivet actors (`ChatRoomActor`, `LobbyActor`, `UserSessionActor`).
      - LiveKit `identity` in tokens.
    - Plan to deprecate the mock `getCurrentUser()` helper once Supabase auth is fully wired through the app.
- Config and types
  - Add `apps/web/src/lib/media/livekitConfig.ts` for typed env access.
  - Add `apps/web/src/lib/media/mediaRoom.ts` for mapping mission/pod/lobby → `mediaRoomId`.
  - Add `apps/web/src/types/media.ts` (or extend `src/types/comms.ts`) for `MediaRoomKind`, `MediaRole`, `MediaRoomConfig`, `MediaParticipantState`.
- Docs
  - Update `apps/web/docs/DESIGN_PLAN.md` with a short section referencing this media plan and the new env variables.

### Phase 1 – Backend join endpoint (LiveKit token)

_Status: Implemented in Next.js as `/api/media/join`, with tests; still needs Supabase-based identity and real membership/role enforcement via Rivet/BFF._

- Implement `POST /api/media/join`
  - File: `apps/web/src/app/api/media/join/route.ts`.
  - Resolve identity from Supabase:
    - On the server, use Supabase auth helpers (or a thin wrapper) to read the current Supabase session and user.
    - Use `SupabaseUser.id` as the `identity` passed to LiveKit and as the `userId` for permission checks.
    - Until Supabase is fully wired, you may temporarily fall back to `getCurrentUser()` but aim to remove this shim.
  - Use `livekitConfig.ts` and `livekit-server-sdk` to create tokens.
  - For now, keep membership checks minimal but structure the code so that:
    - `validateMediaJoinRequest()` can later call Rivet or the BFF to enforce membership/roles.
- Shared helpers
  - File: `apps/web/src/lib/media/joinMediaRoom.ts`.
    - POSTs to `/api/media/join`, returns `MediaJoinResponse`.
- Tests
  - Add a Vitest suite under `apps/web/src/test/media-api.test.ts` that:
    - Mocks env vars and LiveKit token creation.
    - Exercises happy path + simple error cases (missing kind, bad ids).

### Phase 2 – Client bootstrap (audio-only MediaDock)

_Status: Implemented and extended – `useMediaRoom`, `MediaDock`, and adapter helpers support audio, camera, and screen-share toggles, plus basic error/retry behavior._

- Hook: `useMediaRoom`
  - File: `apps/web/src/hooks/useMediaRoom.ts`.
  - Responsibilities:
    - Manage join/leave via `joinMediaRoom()` and `livekit-client`.
    - Track connection status, participants, and local mic state.
  - Optional: integrate with `useUserSession` to mark media activity in `UserSessionActor`.
- Component: `MediaDock`
  - File: `apps/web/src/components/media/MediaDock.tsx`.
  - Minimal implementation:
    - Join/Leave button.
    - Mic toggle.
    - Compact avatar strip (names/initials + active/inactive state).
  - Style to match DockSystem (glass, cyan neon accents).
- Tests
  - `apps/web/src/test/useMediaRoom.test.tsx`:
    - Mock LiveKit client and assert join/leave/toggle behavior.

### Phase 3 – `/comms` integration

_Status: Implemented for pods – `/comms` wires the selected pod into media via `CommsDetailPanel`; in-call badges in `ConduitMap`/`CommsPeopleRail` remain TODO._

- Wire pods to media
  - `apps/web/src/app/comms/page.tsx`
    - Derive `mediaRoomId = "pod:" + selectedPod.id` whenever a pod is selected.
    - Pass media props (e.g. `mediaRoomKind="pod"`, `mediaKey=selectedPod.id`) down to `CommsDetailPanel`.
  - `apps/web/src/components/comms/CommsDetailPanel.tsx`
    - In the “Call” tab:
      - Replace the placeholder UI with a `MediaDock` instance.
      - Optionally include a “Expand” button to open a `RoomMediaPane` with more detailed call view.
- Indicate “in-call” status
  - `ConduitMap` / `CommsPeopleRail`:
    - Optionally show a subtle badge when `useMediaRoom` reports connected state for the selected pod.
    - This can be deferred to later phases if desired.

### Phase 4 – Video + screen share + roam

_Status: Partially implemented – `RoomMediaPane` and Rivet `roamFocus` plumbing exist, and the mission HUD shows a “Now presenting” banner; LiveKit track rendering and roam-focus glue from media events are still missing._

- Extend `useMediaRoom` & `MediaDock`
  - Support:
    - Camera on/off.
    - Screen share start/stop (with appropriate browser permission handling).
    - Participant video tiles (either via `@livekit/components-react` or custom).
- Introduce `RoomMediaPane`
  - File: `apps/web/src/components/media/RoomMediaPane.tsx`.
  - Responsibilities:
    - Show a grid of participant video tiles.
    - Highlight the active speaker.
    - Dedicated area for active screen share.
  - Integrations:
    - `/comms` Call tab.
    - Optional dock capsule.
- Roam focus via Rivet
  - Extend `LobbyState` and `lobby` actor in:
    - `apps/web/src/types/comms.ts`.
    - `apps/web/src/rivet/registry.ts`.
  - Extend `apps/web/src/hooks/useLobby.ts` to surface `roamFocus` and `activeMediaRoomId`.
  - Mission HUD:
    - Hook into `roamFocus` to display “Now presenting” and highlight the right media pane.

### Phase 5 – Hardening, reconnection, and self-host notes

_Status: Partially implemented – manual retry paths and high-level docs exist; token refresh/auto-reconnect, logging/metrics, detailed self-host runbook, and BFF migration remain open._

- Error handling & reconnection
  - Improve `useMediaRoom` to:
    - Handle token expiration by calling `/api/media/join` again when LiveKit emits appropriate events.
    - Expose detailed error codes/states to UI (e.g. permission denied vs. network issue).
  - Add UI polish:
    - “Reconnecting…” banners.
    - Friendly messages when media is unavailable.
- Observability & metrics
  - Add minimal logging around:
    - Media join/leave events.
    - Screen share start/stop.
    - Connection failures.
  - Document where these logs go (console vs. DO logging stack) and how to inspect them locally.
- Self-host migration notes
  - Document (in `docs/` or infra notes) how to:
    - Deploy LiveKit on DigitalOcean.
    - Rotate `LIVEKIT_*` env vars for Out-of-Scope and/or `apps/bff`.
    - Move the token endpoint from Next.js to BFF/DO if desired.

---

## 6. Open Questions & Risks

### 6.1 Resolved decisions (from product)

- Auth and identity
  - Supabase is the **source of truth** for user identity; Supabase credentials already live in `apps/web/.env`.
  - `SupabaseUser.id` is the canonical `userId` used by:
    - Rivet actors and hooks (`useChatRoom`, `useLobby`, `useUserSession`).
    - LiveKit `identity` in access tokens.
  - Any LiveKit- or Rivet-specific profile data (display names, avatars, media preferences) can live in the `apps/bff` Prisma schema:
    - Extend `apps/bff/prisma/schema.prisma` with user/media tables or columns.
    - Expose BFF endpoints in `apps/bff` for storing/fetching this data (e.g. media preferences, default device state).

- Room ownership & permissions
  - Every user can have their own pod/lobby/media rooms (ephemeral is fine) — similar to Roam-style personal workspaces.
  - Syndicates and co-conspirators can also have pods/lobbies/media rooms; missions can be multi-user and have associated media rooms.
  - Some room types may support listener-only joins with explicit “promote to speaker” mechanics:
    - Friends/syndicate pods: everyone can speak by default.
    - Other room types can default to `listener` and require elevation.
  - Enforcement will be a combination of:
    - Rivet actors (room-type metadata and `mediaConfig`/roles).
    - BFF logic in `apps/bff` (auth-aware checks against Prisma-backed membership/role data).

- Mission vs. lobby media rooms
  - Mission focus and mission lobby huddles will use **separate** media rooms:
    - Mission huddle: `mediaRoomId = "mission:" + missionId`.
    - Mission lobby huddle: `mediaRoomId = "lobby:mission-lobby:" + missionId`.
  - UX can choose which one to surface by default in the HUD, but the model supports both.

- UX defaults
  - Auto-join:
    - Missions should only spin up/join media once the mission becomes multi-user (e.g. you invite someone or join an existing mission) — not on every solo mission.
    - Pods/syndicates can expose explicit “Join”/“Start huddle” controls rather than auto-join.
  - Device defaults:
    - Default to **camera off, mic on**, with users able to configure their own preferences (persisted via BFF/Prisma later).
  - Visual prominence:
    - Start with relatively subtle media controls (e.g. MediaDock in the Call tab / dock capsule), not full-screen takeovers; we can iterate visually later.

- Scalability assumptions
  - Aim for a simple POC first:
    - Max ~50 participants per room is acceptable for now.
    - No special room-sharding or reuse strategies are required yet; we can revisit if/when limits from LiveKit Cloud or DO hosting become relevant.

### 6.2 Remaining open questions

- Room lifetime & persistence
  - Should LiveKit rooms be created on-demand per join request and left to auto-expire, or should we explicitly manage room lifecycles from the backend?
  - Do we need any recording or history of media sessions (for now likely “no”, but worth noting)?
- Detailed permission modeling
  - Exact mapping of room types (personal pod vs. syndicate vs. mission vs. live run) to default `MediaRole` and listener/speaker behavior.
  - Where to draw the boundary between:
    - Rivet actor-level configuration (`mediaEnabled`, `mediaConfig`), and
    - BFF-level policy (e.g. membership checks against Prisma tables).
- Operational limits
  - Any future constraints from LiveKit Cloud pricing/quotas or DO capacity that might influence:
    - Whether we re-use mission rooms vs. many small ad-hoc rooms.
    - Whether we need per-room participant caps lower than the 50-person POC target.

---

## 7. Task Breakdown / Handoff Checklist

This checklist aligns with the phases above and is intended for PR-sized implementation steps.

### PR 0 – Supabase auth & identity alignment

- [ ] Add a Supabase client/helper in `src/lib/supabaseClient.ts` (or similar), configured from existing env vars in `apps/web/.env`.
- [ ] Expose a typed `getSupabaseUser()` helper and start using it in server-side contexts (including the Rivet proxy route).
- [ ] Update `/api/media/join` to resolve identity via Supabase instead of `getCurrentUser()`, treating `SupabaseUser.id` as the canonical `userId` for LiveKit tokens and Rivet membership checks.
- [ ] Update docs (this plan and `apps/web/docs/DESIGN_PLAN.md`) once Supabase-backed identity is live, deprecating the mock `getCurrentUser()` helper.

### PR 1 – LiveKit deps, env, and config

- [x] Add LiveKit client/server dependencies to `apps/web/package.json`.
- [x] Create `src/lib/media/livekitConfig.ts` and `src/lib/media/mediaRoom.ts`.
- [x] Add `src/types/media.ts` (or extend `src/types/comms.ts`) with media-specific types.
- [x] Document `LIVEKIT_*` env vars in `apps/web/docs/DESIGN_PLAN.md`.

### PR 2 – `/api/media/join` token endpoint

- [x] Implement `src/app/api/media/join/route.ts` using `livekit-server-sdk`.
- [x] Implement `src/lib/media/joinMediaRoom.ts` client helper.
- [x] Add tests in `src/test/media-api.test.ts` for success and error paths (happy path, invalid payload, and missing env).
- [ ] Document how to configure LiveKit Cloud for local dev (beyond the brief notes currently in `DESIGN_PLAN.md`).

### PR 3 – `useMediaRoom` hook + basic MediaDock (audio)

- [x] Implement `src/hooks/useMediaRoom.ts` (join/leave, connection state, mic/camera/screen share toggles).
- [x] Implement `src/components/media/MediaDock.tsx` (compact dock UI with status + controls).
- [ ] (Optional) Integrate `useUserSession` to reflect media activity in `UserSessionActor`.
- [x] Add tests in `src/test/useMediaRoom.test.tsx`.

### PR 4 – `/comms` integration

- [x] Update `src/app/comms/page.tsx` to compute `mediaRoomId` for the selected pod and pass media props into `CommsDetailPanel`.
- [x] Update `src/components/comms/CommsDetailPanel.tsx` “Call” tab to render `MediaDock` and an “Expand” control that opens `RoomMediaPane`.
- [ ] (Optional) Add “in-call” states/badges in `ConduitMap` / `CommsPeopleRail`.

### PR 5 – Mission/lobby integration + screen share + roam

- [ ] Wire mission huddles to `mediaRoomId = "mission:" + missionId` and mission lobby huddles to `mediaRoomId = "lobby:mission-lobby:" + missionId`, with clear HUD affordances for each and a MediaDock entrypoint in the mission console.
- [ ] Add a MediaDock entrypoint to the mission HUD (e.g. mission footer or console) and/or mission lobby panel.
- [x] Implement `RoomMediaPane` for richer video/screen share view (currently with placeholder LiveKit track rendering).
- [x] Extend `LobbyState` and `lobby` actor in `src/types/comms.ts` and `src/rivet/registry.ts` with `activeMediaRoomId`, `currentPresenterId`, `roamFocus`, and actions for `setMediaState` / `setRoamFocus`.
- [x] Extend `src/hooks/useLobby.ts` to expose new media-related state and events.
- [x] Integrate `roamFocus` into mission HUD (e.g. “Now presenting” banner); 
- [ ] (Optional) Use `roamFocus` in additional `/comms` UI affordances (e.g. badges on pods with an active presenter).
- [ ] Wire `useMediaRoom`’s `onRoamFocusChange` into `useLobby().setRoamFocus` in mission and lobby contexts so that screen-share start/stop automatically updates roam focus.
- [ ] Replace `RoomMediaPane` placeholders with real LiveKit track rendering via the `livekitClient` adapter, keeping the adapter boundary clean.

### PR 6 – Hardening, reconnection, and self-host docs

- [x] Add explicit retry handling to `useMediaRoom` / `MediaDock` (manual “Retry” action when status is `error`).
- [ ] Implement token refresh and LiveKit event–driven automatic reconnection behavior in `useMediaRoom`.
- [ ] Add simple logging for media join/leave and screen share events.
- [ ] Write a short doc (or README section) describing how to:
  - [ ] Run against LiveKit Cloud locally (step-by-step, including env setup and console usage).
  - [ ] Switch to a self-hosted LiveKit deployment on DigitalOcean.
- [ ] Revisit permission checks in `/api/media/join` to use real auth and/or BFF/Rivet membership once available.

### PR 7 – BFF integration & media persistence (later)

- [ ] Move LiveKit token issuance to the `apps/bff` BFF (e.g. `POST /media/join`), with the Next.js route acting as a thin dev proxy or being removed once clients migrate.
- [ ] Extend `apps/bff/prisma/schema.prisma` with media-related tables/columns for membership, preferences (e.g. default devices, auto-join flags), and call events as needed.
- [ ] Expose BFF endpoints for reading/updating media preferences and (optionally) emitting media events.
- [ ] Update Out-of-Scope frontend helpers to call the BFF via `src/lib/api.ts` instead of hitting `/api/media/join` directly.
- [ ] Hook any structured media logs/metrics into the same observability stack used by the BFF/backend services.
