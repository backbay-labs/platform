/**
 * Zod schemas for NPC.TV Cinema compositions
 *
 * These mirror cinema-types.ts exactly and provide:
 * - Remotion Studio sidebar form controls (dropdowns, text inputs, array editors)
 * - Runtime validation for props loaded from JSON files
 *
 * Uses Zod v3 (Remotion 4.0.x pre-4.0.426 requirement)
 */

import { z } from "zod";

// ── NewsSegment ──────────────────────────────────────────────────────────────

export const NewsSegmentSchema = z.object({
  headline: z.string().describe("Headline"),
  subheadline: z.string().optional().describe("Subheadline"),
  anchorName: z.string().optional().describe("Anchor name"),
  ticker: z.string().optional().describe("Ticker text"),
  category: z
    .enum(["breaking", "report", "feature", "live"])
    .describe("Category"),
  accentColor: z.string().optional().describe("Accent color (hex)"),
  logoUrl: z.string().optional().describe("Logo URL"),
  backgroundVideoUrl: z
    .string()
    .optional()
    .describe("Background video URL"),
});

// ── TutorialVideo ────────────────────────────────────────────────────────────

const TutorialStepSchema = z.object({
  heading: z.string().describe("Step heading"),
  body: z.string().describe("Step body text"),
  code: z.string().optional().describe("Code snippet"),
  visual: z
    .enum(["package", "shelf", "compose", "gateway", "enforce", "receipt"])
    .optional()
    .describe("Visual type"),
  durationFrames: z.number().describe("Duration in frames"),
});

export const TutorialVideoSchema = z.object({
  title: z.string().describe("Tutorial title"),
  steps: z.array(TutorialStepSchema).describe("Tutorial steps"),
  totalFrames: z.number().describe("Total duration in frames"),
  theme: z
    .enum(["light", "dark", "terminal", "backbay"])
    .describe("Theme"),
});

// ── ShowIntro ────────────────────────────────────────────────────────────────

export const ShowIntroSchema = z.object({
  showName: z.string().describe("Show name"),
  episode: z.string().optional().describe("Episode label"),
  tagline: z.string().optional().describe("Tagline"),
  palette: z
    .enum(["neon", "corporate", "cinematic", "retro", "backbay"])
    .describe("Color palette"),
});

// ── ProductSpotlight ─────────────────────────────────────────────────────────

const ProductFeatureSchema = z.object({
  icon: z.string().describe("Icon (emoji or URL)"),
  title: z.string().describe("Feature title"),
  description: z.string().describe("Feature description"),
});

export const ProductSpotlightSchema = z.object({
  productName: z.string().describe("Product name"),
  features: z
    .array(ProductFeatureSchema)
    .describe("Product features"),
  ctaText: z.string().optional().describe("Call-to-action text"),
  theme: z
    .enum(["minimal", "bold", "glassmorphism", "backbay"])
    .describe("Theme"),
});

// ── PodcastClip ──────────────────────────────────────────────────────────────

export const PodcastClipSchema = z.object({
  guestName: z.string().describe("Guest name"),
  guestTitle: z.string().optional().describe("Guest title"),
  showName: z.string().describe("Show name"),
  quote: z.string().describe("Featured quote"),
  totalFrames: z.number().describe("Total duration in frames"),
});

// ── DataReport ───────────────────────────────────────────────────────────────

const StatItemSchema = z.object({
  label: z.string().describe("Stat label"),
  value: z.string().describe("Stat value"),
  unit: z.string().optional().describe("Unit"),
  trend: z
    .enum(["up", "down", "flat"])
    .optional()
    .describe("Trend direction"),
});

export const DataReportSchema = z.object({
  title: z.string().describe("Report title"),
  subtitle: z.string().optional().describe("Subtitle"),
  visual: z
    .enum(["constellation", "flywheel", "runtime-hub"])
    .optional()
    .describe("Visual type"),
  stats: z.array(StatItemSchema).describe("Statistics"),
  narrative: z.array(z.string()).describe("Narrative paragraphs"),
  source: z.string().optional().describe("Data source"),
});

// ── Registry ─────────────────────────────────────────────────────────────────

export const CINEMA_SCHEMAS = {
  NewsSegment: NewsSegmentSchema,
  NewsSegmentVertical: NewsSegmentSchema,
  NewsSegmentSquare: NewsSegmentSchema,
  TutorialVideo: TutorialVideoSchema,
  ShowIntro: ShowIntroSchema,
  ShowIntroVertical: ShowIntroSchema,
  ProductSpotlight: ProductSpotlightSchema,
  PodcastClip: PodcastClipSchema,
  PodcastClipVertical: PodcastClipSchema,
  DataReport: DataReportSchema,
} as const;

export type CinemaCompositionId = keyof typeof CINEMA_SCHEMAS;
