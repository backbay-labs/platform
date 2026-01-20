# CyberOps Visualization Suite

A comprehensive suite of 3D cybersecurity visualization components for BackBay, enabling next-generation security operations center (SOC) interfaces, threat hunting environments, and red/blue team operational dashboards.

## Vision

Create the most visually stunning and functionally rich cybersecurity visualization library available - the kind of interfaces depicted in sci-fi films, but actually usable for real security operations. These components should work with real data from SIEMs, EDRs, and threat intel feeds while also being impressive enough for demos and training.

## Design Principles

1. **Functional Beauty** - Every visual element conveys meaningful data
2. **Real-time Ready** - All components support streaming data updates
3. **Composable** - Components work standalone or combined into scenes
4. **Themeable** - Support cyber, matrix, neon, terminal, and custom themes
5. **Accessible** - Keyboard navigation, screen reader support where possible
6. **Performant** - Handle thousands of nodes/events without degradation

---

## Component Inventory

### Foundation (Already Built)

| Component | Description | Status |
|-----------|-------------|--------|
| `SecurityShield` | Hexagonal force-field showing protection status | ✅ Complete |
| `ThreatRadar` | Rotating radar with threat detection visualization | ✅ Complete |
| `PermissionMatrix` | 3D grid of access permissions by role/resource | ✅ Complete |
| `AuditTrail` | Timeline of security events with type-based shapes | ✅ Complete |
| `SecurityDashboard` | Composite view combining Shield+Radar+Trail | ✅ Complete |

---

## Phase 1: Attack Surface & Network

### 1.1 NetworkTopology

**Purpose**: 3D visualization of network infrastructure with real-time traffic flows and attack path highlighting.

```typescript
interface NetworkNode {
  id: string;
  type: 'server' | 'workstation' | 'router' | 'firewall' | 'cloud' | 'iot' | 'mobile';
  hostname: string;
  ip: string;
  status: 'healthy' | 'warning' | 'compromised' | 'offline';
  os?: string;
  services: string[];
  vulnerabilities?: number;
  position?: [number, number, number]; // Auto-layout if not provided
}

interface NetworkEdge {
  id: string;
  source: string;
  target: string;
  protocol: 'tcp' | 'udp' | 'icmp' | 'http' | 'https' | 'ssh' | 'rdp' | 'smb';
  port?: number;
  bandwidth?: number; // bytes/sec for traffic visualization
  encrypted: boolean;
  status: 'active' | 'idle' | 'blocked' | 'suspicious';
}

interface NetworkTopologyProps {
  nodes: NetworkNode[];
  edges: NetworkEdge[];
  layout?: 'force' | 'hierarchical' | 'radial' | 'geographic';
  highlightPath?: string[]; // Node IDs to highlight as attack path
  selectedNode?: string;
  onNodeClick?: (node: NetworkNode) => void;
  onEdgeClick?: (edge: NetworkEdge) => void;
  showTraffic?: boolean;
  showLabels?: boolean;
  theme?: 'cyber' | 'matrix' | 'blueprint';
}
```

**Visual Design**:
- Nodes as 3D icons matching their type (server = rack, router = hub, etc.)
- Edges as glowing tubes with particle flow showing traffic direction
- Compromised nodes pulse red with warning halos
- Attack paths highlighted with animated red trace
- Hover reveals detailed node info panel
- Force-directed layout with manual override capability

---

### 1.2 AttackGraph

**Purpose**: Visualize attack chains using MITRE ATT&CK framework, showing technique progression through kill chain phases.

```typescript
interface AttackTechnique {
  id: string; // MITRE ID like T1566
  name: string;
  tactic: 'reconnaissance' | 'resource-development' | 'initial-access' |
          'execution' | 'persistence' | 'privilege-escalation' |
          'defense-evasion' | 'credential-access' | 'discovery' |
          'lateral-movement' | 'collection' | 'command-and-control' |
          'exfiltration' | 'impact';
  detected: boolean;
  confidence: number; // 0-1
  timestamp?: Date;
  evidence?: string[];
}

interface AttackChain {
  id: string;
  name: string;
  techniques: AttackTechnique[];
  actor?: string; // Threat actor attribution
  campaign?: string;
  status: 'active' | 'contained' | 'remediated';
}

interface AttackGraphProps {
  chains: AttackChain[];
  layout?: 'killchain' | 'matrix' | 'timeline';
  selectedTechnique?: string;
  onTechniqueClick?: (technique: AttackTechnique) => void;
  showMitreIds?: boolean;
  highlightDetected?: boolean;
  animateProgression?: boolean;
}
```

