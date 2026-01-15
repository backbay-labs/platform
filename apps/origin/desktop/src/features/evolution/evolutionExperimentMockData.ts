/**
 * Mock evolution experiment data for the Experiment Manager + Decision screens.
 *
 * This is intentionally structured like a future data provider so swapping to a real backend
 * becomes a narrow refactor.
 */

import type {
  EvolutionCandidateSummary,
  EvolutionGateCheck,
  EvolutionGateVerdict,
  EvolutionRunDetail,
  EvolutionRunStatus,
  EvolutionRunSummary,
  GenerationSummary,
} from "@/types";
import { generateMockEvolutionState } from "./evolutionMockData";

type RunSeedConfig = {
  id: string;
  name: string;
  objective: string;
  status: EvolutionRunStatus;
  maxGeneration: number;
  seedOffset: number;
  budget?: EvolutionRunSummary["budget"];
};

const NOW = Date.now();

const RUNS: RunSeedConfig[] = [
  {
    id: "outora-library",
    name: "Outora Library",
    objective: "Find a high-realism baseline with stable geometry under 50k verts.",
    status: "completed",
    maxGeneration: 42,
    seedOffset: 0,
    budget: { maxGenerations: 50, maxMinutes: 120, maxUsd: 25 },
  },
  {
    id: "industrial-nebula-solarpunk",
    name: "Industrial Nebula Solarpunk",
    objective: "Improve silhouette + palette alignment while keeping speed acceptable.",
    status: "running",
    maxGeneration: 18,
    seedOffset: 113,
    budget: { maxGenerations: 60, maxMinutes: 180, maxUsd: 40 },
  },
  {
    id: "dark-dungeon",
    name: "Dark Dungeon",
    objective: "Reduce structural failures and increase critic pass-rate consistency.",
    status: "paused",
    maxGeneration: 27,
    seedOffset: 271,
    budget: { maxGenerations: 80, maxMinutes: 240, maxUsd: 60 },
  },
];

const DEFAULT_GATE_THRESHOLDS: Record<string, number> = {
  geometry: 0.55,
  alignment: 0.55,
  realism: 0.55,
  structural: 0.55,
};

function summarizeGates(criticScores: Record<string, number> | undefined): {
  gateVerdict: EvolutionGateVerdict;
  gateChecks: EvolutionGateCheck[];
} {
  const gateChecks: EvolutionGateCheck[] = Object.entries(DEFAULT_GATE_THRESHOLDS).map(
    ([id, threshold]) => {
      const score = criticScores?.[id];
      const verdict: EvolutionGateVerdict =
        score === undefined ? "pending" : score >= threshold ? "pass" : "fail";

      return {
        id,
        label: id.charAt(0).toUpperCase() + id.slice(1),
        verdict,
        score,
        threshold,
      };
    }
  );

  const gateVerdict: EvolutionGateVerdict = gateChecks.some((g) => g.verdict === "fail")
    ? "fail"
    : gateChecks.some((g) => g.verdict === "pending")
      ? "pending"
      : "pass";

  return { gateVerdict, gateChecks };
}

function generationToCandidate(runId: string, generation: GenerationSummary): EvolutionCandidateSummary {
  const { gateVerdict, gateChecks } = summarizeGates(generation.criticScores);

  return {
    id: `${runId}:${generation.bestAsset.id}`,
    runId,
    label: generation.bestAsset.name,
    generation: generation.generation,
    fitness: generation.fitnessScore,
    thumbnailUrl: generation.bestAsset.thumbnailUrl,
    modelUrl: generation.bestAsset.modelUrl,
    gateVerdict,
    gateChecks,
    criticScores: generation.criticScores,
  };
}

function buildRunDetail(config: RunSeedConfig): EvolutionRunDetail {
  const state = generateMockEvolutionState(
    config.maxGeneration,
    config.status === "running",
    config.seedOffset
  );

  const candidates = state.generationGallery.map((g) => generationToCandidate(config.id, g));

  const bestCandidate =
    candidates
      .filter((c) => c.gateVerdict === "pass")
      .reduce<EvolutionCandidateSummary | null>(
        (best, c) => (!best || (c.fitness ?? 0) > (best.fitness ?? 0) ? c : best),
        null
      ) ??
    candidates.reduce<EvolutionCandidateSummary | null>(
      (best, c) => (!best || (c.fitness ?? 0) > (best.fitness ?? 0) ? c : best),
      null
    );

  const baselineCandidate = candidates.reduce<EvolutionCandidateSummary | null>((baseline, c) => {
    if (!baseline) return c;
    const genA = baseline.generation ?? Number.MAX_SAFE_INTEGER;
    const genB = c.generation ?? Number.MAX_SAFE_INTEGER;
    return genB < genA ? c : baseline;
  }, null);

  const createdAt = NOW - config.seedOffset * 60_000;
  const updatedAt = NOW - Math.floor(config.seedOffset / 3) * 60_000;

  const run: EvolutionRunSummary = {
    id: config.id,
    name: config.name,
    objective: config.objective,
    status: config.status,
    budget: config.budget,
    bestCandidateId: bestCandidate?.id,
    baselineCandidateId: baselineCandidate?.id,
    createdAt,
    updatedAt,
  };

  return { run, candidates };
}

const RUN_DETAILS: EvolutionRunDetail[] = RUNS.map(buildRunDetail).sort(
  (a, b) => b.run.updatedAt - a.run.updatedAt
);

const RUN_DETAIL_BY_ID = new Map(RUN_DETAILS.map((d) => [d.run.id, d]));

export function listMockEvolutionRuns(): EvolutionRunSummary[] {
  return RUN_DETAILS.map((d) => d.run);
}

export function getMockEvolutionRunDetail(runId: string): EvolutionRunDetail | null {
  return RUN_DETAIL_BY_ID.get(runId) ?? null;
}

