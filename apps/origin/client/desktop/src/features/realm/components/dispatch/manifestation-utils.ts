/**
 * manifestation-utils.ts - Helper functions for structure manifestation
 *
 * Utilities for inferring structure types, calculating complexity,
 * and generating names from work completion data.
 */

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export type ManifestStructureType =
  | "code"          // Crystalline tower - new features
  | "fix"           // Repair node - bug fixes, patches
  | "documentation" // Tome pedestal - docs, readmes
  | "test"          // Shield obelisk - tests, validation
  | "failed";       // Fractured shard - failed tasks

// -----------------------------------------------------------------------------
// Structure Type Inference
// -----------------------------------------------------------------------------

/** Keywords that indicate each structure type */
const TYPE_KEYWORDS: Record<ManifestStructureType, string[]> = {
  code: [
    "feature", "implement", "create", "build", "add", "develop",
    "component", "module", "function", "class", "api", "endpoint",
    "service", "integration", "system", "architecture", "scaffold",
    "refactor", "enhance", "upgrade", "migrate", "new"
  ],
  fix: [
    "fix", "bug", "patch", "repair", "resolve", "correct", "address",
    "issue", "error", "problem", "broken", "crash", "typo", "lint",
    "hotfix", "regression", "workaround", "debug", "troubleshoot"
  ],
  documentation: [
    "doc", "documentation", "readme", "comment", "jsdoc", "tsdoc",
    "guide", "tutorial", "example", "explain", "describe", "wiki",
    "changelog", "release notes", "api docs", "specification"
  ],
  test: [
    "test", "spec", "unit", "integration", "e2e", "coverage",
    "assert", "expect", "mock", "stub", "fixture", "validate",
    "verify", "check", "qa", "quality", "snapshot"
  ],
  failed: []
};

/**
 * Infer structure type from task description
 * @param task - The task description text
 * @returns The inferred structure type
 */
export function inferStructureType(task: string): ManifestStructureType {
  const lowerTask = task.toLowerCase();

  // Check each type's keywords
  for (const [type, keywords] of Object.entries(TYPE_KEYWORDS)) {
    if (type === "failed") continue; // Skip failed - it's determined by status

    for (const keyword of keywords) {
      if (lowerTask.includes(keyword)) {
        return type as ManifestStructureType;
      }
    }
  }

  // Default to code for general tasks
  return "code";
}

// -----------------------------------------------------------------------------
// Complexity Calculation
// -----------------------------------------------------------------------------

/**
 * Calculate complexity score from output content
 * @param output - The output text from the completed work
 * @returns Complexity score from 0-1
 */
export function calculateComplexity(output: string): number {
  if (!output) return 0.3;

  const factors = {
    // Length factor (up to 0.3)
    length: Math.min(output.length / 10000, 1) * 0.3,

    // Line count factor (up to 0.2)
    lines: Math.min(output.split("\n").length / 200, 1) * 0.2,

    // Code block presence (up to 0.2)
    codeBlocks: (output.match(/```/g)?.length || 0) > 2 ? 0.2 :
                (output.match(/```/g)?.length || 0) > 0 ? 0.1 : 0,

    // File changes indicator (up to 0.15)
    fileChanges: (output.match(/\.(ts|tsx|js|jsx|py|rs|go|java)/g)?.length || 0) > 5 ? 0.15 :
                 (output.match(/\.(ts|tsx|js|jsx|py|rs|go|java)/g)?.length || 0) > 0 ? 0.08 : 0,

    // Technical terms (up to 0.15)
    technicalTerms: countTechnicalTerms(output) > 10 ? 0.15 :
                    countTechnicalTerms(output) > 5 ? 0.1 :
                    countTechnicalTerms(output) > 0 ? 0.05 : 0
  };

  const total = Object.values(factors).reduce((sum, val) => sum + val, 0);

  // Ensure minimum complexity and normalize
  return Math.max(0.2, Math.min(1, total));
}