**Visual Design**:
- Kill chain phases as vertical columns (left to right progression)
- Techniques as glowing nodes within phase columns
- Chains as connected paths through techniques
- Detected techniques glow green, undetected amber
- Active attacks show animated progression pulse
- Matrix view shows full MITRE ATT&CK coverage

---

### 1.3 DataFlowSankey

**Purpose**: 3D Sankey diagram showing data movement through systems, highlighting exfiltration risks.

```typescript
interface DataFlowNode {
  id: string;
  name: string;
  type: 'source' | 'processor' | 'storage' | 'sink' | 'external';
  classification?: 'public' | 'internal' | 'confidential' | 'restricted';
  location?: 'on-prem' | 'cloud' | 'edge' | 'external';
}

interface DataFlow {
  id: string;
  source: string;
  target: string;
  volume: number; // Data volume for width
  classification: 'public' | 'internal' | 'confidential' | 'restricted';
  encrypted: boolean;
  anomalous?: boolean;
  protocol?: string;
}

interface DataFlowSankeyProps {
  nodes: DataFlowNode[];
  flows: DataFlow[];
  highlightClassification?: string;
  showAnomalies?: boolean;
  animateFlow?: boolean;
  onFlowClick?: (flow: DataFlow) => void;
}
```

**Visual Design**:
- Nodes as 3D blocks sized by throughput
- Flows as curved ribbons with width = volume
- Classification colors: green (public) → yellow → orange → red (restricted)
- Unencrypted flows have dashed/warning appearance
- Anomalous flows pulse with alert color
- Particles flow through ribbons showing direction

---

### 1.4 FirewallBarrier

**Purpose**: Visual representation of firewall rules as a force barrier with traffic flowing through or being blocked.

```typescript
interface FirewallRule {
  id: string;
  name: string;
  action: 'allow' | 'deny' | 'log';
  source: string; // CIDR or 'any'
  destination: string;
  port?: number | 'any';
  protocol: 'tcp' | 'udp' | 'icmp' | 'any';
  hits: number; // Rule hit count
  lastHit?: Date;
}

interface FirewallTraffic {
  id: string;
  source: string;
  destination: string;
  port: number;
  protocol: string;
  action: 'allowed' | 'blocked';
  timestamp: Date;
  ruleId?: string;
}

interface FirewallBarrierProps {
  rules: FirewallRule[];
  recentTraffic?: FirewallTraffic[];
  orientation?: 'vertical' | 'horizontal';
  showRuleLabels?: boolean;
  animateTraffic?: boolean;
  onRuleClick?: (rule: FirewallRule) => void;
  blockedColor?: string;
  allowedColor?: string;
}
```

**Visual Design**:
- Barrier as hexagonal grid force field (like SecurityShield but flat)
- Rules as segments/zones in the barrier
- Allow rules = green transparent sections
- Deny rules = red opaque sections with warning patterns
- Traffic as particles approaching barrier
- Allowed traffic passes through with green trail
- Blocked traffic explodes/sparks on impact
- High-traffic rules glow brighter

---

## Phase 2: Threat Hunting & Intelligence

### 2.1 ThreatHuntingArena

**Purpose**: Immersive 3D search space for exploring indicators of compromise (IOCs), with clustering and relationship visualization.

```typescript
interface IOC {
  id: string;
  type: 'ip' | 'domain' | 'hash' | 'url' | 'email' | 'filename' | 'registry' | 'mutex';
  value: string;
  confidence: number;
  severity: 'low' | 'medium' | 'high' | 'critical';
  source: string; // Intel feed source
  tags: string[];
  firstSeen: Date;
  lastSeen: Date;
  sightings: number;
  relatedIOCs?: string[]; // IDs of related IOCs
}

interface ThreatHuntingArenaProps {
  iocs: IOC[];
  searchQuery?: string;
  selectedIOC?: string;
  clustering?: 'type' | 'severity' | 'source' | 'temporal';
  showRelationships?: boolean;
  onIOCClick?: (ioc: IOC) => void;
  onIOCHover?: (ioc: IOC | null) => void;
  maxVisible?: number;
}
```

**Visual Design**:
- IOCs as floating particles in 3D space
- Shape by type (sphere=IP, cube=hash, pyramid=domain, etc.)
- Color by severity (green → yellow → orange → red)
- Size by sighting count
- Related IOCs connected by glowing threads
- Search highlights matching IOCs, dims others
- Clustering animates IOCs into groups
- Selected IOC expands with detail panel

---

### 2.2 MalwareAnalyzer

**Purpose**: Exploded view visualization of malware sample analysis showing components, behaviors, and indicators.

