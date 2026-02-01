/**
 * Verdict Aggregator
 *
 * Combines results from all critics into a final verdict:
 * - Weighted score aggregation
 * - Required critic handling (blockers)
 * - Suggestion consolidation
 * - Pass/fail determination
 */

import { CRITIC_NAMES, DEFAULT_WEIGHTS } from "./types.js";
import { FunctionalCritic } from "./functional.js";
import { AccessibilityCritic } from "./accessibility.js";
import { VisualCritic } from "./visual.js";

/**
 * @typedef {Object} GateConfig
 * @property {string} name - Gate name
 * @property {string} version - Gate version
 * @property {number} passThreshold - Minimum weighted score to pass (0.0 - 1.0)
 * @property {Array<CriticConfig>} critics - Configured critics
 */

/**
 * @typedef {Object} CriticConfig
 * @property {string} name - Critic name
 * @property {number} weight - Weight 0.0 - 1.0
 * @property {boolean} [required] - If true, failure blocks verdict
 * @property {Object} [options] - Critic-specific options
 */

export class VerdictAggregator {
  constructor(gateConfig) {
    this.config = this.normalizeConfig(gateConfig);
    this.critics = this.instantiateCritics();
  }

  normalizeConfig(config) {
    return {
      name: config.name || "ui-gate",
      version: config.version || "1.0.0",
      passThreshold: config.passThreshold ?? 0.75,
      critics: config.critics || this.getDefaultCritics(),
    };
  }

  getDefaultCritics() {
    return [
      {
        name: CRITIC_NAMES.FUNCTIONAL,
        weight: DEFAULT_WEIGHTS[CRITIC_NAMES.FUNCTIONAL],
        required: true,
      },
      {
        name: CRITIC_NAMES.ACCESSIBILITY,
        weight: DEFAULT_WEIGHTS[CRITIC_NAMES.ACCESSIBILITY],
        required: false,
      },
      {
        name: CRITIC_NAMES.VISUAL,
        weight: DEFAULT_WEIGHTS[CRITIC_NAMES.VISUAL],
        required: false,
      },
    ];
  }

  instantiateCritics() {
    const critics = [];

    for (const criticConfig of this.config.critics) {
      const CriticClass = this.getCriticClass(criticConfig.name);
      if (CriticClass) {
        critics.push({
          instance: new CriticClass({
            weight: criticConfig.weight,
            ...criticConfig.options,
          }),
          required: criticConfig.required ?? false,
        });
      }
    }

    return critics;
  }

  getCriticClass(name) {
    const classes = {
      [CRITIC_NAMES.FUNCTIONAL]: FunctionalCritic,
      [CRITIC_NAMES.ACCESSIBILITY]: AccessibilityCritic,
      [CRITIC_NAMES.VISUAL]: VisualCritic,
      // Future critics can be added here
      // [CRITIC_NAMES.PERFORMANCE]: PerformanceCritic,
      // [CRITIC_NAMES.AESTHETIC]: AestheticCritic,
      // [CRITIC_NAMES.CONSISTENCY]: ConsistencyCritic,
    };

    return classes[name];
  }

  /**
   * Run all critics and produce a verdict
   * @param {Object} context - Evaluation context
   * @param {Object} context.manifest - Render manifest
   * @param {string} context.outputDir - Output directory with screenshots
   * @param {string} context.projectRoot - Project root path
   * @returns {Promise<import('./types.js').VerdictResult>}
   */
  async evaluate(context) {
    const results = [];
    const blockers = [];
    const allSuggestions = [];

    // Run all critics
    for (const { instance, required } of this.critics) {
      try {
        const result = await instance.evaluate(context);
        results.push(result);

        // Collect suggestions
        allSuggestions.push(...result.suggestions);

        // Check for blocking failures
        if (required && !result.passed) {
          blockers.push(`${result.critic}: ${result.suggestions[0] || "Failed"}`);
        }
      } catch (error) {
        const errorResult = {
          critic: instance.name,
          score: 0,
          weight: instance.weight,
          passed: false,
          checks: [],
          suggestions: [`Critic error: ${error.message}`],
        };
        results.push(errorResult);

        if (required) {
          blockers.push(`${instance.name}: Error - ${error.message}`);
        }
      }
    }

    // Calculate weighted score
    const weightedScore = this.calculateWeightedScore(results);

    // Determine pass/fail
    const hasBlockers = blockers.length > 0;
    const meetsThreshold = weightedScore >= this.config.passThreshold;
    const passed = !hasBlockers && meetsThreshold;

    return {
      gate: this.config.name,
      version: this.config.version,
      passed,
      score: weightedScore,
      threshold: this.config.passThreshold,
      critics: results,
      blockers,
      suggestions: this.deduplicateSuggestions(allSuggestions),
      timestamp: new Date().toISOString(),
    };
  }

  calculateWeightedScore(results) {
    if (results.length === 0) return 1.0;

    let totalWeight = 0;
    let weightedSum = 0;

    for (const result of results) {
      const weight = result.weight || 1.0;
      totalWeight += weight;
      weightedSum += result.score * weight;
    }

    return totalWeight > 0 ? weightedSum / totalWeight : 0;
  }

  deduplicateSuggestions(suggestions) {
    return [...new Set(suggestions)].slice(0, 20); // Cap at 20 suggestions
  }
}

/**
 * Default gate configuration for UI-Fab
 */
export const DEFAULT_GATE_CONFIG = {
  name: "ui-fab-gate",
  version: "1.0.0",
  passThreshold: 0.75,
  critics: [
    {
      name: CRITIC_NAMES.FUNCTIONAL,
      weight: 0.35,
      required: true,
      options: {
        runTests: true,
      },
    },
    {
      name: CRITIC_NAMES.ACCESSIBILITY,
      weight: 0.30,
      required: false,
      options: {
        storybookUrl: "http://localhost:6006",
      },
    },
    {
      name: CRITIC_NAMES.VISUAL,
      weight: 0.35,
      required: false,
      options: {
        storybookUrl: "http://localhost:6006",
        tolerance: 0.15,
      },
    },
  ],
};

/**
 * Strict gate configuration (for production releases)
 */
export const STRICT_GATE_CONFIG = {
  name: "ui-fab-gate-strict",
  version: "1.0.0",
  passThreshold: 0.90,
  critics: [
    {
      name: CRITIC_NAMES.FUNCTIONAL,
      weight: 0.30,
      required: true,
      options: {
        runTests: true,
      },
    },
    {
      name: CRITIC_NAMES.ACCESSIBILITY,
      weight: 0.35,
      required: true, // A11y is required in strict mode
      options: {
        storybookUrl: "http://localhost:6006",
      },
    },
    {
      name: CRITIC_NAMES.VISUAL,
      weight: 0.35,
      required: false,
      options: {
        storybookUrl: "http://localhost:6006",
        tolerance: 0.05, // Tighter tolerance
      },
    },
  ],
};
