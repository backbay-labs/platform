# Rivet Comms & Lobbies – Out-of-Scope Plan

This doc designs how the Out-of-Scope app will use **Rivet** for real-time comms: 1:1 + small-group chat, mission/lobby coordination, and lightweight presence. It assumes familiarity with the Rivet docs and focuses on how to wire it into this specific repo.

---

## 1. Overview

We want Out-of-Scope to feel like a **live comms console**, not a static dashboard:

- DM-style chat between two people (“co‑conspirators”).
- Small-group channels and **pods** tied to missions, syndicates, or realms.
- Mission/lobby surfaces where participants can gather, ready up, and run sessions together.

Rivet gives us:

- Long-lived **actors** for chat rooms, lobbies, and user sessions.
- A **Next.js-compatible** runtime (`@rivetkit/next-js`) with HTTP/WebSocket transport.
- A **React client hook** (`useActor`) that fits the current app model.

This plan:

- Describes the current partial Rivet wiring in `apps/web`.
- Defines a target actor model (`ChatRoomActor`, `LobbyActor`, `UserSessionActor`) and how they relate.
- Outlines the network/auth boundary between Next.js and Rivet.
- Proposes frontend hooks and integration points for comms UI.
- Breaks work into phases that an executor (agent or human) can implement.
- Pairs with `media-livekit-plan.md`, which covers LiveKit-based voice/video/screen share and how media rooms layer on top of these comms primitives.

---

## 2. Current State of Rivet + Comms in Out-of-Scope

### 2.1 Rivet dependencies and server wiring

- Dependencies (already present)  
  - `apps/web/package.json`
    - `"@rivetkit/next-js": "^2.0.24"`
    - `"rivetkit": "^2.0.24"`
- Registry and actors  
  - `apps/web/src/rivet/registry.ts`
    - Uses `setup` from `rivetkit` to register three actors:
      - `commsChannel`
        - State: `messages: Message[]`, `participants: RealmParticipant[]`.
        - Actions:
          - `join({ userId })` / `leave({ userId })`  
            - Track `RealmParticipant` entries and broadcast `presenceUpdated`.
          - `sendMessage({ channelId, userId, text })`  
            - Appends a `Message` with `id`, `channelId`, `userId`, `text`, `createdAt`.
            - Broadcasts `message` with the new message.
      - `missionSession`
        - State: mission/session metadata (`missionId`, `userId`, `status`, `currentStepId`, `steps`, timestamps).
        - Actions:
          - `start({ missionId, userId, steps })` → initializes mission steps and broadcasts `missionUpdated`.
          - `advanceStep()` → marks current step done, advances to next, or completes mission; broadcasts `missionUpdated`.
          - `pause()` / `resume()` → toggles `status` and broadcasts `missionUpdated`.
      - `realm`
        - State: realm metadata (`realmId`, `name`, `participants`, `pinnedMissionIds`).
        - Actions:
          - `init({ realmId, name })` → set base realm metadata; broadcasts `realmUpdated`.
          - `join({ userId })` / `leave({ userId })` → manage `participants`, broadcast `realmUpdated`.
          - `pinMission({ missionId })` / `unpinMission({ missionId })` → manage `pinnedMissionIds`, broadcast `realmUpdated`.
    - Types defined locally in this file:
      - `Message`, `RealmParticipant`, `MissionStep`.
    - All actors are currently defined with loose `any` state/action types; integration with Rivet’s typed `ActorDefinition` helpers is not yet complete.
- Client bridge  
  - `apps/web/src/lib/rivetClient.ts`
    - `"use client";`
    - Uses `createRivetKit<Registry>` from `@rivetkit/next-js/client`.
    - Endpoint: `const endpoint = process.env.NEXT_PUBLIC_RIVET_ENDPOINT ?? "/api/rivet";`
    - Exposes `const { useActor } = createRivetKit<Registry>(endpoint);`
    - This is the single entry-point React code should use to talk to Rivet.
- Next.js API route  
  - `apps/web/src/app/api/rivet/[...all]/route.ts`
    - Uses `toNextHandler(registry)` from `@rivetkit/next-js`.
    - Exports `GET`, `POST`, `PUT`, `PATCH`, `HEAD`, `OPTIONS` handlers all bound to the Rivet handler.
    - Sets `export const maxDuration = 300;` for long-lived requests.
    - This route is the HTTP/WebSocket gateway for all Rivet actor traffic at `/api/rivet`.
- Persistence / infra (current assumption)
  - No explicit persistence configuration is wired in this repo; we assume Rivet state is **in memory per Next.js server instance** for now.
  - No dedicated “Rivet engine” container or external orchestration is defined; Rivet runs **in-process inside the Next app** via the route handler.

### 2.2 Frontend hooks around Rivet

- Hooks (client-side)  
  - `apps/web/src/hooks/useCommsChannel.ts`
    - Wraps `useActor` for the `commsChannel` actor:
      - Key: `{ name: "commsChannel", key: ["channel", channelId] }`.
      - Local React state:
        - `messages: Message[]`
        - `participants: RealmParticipant[]`
      - Subscriptions:
        - `actor.useEvent("message", (newMessage) => setMessages([...prev, newMessage]))`
        - `actor.useEvent("presenceUpdated", (participants) => setParticipants(participants))`
      - Lifecycle:
        - `useEffect` calls `actor.connection?.join({ userId })` on mount and `leave({ userId })` on unmount.
      - Mutations:
        - `sendMessage(text)` → `actor.connection?.sendMessage({ channelId, userId, text })`.
  - `apps/web/src/hooks/useMissionSession.ts`
    - Wraps `useActor` for `missionSession`:
      - Key: `{ name: "missionSession", key: [userId, missionId] }`.
      - Local state `missionState` mirrors the actor’s mission session state.
      - Subscribes to `missionUpdated` events.
      - Exposes mutations: `start(steps)`, `advanceStep()`, `pause()`, `resume()`.
  - `apps/web/src/hooks/useRealm.ts`
    - Wraps `useActor` for `realm`:
      - Key: `{ name: "realm", key: [realmId] }`.
      - Local state `realmState` mirrors the actor’s realm state.
      - Subscribes to `realmUpdated` events.
      - Exposes mutations: `init(name)`, `join()`, `leave()`, `pinMission(missionId)`, `unpinMission(missionId)`.
- Usage (today)
  - `rg` shows these hooks are **not used** anywhere else in `apps/web/src/**`.
  - They effectively act as **experimental / scaffolding hooks** for Rivet, not yet wired into visible UI.

### 2.3 Comms/chat UI and related surfaces

- Comms page (visual comms console)  
  - `apps/web/src/app/comms/page.tsx`
    - Client component using `@oos/ui` sidebar and a three-pane layout:
      - Left: `CommsPeopleRail` (people + circles).
      - Center: `ConduitMap` (pods visualized on a map).
      - Right: `CommsDetailPanel` (chat/call/board detail).
    - Data imported from static fixtures:
      - `circles`, `messages`, `people`, `pods` from `@/components/comms/data`.
    - No Rivet integration; all comms are mock data and purely client-side.