```typescript
interface MalwareComponent {
  id: string;
  name: string;
  type: 'packer' | 'loader' | 'payload' | 'c2-module' | 'persistence' |
        'evasion' | 'spreader' | 'data-stealer' | 'ransomware' | 'rootkit';
  description: string;
  techniques: string[]; // MITRE technique IDs
  confidence: number;
}

interface MalwareBehavior {
  id: string;
  category: 'file' | 'registry' | 'network' | 'process' | 'memory';
  action: string;
  target: string;
  suspicious: boolean;
  timestamp?: Date;
}

interface MalwareAnalyzerProps {
  sampleHash: string;
  sampleName?: string;
  components: MalwareComponent[];
  behaviors: MalwareBehavior[];
  iocs: IOC[];
  familyAttribution?: string;
  threatActor?: string;
  exploded?: boolean; // Exploded vs compact view
  onComponentClick?: (component: MalwareComponent) => void;
  animateExecution?: boolean; // Show execution flow
}
```

**Visual Design**:
- Central malware "core" as pulsing dark sphere
- Components orbit around core as distinct 3D shapes
- Exploded view spreads components apart with connection lines
- Behaviors shown as emanating particles/rays
- File behaviors = document icons floating out
- Network behaviors = signal waves
- Process behaviors = spawning spheres
- Execution flow animated as energy pulse through components
- IOCs displayed as orbiting indicators

---

### 2.3 IntelFeed

**Purpose**: Real-time threat intelligence feed visualization showing incoming intel items with source attribution.

```typescript
interface IntelItem {
  id: string;
  source: string; // Feed name
  type: 'ioc' | 'vulnerability' | 'campaign' | 'actor' | 'tool' | 'report';
  severity: 'info' | 'low' | 'medium' | 'high' | 'critical';
  title: string;
  summary?: string;
  timestamp: Date;
  relevance?: number; // 0-1 relevance to organization
  actionRequired?: boolean;
}

interface IntelSource {
  id: string;
  name: string;
  type: 'commercial' | 'osint' | 'isac' | 'government' | 'internal';
  reliability: number; // 0-1
  logo?: string;
}

interface IntelFeedProps {
  items: IntelItem[];
  sources: IntelSource[];
  maxItems?: number;
  filterSeverity?: string[];
  filterSources?: string[];
  onItemClick?: (item: IntelItem) => void;
  layout?: 'waterfall' | 'timeline' | 'grid';
  autoScroll?: boolean;
}
```

**Visual Design**:
- Waterfall: Items fall from top, stack at bottom
- Each source has a "pipe" items flow from
- Item cards with severity-colored borders
- Critical items have alarm animation
- Action required items pulse
- Timeline view shows temporal distribution
- Grid view for browsing/filtering
- Source reliability shown as pipe "health"

---

### 2.4 CorrelationEngine

**Purpose**: Visual SIEM correlation showing how disparate events connect into incidents.

```typescript
interface SecurityEvent {
  id: string;
  source: string; // Log source
  type: string; // Event type
  severity: 'info' | 'low' | 'medium' | 'high' | 'critical';
  timestamp: Date;
  rawLog?: string;
  parsed: Record<string, unknown>;
  entities: {
    type: 'user' | 'host' | 'ip' | 'file' | 'process';
    value: string;
  }[];
}

interface CorrelationRule {
  id: string;
  name: string;
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  eventPatterns: string[];
  timeWindow: number; // seconds
}

interface Correlation {
  id: string;
  ruleId: string;
  events: SecurityEvent[];
  confidence: number;
  timestamp: Date;
}

interface CorrelationEngineProps {
  events: SecurityEvent[];
  rules: CorrelationRule[];
  correlations: Correlation[];
  selectedCorrelation?: string;
  showRawEvents?: boolean;
  onCorrelationClick?: (correlation: Correlation) => void;
  onEventClick?: (event: SecurityEvent) => void;
  timeRange?: [Date, Date];
}
```

**Visual Design**:
- Events as particles flowing into central correlation sphere
- Events from same source share color
- Correlation rules as orbital rings around sphere
- When events match a rule, they're captured into the ring
- Correlated events connect with lightning/energy lines
- High-confidence correlations glow brighter
- Time scrubber to replay correlation discovery
- Exploded view shows event→rule→correlation flow

---

## Phase 3: Red Team / Offensive Operations

### 3.1 ExploitChain

**Purpose**: Visualize exploit/payload execution chain showing each stage of an attack.

```typescript
interface ExploitStage {
  id: string;
  name: string;
  type: 'delivery' | 'exploitation' | 'installation' | 'c2' | 'action';
  technique: string; // MITRE technique
  status: 'pending' | 'executing' | 'success' | 'failed' | 'detected';
  tool?: string;
  target?: string;
  duration?: number; // ms
  output?: string;
}

interface ExploitChainProps {
  stages: ExploitStage[];
  currentStage?: string;
  autoAdvance?: boolean;
  onStageClick?: (stage: ExploitStage) => void;
  showOutput?: boolean;
  speed?: number; // Animation speed multiplier
}
```

