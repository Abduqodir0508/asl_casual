/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/**/*.{js,jsx}',
    './app/**/*.{js,jsx}',
  ],
  theme: {
    extend: {
      colors: {
        obsidian: '#FFFFFF',
        charcoal: '#F7F6F2',
        graphite: '#EFECE6',
        slateBorder: '#E5E2DC',
        mist: '#3A3A40',
        meta: '#6E6E75',
        offwhite: '#0E0E10',
        stone: '#C5A059',
        stoneDark: '#A8843E',
        goldSoft: 'rgba(197, 160, 89, 0.12)',
      },
      fontFamily: {
        serif: ['var(--font-serif)', 'Cormorant Garamond', 'Georgia', 'serif'],
        sans: ['var(--font-sans)', 'Plus Jakarta Sans', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        monolith: '0 24px 60px -18px rgba(14, 14, 16, 0.18)',
        card: '0 10px 30px -12px rgba(14, 14, 16, 0.08)',
      },
    },
  },
  plugins: [],
};
