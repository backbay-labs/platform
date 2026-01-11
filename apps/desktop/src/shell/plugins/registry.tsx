/**
 * Plugin Registry - Built-in plugins with context integration
 *
 * Migration Status:
 * - [x] All views migrated to shell plugins with context integration
 *
 * All views now use their respective contexts for state management.
 */
import React from "react";
import type { AppPlugin, AppId } from "./types";
import { GameplayProvider } from "@/context/GameplayContext";
import { useActiveProject, useServerInfo } from "@/context/ProjectContext";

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
const GalleryView2 = React.lazy(() =>
  import("@/features/gallery/GalleryView2").then((m) => ({ default: m.GalleryView2 }))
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
const ViewerView = React.lazy(() =>
  import("@/features/viewer/ViewerView").then((m) => ({ default: m.ViewerView }))
);
const ImmersaView = React.lazy(() =>
  import("@/features/immersa/ImmersaView").then((m) => ({ default: m.ImmersaView }))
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
const MemoryVaultView2 = React.lazy(() =>
  import("@/features/memory/MemoryVaultView2").then((m) => ({ default: m.MemoryVaultView2 }))
);
const SearchView2 = React.lazy(() =>
  import("@/features/search/SearchView2").then((m) => ({ default: m.SearchView2 }))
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

// =============================================================================
// Context-aware wrapper components
// =============================================================================

// Gameplay with its own context
function GameplayViewWithProvider() {
  return (
    <GameplayProvider>
      <GameplayView />
    </GameplayProvider>
  );
}

// Stage with active project from context
function StageViewWithContext() {
  const activeProject = useActiveProject();
  return <StageView activeProject={activeProject} />;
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

// Viewer with server info and active project from context
function ViewerViewWithContext() {
  const serverInfo = useServerInfo();
  const activeProject = useActiveProject();
  return <ViewerView serverInfo={serverInfo} activeProject={activeProject} />;
}

// Immersa with server info and active project from context
function ImmersaViewWithContext() {
  const serverInfo = useServerInfo();
  const activeProject = useActiveProject();
  return <ImmersaView serverInfo={serverInfo} activeProject={activeProject} />;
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

const galleryPlugin: AppPlugin = {
  id: "gallery",
  name: "Gallery",
  sigil: "aperture",
  order: 30,
  routes: [
    { path: "", element: <GalleryView2 />, index: true },
    { path: ":sessionId", element: <GalleryView2 /> },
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

const memoryPlugin: AppPlugin = {
  id: "memory",
  name: "Memory",
  sigil: "neuron",
  order: 60,
  routes: [
    { path: "", element: <MemoryVaultView2 />, index: true },
    { path: ":sessionId", element: <MemoryVaultView2 /> },
  ],
};

const searchPlugin: AppPlugin = {
  id: "search",
  name: "Search",
  sigil: "search",
  order: 65,
  routes: [
    { path: "", element: <SearchView2 />, index: true },
    { path: ":sessionId", element: <SearchView2 /> },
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

const viewerPlugin: AppPlugin = {
  id: "viewer",
  name: "Viewer",
  sigil: "viewport",
  order: 75,
  routes: [
    { path: "", element: <ViewerViewWithContext />, index: true },
    { path: ":sessionId", element: <ViewerViewWithContext /> },
  ],
};

const immersaPlugin: AppPlugin = {
  id: "immersa",
  name: "Immersa",
  sigil: "viewport",
  order: 76,
  routes: [
    { path: "", element: <ImmersaViewWithContext />, index: true },
    { path: ":sessionId", element: <ImmersaViewWithContext /> },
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

// =============================================================================
// Registry
// =============================================================================

const plugins: AppPlugin[] = [
  projectsPlugin,
  universePlugin,
  stagePlugin,
  galleryPlugin,
  evolutionPlugin,
  gameplayPlugin,
  memoryPlugin,
  searchPlugin,
  workflowsPlugin,
  viewerPlugin,
  immersaPlugin,
  runsPlugin,
  terminalsPlugin,
  kernelPlugin,
  playtestPlugin,
  integrationsPlugin,
];

export function getPlugins(): AppPlugin[] {
  return [...plugins].sort((a, b) => a.order - b.order);
}

export function getPlugin(id: AppId): AppPlugin | undefined {
  return plugins.find((p) => p.id === id);
}

export const pluginRegistry = { getPlugins, getPlugin };
