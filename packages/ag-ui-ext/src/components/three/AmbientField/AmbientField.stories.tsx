import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import { AmbientField, useFieldBus } from "./AmbientField";
import { FieldProvider } from "./FieldProvider";
import { createBackbayFieldBus } from "./BackbayFieldBus";
import type { BackbayFieldBus } from "./types";

// -----------------------------------------------------------------------------
// Meta
// -----------------------------------------------------------------------------

const meta = {
  title: "Three/AmbientField",
  component: AmbientField,
  tags: [],
  parameters: {
    layout: "fullscreen",
  },
  argTypes: {
    fov: { control: { type: "range", min: 30, max: 90, step: 5 } },
    cameraZ: { control: { type: "range", min: 5, max: 20, step: 1 } },
    dpr: { control: { type: "range", min: 1, max: 3, step: 0.5 } },
    enablePoints: { control: "boolean" },
    pointsCount: { control: { type: "range", min: 100, max: 5000, step: 100 } },
    probeRadius: { control: { type: "range", min: 0.02, max: 0.2, step: 0.01 } },
  },
} satisfies Meta<typeof AmbientField>;

export default meta;
type Story = StoryObj<typeof meta>;

// -----------------------------------------------------------------------------
// Helper Components
// -----------------------------------------------------------------------------

interface FieldWrapperProps {
  height?: string;
  children?: React.ReactNode;
  bus?: BackbayFieldBus;
  [key: string]: unknown;
}

function FieldWrapper({ height = "600px", children, bus, ...props }: FieldWrapperProps) {
  return (
    <div className="relative w-full bg-[#050812]" style={{ height }}>
      {bus ? (
        <FieldProvider bus={bus}>
          <AmbientField {...props}>{children}</AmbientField>
        </FieldProvider>
      ) : (
        <AmbientField {...props}>{children}</AmbientField>
      )}
    </div>
  );
}

// Component that emits impulses on click
function ImpulseEmitter() {
  const bus = useFieldBus();

  const handleClick = (e: React.MouseEvent) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = 1 - (e.clientY - rect.top) / rect.height; // Flip Y for UV

    bus.emitBackbayEvent({
      type: "impulse",
      source: "job",
      entityId: `click-${Date.now()}`,
      color: ["cyan", "emerald", "amber", "rose"][Math.floor(Math.random() * 4)] as
        | "cyan"
        | "emerald"
        | "amber"
        | "rose",
      intensity: 0.7 + Math.random() * 0.3,
    });
  };

  return (
    <div
      className="absolute inset-0 cursor-crosshair z-10"
      onClick={handleClick}
    />
  );
}

// -----------------------------------------------------------------------------
// Stories
// -----------------------------------------------------------------------------

/**
 * Basic AmbientField with default constellation style.
 * The field shows a subtle hex lattice that slowly drifts.
 */
export const Default: Story = {
  render: (args) => <FieldWrapper {...args} />,
  args: {
    enablePoints: true,
    pointsCount: 3000,
    probeRadius: 0.08,
  },
};

/**
 * High-density point field for a more dramatic starfield effect.
 */
export const DenseStarfield: Story = {
  render: (args) => <FieldWrapper {...args} />,
  args: {
    enablePoints: true,
    pointsCount: 5000,
    probeRadius: 0.06,
    fov: 60,
    cameraZ: 8,
  },
};

/**
 * Minimal field without point stars - just the shader plane.
 */
export const MinimalPlane: Story = {
  render: (args) => <FieldWrapper {...args} />,
  args: {
    enablePoints: false,
    probeRadius: 0.1,
    fov: 45,
    cameraZ: 12,
  },
};

/**
 * Interactive field - click anywhere to emit impulses.
 * Demonstrates the event bus integration.
 */
export const Interactive: Story = {
  render: (args) => (
    <FieldWrapper {...args}>
      <ImpulseEmitter />
      <div className="absolute bottom-6 left-6 text-white/50 text-sm font-mono pointer-events-none">
        Click anywhere to emit impulses
      </div>
    </FieldWrapper>
  ),
  args: {
    enablePoints: true,
    pointsCount: 2000,
    probeRadius: 0.08,
  },
};

