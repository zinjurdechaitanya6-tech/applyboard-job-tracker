import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f5f3ff',
          100: '#ede9fe',
          500: '#7563e5',
          600: '#6554d4',
          700: '#5544c2',
        },
        ink: '#202137',
        muted: '#8b8ca2',
        surface: '#f8f8fb',
      },
    },
  },
  plugins: [],
};

export default config;
