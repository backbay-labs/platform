/**
 * DockSystem Stories - Showcase the Agentic UI Dock
 */

import type { Meta, StoryObj } from "@storybook/react";
import type { CSSProperties, ReactNode } from "react";
import { DockProvider, DockSystem, useDock } from "./index";
import { useDockDemo, sampleActions, sampleChat, sampleSocial, sampleSessions } from "./useDockDemo";

// Wrapper to provide dock context
function DockWrapper({ children }: { children: ReactNode }) {
  return (
    <DockProvider>
      <div
        style={{
          width: "100vw",
          height: "100vh",
          background: "linear-gradient(180deg, #0a0a0f 0%, #12121a 100%)",
          position: "relative",
        }}
      >
        {children}
      </div>
    </DockProvider>
  );
}

// Demo content component
function DemoContent({ options }: { options: Parameters<typeof useDockDemo>[0] }) {
  useDockDemo(options);

  return (
    <div
      style={{
        padding: "2rem",
        color: "rgba(255, 255, 255, 0.7)",
        fontFamily: "system-ui, sans-serif",
      }}
    >
      <h1 style={{ color: "#d4af37", marginBottom: "1rem" }}>Cyntra Dock System</h1>
      <p style={{ marginBottom: "1rem" }}>
        Pluggable Agentic UI - Actions, Chat & Social
      </p>
      <p style={{ fontSize: "0.875rem", opacity: 0.6 }}>
        Look at the bottom dock bar for the demo controls and capsules.
      </p>
    </div>
  );
}

// Manual control component for stories
function ManualControls() {
  const { openCapsule, closeCapsule, capsules, setSessions } = useDock();

  const addAction = (index: number) => {
    if (index < sampleActions.length) {
      openCapsule(sampleActions[index]);
    }
  };

  return (
    <div
      style={{
        padding: "2rem",
        display: "flex",
        flexDirection: "column",
        gap: "1rem",
        color: "rgba(255, 255, 255, 0.7)",
        fontFamily: "system-ui, sans-serif",
      }}
    >
      <h1 style={{ color: "#d4af37", marginBottom: "0.5rem" }}>Dock Demo Controls</h1>

      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
        <button
          onClick={() => addAction(0)}
          style={buttonStyle("#f97316")}
        >
          + Critical Approval
        </button>
        <button
          onClick={() => addAction(1)}
          style={buttonStyle("#f97316")}
        >
          + Toolchain Choice
        </button>
        <button
          onClick={() => addAction(2)}
          style={buttonStyle("#f97316")}
        >
          + Clarification
        </button>
        <button
          onClick={() => addAction(3)}
          style={buttonStyle("#f97316")}
        >
          + Code Review
        </button>
        <button
          onClick={() => addAction(4)}
          style={buttonStyle("#f97316")}
        >
          + Input Required
        </button>
      </div>

      <div style={{ display: "flex", gap: "0.5rem" }}>
        <button
          onClick={() => openCapsule(sampleChat)}
          style={buttonStyle("#3b82f6")}
        >
          + Chat Capsule
        </button>
        <button
          onClick={() => openCapsule(sampleSocial)}
          style={buttonStyle("#ec4899")}
        >
          + Social Capsule
        </button>
      </div>

      <div style={{ display: "flex", gap: "0.5rem" }}>
        <button
          onClick={() => setSessions(sampleSessions)}
          style={buttonStyle("#22c55e")}
        >
          Add Sessions
        </button>
        <button
          onClick={() => setSessions([])}
          style={buttonStyle("#6b7280")}
        >
          Clear Sessions
        </button>
      </div>

      <div style={{ display: "flex", gap: "0.5rem" }}>
        <button
          onClick={() => capsules.forEach((c) => closeCapsule(c.id))}
          style={buttonStyle("#ef4444")}
        >
          Close All Capsules
        </button>
      </div>

      <div style={{ marginTop: "1rem", fontSize: "0.875rem", opacity: 0.6 }}>
        <p>Open capsules: {capsules.length}</p>
        <p>Active types: {[...new Set(capsules.map((c) => c.kind))].join(", ") || "none"}</p>
      </div>
    </div>
  );
}

const buttonStyle = (color: string): CSSProperties => ({
  padding: "0.5rem 1rem",
  background: `linear-gradient(180deg, ${color}20, ${color}10)`,
  border: `1px solid ${color}40`,
  borderRadius: "8px",
  color: color,
  cursor: "pointer",
  fontSize: "0.875rem",
  fontWeight: 500,
  transition: "all 0.15s ease",
});

// Meta
const meta: Meta<typeof DockSystem> = {
  title: "Shell/DockSystem",
  component: DockSystem,
  decorators: [
    (Story) => (
      <DockWrapper>
        <Story />
        <DockSystem />
      </DockWrapper>
    ),
  ],
  parameters: {
    layout: "fullscreen",
    backgrounds: {
      default: "dark",
    },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

// Stories
export const Default: Story = {
  render: () => <DemoContent options={{ showOracle: true, oracleCount: 1, showWhisper: false }} />,
};

export const WithOracle: Story = {
  render: () => <DemoContent options={{ showOracle: true, oracleCount: 3, showWhisper: false, showCoven: false }} />,
};

export const FullDemo: Story = {
  render: () => <DemoContent options={{ showOracle: true, oracleCount: 2, showWhisper: true, showCoven: true }} />,
};

export const Interactive: Story = {
  render: () => <ManualControls />,
};

export const WhisperFocused: Story = {
  render: () => <DemoContent options={{ showOracle: false, showWhisper: true, showCoven: false }} />,
};

export const CovenFocused: Story = {
  render: () => <DemoContent options={{ showOracle: false, showWhisper: false, showCoven: true }} />,
};
