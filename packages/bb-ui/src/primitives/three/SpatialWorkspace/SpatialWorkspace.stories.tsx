import type { Meta, StoryObj } from "@storybook/react";
import { SpatialWorkspace } from "./SpatialWorkspace";
import type { Job, Node, Receipt, Dispute, TrustTier } from "@backbay/contract";

const meta: Meta<typeof SpatialWorkspace> = {
  title: "Dashboard/SpatialWorkspace",
  component: SpatialWorkspace,
  parameters: {
    layout: "fullscreen",
    backgrounds: { default: "dark" },
  },
  tags: ["autodocs"],
  argTypes: {
    autoRotate: {
      control: "boolean",
    },
    currentTrustTier: {
      control: "select",
      options: ["bronze", "silver", "gold"],
    },
  },
};

export default meta;
type Story = StoryObj<typeof SpatialWorkspace>;

// Mock data generators
const createJob = (
  id: string,
  status: Job["status"],
  priority: number = 1
): Job => ({
  id,
  status,
  type: "render",
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  payload: { task: "Sample task" },
  priority,
  assignee_id: null,
  result: null,
});

const createNode = (
  id: string,
  type: Node["type"],
  status: Node["status"],
  trustTier: TrustTier
): Node => ({
  id,
  type,
  status,
  trust_tier: trustTier,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  endpoint: `https://node-${id}.example.com`,
  public_key: `pk_${id}`,
  metadata: {},
  capabilities: ["compute", "render", "verify"],
  uptime_percent: 95 + Math.random() * 5,
});

const createReceipt = (
  id: string,
  jobId: string,
  status: Receipt["status"]
): Receipt => ({
  id,
  job_id: jobId,
  node_id: `node-${id}`,
  status,
  created_at: new Date().toISOString(),
  result_hash: `hash_${id}`,
  signature: `sig_${id}`,
});

const createDispute = (
  id: string,
  jobId: string,
  status: Dispute["status"]
): Dispute => ({
  id,
  job_id: jobId,
  challenger_id: "challenger-1",
  defendant_id: "defendant-1",
  status,
  opened_at: new Date().toISOString(),
  resolved_at: null,
  reason: "Verification mismatch",
  evidence: {},
});

// Sample data sets
const sampleJobs: Job[] = [
  createJob("job-1", "running", 3),
  createJob("job-2", "running", 2),
  createJob("job-3", "completed", 1),
  createJob("job-4", "queued", 1),
  createJob("job-5", "queued", 1),
  createJob("job-6", "blocked", 2),
  createJob("job-7", "completed", 1),
];

const sampleNodes: Node[] = [
  createNode("node-1", "operator", "online", "gold"),
  createNode("node-2", "operator", "online", "silver"),
  createNode("node-3", "fab", "online", "bronze"),
  createNode("node-4", "verifier", "online", "gold"),
  createNode("node-5", "verifier", "degraded", "silver"),
  createNode("node-6", "relay", "online", "bronze"),
  createNode("node-7", "operator", "offline", "bronze"),
];

const sampleReceipts: Receipt[] = [
  createReceipt("receipt-1", "job-1", "pending"),
  createReceipt("receipt-2", "job-1", "passed"),
  createReceipt("receipt-3", "job-2", "pending"),
  createReceipt("receipt-4", "job-3", "passed"),
  createReceipt("receipt-5", "job-3", "passed"),
];

const sampleDisputes: Dispute[] = [
  createDispute("dispute-1", "job-6", "open"),
];

export const Default: Story = {
  args: {
    jobs: sampleJobs,
    nodes: sampleNodes,
    receipts: sampleReceipts,
    disputes: sampleDisputes,
    currentTrustTier: "silver",
    autoRotate: true,
    style: { width: "100%", height: "600px" },
  },
};

export const BronzeTier: Story = {
  args: {
    jobs: sampleJobs,
    nodes: sampleNodes,
    receipts: sampleReceipts,
    disputes: sampleDisputes,
    currentTrustTier: "bronze",
    autoRotate: true,
    style: { width: "100%", height: "600px" },
  },
};

