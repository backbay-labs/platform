/**
 * Root component - Registers all compositions
 */

import { Composition } from "remotion";
import { RunFilm } from "./RunFilm";
import type { RunFilmProps } from "./types";

// Default/preview data for Remotion Studio
const defaultProps: RunFilmProps = {
  swarmState: {
    episodes: [
      {
        id: "ep-1",
        kind: "cycle",
        startMs: 0,
        endMs: 2000,
        concurrency: 1,
        latencyEnvelope: { p50Ms: 500, p95Ms: 1200, maxMs: 1800 },
        workCategories: { llm: 0.4, tools: 0.3, external: 0.1, gates: 0.2 },
        riskFlags: [],
      },
      {
        id: "ep-2",
        kind: "dispatch",
        startMs: 2000,
        endMs: 4500,
        concurrency: 3,
        latencyEnvelope: { p50Ms: 800, p95Ms: 1500, maxMs: 2200 },
        workCategories: { llm: 0.6, tools: 0.2, external: 0.1, gates: 0.1 },
        riskFlags: [],
      },
      {
        id: "ep-3",
        kind: "speculation",
        startMs: 4500,
        endMs: 7000,
        concurrency: 5,
        latencyEnvelope: { p50Ms: 600, p95Ms: 1400, maxMs: 2000 },
        workCategories: { llm: 0.5, tools: 0.3, external: 0.1, gates: 0.1 },
        riskFlags: ["high_cost"],
      },
      {
        id: "ep-4",
        kind: "verification",
        startMs: 7000,
        endMs: 8500,
        concurrency: 2,
        latencyEnvelope: { p50Ms: 400, p95Ms: 900, maxMs: 1200 },
        workCategories: { llm: 0.1, tools: 0.2, external: 0.1, gates: 0.6 },
        riskFlags: [],
      },
      {
        id: "ep-5",
        kind: "cycle",
        startMs: 8500,
        endMs: 10500,
        concurrency: 1,
        latencyEnvelope: { p50Ms: 700, p95Ms: 1100, maxMs: 1600 },
        workCategories: { llm: 0.5, tools: 0.3, external: 0.1, gates: 0.1 },
        riskFlags: [],
      },
    ],
    funnelGroups: [
      {
        id: "funnel-1",
        groupKey: "spec-001",
        groupType: "speculation",
        memberRunIds: ["run-a", "run-b", "run-c"],
        memberCount: 3,
        exemplarIds: ["run-b"],
        startMs: 4500,
        endMs: 7000,
      },
    ],
    outlierBeacons: [
      {
        id: "beacon-1",
        type: "slow_p95",
        severity: "warning",
        episodeRef: "ep-2",
        message: "P95 latency exceeded threshold by 25%",
        value: 1875,
        threshold: 1500,
      },
      {
        id: "beacon-2",
        type: "gate_failure",
        severity: "critical",
        episodeRef: "ep-3",
        message: "Type check failed: mypy returned errors",
      },
    ],
    exemplars: [
      {
        id: "ex-1",
        runId: "run-b",
        workcellId: "wc-1",
        toolchain: "claude",
        issueId: "issue-123",
        label: "Winner",
        artifactPath: "/runs/001/run-b",
      },
    ],
    currentTime: 10500,
    isLive: false,
  },
  runMeta: {
    runId: "cyntra-run-2024-001",
    projectName: "Cyntra Preview",
    startTime: new Date().toISOString(),
    endTime: new Date(Date.now() + 10500).toISOString(),
    totalEpisodes: 5,
    successCount: 4,
    failureCount: 1,
  },
  settings: {
    showIntro: true,
    showOutro: true,
    highlightOutliers: true,
    speedMultiplier: 10,
  },
};

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {/* Main 16:9 composition */}
      <Composition
        id="RunFilm"
        component={RunFilm}
        durationInFrames={900} // 30 seconds at 30fps
        fps={30}
        width={1920}
        height={1080}
        defaultProps={defaultProps}
      />

      {/* Square format for social media */}
      <Composition
        id="RunFilmSquare"
        component={RunFilm}
        durationInFrames={900}
        fps={30}
        width={1080}
        height={1080}
        defaultProps={defaultProps}
      />

      {/* Vertical format for mobile/stories */}
      <Composition
        id="RunFilmVertical"
        component={RunFilm}
        durationInFrames={900}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={defaultProps}
      />

      {/* Quick preview (shorter duration) */}
      <Composition
        id="RunFilmPreview"
        component={RunFilm}
        durationInFrames={450} // 15 seconds
        fps={30}
        width={1280}
        height={720}
        defaultProps={{
          ...defaultProps,
          settings: {
            ...defaultProps.settings,
            showIntro: false,
            showOutro: false,
          },
        }}
      />
    </>
  );
};

export default RemotionRoot;
