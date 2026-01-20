/**
 * CrystallineOrganism Stories
 *
 * Storybook stories for the crystalline organism 3D primitive.
 */

import type { Meta, StoryObj } from "@storybook/react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { useState } from "react";

import { CrystallineOrganism } from "./CrystallineOrganism";
import { OrganismShell } from "./OrganismShell";
import { OrganismLattice } from "./OrganismLattice";
import { Breadcrumb } from "./Breadcrumb";
import {
  ORGANISM_COLORS,
  ORGANISM_BASE_SIZE,
  ACTIVITY_PRESETS,
  DEFAULT_ACTIVITY,
} from "./constants";
import type {
  OrganismType,
  OrganismStatus,
  CrystallineOrganismProps,
  LatticeEdge as LatticeEdgeType,
} from "./types";

// -----------------------------------------------------------------------------
// Story Setup
// -----------------------------------------------------------------------------

const CanvasWrapper = ({ children }: { children: React.ReactNode }) => (
  <div
    style={{
      width: "100%",
      height: "500px",
      background: "linear-gradient(to bottom, #050812, #0a0f1a)",
    }}
  >
    <Canvas camera={{ position: [0, 2, 5], fov: 50 }} dpr={[1, 2]}>
      <ambientLight intensity={0.4} />
      <directionalLight position={[5, 5, 5]} intensity={0.8} />
      <directionalLight position={[-5, 3, -5]} intensity={0.4} />
      <OrbitControls enablePan={false} />
      {children}
    </Canvas>
  </div>
);

// -----------------------------------------------------------------------------
// Shell Stories
// -----------------------------------------------------------------------------

const ShellMeta: Meta<typeof OrganismShell> = {
  title: "Three/CrystallineOrganism/Shell",
  component: OrganismShell,
  decorators: [
    (Story) => (
      <CanvasWrapper>
        <Story />
      </CanvasWrapper>
    ),
  ],
};

export default ShellMeta;

type ShellStory = StoryObj<typeof OrganismShell>;

export const AllGeometries: ShellStory = {
  render: () => {
    const types: OrganismType[] = [
      "kernel",
      "agent",
      "workcell",
      "task",
      "storage",
      "relay",
    ];
    return (
      <>
        {types.map((type, i) => (
          <group key={type} position={[(i - 2.5) * 1.5, 0, 0]}>
            <OrganismShell
              type={type}
              status="healthy"
              color={ORGANISM_COLORS[type]}
              size={ORGANISM_BASE_SIZE[type]}
            />
          </group>
        ))}
      </>
    );
  },
};

export const AllStatuses: ShellStory = {
  render: () => {
    const statuses: OrganismStatus[] = [
      "healthy",
      "degraded",
      "error",
      "offline",
      "speculative",
    ];
    return (
      <>
        {statuses.map((status, i) => (
          <group key={status} position={[(i - 2) * 1.8, 0, 0]}>
            <OrganismShell
              type="kernel"
              status={status}
              color={ORGANISM_COLORS.kernel}
              size={0.5}
            />
          </group>
        ))}
      </>
    );
  },
};

export const SelectionStates: ShellStory = {
  render: () => (
    <>
      <group position={[-2, 0, 0]}>
        <OrganismShell
          type="agent"
          status="healthy"
          color={ORGANISM_COLORS.agent}
          size={0.45}
        />
      </group>
      <group position={[0, 0, 0]}>
        <OrganismShell
          type="agent"
          status="healthy"
          color={ORGANISM_COLORS.agent}
          size={0.45}
          hovered
        />
      </group>
      <group position={[2, 0, 0]}>
        <OrganismShell
          type="agent"
          status="healthy"
          color={ORGANISM_COLORS.agent}
          size={0.45}
          selected
        />
      </group>
    </>
  ),
};

// -----------------------------------------------------------------------------
// Full Organism Stories
// -----------------------------------------------------------------------------

function SingleOrganismStory() {
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <CrystallineOrganism
      id="kernel-01"
      type="kernel"
      label="Kernel-01"
      status="healthy"
      activity={ACTIVITY_PRESETS.active}
      selected={selected === "kernel-01"}
      onSelect={setSelected}
    />
  );
}