- Comms components  
  - `apps/web/src/components/comms/CommsDetailPanel.tsx`
    - Accepts `pod`, `people`, `messages` props.
    - Offers tabs: `"chat" | "call" | "board"`.
    - Chat tab:
      - Filters static `messages` by `podId`.
      - Renders author, timestamp, text, etc.
      - No send composer yet; footer actions are currently decorative (“Summon Glyph”, “Leak Filter”, “Attach Mission”).
    - Call/Board tabs are placeholders with static content.
  - `apps/web/src/components/comms/data.ts` / `types.ts`
    - Define static types and data for `Person`, `Pod`, `Message`, `Circle`.
    - `Message` here is **distinct** from the Rivet `Message` type in the registry.
- Mission experience (agent chat input)  
  - `apps/web/src/app/mission/[id]/page.tsx`
    - Includes an “Agent chat input” form that calls `onAgentMessage(text)` when submitted.
    - Currently this is **local mission UX only**; it does not route through Rivet or a real chat backend.
    - This input is a good candidate to become a **mission-associated chat channel** backed by `ChatRoomActor`.
- Social surfaces (co-conspirators / syndicates)  
  - Various pages (`/co-conspirators`, `/syndicates`, `/connections`) model people and groups (`Person`, `Syndicate`, etc.) with static or in-memory data.
  - There are hints of a `CURRENT_USER_ID` constant in `syndicates` pages used for membership operations, but no formal auth or user profile system.

### 2.4 Gaps and pain points

- Rivet is partially integrated but **unused by the UI**:
  - Actors exist for comms, mission session, and realms, plus a Next.js API route and client hook.
  - No page uses `useCommsChannel`, `useMissionSession`, or `useRealm`.
- Comms UI is **purely static**:
  - Chat, presence, and pods on `/comms` do not reflect live state.
  - Mission agent chat is local-only and not tied to any broader comms system.
- Identity is **hand-wavy**:
  - `userId` is passed as a parameter to actor actions but not derived from an auth system.
  - Multiple user surfaces (co-conspirators, syndicates, pods) do not share a single user model.
- Actor definitions are **loosely typed**:
  - `state` and `actions` use `any` in the registry.
  - There’s no central set of TS types that connect the Rivet actors with comms UI types.
- Persistence and scaling are **not yet considered**:
  - State is in-memory; multi-instance behaviour, restarts, and history retention are undefined.

---

## 3. Requirements

### 3.1 Chat (DM and group)

- Channels & association
  - Support **direct messages (DMs)** between two users.
  - Support **small-group channels/pods** associated with:
    - A syndicate or “pod”.
    - A specific mission or lobby.
    - Optionally a realm (e.g., Outora, Astren, Lunara).
  - A chat room must be addressable via a **stable room ID**, derived from:
    - `dm:{sortedUserIdA}:{sortedUserIdB}` for DMs.
    - `pod:{podId}` for pod channels.
    - `mission:{missionId}` or `lobby:{lobbyId}` for mission/lobby chats.
- Core chat capabilities
  - Join an existing room or create one on demand.
  - Send text messages to all participants in the room.
  - Receive messages in real-time via Rivet events.
  - Load **ordered history** when entering a room:
    - At least an in-memory backlog while the server is running.
    - Future-friendly design for persistence (DB or external store).
- Message semantics
  - Messages are **totally ordered** within a room.
  - Messages show:
    - Author identity (name/avatar).
    - Timestamp (relative or absolute).
    - Content text.
  - Optimistic UX:
    - The sending user sees their own message immediately (pending).
    - When the server confirms the message, the client reconciles (e.g., mark as `sent` or update `id`).
  - Basic moderation hooks (for later):
    - Ability to flag messages as edited or deleted.

### 3.2 Lobbies (mission / realm / session)

- Lobby lifecycle
  - Create a lobby with metadata:
    - `name` (e.g., “Outora Deep Dive”).
    - `type` (e.g., `"mission" | "syndicate" | "realm" | "adhoc"`).
    - Optional association: `missionId`, `realmId`, `syndicateId`.
  - Join / leave:
    - Users can join or leave a lobby at will.
    - Lobby tracks membership over time.
  - Status / phase:
    - `status: "open" | "in_progress" | "completed" | "archived"`.
    - Ready state gating before moving to `"in_progress"`.
- Membership & roles
  - Track participants with:
    - `userId`, `role` (`host`, `member`, `observer`).
    - `ready` status for each member.
    - `joinedAt`, optional `lastActiveAt`.
  - Operations:
    - Mark self as ready / not ready.
    - Host can start session when quorum/ready rules pass.
    - Optional: host can kick/remove members (future).

### 3.3 Messaging UX (presence, typing, resilience)

- Presence
  - Indicate whether participants are “online” in a given room or lobby.
  - Show a coarse presence state:
    - `online` (connected and recently active).
    - `idle` (connected but quiet).
    - `offline` (not connected / long inactive).
  - Map this presence into existing visual language:
    - For example, reuse `PresenceState = "online" | "lurking" | "shielded"` from `components/comms/types.ts` where appropriate.
- Typing / activity indicators (nice-to-have)
  - Show “X is typing…” for a room.
  - Use short-lived `typing` events tied to a user and room.
- Resilience & UX
  - Handle reconnection gracefully:
    - On reconnect, **re-subscribe** to relevant actors.
    - Re-run `join` actions if needed.
  - Error handling:
    - Surface clear UI states for “connecting…”, “disconnected”, and “failed to send”.
    - Provide a retry path for failed messages.

### 3.4 Extensibility

- Message payloads
  - Support attaching **structured payloads** to messages over time:
    - Links / URLs with metadata.
    - Tasks / checklists.
    - Mission attachments (session IDs, mission IDs).
    - File attachments (placeholder for future).
  - Model this as:
    - A `payload` object with `type` discriminant and type-specific fields.
- Lobby & comms evolution
  - Ability to add new lobby types (`study group`, `office hours`, `broadcast`) without reworking the core actors.
  - Ability to plug in other clients (desktop app, browser extension, mobile) that connect to the same Rivet actors via a shared endpoint and identity model.

---

## 4. Target Architecture

### 4.1 Actor model and state

We’ll standardize actor design around three main actors (plus keep or adapt the existing `missionSession`/`realm` actors as domain helpers).

#### 4.1.1 Common types

These are conceptual TS types; actual definitions will live alongside the registry and/or in shared `types` modules.

