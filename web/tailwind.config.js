/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Light eye-care theme
        light: {
          bg: '#FDF8F0',
          surface: '#FFFCF5',
          sidebar: '#F8F3EA',
          border: '#E8E0D0',
          text: '#3D3A35',
          'text-secondary': '#8A8378',
          accent: '#C9A96E',
          'accent-hover': '#B8944F',
        },
        // Dark theme
        dark: {
          bg: '#1A1A2E',
          surface: '#222240',
          sidebar: '#1E1E36',
          border: '#2E2E50',
          text: '#E8E0D0',
          'text-secondary': '#8A8378',
          accent: '#C9A96E',
          'accent-hover': '#B8944F',
        },
      },
      fontFamily: {
        sans: ['"Microsoft YaHei"', '"PingFang SC"', '"Helvetica Neue"', 'sans-serif'],
        serif: ['"Microsoft YaHei"', '"PingFang SC"', 'serif'],
      },
    },
  },
  plugins: [],
};
