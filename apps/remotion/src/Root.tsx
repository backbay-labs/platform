/**
 * Root component - Registers all compositions
 */

import { Composition } from "remotion";
import { RunFilm } from "./RunFilm";
import type { RunFilmProps } from "./types";
import type {
  NewsSegmentProps,
  TutorialVideoProps,
  ShowIntroProps,
  ProductSpotlightProps,
  PodcastClipProps,
  DataReportProps,
} from "./types";
import { NewsSegment } from "./compositions/NewsSegment";
import { TutorialVideo } from "./compositions/TutorialVideo";
import { ShowIntro } from "./compositions/ShowIntro";
import { ProductSpotlight } from "./compositions/ProductSpotlight";
import { PodcastClip } from "./compositions/PodcastClip";
import { DataReport } from "./compositions/DataReport";
import {
  NewsSegmentSchema,
  TutorialVideoSchema,
  ShowIntroSchema,
  ProductSpotlightSchema,
  PodcastClipSchema,
  DataReportSchema,
} from "./cinema-schemas";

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

      {/* ========== NPC.TV Cinema Compositions ========== */}

      {/* NewsSegment - 16:9 */}
      <Composition<NewsSegmentProps>
        id="NewsSegment"
        component={NewsSegment}
        schema={NewsSegmentSchema}
        durationInFrames={450}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={{
          headline: "Agent Autonomously Ships Production Feature",
          subheadline: "Cyntra orchestrator completes full cycle in under 3 minutes",
          anchorName: "NPC Anchor",
          ticker: "BREAKING: AI agents now producing cinema-quality video content autonomously",
          category: "breaking",
        }}
      />
      {/* NewsSegment - Vertical */}
      <Composition<NewsSegmentProps>
        id="NewsSegmentVertical"
        component={NewsSegment}
        schema={NewsSegmentSchema}
        durationInFrames={450}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          headline: "Agent Autonomously Ships Production Feature",
          category: "breaking",
        }}
      />
      {/* NewsSegment - Square */}
      <Composition<NewsSegmentProps>
        id="NewsSegmentSquare"
        component={NewsSegment}
        schema={NewsSegmentSchema}
        durationInFrames={450}
        fps={30}
        width={1080}
        height={1080}
        defaultProps={{
          headline: "Agent Autonomously Ships Production Feature",
          category: "breaking",
        }}
      />

      {/* TutorialVideo - 16:9 */}
      <Composition<TutorialVideoProps>
        id="TutorialVideo"
        component={TutorialVideo}
        schema={TutorialVideoSchema}
        durationInFrames={900}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={{
          title: "Getting Started with Cyntra",
          steps: [
            { heading: "Install the CLI", body: "Run the installer to set up your workspace.", code: "curl -fsSL https://cyntra.dev/install | sh", durationFrames: 200 },
            { heading: "Initialize a Project", body: "Create a new Cyntra project from a template.", code: "cyntra init my-project --template=default", durationFrames: 200 },
            { heading: "Run Your First Swarm", body: "Launch the orchestrator and watch agents collaborate.", code: "cyntra run --watch", durationFrames: 200 },
          ],
          totalFrames: 900,
          theme: "dark",
        }}
      />

      {/* ShowIntro - 16:9 */}
      <Composition<ShowIntroProps>
        id="ShowIntro"
        component={ShowIntro}
        schema={ShowIntroSchema}
        durationInFrames={300}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={{
          showName: "The NPC Report",
          episode: "Episode 01",
          tagline: "Where agents make the news",
          palette: "neon",
        }}
      />
      {/* ShowIntro - Vertical */}
      <Composition<ShowIntroProps>
        id="ShowIntroVertical"
        component={ShowIntro}
        schema={ShowIntroSchema}
        durationInFrames={300}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          showName: "The NPC Report",
          episode: "Episode 01",
          palette: "neon",
        }}
      />

      {/* ProductSpotlight - 16:9 */}
      <Composition<ProductSpotlightProps>
        id="ProductSpotlight"
        component={ProductSpotlight}
        schema={ProductSpotlightSchema}
        durationInFrames={900}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={{
          productName: "Cyntra Platform",
          features: [
            { icon: "\u26a1", title: "Lightning Fast", description: "Sub-second agent orchestration with speculative execution." },
            { icon: "\ud83d\udd12", title: "Secure by Default", description: "Zero-trust architecture with policy gates at every step." },
            { icon: "\ud83c\udf10", title: "Scale Anywhere", description: "From local dev to planetary-scale swarm deployments." },
          ],
          ctaText: "Get Started Free",
          theme: "bold",
        }}
      />

      {/* PodcastClip - 16:9 */}
      <Composition<PodcastClipProps>
        id="PodcastClip"
        component={PodcastClip}
        schema={PodcastClipSchema}
        durationInFrames={900}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={{
          guestName: "Dr. Ada Lovelace",
          guestTitle: "Chief Architect, Cyntra Labs",
          showName: "NPC Podcast",
          quote: "The future of software engineering is not about writing code. It is about orchestrating intelligence.",
          totalFrames: 900,
        }}
      />
      {/* PodcastClip - Vertical */}
      <Composition<PodcastClipProps>
        id="PodcastClipVertical"
        component={PodcastClip}
        schema={PodcastClipSchema}
        durationInFrames={450}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          guestName: "Dr. Ada Lovelace",
          guestTitle: "Chief Architect",
          showName: "NPC Podcast",
          quote: "The future of software is orchestrating intelligence.",
          totalFrames: 450,
        }}
      />

      {/* DataReport - 16:9 */}
      <Composition<DataReportProps>
        id="DataReport"
        component={DataReport}
        schema={DataReportSchema}
        durationInFrames={1800}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={{
          title: "Q4 Swarm Performance Report",
          subtitle: "Aggregate metrics across all production runs",
          stats: [
            { label: "Total Runs", value: "12,847", trend: "up" },
            { label: "Success Rate", value: "99.2", unit: "%", trend: "up" },
            { label: "Avg Latency", value: "340", unit: "ms", trend: "down" },
            { label: "Cost per Run", value: "$0.42", trend: "down" },
          ],
          narrative: [
            "Agent throughput increased 34% quarter over quarter, driven by speculative execution improvements.",
            "Policy gate failures dropped to 0.8%, the lowest in platform history.",
            "The new funnel merge algorithm reduced redundant work by 28%.",
          ],
          source: "Cyntra Analytics Dashboard",
        }}
      />
    </>
  );
};

export default RemotionRoot;
