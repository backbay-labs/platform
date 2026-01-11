/**
 * Base Critic Class
 *
 * Abstract base for all UI critics.
 */

export class BaseCritic {
  constructor(name, weight, options = {}) {
    this.name = name;
    this.weight = weight;
    this.options = options;
  }

  /**
   * Evaluate the UI based on renders/manifest
   * @param {Object} context - Evaluation context
   * @param {Object} context.manifest - Render manifest
   * @param {string} context.outputDir - Output directory with screenshots
   * @param {string} context.projectRoot - Project root path
   * @returns {Promise<import('./types.js').CriticResult>}
   */
  async evaluate(context) {
    throw new Error("evaluate() must be implemented by subclass");
  }

  /**
   * Create a passing result
   */
  pass(checks = [], suggestions = []) {
    const score = this.calculateScore(checks);
    return {
      critic: this.name,
      score,
      weight: this.weight,
      passed: true,
      checks,
      suggestions,
    };
  }

  /**
   * Create a failing result
   */
  fail(checks = [], suggestions = []) {
    const score = this.calculateScore(checks);
    return {
      critic: this.name,
      score,
      weight: this.weight,
      passed: false,
      checks,
      suggestions,
    };
  }

  /**
   * Calculate score from checks
   */
  calculateScore(checks) {
    if (checks.length === 0) return 1.0;

    // If checks have individual scores, use weighted average
    const scoredChecks = checks.filter((c) => typeof c.score === "number");
    if (scoredChecks.length > 0) {
      const total = scoredChecks.reduce((sum, c) => sum + c.score, 0);
      return total / scoredChecks.length;
    }

    // Otherwise, calculate from pass/fail ratio
    const passed = checks.filter((c) => c.passed).length;
    return passed / checks.length;
  }

  /**
   * Create a check result
   */
  check(name, passed, details = null, score = null) {
    const result = { name, passed };
    if (details) result.details = details;
    if (score !== null) result.score = score;
    return result;
  }
}