```ts
// Chat and presence
export type RoomKind = "dm" | "group" | "pod" | "mission" | "lobby";

export interface ChatMessagePayloadBase {
  type: "text" | "link" | "task" | "attachment" | "system";
}

export interface TextPayload extends ChatMessagePayloadBase {
  type: "text";
  text: string;
}

// Future payloads (examples)
export interface LinkPayload extends ChatMessagePayloadBase {
  type: "link";
  url: string;
  title?: string;
}

export type ChatMessagePayload = TextPayload | LinkPayload; // | ...others later

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  payload: ChatMessagePayload;
  createdAt: number;
  editedAt?: number;
  deletedAt?: number;
  // For optimistic UX
  clientId?: string;
}

export type PresenceState = "online" | "idle" | "offline";

export interface ChatParticipant {
  userId: string;
  presence: PresenceState;
  joinedAt: number;
  lastSeenAt: number;
}

export interface TypingState {
  userId: string;
  lastStartedAt: number;
}

// Lobbies
export type LobbyStatus = "open" | "in_progress" | "completed" | "archived";
export type LobbyType = "mission" | "syndicate" | "realm" | "adhoc";

export interface LobbyMember {
  userId: string;
  role: "host" | "member" | "observer";
  ready: boolean;
  joinedAt: number;
  lastActiveAt?: number;
}

export interface LobbyState {
  id: string;
  name: string;
  type: LobbyType;
  status: LobbyStatus;
  hostId: string;
  missionId?: string;
  realmId?: string;
  syndicateId?: string;
  members: LobbyMember[];
  createdAt: number;
  updatedAt: number;
}

// User sessions
export type UserPresence = "online" | "away" | "offline";

export interface UserSessionState {
  userId: string;
  presence: UserPresence;
  connectedAt: number;
  lastSeenAt: number;
  activeRoomIds: string[];
  activeLobbyId?: string;
  activeRealmId?: string;
}
```

These types intentionally overlap with existing domain types:

- `Realm` / `Mission` types in `src/types/missions.ts`.
- `Person`, `PresenceState` in `src/components/comms/types.ts`.

When implementing, we should **reuse and extend** those types where possible instead of duplicating them.

#### 4.1.2 `ChatRoomActor`

Represents a single chat room (DM, group, pod, mission, or lobby).

- State shape

```ts
export interface ChatRoomState {
  roomId: string;
  kind: RoomKind;
  title?: string;
  description?: string;
  participants: ChatParticipant[];
  messages: ChatMessage[];
  typing: TypingState[];
}
```

- Public actions
  - `init({ roomId, kind, title?, description? })`
    - Initialize a room with metadata; idempotent if already initialized.
  - `join({ userId })`
    - Add or update a `ChatParticipant` with `presence: "online"`, `joinedAt`, `lastSeenAt`.
    - Ensure the user is tracked in the participants list.
  - `leave({ userId })`
    - Mark the participant as offline or remove them (configurable).
  - `sendMessage({ userId, clientId?, payload })`
    - Create a new `ChatMessage` (server-generated `id`, `createdAt`).
    - Optionally use `clientId` to reconcile optimistic messages.
  - `editMessage({ messageId, userId, payload })`
    - Update message payload if `userId` is the sender (or has permission).
  - `deleteMessage({ messageId, userId })`
    - Soft-delete (set `deletedAt`), broadcast update.
  - `loadHistory({ limit, before? })`
    - Return a slice of `messages` for pagination. (In an in-memory implementation, this is simple; for persistence, it becomes a DB query.)
  - `setTyping({ userId, isTyping })`
    - Add/update/remove `TypingState` entries based on `isTyping`.

- Events
  - `roomUpdated` – broadcast when metadata or participants change.
  - `messageCreated` – broadcast when a new message is added.
  - `messageUpdated` – broadcast on edits or deletes.
  - `historyLoaded` – one-shot event with a page of messages.
  - `typingUpdated` – broadcast when typing state changes.

- Keying strategy
  - Actor name: `"chatRoom"`.
  - Key: `[roomId]` where `roomId` is a normalized string:
    - DMs: `dm:<sortedUserIdA>:<sortedUserIdB>`.
    - Pods: `pod:<podId>`.
    - Missions: `mission:<missionId>`.
    - Lobbies: `lobby:<lobbyId>`.
  - This replaces / supersedes the current `commsChannel` actor, but we can migrate from `name: "commsChannel"` to `"chatRoom"` gradually if needed.

#### 4.1.3 `LobbyActor`

Represents a mission/session lobby with membership and ready state.

- State shape

```ts
export interface LobbyActorState extends LobbyState {
  // `LobbyState` already holds core fields.
}
```

- Public actions
  - `init({ id, name, type, hostId, missionId?, realmId?, syndicateId? })`
    - Initialize the lobby metadata and set `status: "open"`.
  - `join({ userId, role? })`
    - Add or update a member.
    - Default `role` to `"member"` if not specified.
  - `leave({ userId })`
    - Remove a member from `members`.
  - `setReady({ userId, ready })`
    - Update the specific member’s `ready` flag.
  - `setStatus({ status })`
    - Transition between `"open"`, `"in_progress"`, `"completed"`, `"archived"`.
    - Optionally enforce that moving to `"in_progress"` requires all members to be `ready`.
  - `updateMetadata({ name?, missionId?, realmId?, syndicateId? })`
    - Update lobby descriptive fields.

- Events
  - `lobbyUpdated` – full state snapshot when anything changes.
  - `memberJoined` – when a new member joins.
  - `memberLeft` – when a member leaves.
  - `readyStateChanged` – when any member’s `ready` flag changes.
  - `statusChanged` – when the lobby status changes.

- Keying strategy
  - Actor name: `"lobby"`.
  - Key: `[lobbyId]`.
  - Relationship to `ChatRoomActor`:
    - For each lobby, we can derive a chat room ID `roomId = "lobby:" + lobbyId` and use `ChatRoomActor` for its chat.

#### 4.1.4 `UserSessionActor`

Tracks per-user presence and currently active rooms/lobbies.

- State shape

```ts
export interface UserSessionActorState extends UserSessionState {}
```

- Public actions
  - `connect({ userId })`
    - Set `presence: "online"`, `connectedAt`, `lastSeenAt`.
  - `disconnect()`
    - Set `presence: "offline"`, clear `activeRoomIds`, `activeLobbyId`.
  - `setPresence({ presence })`
    - Update presence (`"online" | "away" | "offline"`).
  - `joinRoom({ roomId })` / `leaveRoom({ roomId })`
    - Maintain `activeRoomIds`.
  - `setActiveLobby({ lobbyId })`
    - Track which lobby the user is focused on.
  - `setActiveRealm({ realmId })`
    - Helpful for realm-based views.

- Events
  - `sessionUpdated` – broadcast on any state change.
  - `presenceChanged` – broadcast when presence transitions.

- Keying strategy
  - Actor name: `"userSession"`.
  - Key: `[userId]`.

#### 4.1.5 Relationship to existing `missionSession` and `realm` actors

