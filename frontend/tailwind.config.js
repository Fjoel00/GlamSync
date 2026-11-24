/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: '#F7F8FA',
        surface: {
          DEFAULT: '#FFFFFF',
          elevated: '#FDFCFC',
          muted: '#F1F4F9',
        },
        obsidian: {
          DEFAULT: '#141416',
          surface: '#1A1C20',
          border: '#282B30',
        },
        coral: {
          50: '#FDF3F1',
          100: '#FBE4DF',
          500: '#E05A3F',
          600: '#C94B32',
          700: '#A83B25',
        },
        border: {
          DEFAULT: '#E7EAF0',
          strong: '#D0D7E2',
        },
        ink: {
          primary: '#202938',
          secondary: '#687385',
          muted: '#9EACB9',
        },
        safe: {
          DEFAULT: '#16A36A',
          bg: '#EAF8F1',
        },
        amber: {
          drift: '#E89E35',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 3px rgba(0, 0, 0, 0.04), 0 1px 2px rgba(0, 0, 0, 0.02)',
        floating: '0 10px 25px -5px rgba(0, 0, 0, 0.08), 0 8px 10px -6px rgba(0, 0, 0, 0.04)',
      },
    },
  },
  plugins: [],
}