export const SingleOrganism: StoryObj<typeof CrystallineOrganism> = {
  render: () => <SingleOrganismStory />,
};

function OrganismGridStory() {
  const [selected, setSelected] = useState<string | null>(null);

  const organisms: CrystallineOrganismProps[] = [
    {
      id: "kernel",
      type: "kernel",
      label: "Kernel",
      status: "healthy",
      activity: ACTIVITY_PRESETS.active,
      position: [-2, 0, -2],
    },
    {
      id: "wc-01",
      type: "workcell",
      label: "WC-01",
      status: "healthy",
      activity: ACTIVITY_PRESETS.active,
      position: [0, 0, -2],
    },
    {
      id: "wc-02",
      type: "workcell",
      label: "WC-02",
      status: "degraded",
      activity: ACTIVITY_PRESETS.busy,
      position: [2, 0, -2],
    },
    {
      id: "agent-01",
      type: "agent",
      label: "Agent-01",
      status: "healthy",
      activity: ACTIVITY_PRESETS.active,
      position: [-2, 0, 0],
    },
    {
      id: "agent-02",
      type: "agent",
      label: "Agent-02",
      status: "error",
      activity: ACTIVITY_PRESETS.error,
      position: [0, 0, 0],
    },
    {
      id: "task-01",
      type: "task",
      label: "Task-01",
      status: "healthy",
      activity: ACTIVITY_PRESETS.idle,
      position: [2, 0, 0],
    },
    {
      id: "storage",
      type: "storage",
      label: "Storage",
      status: "offline",
      activity: ACTIVITY_PRESETS.offline,
      position: [-1, 0, 2],
    },
    {
      id: "relay",
      type: "relay",
      label: "Relay",
      status: "speculative",
      activity: ACTIVITY_PRESETS.idle,
      position: [1, 0, 2],
    },
  ];

  return (
    <>
      {organisms.map((org) => (
        <CrystallineOrganism
          key={org.id}
          {...org}
          selected={selected === org.id}
          onSelect={setSelected}
        />
      ))}
    </>
  );
}

export const OrganismGrid: StoryObj<typeof CrystallineOrganism> = {
  render: () => <OrganismGridStory />,
};

function WithChildrenStory() {
  const childOrganisms: CrystallineOrganismProps[] = [
    {
      id: "task-1",
      type: "task",
      label: "Task-1",
      status: "healthy",
      activity: DEFAULT_ACTIVITY,
    },
    {
      id: "task-2",
      type: "task",
      label: "Task-2",
      status: "healthy",
      activity: DEFAULT_ACTIVITY,
    },
    {
      id: "task-3",
      type: "task",
      label: "Task-3",
      status: "error",
      activity: ACTIVITY_PRESETS.error,
    },
  ];

  return (
    <CrystallineOrganism
      id="workcell-01"
      type="workcell"
      label="Workcell-01"
      status="healthy"
      activity={ACTIVITY_PRESETS.active}
      children={childOrganisms}
      onSprawl={(id) => console.log("Sprawl:", id)}
    />
  );
}

export const WithChildren: StoryObj<typeof CrystallineOrganism> = {
  render: () => <WithChildrenStory />,
};

// -----------------------------------------------------------------------------
// Integration Stories - Full Lattice with Sprawl Navigation
// -----------------------------------------------------------------------------

