import React, { useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import type { EvolutionCandidateSummary, EvolutionGateCheck, EvolutionGateVerdict, ProjectInfo } from "@/types";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { toastSuccess } from "@/state/toastStore";
import {
  EvolutionBudgetChips,
  EvolutionStatusBadge,
  EvolutionThumbnail,
  EvolutionVerdictBadge,
} from "./EvolutionExperimentComponents";
import { getMockEvolutionRunDetail } from "./evolutionExperimentMockData";

interface EvolutionDecisionViewProps {
  activeProject: ProjectInfo;
  runId: string;
}

function formatDelta(value: number | undefined): string {
  if (value === undefined || Number.isNaN(value)) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(2)}`;
}

function verdictRank(verdict: EvolutionGateVerdict): number {
  return verdict === "pass" ? 2 : verdict === "pending" ? 1 : 0;
}

function CandidateCard({
  candidate,
  isSelected,
  isBaseline,
  isBest,
  onSelect,
}: {
  candidate: EvolutionCandidateSummary;
  isSelected: boolean;
  isBaseline: boolean;
  isBest: boolean;
  onSelect: (candidateId: string) => void;
}) {
  return (
    <button
      type="button"
      className={[
        "border rounded-xl p-2 text-left transition-colors",
        "bg-obsidian/20 hover:bg-obsidian/35",
        isSelected ? "border-slate/80" : "border-slate/35",
      ].join(" ")}
      onClick={() => onSelect(candidate.id)}
    >
      <EvolutionThumbnail alt={candidate.label} src={candidate.thumbnailUrl} className="w-full aspect-square" />

      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-sm text-primary truncate">{candidate.label}</div>
          <div className="text-xs text-secondary mt-0.5">
            Gen <span className="font-mono text-primary">{candidate.generation ?? "—"}</span>
            <span className="text-slate mx-2">|</span>
            Fitness <span className="font-mono text-primary">{candidate.fitness?.toFixed(2) ?? "—"}</span>
          </div>
        </div>
        <EvolutionVerdictBadge verdict={candidate.gateVerdict} />
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {isBaseline && (
          <span className="px-2 py-0.5 rounded-md text-[11px] font-mono border border-slate/40 bg-obsidian/40 text-secondary">
            BASELINE
          </span>
        )}
        {isBest && (
          <span className="px-2 py-0.5 rounded-md text-[11px] font-mono border border-slate/40 bg-obsidian/40 text-secondary">
            BEST
          </span>
        )}
        {candidate.gateChecks.slice(0, 3).map((gate) => (
          <span
            key={gate.id}
            className="px-2 py-0.5 rounded-md text-[11px] font-mono border border-slate/30 bg-obsidian/20 text-tertiary"
            title={gate.threshold !== undefined ? `${gate.label} ≥ ${gate.threshold.toFixed(2)}` : gate.label}
          >
            {gate.label}
          </span>
        ))}
      </div>
    </button>
  );
}

function ComparePane({
  title,
  candidate,
}: {
  title: string;
  candidate: EvolutionCandidateSummary | null;
}) {
  return (
    <div className="mc-panel p-3">
      <div className="flex items-center justify-between gap-3">
        <div className="text-xs font-mono text-tertiary">{title.toUpperCase()}</div>
        <EvolutionVerdictBadge verdict={candidate?.gateVerdict ?? "pending"} />
      </div>
      <div className="mt-2">
        <EvolutionThumbnail
          alt={candidate?.label ?? title}
          src={candidate?.thumbnailUrl}
          className="w-full aspect-video"
        />
      </div>
      <div className="mt-3">
        <div className="text-sm text-primary truncate">{candidate?.label ?? "—"}</div>
        <div className="text-xs text-secondary mt-1 flex flex-wrap gap-x-3 gap-y-1">
          <span>
            Gen <span className="font-mono text-primary">{candidate?.generation ?? "—"}</span>
          </span>
          <span>
            Fitness <span className="font-mono text-primary">{candidate?.fitness?.toFixed(2) ?? "—"}</span>
          </span>
        </div>
      </div>
    </div>
  );
}

function GateDeltaRow({
  gateId,
  baseline,
  selected,
}: {
  gateId: string;
  baseline: EvolutionGateCheck | undefined;
  selected: EvolutionGateCheck | undefined;
}) {
  const a = baseline?.score;
  const b = selected?.score;
  const delta = a !== undefined && b !== undefined ? b - a : undefined;

  const deltaClass =
    delta === undefined
      ? "text-tertiary"
      : delta > 0
        ? "text-success"
        : delta < 0
          ? "text-error"
          : "text-secondary";

  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <div className="text-sm text-secondary min-w-0 truncate">{selected?.label ?? baseline?.label ?? gateId}</div>
      <div className="flex items-center gap-3 flex-shrink-0 font-mono text-xs">
        <span className="text-tertiary w-12 text-right">{a?.toFixed(2) ?? "—"}</span>
        <span className="text-tertiary w-12 text-right">{b?.toFixed(2) ?? "—"}</span>
        <span className={`${deltaClass} w-12 text-right`}>{formatDelta(delta)}</span>
      </div>
    </div>
  );
}

export function EvolutionDecisionView({ activeProject, runId }: EvolutionDecisionViewProps) {
  const navigate = useNavigate();
  const detail = getMockEvolutionRunDetail(runId);

  const run = detail?.run ?? null;
  const candidates = useMemo(() => detail?.candidates ?? [], [detail]);

  const [baselineCandidateId, setBaselineCandidateId] = useLocalStorage<string | null>(
    `evolution:baseline:${runId}`,
    run?.baselineCandidateId ?? null
  );

  const [selectedCandidateId, setSelectedCandidateId] = useLocalStorage<string | null>(
    `evolution:selected:${runId}`,
    run?.bestCandidateId ?? baselineCandidateId ?? run?.baselineCandidateId ?? null
  );

  const baselineCandidate =
    candidates.find((c) => c.id === baselineCandidateId) ?? candidates[0] ?? null;
  const selectedCandidate =
    candidates.find((c) => c.id === selectedCandidateId) ?? baselineCandidate;

  const sortedCandidates = useMemo(() => {
    const copied = [...candidates];
    copied.sort((a, b) => {
      const vr = verdictRank(b.gateVerdict) - verdictRank(a.gateVerdict);
      if (vr !== 0) return vr;
      return (b.fitness ?? 0) - (a.fitness ?? 0);
    });
    return copied;
  }, [candidates]);

  const baselineGateMap = useMemo(() => {
    const map = new Map<string, EvolutionGateCheck>();
    baselineCandidate?.gateChecks.forEach((g) => map.set(g.id, g));
    return map;
  }, [baselineCandidate]);

  const selectedGateMap = useMemo(() => {
    const map = new Map<string, EvolutionGateCheck>();
    selectedCandidate?.gateChecks.forEach((g) => map.set(g.id, g));
    return map;
  }, [selectedCandidate]);

  const canPromote =
    Boolean(selectedCandidate?.id) && Boolean(baselineCandidate?.id) && selectedCandidate?.id !== baselineCandidate?.id;

  const handlePromote = useCallback(() => {
    if (!run || !selectedCandidate) return;
    setBaselineCandidateId(selectedCandidate.id);
    toastSuccess(`Adopted “${selectedCandidate.label}” as baseline`, run.name);
  }, [run, selectedCandidate, setBaselineCandidateId]);

  if (!activeProject) return null;

  if (!run) {
    return (
      <div className="h-full flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <button type="button" className="mc-btn text-sm px-3 py-1.5" onClick={() => navigate("/evolution")}>
            {"\u2190"} Back to experiments
          </button>
        </div>
        <div className="mc-panel p-6">
          <div className="text-primary font-semibold">Experiment not found</div>
          <div className="text-secondary mt-1">No run exists for id: <span className="font-mono text-primary">{runId}</span></div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col gap-4 overflow-hidden">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <button
            type="button"
            className="mc-btn text-sm px-3 py-1.5"
            onClick={() => navigate("/evolution")}
          >
            {"\u2190"} Experiments
          </button>
          <div className="mt-3 flex items-center gap-2 min-w-0">
            <h1 className="text-2xl font-semibold text-primary tracking-tight truncate">{run.name}</h1>
            <EvolutionStatusBadge status={run.status} />
          </div>
          <div className="text-sm text-secondary mt-1">{run.objective}</div>
          <div className="mt-2">
            <EvolutionBudgetChips budget={run.budget} />
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            type="button"
            className={`mc-btn text-sm px-3 py-1.5 ${canPromote ? "" : "opacity-60"}`}
            onClick={handlePromote}
            disabled={!canPromote}
            title={!canPromote ? "Select a non-baseline candidate to adopt" : undefined}
          >
            Promote / Adopt
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-hidden grid grid-cols-1 xl:grid-cols-[420px_1fr] gap-4">
        <div className="mc-panel p-3 overflow-hidden flex flex-col">
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm text-primary font-semibold">Candidates</div>
            <div className="text-xs font-mono text-tertiary">{candidates.length}</div>
          </div>
          <div className="mt-3 flex-1 overflow-auto">
            <div className="grid grid-cols-2 gap-3">
              {sortedCandidates.map((candidate) => (
                <CandidateCard
                  key={candidate.id}
                  candidate={candidate}
                  isSelected={candidate.id === selectedCandidate?.id}
                  isBaseline={candidate.id === baselineCandidate?.id}
                  isBest={candidate.id === run.bestCandidateId}
                  onSelect={setSelectedCandidateId}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-hidden flex flex-col gap-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ComparePane title="Baseline" candidate={baselineCandidate} />
            <ComparePane title="Selected" candidate={selectedCandidate} />
          </div>

          <div className="mc-panel overflow-hidden">
            <div className="mc-panel-header">
              <span className="mc-panel-title">Compare vs Baseline</span>
              <div className="mc-panel-actions">
                <span className="text-xs font-mono text-tertiary">
                  Δ fitness{" "}
                  <span
                    className={
                      (selectedCandidate?.fitness ?? 0) - (baselineCandidate?.fitness ?? 0) > 0
                        ? "text-success"
                        : (selectedCandidate?.fitness ?? 0) - (baselineCandidate?.fitness ?? 0) < 0
                          ? "text-error"
                          : "text-secondary"
                    }
                  >
                    {formatDelta(
                      (selectedCandidate?.fitness ?? 0) - (baselineCandidate?.fitness ?? 0)
                    )}
                  </span>
                </span>
              </div>
            </div>

            <div className="p-4">
              <div className="flex items-center justify-between gap-3 text-xs font-mono text-tertiary">
                <div>Gate</div>
                <div className="flex items-center gap-3">
                  <span className="w-12 text-right">Base</span>
                  <span className="w-12 text-right">Sel</span>
                  <span className="w-12 text-right">Δ</span>
                </div>
              </div>
              <div className="mt-2 border-t border-slate/30 pt-2">
                {Array.from(new Set([...baselineGateMap.keys(), ...selectedGateMap.keys()])).map(
                  (gateId) => (
                    <GateDeltaRow
                      key={gateId}
                      gateId={gateId}
                      baseline={baselineGateMap.get(gateId)}
                      selected={selectedGateMap.get(gateId)}
                    />
                  )
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default EvolutionDecisionView;