/** Count technical programming terms in text */
function countTechnicalTerms(text: string): number {
  const technicalPatterns = [
    /\bfunction\b/gi,
    /\bclass\b/gi,
    /\binterface\b/gi,
    /\btype\b/gi,
    /\basync\b/gi,
    /\bawait\b/gi,
    /\bimport\b/gi,
    /\bexport\b/gi,
    /\bconst\b/gi,
    /\blet\b/gi,
    /\bvar\b/gi,
    /\breturn\b/gi,
    /\bcomponent\b/gi,
    /\bhook\b/gi,
    /\bprop[s]?\b/gi,
    /\bstate\b/gi,
    /\beffect\b/gi,
    /\brender\b/gi
  ];

  let count = 0;
  for (const pattern of technicalPatterns) {
    const matches = text.match(pattern);
    if (matches) count += matches.length;
  }
  return count;
}

// -----------------------------------------------------------------------------
// Name Generation
// -----------------------------------------------------------------------------

/** Common words to strip from generated names */
const STRIP_WORDS = [
  "the", "a", "an", "and", "or", "but", "in", "on", "at", "to", "for",
  "of", "with", "by", "from", "as", "is", "was", "are", "were", "be",
  "been", "being", "have", "has", "had", "do", "does", "did", "will",
  "would", "could", "should", "may", "might", "must", "shall", "can",
  "this", "that", "these", "those", "it", "its", "i", "you", "we", "they",
  "please", "need", "want", "make", "create", "implement", "add", "fix"
];

/** Technical terms to keep in names */
const KEEP_TERMS = [
  "api", "ui", "ux", "cli", "sdk", "db", "auth", "nav", "modal", "form",
  "list", "grid", "card", "button", "input", "hook", "state", "store",
  "reducer", "action", "saga", "thunk", "query", "mutation", "schema"
];

/**
 * Generate a short descriptive name from task text
 * @param task - The task description
 * @returns A short, memorable name (1-3 words)
 */
export function generateStructureName(task: string): string {
  // Remove special characters and normalize
  const cleaned = task
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Split into words
  const words = cleaned.split(" ");

  // Filter out common words, keep technical terms
  const significantWords = words.filter(word => {
    if (word.length < 2) return false;
    if (STRIP_WORDS.includes(word)) return false;
    return true;
  });

  // Prioritize technical terms
  const prioritized = significantWords.sort((a, b) => {
    const aIsTech = KEEP_TERMS.includes(a);
    const bIsTech = KEEP_TERMS.includes(b);
    if (aIsTech && !bIsTech) return -1;
    if (!aIsTech && bIsTech) return 1;
    return 0;
  });

  // Take first 2-3 significant words
  const nameWords = prioritized.slice(0, 3);

  // Capitalize first letter of each word
  const formatted = nameWords
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

  // Fallback if nothing meaningful
  if (!formatted) {
    return "Creation";
  }

  return formatted;
}

// -----------------------------------------------------------------------------
// Monument Color Mapping
// -----------------------------------------------------------------------------

export type MonumentColorScheme = {
  primary: string;
  glow: string;
  accent: string;
  dark: string;
};

export const MONUMENT_COLOR_SCHEMES: Record<string, MonumentColorScheme> = {
  claude: {
    primary: "#c9a227",
    glow: "#ffd54f",
    accent: "#ff9800",
    dark: "#5c4a11"
  },
  codex: {
    primary: "#4ade80",
    glow: "#22c55e",
    accent: "#86efac",
    dark: "#166534"
  },
  opencode: {
    primary: "#4a9eff",
    glow: "#60a5fa",
    accent: "#93c5fd",
    dark: "#1e40af"
  },
  crush: {
    primary: "#a78bfa",
    glow: "#c084fc",
    accent: "#f472b6",
    dark: "#5b21b6"
  }
};

/**
 * Get color scheme for a monument type
 */
export function getMonumentColors(monumentType: string): MonumentColorScheme {
  return MONUMENT_COLOR_SCHEMES[monumentType] || MONUMENT_COLOR_SCHEMES.claude;
}

// -----------------------------------------------------------------------------
// Animation Helpers
// -----------------------------------------------------------------------------

/**
 * Easing function for manifestation animations
 * Uses ease-out-back for a slight overshoot effect
 */
export function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

/**
 * Easing function for smooth fade-ins
 * Uses ease-out-cubic
 */
export function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Easing function for dramatic reveals
 * Uses ease-out-expo
 */
export function easeOutExpo(t: number): number {
  return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
}
