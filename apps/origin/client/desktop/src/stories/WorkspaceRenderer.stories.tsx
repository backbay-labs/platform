/**
 * WorkspaceRenderer Stories
 *
 * Demonstrates the agent-composable UI system.
 * WorkspaceSpec is a declarative JSON format that agents use to compose UI.
 */

import type { Meta, StoryObj, StoryFn } from "@storybook/react-vite";
import { useState, useEffect } from "react";
import {
  WorkspaceRenderer,
  initializeComponentBindings,
  type WorkspaceSpec,
} from "@oos/ag-ui-ext";

// Initialize component bindings on module load
initializeComponentBindings();

const meta: Meta<typeof WorkspaceRenderer> = {
  title: "AG-UI/WorkspaceRenderer",
  component: WorkspaceRenderer,
  parameters: {
    layout: "fullscreen",
    docs: {
      description: {
        component: `
The WorkspaceRenderer is the runtime for agent-composed UI.
Agents compose \`WorkspaceSpec\` JSON objects which define layouts, components, themes, and bindings.

## How it works

1. **Agent composes spec**: Agent uses \`ui.workspace.compose\` MCP tool to create a WorkspaceSpec
2. **Validation**: Spec is validated against JSON Schema
3. **Rendering**: WorkspaceRenderer deserializes spec into React components
4. **Events**: User interactions emit events back to the agent

## Layout Types

- **split**: Divide space horizontally or vertically (like IDE panels)
- **stack**: Flex container with gap, alignment, justify
- **tabs**: Tab-based navigation
- **grid**: CSS Grid layout
- **panel**: Leaf node that renders a component
- **slot**: Placeholder for dynamic content
        `,
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof WorkspaceRenderer>;

// ============================================================================
// Example Specs
// ============================================================================

const dashboardSpec: WorkspaceSpec = {
  id: "agent-dashboard",
  version: "1.0.0",
  layout: {
    type: "split",
    direction: "horizontal",
    sizes: [240, "fill"],
    children: [
      // Sidebar
      {
        type: "stack",
        direction: "vertical",
        gap: 16,
        children: [
          {
            type: "panel",
            component: "glass-panel",
            props: {
              className: "p-4",
              children: "Navigation",
            },
          },
          {
            type: "panel",
            component: "kpi-stat",
            props: {
              label: "Active Tasks",
              value: "12",
              trend: "up",
            },
          },
          {
            type: "panel",
            component: "kpi-stat",
            props: {
              label: "Completed",
              value: "847",
              trend: "up",
            },
          },
        ],
      },
      // Main content
      {
        type: "split",
        direction: "vertical",
        sizes: [60, "fill"],
        children: [
          // Header
          {
            type: "panel",
            component: "glass-panel",
            props: {
              className: "p-4",
              children: "Dashboard Header",
            },
          },
          // Content area with tabs
          {
            type: "tabs",
            orientation: "horizontal",
            defaultTab: "overview",
            children: [
              {
                id: "overview",
                label: "Overview",
                content: {
                  type: "grid",
                  columns: 2,
                  gap: 16,
                  children: [
                    {
                      id: "card1",
                      content: {
                        type: "panel",
                        component: "three-d-card",
                        props: {
                          title: "System Health",
                          description: "All systems operational",
                        },
                      },
                    },
                    {
                      id: "card2",
                      content: {
                        type: "panel",
                        component: "three-d-card",
                        props: {
                          title: "Performance",
                          description: "Throughput: 1.2k req/s",
                        },
                      },
                    },
                    {
                      id: "card3",
                      colSpan: 2,
                      content: {
                        type: "panel",
                        component: "glass-panel",
                        props: {
                          className: "p-6",
                          children: "Activity Timeline",
                        },
                      },
                    },
                  ],
                },
              },
              {
                id: "tasks",
                label: "Tasks",
                content: {
                  type: "stack",
                  direction: "vertical",
                  gap: 8,
                  children: [
                    {
                      type: "panel",
                      component: "glass-panel",
                      props: {
                        className: "p-4",
                        children: "Task 1: Review PR #423",
                      },
                    },
                    {
                      type: "panel",
                      component: "glass-panel",
                      props: {
                        className: "p-4",
                        children: "Task 2: Deploy staging",
                      },
                    },
                    {
                      type: "panel",
                      component: "glass-panel",
                      props: {
                        className: "p-4",
                        children: "Task 3: Write tests",
                      },
                    },
                  ],
                },
              },
              {
                id: "settings",
                label: "Settings",
                content: {
                  type: "panel",
                  component: "glass-panel",
                  props: {
                    className: "p-6",
                    children: "Settings Panel",
                  },
                },
              },
            ],
          },
        ],
      },
    ],
  },
  theme: {
    background: "oklch(12% 0.02 260)",
    foreground: "oklch(95% 0.01 260)",
    accent: "oklch(65% 0.15 180)",
    muted: "oklch(18% 0.015 260)",
    borderColor: "oklch(25% 0.02 260)",
    spacing: 16,
    borderRadius: 8,
  },
};

const simpleFormSpec: WorkspaceSpec = {
  id: "simple-form",
  version: "1.0.0",
  layout: {
    type: "panel",
    component: "glass-panel",
    props: {
      className: "p-8 max-w-md mx-auto",
    },
    children: [
      {
        type: "panel",
        component: "stack",
        props: {
          direction: "vertical",
          gap: 24,
        },
        children: [
          {
            type: "panel",
            component: "label",
            props: {
              children: "Create New Project",
              className: "text-xl font-semibold",
            },
          },
          {
            type: "panel",
            component: "input",
            props: {
              placeholder: "Project name...",
              className: "w-full",
            },
          },
          {
            type: "panel",
            component: "textarea",
            props: {
              placeholder: "Description...",
              className: "w-full",
              rows: 4,
            },
          },
          {
            type: "panel",
            component: "button",
            props: {
              children: "Create Project",
              className: "w-full",
            },
          },
        ],
      },
    ],
  },
  theme: {
    background: "oklch(10% 0.02 260)",
    accent: "oklch(60% 0.18 270)",
    borderRadius: 12,
  },
};

const kpiGridSpec: WorkspaceSpec = {
  id: "kpi-grid",
  version: "1.0.0",
  layout: {
    type: "grid",
    columns: 3,
    gap: 24,
    children: [
      {
        id: "kpi1",
        content: {
          type: "panel",
          component: "kpi-stat",
          props: {
            label: "Revenue",
            value: "$42.5k",
            trend: "up",
            change: "+12.5%",
          },
        },
      },
      {
        id: "kpi2",
        content: {
          type: "panel",
          component: "kpi-stat",
          props: {
            label: "Users",
            value: "2,847",
            trend: "up",
            change: "+8.2%",
          },
        },
      },
      {
        id: "kpi3",
        content: {
          type: "panel",
          component: "kpi-stat",
          props: {
            label: "Conversions",
            value: "23.4%",
            trend: "down",
            change: "-2.1%",
          },
        },
      },
      {
        id: "kpi4",
        content: {
          type: "panel",
          component: "hud-progress-ring",
          props: {
            progress: 72,
            label: "Goal Progress",
          },
        },
      },
      {
        id: "kpi5",
        content: {
          type: "panel",
          component: "hud-progress-ring",
          props: {
            progress: 91,
            label: "Uptime",
          },
        },
      },
      {
        id: "kpi6",
        content: {
          type: "panel",
          component: "hud-progress-ring",
          props: {
            progress: 45,
            label: "Capacity",
          },
        },
      },
    ],
  },
  theme: {
    background: "transparent",
    accent: "oklch(70% 0.15 140)",
  },
};

const textEffectsSpec: WorkspaceSpec = {
  id: "text-effects",
  version: "1.0.0",
  layout: {
    type: "stack",
    direction: "vertical",
    gap: 48,
    align: "center",
    justify: "center",
    children: [
      {
        type: "panel",
        component: "typing-animation",
        props: {
          text: "Welcome to the future of UI",
          duration: 100,
          className: "text-3xl font-bold",
        },
      },
      {
        type: "panel",
        component: "glitch-text",
        props: {
          text: "SYSTEM ONLINE",
          className: "text-5xl font-black",
        },
      },
      {
        type: "panel",
        component: "text-generate-effect",
        props: {
          words: "The workspace renderer brings agent-composed interfaces to life with smooth animations and transitions.",
          duration: 0.5,
          className: "text-lg max-w-2xl text-center opacity-70",
        },
      },
    ],
  },
  theme: {
    background: "oklch(6% 0.02 260)",
    foreground: "oklch(95% 0.01 260)",
    accent: "oklch(65% 0.20 320)",
  },
};

// ============================================================================
// Stories
// ============================================================================

/**
 * A full dashboard layout demonstrating splits, tabs, grids, and various components.
 */
export const Dashboard: Story = {
  args: {
    spec: dashboardSpec,
  },
  decorators: [
    (Story: StoryFn) => (
      <div style={{ height: "600px", background: "oklch(8% 0.02 260)" }}>
        <Story />
      </div>
    ),
  ],
};

/**
 * A simple form showing nested components with proper spacing.
 */
export const SimpleForm: Story = {
  args: {
    spec: simpleFormSpec,
  },
  decorators: [
    (Story: StoryFn) => (
      <div
        style={{
          height: "500px",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "oklch(8% 0.02 260)",
        }}
      >
        <Story />
      </div>
    ),
  ],
};

/**
 * A KPI metrics grid showcasing statistics components.
 */
export const KPIGrid: Story = {
  args: {
    spec: kpiGridSpec,
  },
  decorators: [
    (Story: StoryFn) => (
      <div style={{ padding: "48px", background: "oklch(10% 0.02 260)" }}>
        <Story />
      </div>
    ),
  ],
};

/**
 * Text effect animations demonstrating typing, glitch, and generate effects.
 */
export const TextEffects: Story = {
  args: {
    spec: textEffectsSpec,
  },
  decorators: [
    (Story: StoryFn) => (
      <div
        style={{
          height: "400px",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "oklch(6% 0.02 260)",
        }}
      >
        <Story />
      </div>
    ),
  ],
};

// ============================================================================
// Story Components (extracted to satisfy React hooks rules)
// ============================================================================

function InteractiveEditorComponent() {
  const [specJson, setSpecJson] = useState(
    JSON.stringify(simpleFormSpec, null, 2)
  );
  const [parsedSpec, setParsedSpec] = useState<WorkspaceSpec>(simpleFormSpec);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const parsed = JSON.parse(specJson);
      setParsedSpec(parsed);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [specJson]);

    return (
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "24px",
          height: "600px",
          padding: "24px",
          background: "oklch(8% 0.02 260)",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "8px",
          }}
        >
          <label style={{ fontSize: "14px", fontWeight: 600 }}>
            WorkspaceSpec JSON
          </label>
          <textarea
            value={specJson}
            onChange={(e) => setSpecJson(e.target.value)}
            style={{
              flex: 1,
              fontFamily: "JetBrains Mono, monospace",
              fontSize: "12px",
              padding: "16px",
              background: "oklch(12% 0.02 260)",
              border: error
                ? "2px solid oklch(55% 0.25 25)"
                : "1px solid oklch(25% 0.02 260)",
              borderRadius: "8px",
              color: "oklch(90% 0.01 260)",
              resize: "none",
            }}
          />
          {error && (
            <div
              style={{
                color: "oklch(65% 0.20 25)",
                fontSize: "12px",
                padding: "8px",
                background: "oklch(20% 0.05 25)",
                borderRadius: "4px",
              }}
            >
              Parse Error: {error}
            </div>
          )}
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "8px",
          }}
        >
          <label style={{ fontSize: "14px", fontWeight: 600 }}>
            Rendered Output
          </label>
          <div
            style={{
              flex: 1,
              border: "1px solid oklch(25% 0.02 260)",
              borderRadius: "8px",
              overflow: "hidden",
            }}
          >
            {!error && <WorkspaceRenderer spec={parsedSpec} />}
          </div>
        </div>
      </div>
    );
}

