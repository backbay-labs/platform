/**
 * UI Critic Type Definitions
 *
 * Types for the multi-signal UI quality evaluation system.
 * Part of the Cyntra UI-Fab Loop.
 */

/**
 * @typedef {Object} CriticCheck
 * @property {string} name - Check name
 * @property {boolean} passed - Whether check passed
 * @property {string} [details] - Additional details
 * @property {number} [score] - Score 0-1 for weighted checks
 */

/**
 * @typedef {Object} CriticResult
 * @property {string} critic - Critic name
 * @property {number} score - Score 0.0 - 1.0
 * @property {number} weight - Weight for aggregation
 * @property {boolean} passed - Whether critic passed
 * @property {CriticCheck[]} checks - Individual checks
 * @property {string[]} suggestions - Improvement suggestions
 */

/**
 * @typedef {Object} VerdictResult
 * @property {boolean} passed - Overall pass/fail
 * @property {number} score - Weighted average score
 * @property {CriticResult[]} critics - All critic results
 * @property {string[]} blockers - Critical failures
 * @property {string[]} suggestions - All improvement suggestions
 */

/**
 * @typedef {Object} CriticConfig
 * @property {string} name - Critic name
 * @property {number} weight - Weight 0.0 - 1.0
 * @property {boolean} [required] - If true, failure blocks verdict
 * @property {Object} [options] - Critic-specific options
 */

/**
 * @typedef {Object} GateConfig
 * @property {string} name - Gate name
 * @property {string} version - Gate version
 * @property {number} passThreshold - Minimum score to pass (0.0 - 1.0)
 * @property {CriticConfig[]} critics - Configured critics
 */

/**
 * @typedef {Object} RenderManifest
 * @property {string} version
 * @property {string} created
 * @property {Object} config
 * @property {Object} stats
 * @property {Array} captures
 * @property {Array} errors
 */

export const CRITIC_NAMES = {
  FUNCTIONAL: "functional",
  ACCESSIBILITY: "accessibility",
  PERFORMANCE: "performance",
  VISUAL: "visual",
  AESTHETIC: "aesthetic",
  CONSISTENCY: "consistency",
};

export const DEFAULT_WEIGHTS = {
  [CRITIC_NAMES.FUNCTIONAL]: 0.25,
  [CRITIC_NAMES.ACCESSIBILITY]: 0.20,
  [CRITIC_NAMES.PERFORMANCE]: 0.15,
  [CRITIC_NAMES.VISUAL]: 0.15,
  [CRITIC_NAMES.AESTHETIC]: 0.15,
  [CRITIC_NAMES.CONSISTENCY]: 0.10,
};
