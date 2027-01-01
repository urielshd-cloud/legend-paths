/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { 900: '#120f18', 800: '#1a1622', 700: '#241f2f', 600: '#302940', 500: '#3e3552' },
        parch: { 50: '#fbf6ec', 100: '#f3e9d6', 200: '#e6d5b5', 300: '#cdb58c' },
        ember: { 300: '#f6c37a', 400: '#eea94f', 500: '#d98a2b', 600: '#b56d1c' },
        moss: { 400: '#8fbf7a', 500: '#6ea35a' },
        blood: { 400: '#e06b5d', 500: '#c44b3d' },
        mana: { 400: '#7fb2e5', 500: '#5590cf' },
      },
      fontFamily: {
        ui: ['Assistant', 'system-ui', 'sans-serif'],
        story: ['"Frank Ruhl Libre"', 'Georgia', 'serif'],
      },
    },
  },
  plugins: [],
};
