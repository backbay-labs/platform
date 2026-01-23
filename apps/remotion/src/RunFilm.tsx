/**
 * RunFilm - Main composition that orchestrates all scenes
 */

import {
  AbsoluteFill,
  Sequence,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { IntroScene } from "./scenes/IntroScene";
import { RiverScene } from "./scenes/RiverScene";
import { FunnelScene } from "./scenes/FunnelScene";
import { OutlierScene } from "./scenes/OutlierScene";
import { OutroScene } from "./scenes/OutroScene";
import type { RunFilmProps } from "./types";
import { COLORS } from "./styles/theme";

export const RunFilm: React.FC<RunFilmProps> = ({
  swarmState,
  runMeta,
  settings,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  // Calculate scene durations (in frames)
  const introDuration = settings.showIntro ? 90 : 0; // 3 seconds
  const outroDuration = settings.showOutro ? 90 : 0; // 3 seconds
  const mainDuration = durationInFrames - introDuration - outroDuration;

  // Calculate progress through main scene
  const currentFrameInMain = Math.max(0, frame - introDuration);
  const progress = Math.min(1, currentFrameInMain / mainDuration);

  // Check if we have data to render
  const hasEpisodes = swarmState.episodes.length > 0;
  const hasFunnels = swarmState.funnelGroups.length > 0;
  const hasOutliers = swarmState.outlierBeacons.length > 0;

  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.background }}>
      {/* Intro Scene */}
      {settings.showIntro && (
        <Sequence from={0} durationInFrames={introDuration} name="Intro">
          <IntroScene runMeta={runMeta} />
        </Sequence>
      )}

      {/* Main River Scene (always visible during main portion) */}
      <Sequence
        from={introDuration}
        durationInFrames={mainDuration}
        name="River"
      >
        <RiverScene
          episodes={swarmState.episodes}
          progress={progress}
          speedMultiplier={settings.speedMultiplier}
        />
      </Sequence>

      {/* Funnel overlays (layered on top when fan-out/fan-in occurs) */}
      {hasFunnels && (
        <Sequence
          from={introDuration}
          durationInFrames={mainDuration}
          name="Funnel"
        >
          <FunnelScene
            funnelGroups={swarmState.funnelGroups}
            episodes={swarmState.episodes}
            progress={progress}
          />
        </Sequence>
      )}

      {/* Outlier highlights (layered on top) */}
      {settings.highlightOutliers && hasOutliers && (
        <Sequence
          from={introDuration}
          durationInFrames={mainDuration}
          name="Outliers"
        >
          <OutlierScene
            beacons={swarmState.outlierBeacons}
            episodes={swarmState.episodes}
            progress={progress}
          />
        </Sequence>
      )}

      {/* Outro Scene */}
      {settings.showOutro && (
        <Sequence
          from={introDuration + mainDuration}
          durationInFrames={outroDuration}
          name="Outro"
        >
          <OutroScene runMeta={runMeta} swarmState={swarmState} />
        </Sequence>
      )}
    </AbsoluteFill>
  );
};

export default RunFilm;