/**
 * Interactive spec editor - modify the JSON and see the result live.
 */
export const InteractiveEditor: Story = {
  render: () => <InteractiveEditorComponent />,
};

/**
 * Slot demonstration - shows how dynamic content can be injected.
 */
export const WithSlots: Story = {
  render: () => {
    const slotSpec: WorkspaceSpec = {
      id: "slot-demo",
      version: "1.0.0",
      layout: {
        type: "split",
        direction: "horizontal",
        sizes: [200, "fill"],
        children: [
          {
            type: "slot",
            name: "sidebar",
            fallback: {
              type: "panel",
              component: "glass-panel",
              props: {
                className: "p-4 h-full",
                children: "Default Sidebar (no slot content provided)",
              },
            },
          },
          {
            type: "slot",
            name: "main",
            fallback: {
              type: "panel",
              component: "glass-panel",
              props: {
                className: "p-4 h-full",
                children: "Default Main (no slot content provided)",
              },
            },
          },
        ],
      },
      theme: {
        background: "oklch(10% 0.02 260)",
      },
    };

    return (
      <div style={{ height: "400px" }}>
        <WorkspaceRenderer
          spec={slotSpec}
          slots={{
            sidebar: (
              <div
                style={{
                  padding: "16px",
                  background: "oklch(15% 0.03 180)",
                  height: "100%",
                }}
              >
                <h3 style={{ margin: 0, marginBottom: "16px" }}>
                  Custom Sidebar
                </h3>
                <p>This content was injected via the slots prop!</p>
              </div>
            ),
          }}
        />
      </div>
    );
  },
};