/**
 * Auto-pulsing field that emits random impulses automatically.
 * Simulates real-time system activity.
 */
const AutoPulsingField = (props: Record<string, unknown>) => {
  const [bus] = useState(() => createBackbayFieldBus());

  useEffect(() => {
    const sources = ["job", "receipt", "node", "market"] as const;
    const colors = ["cyan", "emerald", "amber", "rose"] as const;

    const interval = setInterval(() => {
      const source = sources[Math.floor(Math.random() * sources.length)];
      const color = colors[Math.floor(Math.random() * colors.length)];

      bus.emitBackbayEvent({
        type: "impulse",
        source,
        entityId: `auto-${Date.now()}`,
        color,
        intensity: 0.5 + Math.random() * 0.5,
      });
    }, 800);

    return () => clearInterval(interval);
  }, [bus]);

  return (
    <FieldWrapper {...props} bus={bus}>
      <div className="absolute top-6 right-6 text-white/40 text-xs font-mono pointer-events-none">
        SYSTEM: ACTIVE
      </div>
    </FieldWrapper>
  );
};

export const AutoPulsing: Story = {
  render: (args) => <AutoPulsingField {...args} />,
  args: {
    enablePoints: true,
    pointsCount: 3000,
    probeRadius: 0.08,
  },
  parameters: {
    docs: {
      description: {
        story:
          "Field with automatic impulses simulating real-time job/receipt/node activity.",
      },
    },
  },
};

/**
 * Field with persistent anchors representing active entities.
 */
const AnchoredField = (props: Record<string, unknown>) => {
  const [bus] = useState(() => createBackbayFieldBus());

  useEffect(() => {
    // Create some anchors at startup
    const anchors = [
      { id: "job-1", source: "job" as const, color: "cyan" as const, x: 0.3, y: 0.6 },
      { id: "receipt-1", source: "receipt" as const, color: "emerald" as const, x: 0.7, y: 0.7 },
      { id: "node-1", source: "node" as const, color: "amber" as const, x: 0.5, y: 0.3 },
    ];

    anchors.forEach((a) => {
      bus.emit({
        id: `anchor-${a.id}`,
        type: "anchor_create",
        source: a.source,
        entityId: a.id,
        position: { x: a.x, y: a.y },
        intensity: 0.8,
        color: a.color,
      });
    });

    // Occasionally emit impulses from anchored entities
    const interval = setInterval(() => {
      const anchor = anchors[Math.floor(Math.random() * anchors.length)];
      bus.emitBackbayEvent({
        type: "impulse",
        source: anchor.source,
        entityId: anchor.id,
        color: anchor.color,
        intensity: 0.6,
      });
    }, 2000);

    return () => clearInterval(interval);
  }, [bus]);

  return (
    <FieldWrapper {...props} bus={bus}>
      <div className="absolute bottom-6 left-6 text-white/50 text-sm font-mono pointer-events-none">
        3 anchored entities • Impulses every 2s
      </div>
    </FieldWrapper>
  );
};

export const WithAnchors: Story = {
  render: (args) => <AnchoredField {...args} />,
  args: {
    enablePoints: true,
    pointsCount: 3000,
    probeRadius: 0.08,
  },
  parameters: {
    docs: {
      description: {
        story:
          "Field with 3 persistent anchors (job, receipt, node) that emit periodic impulses.",
      },
    },
  },
};

/**
 * Ripple effect - cascading impulses from a central point.
 */
