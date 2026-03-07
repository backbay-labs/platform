/**
 * Cinema composition prop types for NPC.tv productions
 */

// NewsSegment
export interface NewsSegmentProps {
  headline: string;
  subheadline?: string;
  anchorName?: string;
  ticker?: string;
  category: "breaking" | "report" | "feature" | "live";
  accentColor?: string;
  logoUrl?: string;
  backgroundVideoUrl?: string;
}

// TutorialVideo
export interface TutorialVideoProps {
  title: string;
  steps: Array<{
    heading: string;
    body: string;
    code?: string;
    visual?: "package" | "shelf" | "compose" | "gateway" | "enforce" | "receipt";
    durationFrames: number;
  }>;
  totalFrames: number;
  theme: "light" | "dark" | "terminal" | "backbay";
}

// ShowIntro
export interface ShowIntroProps {
  showName: string;
  episode?: string;
  tagline?: string;
  palette: "neon" | "corporate" | "cinematic" | "retro" | "backbay";
}

// ProductSpotlight
export interface ProductSpotlightProps {
  productName: string;
  features: Array<{
    icon: string;
    title: string;
    description: string;
  }>;
  ctaText?: string;
  theme: "minimal" | "bold" | "glassmorphism" | "backbay";
}

// PodcastClip
export interface PodcastClipProps {
  guestName: string;
  guestTitle?: string;
  showName: string;
  quote: string;
  totalFrames: number;
}

// DataReport
export interface DataReportProps {
  title: string;
  subtitle?: string;
  visual?: "constellation" | "flywheel" | "runtime-hub";
  stats: Array<{
    label: string;
    value: string;
    unit?: string;
    trend?: "up" | "down" | "flat";
  }>;
  narrative: string[];
  source?: string;
}
