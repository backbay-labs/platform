import type { Meta, StoryObj } from "@storybook/react-vite";
import { Badge } from "./Badge";

/**
 * Badge component for displaying status indicators and labels.
 *
 * Supports semantic status values that automatically map to appropriate colors:
 * - `success`/`done`/`ready` → Green
 * - `failed`/`fail`/`blocked`/`escalated` → Red
 * - `running` → Accent color (animated)
 */
const meta = {
  title: "UI/Badge",
  component: Badge,
  parameters: {
    layout: "centered",
  },
  tags: ["autodocs"],
  argTypes: {
    status: {
      control: "select",
      options: [
        undefined,
        "ready",
        "done",
        "success",
        "failed",
        "fail",
        "blocked",
        "running",
        "escalated",
      ],
      description: "Semantic status that maps to variant colors",
    },
    children: {
      control: "text",
      description: "Badge content",
    },
  },
} satisfies Meta<typeof Badge>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Default badge without status
 */
export const Default: Story = {
  args: {
    children: "Badge",
  },
};

/**
 * Success status - for completed/passed states
 */
export const Success: Story = {
  args: {
    status: "success",
    children: "PASSED",
  },
};

/**
 * Done status - for completed tasks
 */
export const Done: Story = {
  args: {
    status: "done",
    children: "Done",
  },
};

/**
 * Running status - for in-progress states
 */
export const Running: Story = {
  args: {
    status: "running",
    children: "Running",
  },
};

/**
 * Failed status - for error states
 */
export const Failed: Story = {
  args: {
    status: "failed",
    children: "FAILED",
  },
};

/**
 * Blocked status - for blocked tasks
 */
export const Blocked: Story = {
  args: {
    status: "blocked",
    children: "Blocked",
  },
};

/**
 * All status variants displayed together
 */
export const AllStatuses: Story = {
  render: () => (
    <div style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap" }}>
      <Badge status="ready">Ready</Badge>
      <Badge status="running">Running</Badge>
      <Badge status="success">Success</Badge>
      <Badge status="done">Done</Badge>
      <Badge status="failed">Failed</Badge>
      <Badge status="blocked">Blocked</Badge>
      <Badge status="escalated">Escalated</Badge>
    </div>
  ),
};

/**
 * Kernel status badges as used in the app
 */
export const KernelStatuses: Story = {
  render: () => (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
      <div style={{ display: "flex", gap: "var(--space-3)", alignItems: "center" }}>
        <Badge status="running">GENERATING</Badge>
        <span style={{ color: "var(--text-secondary)" }}>Workcell is actively processing</span>
      </div>
      <div style={{ display: "flex", gap: "var(--space-3)", alignItems: "center" }}>
        <Badge status="success">PASSED</Badge>
        <span style={{ color: "var(--text-secondary)" }}>All quality gates passed</span>
      </div>
      <div style={{ display: "flex", gap: "var(--space-3)", alignItems: "center" }}>
        <Badge status="failed">FAILED</Badge>
        <span style={{ color: "var(--text-secondary)" }}>Quality gate failed</span>
      </div>
      <div style={{ display: "flex", gap: "var(--space-3)", alignItems: "center" }}>
        <Badge status="blocked">BLOCKED</Badge>
        <span style={{ color: "var(--text-secondary)" }}>Waiting for dependencies</span>
      </div>
    </div>
  ),
};
