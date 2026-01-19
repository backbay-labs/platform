import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { SpatialWorkspace } from "./SpatialWorkspace";
import type { Job, Node, Receipt, Dispute, TrustTier } from "@backbay/contract";
import type { WorkspaceSelection } from "./types";

// -----------------------------------------------------------------------------
// Mock Data Generators
// -----------------------------------------------------------------------------

function generateJobs(count: number): Job[] {
  const statuses = ["queued", "running", "completed", "blocked", "quarantine"] as const;
  const types = ["render", "verify", "anchor", "export", "generate"] as const;

  return Array.from({ length: count }, (_, i) => ({
    id: `job-${i}`,
    type: types[i % types.length],
    status: statuses[i % statuses.length],
    progress: Math.random() * 100,
    cost_estimate: Math.random() * 10,
    priority: ["low", "normal", "high"][i % 3] as "low" | "normal" | "high",
    created_at: new Date(Date.now() - Math.random() * 86400000).toISOString(),
    steps: [
      { index: 0, name: "Initialize", status: "completed" as const, duration_ms: 100 },
      { index: 1, name: "Process", status: i % 2 === 0 ? "running" as const : "pending" as const },
    ],
    logs: [],
  }));
}

function generateNodes(count: number): Node[] {
  const types = ["operator", "fab", "verifier", "relay"] as const;
  const tiers = ["bronze", "silver", "gold"] as const;
  const statuses = ["online", "online", "online", "degraded", "offline"] as const;

  return Array.from({ length: count }, (_, i) => ({
    id: `node-${i}`,
    type: types[i % types.length],
    trust_tier: tiers[i % tiers.length],
    status: statuses[i % statuses.length],
    uptime_percent: 95 + Math.random() * 5,
    joined_at: new Date(Date.now() - Math.random() * 86400000 * 30).toISOString(),
    runs_completed: Math.floor(Math.random() * 1000),
    capabilities: ["gpu", "storage", "network"].slice(0, (i % 3) + 1),
    policies: ["fair-use"],
    offers: [],
  }));
}

function generateReceipts(jobs: Job[]): Receipt[] {
  const statuses = ["pending", "passed", "failed"] as const;

  return jobs.flatMap((job, i) =>
    Array.from({ length: (i % 3) + 1 }, (_, j) => ({
      id: `receipt-${job.id}-${j}`,
      job_id: job.id,
      node_id: `node-${j % 4}`,
      status: statuses[(i + j) % statuses.length],
      created_at: new Date().toISOString(),
      hashes: {
        input: `0x${Math.random().toString(16).slice(2, 10)}`,
        output: `0x${Math.random().toString(16).slice(2, 10)}`,
        proof: `0x${Math.random().toString(16).slice(2, 10)}`,
      },
      policies: [{ policy_id: "fair-use", verified: true }],
      gates: [
        { gate_name: "quality", result: j % 2 === 0 ? "pass" : "fail" },
        { gate_name: "security", result: "pass" },
      ],
      anchors: [],
    }))
  );
}

function generateDisputes(receipts: Receipt[]): Dispute[] {
  return receipts
    .filter((r) => r.status === "failed")
    .slice(0, 2)
    .map((receipt, i) => ({
      id: `dispute-${i}`,
      receipt_id: receipt.id,
      status: i === 0 ? "pending" : "resolved",
      opened_at: new Date(Date.now() - i * 86400000).toISOString(),
      reason: "Gate verification failure",
    }));
}

// -----------------------------------------------------------------------------
// Meta
// -----------------------------------------------------------------------------

const meta = {
  title: "Three/SpatialWorkspace",
  component: SpatialWorkspace,
  tags: [],
  parameters: {
    layout: "fullscreen",
  },
  argTypes: {
    currentTrustTier: {
      control: "select",
      options: ["bronze", "silver", "gold"],
    },
    autoRotate: { control: "boolean" },
    enableZoom: { control: "boolean" },
    enablePan: { control: "boolean" },
  },
} satisfies Meta<typeof SpatialWorkspace>;

export default meta;
type Story = StoryObj<typeof meta>;

// -----------------------------------------------------------------------------
// Wrapper with State Management
// -----------------------------------------------------------------------------

interface WorkspaceWrapperProps {
  jobs: Job[];
  nodes: Node[];
  receipts: Receipt[];
  disputes: Dispute[];
  currentTrustTier: TrustTier;
  autoRotate?: boolean;
  height?: string;
}

function WorkspaceWrapper({
  jobs,
  nodes,
  receipts,
  disputes,
  currentTrustTier,
  autoRotate = true,
  height = "600px",
}: WorkspaceWrapperProps) {
  const [selection, setSelection] = useState<WorkspaceSelection[]>([]);
  const [hovered, setHovered] = useState<WorkspaceSelection | null>(null);

  return (
    <div style={{ height, width: "100%" }}>
      <SpatialWorkspace
        jobs={jobs}
        nodes={nodes}
        receipts={receipts}
        disputes={disputes}
        currentTrustTier={currentTrustTier}
        selection={selection}
        onSelectionChange={setSelection}
        hovered={hovered}
        onHoverChange={setHovered}
        autoRotate={autoRotate}
      />
    </div>
  );
}

// -----------------------------------------------------------------------------
// Stories
// -----------------------------------------------------------------------------

const defaultJobs = generateJobs(15);
const defaultNodes = generateNodes(8);
const defaultReceipts = generateReceipts(defaultJobs);
const defaultDisputes = generateDisputes(defaultReceipts);

/**
 * Full workspace with all components - jobs, nodes, receipts, and trust rings.
 */
