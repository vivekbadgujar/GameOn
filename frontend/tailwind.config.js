/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    './src/**/*.{js,jsx,ts,tsx}',
    './public/index.html',
  ],
  theme: {
    extend: {
      colors: {
        'primary-bg': '#0a0a0a',
        'secondary-bg': '#0d0d12',
        'card-bg': 'rgba(255, 255, 255, 0.07)',
        'glass': 'rgba(255, 255, 255, 0.08)',
        'accent-blue': '#00eaff',
        'accent-green': '#00ffb2',
        'accent-purple': '#8b5cf6', // updated to violet
        'accent-pink': '#f43f5e', // updated to rose/magenta
        'accent-orange': '#ffb86c',
        'accent-red': '#ef4444',
        'text-primary': '#f5f5f5',
        'text-secondary': '#a1a1aa',
        'text-muted': '#71717a',
        'border': 'rgba(255, 255, 255, 0.12)',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        glass: '0 8px 32px 0 rgba(0, 0, 0, 0.4), 0 2px 8px 0 rgba(0, 0, 0, 0.2)',
        neon: '0 0 16px 2px #00eaff, 0 0 32px 4px #a259ff',
      },
      backdropBlur: {
        xs: '2px',
        sm: '4px',
        md: '8px',
        lg: '16px',
        xl: '24px',
      },
      borderRadius: {
        glass: '1.5rem',
        card: '1.25rem',
      },
      transitionTimingFunction: {
        spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
      },
    },
  },
  plugins: [require('@tailwindcss/forms'), require('@tailwindcss/typography')],
};