**Visual Design**:
- Stages as connected nodes in a chain/pipeline
- Pending = dim gray
- Executing = pulsing yellow with activity particles
- Success = solid green with checkmark
- Failed = red with X
- Detected = red with alarm icon
- Current stage highlighted with spotlight
- Progress bar/energy flow between stages
- Output panel shows stage results
- Failed stages show branching alternative paths

---

### 3.2 C2Constellation

**Purpose**: Command & Control infrastructure visualization showing implants, beacons, and communication channels.

```typescript
interface C2Server {
  id: string;
  type: 'teamserver' | 'redirector' | 'cdn' | 'domain-front';
  address: string;
  status: 'active' | 'dormant' | 'burned';
  protocol: 'http' | 'https' | 'dns' | 'smb' | 'custom';
  implantCount: number;
}

interface Implant {
  id: string;
  serverId: string;
  hostname: string;
  username?: string;
  os: string;
  arch: string;
  integrity: 'low' | 'medium' | 'high' | 'system';
  status: 'active' | 'dormant' | 'dead' | 'detected';
  lastCheckin: Date;
  tasks: number; // Pending tasks
}

interface C2ConstellationProps {
  servers: C2Server[];
  implants: Implant[];
  selectedImplant?: string;
  showBeacons?: boolean; // Show check-in animations
  onServerClick?: (server: C2Server) => void;
  onImplantClick?: (implant: Implant) => void;
  layout?: 'star' | 'hierarchical' | 'geographic';
}
```

**Visual Design**:
- C2 servers as central bright stars
- Redirectors as smaller relay points
- Implants as orbiting satellites around their server
- Beacon check-ins as light pulses traveling to server
- Active implants glow, dormant dim, dead = hollow
- Integrity level affects implant size/brightness
- Burned servers have warning halo
- Task queue shown as stacked indicators on implant
- Geographic layout plots on 3D globe/map

---

### 3.3 LateralMovementPath

**Purpose**: Visualize attack progression through a network showing compromised hosts and movement techniques.

```typescript
interface CompromisedHost {
  id: string;
  hostname: string;
  ip: string;
  domain?: string;
  compromiseTime: Date;
  technique: string; // How it was compromised
  credentials?: string[]; // Harvested creds
  isInitialAccess?: boolean;
  isObjective?: boolean;
}

interface Movement {
  id: string;
  sourceId: string;
  targetId: string;
  technique: string; // e.g., "Pass-the-Hash", "PSExec"
  timestamp: Date;
  success: boolean;
  detected?: boolean;
}

interface LateralMovementPathProps {
  hosts: CompromisedHost[];
  movements: Movement[];
  currentPosition?: string;
  objectiveHost?: string;
  onHostClick?: (host: CompromisedHost) => void;
  onMovementClick?: (movement: Movement) => void;
  animateProgression?: boolean;
  showTimeline?: boolean;
}
```

**Visual Design**:
- Network hosts as 3D building/server icons
- Compromised hosts glow red
- Initial access host has "entry" marker
- Objective host has "target" marker
- Movements as animated arrows/paths between hosts
- Failed movements shown as broken/faded paths
- Detected movements have alarm indicators
- Credential harvesting shown as "data extraction" effect
- Timeline mode replays the attack progression
- Current position has spotlight/highlight

---

### 3.4 PayloadForge

**Purpose**: Visual payload builder showing payload components, encoding layers, and delivery configuration.

```typescript
interface PayloadComponent {
  id: string;
  type: 'shellcode' | 'loader' | 'packer' | 'encoder' | 'stager' | 'implant';
  name: string;
  size: number; // bytes
  detected?: boolean; // AV detection status
  options: Record<string, unknown>;
}

interface PayloadConfig {
  id: string;
  name: string;
  components: PayloadComponent[];
  targetArch: 'x86' | 'x64' | 'arm' | 'arm64';
  targetOS: 'windows' | 'linux' | 'macos';
  deliveryMethod: 'exe' | 'dll' | 'ps1' | 'hta' | 'macro' | 'shellcode';
  c2Profile?: string;
  buildStatus: 'configuring' | 'building' | 'ready' | 'deployed';
}

interface PayloadForgeProps {
  config: PayloadConfig;
  availableComponents: PayloadComponent[];
  onComponentAdd?: (component: PayloadComponent) => void;
  onComponentRemove?: (componentId: string) => void;
  onBuild?: () => void;
  showDetectionStatus?: boolean;
}
```

