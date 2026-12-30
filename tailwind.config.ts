import type { Config } from 'tailwindcss';
const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        background: 'var(--color-background)',
        surface: 'var(--color-surface)',
        panel: 'var(--color-surface-elevated)',
        primary: 'var(--color-primary)',
        accent: 'var(--color-accent)',
        foreground: 'var(--color-text-primary)',
        muted: 'var(--color-text-secondary)',
        border: 'var(--color-border)',
      },
      fontFamily: { sans: ['var(--font-body)'], heading: ['var(--font-heading)'] },
      maxWidth: { content: 'var(--layout-content-max-width)' },
    },
  },
  plugins: [],
};
export default config;
