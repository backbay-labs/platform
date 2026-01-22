/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./src/**/*.{js,ts,jsx,tsx}",
    "../../../../packages/bb-ui/src/**/*.{js,ts,jsx,tsx}",
    "../../../../packages/bb-ui/dist/**/*.{js,ts,jsx,tsx}",
    "./node_modules/@backbay/bb-ui/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        cluster: {
          accent: "#E8E8E8",
          "accent-dim": "#B8B8B8",
          "accent-glow": "#E8E8E833",
        },
        border: "hsl(var(--border) / <alpha-value>)",
        background: "hsl(var(--background) / <alpha-value>)",
        foreground: "hsl(var(--foreground) / <alpha-value>)",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"],
        display: ["Cinzel", "serif"],
      },
    },
  },
  plugins: [],
};