const RippleField = (props: Record<string, unknown>) => {
  const [bus] = useState(() => createBackbayFieldBus());

  useEffect(() => {
    const interval = setInterval(() => {
      bus.emit({
        id: `ripple-${Date.now()}`,
        type: "ripple",
        source: "market",
        entityId: "market-event",
        position: {
          x: 0.3 + Math.random() * 0.4,
          y: 0.3 + Math.random() * 0.4,
        },
        intensity: 0.9,
        color: "rose",
        duration: 2000,
      });
    }, 3000);

    return () => clearInterval(interval);
  }, [bus]);

  return (
    <FieldWrapper {...props} bus={bus}>
      <div className="absolute top-6 right-6 text-rose-400/60 text-xs font-mono pointer-events-none">
        RIPPLE EFFECT
      </div>
    </FieldWrapper>
  );
};

export const Ripples: Story = {
  render: (args) => <RippleField {...args} />,
  args: {
    enablePoints: true,
    pointsCount: 2000,
    probeRadius: 0.1,
  },
  parameters: {
    docs: {
      description: {
        story:
          "Demonstrates the ripple event type - creates expanding rings from a point.",
      },
    },
  },
};

/**
 * Full demo with all features combined.
 */
const FullDemoField = (props: Record<string, unknown>) => {
  const [bus] = useState(() => createBackbayFieldBus());
  const [stats, setStats] = useState({ impulses: 0, anchors: 0 });

  useEffect(() => {
    // Create anchors
    const anchors = [
      { id: "job-main", source: "job" as const, color: "cyan" as const, x: 0.25, y: 0.5 },
      { id: "job-secondary", source: "job" as const, color: "cyan" as const, x: 0.4, y: 0.7 },
      { id: "receipt-primary", source: "receipt" as const, color: "emerald" as const, x: 0.75, y: 0.6 },
      { id: "node-alpha", source: "node" as const, color: "amber" as const, x: 0.6, y: 0.25 },
    ];

    anchors.forEach((a) => {
      bus.emit({
        id: `anchor-${a.id}`,
        type: "anchor_create",
        source: a.source,
        entityId: a.id,
        position: { x: a.x, y: a.y },
        intensity: 0.85,
        color: a.color,
      });
    });

    setStats((s) => ({ ...s, anchors: anchors.length }));

    // Random impulses
    let impulseCount = 0;
    const impulseInterval = setInterval(() => {
      const anchor = anchors[Math.floor(Math.random() * anchors.length)];
      bus.emitBackbayEvent({
        type: "impulse",
        source: anchor.source,
        entityId: anchor.id,
        color: anchor.color,
        intensity: 0.5 + Math.random() * 0.5,
      });
      impulseCount++;
      setStats((s) => ({ ...s, impulses: impulseCount }));
    }, 1200);

    // Occasional ripples
    const rippleInterval = setInterval(() => {
      bus.emit({
        id: `ripple-${Date.now()}`,
        type: "ripple",
        source: "market",
        entityId: "market-event",
        position: {
          x: 0.3 + Math.random() * 0.4,
          y: 0.3 + Math.random() * 0.4,
        },
        intensity: 0.8,
        color: "rose",
        duration: 2000,
      });
    }, 5000);

    return () => {
      clearInterval(impulseInterval);
      clearInterval(rippleInterval);
    };
  }, [bus]);

  return (
    <FieldWrapper {...props} bus={bus}>
      <div className="absolute top-6 right-6 text-white/40 text-xs font-mono pointer-events-none space-y-1">
        <div>ANCHORS: {stats.anchors}</div>
        <div>IMPULSES: {stats.impulses}</div>
      </div>
      <div className="absolute bottom-6 left-6 flex gap-4 text-xs font-mono pointer-events-none">
        <span className="text-cyan-400/60">● JOB</span>
        <span className="text-emerald-400/60">● RECEIPT</span>
        <span className="text-amber-400/60">● NODE</span>
        <span className="text-rose-400/60">● MARKET</span>
      </div>
    </FieldWrapper>
  );
};

export const FullDemo: Story = {
  render: (args) => <FullDemoField {...args} />,
  args: {
    enablePoints: true,
    pointsCount: 3000,
    probeRadius: 0.08,
  },
  parameters: {
    docs: {
      description: {
        story:
          "Complete demonstration with anchors, impulses, ripples, and HUD overlay showing system state.",
      },
    },
  },
};