const eventSpec: WorkspaceSpec = {
  id: "event-demo",
  version: "1.0.0",
  layout: {
    type: "split",
    direction: "horizontal",
    sizes: ["fill", 300],
    children: [
      {
        type: "stack",
        direction: "vertical",
        gap: 16,
        children: [
          {
            type: "panel",
            component: "glow-button",
            props: {
              children: "Click Me",
              onClick: () => {},
              "data-emit": "button:click",
            },
          },
          {
            type: "panel",
            component: "button",
            props: {
              children: "Another Button",
              variant: "outline",
              onClick: () => {},
              "data-emit": "button:another",
            },
          },
        ],
      },
      {
        type: "panel",
        component: "glass-panel",
        props: {
          className: "p-4 h-full",
          children: "Event Log (see right panel)",
        },
      },
    ],
  },
  theme: {
    background: "oklch(10% 0.02 260)",
  },
};

function EventHandlingComponent() {
  const [events, setEvents] = useState<Array<{ event: string; payload: unknown }>>([]);

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 300px",
        gap: "24px",
        height: "400px",
        padding: "24px",
      }}
    >
      <WorkspaceRenderer
        spec={eventSpec}
        onEvent={(event: string, payload?: unknown) => {
          setEvents((prev) => [...prev.slice(-9), { event, payload }]);
        }}
      />
      <div
        style={{
          padding: "16px",
          background: "oklch(12% 0.02 260)",
          borderRadius: "8px",
          overflow: "auto",
        }}
      >
        <h4 style={{ margin: 0, marginBottom: "12px" }}>Event Log</h4>
        {events.length === 0 ? (
          <p style={{ opacity: 0.5, fontSize: "14px" }}>
            Click buttons to see events...
          </p>
        ) : (
          events.map((e, i) => (
            <div
              key={i}
              style={{
                fontSize: "12px",
                padding: "8px",
                marginBottom: "4px",
                background: "oklch(16% 0.02 260)",
                borderRadius: "4px",
                fontFamily: "monospace",
              }}
            >
              <strong>{e.event}</strong>
              <pre style={{ margin: 0, opacity: 0.7 }}>
                {JSON.stringify(e.payload, null, 2)}
              </pre>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/**
 * Event handling demonstration.
 */
export const EventHandling: Story = {
  render: () => <EventHandlingComponent />,
};
