import React, { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import type { EvolutionCandidateSummary, EvolutionRunSummary, ProjectInfo } from "@/types";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { EvolutionBudgetChips, EvolutionStatusBadge, EvolutionThumbnail, EvolutionVerdictBadge } from "./EvolutionExperimentComponents";
import { getMockEvolutionRunDetail, listMockEvolutionRuns } from "./evolutionExperimentMockData";

interface EvolutionExperimentManagerViewProps {
  activeProject: ProjectInfo;
}

function formatFitness(fitness?: number): string {
  if (fitness === undefined) return "—";
  return fitness.toFixed(2);
}

function RunCard({ run }: { run: EvolutionRunSummary }) {
  const navigate = useNavigate();
  const detail = getMockEvolutionRunDetail(run.id);

  const [baselineCandidateId] = useLocalStorage<string | null>(
    `evolution:baseline:${run.id}`,
    run.baselineCandidateId ?? null
  );

  const baselineCandidate = detail?.candidates.find((c) => c.id === baselineCandidateId) ?? null;
  const bestCandidate = detail?.candidates.find((c) => c.id === run.bestCandidateId) ?? null;
  const adopted = Boolean(
    baselineCandidateId && run.baselineCandidateId && baselineCandidateId !== run.baselineCandidateId
  );

  return (
    <button
      type="button"
      className="mc-panel text-left p-4 hover:border-slate/70 transition-colors"
      onClick={() => navigate(`/evolution/${run.id}`)}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <div className="text-primary font-semibold truncate">{run.name}</div>
            {adopted && (
              <span className="px-2 py-0.5 rounded-md text-xs font-mono border border-slate/40 bg-obsidian/40 text-secondary">
                ADOPTED
              </span>
            )}
          </div>
          <div className="text-sm text-secondary mt-1 line-clamp-2">{run.objective}</div>
          <div className="mt-2">
            <EvolutionBudgetChips budget={run.budget} />
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <EvolutionStatusBadge status={run.status} />
          <span className="mc-btn text-xs px-2 py-1">Review</span>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <ResultMiniCard label="Best" candidate={bestCandidate} />
        <ResultMiniCard label="Baseline" candidate={baselineCandidate} />
      </div>
    </button>
  );
}

function ResultMiniCard({ label, candidate }: { label: string; candidate: EvolutionCandidateSummary | null }) {
  return (
    <div className="border border-slate/40 rounded-lg p-3 bg-obsidian/20">
      <div className="flex items-center justify-between">
        <div className="text-xs font-mono text-tertiary">{label.toUpperCase()}</div>
        <EvolutionVerdictBadge verdict={candidate?.gateVerdict ?? "pending"} />
      </div>

      <div className="mt-2 flex items-center gap-3">
        <EvolutionThumbnail
          alt={candidate?.label ?? label}
          src={candidate?.thumbnailUrl}
          className="w-14 h-14 flex-shrink-0"
        />
        <div className="min-w-0">
          <div className="text-sm text-primary truncate">{candidate?.label ?? "—"}</div>
          <div className="text-xs text-secondary mt-0.5">
            Gen <span className="font-mono text-primary">{candidate?.generation ?? "—"}</span>
            <span className="text-slate mx-2">|</span>
            Fitness <span className="font-mono text-primary">{formatFitness(candidate?.fitness)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function EvolutionExperimentManagerView({ activeProject }: EvolutionExperimentManagerViewProps) {
  const runs = useMemo(() => listMockEvolutionRuns(), []);

  if (!activeProject) return null;

  return (
    <div className="h-full flex flex-col gap-4 overflow-hidden">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-primary tracking-tight">Evolution Experiments</h1>
          <p className="text-sm text-secondary mt-1">
            Review runs, compare candidates vs baseline, then adopt one winner.
          </p>
        </div>
        <button type="button" className="mc-btn text-sm px-3 py-1.5 opacity-60" disabled>
          New Experiment
        </button>
      </div>

      <div className="flex-1 overflow-auto">
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {runs.map((run: EvolutionRunSummary) => (
            <RunCard key={run.id} run={run} />
          ))}
        </div>
      </div>
    </div>
  );
}

export default EvolutionExperimentManagerView;

