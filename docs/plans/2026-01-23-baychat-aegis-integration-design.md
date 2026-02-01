# BayChat + Aegis Net Integration Design

**Version:** 1.0.0
**Date:** 2026-01-23
**Status:** Approved for Implementation

---

## 1. Overview

BayChat is a decentralized chat application integrating P2P messaging with Aegis Net settlement. It combines:

- **P2P Messaging**: libp2p with Noise XX encryption (BitChat-inspired)
- **Cryptographic Identity**: Ed25519 keypairs as identity (no usernames/emails)
- **AI Sentinels**: Chat with AI assistants, responses are signed Run Capsules
- **Speakeasies**: Private group rooms with optional staking
- **Bounties**: Post tasks with escrowed rewards, settled via Aegis Net

The MVP is "The Backroom" - a single speakeasy demonstrating the full vertical.

---

## 2. Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         BAYCHAT CLIENT (Browser)                         │
│  ┌─────────────────────────────────────────────────────────────────────┐│
│  │ Identity Layer: Ed25519 keypair, sigil derivation, WebCrypto store ││
│  └─────────────────────────────────────────────────────────────────────┘│
│  ┌─────────────────────────────────────────────────────────────────────┐│
│  │ P2P Layer: libp2p-js, WebRTC, Gossipsub, Noise XX handshake        ││
│  └─────────────────────────────────────────────────────────────────────┘│
│  ┌─────────────────────────────────────────────────────────────────────┐│
│  │ UI Layer: React components for chat, bounties, verification         ││
│  └─────────────────────────────────────────────────────────────────────┘│
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │ Gossipsub
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                      SENTINEL GATEWAY (Server)                           │
│  ┌─────────────────────────────────────────────────────────────────────┐│
│  │ libp2p node subscribed to /backbay/speakeasy/* topics               ││
│  └─────────────────────────────────────────────────────────────────────┘│
│  ┌─────────────────────────────────────────────────────────────────────┐│
│  │ Request Processor: Verify signatures, rate limit, transform to issue││
│  └─────────────────────────────────────────────────────────────────────┘│
│  ┌─────────────────────────────────────────────────────────────────────┐│
│  │ Response Signer: Sign capsules with sentinel Ed25519 keys           ││
│  └─────────────────────────────────────────────────────────────────────┘│
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │ HTTP API
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         CYNTRA KERNEL                                    │
│  ┌─────────────────────────────────────────────────────────────────────┐│
│  │ Dispatch API: /api/issues/{id}/dispatch → workcell → toolchain      ││
│  └─────────────────────────────────────────────────────────────────────┘│
│  ┌─────────────────────────────────────────────────────────────────────┐│
│  │ Marketplace API: /api/market/* → offers, tasks, attestations        ││
│  └─────────────────────────────────────────────────────────────────────┘│
│  ┌─────────────────────────────────────────────────────────────────────┐│
│  │ Run Output: .cyntra/runs/{run_id}/proof.json (Run Capsule)          ││
│  └─────────────────────────────────────────────────────────────────────┘│
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         BASE L2 (Settlement)                             │
│  SpeakeasyRegistry.sol: Create rooms, stake/unstake                     │
│  SpeakeasyBounty.sol: Bounty escrow, claim, verify, settle              │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Identity System

### 3.1 Key Generation

```typescript
interface BayChatIdentity {
  publicKey: Uint8Array;        // Ed25519 public key (32 bytes)
  secretKey: Uint8Array;        // Ed25519 secret key (64 bytes)
  fingerprint: string;          // SHA256(publicKey) truncated to 16 hex chars
  sigil: SpeakeasySigil;        // Derived from fingerprint
  seedPhrase?: string[];        // BIP39 mnemonic for recovery
}
```

### 3.2 Sigil Derivation

Map fingerprint to one of 8 sigils (reuse existing SpeakeasyDirectory sigils):

```typescript
const SIGILS: SpeakeasySigil[] = ['diamond', 'eye', 'wave', 'crown', 'spiral', 'key', 'star', 'moon'];

function deriveSigil(fingerprint: string): SpeakeasySigil {
  const index = parseInt(fingerprint.slice(0, 2), 16) % SIGILS.length;
  return SIGILS[index];
}
```

### 3.3 Storage

- Primary: WebCrypto API (`crypto.subtle`) with non-extractable keys
- Backup: Encrypted export with user password
- Recovery: BIP39 seed phrase (24 words)

---

## 4. P2P Network Layer

### 4.1 libp2p Configuration

```typescript
const node = await createLibp2p({
  transports: [webRTC(), webSockets(), circuitRelayTransport()],
  connectionEncrypters: [noise()],
  streamMuxers: [yamux()],
  peerDiscovery: [
    bootstrap({ list: BOOTSTRAP_NODES }),
    pubsubPeerDiscovery(),
  ],
  services: {
    pubsub: gossipsub({
      emitSelf: false,
      gossipIncoming: true,
      fallbackToFloodsub: true,
    }),
    dht: kadDHT(),
    identify: identify(),
  },
});
```

### 4.2 Topic Structure

```
/backbay/speakeasy/<speakeasy-id>/messages    # Chat messages
/backbay/speakeasy/<speakeasy-id>/presence    # Online status
/backbay/speakeasy/<speakeasy-id>/bounties    # Bounty announcements
/backbay/sentinel/<sentinel-name>/requests    # Direct sentinel requests
```

### 4.3 Bootstrap Nodes

Initial discovery via Backbay-operated bootstrap nodes:

```typescript
const BOOTSTRAP_NODES = [
  '/dns4/relay1.backbay.network/tcp/443/wss/p2p/12D3KooW...',
  '/dns4/relay2.backbay.network/tcp/443/wss/p2p/12D3KooW...',
];
```

---

## 5. Message Types

### 5.1 Base Message

```typescript
interface BaseMessage {
  id: string;                   // SHA256(content + sender + timestamp)
  type: MessageType;
  sender: string;               // Ed25519 public key (hex)
  timestamp: number;            // Unix ms
  signature: string;            // Ed25519 signature (hex)
}

type MessageType =
  | 'chat'
  | 'sentinel_request'
  | 'sentinel_response'
  | 'bounty_created'
  | 'bounty_claimed'
  | 'bounty_submitted'
  | 'bounty_verified'
  | 'bounty_settled'
  | 'presence'
  | 'typing';
```

### 5.2 Chat Message

```typescript
interface ChatMessage extends BaseMessage {
  type: 'chat';
  content: string;              // Plaintext or encrypted
  replyTo?: string;             // Message ID being replied to
  mentions?: string[];          // Public keys of mentioned users
}
```

### 5.3 Sentinel Request

```typescript
interface SentinelRequest extends BaseMessage {
  type: 'sentinel_request';
  sentinel: string;             // 'opus' | 'baia' | 'alpha' | etc.
  prompt: string;
  context?: ChatMessage[];      // Recent messages for context
  evidenceTier?: EvidenceTier;  // Default T1
}
```

### 5.4 Sentinel Response

```typescript
interface SentinelResponse extends BaseMessage {
  type: 'sentinel_response';
  replyTo: string;              // Original request ID
  content: string;              // Response text
  capsuleId: string;            // SHA256 of proof.json
  capsuleUri: string;           // IPFS CID or vault URI
  evidenceTier: EvidenceTier;
  // Signature is over capsuleId, proving sentinel produced this
}

type EvidenceTier = 'T0' | 'T1' | 'T2' | 'T3';
```

### 5.5 Bounty Messages

```typescript
interface BountyCreated extends BaseMessage {
  type: 'bounty_created';
  bountyId: string;             // On-chain bounty ID
  description: string;
  reward: string;               // Wei amount
  deadline: number;             // Unix timestamp
  criteriaHash: string;         // IPFS CID of acceptance criteria
  escrowTx: string;             // Base L2 transaction hash
}

interface BountyClaimed extends BaseMessage {
  type: 'bounty_claimed';
  bountyId: string;
  claimer: string;              // Claimer's public key
  claimTx: string;
}

interface BountySubmitted extends BaseMessage {
  type: 'bounty_submitted';
  bountyId: string;
  capsuleId: string;
  capsuleUri: string;
  submitTx: string;
}

interface BountyVerified extends BaseMessage {
  type: 'bounty_verified';
  bountyId: string;
  verifier: string;
  verdict: 'approve' | 'reject';
  attestationTx: string;
}

interface BountySettled extends BaseMessage {
  type: 'bounty_settled';
  bountyId: string;
  winner: string;
  settlementTx: string;
}
```

---

## 6. Sentinel Integration

### 6.1 Sentinel Registry

```typescript
const SENTINELS: Record<string, SentinelConfig> = {
  opus: {
    name: 'Opus',
    publicKey: 'ed25519:...',   // Known public key
    toolchain: 'claude',
    description: 'General-purpose AI assistant',
    sigil: 'crown',
  },
  baia: {
    name: 'Baia',
    publicKey: 'ed25519:...',
    toolchain: 'claude',
    description: 'Sigil and ritual guidance',
    sigil: 'spiral',
  },
  alpha: {
    name: 'Alpha',
    publicKey: 'ed25519:...',
    toolchain: 'claude',
    description: 'Trading and market analysis',
    sigil: 'diamond',
  },
};
```

### 6.2 Request Flow

1. User sends `@opus help me debug this function`
2. Client detects mention, creates `SentinelRequest`
3. Signs with user's Ed25519 key
4. Publishes to Gossipsub topic
5. Sentinel Gateway receives, verifies signature
6. Creates Beads issue with metadata
7. Dispatches to kernel with `toolchain: "claude"`
8. Streams response back, signs with sentinel key
9. Publishes `SentinelResponse` to Gossipsub
10. Client receives, verifies sentinel signature, displays

### 6.3 Kernel Issue Format

```json
{
  "title": "BayChat: @opus help me debug this function",
  "body": "## Context\n[recent messages]\n\n## Prompt\nhelp me debug this function",
  "labels": ["baychat", "sentinel:opus", "speakeasy:backroom"],
  "dk_tool_hint": "claude",
  "dk_risk": "low",
  "metadata": {
    "baychat_msg_id": "abc123",
    "requester_pubkey": "ed25519:...",
    "speakeasy_id": "backroom",
    "evidence_tier": "T1"
  }
}
```

---

## 7. Speakeasy Membership

### 7.1 Tiers

| Tier | Stake Required | Capabilities |
|------|----------------|--------------|
| Lurker | 0 | Read-only |
| Member | 0.01 ETH | Post messages, request sentinels |
| Staked | 0.1 ETH | Claim bounties, vote on disputes |
| Verifier | 1.0 ETH | Verify capsules, earn fees |
| Founder | 10.0 ETH | Create speakeasy, set rules |

### 7.2 Contract Interface

```solidity
interface ISpeakeasyRegistry {
    struct Speakeasy {
        bytes32 id;
        bytes32 founderPubkeyHash;
        uint256 minStake;
        uint256 createdAt;
        bool active;
    }

    struct Member {
        bytes32 pubkeyHash;
        uint256 stake;
        uint256 joinedAt;
        bool isVerifier;
    }

    function createSpeakeasy(
        bytes32 pubkeyHash,
        uint256 minStake,
        bytes calldata signature
    ) external payable returns (bytes32 speakeasyId);

    function stake(
        bytes32 speakeasyId,
        bytes32 pubkeyHash,
        bytes calldata signature
    ) external payable;

    function unstake(
        bytes32 speakeasyId,
        bytes32 pubkeyHash,
        uint256 amount,
        bytes calldata signature
    ) external;  // 7-day delay

    function getStake(
        bytes32 speakeasyId,
        bytes32 pubkeyHash
    ) external view returns (uint256);

    function isVerifier(
        bytes32 speakeasyId,
        bytes32 pubkeyHash
    ) external view returns (bool);
}
```

---

## 8. Bounty System

### 8.1 Lifecycle

```
Created → Claimed → Submitted → Verified → Settled
    │         │          │          │
    └─expired └─expired  └─rejected └─challenged
```

### 8.2 Contract Interface

```solidity
interface ISpeakeasyBounty {
    struct Bounty {
        bytes32 id;
        bytes32 speakeasyId;
        bytes32 creatorPubkeyHash;
        uint256 reward;
        uint64 deadline;
        bytes32 criteriaHash;       // IPFS CID of gate config
        EvidenceTier evidenceTier;
        BountyStatus status;
        bytes32 claimerPubkeyHash;
        bytes32 capsuleId;
        uint256 createdAt;
    }

    enum BountyStatus {
        Open,
        Claimed,
        Submitted,
        Verified,
        Settled,
        Disputed,
        Expired,
        Refunded
    }

    enum EvidenceTier { T0, T1, T2, T3 }

    function createBounty(
        bytes32 speakeasyId,
        bytes32 criteriaHash,
        uint64 deadline,
        EvidenceTier tier,
        bytes calldata creatorSignature
    ) external payable returns (bytes32 bountyId);

    function claimBounty(
        bytes32 bountyId,
        bytes32 claimerPubkeyHash,
        bytes calldata signature
    ) external;

    function submitSolution(
        bytes32 bountyId,
        bytes32 capsuleId,
        string calldata capsuleUri,
        bytes calldata signature
    ) external;

    function attestSolution(
        bytes32 bountyId,
        bool approve,
        bytes calldata signature
    ) external;

    function settleBounty(bytes32 bountyId) external;

    function challengeSolution(
        bytes32 bountyId,
        bytes calldata evidence
    ) external payable;

    function refundExpired(bytes32 bountyId) external;
}
```

### 8.3 Settlement Distribution

| Recipient | Share |
|-----------|-------|
| Solver | 70% |
| Verifiers | 25% (split among quorum) |
| Protocol | 5% |

---

## 9. Verification System

### 9.1 Signature Verification

```typescript
async function verifySentinelResponse(response: SentinelResponse): Promise<VerificationResult> {
  // 1. Check sender is known sentinel
  const sentinel = Object.values(SENTINELS).find(s => s.publicKey === response.sender);
  if (!sentinel) return { valid: false, reason: 'unknown_sentinel' };

  // 2. Verify signature over capsuleId
  const message = new TextEncoder().encode(response.capsuleId);
  const signature = hexToBytes(response.signature);
  const publicKey = hexToBytes(response.sender.replace('ed25519:', ''));

  const valid = await ed25519.verify(signature, message, publicKey);
  if (!valid) return { valid: false, reason: 'invalid_signature' };

  return { valid: true, sentinel: sentinel.name };
}
```

### 9.2 Deep Verification (Optional)

For users who want to verify the actual execution:

```typescript
async function deepVerify(response: SentinelResponse): Promise<DeepVerificationResult> {
  // 1. Fetch capsule from IPFS
  const capsule = await fetchCapsule(response.capsuleUri);

  // 2. Verify capsuleId matches content
  const computedId = sha256(JSON.stringify(capsule));
  if (computedId !== response.capsuleId) {
    return { valid: false, reason: 'capsule_id_mismatch' };
  }

  // 3. Check gate results in capsule
  const gatesPassed = capsule.verifier_results.every(r => r.overall_verdict === 'pass');

  // 4. Optionally re-run gates locally
  // (expensive, only for high-value verification)

  return {
    valid: gatesPassed,
    gateResults: capsule.verifier_results,
    executionTrace: capsule.ledger_root,
  };
}
```

---

## 10. Package Structure

```
packages/
├── baychat-core/
│   ├── src/
│   │   ├── identity.ts         # Ed25519 key management
│   │   ├── sigil.ts            # Pubkey → sigil derivation
│   │   ├── signing.ts          # Message signing/verification
│   │   ├── encryption.ts       # Noise XX, optional Double Ratchet
│   │   └── index.ts
│   ├── package.json
│   └── tsconfig.json
│
├── baychat-net/
│   ├── src/
│   │   ├── node.ts             # libp2p setup
│   │   ├── discovery.ts        # DHT, bootstrap
│   │   ├── pubsub.ts           # Gossipsub wrapper
│   │   ├── relay.ts            # Message relay with TTL
│   │   ├── presence.ts         # Online status
│   │   ├── types.ts            # Message schemas
│   │   └── index.ts
│   ├── package.json
│   └── tsconfig.json
│
├── baychat-aegis/
│   ├── src/
│   │   ├── capsule.ts          # Run Capsule handling
│   │   ├── receipt.ts          # Receipt verification
│   │   ├── verification.ts     # Deep verification
│   │   ├── stake.ts            # Stake checking via RPC
│   │   ├── bounty.ts           # Bounty contract interactions
│   │   ├── contracts/          # ABIs
│   │   └── index.ts
│   ├── package.json
│   └── tsconfig.json
│
└── baychat-speakeasy/
    ├── src/
    │   ├── room.ts             # Speakeasy state management
    │   ├── membership.ts       # Tier calculation
    │   ├── moderation.ts       # Kick, ban, mute
    │   ├── sync.ts             # State sync for late joiners
    │   └── index.ts
    ├── package.json
    └── tsconfig.json

services/
└── sentinel-gateway/
    ├── src/
    │   ├── index.ts            # Entry point
    │   ├── node.ts             # libp2p server node
    │   ├── processor.ts        # Request → Issue
    │   ├── signer.ts           # Sentinel key management
    │   ├── streamer.ts         # Response streaming
    │   └── keys/               # Sentinel Ed25519 keys
    ├── package.json
    └── Dockerfile

contracts/
└── baychat/
    ├── src/
    │   ├── SpeakeasyRegistry.sol
    │   └── SpeakeasyBounty.sol
    ├── test/
    ├── script/
    └── foundry.toml

apps/backbay/client/web/src/components/apps/BayChat/
├── BayChat.tsx                 # Main container (existing)
├── index.ts                    # Exports (existing)
├── hooks/
│   ├── useIdentity.ts          # Identity management
│   ├── usePubsub.ts            # Gossipsub subscription
│   ├── useMessages.ts          # Message state
│   ├── useSentinel.ts          # Sentinel requests
│   ├── useBounties.ts          # Bounty state
│   └── useStake.ts             # Stake verification
├── components/
│   ├── MessageList.tsx         # Virtualized list
│   ├── MessageBubble.tsx       # Regular message
│   ├── SentinelBubble.tsx      # Sentinel response with badge
│   ├── VerificationBadge.tsx   # ✓ Signed | ⏳ Verifying | ✗ Failed
│   ├── BountyCard.tsx          # Bounty in chat
│   ├── BountyModal.tsx         # Create bounty
│   ├── BountyClaimModal.tsx    # Claim + execute
│   ├── MemberList.tsx          # Online members
│   ├── IdentitySetup.tsx       # First-run flow
│   └── StakeModal.tsx          # Stake management
├── stores/
│   ├── identity.ts             # Zustand store for identity
│   ├── messages.ts             # Message store
│   └── bounties.ts             # Bounty store
└── utils/
    ├── formatting.ts           # Time, pubkey display
    └── validation.ts           # Message validation
```

---

## 11. Implementation Phases

### Phase 1: Identity + P2P Foundation (Week 1)

**Deliverables:**
- [ ] `packages/baychat-core/` - Ed25519 identity, signing
- [ ] `packages/baychat-net/` - libp2p node, Gossipsub
- [ ] Basic chat UI sending/receiving P2P messages
- [ ] Sigil display based on pubkey

**Exit Criteria:**
- Two browser tabs can chat P2P
- Messages signed and verified
- Sigils render correctly

### Phase 2: Sentinel Integration (Week 2)

**Deliverables:**
- [ ] `services/sentinel-gateway/` - libp2p server, kernel integration
- [ ] Kernel chat endpoint (optimized for streaming)
- [ ] Sentinel key generation and management
- [ ] @mention detection and routing
- [ ] Response signing with sentinel keys

**Exit Criteria:**
- @opus responds with signed capsule
- Verification badge shows "Signed by Opus"
- Response streams token-by-token

### Phase 3: Verification + Staking (Week 3)

**Deliverables:**
- [ ] `packages/baychat-aegis/` - verification, stake checking
- [ ] `contracts/baychat/SpeakeasyRegistry.sol`
- [ ] Stake modal in UI
- [ ] Tier-based UI (lurker vs member vs verifier)
- [ ] Deep verification flow

**Exit Criteria:**
- Can stake ETH to speakeasy
- Stake tier shows in member list
- Can deep-verify a sentinel response

### Phase 4: Bounty Flow (Week 4)

**Deliverables:**
- [ ] `contracts/baychat/SpeakeasyBounty.sol`
- [ ] Bounty creation UI
- [ ] Bounty claim + execution flow
- [ ] Verification quorum UI
- [ ] Settlement display

**Exit Criteria:**
- Full bounty lifecycle works end-to-end
- Sentinel can claim and solve bounty
- Verifiers can approve/reject
- Settlement distributes funds correctly

---

## 12. Security Considerations

### 12.1 Key Security
- Private keys never leave WebCrypto storage
- Seed phrases shown once, never stored
- Optional hardware wallet integration (future)

### 12.2 Message Integrity
- All messages signed with Ed25519
- Replay protection via timestamp + nonce
- TTL prevents infinite propagation

### 12.3 Sentinel Trust
- Sentinel public keys hardcoded in client
- Responses verified against known keys
- Capsule content-addressed for immutability

### 12.4 Economic Security
- Bounty funds escrowed in contract
- Challenge mechanism for disputes
- Slashing for false attestations (Aegis Net)

---

## 13. Future Extensions

- **DMs**: Direct encrypted messages using Double Ratchet
- **Voice**: WebRTC audio channels in speakeasies
- **Mobile**: React Native client
- **Hardware Attestation**: TEE-based sentinel execution
- **ZK Proofs**: Private verification without revealing inputs
- **Cross-speakeasy**: Message bridging between rooms

---

## 14. Dependencies

### Client
- `libp2p` - P2P networking
- `@noble/ed25519` - Cryptography
- `viem` - Ethereum interactions
- `@tanstack/react-query` - Data fetching
- `zustand` - State management

### Server
- `libp2p` - P2P networking
- Node.js kernel API client

### Contracts
- Foundry
- OpenZeppelin (access control, reentrancy guard)

---

## 15. Open Questions

1. **Bootstrap node hosting**: Self-hosted vs. third-party?
2. **Message persistence**: Local-only vs. IPFS archive?
3. **Sentinel rate limiting**: Per-user vs. per-speakeasy?
4. **Dispute resolution**: Full Aegis escalation vs. simplified?

---

**Document Hash:** [Computed on commit]
**Approved by:** [Pending]