**Visual Design**:
- Payload as central core being assembled
- Components as modular pieces that snap together
- Drag-and-drop from component palette
- Each layer wraps around the previous (like an onion)
- Encoder layers show scrambling animation
- Packer layers show compression effect
- AV detection shown as scanning beam
- Detected components glow red with warning
- Build process shows assembly animation
- Final payload pulses when ready

---

## Phase 4: Blue Team / Defensive Operations

### 4.1 HoneypotNetwork

**Purpose**: Visualization of decoy infrastructure showing honeypot status and attacker interactions.

```typescript
interface Honeypot {
  id: string;
  type: 'ssh' | 'rdp' | 'http' | 'smb' | 'database' | 'ics' | 'custom';
  name: string;
  ip: string;
  status: 'active' | 'triggered' | 'compromised' | 'offline';
  interactions: number;
  lastInteraction?: Date;
  capturedCredentials: number;
  capturedPayloads: number;
}

interface HoneypotInteraction {
  id: string;
  honeypotId: string;
  sourceIp: string;
  timestamp: Date;
  type: 'scan' | 'auth-attempt' | 'exploit' | 'shell' | 'data-access';
  details: string;
  captured?: string[]; // What was captured
}

interface HoneypotNetworkProps {
  honeypots: Honeypot[];
  interactions: HoneypotInteraction[];
  selectedHoneypot?: string;
  showInteractions?: boolean;
  onHoneypotClick?: (honeypot: Honeypot) => void;
  onInteractionClick?: (interaction: HoneypotInteraction) => void;
  layout?: 'network' | 'grid' | 'map';
}
```

**Visual Design**:
- Honeypots as glowing trap nodes (distinct from real assets)
- Type-specific icons (SSH = terminal, RDP = desktop, etc.)
- Triggered honeypots pulse with alert animation
- Attacker interactions shown as incoming projectiles
- Captured credentials/payloads shown as trapped objects
- "Web" effect connecting honeypots
- Attacker paths traced through the honeypot network
- Heat map overlay showing interaction density

---

### 4.2 EDRSentinel

**Purpose**: Endpoint Detection & Response status grid showing all endpoints with agent health and threat status.

```typescript
interface Endpoint {
  id: string;
  hostname: string;
  ip: string;
  os: 'windows' | 'macos' | 'linux';
  agentVersion: string;
  agentStatus: 'healthy' | 'degraded' | 'offline' | 'tampered';
  lastSeen: Date;
  threats: number; // Active threat count
  quarantined: number;
  policyCompliant: boolean;
  user?: string;
  department?: string;
}

interface EndpointAlert {
  id: string;
  endpointId: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  type: string;
  status: 'new' | 'investigating' | 'resolved';
  timestamp: Date;
}

interface EDRSentinelProps {
  endpoints: Endpoint[];
  alerts: EndpointAlert[];
  groupBy?: 'department' | 'os' | 'status' | 'none';
  selectedEndpoint?: string;
  onEndpointClick?: (endpoint: Endpoint) => void;
  onAlertClick?: (alert: EndpointAlert) => void;
  showOffline?: boolean;
  layout?: 'grid' | 'treemap' | 'force';
}
```

**Visual Design**:
- Endpoints as 3D computer/device icons
- Health status = glow color (green healthy, yellow degraded, gray offline, red tampered)
- OS-specific icon shapes
- Threat count shown as orbiting alert indicators
- Quarantined items shown as contained particles
- Non-compliant endpoints have warning badge
- Group view clusters endpoints by attribute
- Treemap view shows by department/count
- Alert pulses emanate from affected endpoints

---

### 4.3 QuarantineVault

**Purpose**: Visual representation of quarantined/contained threats showing isolation status and analysis queue.

```typescript
interface QuarantinedItem {
  id: string;
  type: 'file' | 'process' | 'network' | 'email' | 'url';
  name: string;
  hash?: string;
  source: string; // Where it was found
  quarantineTime: Date;
  threatType?: string;
  analysisStatus: 'pending' | 'analyzing' | 'complete';
  verdict?: 'malicious' | 'suspicious' | 'clean' | 'unknown';
  canRestore: boolean;
}

interface QuarantineVaultProps {
  items: QuarantinedItem[];
  selectedItem?: string;
  onItemClick?: (item: QuarantinedItem) => void;
  onRestore?: (item: QuarantinedItem) => void;
  onDelete?: (item: QuarantinedItem) => void;
  showAnalysis?: boolean;
  sortBy?: 'time' | 'type' | 'verdict' | 'source';
}
```