- `missionSession`
  - Remains a **per-user mission progress tracker** (mission phases, steps, paused/resumed state).
  - Can be associated with:
    - A lobby (`lobbyId`) if the mission is run as a group.
    - A chat room (`roomId = "mission:" + missionId`) for mission-specific chat.
  - Future extension: broadcast mission events into chat (`system` messages).
- `realm`
  - Remains a **realm-level context** (name, participants, pinned missions).
  - Can integrate with `UserSessionActor` and `LobbyActor`:
    - Realm membership events update `UserSessionActor.activeRealmId`.
    - Lobbies can be realm-scoped (`realmId`).

---

### 4.2 Network & integration layer

#### 4.2.1 Where Rivet runs

- Rivet currently runs **inside the Out-of-Scope Next.js app**:
  - Actors are registered in `src/rivet/registry.ts`.
  - The `@rivetkit/next-js` `toNextHandler` wraps the registry under `/api/rivet/[...all]`.
  - The React client uses `createRivetKit<Registry>(endpoint)` where `endpoint` defaults to `/api/rivet`.
- For now, we assume:
  - Dev and small-scale deployment run Rivet **in-process** with ephemeral memory.
  - Future scale-out may move the actors into a dedicated service (e.g., a standalone Node process or serverless function), but this is out of scope for first implementation.

#### 4.2.2 Client connection pattern

- Browser → Next.js `/api/rivet` (HTTP/WebSocket) → Rivet actors.
- `useActor` from `src/lib/rivetClient.ts` is the single client API:
  - For each actor, the app calls:

    ```ts
    const actor = useActor({
      name: "chatRoom",          // or "lobby", "userSession", "missionSession", "realm"
      key: [roomIdOrLobbyId],    // stable key chosen by the caller
    });
    ```

  - `actor` exposes:
    - `connection` with methods that mirror actor actions (e.g., `sendMessage`, `join`, `leave`).
    - `useEvent(eventName, handler)` to subscribe to events from the actor.

#### 4.2.3 Auth & identity mapping

**Current reality**:

- Out-of-Scope does **not** have a full auth system (no NextAuth/Auth0 wiring in this app).
- Several surfaces hard-code a conceptual current user (e.g., `'solo-user'`, `CURRENT_USER_ID`).
- Rivet actors expect `userId` strings; the frontend currently passes them manually.

**Target approach**:

- Introduce a **central user identity helper**:
  - `apps/web/src/lib/currentUser.ts` (or similar)
    - For now: returns a stable mock user object (e.g., `id: "local-connor"`).
    - Later: integrates with real auth (cookies/JWT shared with other services).
- In the **Rivet route handler**, add an identity resolution layer:
  - Wrap `toNextHandler(registry)` with logic that:
    - Reads cookies/headers from `NextRequest`.
    - Resolves a `userId` (mock for now, real later).
    - Provides `userId` via Rivet’s context (exact API depends on Rivet docs).
  - Actor actions should prefer context-derived `userId` while still optionally accepting an explicit `userId` for development.
- In client-side hooks:
  - Use `currentUser.id` instead of hard-coded strings.
  - Pass `userId` both:
    - In action payloads (for now).
    - Indirectly via auth context once server-side integration exists.

#### 4.2.4 Room membership & reconnection

- Joining rooms/lobbies:
  - On mount, hooks (`useChatRoom`, `useLobby`) will:
    - Call the relevant actor’s `join`/`connect` actions.
    - Subscribe to events (`messageCreated`, `lobbyUpdated`, etc.).
  - On unmount, they will:
    - Call `leave`/`disconnect` actions where appropriate.
    - Unsubscribe from events.
- Reconnect behaviour:
  - When the underlying WebSocket reconnects (e.g., after browser sleep), we need to:
    - Re-establish `join` membership for each active room/lobby.
    - Trigger `loadHistory` for chat rooms to fill in any missed messages since disconnect.
  - Implementation detail:
    - Depending on Rivet’s client API, we can:
      - Use connection lifecycle hooks (`onConnect`, `onReconnect`) if provided.
      - Or track a `connected` flag in local state and re-run `join` actions whenever it flips true.

#### 4.2.5 Sequence flows

**Flow A – User opens `/comms` and selects a pod**

1. User navigates to `/comms`.
2. `CommsPage` reads the current user ID from `currentUser`.
3. The page loads static `pods` and `people` for now (later: dynamic).
4. When a pod is selected:
   - Compute `roomId = "pod:" + pod.id`.
   - Call `useChatRoom({ roomId, kind: "pod", currentUser })`.
5. `useChatRoom`:
   - Internally calls `useActor({ name: "chatRoom", key: [roomId] })`.
   - On mount:
     - Calls `connection.init({ roomId, kind: "pod", title: pod.name })`.
     - Calls `connection.join({ userId: currentUser.id })`.
     - Calls `connection.loadHistory({ limit: 50 })`.
   - Subscribes to:
     - `messageCreated`, `messageUpdated`, `roomUpdated`, `typingUpdated`.
6. `CommsDetailPanel` receives:
   - `messages` from `useChatRoom`.
   - `participants` (via `roomUpdated`).
   - It renders the chat timeline accordingly.
7. When the user sends a message:
   - `useChatRoom.sendMessage(text)`:
     - Immediately appends an optimistic message with a `clientId` and `status: "pending"` to local state.
     - Calls `connection.sendMessage({ userId: currentUser.id, clientId, payload: { type: "text", text } })`.
   - When `messageCreated` comes back from the actor:
     - Hook reconciles the optimistic entry by matching `clientId`, updates `id` and `status: "sent"`.

**Flow B – User opens a mission and joins a lobby**

1. User navigates to `/mission/[id]`.
2. The mission page uses `useMissionManager` to load mission data / local store.
3. It derives:
   - `missionId` from the route.
   - A `lobbyId` such as `mission-lobby:<missionId>` (stable).
4. It calls:
   - `useLobby({ lobbyId, missionId, currentUser })`.
   - Optionally `useChatRoom({ roomId: "mission:" + missionId, kind: "mission", currentUser })`.
5. `useLobby`:
   - Calls `useActor({ name: "lobby", key: [lobbyId] })`.
   - On mount:
     - `connection.init({ id: lobbyId, name: mission.title, type: "mission", hostId: currentUser.id, missionId })`.
     - `connection.join({ userId: currentUser.id, role: "host" | "member" })`.
   - Subscribes to `lobbyUpdated`, `memberJoined`, `memberLeft`, `readyStateChanged`, `statusChanged`.
6. The mission UI:
   - Uses lobby state to show:
     - Who is in the lobby.
     - Who is ready.
     - Whether the mission is `"open"` or `"in_progress"`.
   - Calls lobby mutations for:
     - `setReady(true/false)`.
     - `setStatus("in_progress")` (when host starts session).

**Flow C – Presence via `UserSessionActor`**

