/**
 * @deprecated This package has been moved to @backbay/bb-ui
 * Please update your imports:
 *   import { ... } from "@backbay/bb-ui"
 * Or for specific submodules:
 *   import { ... } from "@backbay/bb-ui/workspace"
 *   import { ... } from "@backbay/bb-ui/primitives"
 *   import { ... } from "@backbay/bb-ui/theme"
 */

// Re-export everything from the new package for backwards compatibility
// Note: This requires @backbay/bb-ui to be installed

// Log deprecation warning at import time (dev only)
if (process.env.NODE_ENV === "development") {
  console.warn(
    "[@oos/ag-ui-ext] This package is deprecated. Please migrate to @backbay/bb-ui"
  );
}

// Components
export * from "./components";

// Utilities
export * from "./lib/utils";
export * from "./theme";

// Registry (for agents)
export * from "./registry";

// Workspace (for agent-composed UI)
export * from "./workspace";
