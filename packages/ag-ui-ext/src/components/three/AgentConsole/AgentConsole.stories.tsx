import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, useEffect } from "react";
import { AgentConsole } from "./AgentConsole";
import type { AgentState, Message, FocusNode, QuickAction } from "./types";

// -----------------------------------------------------------------------------
// Mock Data
// -----------------------------------------------------------------------------

const mockMessages: Message[] = [
  {
    id: "1",
    role: "user",
    content: "Can you show me the status of running jobs?",
    timestamp: new Date(Date.now() - 60000).toISOString(),
  },
  {
    id: "2",
    role: "agent",
    content: "I found 3 running jobs in the workspace. Here's a summary:",
    timestamp: new Date(Date.now() - 55000).toISOString(),
    entityRefs: [
      { type: "job", id: "job-001" },
      { type: "job", id: "job-002" },
      { type: "job", id: "job-003" },
    ],
    toolCalls: [
      { id: "tc1", name: "list_jobs", arguments: { status: "running" }, status: "completed" },
    ],
  },
  {
    id: "3",
    role: "user",
    content: "What nodes are available?",
    timestamp: new Date(Date.now() - 30000).toISOString(),
  },
  {
    id: "4",
    role: "agent",
    content: "There are 4 online nodes and 1 degraded node.",
    timestamp: new Date(Date.now() - 25000).toISOString(),
    entityRefs: [
      { type: "node", id: "node-001" },
      { type: "node", id: "node-002" },
    ],
  },
];

const mockFocusNodes: FocusNode[] = [
  { id: "f1", label: "Active Job", kind: "job", importance: 0.9, hasUnread: true },
  { id: "f2", label: "Verifier Node", kind: "node", importance: 0.7 },
  { id: "f3", label: "Recent Receipt", kind: "receipt", importance: 0.5 },
  { id: "f4", label: "Context", kind: "context", importance: 0.4, description: "Current project context" },
  { id: "f5", label: "Warning", kind: "warning", importance: 0.8, hasUnread: true },
];

const mockQuickActions: QuickAction[] = [
  { id: "refresh", label: "Refresh", shortcut: "⌘R", category: "primary" },
  { id: "cancel", label: "Cancel", shortcut: "Esc", category: "danger" },
  { id: "help", label: "Help", shortcut: "?", category: "secondary" },
];

// -----------------------------------------------------------------------------
// Meta
// -----------------------------------------------------------------------------

const meta = {
  title: "Three/AgentConsole",
  component: AgentConsole,
  tags: [],
  parameters: {
    layout: "fullscreen",
  },
  argTypes: {
    agentState: {
      control: "select",
      options: ["idle", "listening", "thinking", "responding", "error"],
    },
    agentMode: {
      control: "select",
      options: ["conversational", "monitoring", "focused", "commanding"],
    },
    trustTier: {
      control: "select",
      options: ["bronze", "silver", "gold"],
    },
  },
} satisfies Meta<typeof AgentConsole>;

export default meta;
type Story = StoryObj<typeof meta>;

// -----------------------------------------------------------------------------
// Interactive Wrapper
// -----------------------------------------------------------------------------

interface InteractiveWrapperProps {
  initialState?: AgentState;
  initialMessages?: Message[];
  height?: string;
}

function InteractiveWrapper({
  initialState = "idle",
  initialMessages = mockMessages,
  height = "600px",
}: InteractiveWrapperProps) {
  const [agentState, setAgentState] = useState<AgentState>(initialState);
  const [isTyping, setIsTyping] = useState(false);
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);

  const handleSubmit = (text: string) => {
    // Add user message
    const userMsg: Message = {
      id: `msg-${Date.now()}`,
      role: "user",
      content: text,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);

    // Simulate agent thinking and responding
    setAgentState("listening");
    setTimeout(() => {
      setAgentState("thinking");
      setIsTyping(true);

      setTimeout(() => {
        setIsTyping(false);
        setAgentState("responding");

        const agentMsg: Message = {
          id: `msg-${Date.now() + 1}`,
          role: "agent",
          content: `I received your message: "${text}". Processing...`,
          timestamp: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, agentMsg]);

        setTimeout(() => {
          setAgentState("idle");
        }, 1000);
      }, 2000);
    }, 500);
  };

  return (
    <div style={{ height, width: "100%" }}>
      <AgentConsole
        agentState={agentState}
        agentMode="conversational"
        trustTier="silver"
        isTyping={isTyping}
        messages={messages}
        focusNodes={mockFocusNodes}
        quickActions={mockQuickActions}
        focusedNodeId={focusedNodeId}
        onPromptSubmit={handleSubmit}
        onFocusNodeClick={(id) => {
          setFocusedNodeId(id === focusedNodeId ? null : id);
        }}
        onQuickAction={(actionId) => {
          console.log("Quick action:", actionId);
        }}
        onEntityClick={(ref) => {
          console.log("Entity clicked:", ref);
        }}
        onAvatarClick={() => {
          console.log("Avatar clicked");
        }}
      />
    </div>
  );
}

// -----------------------------------------------------------------------------
// Stories
// -----------------------------------------------------------------------------

/**
 * Full interactive console with all features.
 */
