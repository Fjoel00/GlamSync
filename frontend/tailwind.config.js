/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: '#F5F8F7',
        surface: {
          DEFAULT: '#FFFFFF',
          elevated: '#FEFFFF',
          muted: '#EDF5F3',
        },
        obsidian: {
          DEFAULT: '#141416',
          surface: '#1A1C20',
          border: '#282B30',
        },
        coral: {
          50: '#EAF5F2',
          100: '#D8EEE8',
          200: '#B9DFD5',
          500: '#108474',
          600: '#0B7164',
          700: '#07584F',
        },
        border: {
          DEFAULT: '#DFEAE7',
          strong: '#C5D9D4',
        },
        ink: {
          primary: '#1A273E',
          secondary: '#5F717A',
          muted: '#8A9DA1',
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
