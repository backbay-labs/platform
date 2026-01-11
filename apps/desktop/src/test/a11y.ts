/**
 * Accessibility Testing Utilities
 *
 * Provides helpers for running axe-core accessibility audits on React components.
 * Part of the UI Quality Gate system.
 */

import { axe, type AxeResults } from "vitest-axe";
import type { RenderResult } from "@testing-library/react";

/**
 * Run accessibility audit on a rendered component
 *
 * @example
 * ```tsx
 * it('should have no accessibility violations', async () => {
 *   const { container } = render(<MyComponent />);
 *   await expectNoA11yViolations(container);
 * });
 * ```
 */
export async function expectNoA11yViolations(
  container: HTMLElement,
  options?: Parameters<typeof axe>[1]
): Promise<void> {
  const results = await axe(container, options);
  // @ts-expect-error - vitest-axe extends expect
  expect(results).toHaveNoViolations();
}

/**
 * Run accessibility audit and return detailed results
 * Useful for debugging or generating reports
 */
export async function getA11yResults(
  container: HTMLElement,
  options?: Parameters<typeof axe>[1]
): Promise<AxeResults> {
  return axe(container, options);
}

/**
 * Common axe rules to disable for specific contexts
 */
export const A11Y_RULE_OVERRIDES = {
  // Disable region rule for components that are part of larger layouts
  allowOrphanedContent: { rules: { region: { enabled: false } } },

  // Disable color contrast for dark theme testing (verified manually)
  skipColorContrast: { rules: { "color-contrast": { enabled: false } } },

  // For components inside modals/dialogs
  dialogContext: {
    rules: {
      region: { enabled: false },
      "aria-allowed-role": { enabled: false },
    },
  },
} as const;

/**
 * Helper to run a11y tests on a testing-library render result
 */
export async function testA11y(
  renderResult: RenderResult,
  options?: Parameters<typeof axe>[1]
): Promise<void> {
  await expectNoA11yViolations(renderResult.container, options);
}

/**
 * Severity levels for a11y violations
 */
export type A11ySeverity = "minor" | "moderate" | "serious" | "critical";

/**
 * Filter violations by severity
 */
export function filterViolationsBySeverity(
  results: AxeResults,
  minSeverity: A11ySeverity
): AxeResults["violations"] {
  const severityOrder: A11ySeverity[] = ["minor", "moderate", "serious", "critical"];
  const minIndex = severityOrder.indexOf(minSeverity);

  return results.violations.filter((v) => {
    const vIndex = severityOrder.indexOf(v.impact as A11ySeverity);
    return vIndex >= minIndex;
  });
}

/**
 * Generate a human-readable report of a11y violations
 */
export function formatA11yReport(results: AxeResults): string {
  if (results.violations.length === 0) {
    return "✅ No accessibility violations found";
  }

  const lines = [
    `❌ Found ${results.violations.length} accessibility violation(s):`,
    "",
  ];

  for (const violation of results.violations) {
    lines.push(`  [${violation.impact?.toUpperCase()}] ${violation.id}`);
    lines.push(`  ${violation.description}`);
    lines.push(`  Help: ${violation.helpUrl}`);
    lines.push(`  Affected elements: ${violation.nodes.length}`);

    for (const node of violation.nodes.slice(0, 3)) {
      lines.push(`    - ${node.target.join(" > ")}`);
      if (node.failureSummary) {
        lines.push(`      ${node.failureSummary.split("\n")[0]}`);
      }
    }

    if (violation.nodes.length > 3) {
      lines.push(`    ... and ${violation.nodes.length - 3} more`);
    }

    lines.push("");
  }

  return lines.join("\n");
}
