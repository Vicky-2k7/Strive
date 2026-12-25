/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: 'rgb(var(--ink) / <alpha-value>)',
        carbon: 'rgb(var(--carbon) / <alpha-value>)',
        graphite: 'rgb(var(--graphite) / <alpha-value>)',
        charcoal: 'rgb(var(--charcoal) / <alpha-value>)',
        bone: 'rgb(var(--bone) / <alpha-value>)',
        silver: 'rgb(var(--silver) / <alpha-value>)',
        steel: 'rgb(var(--steel) / <alpha-value>)',
        line: 'rgb(var(--line) / <alpha-value>)',
        brand: '#2F6B4B',
        accent: '#5F9A78',
        lime: { DEFAULT: '#C6F24E', dim: '#9CC33A' },
        success: '#4E9A6A',
        warn: '#D2A545',
        error: '#D05C5C',
        info: '#5F8CA8',
        heat: { none: '#6B7280', neglected: '#DC4C4C', below: '#D7A531', on: '#3FAE6A', above: '#9B6EE0' },
      },
      fontFamily: {
        display: ['"Barlow Condensed"', 'Impact', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
