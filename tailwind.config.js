/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#08090A',
        carbon: '#101113',
        graphite: '#181A1D',
        charcoal: '#222529',
        bone: '#F4F5F5',
        silver: '#B0B4B9',
        steel: '#777D84',
        line: '#30343A',
        brand: '#397052',
        accent: '#659477',
        lime: { DEFAULT: '#C8F04B', dim: '#9CC33A' },
        success: '#508564',
        warn: '#C39A58',
        error: '#B85C5C',
        info: '#64839A',
      },
      fontFamily: {
        display: ['"Barlow Condensed"', 'Impact', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