export const FullLattice: StoryObj<typeof OrganismLattice> = {
  render: () => {
    const [sprawlStack, setSprawlStack] = useState<string[]>([]);

    const organisms: CrystallineOrganismProps[] = [
      {
        id: "kernel-01",
        type: "kernel",
        label: "Kernel-01",
        status: "healthy",
        activity: ACTIVITY_PRESETS.active,
        children: [
          { id: "wc-01", type: "workcell", label: "WC-01", status: "healthy", activity: ACTIVITY_PRESETS.active },
          { id: "wc-02", type: "workcell", label: "WC-02", status: "healthy", activity: ACTIVITY_PRESETS.busy },
          { id: "wc-03", type: "workcell", label: "WC-03", status: "degraded", activity: ACTIVITY_PRESETS.idle },
        ],
      },
      {
        id: "kernel-02",
        type: "kernel",
        label: "Kernel-02",
        status: "healthy",
        activity: ACTIVITY_PRESETS.idle,
        children: [
          { id: "agent-01", type: "agent", label: "Agent-01", status: "healthy", activity: ACTIVITY_PRESETS.active },
          { id: "agent-02", type: "agent", label: "Agent-02", status: "error", activity: ACTIVITY_PRESETS.error },
        ],
      },
      {
        id: "relay-01",
        type: "relay",
        label: "Relay-01",
        status: "healthy",
        activity: ACTIVITY_PRESETS.active,
      },
    ];

    const edges: LatticeEdgeType[] = [
      { id: "e1", source: "kernel-01", target: "kernel-02", type: "communication", strength: 0.8, bidirectional: true },
      { id: "e2", source: "kernel-01", target: "relay-01", type: "data-flow", strength: 0.6, bidirectional: false },
      { id: "e3", source: "kernel-02", target: "relay-01", type: "data-flow", strength: 0.6, bidirectional: false },
    ];

    const labels: Record<string, string> = {};
    const collectLabels = (orgs: CrystallineOrganismProps[]) => {
      orgs.forEach((o) => {
        if (o.label) labels[o.id] = o.label;
        if (o.children) collectLabels(o.children);
      });
    };
    collectLabels(organisms);

    const handleNavigate = (toIndex: number) => {
      if (toIndex < 0) {
        setSprawlStack([]);
      } else {
        setSprawlStack(sprawlStack.slice(0, toIndex + 1));
      }
    };

    return (
      <>
        <Breadcrumb
          stack={sprawlStack}
          labels={labels}
          onNavigate={handleNavigate}
        />
        <OrganismLattice
          organisms={organisms}
          edges={edges}
          layout="hex-grid"
          sprawlStack={sprawlStack}
          onSprawlChange={setSprawlStack}
        />
      </>
    );
  },
};

export const KernelWithWorkcells: StoryObj<typeof OrganismLattice> = {
  render: () => {
    const [sprawlStack, setSprawlStack] = useState<string[]>(["kernel-01"]);

    const workcells: CrystallineOrganismProps[] = [
      { id: "wc-01", type: "workcell", label: "WC-01", status: "healthy", activity: ACTIVITY_PRESETS.active },
      { id: "wc-02", type: "workcell", label: "WC-02", status: "healthy", activity: ACTIVITY_PRESETS.busy },
      { id: "wc-03", type: "workcell", label: "WC-03", status: "degraded", activity: ACTIVITY_PRESETS.idle },
      { id: "wc-04", type: "workcell", label: "WC-04", status: "error", activity: ACTIVITY_PRESETS.error },
      { id: "wc-05", type: "workcell", label: "WC-05", status: "offline", activity: ACTIVITY_PRESETS.offline },
    ];

    const organisms: CrystallineOrganismProps[] = [
      {
        id: "kernel-01",
        type: "kernel",
        label: "Kernel-01",
        status: "healthy",
        activity: ACTIVITY_PRESETS.active,
        children: workcells,
      },
    ];

    const edges: LatticeEdgeType[] = [
      { id: "e1", source: "wc-01", target: "wc-02", type: "dependency", strength: 0.5, bidirectional: false },
      { id: "e2", source: "wc-02", target: "wc-03", type: "dependency", strength: 0.5, bidirectional: false },
      { id: "e3", source: "wc-01", target: "wc-04", type: "data-flow", strength: 0.7, bidirectional: false },
    ];

    return (
      <>
        <Breadcrumb
          stack={sprawlStack}
          labels={{ "kernel-01": "Kernel-01" }}
          onNavigate={(i) => setSprawlStack(i < 0 ? [] : sprawlStack.slice(0, i + 1))}
        />
        <OrganismLattice
          organisms={organisms}
          edges={edges}
          layout="hex-grid"
          sprawlStack={sprawlStack}
          onSprawlChange={setSprawlStack}
        />
      </>
    );
  },
};