export const SilverTier: Story = {
  args: {
    jobs: sampleJobs,
    nodes: sampleNodes,
    receipts: sampleReceipts,
    disputes: sampleDisputes,
    currentTrustTier: "silver",
    autoRotate: true,
    style: { width: "100%", height: "600px" },
  },
};

export const GoldTier: Story = {
  args: {
    jobs: sampleJobs,
    nodes: sampleNodes,
    receipts: sampleReceipts,
    disputes: sampleDisputes,
    currentTrustTier: "gold",
    autoRotate: true,
    style: { width: "100%", height: "600px" },
  },
};

export const JobsOnly: Story = {
  args: {
    jobs: sampleJobs,
    nodes: [],
    receipts: [],
    disputes: [],
    currentTrustTier: "silver",
    filters: {
      showJobs: true,
      showNodes: false,
      showReceipts: false,
      showDisputes: false,
      showTrustRings: true,
    },
    autoRotate: true,
    style: { width: "100%", height: "600px" },
  },
};

export const NodesOnly: Story = {
  args: {
    jobs: [],
    nodes: sampleNodes,
    receipts: [],
    disputes: [],
    currentTrustTier: "silver",
    filters: {
      showJobs: false,
      showNodes: true,
      showReceipts: false,
      showDisputes: false,
      showTrustRings: true,
    },
    autoRotate: true,
    style: { width: "100%", height: "600px" },
  },
};

export const FilteredByStatus: Story = {
  args: {
    jobs: sampleJobs,
    nodes: sampleNodes,
    receipts: sampleReceipts,
    disputes: sampleDisputes,
    currentTrustTier: "silver",
    filters: {
      showJobs: true,
      showNodes: true,
      showReceipts: true,
      showDisputes: true,
      showTrustRings: true,
      jobStatuses: ["running", "blocked"],
      nodeStatuses: ["online"],
    },
    autoRotate: true,
    style: { width: "100%", height: "600px" },
  },
};

export const WithoutTrustRings: Story = {
  args: {
    jobs: sampleJobs,
    nodes: sampleNodes,
    receipts: sampleReceipts,
    disputes: sampleDisputes,
    currentTrustTier: "silver",
    filters: {
      showJobs: true,
      showNodes: true,
      showReceipts: true,
      showDisputes: true,
      showTrustRings: false,
    },
    autoRotate: true,
    style: { width: "100%", height: "600px" },
  },
};

export const StaticView: Story = {
  args: {
    jobs: sampleJobs,
    nodes: sampleNodes,
    receipts: sampleReceipts,
    disputes: sampleDisputes,
    currentTrustTier: "silver",
    autoRotate: false,
    style: { width: "100%", height: "600px" },
  },
};

export const Empty: Story = {
  args: {
    jobs: [],
    nodes: [],
    receipts: [],
    disputes: [],
    currentTrustTier: "bronze",
    autoRotate: true,
    style: { width: "100%", height: "600px" },
  },
};

// Busy network simulation
const busyJobs = Array.from({ length: 15 }, (_, i) =>
  createJob(
    `job-${i}`,
    ["queued", "running", "completed", "blocked"][i % 4] as Job["status"],
    (i % 3) + 1
  )
);

const busyNodes = Array.from({ length: 12 }, (_, i) =>
  createNode(
    `node-${i}`,
    ["operator", "fab", "verifier", "relay"][i % 4] as Node["type"],
    ["online", "degraded", "offline"][i % 3] as Node["status"],
    ["bronze", "silver", "gold"][i % 3] as TrustTier
  )
);

export const BusyNetwork: Story = {
  args: {
    jobs: busyJobs,
    nodes: busyNodes,
    receipts: busyJobs
      .filter((j) => j.status === "running" || j.status === "completed")
      .flatMap((j) => [
        createReceipt(`${j.id}-r1`, j.id, "pending"),
        createReceipt(`${j.id}-r2`, j.id, "passed"),
      ]),
    disputes: [],
    currentTrustTier: "gold",
    autoRotate: true,
    style: { width: "100%", height: "700px" },
  },
};
