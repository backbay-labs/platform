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
          accent: "#D4AF37",
          "accent-dim": "#A68929",
          "accent-glow": "#D4AF3733",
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
