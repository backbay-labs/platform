/**
 * SearchView2 - SearchView wrapper using context and react-router
 *
 * Uses ProjectContext for activeProject.
 * Uses react-router for navigation to runs view.
 */
import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useActiveProject, useProject } from "@/context/ProjectContext";
import { SearchView } from "./SearchView";

/**
 * Search feature with shell integration
 */
export function SearchView2() {
  const activeProject = useActiveProject();
  const { refreshRuns } = useProject();
  const navigate = useNavigate();

  // Navigate to runs view when opening a run
  const handleOpenRun = useCallback(
    async (_runId: string) => {
      if (!activeProject) return;
      await refreshRuns();
      navigate(`/runs`);
    },
    [activeProject, refreshRuns, navigate]
  );

  // Navigate to runs view when opening an artifact
  const handleOpenRunArtifact = useCallback(
    async (_runId: string, _relPath: string) => {
      if (!activeProject) return;
      await refreshRuns();
      navigate(`/runs`);
    },
    [activeProject, refreshRuns, navigate]
  );

  return (
    <SearchView
      activeProject={activeProject}
      onOpenRun={handleOpenRun}
      onOpenRunArtifact={handleOpenRunArtifact}
    />
  );
}