1. When the app boots, a top-level provider or layout uses `useUserSession(currentUser.id)`.
2. `useUserSession`:
   - Calls `useActor({ name: "userSession", key: [currentUser.id] })`.
   - On mount, calls `connection.connect({ userId: currentUser.id })`.
   - Subscribes to `sessionUpdated` / `presenceChanged`.
3. Whenever the user joins/leaves chat rooms or lobbies:
   - Hooks (`useChatRoom`, `useLobby`) also call `userSession` actions:
     - `joinRoom({ roomId })`, `leaveRoom({ roomId })`, `setActiveLobby({ lobbyId })`.
4. Other UI surfaces (e.g., `/comms`, `/co-conspirators`, `/syndicates`) can read session/presence state to show where the user is active.

---

### 4.3 Frontend usage patterns

We’ll expose a small set of **high-level hooks** that wrap `useActor`. These hooks live under `apps/web/src/hooks` (to match existing hooks) and delegate to `src/lib/rivetClient.ts`.

#### 4.3.1 `useRivetClient` (optional helper)

- Location: `apps/web/src/hooks/useRivetClient.ts` (or inline usage of `useActor` if we keep it simple).
- API:

```ts
import { useActor } from "@/lib/rivetClient";

// Optionally: convenience helpers or types around `useActor`.
```

- For now, we can rely directly on `useActor` in other hooks; a dedicated `useRivetClient` is optional.

#### 4.3.2 `useChatRoom(roomId, options)`

- Location: `apps/web/src/hooks/useChatRoom.ts` (can evolve from `useCommsChannel`).
- Inputs:

```ts
interface UseChatRoomOptions {
  roomId: string;
  kind: RoomKind;
  title?: string;
  description?: string;
  currentUserId: string;
  loadOnMount?: boolean; // default true
}
```

- Returns:

```ts
interface UseChatRoomResult {
  roomId: string;
  kind: RoomKind;
  messages: ChatMessage[];
  participants: ChatParticipant[];
  typing: TypingState[];
  isLoading: boolean;
  isConnected: boolean;
  error?: Error;
  sendMessage: (text: string) => void;
  setTyping: (isTyping: boolean) => void;
  join: () => void;
  leave: () => void;
  actor: ReturnType<typeof useActor>; // typed by Registry
}
```

- Behaviour:
  - On mount:
    - Initialize the room (`init`) if requested.
    - Join the room.
    - Optionally load history.
  - Subscribes to events:
    - `messageCreated`, `messageUpdated`, `roomUpdated`, `typingUpdated`.
  - Exposes simple methods for UI to send messages and control typing state.
  - Internally handles **optimistic sending** and reconciliation via `clientId`.

#### 4.3.3 `useLobby(lobbyId, options)`

- Location: `apps/web/src/hooks/useLobby.ts`.
- Inputs:

```ts
interface UseLobbyOptions {
  lobbyId: string;
  name?: string;
  type: LobbyType;
  missionId?: string;
  realmId?: string;
  syndicateId?: string;
  currentUserId: string;
  role?: "host" | "member" | "observer";
}
```

- Returns:

```ts
interface UseLobbyResult {
  lobby: LobbyState | null;
  isLoading: boolean;
  isConnected: boolean;
  error?: Error;
  join: () => void;
  leave: () => void;
  setReady: (ready: boolean) => void;
  setStatus: (status: LobbyStatus) => void;
  updateMetadata: (input: Partial<Pick<LobbyState, "name" | "missionId" | "realmId" | "syndicateId">>) => void;
}
```

- Behaviour:
  - On mount:
    - Initialize lobby metadata (`init`).
    - Join as the current user with the given role.
  - Subscribes to `lobbyUpdated`, `memberJoined`, `memberLeft`, `readyStateChanged`, `statusChanged`.
  - Provides simple helper functions for toggling ready state and status.

#### 4.3.4 `useUserSession(userId)`

- Location: `apps/web/src/hooks/useUserSession.ts`.
- Inputs:

```ts
interface UseUserSessionOptions {
  userId: string;
}
```

- Returns:

```ts
interface UseUserSessionResult {
  session: UserSessionState | null;
  isConnected: boolean;
  error?: Error;
  setPresence: (presence: UserPresence) => void;
  joinRoom: (roomId: string) => void;
  leaveRoom: (roomId: string) => void;
  setActiveLobby: (lobbyId?: string) => void;
  setActiveRealm: (realmId?: string) => void;
}
```

- Behaviour:
  - On mount:
    - Connect the session (`connect({ userId })`).
  - On unmount:
    - Disconnect the session.
  - Exposes convenience methods to update presence and active entities.

#### 4.3.5 Integrating with existing UI

- `/comms` page
  - Replace static `messages` with data from `useChatRoom`.
  - Initially, we can:
    - Keep `people`/`pods` static.
    - Map `pod.id` → `roomId = "pod:" + pod.id`.
    - Pass `messages` from `useChatRoom` into `CommsDetailPanel`.
  - Later:
    - Evolve `Person`/`Pod` types to be backed by real data and cross-reference with user IDs used in chat.
- Mission pages `/mission/[id]`
  - Use `useLobby` to create/join a mission lobby.
  - Optionally use `useChatRoom` for mission-specific chat (for co-pilot/agent chat as a dedicated room).
  - Map mission-level events (pauses, drifts, completions) into **system chat messages** via `ChatRoomActor`.
- Social surfaces (`/co-conspirators`, `/syndicates`)
  - For DMs:
    - Construct DM room IDs from pairs of user IDs (`dm:userA:userB`).
    - Add “Open DM” actions that navigate to `/comms` pre-scoped to a DM room, or to a future `/dm/[userId]` route.
  - For Syndicates:
    - Each syndicate can map to a `LobbyActor` and/or `ChatRoomActor`.

---

## 5. Phased Implementation Plan

### Phase 0 – Repo hygiene & Rivet baseline

**Goals**

- Ensure Rivet dependencies, env vars, and dev commands are clear and consistent.

**Tasks**

- Verify `@rivetkit/next-js` and `rivetkit` versions in `apps/web/package.json` and align them if needed.
- Add documentation to `apps/web/README` or this docs folder:
  - How to run Rivet locally (`yarn dev` is enough for in-process mode).
  - How to configure `NEXT_PUBLIC_RIVET_ENDPOINT` if running Rivet elsewhere.
- Optionally add a small “Rivet status” dev page under `/rivet-dev` that:
  - Calls a simple actor action (e.g., ping) and displays the result.

### Phase 1 – Core actors (`ChatRoomActor`, `LobbyActor`, `UserSessionActor`)

**Goals**

- Define the actor model described above and integrate it into the existing `registry`.

**Tasks**

- Update `apps/web/src/rivet/registry.ts`:
  - Introduce `ChatRoomActor`, `LobbyActor`, and `UserSessionActor` with explicit TypeScript types.
  - Decide whether to:
    - Rename existing `commsChannel` → `chatRoom` and evolve its state/actions.
    - Or introduce a new `chatRoom` actor and gradually migrate from `commsChannel`.
  - Keep and refine `missionSession` and `realm` to reference `lobbyId`, `roomId` where useful.
