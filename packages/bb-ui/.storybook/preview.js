import "../src/styles/globals.css";

/** @type { import('@storybook/react').Preview } */
const preview = {
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
    backgrounds: {
      default: "dark",
      values: [
        { name: "dark", value: "#0a0a0f" },
        { name: "void", value: "#050508" },
        { name: "cathedral", value: "#0d0d12" },
        { name: "light", value: "#fafafa" },
      ],
    },
    layout: "fullscreen",
  },
};

export default preview;
