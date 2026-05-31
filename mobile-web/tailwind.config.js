/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        'light-accent': '#C9A96E',
        'light-accent-hover': '#B8944F',
        'light-bg': '#F8F6F1',
        'light-surface': '#FFFFFF',
        'light-sidebar': '#F5F2EC',
        'light-text': '#3D3A36',
        'light-text-secondary': '#8B8580',
        'light-border': '#E8E4DE',
      },
    },
  },
  plugins: [],
};
