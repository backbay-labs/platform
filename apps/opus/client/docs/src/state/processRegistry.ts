import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';
import type { OpusIconName } from '@/components/icons/OpusAppGlyph';

/**
 * Process definition for Opus docs desktop OS
 * Healthcare cluster: diagnostic engines, care protocols, compliance
 */
export interface ProcessDefinition {
  id: string;
  name: string;
  icon: OpusIconName;
  component: ComponentType<{ windowId: string; templateId?: string }>;
  defaultSize: { width: number; height: number };
  minSize?: { width: number; height: number };
  singleton?: boolean;
  kernel?: KernelProcessMapping;
}

export interface KernelProcessMapping {
  concept: string;
  dataSources: string[];
  eventTypes?: string[];
  notes?: string;
}

// Dynamic imports for code splitting
const DocsReader = dynamic(
  () => import('@/components/apps/DocsReader').then((mod) => mod.DocsReader),
  { ssr: false }
);

const ApiReference = dynamic(
  () => import('@/components/apps/ApiReference').then((mod) => mod.ApiReference),
  { ssr: false }
);

const Tutorials = dynamic(
  () => import('@/components/apps/Tutorials').then((mod) => mod.Tutorials),
  { ssr: false }
);

const About = dynamic(
  () => import('@/components/apps/About').then((mod) => mod.About),
  { ssr: false }
);

const AutoClinic = dynamic(
  () => import('@/components/apps/AutoClinic').then((mod) => mod.AutoClinic),
  { ssr: false }
);

const Protocols = dynamic(
  () => import('@/components/apps/Protocols').then((mod) => mod.Protocols),
  { ssr: false }
);

const Receipts = dynamic(
  () => import('@/components/apps/Receipts').then((mod) => mod.Receipts),
  { ssr: false }
);

const Sentinel = dynamic(
  () => import('@/components/apps/Sentinel').then((mod) => mod.Sentinel),
  { ssr: false }
);

const Conduit = dynamic(
  () => import('@/components/apps/Conduit').then((mod) => mod.Conduit),
  { ssr: false }
);

const Cohorts = dynamic(
  () => import('@/components/apps/Cohorts').then((mod) => mod.Cohorts),
  { ssr: false }
);

const RecoverForever = dynamic(
  () => import('@/components/apps/RecoverForever').then((mod) => mod.RecoverForever),
  { ssr: false }
);

const Deployments = dynamic(
  () => import('@/components/apps/Deployments').then((mod) => mod.Deployments),
  { ssr: false }
);

/**
 * Process registry for Opus healthcare documentation apps
 */
export const processDefinitions: ProcessDefinition[] = [
  {
    id: 'auto-clinic',
    name: 'Auto Clinic',
    icon: 'auto-clinic',
    component: AutoClinic,
    defaultSize: { width: 960, height: 640 },
    minSize: { width: 720, height: 520 },
    singleton: false,
    kernel: {
      concept: 'Active HSM executions',
      dataSources: ['CycleOrchestrator.execute()', 'hsm.transition events', '.cyntra/logs/events.jsonl'],
      eventTypes: ['hsm.transition'],
    },
  },
  {
    id: 'protocols',
    name: 'Protocols',
    icon: 'protocols',
    component: Protocols,
    defaultSize: { width: 900, height: 640 },
    minSize: { width: 700, height: 520 },
    singleton: false,
    kernel: {
      concept: 'Topology templates',
      dataSources: ['.cyntra/topologies/*.yaml'],
      notes: 'Template triggers map to multi-phase kernel workflows.',
    },
  },
  {
    id: 'receipts',
    name: 'Receipts',
    icon: 'receipts',
    component: Receipts,
    defaultSize: { width: 860, height: 600 },
    minSize: { width: 700, height: 480 },
    singleton: false,
    kernel: {
      concept: 'Verification proofs',
      dataSources: ['.cyntra/runs/<run_id>/proof.json', '.cyntra/runs/<run_id>/receipt.json'],
      eventTypes: ['gates.passed', 'gates.failed', 'issue.completed'],
    },
  },
  {
    id: 'sentinel',
    name: 'Sentinel',
    icon: 'sentinel',
    component: Sentinel,
    defaultSize: { width: 980, height: 640 },
    minSize: { width: 760, height: 520 },
    singleton: true,
    kernel: {
      concept: 'Verifier + security',
      dataSources: ['verifier.results', 'gate status', '.cyntra/logs/events.jsonl'],
      eventTypes: ['gates.passed', 'gates.failed', 'issue.failed'],
    },
  },
  {
    id: 'conduit',
    name: 'Conduit',
    icon: 'conduit',
    component: Conduit,
    defaultSize: { width: 940, height: 620 },
    minSize: { width: 720, height: 520 },
    singleton: true,
    kernel: {
      concept: 'Adapters + providers',
      dataSources: ['adapter registry', 'provider health', 'adapter.health events'],
      eventTypes: ['adapter.health'],
    },
  },
  {
    id: 'cohorts',
    name: 'Cohorts',
    icon: 'cohorts',
    component: Cohorts,
    defaultSize: { width: 920, height: 620 },
    minSize: { width: 720, height: 520 },
    singleton: false,
    kernel: {
      concept: 'Issue groups',
      dataSources: ['.beads/issues.jsonl', '.beads/deps.jsonl'],
      notes: 'Tag filtering drives cohort segmentation.',
    },
  },
  {
    id: 'recover-forever',
    name: 'Recover Forever',
    icon: 'recover-forever',
    component: RecoverForever,
    defaultSize: { width: 940, height: 620 },
    minSize: { width: 720, height: 520 },
    singleton: false,
  },
  {
    id: 'deployments',
    name: 'Deployments',
    icon: 'deployments',
    component: Deployments,
    defaultSize: { width: 980, height: 640 },
    minSize: { width: 760, height: 520 },
    singleton: true,
    kernel: {
      concept: 'Workcell manager',
      dataSources: ['.workcells/', 'kernel workcell status'],
      eventTypes: ['workcell.started', 'workcell.completed', 'workcell.failed'],
    },
  },
  {
    id: 'docs',
    name: 'Clinical Documentation',
    icon: 'docs',
    component: DocsReader,
    defaultSize: { width: 800, height: 600 },
    minSize: { width: 600, height: 400 },
    singleton: false,
  },
  {
    id: 'api',
    name: 'API Reference',
    icon: 'api',
    component: ApiReference,
    defaultSize: { width: 900, height: 650 },
    minSize: { width: 700, height: 500 },
    singleton: true,
  },
  {
    id: 'tutorials',
    name: 'Diagnostic Tutorials',
    icon: 'tutorials',
    component: Tutorials,
    defaultSize: { width: 750, height: 550 },
    minSize: { width: 550, height: 400 },
    singleton: false,
  },
  {
    id: 'about',
    name: 'About Opus',
    icon: 'about',
    component: About,
    defaultSize: { width: 500, height: 420 },
    minSize: { width: 400, height: 320 },
    singleton: true,
  },
];