**Visual Design**:
- Vault as secure containment structure (hexagonal cells)
- Items as contained specimens in individual cells
- Type-specific specimen appearance
- Analysis in progress = scanning beam on cell
- Verdict colors: red (malicious), orange (suspicious), green (clean), gray (unknown)
- Pending items queue outside vault
- Restore action shows "release" animation
- Delete action shows "incineration" effect
- Total count and breakdown stats displayed

---

### 4.4 PatchHeatmap

**Purpose**: Vulnerability and patch status visualization across all assets.

```typescript
interface Asset {
  id: string;
  hostname: string;
  type: 'server' | 'workstation' | 'network' | 'application';
  os?: string;
  criticality: 'low' | 'medium' | 'high' | 'critical';
  lastPatched?: Date;
  vulnerabilities: {
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
  patchCompliance: number; // 0-1
  maintenanceWindow?: string;
}

interface PatchHeatmapProps {
  assets: Asset[];
  groupBy?: 'type' | 'criticality' | 'os' | 'compliance';
  metric?: 'vulnerabilities' | 'compliance' | 'age';
  selectedAsset?: string;
  onAssetClick?: (asset: Asset) => void;
  showLabels?: boolean;
  layout?: 'grid' | 'treemap' | 'sunburst';
}
```

**Visual Design**:
- Assets as cells in a heatmap grid
- Color by vulnerability severity or compliance %
- Red = critical vulns / low compliance
- Green = no vulns / full compliance
- Cell size by asset criticality
- Hover shows detailed vulnerability breakdown
- Treemap groups by attribute with nested boxes
- Sunburst shows hierarchical grouping
- Overdue patches have pulsing warning
- Click drills into asset detail

---

## Phase 5: Crypto & Data Security

### 5.1 EncryptionOrbit

**Purpose**: Visualization of encryption status, key lifecycle, and certificate management.

```typescript
interface CryptoKey {
  id: string;
  name: string;
  type: 'symmetric' | 'asymmetric' | 'certificate';
  algorithm: string;
  keySize: number;
  status: 'active' | 'expiring' | 'expired' | 'revoked' | 'pending';
  created: Date;
  expires?: Date;
  usage: 'encryption' | 'signing' | 'auth' | 'key-exchange';
  protectedAssets: number;
}

interface EncryptionOrbitProps {
  keys: CryptoKey[];
  selectedKey?: string;
  onKeyClick?: (key: CryptoKey) => void;
  showExpiring?: boolean;
  expiringThresholdDays?: number;
  layout?: 'orbital' | 'timeline' | 'hierarchy';
}
```

**Visual Design**:
- Central "vault" core representing key storage
- Keys orbit at different distances based on type
- Orbital speed based on usage frequency
- Status colors: green (active), yellow (expiring), red (expired/revoked)
- Key size affects visual size
- Protected assets shown as connected satellites
- Expiring keys have countdown timer
- Timeline view shows lifecycle progression
- Certificate chains shown as linked orbits

---

### 5.2 ZeroTrustPerimeter

**Purpose**: Dynamic visualization of zero trust boundaries showing identity verification and access decisions.

```typescript
interface TrustZone {
  id: string;
  name: string;
  level: 'untrusted' | 'semi-trusted' | 'trusted' | 'highly-trusted';
  resources: string[];
  requiredFactors: string[];
}

interface AccessRequest {
  id: string;
  userId: string;
  userName: string;
  resourceId: string;
  resourceName: string;
  timestamp: Date;
  factors: string[]; // Factors provided
  decision: 'allow' | 'deny' | 'challenge' | 'pending';
  riskScore: number; // 0-100
  anomalies?: string[];
}

interface ZeroTrustPerimeterProps {
  zones: TrustZone[];
  requests: AccessRequest[];
  selectedZone?: string;
  selectedRequest?: string;
  onZoneClick?: (zone: TrustZone) => void;
  onRequestClick?: (request: AccessRequest) => void;
  showRealtime?: boolean;
  layout?: 'concentric' | 'layered' | 'network';
}
```

**Visual Design**:
- Concentric trust rings (untrusted outside, highly-trusted center)
- Users/requests as particles approaching the perimeter
- Verification checkpoints at zone boundaries
- Allow = green pass-through animation
- Deny = red barrier block
- Challenge = yellow checkpoint with MFA prompt
- Risk score affects particle color/size
- Anomalies shown as warning indicators on request
- Resources positioned in appropriate zones
- Real-time request flow animation

---

### 5.3 DataClassificationNebula

**Purpose**: Visual map of data classification across storage systems showing sensitivity distribution.

