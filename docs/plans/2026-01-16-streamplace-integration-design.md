# Streamplace Integration Design

**Date**: 2026-01-16
**Status**: Ready for Implementation
**Location**: `apps/backbay/`

---

## Executive Summary

Integrate [Streamplace](https://stream.place) as the streaming backbone for Backbay, transforming the platform from an economic operating system into a **live economic broadcast network**. Every fab run, trading session, and verification event becomes a cryptographically signed, streamable, and economically referenceable artifact.

### Design Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| **Integration Scope** | Full (create + watch + discover) | Backbay is an economic OS; streams are economic primitives |
| **Identity Model** | Hybrid bridge | Hide ATProto/DID complexity; Backbay auth wraps Streamplace credentials |
| **UI Placement** | All surfaces | Live app hub + embeddable panels + PiP + inline previews |
| **Stream Direction** | Bidirectional + automated | Operators stream, watch peers, system streams fab jobs |
| **Provenance Role** | Economic primitive | Signed streams unlock monetization, proof-of-work, contract references |

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  BACKBAY FRONTEND                                                           │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐        │
│  │  Live App   │  │ Atlas Panel │  │  PiP Window │  │ Inline Embed│        │
│  │  (Hub)      │  │ (Stream)    │  │ (Floating)  │  │ (Ops/Verify)│        │
│  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘        │
│         └────────────────┴────────────────┴────────────────┘                │
│                                    │                                        │
│                        ┌───────────▼───────────┐                            │
│                        │   StreamProvider      │  (React context)           │
│                        │   - Playback engine   │                            │
│                        │   - Segment buffer    │                            │
│                        │   - Provenance cache  │                            │
│                        └───────────┬───────────┘                            │
└────────────────────────────────────┼────────────────────────────────────────┘
                                     │
┌────────────────────────────────────▼────────────────────────────────────────┐
│  BACKBAY BFF (Backend-for-Frontend)                                         │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐              │
│  │ stream.service  │  │ identity.bridge │  │ ingest.service  │              │
│  │ - Discovery     │  │ - DID mint      │  │ - Fab job→RTMP  │              │
│  │ - Webhooks      │  │ - Key escrow    │  │ - OBS relay     │              │
│  │ - Chat relay    │  │ - Auth map      │  │ - Segment sign  │              │
│  └────────┬────────┘  └────────┬────────┘  └────────┬────────┘              │
│           └────────────────────┴────────────────────┘                       │
│                                │                                            │
└────────────────────────────────┼────────────────────────────────────────────┘
                                 │
                    ┌────────────▼────────────┐
                    │   STREAMPLACE NODE      │
                    │   (Hosted or Self-Run)  │
                    │   - XRPC API            │
                    │   - RTMP/WHIP ingest    │
                    │   - Segment signing     │
                    │   - ATProto records     │
                    └─────────────────────────┘
```

---

## Identity Bridge

### Problem

Streamplace uses ATProto identity (DIDs published to a PDS). Backbay has its own auth system. Users shouldn't need to understand ATProto.

### Solution: Managed DID Escrow

```
┌─────────────────────────────────────────────────────────────────┐
│  User signs up for Backbay                                       │
│                           │                                      │
│                           ▼                                      │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │  identity.bridge.createStreamIdentity(backbayUserId)        ││
│  │                                                             ││
│  │  1. Generate secp256k1 keypair                              ││
│  │  2. Create ATProto account on Backbay PDS (did:web:...)     ││
│  │  3. Publish place.stream.key record                         ││
│  │  4. Encrypt private key with user's master key              ││
│  │  5. Store encrypted key in Backbay vault                    ││
│  │  6. Return { did, handle, streamKeyId }                     ││
│  └─────────────────────────────────────────────────────────────┘│
│                           │                                      │
│                           ▼                                      │
│  User can now stream without knowing ATProto exists              │
└─────────────────────────────────────────────────────────────────┘
```

### Identity Schema

```typescript
// packages/backbay-api-client/src/types/stream-identity.ts

interface StreamIdentity {
  backbay_user_id: string;
  did: string;                    // did:web:stream.backbay.io:u:<user-id>
  handle: string;                 // <username>.stream.backbay.io
  stream_key_id: string;          // Reference to encrypted key in vault
  stream_key_created_at: string;
  stream_key_rotated_at?: string;

  // Cached from ATProto
  pds_url: string;
  public_key_multibase: string;
}
```

### Stream Key Management

| Action | Flow |
|--------|------|
| **First stream** | Auto-provision identity if not exists |
| **Go live** | Decrypt stream key, inject into ingest URL |
| **Rotate key** | Generate new keypair, update PDS record, re-encrypt |
| **Revoke** | Delete PDS record, clear vault entry |

---

## UI Integration Points

### 1. Live App (Hub)

The existing Live app becomes the Streamplace browser/hub.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ LIVE                                                              ─ □ ×    │
├─────────────────────────────────────────────────────────────────────────────┤
│ ┌───────────────┐ ┌─────────────────────────────────────────────────────┐   │
│ │ FOLLOWING     │ │                                                     │   │
│ │               │ │  ┌─────────────────────────────────────────────┐   │   │
│ │ ● fab.master  │ │  │                                             │   │   │
│ │   Baking v2.1 │ │  │           [LIVE VIDEO PLAYER]               │   │   │
│ │   ◉ LIVE 127  │ │  │                                             │   │   │
│ │               │ │  │   ✓ SIGNED                    fab.master    │   │   │
│ │ ○ trader.eth  │ │  │   Block #847291              127 watching   │   │   │
│ │   Last: 2h    │ │  └─────────────────────────────────────────────┘   │   │
│ │               │ │                                                     │   │
│ │ ○ realm.ops   │ │  Baking Car Asset v2.1 - Diffuse + Normal Pass     │   │
│ │   Last: 5h    │ │  Started 14:23 · Gate: car_realism_v001            │   │
│ │               │ │                                                     │   │
│ ├───────────────┤ │  ┌─────────────────────────────────────────────┐   │   │
│ │ BROWSE        │ │  │ CHAT                           47 messages  │   │   │
│ │               │ │  ├─────────────────────────────────────────────┤   │   │
│ │ All Streams   │ │  │ verifier.one: nice topology on that mesh    │   │   │
│ │ Fab Runs      │ │  │ trader.eth: what gate config?               │   │   │
│ │ Trading       │ │  │ fab.master: car_realism_v001, strict mode   │   │   │
│ │ Verification  │ │  ├─────────────────────────────────────────────┤   │   │
│ │               │ │  │ [Type a message...]              [Send]     │   │   │
│ └───────────────┘ │  └─────────────────────────────────────────────┘   │   │
│                   └─────────────────────────────────────────────────────┘   │
├─────────────────────────────────────────────────────────────────────────────┤
│ [GO LIVE]  Stream your screen, fab run, or camera                           │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 2. Atlas Panels (Embeddable)

Streams can be dragged into Atlas trading terminal as panels.

```typescript
// Atlas panel type extension
interface StreamPanel extends BasePanel {
  type: 'stream';
  config: {
    streamer_did: string;
    muted: boolean;
    show_chat: boolean;
    show_provenance: boolean;  // Overlay signed segment indicator
  };
}
```

### 3. Picture-in-Picture Window

Any stream can be "popped out" into a floating PiP window that stays on top.

```typescript
// New window type in processRegistry
{
  id: 'stream-pip',
  name: 'Stream',
  icon: StreamIcon,
  singleton: false,  // Multiple PiP windows allowed
  component: StreamPiP,
  windowConfig: {
    alwaysOnTop: true,
    defaultSize: { width: 320, height: 180 },
    resizable: true,
    minSize: { width: 240, height: 135 },
  }
}
```

### 4. Inline Previews (Ops/Verify)

Jobs and receipts that have associated streams show inline previews.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ OPS                                                               ─ □ ×    │
├─────────────────────────────────────────────────────────────────────────────┤
│ JOB-4a2f · car_sedan_v3 · RUNNING                                           │
│                                                                             │
│ ┌─────────────────────────────────────────────────────────────────────────┐ │
│ │ STEPS                                      │ LIVE STREAM                │ │
│ │                                            │ ┌─────────────────────────┐│ │
│ │ ✓ 1. Mesh generation      00:42            │ │                         ││ │
│ │ ✓ 2. UV unwrap            00:18            │ │   [LIVE FEED FROM       ││ │
│ │ ● 3. Bake diffuse         RUNNING          │ │    BLENDER RENDER]      ││ │
│ │ ○ 4. Bake normal          PENDING          │ │                         ││ │
│ │ ○ 5. Export GLB           PENDING          │ │  ✓ SIGNED  seg #127     ││ │
│ │ ○ 6. Gate evaluation      PENDING          │ └─────────────────────────┘│ │
│ │                                            │ [POP OUT]  [FULL SCREEN]   │ │
│ └─────────────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## Automated Fab Job Streaming

### Architecture

Every fab job can optionally stream its execution. The Cyntra kernel launches a sidecar process that:

1. Captures Blender/tool output (X11 grab or virtual framebuffer)
2. Encodes to H.264 with 1-second keyframe intervals
3. Pushes to Streamplace via RTMP using the job's ephemeral stream key

```
┌─────────────────────────────────────────────────────────────────┐
│  CYNTRA KERNEL                                                   │
│                                                                  │
│  fab-job-runner                                                  │
│       │                                                          │
│       ├── blender --background ...                               │
│       │        │                                                 │
│       │        └──► Xvfb :99 (virtual display)                   │
│       │                    │                                     │
│       └── fab-stream-sidecar                                     │
│                │                                                 │
│                ├── ffmpeg -f x11grab -i :99 \                    │
│                │          -c:v libx264 -preset ultrafast \       │
│                │          -g 30 -bf 0 \                          │
│                │          -f flv rtmps://stream.place/live/KEY   │
│                │                                                 │
│                └── POST /api/stream/started { job_id, did }      │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### Job Stream Configuration

```yaml
# .cyntra/config.yaml extension
fab:
  streaming:
    enabled: true
    auto_stream_gates:
      - car_realism_v001
      - character_rig_v002
    stream_quality: 720p  # 720p | 1080p | 480p
    record_vod: true      # Keep recording after stream ends
```

### Stream Metadata Embedding

Each fab job stream includes metadata in the `place.stream.metadata.configuration`:

```json
{
  "contentRights": {
    "creator": "did:web:stream.backbay.io:u:fab-system",
    "license": "backbay-fab-output-v1"
  },
  "distributionPolicy": {
    "allowedBroadcasters": ["did:web:stream.backbay.io", "*"],
    "deleteAfter": 604800
  },
  "custom": {
    "backbay:job_id": "JOB-4a2f-8b3c",
    "backbay:gate_config": "car_realism_v001",
    "backbay:asset_hash": "sha256:abc123...",
    "backbay:realm_id": "REALM-001"
  }
}
```

---

## Economic Primitives

### Verified Streams as Proof-of-Work

Signed stream segments become referenceable artifacts in the Backbay economy.

```typescript
// Stream segment reference in contracts/receipts
interface StreamProofReference {
  type: 'stream_segment';
  streamer_did: string;
  segment_cid: string;           // IPFS CID of signed segment
  segment_index: number;
  signature: string;             // secp256k1 signature
  timestamp: string;

  // Backbay-specific
  job_id?: string;
  gate_id?: string;
  asset_hash?: string;
}
```

### Economic Features Unlocked by Verification

| Feature | Requirement | Mechanism |
|---------|-------------|-----------|
| **Stream Monetization** | Verified stream | Only signed streams can receive tips/subs |
| **Proof-of-Work Claims** | Segment chain | Link gate result to stream recording |
| **Dispute Evidence** | Signed segments | Submit segment chain as evidence |
| **Syndication Rights** | Distribution policy | Enforce `allowedBroadcasters` in contracts |
| **VOD Licensing** | Content rights | Reference `contentRights` in lease terms |

### Stream-Backed Receipts

The Verify app can anchor stream recordings as evidence:

```typescript
// Extension to RunReceipt
interface StreamBackedReceipt extends RunReceipt {
  stream_proof?: {
    stream_did: string;
    start_segment: number;
    end_segment: number;
    segment_root: string;        // Merkle root of segment hashes
    recording_cid: string;       // IPFS CID of full recording
  };
}
```

---

## API Integration

### Discovery: Live Streams

```typescript
// GET /api/streams/live
interface LiveStreamsResponse {
  streams: Array<{
    streamer: {
      did: string;
      handle: string;
      backbay_user_id: string;
      display_name: string;
      avatar_url?: string;
    };
    title: string;
    category: 'fab' | 'trading' | 'verification' | 'general';
    viewer_count: number;
    started_at: string;

    // Backbay-specific
    job_id?: string;
    realm_id?: string;
    is_automated: boolean;

    // Provenance
    verified: boolean;
    segment_count: number;
  }>;
  cursor?: string;
}
```

### Playback: Subscribe to Segments

```typescript
// WebSocket /api/streams/subscribe/:did
interface SegmentEvent {
  type: 'segment';
  index: number;
  timestamp: string;
  duration_ms: number;
  bytes: ArrayBuffer;          // MP4 segment
  signature: string;

  // Provenance metadata
  signed_manifest: {
    segment_hash: string;
    prev_segment_hash: string;
    streamer_did: string;
    sequence: number;
  };
}
```

### Ingest: Go Live

```typescript
// POST /api/streams/go-live
interface GoLiveRequest {
  title: string;
  category: 'fab' | 'trading' | 'verification' | 'general';

  // Optional: link to job
  job_id?: string;

  // Distribution settings
  distribution: {
    allow_syndication: boolean;
    vod_retention_days: number;  // -1 for permanent
  };
}

interface GoLiveResponse {
  rtmp_url: string;              // rtmps://stream.backbay.io/live
  stream_key: string;            // Decrypted from vault, ephemeral
  whip_url?: string;             // For WebRTC ingest
  stream_id: string;

  // For browser-based ingest
  ingest_token: string;          // JWT for WebRTC
}
```

### Chat: Send/Receive

```typescript
// POST /api/streams/:did/chat
interface ChatMessageRequest {
  text: string;
  reply_to?: string;             // Message ID
}

// WebSocket /api/streams/:did/chat/subscribe
interface ChatEvent {
  type: 'message';
  id: string;
  sender: {
    did: string;
    handle: string;
    display_name: string;
  };
  text: string;
  created_at: string;
  reply_to?: string;
}
```

### Webhooks: Backend Events

```typescript
// POST /api/streams/webhooks (internal, from Streamplace)
interface StreamWebhookEvent {
  type: 'livestream.started' | 'livestream.ended' | 'chat.message' | 'follow';

  // For livestream events
  stream?: {
    streamer_did: string;
    title: string;
    started_at?: string;
    ended_at?: string;
    total_segments?: number;
    peak_viewers?: number;
  };

  // For chat events
  message?: {
    id: string;
    sender_did: string;
    text: string;
  };
}
```

---

## React Component Architecture

### StreamProvider (Global Context)

```typescript
// apps/backbay/client/web/src/providers/StreamProvider.tsx

interface StreamContextValue {
  // Connection state
  connected: boolean;

  // Current playback
  currentStream: StreamInfo | null;
  playbackState: 'idle' | 'loading' | 'playing' | 'buffering' | 'error';

  // Actions
  watchStream: (did: string) => Promise<void>;
  stopWatching: () => void;

  // Ingest (go live)
  isLive: boolean;
  goLive: (options: GoLiveOptions) => Promise<GoLiveResult>;
  endStream: () => Promise<void>;

  // Segment buffer (for custom players)
  segmentBuffer: SegmentBuffer;

  // Provenance
  verifySegment: (index: number) => Promise<VerificationResult>;
}
```

### StreamPlayer Component

```typescript
// apps/backbay/client/web/src/components/stream/StreamPlayer.tsx

interface StreamPlayerProps {
  did: string;

  // Display options
  muted?: boolean;
  autoplay?: boolean;
  showControls?: boolean;
  showChat?: boolean;
  showProvenance?: boolean;      // Verification badge overlay

  // Layout
  aspectRatio?: '16:9' | '4:3' | 'auto';

  // Callbacks
  onSegmentReceived?: (segment: Segment) => void;
  onVerificationStatus?: (status: 'verified' | 'unverified' | 'checking') => void;
}
```

### Hooks

```typescript
// useLiveStreams - Discovery
const { streams, loading, error, refetch } = useLiveStreams({
  category?: 'fab' | 'trading' | 'verification' | 'general';
  limit?: number;
});

// useStreamChat - Chat integration
const { messages, sendMessage, connected } = useStreamChat(did);

// useStreamProvenance - Verification status
const { verified, segmentCount, lastVerifiedAt } = useStreamProvenance(did);

// useGoLive - Ingest controls
const {
  isLive,
  goLive,
  endStream,
  streamKey,
  viewerCount
} = useGoLive();
```

---

## Data Flow: Watching a Stream

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ 1. User clicks stream in Live app                                           │
│                                                                             │
│    LiveApp                                                                  │
│       │                                                                     │
│       └──► useStreamContext().watchStream(did)                              │
│                    │                                                        │
│                    ▼                                                        │
│ 2. StreamProvider opens WebSocket to BFF                                    │
│                                                                             │
│    StreamProvider                                                           │
│       │                                                                     │
│       └──► ws://backbay.io/api/streams/subscribe/did:web:...               │
│                    │                                                        │
│                    ▼                                                        │
│ 3. BFF proxies to Streamplace XRPC                                          │
│                                                                             │
│    BFF (stream.service)                                                     │
│       │                                                                     │
│       └──► GET /xrpc/place.stream.live.subscribeSegments?streamer=did       │
│                    │                                                        │
│                    ▼                                                        │
│ 4. Segments flow back through chain                                         │
│                                                                             │
│    Streamplace ──► BFF ──► StreamProvider ──► SegmentBuffer ──► <video>    │
│                                   │                                         │
│                                   └──► Verify signature per segment         │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## Data Flow: Going Live

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ 1. User clicks "GO LIVE" in Live app                                        │
│                                                                             │
│    LiveApp                                                                  │
│       │                                                                     │
│       └──► useGoLive().goLive({ title, category })                          │
│                    │                                                        │
│                    ▼                                                        │
│ 2. BFF provisions stream session                                            │
│                                                                             │
│    BFF (stream.service)                                                     │
│       │                                                                     │
│       ├──► identity.bridge.getStreamKey(userId)  // Decrypt from vault      │
│       │                                                                     │
│       └──► POST /xrpc/place.stream.server.createSession                     │
│                    │                                                        │
│                    ▼                                                        │
│ 3. Return ingest credentials to frontend                                    │
│                                                                             │
│    { rtmp_url, stream_key, whip_url, ingest_token }                         │
│                    │                                                        │
│                    ▼                                                        │
│ 4. User streams via:                                                        │
│                                                                             │
│    Option A: Browser WebRTC (getUserMedia → WHIP endpoint)                  │
│    Option B: OBS/Desktop (RTMP with stream_key)                             │
│    Option C: Automated (fab-stream-sidecar with ephemeral key)              │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## File Structure

```
apps/backbay/
├── client/web/src/
│   ├── components/
│   │   ├── stream/
│   │   │   ├── StreamPlayer.tsx         # Core video player
│   │   │   ├── StreamChat.tsx           # Chat panel
│   │   │   ├── StreamControls.tsx       # Play/pause/volume/fullscreen
│   │   │   ├── StreamProvenance.tsx     # Verification badge overlay
│   │   │   ├── StreamPiP.tsx            # Picture-in-picture window
│   │   │   ├── StreamIngest.tsx         # Go-live UI (WebRTC capture)
│   │   │   ├── StreamCard.tsx           # Thumbnail card for discovery
│   │   │   └── StreamGrid.tsx           # Grid layout for browse
│   │   │
│   │   └── apps/
│   │       ├── Live/
│   │       │   ├── Live.tsx             # Main hub (refactored)
│   │       │   ├── LiveSidebar.tsx      # Following + browse nav
│   │       │   ├── LivePlayer.tsx       # Player + chat layout
│   │       │   ├── LiveBrowse.tsx       # Category browsing
│   │       │   ├── LiveGoLive.tsx       # Go-live modal/flow
│   │       │   └── types.ts
│   │       │
│   │       ├── Atlas/
│   │       │   └── panels/
│   │       │       └── StreamPanel.tsx  # Stream as Atlas panel
│   │       │
│   │       ├── Ops/
│   │       │   └── JobStreamPreview.tsx # Inline stream in job view
│   │       │
│   │       └── Verify/
│   │           └── ReceiptStream.tsx    # Stream proof display
│   │
│   ├── providers/
│   │   └── StreamProvider.tsx           # Global stream context
│   │
│   ├── hooks/
│   │   ├── useStreamPlayer.ts           # Playback state machine
│   │   ├── useStreamChat.ts             # Chat WebSocket
│   │   ├── useStreamProvenance.ts       # Verification polling
│   │   ├── useLiveStreams.ts            # Discovery query
│   │   ├── useGoLive.ts                 # Ingest controls
│   │   └── useSegmentBuffer.ts          # MP4 segment stitching
│   │
│   ├── lib/
│   │   ├── stream/
│   │   │   ├── segment-buffer.ts        # MediaSource buffer management
│   │   │   ├── signature-verify.ts      # secp256k1 verification
│   │   │   ├── webrtc-ingest.ts         # Browser camera capture
│   │   │   └── constants.ts
│   │   │
│   │   └── api/
│   │       └── stream.ts                # API client for stream endpoints
│   │
│   └── types/
│       └── stream.ts                    # Stream-related types
│
└── services/bff/src/
    └── modules/
        └── stream/
            ├── stream.service.ts        # Core stream logic
            ├── stream.repository.ts     # Stream metadata storage
            ├── stream.routes.ts         # REST + WebSocket endpoints
            ├── stream.dto.ts            # Request/response schemas
            ├── identity.bridge.ts       # DID/key management
            ├── webhook.handler.ts       # Streamplace webhook receiver
            └── segment.proxy.ts         # Segment relay from Streamplace
```

---

## Implementation Phases

### Phase 1: Watch-Only Integration

**Goal**: Replace Live app stub data with real Streamplace streams

- [ ] Install `@streamplace/components` in frontend
- [ ] Create `StreamProvider` with basic playback
- [ ] Refactor `Live.tsx` to use `useLiveStreams` hook
- [ ] Implement `StreamPlayer` component
- [ ] Add stream discovery endpoint to BFF (`GET /api/streams/live`)
- [ ] Proxy `subscribeSegments` via BFF WebSocket
- [ ] Display verification badge (read-only)

### Phase 2: Identity Bridge

**Goal**: Backbay users can stream without ATProto knowledge

- [ ] Set up Backbay PDS (`stream.backbay.io`)
- [ ] Implement `identity.bridge.ts` service
- [ ] Create DID on user registration
- [ ] Stream key vault storage (encrypted)
- [ ] Key rotation endpoint
- [ ] Admin key revocation

### Phase 3: Go-Live (Manual Streaming)

**Goal**: Operators can stream from browser or OBS

- [ ] `useGoLive` hook with ingest flow
- [ ] Browser WebRTC capture (`StreamIngest.tsx`)
- [ ] Generate OBS-compatible stream key
- [ ] WHIP endpoint proxy (or direct to Streamplace)
- [ ] Stream title/category UI
- [ ] Viewer count display
- [ ] End stream flow

### Phase 4: Chat Integration

**Goal**: Real-time chat on streams

- [ ] `useStreamChat` hook
- [ ] `StreamChat.tsx` component
- [ ] Chat message creation via ATProto
- [ ] Webhook handler for chat events
- [ ] Moderation basics (mute words)

### Phase 5: All-Surface Streaming

**Goal**: Streams appear everywhere in Backbay

- [ ] Atlas `StreamPanel` type
- [ ] PiP window (`StreamPiP.tsx`)
- [ ] Ops inline preview (`JobStreamPreview.tsx`)
- [ ] Verify stream proof display
- [ ] Deep-link support (`live://stream/{did}`)

### Phase 6: Automated Fab Streaming

**Goal**: Fab jobs auto-stream their execution

- [ ] `fab-stream-sidecar` binary/script
- [ ] Xvfb + ffmpeg pipeline
- [ ] Ephemeral stream key generation
- [ ] Job → stream metadata linking
- [ ] Kernel config for auto-stream gates
- [ ] VOD recording after stream ends

### Phase 7: Economic Primitives

**Goal**: Verified streams unlock economic features

- [ ] `StreamProofReference` type
- [ ] Segment chain verification
- [ ] Receipt stream anchoring
- [ ] Distribution policy enforcement
- [ ] Syndication rights in contracts
- [ ] Stream-backed dispute evidence

### Phase 8: Self-Hosted Node (Optional)

**Goal**: Run own Streamplace infrastructure

- [ ] Deploy Streamplace binary to Backbay infra
- [ ] Configure `--broadcaster-host` for custom domain
- [ ] RTMP/WHIP ingress setup
- [ ] Segment storage (S3/R2)
- [ ] CDN integration for playback

---

## Dependencies

### Frontend

```json
{
  "@streamplace/components": "^0.x",
  "buffer": "^6.x"
}
```

### Backend

```json
{
  "@atproto/api": "^0.x",
  "@noble/secp256k1": "^2.x",
  "jose": "^5.x"
}
```

### Fab Sidecar (System)

- `ffmpeg` with libx264 encoder
- `xvfb` for virtual framebuffer
- `x11grab` ffmpeg input

---

## Open Questions

1. **PDS Hosting**: Run own PDS or use existing ATProto provider?
   - *Recommendation*: Self-host for full control over `did:web:stream.backbay.io`

2. **Segment Storage**: Where do VOD recordings persist?
   - *Options*: Streamplace default, IPFS, S3/R2, Arweave

3. **Chat Moderation**: How aggressive? Auto-mod? Human review?
   - *Recommendation*: Start with word filter, add human mod queue later

4. **Mobile Streaming**: Support mobile ingest?
   - *Recommendation*: Phase 9+, browser-first for now

5. **Monetization**: Tips, subscriptions, pay-per-view?
   - *Recommendation*: Design hooks now, implement in economic primitives phase

6. **Stream Categories**: Fixed list or user-defined?
   - *Recommendation*: Start fixed (`fab`, `trading`, `verification`, `general`), expand later

---

## References

- [Streamplace Docs](https://stream.place/docs)
- [Player Component](https://stream.place/docs/components/player/)
- [Player Hooks](https://stream.place/docs/components/player_hooks/)
- [XRPC API: subscribeSegments](https://stream.place/docs/api/operations/placestreamlivesubscribesegments/)
- [Distribution Policy](https://stream.place/docs/lex-reference/metadata/place-stream-metadata-distributionpolicy/)
- [Signing Documentation](https://stream.place/docs/video-metadata/signing/)
- [OBS Ingest Guide](https://stream.place/docs/guides/start-streaming/obs/)
- [Webhook Setup](https://stream.place/docs/guides/start-streaming/discord-hooks/)
- [ATProto DID Spec](https://atproto.com/specs/did)

---

*Document ID: SPEC-2026-0116-STREAM*
*Classification: INTERNAL*
*Generated by: Claude Opus 4.5*
