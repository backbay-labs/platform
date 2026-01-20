"use client";

import { cn } from "../../lib/utils";
import { getClusterConfig } from "./config";
import type { ClusterHeroProps } from "./types";
import { VideoBackground } from "./VideoBackground";
import { GradientVeil } from "./GradientVeil";
import { HeroContent } from "./HeroContent";
import { ClusterAtmosphere } from "./ClusterAtmosphere";
import { ScrollIndicator } from "./ScrollIndicator";
import { useVideoPreload } from "./useVideoPreload";

/**
 * ClusterHero is the main hero component for cluster landing pages.
 * It composes a layered visual experience with video background,
 * atmospheric effects, gradient overlays, content, and scroll indicators.
 *
 * Layers (z-index order):
 * - z-0: VideoBackground - fullscreen video with poster fallback
 * - z-10: ClusterAtmosphere - dust motes, fog, and light effects
 * - z-20: GradientVeil - bottom gradient for text legibility
 * - z-30: HeroContent - cluster name, tagline, and action buttons
 * - z-40: ScrollIndicator - animated scroll hint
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
    >
      <VideoBackground
        videoSrc={config.videoSrc}
        posterSrc={config.videoPoster}
        preload={true}
        className="z-0"
      />
      <ClusterAtmosphere
        config={config.atmosphere}
        accentColor={config.accentColor}
        className="z-10"
      />
      <GradientVeil className="z-20" />
      <HeroContent config={config} className="z-30" />
      <ScrollIndicator className="z-40" />
    </section>
  );
}

export default ClusterHero;
