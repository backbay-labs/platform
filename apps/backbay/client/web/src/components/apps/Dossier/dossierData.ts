export interface DossierSection {
  id: string;
  title: string;
  content: string;
}

export interface DossierData {
  title: string;
  classification: 'PUBLIC' | 'LEVEL-I' | 'LEVEL-II' | 'LEVEL-III' | 'LEVEL-IV';
  icon: string;
  tagline: string;
  sections: DossierSection[];
}

export const dossiers: Record<string, DossierData> = {
  alexandria: {
    title: 'Alexandria',
    classification: 'LEVEL-II',
    icon: '📚',
    tagline: 'Decentralized knowledge and learning marketplace',
    sections: [
      {
        id: 'overview',
        title: 'Overview',
        content: `Alexandria is the decentralized knowledge economy on Backbay. A marketplace where creators sell and lease knowledge seeds—complete agentic systems, training pipelines, and educational blueprints.

Build your own MCAT prep platform. Deploy a personalized tutoring system. License an entire curriculum. Alexandria makes institutional-grade learning infrastructure accessible to anyone.`,
      },
      {
        id: 'offerings',
        title: 'Offerings',
        content: `• Knowledge Seeds — Complete agentic training systems
• Curriculum Blueprints — End-to-end educational frameworks
• Assessment Engines — Adaptive testing and evaluation systems
• Tutoring Agents — Personalized learning companions
• Research Pipelines — Academic research automation
• Certification Systems — Verifiable credential issuance
• Content Libraries — Licensed educational materials`,
      },
      {
        id: 'economics',
        title: 'Economics',
        content: `MARKETPLACE STRUCTURE
├── One-time Purchase — Full ownership transfer
├── Lease Model — Time-bound licensing (monthly/annual)
├── Revenue Share — Percentage of downstream revenue
└── Staking — Lock tokens for priority access

CREATOR BENEFITS
• 85% revenue share on direct sales
• Royalties on derivative works
• Reputation staking multipliers
• Early access to platform features`,
      },
      {
        id: 'getting-started',
        title: 'Getting Started',
        content: `FOR BUYERS
1. Browse the Alexandria marketplace
2. Preview seed capabilities and reviews
3. Purchase or lease desired blueprints
4. Deploy to your own infrastructure
5. Customize and iterate

FOR CREATORS
1. Package your knowledge system
2. Define licensing terms
3. Submit for quality verification
4. Set pricing and royalty structure
5. Launch on marketplace`,
      },
      {
        id: 'status',
        title: 'Status',
        content: `CLUSTER STATUS: Active
LISTINGS: 847
24H VOLUME: 1.2M

Featured categories:
☑ Test Prep (MCAT, LSAT, GRE)
☑ Language Learning
☑ Technical Certification
☐ K-12 Curricula (coming soon)
☐ Corporate Training (coming soon)`,
      },
    ],
  },

  alpha: {
    title: 'Alpha',
    classification: 'LEVEL-III',
    icon: '📈',
    tagline: 'Decentralized marketplace for quantitative finance',
    sections: [
      {
        id: 'overview',
        title: 'Overview',
        content: `Alpha is where quants compete, collaborate, and commercialize. A decentralized marketplace for trading strategies, predictive models, and autonomous financial agents.

Lease your alpha. Sell your signals. Deploy self-managing portfolios. Alpha transforms proprietary trading systems into liquid, tradeable assets.`,
      },
      {
        id: 'offerings',
        title: 'Offerings',
        content: `• Signal Feeds — Real-time trading signals with track records
• Strategy Blueprints — Complete algorithmic trading systems
• Risk Models — Portfolio optimization and risk management
• Data Pipelines — Alternative data processing systems
• Execution Agents — Autonomous order execution
• Backtesting Frameworks — Historical strategy validation
• Hedge Fund Kits — Full stack fund infrastructure`,
      },
      {
        id: 'verification',
        title: 'Verification',
        content: `All strategies undergo cryptographic verification:

PERFORMANCE ATTESTATION
├── Audited track records (on-chain proofs)
├── Drawdown verification
├── Sharpe ratio attestation
└── Slippage modeling

RISK DISCLOSURE
├── Maximum historical drawdown
├── Correlation to major indices
├── Liquidity requirements
└── Capital constraints

Strategies without verification are clearly marked as UNAUDITED.`,
      },
      {
        id: 'economics',
        title: 'Economics',
        content: `PRICING MODELS
• Subscription — Fixed monthly/annual fee
• Performance Fee — Percentage of generated returns
• Hybrid — Base fee + performance incentive
• Auction — Competitive bidding for exclusive access

LEADERBOARD INCENTIVES
Top performers receive:
• Platform token rewards
• Reduced fees
• Featured placement
• Institutional deal flow`,
      },
      {
        id: 'status',
        title: 'Status',
        content: `CLUSTER STATUS: Active
LISTINGS: 234
24H VOLUME: 4.8M

Active categories:
☑ Crypto Momentum Strategies
☑ Statistical Arbitrage
☑ Options Flow Analysis
☑ Sentiment Signals
☐ Institutional Market Making (invite-only)`,
      },
    ],
  },

  opus: {
    title: 'Opus',
    classification: 'LEVEL-II',
    icon: '⚕',
    tagline: 'Decentralized healthcare infrastructure marketplace',
    sections: [
      {
        id: 'overview',
        title: 'Overview',
        content: `Opus is the healthcare cluster on Backbay. Deploy complete EHR systems. Launch recovery communities. Build telehealth platforms. Opus provides agentic blueprints for healthcare infrastructure.

HIPAA-compliant by design. Interoperable by default. Opus enables healthcare innovation without the infrastructure burden.`,
      },
      {
        id: 'offerings',
        title: 'Offerings',
        content: `• EHR Systems — Complete electronic health record deployments
• Practice Management — Scheduling, billing, patient engagement
• Telehealth Platforms — Video consultation infrastructure
• Recovery Communities — Peer support and tracking systems
• Clinical Decision Support — AI-assisted diagnosis tools
• Care Coordination — Multi-provider communication systems
• Patient Portals — Self-service health management`,
      },
      {
        id: 'compliance',
        title: 'Compliance',
        content: `All Opus blueprints include:

REGULATORY COMPLIANCE
├── HIPAA — Privacy and security controls
├── HITECH — Meaningful use requirements
├── 21 CFR Part 11 — Electronic records/signatures
└── State-specific requirements

DATA HANDLING
├── End-to-end encryption (AES-256)
├── Audit logging with tamper-evident trails
├── Data residency controls
└── Automatic PHI detection and masking

Compliance attestations verified by third-party auditors.`,
      },
      {
        id: 'deployment',
        title: 'Deployment',
        content: `DEPLOYMENT OPTIONS
• Cloud-hosted (Backbay infrastructure)
• Self-hosted (your cloud, your control)
• Hybrid (sensitive data on-premise)
• Edge (offline-capable deployments)

SUPPORT TIERS
• Community — Forum support, documentation
• Professional — Email support, SLA guarantees
• Enterprise — Dedicated support, custom development`,
      },
      {
        id: 'status',
        title: 'Status',
        content: `CLUSTER STATUS: Launching Soon
LISTINGS: 0
24H VOLUME: —

Roadmap:
☐ Beta program launch
☐ First EHR blueprints
☐ Compliance certification
☐ Public marketplace opening
☐ Enterprise partnerships`,
      },
    ],
  },

  kdot: {
    title: 'KDoT',
    classification: 'PUBLIC',
    icon: '⟁',
    tagline: 'Kernel Design of Thought — reasoning infrastructure',
    sections: [
      {
        id: 'overview',
        title: 'Overview',
        content: `KDoT (Kernel Design of Thought) is the reasoning kernel powering Backbay agents. An open protocol for structured thinking, chain-of-thought orchestration, and verifiable reasoning.

KDoT transforms opaque AI outputs into transparent, auditable thought processes. Every decision traceable. Every inference verifiable.`,
      },
      {
        id: 'capabilities',
        title: 'Capabilities',
        content: `• Thought Graphs — Structured representation of reasoning chains
• Verification Proofs — Cryptographic attestation of reasoning steps
• Tool Orchestration — Coordinated multi-tool execution
• Memory Management — Long-term context preservation
• Rollback & Replay — Debugging and analysis of thought processes
• Multi-Agent Coordination — Collaborative reasoning protocols
• Audit Trails — Complete reasoning transparency`,
      },
      {
        id: 'architecture',
        title: 'Architecture',
        content: `KDoT operates through layered abstraction:

THOUGHT LAYER
├── Chain-of-thought decomposition
├── Hypothesis generation
├── Evidence evaluation
└── Conclusion synthesis

EXECUTION LAYER
├── Tool invocation
├── State management
├── Error recovery
└── Progress tracking

VERIFICATION LAYER
├── Proof generation
├── Signature attestation
├── Audit logging
└── Replay validation`,
      },
      {
        id: 'integration',
        title: 'Integration',
        content: `NODE OPERATION
Run a KDoT node to:
• Process reasoning requests from the network
• Earn tokens for verified thought work
• Stake for priority job routing
• Participate in consensus verification

SDK AVAILABILITY
• TypeScript (@backbay/kdot)
• Python (kdot-py)
• Rust (kdot-rs)

API: WebSocket streaming + REST endpoints`,
      },
      {
        id: 'status',
        title: 'Status',
        content: `NODE STATUS: Active
NETWORK NODES: 1,247
DAILY INFERENCES: 2.4M

Recent developments:
☑ Core reasoning protocol
☑ Multi-model orchestration
☑ Proof generation v2
☐ Decentralized consensus
☐ Token incentive launch`,
      },
    ],
  },

  aegis: {
    title: 'Aegis',
    classification: 'PUBLIC',
    icon: '⛊',
    tagline: 'Decentralized security and cryptographic attestation',
    sections: [
      {
        id: 'overview',
        title: 'Overview',
        content: `Aegis is the security layer of Backbay. Run a node to protect your machine and cryptographically sign your production. Decentralized security monitoring meets verifiable computation.

Every output on Backbay can be traced to a verified execution environment. Aegis makes trust computable.`,
      },
      {
        id: 'capabilities',
        title: 'Capabilities',
        content: `• Execution Attestation — Proof of deterministic execution
• Threat Detection — Distributed anomaly monitoring
• Secret Management — Encrypted key storage and rotation
• Audit Logging — Tamper-evident execution trails
• Network Security — Federated threat intelligence
• Compliance Proofs — Regulatory attestation generation
• Identity Verification — Cryptographic operator authentication`,
      },
      {
        id: 'attestation',
        title: 'Attestation',
        content: `Aegis generates cryptographic proofs for:

EXECUTION PROOFS
├── Input hash
├── Environment fingerprint
├── Execution trace
└── Output hash

VERIFICATION CHAIN
├── Operator signature
├── Node attestation
├── Network consensus
└── On-chain anchor

Proofs are anchored to Solana for permanent verification.`,
      },
      {
        id: 'node-operation',
        title: 'Node Operation',
        content: `RUN AN AEGIS NODE
1. Install the Aegis daemon
2. Configure security policies
3. Register with the network
4. Begin processing attestation requests

TRUST TIERS
• Bronze — Basic attestation (new nodes)
• Silver — Verified uptime (30+ days)
• Gold — Staked operators (1000+ tokens)

Higher tiers receive priority routing and increased rewards.`,
      },
      {
        id: 'status',
        title: 'Status',
        content: `NODE STATUS: Active
NETWORK NODES: 892
DAILY ATTESTATIONS: 1.8M

Network statistics:
• Average attestation time: 340ms
• Network uptime: 99.97%
• Threat signatures: 147K
• False positive rate: 0.02%`,
      },
    ],
  },
};

export function getDossier(documentId: string): DossierData {
  return dossiers[documentId] || dossiers.alexandria;
}
