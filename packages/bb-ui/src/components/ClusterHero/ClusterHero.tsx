"use client";

import { cn } from "../../lib/utils";
import { getClusterConfig } from "./config";
import type { ClusterHeroProps } from "./types";
import { VideoBackground } from "./VideoBackground";
import { GradientVeil } from "./GradientVeil";
import { ClusterAtmosphere } from "./ClusterAtmosphere";
import { StructuralElements } from "./StructuralElements";
import { BriefingPanel } from "./BriefingPanel";
import { SigilMonument } from "./SigilMonument";
import { LiveStrip } from "./LiveStrip";
import { ClusterRail } from "./ClusterRail";
import { useVideoPreload } from "./useVideoPreload";

/**
 * ClusterHero is the main hero component for cluster landing pages.
 * Uses a "Monument + Briefing" layout with 12-column grid:
 *
 * Layout:
 * - cols 1-4: BriefingPanel (top-left)
 * - cols 5-8: Empty space (mood/atmosphere)
 * - cols 9-12: SigilMonument (mid-right)
 * - cols 5-12, bottom: LiveStrip
 * - Bottom-left fixed: ClusterRail
 *
 * Layers (z-index order):
 * - z-0: VideoBackground
 * - z-5: StructuralElements (brackets, vignette, grid)
 * - z-10: ClusterAtmosphere
 * - z-20: GradientVeil
 * - z-30: Grid content (BriefingPanel, SigilMonument, LiveStrip, ClusterRail)
 */
export function ClusterHero({ cluster, className }: ClusterHeroProps) {
  const config = getClusterConfig(cluster);

  // Preload video and poster assets for faster loading
  useVideoPreload({
    videoSrc: config.videoSrc,
    posterSrc: config.videoPoster,
  });

  return (
    <section
      className={cn(
        "relative min-h-screen overflow-hidden bg-black",
        className
      )}
      style={{ "--cluster-accent": config.accentColor } as React.CSSProperties}
    >
      {/* Background layers */}
      <VideoBackground
        videoSrc={config.videoSrc}
        posterSrc={config.videoPoster}
        preload={true}
        className="z-0"
      />
      <StructuralElements
        accentColor={config.accentColor}
        className="z-[5]"
      />
      <ClusterAtmosphere
        config={config.atmosphere}
        accentColor={config.accentColor}
        className="z-10"
      />
      <GradientVeil className="z-20" />

      {/* Grid content layer */}
      <div className="absolute inset-0 z-30 grid grid-cols-12 grid-rows-[auto_1fr_auto_auto] gap-4 px-12 py-8 md:px-16 md:py-12">
        {/* Briefing Panel - top-left (cols 1-4, rows 1-2) */}
        <div className="col-span-12 md:col-span-4 row-span-1 md:row-span-2 self-start pt-8">
          <BriefingPanel
            description={config.description}
            capabilities={config.capabilities}
            fastPath={config.fastPath}
            status={config.status}
            accentColor={config.accentColor}
          />
        </div>

        {/* Empty space - center (cols 5-8) - implicitly empty */}

        {/* Sigil Monument - right (cols 9-12, rows 1-3) */}
        <div className="col-span-12 md:col-span-4 md:col-start-9 row-span-1 md:row-span-3 flex items-center justify-center">
          <SigilMonument
            name={config.name}
            tagline={config.tagline}
            latinMotto={config.latinMotto}
            sigilSrc={config.sigilSrc}
            accentColor={config.accentColor}
          />
        </div>

        {/* Live Strip - bottom center (cols 5-12, row 4) */}
        <div className="col-span-12 md:col-span-8 md:col-start-5 row-start-4 self-end mb-24 md:mb-16">
          <LiveStrip
            moduleType={config.liveModule}
            content={config.liveContent}
            accentColor={config.accentColor}
          />
        </div>
      </div>

      {/* Cluster Rail - bottom-left fixed */}
      <div className="absolute bottom-0 left-0 z-40 px-12 pb-8 md:px-16 md:pb-12">
        <ClusterRail
          name={config.name}
          tagline={config.tagline}
          metrics={config.metrics}
          buttons={config.buttons}
          accentColor={config.accentColor}
        />
      </div>
    </section>
  );
}

export default ClusterHero;
