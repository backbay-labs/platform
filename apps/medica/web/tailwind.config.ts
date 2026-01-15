import type { Config } from "tailwindcss";

export default {
  darkMode: "class",
  content: [
    "./src/**/*.{ts,tsx}",
  ],
  theme: {
    container: { center: true, padding: "1.25rem" },
    extend: {
      fontFamily: {
        sans: ["var(--font-inter)", "ui-sans-serif", "system-ui"],
        display: ["var(--font-space)", "var(--font-inter)", "ui-sans-serif"],
        serif: ["Spectral", "serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        border: "var(--border)",
        background: "var(--background)",
        foreground: "var(--foreground)",
        muted: {
          DEFAULT: "var(--muted)",
          foreground: "var(--muted-foreground)",
        },
        card: {
          DEFAULT: "var(--card)",
          foreground: "var(--card-foreground)",
        },
        popover: {
          DEFAULT: "var(--popover)",
          foreground: "var(--popover-foreground)",
        },
        primary: {
          DEFAULT: "var(--primary)",
          foreground: "var(--primary-foreground)",
        },
        secondary: {
          DEFAULT: "var(--secondary)",
          foreground: "var(--secondary-foreground)",
        },
        accent: {
          DEFAULT: "var(--accent)",
          foreground: "var(--accent-foreground)",
        },
        destructive: {
          DEFAULT: "var(--destructive)",
          foreground: "var(--destructive-foreground)",
        },
        input: "var(--input)",
        ring: "var(--ring)",
        // neon accents
        "cyan-neon": "var(--cyan-neon)",
        "magenta-neon": "var(--magenta-neon)",
        "emerald-neon": "var(--emerald-neon)",
        cyan: { neon: "var(--cyan-neon)" },
        magenta: { neon: "var(--magenta-neon)" },
        emerald: { neon: "var(--emerald-neon)" },
      },
      boxShadow: {
        glass: "0 0 0 1px color-mix(in srgb, var(--glass-border), transparent 80%), 0 4px 20px -8px rgba(0,0,0,.35)",
        glow: "0 0 16px 1px var(--glow)",
        "neon-cyan": "0 0 12px -3px var(--cyan-neon)",
        "neon-magenta": "0 0 12px -3px var(--magenta-neon)",
        "neon-emerald": "0 0 12px -3px var(--emerald-neon)",
      },
      backgroundImage: {
        grid: "linear-gradient(to right, color-mix(in srgb, var(--grid), transparent 92%) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--grid), transparent 92%) 1px, transparent 1px)",
      },
      backgroundSize: { grid: "48px 48px" },
      keyframes: {
        "soft-glow": {
          "0%,100%": { filter: "drop-shadow(0 0 0px var(--glow))" },
          "50%": { filter: "drop-shadow(0 0 8px var(--glow))" },
        },
        "hud-sweep": { "0%": { strokeDashoffset: "380" }, "100%": { strokeDashoffset: "0" } },
        glitch: {
          "0%": { transform: "translate(0)" },
          "20%": { transform: "translate(-1px,1px)" },
          "40%": { transform: "translate(1px,-1px)" },
          "60%": { transform: "translate(-1px,0)" },
          "80%": { transform: "translate(1px,1px)" },
          "100%": { transform: "translate(0)" },
        },
      },
      animation: {
        "soft-glow": "soft-glow 2.4s ease-in-out infinite",
        "hud-sweep": "hud-sweep 1.6s ease forwards",
        glitch: "glitch .4s steps(2,end)",
      },
    },
  },
  plugins: [],
} satisfies Config;