```typescript
interface DataStore {
  id: string;
  name: string;
  type: 'database' | 'filesystem' | 'cloud' | 'endpoint' | 'email';
  location: string;
  totalSize: number; // bytes
  classification: {
    public: number;
    internal: number;
    confidential: number;
    restricted: number;
    unknown: number;
  };
  encrypted: boolean;
  lastScanned?: Date;
}

interface DataClassificationNebulaProps {
  stores: DataStore[];
  selectedStore?: string;
  onStoreClick?: (store: DataStore) => void;
  highlightClassification?: string;
  showUnclassified?: boolean;
  layout?: 'cluster' | 'bubble' | 'treemap';
}
```

**Visual Design**:
- Data stores as nebula clouds in space
- Cloud size = total data volume
- Cloud color blend based on classification mix
- Highly sensitive = red/orange glow
- Public = cool blue
- Unknown = gray with scan indicator
- Unencrypted sensitive data = warning pulse
- Drill into store shows classification breakdown
- Data "particles" within each cloud
- Connections show data flow between stores

---

### 5.4 BlockchainLedger

**Purpose**: Immutable audit log visualization using blockchain-style chain of records.

```typescript
interface LedgerBlock {
  id: string;
  index: number;
  timestamp: Date;
  hash: string;
  previousHash: string;
  events: {
    type: string;
    actor: string;
    action: string;
    resource: string;
    timestamp: Date;
  }[];
  verified: boolean;
  tampered?: boolean;
}

interface BlockchainLedgerProps {
  blocks: LedgerBlock[];
  selectedBlock?: string;
  onBlockClick?: (block: LedgerBlock) => void;
  showVerification?: boolean;
  highlightTampered?: boolean;
  layout?: 'chain' | 'spiral' | 'timeline';
  maxBlocks?: number;
}
```

**Visual Design**:
- Blocks as 3D cubes linked in a chain
- Hash visualization on block faces
- Verified blocks glow green
- Tampered blocks flash red with broken chain
- Events shown as contents inside block on select
- Chain extends into the distance (perspective)
- New blocks animate into existence
- Spiral layout for long chains
- Timeline view shows temporal distribution
- Block hover shows event preview

---

## Phase 6: Composite Scenes

### 6.1 SOCCommandCenter

**Purpose**: Full Security Operations Center environment combining multiple dashboards.

```typescript
interface SOCCommandCenterProps {
  // Data for sub-components
  networkData: NetworkTopologyProps;
  threatData: ThreatRadarProps;
  auditData: AuditTrailProps;
  alertData: SecurityDashboardProps;
  intelData: IntelFeedProps;

  // Layout
  layout?: 'standard' | 'compact' | 'expanded';

  // Interaction
  selectedPanel?: string;
  onPanelSelect?: (panel: string) => void;

  // Features
  showGlobalStatus?: boolean;
  enableVR?: boolean;
}
```

**Visual Design**:
- Multi-monitor wall arrangement in 3D
- Central threat radar as primary display
- Network topology on left wall
- Audit trail on right
- Intel feed as ticker/waterfall
- Global status bar across top
- Analyst workstation perspective
- Alert sounds/haptics for critical events
- VR mode for immersive experience

---

### 6.2 RedTeamWarRoom

**Purpose**: Offensive operations planning and execution environment.

```typescript
interface RedTeamWarRoomProps {
  // Data
  c2Data: C2ConstellationProps;
  exploitData: ExploitChainProps;
  lateralData: LateralMovementPathProps;
  payloadData: PayloadForgeProps;

  // Campaign
  campaignName: string;
  campaignStatus: 'planning' | 'active' | 'complete';
  objectives: { id: string; name: string; status: string }[];

  // Layout
  layout?: 'planning' | 'execution' | 'review';
}
```

**Visual Design**:
- Dark war room aesthetic
- Campaign objectives as target board
- C2 constellation as tactical map
- Exploit chain as mission plan
- Lateral movement as execution tracker
- Payload forge as equipment/armory
- Red accent lighting
- Achievement/objective completion celebrations

---

### 6.3 ThreatHuntingDen

**Purpose**: Analyst investigation environment for deep-dive threat hunting.

```typescript
interface ThreatHuntingDenProps {
  // Data
  huntingData: ThreatHuntingArenaProps;
  correlationData: CorrelationEngineProps;
  malwareData?: MalwareAnalyzerProps;

  // Investigation
  hypothesis?: string;
  findings: { id: string; description: string; evidence: string[] }[];

  // Layout
  layout?: 'investigation' | 'analysis' | 'reporting';
}
```

**Visual Design**:
- Detective's workspace aesthetic
- IOC hunting arena as main investigation space
- Correlation engine as connection board
- Evidence pinned around workspace
- Hypothesis/notes panel
- Timeline of investigation progress
- "Eureka" moment animations for discoveries

---

### 6.4 IncidentResponseBridge

