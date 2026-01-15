/// <reference types="vitest" />

declare module "vitest-axe" {
  import type { AxeResults, RunOptions, Spec } from "axe-core";

  export { AxeResults, RunOptions, Spec };

  export function axe(
    container: Element | Document,
    options?: RunOptions
  ): Promise<AxeResults>;
}

declare module "vitest-axe/matchers" {
  import type { AxeResults } from "axe-core";

  interface AxeMatchers<R = void> {
    toHaveNoViolations(): R;
  }

  export function toHaveNoViolations(results: AxeResults): {
    pass: boolean;
    message: () => string;
  };
}

declare global {
  namespace Vi {
    interface Assertion extends AxeMatchers {}
    interface AsymmetricMatchersContaining extends AxeMatchers {}
  }
}

interface AxeMatchers<R = void> {
  toHaveNoViolations(): R;
}