export const Default: Story = {
  render: () => (
    <WorkspaceWrapper
      jobs={defaultJobs}
      nodes={defaultNodes}
      receipts={defaultReceipts}
      disputes={defaultDisputes}
      currentTrustTier="bronze"
    />
  ),
};

/**
 * Workspace for a silver tier user with more nodes.
 */
export const SilverTier: Story = {
  render: () => (
    <WorkspaceWrapper
      jobs={generateJobs(20)}
      nodes={generateNodes(12)}
      receipts={generateReceipts(generateJobs(20))}
      disputes={[]}
      currentTrustTier="silver"
    />
  ),
};

/**
 * Workspace for a gold tier operator with full activity.
 */
export const GoldTierOperator: Story = {
  render: () => (
    <WorkspaceWrapper
      jobs={generateJobs(30)}
      nodes={generateNodes(16)}
      receipts={generateReceipts(generateJobs(30))}
      disputes={generateDisputes(generateReceipts(generateJobs(30)))}
      currentTrustTier="gold"
    />
  ),
};

/**
 * Jobs only view - hide other components via filters.
 */
export const JobsOnly: Story = {
  render: () => {
    const [selection, setSelection] = useState<WorkspaceSelection[]>([]);

    return (
      <div style={{ height: "600px", width: "100%" }}>
        <SpatialWorkspace
          jobs={generateJobs(25)}
          nodes={[]}
          receipts={[]}
          disputes={[]}
          currentTrustTier="bronze"
          selection={selection}
          onSelectionChange={setSelection}
          filters={{
            showJobs: true,
            showNodes: false,
            showReceipts: false,
            showDisputes: false,
            showTrustRings: false,
          }}
          autoRotate={true}
        />
      </div>
    );
  },
};

/**
 * Nodes only view - network topology visualization.
 */
export const NodesOnly: Story = {
  render: () => {
    const [selection, setSelection] = useState<WorkspaceSelection[]>([]);

    return (
      <div style={{ height: "600px", width: "100%" }}>
        <SpatialWorkspace
          jobs={[]}
          nodes={generateNodes(12)}
          receipts={[]}
          disputes={[]}
          currentTrustTier="silver"
          selection={selection}
          onSelectionChange={setSelection}
          filters={{
            showJobs: false,
            showNodes: true,
            showReceipts: false,
            showDisputes: false,
            showTrustRings: true,
          }}
          autoRotate={true}
        />
      </div>
    );
  },
};

/**
 * Heavy load - many jobs and nodes to test performance.
 */
export const HeavyLoad: Story = {
  render: () => (
    <WorkspaceWrapper
      jobs={generateJobs(50)}
      nodes={generateNodes(20)}
      receipts={generateReceipts(generateJobs(50)).slice(0, 100)}
      disputes={[]}
      currentTrustTier="gold"
      autoRotate={false}
    />
  ),
  parameters: {
    docs: {
      description: {
        story: "Stress test with 50 jobs and 20 nodes. Auto-rotate disabled for better inspection.",
      },
    },
  },
};

/**
 * Empty workspace - new user state.
 */
export const EmptyWorkspace: Story = {
  render: () => (
    <WorkspaceWrapper
      jobs={[]}
      nodes={[]}
      receipts={[]}
      disputes={[]}
      currentTrustTier="bronze"
    />
  ),
  parameters: {
    docs: {
      description: {
        story: "Empty workspace showing only the trust rings - representing a new user state.",
      },
    },
  },
};

/**
 * Filtered by status - only running jobs.
 */
export const RunningJobsOnly: Story = {
  render: () => {
    const jobs = generateJobs(30);
    const [selection, setSelection] = useState<WorkspaceSelection[]>([]);

    return (
      <div style={{ height: "600px", width: "100%" }}>
        <SpatialWorkspace
          jobs={jobs}
          nodes={generateNodes(8)}
          receipts={generateReceipts(jobs)}
          disputes={[]}
          currentTrustTier="silver"
          selection={selection}
          onSelectionChange={setSelection}
          filters={{
            showJobs: true,
            showNodes: true,
            showReceipts: true,
            showDisputes: false,
            showTrustRings: true,
            jobStatuses: ["running"],
          }}
          autoRotate={true}
        />
      </div>
    );
  },
};

/**
 * Interactive selection demo.
 */
export const InteractiveSelection: Story = {
  render: () => {
    const jobs = generateJobs(10);
    const nodes = generateNodes(6);
    const [selection, setSelection] = useState<WorkspaceSelection[]>([]);
    const [hovered, setHovered] = useState<WorkspaceSelection | null>(null);

    return (
      <div className="relative" style={{ height: "600px", width: "100%" }}>
        <SpatialWorkspace
          jobs={jobs}
          nodes={nodes}
          receipts={generateReceipts(jobs)}
          disputes={[]}
          currentTrustTier="bronze"
          selection={selection}
          onSelectionChange={setSelection}
          hovered={hovered}
          onHoverChange={setHovered}
          autoRotate={false}
        />
        <div className="absolute top-4 left-4 bg-black/80 text-white text-xs font-mono p-3 rounded max-w-xs">
          <div className="text-white/60 mb-2">INSTRUCTIONS</div>
          <div className="text-white/40">
            - Click entities to select/deselect
            <br />
            - Drag to rotate camera
            <br />
            - Scroll to zoom
            <br />
            - Click background to clear selection
          </div>
        </div>
      </div>
    );
  },
  parameters: {
    docs: {
      description: {
        story: "Demonstrates click-to-select and hover interactions. Auto-rotate disabled for easier selection.",
      },
    },
  },
};