**Purpose**: Active incident coordination view for response teams.

```typescript
interface IncidentResponseBridgeProps {
  // Incident
  incidentId: string;
  incidentName: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: 'detected' | 'triaging' | 'containing' | 'eradicating' | 'recovering' | 'closed';

  // Data
  affectedAssets: Endpoint[];
  attackChain?: AttackChain;
  timeline: AuditEvent[];
  containmentActions: { id: string; action: string; status: string }[];

  // Team
  responders: { id: string; name: string; role: string; status: string }[];

  // Layout
  layout?: 'overview' | 'containment' | 'forensics';
}
```

**Visual Design**:
- Ship's bridge aesthetic (Star Trek inspired)
- Incident status as main viewscreen
- Attack chain visualization on tactical display
- Affected assets as damage report
- Containment actions as actionable controls
- Team roster with status indicators
- Incident timer/clock
- Severity-based ambient lighting
- Communication channels panel

---

## Implementation Priority

### Wave 1 (Foundation) - 2 weeks
1. NetworkTopology
2. AttackGraph
3. FirewallBarrier
4. IntelFeed

### Wave 2 (Threat Hunting) - 2 weeks
1. ThreatHuntingArena
2. MalwareAnalyzer
3. CorrelationEngine
4. DataFlowSankey

### Wave 3 (Red Team) - 2 weeks
1. C2Constellation
2. ExploitChain
3. LateralMovementPath
4. PayloadForge

### Wave 4 (Blue Team) - 2 weeks
1. HoneypotNetwork
2. EDRSentinel
3. QuarantineVault
4. PatchHeatmap

### Wave 5 (Crypto & Data) - 1 week
1. EncryptionOrbit
2. ZeroTrustPerimeter
3. DataClassificationNebula
4. BlockchainLedger

### Wave 6 (Scenes) - 2 weeks
1. SOCCommandCenter
2. RedTeamWarRoom
3. ThreatHuntingDen
4. IncidentResponseBridge

---

## Technical Considerations

### Performance
- Use instanced meshes for large node counts (1000+)
- Implement LOD (Level of Detail) for distant objects
- Use web workers for layout calculations
- Implement virtualization for off-screen elements

### Accessibility
- Keyboard navigation for all interactive elements
- Screen reader announcements for state changes
- High contrast mode support
- Reduced motion mode

### Data Integration
- REST API adapters for common SIEM/EDR tools
- WebSocket support for real-time updates
- Mock data generators for demos
- Standardized data schemas

### Theming
- Cyber (default): Blue/cyan with dark background
- Matrix: Green on black, digital rain effects
- Neon: Vibrant multi-color, synthwave aesthetic
- Terminal: Monochrome green, CRT effect
- Custom: User-defined color palette

---

## File Structure

```
packages/bb-ui/src/primitives/three/
├── security/                    # Security components (existing)
│   ├── SecurityShield/
│   ├── ThreatRadar/
│   ├── PermissionMatrix/
│   ├── AuditTrail/
│   └── SecurityDashboard/
│
├── cyberops/                    # New CyberOps suite
│   ├── network/
│   │   ├── NetworkTopology/
│   │   ├── AttackGraph/
│   │   ├── DataFlowSankey/
│   │   └── FirewallBarrier/
│   │
│   ├── hunting/
│   │   ├── ThreatHuntingArena/
│   │   ├── MalwareAnalyzer/
│   │   ├── IntelFeed/
│   │   └── CorrelationEngine/
│   │
│   ├── redteam/
│   │   ├── ExploitChain/
│   │   ├── C2Constellation/
│   │   ├── LateralMovementPath/
│   │   └── PayloadForge/
│   │
│   ├── blueteam/
│   │   ├── HoneypotNetwork/
│   │   ├── EDRSentinel/
│   │   ├── QuarantineVault/
│   │   └── PatchHeatmap/
│   │
│   ├── crypto/
│   │   ├── EncryptionOrbit/
│   │   ├── ZeroTrustPerimeter/
│   │   ├── DataClassificationNebula/
│   │   └── BlockchainLedger/
│   │
│   └── scenes/
│       ├── SOCCommandCenter/
│       ├── RedTeamWarRoom/
│       ├── ThreatHuntingDen/
│       └── IncidentResponseBridge/
│
└── index.ts                     # Barrel exports
```

---

## Success Metrics

1. **Visual Impact**: Components should look like they belong in a sci-fi movie
2. **Functional Depth**: Each component conveys real, actionable security data
3. **Performance**: Handle 10,000 nodes at 60fps
4. **Composability**: Any component works standalone or in a scene
5. **Developer Experience**: Clear APIs, comprehensive docs, great Storybook stories