export const Default: Story = {
  render: () => <InteractiveWrapper />,
};

/**
 * Agent in idle state - calm and ready.
 */
export const IdleState: Story = {
  render: () => (
    <div style={{ height: "600px", width: "100%" }}>
      <AgentConsole
        agentState="idle"
        messages={mockMessages}
        focusNodes={mockFocusNodes}
        onPromptSubmit={() => {}}
      />
    </div>
  ),
};

/**
 * Agent listening to user input.
 */
export const ListeningState: Story = {
  render: () => (
    <div style={{ height: "600px", width: "100%" }}>
      <AgentConsole
        agentState="listening"
        messages={mockMessages}
        focusNodes={mockFocusNodes}
        onPromptSubmit={() => {}}
      />
    </div>
  ),
};

/**
 * Agent thinking/processing.
 */
export const ThinkingState: Story = {
  render: () => (
    <div style={{ height: "600px", width: "100%" }}>
      <AgentConsole
        agentState="thinking"
        isTyping={true}
        messages={mockMessages}
        focusNodes={mockFocusNodes}
        onPromptSubmit={() => {}}
      />
    </div>
  ),
};

/**
 * Agent responding with output.
 */
export const RespondingState: Story = {
  render: () => (
    <div style={{ height: "600px", width: "100%" }}>
      <AgentConsole
        agentState="responding"
        messages={mockMessages}
        focusNodes={mockFocusNodes}
        onPromptSubmit={() => {}}
      />
    </div>
  ),
};

/**
 * Agent in error state.
 */
export const ErrorState: Story = {
  render: () => (
    <div style={{ height: "600px", width: "100%" }}>
      <AgentConsole
        agentState="error"
        messages={[
          ...mockMessages,
          {
            id: "err",
            role: "system",
            content: "Connection lost. Attempting to reconnect...",
            timestamp: new Date().toISOString(),
          },
        ]}
        focusNodes={mockFocusNodes}
        onPromptSubmit={() => {}}
      />
    </div>
  ),
};

/**
 * Cycling through all states automatically.
 */
export const StateCycleDemo: Story = {
  render: () => {
    const states: AgentState[] = ["idle", "listening", "thinking", "responding", "error"];
    const [stateIndex, setStateIndex] = useState(0);

    useEffect(() => {
      const interval = setInterval(() => {
        setStateIndex((prev) => (prev + 1) % states.length);
      }, 2000);
      return () => clearInterval(interval);
    }, []);

    return (
      <div style={{ height: "600px", width: "100%" }}>
        <AgentConsole
          agentState={states[stateIndex]}
          isTyping={states[stateIndex] === "thinking"}
          messages={mockMessages}
          focusNodes={mockFocusNodes}
          onPromptSubmit={() => {}}
        />
      </div>
    );
  },
};

/**
 * Minimal console without focus nodes or quick actions.
 */
export const MinimalConsole: Story = {
  render: () => (
    <div style={{ height: "600px", width: "100%" }}>
      <AgentConsole
        agentState="idle"
        messages={[]}
        focusNodes={[]}
        quickActions={[]}
        onPromptSubmit={(text) => console.log("Submitted:", text)}
      />
    </div>
  ),
};

/**
 * Console with many focus nodes.
 */
export const ManyFocusNodes: Story = {
  render: () => {
    const manyNodes: FocusNode[] = Array.from({ length: 12 }, (_, i) => ({
      id: `node-${i}`,
      label: `Node ${i + 1}`,
      kind: (["job", "node", "receipt", "context", "action", "warning"] as const)[i % 6],
      importance: 0.3 + Math.random() * 0.7,
      hasUnread: i % 4 === 0,
    }));

    return (
      <div style={{ height: "600px", width: "100%" }}>
        <AgentConsole
          agentState="monitoring"
          agentMode="monitoring"
          messages={mockMessages}
          focusNodes={manyNodes}
          onPromptSubmit={() => {}}
        />
      </div>
    );
  },
};

/**
 * Focused mode with commanding agent.
 */
export const CommandingMode: Story = {
  render: () => (
    <div style={{ height: "600px", width: "100%" }}>
      <AgentConsole
        agentState="responding"
        agentMode="commanding"
        trustTier="gold"
        messages={[
          {
            id: "1",
            role: "user",
            content: "Execute the render pipeline",
            timestamp: new Date().toISOString(),
          },
          {
            id: "2",
            role: "agent",
            content: "Executing render pipeline with 3 stages...",
            timestamp: new Date().toISOString(),
            toolCalls: [
              { id: "t1", name: "prepare_assets", arguments: {}, status: "completed" },
              { id: "t2", name: "render_scene", arguments: { quality: "high" }, status: "running" },
              { id: "t3", name: "export_output", arguments: {}, status: "pending" },
            ],
          },
        ]}
        focusNodes={mockFocusNodes.slice(0, 3)}
        quickActions={[
          { id: "pause", label: "Pause", category: "secondary" },
          { id: "abort", label: "Abort", category: "danger" },
        ]}
        onPromptSubmit={() => {}}
        onQuickAction={(id) => console.log("Action:", id)}
      />
    </div>
  ),
};
