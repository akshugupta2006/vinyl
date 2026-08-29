/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        'bg-base': '#000000',
        'bg-surface': '#0a0a0a',
        'bg-elevated': '#171717',
        'accent-primary': '#f97316',
        'accent-secondary': '#fb923c',
        'accent-soft': '#fdba74',
        'text-primary': '#f0f9ff',
        'text-secondary': '#94a3b8',
        'text-muted': '#475569',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      animation: {
        'spin-slow': 'spin 22s linear infinite',
        'pulse-glow': 'pulseGlow 2.5s ease-in-out infinite',
        'slide-up': 'slideUp 0.35s cubic-bezier(0.16,1,0.3,1)',
        'fade-in': 'fadeIn 0.25s ease-out',
        'scale-in': 'scaleIn 0.2s ease-out',
      },
      keyframes: {
        pulseGlow: {
          '0%, 100%': { opacity: '0.5', transform: 'scale(1)' },
          '50%': { opacity: '1', transform: 'scale(1.05)' },
        },
        slideUp: {
          from: { transform: 'translateY(100%)', opacity: '0' },
          to: { transform: 'translateY(0)', opacity: '1' },
        },
        fadeIn: {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        scaleIn: {
          from: { transform: 'scale(0.95)', opacity: '0' },
          to: { transform: 'scale(1)', opacity: '1' },
        },
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'gradient-vinyl': 'linear-gradient(135deg, #f97316 0%, #fb923c 50%, #fdba74 100%)',
      },
      boxShadow: {
        glow: '0 0 32px rgba(249,115,22,0.35)',
        'glow-sm': '0 0 16px rgba(249,115,22,0.22)',
        'glow-lg': '0 0 64px rgba(249,115,22,0.50)',
        glass: '0 8px 32px rgba(0,0,0,0.7)',
      },
    },
  },
  plugins: [],
};
