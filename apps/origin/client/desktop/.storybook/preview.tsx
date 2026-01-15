import React from "react";
import type { Preview } from "@storybook/react-vite";

// Import our design tokens and styles
import "../src/styles.css";

const preview: Preview = {
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
    // Dark theme background to match our app
    backgrounds: {
      default: "void",
      values: [
        { name: "void", value: "oklch(8% 0.02 260)" },
        { name: "abyss", value: "oklch(12% 0.02 260)" },
        { name: "obsidian", value: "oklch(18% 0.015 260)" },
      ],
    },
    // A11y addon configuration
    a11y: {
      // Run a11y checks on all stories
      config: {
        rules: [
          // Disable region rule for isolated components
          { id: "region", enabled: false },
        ],
      },
    },
    // Layout padding
    layout: "padded",
  },
  // Global decorators
  decorators: [
    (Story) => (
      <div
        style={{
          fontFamily: "var(--font-sans)",
          color: "var(--text-primary)",
        }}
      >
        <Story />
      </div>
    ),
  ],
  // Global tags for autodocs
  tags: ["autodocs"],
};

export default preview;
