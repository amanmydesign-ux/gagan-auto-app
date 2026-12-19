/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: '#1f232b', 50: '#f4f5f7', 100: '#e4e6ea', 600: '#363b46', 700: '#1f232b', 900: '#121419' },
        accent: { DEFAULT: '#e8571e', 50: '#fff3ec', 100: '#ffe1d1', 600: '#c94612' },
      },
      screens: { xs: '420px' },
    },
  },
  plugins: [],
}
