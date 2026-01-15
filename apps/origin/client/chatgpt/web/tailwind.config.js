/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // ChatGPT-inspired palette
        'gpt-bg': 'var(--gpt-bg, #ffffff)',
        'gpt-surface': 'var(--gpt-surface, #f7f7f8)',
        'gpt-border': 'var(--gpt-border, #e5e5e5)',
        'gpt-text': 'var(--gpt-text, #0d0d0d)',
        'gpt-text-secondary': 'var(--gpt-text-secondary, #666666)',
        'gpt-accent': 'var(--gpt-accent, #10a37f)',
        'gpt-accent-hover': 'var(--gpt-accent-hover, #0d8a6b)',
      },
      fontFamily: {
        sans: ['Söhne', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