- Extract shared types:
  - Move message, participant, and lobby-related types into a shared module:
    - E.g., `apps/web/src/types/comms.ts`.
  - Reuse/extend `Person` and `PresenceState` from `components/comms/types.ts` where it makes sense.
- Add lightweight tests (Vitest) for actor logic where feasible:
  - E.g., direct invocation via registry helpers to verify `join`, `sendMessage`, `setReady` operations.

### Phase 2 – API / connection layer & identity

**Goals**

- Make `/api/rivet` aware of user identity and ensure robust connection semantics.

**Tasks**

- Enhance `apps/web/src/app/api/rivet/[...all]/route.ts`:
  - Wrap `toNextHandler(registry)` in a small wrapper that:
    - Resolves the current user (for now, from a constant or cookie).
    - Injects `userId` into Rivet context if the library supports it.
  - Document where to plug in real auth later (e.g., shared cookie/JWT with another service).
- Add `apps/web/src/lib/currentUser.ts`:
  - Returns a stable placeholder user object with `id`, `name`, etc.
  - Used across comms hooks and pages to ensure consistent user IDs.
- Define reconnect behaviour:
  - Decide how to re-run `join` and `loadHistory` on reconnect.
  - Implement this either via Rivet client lifecycle hooks or simple connection state tracking.

### Phase 3 – Frontend integration (hooks + `/comms` + mission)

**Goals**

- Wire Rivet into visible UI surfaces.

**Tasks**

- Implement hooks:
  - `apps/web/src/hooks/useChatRoom.ts`
    - Likely refactor of `useCommsChannel.ts` into the new API.
  - `apps/web/src/hooks/useLobby.ts`.
  - `apps/web/src/hooks/useUserSession.ts`.
- Integrate `/comms`:
  - Replace static `messages` in `CommsPage` with state from `useChatRoom`.
  - Keep `people` and `pods` static initially but use real `currentUserId`.
  - Optionally add a simple composer to `CommsDetailPanel` to send messages via `useChatRoom.sendMessage`.
- Integrate mission page:
  - Use `useLobby` for mission lobbies keyed by `missionId`.
  - Optionally route the existing “Agent chat input” through a dedicated mission chat room:
    - Use `roomId = "mission:" + missionId`.
    - Decide whether agent responses will also go through this channel later.

### Phase 4 – Hardening (error handling, reconnection, tests, observability)

**Goals**

- Make the comms system robust and production-ready for Out-of-Scope.

**Tasks**

- Error handling:
  - Surface connection failures and timeouts in UI.
  - Add retries for message sends.
- Reconnection:
  - Ensure that on reconnect:
    - `useChatRoom` re-joins rooms and reloads history.
    - `useLobby` re-joins lobbies.
    - `useUserSession` refreshes presence.
- Testing:
  - Add Vitest tests for hooks where possible (using React Testing Library or lightweight mocks).
  - Verify message ordering, optimistic update reconciliation, and lobby ready-state behaviour.
- Observability:
  - Log key events (join/leave, sendMessage failures) in development.
  - Document where to send metrics/logs later (e.g., structured logs or custom analytics).

---

## 6. Open Questions & Risks

- **Authentication and user identity**
  - There is no dedicated auth system in `apps/web` today.
  - The plan relies on a `currentUser` abstraction and later integration with a real auth provider.
  - Risk: If auth is implemented differently (e.g., via a separate app or service), we’ll need to revisit how `userId` is derived in both frontend and `/api/rivet`.
- **Persistence and scalability**
  - Current Rivet usage is **in-memory**; state will reset on server restarts and may not scale across instances.
  - For production multi-user comms, we likely need:
    - A backing store (Postgres/Redis) or Rivet’s own persistence mechanisms.
    - A dedicated Rivet deployment separate from the Next.js web app.
  - This plan is intentionally scoped to in-process state; persistence is a follow-up design.
- **Multi-client ecosystem**
  - Out-of-Scope references other clients (desktop app, browser extension, mobile).
  - They will eventually need to connect to the same actor system (shared endpoint + identity).
  - We should avoid baking in assumptions that only the web app connects.
- **Type alignment across layers**
  - There are already multiple “Message”, “Person”, and “Realm” types across the codebase.
  - We need to rationalize these without breaking existing UI; otherwise, type drift could become painful.
- **Rivet API evolution**
  - This plan assumes current `@rivetkit/next-js` APIs; if they change, hook signatures and registry wiring may need adjustments.

---

## 7. Task Breakdown / Handoff Checklist

This section is meant as a concrete checklist for an executor-mode agent or engineer. It’s ordered to encourage small, reviewable PRs.

### PR 1 – Solidify actors and types

- [x] `apps/web/src/types/comms.ts`
  - Shared types for chat messages, participants, lobbies, and session state (aligned to §4.1.1).
- [x] `apps/web/src/rivet/registry.ts`
  - Implemented `ChatRoomActor`, `LobbyActor`, and `UserSessionActor` with events: `messageCreated`, `messageUpdated`, `roomUpdated`, `typingUpdated`, `historyLoaded`, `lobbyUpdated`, `memberJoined`, `memberLeft`, `readyStateChanged`, `statusChanged`, `sessionUpdated`, `presenceChanged`.
  - Migration strategy: keep legacy `commsChannel` registered (unchanged) with a TODO note; new code should use `chatRoom`.
- [x] Add unit tests (Vitest) to validate core state transitions (`src/test/rivet-actors.test.ts`).
  - Covers chat join/leave/message, lobby ready gating and status, and user session presence/rooms.

### PR 2 – Identity + API handler

- [x] `apps/web/src/lib/currentUser.ts`
  - Placeholder current-user helper returning a stable mock user (env overrides supported).
- [x] `apps/web/src/app/api/rivet/[...all]/route.ts`
  - Wraps `toNextHandler` to inject `x-rivet-user-id` / `x-rivet-user-name` headers from `currentUser`.
  - TODO: replace header shim with real auth + Rivet context when available.

### PR 3 – Hooks: `useChatRoom`, `useLobby`, `useUserSession`

- [x] `apps/web/src/hooks/useChatRoom.ts`
  - New hook wrapping `ChatRoomActor`; wires events (`messageCreated`, `messageUpdated`, `roomUpdated`, `typingUpdated`, `historyLoaded`), joins on mount, optimistic send with clientId, typing setter.
  - Legacy `useCommsChannel` left intact with a comment pointing to the new actor.
- [x] `apps/web/src/hooks/useLobby.ts`
  - New hook wrapping `LobbyActor`; init + join on mount, exposes `setReady`, `setStatus`, `updateMetadata`, and listens to lobby/member events.
- [x] `apps/web/src/hooks/useUserSession.ts`
  - New hook wrapping `UserSessionActor`; connect/disconnect lifecycle, presence and active room/lobby setters.
