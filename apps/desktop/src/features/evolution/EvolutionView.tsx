/**
 * EvolutionView - Decision-first experiment workflow
 *
 * /evolution           → Experiment Manager (run list)
 * /evolution/:runId    → Decision screen (candidate gallery + compare + promote)
 */

import React from "react";
import { useParams } from "react-router-dom";
import type { ProjectInfo } from "@/types";
import { EvolutionExperimentManagerView } from "./EvolutionExperimentManagerView";
import { EvolutionDecisionView } from "./EvolutionDecisionView";

interface EvolutionViewProps {
  activeProject: ProjectInfo | null;
  worldId?: string; // legacy alias for runId
}

export function EvolutionView({ activeProject, worldId }: EvolutionViewProps) {
  const { sessionId } = useParams<{ sessionId?: string }>();
  const runId = worldId ?? sessionId;

  // Empty state
  if (!activeProject) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-center animate-organic-breathe">
          <div className="w-24 h-24 mx-auto mb-4 shape-organic bg-evo-cytoplasm flex items-center justify-center glow-membrane">
            <span className="text-4xl">{"\uD83E\uDDEC"}</span>
          </div>
          <div className="text-secondary">Select a project to view evolution data</div>
        </div>
      </div>
    );
  }

  if (runId) {
    return <EvolutionDecisionView activeProject={activeProject} runId={runId} />;
  }

  return <EvolutionExperimentManagerView activeProject={activeProject} />;
}

export default EvolutionView;
