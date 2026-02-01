/**
 * Plugin Registry - Built-in plugins with context integration
 *
 * Migration Status:
 * - [x] All views migrated to shell plugins with context integration
 *
 * All views now use their respective contexts for state management.
 */
import React, { useCallback, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import type { AppPlugin, AppId } from "./types";
import { GameplayProvider } from "@/context/GameplayContext";
import { useActiveProject, useServerInfo } from "@/context/ProjectContext";
import { useSession, useSessions, useSessionActions } from "../sessions";
import type { SessionStatus } from "../sessions/types";
import type { StageWorld } from "@/types";

// =============================================================================
// Lazy loaded feature views
// =============================================================================

const HomeWorldBuilderView = React.lazy(() =>
  import("@/features/home/HomeWorldBuilderView").then((m) => ({ default: m.HomeWorldBuilderView }))
);
const UniverseSessionView = React.lazy(() =>
  import("./builtins/UniverseSessionView").then((m) => ({ default: m.UniverseSessionView }))
);
const StageView = React.lazy(() =>
  import("@/features/stage/StageView").then((m) => ({ default: m.StageView }))
);
const ArchiveView = React.lazy(() =>
  import("@/features/archive/ArchiveView").then((m) => ({ default: m.ArchiveView }))
);
const EvolutionView = React.lazy(() =>
  import("@/features/evolution/EvolutionView").then((m) => ({ default: m.EvolutionView }))
);
const GameplayView = React.lazy(() =>
  import("@/features/gameplay/GameplayView").then((m) => ({ default: m.GameplayView }))
);
const WorkflowsView = React.lazy(() =>
  import("@/features/workflows/WorkflowsView").then((m) => ({ default: m.WorkflowsView }))
);
const ProjectsView2 = React.lazy(() =>
  import("@/features/projects/ProjectsView2").then((m) => ({ default: m.ProjectsView2 }))
);
const TerminalsView2 = React.lazy(() =>
  import("@/features/terminals/TerminalsView2").then((m) => ({ default: m.TerminalsView2 }))
);
const RunsView = React.lazy(() =>
  import("@/features/runs/RunsView").then((m) => ({ default: m.RunsView }))
);
const KernelView3 = React.lazy(() =>
  import("@/features/kernel/KernelView3").then((m) => ({ default: m.KernelView3 }))
);
const PlaytestDashboard = React.lazy(() =>
  import("@/features/playtest/PlaytestDashboard").then((m) => ({ default: m.PlaytestDashboard }))
);
const IntegrationsView = React.lazy(() =>
  import("@/features/integrations").then((m) => ({ default: m.IntegrationsView }))
);
const ToolchainEditorView = React.lazy(() =>
  import("@/features/toolchain-editor").then((m) => ({ default: m.ToolchainEditorView }))
);
const CostDashboard = React.lazy(() =>
  import("@/features/cost").then((m) => ({ default: m.CostDashboard }))
);
const SyncDashboard = React.lazy(() =>
  import("@/features/sync").then((m) => ({ default: m.SyncDashboard }))
);
const ForgeView = React.lazy(() =>
  import("@/features/forge").then((m) => ({ default: m.ForgeView }))
);
const MarketplaceView = React.lazy(() =>
  import("@/features/marketplace").then((m) => ({ default: m.MarketplaceView }))
);
const MarketDeskView = React.lazy(() =>
  import("@/features/marketplace").then((m) => ({ default: m.MarketDeskView }))
);
const MarketplaceProvider = React.lazy(() =>
  import("@/features/marketplace").then((m) => ({ default: m.MarketplaceProvider }))
);
const PortfolioTerminalView = React.lazy(() =>
  import("@/features/portfolio").then((m) => ({ default: m.PortfolioTerminalView }))
);
const VaultView = React.lazy(() =>
  import("@/features/vault").then((m) => ({ default: m.VaultView }))
);
const WorkOrdersView = React.lazy(() =>
  import("@/features/work-orders").then((m) => ({ default: m.WorkOrdersView }))
);
const WorkOrderProvider = React.lazy(() =>
  import("@/features/work-orders").then((m) => ({ default: m.WorkOrderProvider }))
);
const ComputeView = React.lazy(() =>
  import("@/features/compute").then((m) => ({ default: m.ComputeView }))
);
const ComputeProvider = React.lazy(() =>
  import("@/features/compute").then((m) => ({ default: m.ComputeProvider }))
);
const StudioView = React.lazy(() =>
  import("@/features/studio").then((m) => ({ default: m.StudioView }))
);
const StudioProvider = React.lazy(() =>
  import("@/features/studio").then((m) => ({ default: m.StudioProvider }))
);
const AegisView = React.lazy(() =>
  import("@/features/aegis/AegisView").then((m) => ({ default: m.AegisView }))
);

// =============================================================================
// Context-aware wrapper components
// =============================================================================

// Gameplay with its own context
function GameplayViewWithProvider() {
  const navigate = useNavigate();
  const { sessionId } = useParams<{ sessionId?: string }>();
  const activeProject = useActiveProject();
  const session = useSession(sessionId);
  const stageSessions = useSessions({ appId: "stage", archived: false });
  const { createSession } = useSessionActions();

  const worldId = useMemo(() => {
    const data = session?.data as { worldId?: unknown } | null | undefined;
    return typeof data?.worldId === "string" && data.worldId.trim().length > 0 ? data.worldId : null;
  }, [session?.data]);

  const worldPath = useMemo(() => {
    if (!activeProject?.root || !worldId) return undefined;
    return `${activeProject.root}/fab/worlds/${worldId}`;
  }, [activeProject?.root, worldId]);

  const handleNavigate = useCallback(
    (nav: string) => {
      if (nav === "stage") {
        const existingStage = stageSessions.find((s) => {
          const data = s.data as { worldId?: unknown } | null | undefined;
          return data?.worldId === worldId;
        });

        if (existingStage) {
          navigate(`/stage/${existingStage.id}`);
          return;
        }

        if (worldId) {
          const created = createSession("stage", `Stage: ${worldId}`, { worldId });
          navigate(`/stage/${created.id}`);
          return;
        }

        navigate("/stage");
        return;
      }

      navigate(`/${nav}`);
    },
    [createSession, navigate, stageSessions, worldId]
  );

  return (
    <GameplayProvider>
      <GameplayView worldPath={worldPath} onNavigate={handleNavigate} />
    </GameplayProvider>
  );
}

// Stage with active project from context
function StageViewWithContext() {
  const navigate = useNavigate();
  const { sessionId } = useParams<{ sessionId?: string }>();
  const activeProject = useActiveProject();
  const serverInfo = useServerInfo();
  const session = useSession(sessionId);
  const gameplaySessions = useSessions({ appId: "gameplay", archived: false });
  const { createSession, updateSession } = useSessionActions();

  const initialWorldId = useMemo(() => {
    const data = session?.data as { worldId?: unknown } | null | undefined;
    return typeof data?.worldId === "string" && data.worldId.trim().length > 0 ? data.worldId : null;
  }, [session?.data]);

  const [selectedWorld, setSelectedWorld] = useState<StageWorld | null>(null);

  const handleWorldSelected = useCallback(
    (world: StageWorld | null) => {
      setSelectedWorld(world);
      if (!world) return;

      const status: SessionStatus =
        world.status === "building"
          ? "running"
          : world.status === "failed"
            ? "error"
            : world.status === "complete"
              ? "completed"
              : "idle";

      if (sessionId && session) {
        updateSession(sessionId, {
          title: world.name,
          subtitle:
            typeof world.generation === "number"
              ? `Gen ${world.generation} · ${world.fitness ? `${world.fitness.toFixed(2)} fitness` : ""}`.trim()
              : undefined,
          status,
          generation: world.generation,
          bestFitness: world.fitness,
          data: { worldId: world.id },
        });

        return;
      }

      const created = createSession("stage", world.name, { worldId: world.id });
      updateSession(created.id, {
        status,
        generation: world.generation,
        bestFitness: world.fitness,
      });
      navigate(`/stage/${created.id}`);
    },
    [createSession, navigate, session, sessionId, updateSession]
  );

  const handleNavigate = useCallback(
    (nav: string) => {
      if (nav === "gameplay") {
        const worldId = selectedWorld?.id ?? initialWorldId;
        const worldName = selectedWorld?.name ?? initialWorldId;

        if (worldId) {
          const existingGameplay = gameplaySessions.find((s) => {
            const data = s.data as { worldId?: unknown } | null | undefined;
            return data?.worldId === worldId;
          });

          if (existingGameplay) {
            navigate(`/gameplay/${existingGameplay.id}`);
            return;
          }

          const created = createSession(
            "gameplay",
            worldName ? `Gameplay: ${worldName}` : "Gameplay session",
            { worldId }
          );
          navigate(`/gameplay/${created.id}`);
          return;
        }

        navigate("/gameplay");
        return;
      }

      navigate(`/${nav}`);
    },
    [createSession, gameplaySessions, initialWorldId, navigate, selectedWorld?.id, selectedWorld?.name]
  );

  return (
    <StageView
      activeProject={activeProject}
      serverInfo={serverInfo}
      initialWorldId={initialWorldId}
      onWorldSelected={handleWorldSelected}
      onNavigate={handleNavigate}
    />
  );
}

// Evolution with active project from context
function EvolutionViewWithContext() {
  const activeProject = useActiveProject();
  return <EvolutionView activeProject={activeProject} />;
}

// Workflows with active project from context
function WorkflowsViewWithContext() {
  const activeProject = useActiveProject();
  return <WorkflowsView activeProject={activeProject} />;
}

// Forge with active project and session from context
function ForgeViewWithContext() {
  const { sessionId } = useParams<{ sessionId?: string }>();
  const activeProject = useActiveProject();
  return <ForgeView activeProject={activeProject} sessionId={sessionId} />;
}

// Marketplace with its own context
function MarketplaceViewWithProvider() {
  return (
    <MarketplaceProvider>
      <MarketplaceView />
    </MarketplaceProvider>
  );
}

function PortfolioViewWithProvider() {
  return (
    <MarketplaceProvider>
      <PortfolioTerminalView />
    </MarketplaceProvider>
  );
}

// Work Orders with its own context
function WorkOrdersViewWithProvider() {
  return (
    <WorkOrderProvider>
      <WorkOrdersView />
    </WorkOrderProvider>
  );
}

// Compute with its own context
function ComputeViewWithProvider() {
  return (
    <ComputeProvider>
      <ComputeView />
    </ComputeProvider>
  );
}

// Studio with its own context
function StudioViewWithProvider() {
  return (
    <StudioProvider>
      <StudioView />
    </StudioProvider>
  );
}

// Marketplace desk with provider
function MarketDeskViewWithProvider() {
  return (
    <MarketplaceProvider>
      <MarketDeskView />
    </MarketplaceProvider>
  );
}

// =============================================================================
// Plugin Definitions
// =============================================================================

const projectsPlugin: AppPlugin = {
  id: "projects",
  name: "Projects",
  sigil: "cog",
  order: 5,
  routes: [
    { path: "", element: <ProjectsView2 />, index: true },
    { path: ":sessionId", element: <ProjectsView2 /> },
  ],
};

const universePlugin: AppPlugin = {
  id: "universe",
  name: "Universe",
  sigil: "cosmograph",
  order: 10,
  routes: [
    { path: "", element: <HomeWorldBuilderView />, index: true },
    { path: ":sessionId", element: <UniverseSessionView /> },
  ],
};

const stagePlugin: AppPlugin = {
  id: "stage",
  name: "Stage",
  sigil: "stage",
  order: 20,
  routes: [
    { path: "", element: <StageViewWithContext />, index: true },
    { path: ":sessionId", element: <StageViewWithContext /> },
  ],
};

const archivePlugin: AppPlugin = {
  id: "archive",
  name: "Archive",
  sigil: "neuron",
  order: 25,
  routes: [
    { path: "", element: <ArchiveView />, index: true },
    { path: ":sessionId", element: <ArchiveView /> },
  ],
};

const evolutionPlugin: AppPlugin = {
  id: "evolution",
  name: "Evolution",
  sigil: "helix",
  order: 40,
  routes: [
    { path: "", element: <EvolutionViewWithContext />, index: true },
    { path: ":sessionId", element: <EvolutionViewWithContext /> },
  ],
};

const gameplayPlugin: AppPlugin = {
  id: "gameplay",
  name: "Gameplay",
  sigil: "gameplay",
  order: 50,
  routes: [
    { path: "", element: <GameplayViewWithProvider />, index: true },
    { path: ":sessionId", element: <GameplayViewWithProvider /> },
  ],
};

const workflowsPlugin: AppPlugin = {
  id: "workflows",
  name: "Workflows",
  sigil: "flow",
  order: 70,
  routes: [
    { path: "", element: <WorkflowsViewWithContext />, index: true },
    { path: ":sessionId", element: <WorkflowsViewWithContext /> },
  ],
};

const forgePlugin: AppPlugin = {
  id: "forge",
  name: "Forge",
  sigil: "helix",
  order: 15,
  routes: [
    { path: "", element: <ForgeViewWithContext />, index: true },
    { path: ":sessionId", element: <ForgeViewWithContext /> },
  ],
};

const runsPlugin: AppPlugin = {
  id: "runs",
  name: "Runs",
  sigil: "flow",
  order: 80,
  routes: [
    { path: "", element: <RunsView />, index: true },
    { path: ":sessionId", element: <RunsView /> },
  ],
};

const terminalsPlugin: AppPlugin = {
  id: "terminals",
  name: "Terminals",
  sigil: "prompt",
  order: 85,
  routes: [
    { path: "", element: <TerminalsView2 />, index: true },
    { path: ":sessionId", element: <TerminalsView2 /> },
  ],
};

const kernelPlugin: AppPlugin = {
  id: "kernel",
  name: "Kernel",
  sigil: "hexcore",
  order: 90,
  routes: [
    { path: "", element: <KernelView3 />, index: true },
    { path: ":sessionId", element: <KernelView3 /> },
  ],
};

const playtestPlugin: AppPlugin = {
  id: "playtest",
  name: "Playtest",
  sigil: "gameplay",
  order: 95,
  routes: [
    { path: "", element: <PlaytestDashboard />, index: true },
    { path: ":sessionId", element: <PlaytestDashboard /> },
  ],
};

const integrationsPlugin: AppPlugin = {
  id: "integrations",
  name: "Integrations",
  sigil: "cog",
  order: 100,
  routes: [
    { path: "", element: <IntegrationsView />, index: true },
    { path: ":sessionId", element: <IntegrationsView /> },
  ],
};

const toolchainEditorPlugin: AppPlugin = {
  id: "toolchain-editor",
  name: "Toolchains",
  sigil: "hexcore",
  order: 98, // Before integrations, as it's more prominent
  routes: [
    { path: "", element: <ToolchainEditorView />, index: true },
    { path: ":sessionId", element: <ToolchainEditorView /> },
  ],
};

const costPlugin: AppPlugin = {
  id: "cost",
  name: "AI Costs",
  sigil: "flow",
  order: 105,
  routes: [
    { path: "", element: <CostDashboard />, index: true },
    { path: ":sessionId", element: <CostDashboard /> },
  ],
};

const syncPlugin: AppPlugin = {
  id: "sync",
  name: "Cloud Sync",
  sigil: "flow",
  order: 110,
  routes: [
    { path: "", element: <SyncDashboard />, index: true },
    { path: ":sessionId", element: <SyncDashboard /> },
  ],
};

const marketplacePlugin: AppPlugin = {
  id: "marketplace",
  name: "Syndicate",
  sigil: "syndicate",
  order: 115,
  routes: [
    { path: "", element: <MarketplaceViewWithProvider />, index: true },
    { path: "desk", element: <MarketDeskViewWithProvider /> },
    { path: ":sessionId", element: <MarketplaceViewWithProvider /> },
  ],
};

const vaultPlugin: AppPlugin = {
  id: "vault",
  name: "Vault",
  sigil: "aperture",
  order: 117,
  routes: [
    { path: "", element: <VaultView />, index: true },
    { path: ":sessionId", element: <VaultView /> },
  ],
};

const portfolioPlugin: AppPlugin = {
  id: "portfolio",
  name: "Portfolio",
  sigil: "flow",
  order: 118,
  routes: [
    { path: "", element: <PortfolioViewWithProvider />, index: true },
    { path: ":sessionId", element: <PortfolioViewWithProvider /> },
  ],
};

const workOrdersPlugin: AppPlugin = {
  id: "work-orders",
  name: "Work Orders",
  sigil: "flow",
  order: 120,
  routes: [
    { path: "", element: <WorkOrdersViewWithProvider />, index: true },
    { path: ":sessionId", element: <WorkOrdersViewWithProvider /> },
  ],
};

const computePlugin: AppPlugin = {
  id: "compute",
  name: "Compute",
  sigil: "hexcore",
  order: 125,
  routes: [
    { path: "", element: <ComputeViewWithProvider />, index: true },
    { path: ":sessionId", element: <ComputeViewWithProvider /> },
  ],
};

const studioPlugin: AppPlugin = {
  id: "studio",
  name: "Studio",
  sigil: "cog",
  order: 130,
  routes: [
    { path: "", element: <StudioViewWithProvider />, index: true },
    { path: ":sessionId", element: <StudioViewWithProvider /> },
  ],
};

const aegisPlugin: AppPlugin = {
  id: "aegis",
  name: "Aegis",
  sigil: "shield",
  order: 135,
  routes: [
    { path: "", element: <AegisView />, index: true },
    { path: ":sessionId", element: <AegisView /> },
  ],
};

// =============================================================================
// Registry
// =============================================================================

const plugins: AppPlugin[] = [
  projectsPlugin,
  universePlugin,
  forgePlugin,
  stagePlugin,
  archivePlugin,
  evolutionPlugin,
  gameplayPlugin,
  workflowsPlugin,
  runsPlugin,
  terminalsPlugin,
  kernelPlugin,
  playtestPlugin,
  toolchainEditorPlugin,
  integrationsPlugin,
  costPlugin,
  syncPlugin,
  marketplacePlugin,
  vaultPlugin,
  portfolioPlugin,
  workOrdersPlugin,
  computePlugin,
  studioPlugin,
  aegisPlugin,
];

export function getPlugins(): AppPlugin[] {
  return [...plugins].sort((a, b) => a.order - b.order);
}

export function getPlugin(id: AppId): AppPlugin | undefined {
  return plugins.find((p) => p.id === id);
}

export const pluginRegistry = { getPlugins, getPlugin };