/**
 * Desktop icon configuration
 */
export interface DesktopIconConfig {
  id: string;
  processId: string;
  label: string;
  icon: OpusIconName;
  templateId?: string;
}

export const desktopIcons: DesktopIconConfig[] = [
  { id: 'auto-clinic', processId: 'auto-clinic', label: 'Auto Clinic', icon: 'auto-clinic' },
  { id: 'protocols', processId: 'protocols', label: 'Protocols', icon: 'protocols' },
  { id: 'receipts', processId: 'receipts', label: 'Receipts', icon: 'receipts' },
  { id: 'sentinel', processId: 'sentinel', label: 'Sentinel', icon: 'sentinel' },
  { id: 'conduit', processId: 'conduit', label: 'Conduit', icon: 'conduit' },
  { id: 'cohorts', processId: 'cohorts', label: 'Cohorts', icon: 'cohorts' },
  { id: 'recover-forever', processId: 'recover-forever', label: 'Recover Forever', icon: 'recover-forever' },
  { id: 'deployments', processId: 'deployments', label: 'Deployments', icon: 'deployments' },
  { id: 'getting-started', processId: 'docs', label: 'Getting Started', icon: 'docs' },
  { id: 'care-protocols', processId: 'docs', label: 'Care Protocols', icon: 'protocols' },
  { id: 'api-reference', processId: 'api', label: 'API Reference', icon: 'api' },
  { id: 'tutorials', processId: 'tutorials', label: 'Tutorials', icon: 'tutorials' },
  { id: 'about', processId: 'about', label: 'About', icon: 'about' },
];

/**
 * Taskbar pinned apps
 */
export const pinnedApps: DesktopIconConfig[] = [
  { id: 'docs-pinned', processId: 'docs', label: 'Docs', icon: 'docs' },
  { id: 'api-pinned', processId: 'api', label: 'API', icon: 'api' },
];

export interface FeaturedCard {
  id: string;
  title: string;
  description: string;
  type: string;
  trust: string;
  stats: string;
  icon: string;
  processId: string;
  templateId?: string;
}

export interface FeaturedRow {
  id: string;
  title: string;
  cards: FeaturedCard[];
}