- [x] Basic hook tests (`src/test/hooks.test.tsx`) assert wiring to actor connections and event subscription setup.

### PR 4 – `/comms` integration

- [x] `apps/web/src/app/comms/page.tsx`
  - Uses `currentUser` to derive `currentUserId`.
  - For selected pod, computes `roomId = "pod:" + pod.id` and calls `useChatRoom` (gated by `enabled`).
  - Passes dynamic `messages` (mapped from `ChatMessage`) and `participants` into `CommsDetailPanel`; falls back to static seed messages when no live chat is present.
- [x] `apps/web/src/components/comms/CommsDetailPanel.tsx`
  - Added optional message composer wired to `onSendMessage`.
  - Displays a lightweight participant presence strip from `ChatParticipant` data.

### PR 5 – Mission & lobby integration

- [x] `apps/web/src/app/mission/[id]/page.tsx`
  - Introduced `lobbyId = mission-lobby:<id>` and wired `useLobby` with the current user as host by default.
  - Added a lobby console card showing status, ready toggle, and member list; start/open actions update lobby status.
  - TODO: route agent chat to a mission chat room via `useChatRoom` for real-time agent messages.
- [x] Added lightweight lobby UI (member list + ready toggles) in the mission console view.

### PR 6 – Hardening + docs

- [x] Add error handling in `useChatRoom` (sendMessage) and `useLobby` (ready/status/metadata setters) to surface failures via hook error state.
- [x] Add tests for message ordering (history pagination) and lobby ready-state transitions; optimistic send remains in hook logic.
- [ ] Extend `apps/web/docs` with:
  - A short “How Rivet comms works” section linked from `DESIGN_PLAN.md`.
  - Notes on how to run and debug Rivet locally.

#### Quick notes: running and debugging Rivet locally (current state)

- Rivet runs in-process via `/api/rivet` in the Next.js app; client uses `useActor` from `src/lib/rivetClient.ts` pointing at that route.
- Actors live in `src/rivet/registry.ts` and are typed via `src/types/comms.ts`. Legacy `commsChannel` remains for compatibility; new work should use `chatRoom`, `lobby`, and `userSession`.
- Identity is currently mocked via `getCurrentUser()` and injected as `x-rivet-user-id`/`name` headers in the API handler; replace with real auth/context later.
- Hooks:
  - `useChatRoom` joins `roomId = <kind prefix>:<id>` and listens for `messageCreated`, `messageUpdated`, `roomUpdated`, `typingUpdated`, `historyLoaded`. `enabled` prevents joining when no room is selected.
  - `useLobby` initializes/joins mission lobby and exposes `setReady`, `setStatus`, `updateMetadata`.
  - `useUserSession` connects per-user presence and tracks active rooms/lobbies.
- Tests: `yarn test hooks.test.tsx rivet-actors.test.ts` exercises hook wiring and actor state transitions (message ordering, lobby ready gating, session presence).
- Dev loop: `cd apps/web && yarn dev` to run Next.js; Rivet is available at `/api/rivet`. Use browser devtools or console logging in hooks to watch event flow.

With this plan, an executor can iteratively ship Rivet-backed comms into Out-of-Scope, starting from in-process actors and static UI and gradually moving toward shared, real-time chat and lobbies across the app’s social and mission surfaces.

### PR 7 – Mission agent chat + session presence

- [x] `apps/web/src/app/mission/[id]/page.tsx`
  - Introduced a mission chat room (`roomId = "mission:" + missionId`) and routed HUD “Agent chat” messages through `useChatRoom`.
  - Emit system messages for key mission actions (pause/resume, completion, agent mode change, extensions, drift capture, micro-step status changes).
- [x] `apps/web/src/hooks/useChatRoom.ts` / `apps/web/src/hooks/useLobby.ts` / `apps/web/src/hooks/useUserSession.ts`
  - Integrated `UserSessionActor`: mission page now calls `joinRoom` / `leaveRoom` for mission chat and `setActiveLobby` for the mission lobby.
  - Hooks now expose basic connection flags (`isConnecting`, `isDisconnected`).
- [x] UI updates
  - Added a small presence/“where am I?” indicator in `/comms` using `UserSessionState`.
  - Mission HUD agent chat now reflects live Rivet chat; presence badge for mission is pending a future UI pass.

### PR 8 – Co‑conspirator DMs and syndicates

- [x] `apps/web/src/components/co-conspirators/**` and `/syndicates/**`
  - DM room IDs use `dm:<sortedUserIdA>:<sortedUserIdB>`; `/co-conspirators` now opens a live DM chat via `useChatRoom({ roomId, kind: "dm" })` with presence/connection status.
  - Syndicate pods use `pod:<syndicateId>`; `/syndicates` adds a pod chat panel via `useChatRoom` with connection status and message composer.
- [x] Optional lobby integration
  - For syndicates, added `lobbyId = "syndicate-lobby:<id>"` and wired `useLobby` for ready/gather flows alongside pod chat.

### PR 9 – Realms, presence mapping, and multi-surface UX

- [x] Realm-level comms
  - Introduced realm lobby/chat usage on `Outora Library` (`realm-lobby:outora`, `realm:outora`) via `useLobby` and `useChatRoom`; presence surfaced from `UserSessionActor` in the header.
- [x] Presence mapping
  - Added `src/lib/presence.ts` to map actor presence (`PresenceState`, `UserPresence`) to UI presence (`online | lurking | shielded`). Applied in `/comms` badge and realm page; extend to other surfaces as they adopt `UserSessionActor`.

### PR 10 – Auth, persistence, and observability

- [ ] Auth & identity
  - Replace `getCurrentUser` with a real auth-backed identity provider and derive `userId` from cookies or headers in the Rivet handler.
  - Move `userId` resolution into Rivet actor context and gradually stop passing `userId` in client payloads where feasible.
- [ ] Persistence
  - Introduce a backing store for chat history and lobby membership, and update `ChatRoomActor.loadHistory` to query it (rather than in-memory state).
  - Decide on retention policy and paging semantics for large rooms.
- [ ] Observability
  - Add structured logging and metrics for key comms flows: room joins/leaves, send failures, lobby status transitions.
  - Document a simple “Rivet debug mode” (log level, where to see events) in `apps/web/docs`.

---

## 8. Implementation feedback (current pass)

This section captures what worked well and what we’d change after wiring the first end-to-end slice.

- **Shared types worked well as a spine**
  - Centralizing comms types in `src/types/comms.ts` made it straightforward to wire actors, hooks, and UI; it also gives us a natural place to evolve payloads and presence later.
  - There is still intentional duplication with `components/comms/types.ts` (different `PresenceState` and `Message` shapes). For now it’s a view-model vs. actor-model split, but long term we should align these or define an explicit mapping layer.

