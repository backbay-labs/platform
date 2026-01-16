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
  origin: {
    title: 'Origin',
    classification: 'LEVEL-III',
    icon: '◉',
    tagline: 'Premier platform for identity infrastructure',
    sections: [
      {
        id: 'overview',
        title: 'Overview',
        content: `Origin is Backbay Industries' foundational identity and authentication infrastructure. A cornerstone for secure digital interactions across all platforms.

The system provides enterprise-grade identity management while maintaining the flexibility required for modern distributed applications. Origin serves as the authentication backbone for both internal ventures and external partnerships.`,
      },
      {
        id: 'capabilities',
        title: 'Capabilities',
        content: `• Decentralized identity verification with zero-knowledge proofs
• Multi-factor authentication with hardware key support
• Cross-platform credential management and federation
• Enterprise SSO integration (SAML, OIDC, LDAP)
• Biometric authentication pipelines
• Session management and anomaly detection
• Audit logging with cryptographic attestation`,
      },
      {
        id: 'architecture',
        title: 'Architecture',
        content: `Origin employs a distributed architecture designed for resilience and scale:

CORE LAYER
├── Identity Provider (IdP)
├── Credential Store (HSM-backed)
├── Session Manager
└── Audit Engine

FEDERATION LAYER
├── SAML Bridge
├── OIDC Provider
├── LDAP Connector
└── Custom Protocol Adapters

VERIFICATION LAYER
├── ZK Proof Validator
├── Biometric Matcher
├── Risk Assessment Engine
└── Fraud Detection System`,
      },
      {
        id: 'integration',
        title: 'Integration',
        content: `Origin provides multiple integration pathways:

SDK AVAILABILITY
• JavaScript/TypeScript (npm)
• Python (pip)
• Go (modules)
• Rust (crates)

API ENDPOINTS
• REST API with OpenAPI 3.1 specification
• GraphQL interface for complex queries
• WebSocket streams for real-time events
• gRPC for high-performance backends`,
      },
      {
        id: 'status',
        title: 'Status',
        content: `DEPLOYMENT: Active Development
PHASE: Alpha
TARGET: Q2 2026

Current milestones:
☑ Core identity provider
☑ Basic credential management
☐ Federation layer
☐ Zero-knowledge integration
☐ Public beta release`,
      },
    ],
  },

  medica: {
    title: 'Medica',
    classification: 'LEVEL-II',
    icon: '⚕',
    tagline: 'Healthcare technology infrastructure',
    sections: [
      {
        id: 'overview',
        title: 'Overview',
        content: `Medica provides healthcare technology infrastructure connecting providers, patients, and systems through secure, HIPAA-compliant channels.

The platform enables seamless health data exchange while maintaining the highest standards of privacy and regulatory compliance. Medica serves as the digital nervous system for modern healthcare operations.`,
      },
      {
        id: 'capabilities',
        title: 'Capabilities',
        content: `• HIPAA-compliant data exchange and storage
• HL7 FHIR R4 native implementation
• Clinical decision support systems
• Patient engagement and portal platform
• Provider network management
• Claims processing integration
• Telehealth infrastructure
• Medical device data aggregation`,
      },
      {
        id: 'compliance',
        title: 'Compliance',
        content: `Medica maintains rigorous compliance standards:

CERTIFICATIONS
• HIPAA (Health Insurance Portability and Accountability Act)
• HITECH (Health Information Technology for Economic and Clinical Health)
• SOC 2 Type II
• ISO 27001

DATA HANDLING
• End-to-end encryption (AES-256)
• At-rest encryption (HSM-managed keys)
• Audit trails with tamper-evident logging
• Data residency controls
• Automatic PHI detection and masking`,
      },
      {
        id: 'networks',
        title: 'Networks',
        content: `Currently serving healthcare networks:

ACTIVE DEPLOYMENTS
├── Regional health systems: 8
├── Specialty practices: 42
├── Urgent care networks: 3
└── Telehealth providers: 7

PATIENT REACH
• 2.4M active patient records
• 890K monthly encounters processed
• 99.97% uptime (trailing 12 months)`,
      },
      {
        id: 'status',
        title: 'Status',
        content: `DEPLOYMENT: Production
NETWORKS: 12 active
UPTIME: 99.97%

Recent developments:
☑ FHIR R4 migration complete
☑ Telehealth module launched
☑ Patient portal v3.0 released
☐ AI diagnostic assistant (beta)
☐ Wearable integration expansion`,
      },
    ],
  },

  imperium: {
    title: 'Imperium',
    classification: 'LEVEL-IV',
    icon: '⚔',
    tagline: 'Strategic command platform for enterprise operations',
    sections: [
      {
        id: 'overview',
        title: 'Overview',
        content: `Imperium is the strategic command platform for enterprise operations. Centralized control for distributed systems, providing real-time visibility and automated response capabilities.

The platform serves as the nerve center for organizational operations, aggregating signals from across the technology stack and enabling coordinated action at scale.`,
      },
      {
        id: 'capabilities',
        title: 'Capabilities',
        content: `• Real-time operational dashboards with customizable views
• Automated incident detection and response
• Resource allocation optimization engine
• Compliance monitoring and reporting
• Multi-cloud infrastructure orchestration
• Cost management and forecasting
• Security operations center (SOC) integration
• Business continuity automation`,
      },
      {
        id: 'command-structure',
        title: 'Command Structure',
        content: `Imperium operates through hierarchical command layers:

STRATEGIC LAYER
└── Executive dashboards, KPI tracking, forecasting

TACTICAL LAYER
└── Team operations, sprint management, resource allocation

OPERATIONAL LAYER
└── Infrastructure control, deployment automation, monitoring

RESPONSE LAYER
└── Incident management, runbook execution, escalation

Each layer maintains appropriate access controls and audit requirements.`,
      },
      {
        id: 'integrations',
        title: 'Integrations',
        content: `Imperium aggregates data from:

INFRASTRUCTURE
• AWS, GCP, Azure (native APIs)
• Kubernetes clusters
• On-premise systems via agents

OBSERVABILITY
• Datadog, New Relic, Prometheus
• PagerDuty, OpsGenie
• Custom telemetry sources

BUSINESS SYSTEMS
• Salesforce, HubSpot
• Jira, Linear, Asana
• Slack, Teams, Discord`,
      },
      {
        id: 'status',
        title: 'Status',
        content: `DEPLOYMENT: Internal
CLASSIFICATION: LEVEL-IV
EXTERNAL RELEASE: Pending

Current state:
☑ Core command platform
☑ Multi-cloud integration
☑ Incident response automation
☐ AI-driven anomaly detection
☐ External customer release`,
      },
    ],
  },

  cod3x: {
    title: 'Cod3x',
    classification: 'PUBLIC',
    icon: '⟁',
    tagline: 'Open-source development toolkit',
    sections: [
      {
        id: 'overview',
        title: 'Overview',
        content: `Cod3x is an open-source development toolkit for building secure, auditable applications. Tools for the machine-spirit—designed to elevate code quality and security across projects.

The toolkit embodies our belief that security should be accessible to all developers, not just those with dedicated security teams.`,
      },
      {
        id: 'components',
        title: 'Components',
        content: `• Cryptographic primitives library (battle-tested implementations)
• Secure coding linters and static analyzers
• Audit trail generation and verification tools
• Compliance documentation generators
• Secret scanning and rotation utilities
• Dependency vulnerability tracking
• Code signing and verification
• Secure development templates`,
      },
      {
        id: 'packages',
        title: 'Packages',
        content: `Available packages:

@cod3x/crypto
└── Cryptographic primitives, key management

@cod3x/lint
└── Security-focused ESLint rules

@cod3x/audit
└── Audit trail generation

@cod3x/comply
└── Compliance report generators

@cod3x/secrets
└── Secret detection and management

@cod3x/templates
└── Secure project scaffolding`,
      },
      {
        id: 'repository',
        title: 'Repository',
        content: `SOURCE: github.com/backbay/cod3x
LICENSE: MIT

STATISTICS
• Stars: 2.4k
• Contributors: 47
• Weekly downloads: 12k

COMMUNITY
• Discord: discord.gg/cod3x
• Documentation: docs.cod3x.dev
• Examples: github.com/cod3x/examples`,
      },
      {
        id: 'status',
        title: 'Status',
        content: `VERSION: 2.3.1
LICENSE: MIT
MAINTENANCE: Active

Recent releases:
• v2.3.1 - Security patch for crypto module
• v2.3.0 - Added SBOM generation
• v2.2.0 - Python linter support
• v2.1.0 - Compliance report templates`,
      },
    ],
  },

  glia: {
    title: 'Glia',
    classification: 'PUBLIC',
    icon: '◇',
    tagline: 'Open-source framework for interconnected AI systems',
    sections: [
      {
        id: 'overview',
        title: 'Overview',
        content: `Glia is an open-source framework for building interconnected AI systems. Neural bridges for machine collaboration—enabling AI agents to coordinate, share context, and achieve goals beyond individual capability.

Named after glial cells that support and connect neurons, Glia provides the connective tissue for distributed AI architectures.`,
      },
      {
        id: 'components',
        title: 'Components',
        content: `• Agent orchestration framework
• Inter-model communication protocols
• Distributed inference coordination
• Memory and context sharing systems
• Tool use standardization (MCP-compatible)
• Multi-modal routing and fusion
• Evaluation and benchmarking harness
• Observability and debugging tools`,
      },
      {
        id: 'architecture',
        title: 'Architecture',
        content: `Glia operates through layered abstraction:

ORCHESTRATION LAYER
├── Task decomposition
├── Agent selection and routing
├── Result aggregation
└── Error recovery

COMMUNICATION LAYER
├── Message passing (async)
├── Shared memory spaces
├── Event broadcasting
└── State synchronization

EXECUTION LAYER
├── Model adapters (OpenAI, Anthropic, local)
├── Tool execution sandboxes
├── Resource management
└── Rate limiting and quotas`,
      },
      {
        id: 'repository',
        title: 'Repository',
        content: `SOURCE: github.com/backbay/glia
LICENSE: Apache 2.0

STATISTICS
• Stars: 1.8k
• Contributors: 23
• Weekly downloads: 4.2k

COMMUNITY
• Discord: discord.gg/glia-ai
• Documentation: glia.dev/docs
• Research: arxiv.org/glia-paper`,
      },
      {
        id: 'status',
        title: 'Status',
        content: `VERSION: 0.9.2
LICENSE: Apache 2.0
MAINTENANCE: Active

Roadmap:
☑ Core orchestration
☑ OpenAI/Anthropic adapters
☑ MCP tool compatibility
☐ v1.0 stable release
☐ Visual workflow builder
☐ Enterprise features`,
      },
    ],
  },

  aegis: {
    title: 'Aegis Net',
    classification: 'PUBLIC',
    icon: '⛊',
    tagline: 'Open-source security monitoring and threat detection',
    sections: [
      {
        id: 'overview',
        title: 'Overview',
        content: `Aegis Net is an open-source security monitoring and threat detection network. Shields for the digital realm—providing community-powered security intelligence and automated defense capabilities.

The project aggregates threat data from participating nodes to provide early warning and coordinated response to emerging threats.`,
      },
      {
        id: 'components',
        title: 'Components',
        content: `• Distributed threat intelligence aggregation
• Machine learning anomaly detection models
• Incident response automation playbooks
• Security event correlation engine
• Network traffic analysis tools
• Malware signature database
• Vulnerability tracking and alerting
• SIEM integration connectors`,
      },
      {
        id: 'network',
        title: 'Network',
        content: `Aegis operates as a federated network:

NODE TYPES
├── Sentinel (full detection suite)
├── Observer (passive monitoring)
├── Relay (intelligence sharing)
└── Archive (historical analysis)

NETWORK STATISTICS
• Active nodes: 847
• Daily events processed: 2.1M
• Threat signatures: 142k
• Average detection time: 4.2 minutes`,
      },
      {
        id: 'repository',
        title: 'Repository',
        content: `SOURCE: github.com/backbay/aegis-net
LICENSE: GPL-3.0

STATISTICS
• Stars: 3.1k
• Contributors: 89
• Active deployments: 847

COMMUNITY
• Discord: discord.gg/aegis-sec
• Documentation: aegis-net.dev
• Threat feed: threats.aegis-net.dev`,
      },
      {
        id: 'status',
        title: 'Status',
        content: `VERSION: 1.4.0
LICENSE: GPL-3.0
MAINTENANCE: Active

Recent updates:
• v1.4.0 - ML model improvements
• v1.3.5 - SIEM connector expansion
• v1.3.0 - Kubernetes monitoring
• v1.2.0 - Cloud-native deployment`,
      },
    ],
  },
};

export function getDossier(documentId: string): DossierData {
  return dossiers[documentId] || dossiers.origin;
}
