/**
 * Interpretation Service types - AI-powered sigil readings.
 */

export interface SigilInterpretation {
  sigilId: string;
  reading: string;
  themes: string[];
  epochNarrative: string | null;
  generatedAt: string;
  cached: boolean;
}

export interface InterpretationRequest {
  sigilId: string;
  intention: string;
  style: string;
  rarity: string;
  complexity: number;
  epochId: string;
  traits: Record<string, unknown> | null;
  parentIntention?: string | null;
}

export interface InterpretationConfig {
  model: string;
  maxTokens: number;
  temperature: number;
}

export const DEFAULT_INTERPRETATION_CONFIG: InterpretationConfig = {
  model: "claude-3-5-sonnet-20241022",
  maxTokens: 1024,
  temperature: 0.8,
};

export interface ThemeExtraction {
  themes: string[];
  dominantElement: string;
  emotionalTone: string;
}