- **Actor definitions are solid but conservative**
  - `ChatRoomActor`, `LobbyActor`, and `UserSessionActor` now express the intended state shapes and events; the `lobby` gating logic for `"in_progress"` status worked cleanly in tests and in the mission console UI.
  - `ChatRoomActor.loadHistory` currently broadcasts `historyLoaded` to all listeners instead of returning a single response; this is acceptable for in-process, single-view usage but should evolve if multiple clients share a room.
  - We did not yet use Rivet’s typed `ActorDefinition` helpers; state and actions are typed at the TS level but still use the “plain object” actor API. That’s fine for this phase but worth revisiting if we lean harder on Rivet’s tooling.

- **Identity shim is a good interim step**
  - The `currentUser` helper and API handler wrapper are enough to avoid hard-coding user IDs throughout the UI.
  - Today, headers are set but actors still depend on `userId` in action payloads; the next evolution is to derive `userId` from Rivet context inside actions and gradually remove explicit `userId` parameters from client calls.

- **Hooks match the mental model, but don’t use `UserSessionActor` yet**
  - `useChatRoom`, `useLobby`, and `useUserSession` map cleanly to the actor model and to how the UI wants to think: “rooms”, “lobbies”, and “the current user’s session”.
  - We have not yet plumbed `useChatRoom` / `useLobby` into `UserSessionActor` (for `joinRoom`, `leaveRoom`, `setActiveLobby`). Presence and “where is the user active?” are therefore not wired into any UI surfaces yet.
  - We added basic error handling (try/catch) around the main mutating actions and surfaced errors via hook state, but we don’t yet present error states in the UI.

- **UI integration validated the model**
  - `/comms` integrating `useChatRoom` confirmed that `roomId = "pod:<id>"` and `enabled`-based joining are a good fit for “select a pod to connect” UX.
  - The mission console’s lobby card confirmed that `LobbyActor`’s ready gating and status model are usable without extra state machines; the simple “Ready up / Start” controls are enough for a first lobby experience.
  - We intentionally kept static data (e.g., initial `messages` on `/comms`) as a fallback so the page still reads well when Rivet is offline.

- **Tests are focused but shallow on hooks**
  - Actor tests exercise the important transitions (message ordering, lobby gating, session presence) and give good confidence that state changes are correct.
  - Hook tests focus on wiring (init/join, action calls, and event subscription), not full state reconciliation. This seems like the right trade-off for now, but we may want deeper hook tests once we build richer optimistic UX and reconnection flows.

---

## 9. Where to go from here with Rivet

Now that chat rooms, lobbies, sessions, and first integrations are in place, we can extend Rivet into more of the app in a staged way.

### 9.1 Deepen existing integrations

- **Mission agent chat → `ChatRoomActor`**
  - Introduce a mission chat room keyed as `roomId = "mission:" + missionId`.
  - Wire the mission HUD “Agent chat” area through `useChatRoom` for that room:
    - On mission start, initialize and join the mission room.
    - Persist agent/system messages as `payload: { type: "system" | "text" }` so they show up in both the mission HUD and any broader comms surfaces.
  - Optionally inject mission events (e.g., drifts, micro-step completions) as `system` messages in the mission room for a rich timeline.

- **Hook up `UserSessionActor`**
  - In `useChatRoom`, call `userSession.joinRoom({ roomId })` / `leaveRoom({ roomId })`.
  - In `useLobby`, call `userSession.setActiveLobby({ lobbyId })` when the mission console is open.
  - Add a top-level presence badge in `/comms` and/or `/co-conspirators` that reads `UserSessionState` to show “where you are now”.

- **Improve reconnection behavior**
  - Listen for connection lifecycle events from `useActor` (when available) to re-run `join`, `setReady`, and `loadHistory` on reconnect.
  - Surface connection state in hooks (`connecting`, `connected`, `disconnected`) and map to subtle UI hints (e.g. “Reconnecting…” overlay in the chat input).

### 9.2 Extend Rivet into other surfaces

- **Co-conspirators (DMs)**
  - Define DM room IDs as `dm:<sortedUserIdA>:<sortedUserIdB>`.
  - Add a “Start DM” entrypoint in `/co-conspirators`:
    - Clicking a person opens a DM panel backed by `useChatRoom({ roomId, kind: "dm" })`.
    - Show shared presence via `ChatParticipant` + `UserSessionActor` (who is currently active with you).

- **Syndicates and pods**
  - For each syndicate, provision:
    - A lobby actor `lobbyId = "syndicate-lobby:" + syndicateId` for coordination.
    - A chat room `roomId = "pod:" + syndicateId` for ongoing comms.
  - In syndicate detail views, mirror the mission console pattern:
    - Lobby card for “who’s in this pod right now?” and ready state.
    - Chat panel using `useChatRoom` with the syndicate room id.

- **Realms and realm-wide broadcasts**
  - For each realm, consider:
    - A realm lobby `lobbyId = "realm-lobby:" + realmId` for co-located sessions.
    - A chat room `roomId = "realm:" + realmId` for realm-specific broadcasts and announcements.
  - Integrate with `RealmMissionBar` or realm overview pages to show “who’s currently in this realm”.

### 9.3 Presence and multi-client ecosystem

- **Map actor presence to UI presence**
  - Define a small mapping from `PresenceState` (`online | idle | offline`) / `UserPresence` to UI presence (`online | lurking | shielded`) and apply across:
    - People rails in `/comms`.
    - Co-conspirators list.
    - Syndicate members.
  - Once `UserSessionActor` is integrated, we can show “active in mission X” or “active in pod Y” directly from session state.

- **Support other clients**
  - Because actors are already exposed through `/api/rivet`, desktop/mobile/extension clients can reuse the same actor registry and identity story.
  - When we move off the mock `currentUser`, ensure that all clients share the same `userId` space (e.g. via JWT claims) so presence and sessions align.

### 9.4 Hardening and scale-out

- **Auth & identity**
  - Replace `getCurrentUser` with a real auth-backed identity (NextAuth/Auth0/custom), and have the Rivet handler read identity from cookies or headers.
  - Move `userId` derivation into Rivet context, so actor actions can rely on `c.userId` instead of payload fields where appropriate.

- **Persistence & durability**
  - Introduce a backing store for chat history and lobby membership (e.g. Postgres, Redis, or Rivet’s own persistence mechanisms).
  - Update `ChatRoomActor.loadHistory` to page from the backing store instead of in-memory state, and align history events with that model.

- **Observability**
  - Add structured logging for key events (join/leave, send message failures, lobby status transitions) with mission/pod IDs, user IDs, and room IDs.
  - Consider simple metrics (e.g. number of active rooms, messages per session) exposed via existing backend metrics for debugging load and behavior.

Taken together, these steps would evolve Rivet from “local in-process comms for `/comms` and mission lobbies” into a shared comms layer that spans co-conspirators, syndicates, realms, and mission flows, while keeping the actor model and hooks we’ve already implemented as the stable backbone.***