export const featuredRows: FeaturedRow[] = [
  {
    id: 'featured-deployments',
    title: 'Featured Deployments',
    cards: [
      {
        id: 'auto-clinic-urgent',
        title: 'Auto Clinic: Urgent Care Starter',
        description: 'Triage + escalation + follow-up bundle.',
        type: 'Clinic',
        trust: 'Verified',
        stats: '2.4k installs · Updated 2d ago',
        icon: '🏥',
        processId: 'auto-clinic',
        templateId: 'urgent-care',
      },
      {
        id: 'recovery-30',
        title: 'Recovery Clinic: 30-Day Program',
        description: 'Check-ins, milestones, sponsor mesh.',
        type: 'Program',
        trust: 'Audited',
        stats: '980 installs · Updated 5d ago',
        icon: '♾️',
        processId: 'recover-forever',
        templateId: 'recovery-30',
      },
      {
        id: 'diabetes-followup',
        title: 'Chronic Care: Diabetes Follow-up',
        description: 'Labs reminders + adherence loop.',
        type: 'Clinic',
        trust: 'Verified',
        stats: '1.1k installs · Updated 1w ago',
        icon: '🩺',
        processId: 'auto-clinic',
        templateId: 'diabetes-followup',
      },
    ],
  },
  {
    id: 'protocol-packs',
    title: 'Verified Protocol Packs',
    cards: [
      {
        id: 'chest-pain',
        title: 'Chest Pain Pathway (v2.1)',
        description: 'High-risk triage with cardiology handoff.',
        type: 'Protocol Pack',
        trust: 'Verified',
        stats: '3.2k installs · Updated 3d ago',
        icon: '🫀',
        processId: 'protocols',
        templateId: 'chest-pain',
      },
      {
        id: 'med-rec',
        title: 'Medication Reconciliation Bundle',
        description: 'SOP + safety checks for med rec.',
        type: 'Protocol Pack',
        trust: 'Verified',
        stats: '2.1k installs · Updated 6d ago',
        icon: '💊',
        processId: 'protocols',
        templateId: 'med-rec',
      },
      {
        id: 'post-op',
        title: 'Post-Op Follow-up Workflow',
        description: 'Discharge, check-ins, and escalation.',
        type: 'Protocol Pack',
        trust: 'Audited',
        stats: '1.4k installs · Updated 8d ago',
        icon: '🩹',
        processId: 'protocols',
        templateId: 'post-op',
      },
    ],
  },
  {
    id: 'safety-enforcement',
    title: 'Safety & Enforcement',
    cards: [
      {
        id: 'contraindication',
        title: 'Sentinel: Contraindication Watcher',
        description: 'Blocks unsafe orders in real time.',
        type: 'Guardrail',
        trust: 'Verified',
        stats: '1.9k installs · Updated 2d ago',
        icon: '🛡️',
        processId: 'sentinel',
      },
      {
        id: 'consent-gate',
        title: 'Consent Gate: High-Risk Actions',
        description: 'Require consent receipts for escalation.',
        type: 'Guardrail',
        trust: 'Audited',
        stats: '1.3k installs · Updated 4d ago',
        icon: '🧾',
        processId: 'receipts',
      },
      {
        id: 'drift-monitor',
        title: 'Model Drift Monitor',
        description: 'Detects care-plan deviation.',
        type: 'Guardrail',
        trust: 'Experimental',
        stats: '620 installs · Updated 1w ago',
        icon: '📡',
        processId: 'sentinel',
      },
    ],
  },
  {
    id: 'integrations',
    title: 'Integrations',
    cards: [
      {
        id: 'fhir-relay',
        title: 'FHIR Relay: Import/Export',
        description: 'Bidirectional clinical data sync.',
        type: 'Integration',
        trust: 'Verified',
        stats: '2.7k installs · Updated 1d ago',
        icon: '🧬',
        processId: 'conduit',
      },
      {
        id: 'lab-pack',
        title: 'Lab Connector Pack',
        description: 'Validated lab mappings + alerts.',
        type: 'Integration',
        trust: 'Audited',
        stats: '1.6k installs · Updated 5d ago',
        icon: '🧪',
        processId: 'conduit',
      },
      {
        id: 'telehealth',
        title: 'Telehealth Session Adapter',
        description: 'Scheduling + visit summaries.',
        type: 'Integration',
        trust: 'Verified',
        stats: '980 installs · Updated 6d ago',
        icon: '📹',
        processId: 'conduit',
      },
    ],
  },
  {
    id: 'communities',
    title: 'Communities & Continuity',
    cards: [
      {
        id: 'recover-groups',
        title: 'Recover Forever: Group Rooms',
        description: 'Peer support + sponsor mesh.',
        type: 'Program',
        trust: 'Verified',
        stats: '1.2k installs · Updated 3d ago',
        icon: '♾️',
        processId: 'recover-forever',
      },
      {
        id: 'caregiver-program',
        title: 'Caregiver Program Template',
        description: 'Family coaching + escalation map.',
        type: 'Program',
        trust: 'Audited',
        stats: '840 installs · Updated 1w ago',
        icon: '🤝',
        processId: 'recover-forever',
        templateId: 'caregiver',
      },
      {
        id: 'relapse-prevention',
        title: 'Relapse Prevention Pack',
        description: 'Crisis playbooks + follow-ups.',
        type: 'Program',
        trust: 'Experimental',
        stats: '410 installs · Updated 2w ago',
        icon: '🧭',
        processId: 'recover-forever',
      },
    ],
  },
];
