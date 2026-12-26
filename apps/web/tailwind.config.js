/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/**/*.{js,jsx}',
    './app/**/*.{js,jsx}',
  ],
  theme: {
    extend: {
      colors: {
        obsidian: '#0B0C0E',
        charcoal: '#16181D',
        graphite: '#1E2128',
        slateBorder: '#262930',
        mist: '#D6D9DF',
        offwhite: '#F4F5F6',
        stone: '#C8B9A6',
        stoneDark: '#A89883',
      },
      fontFamily: {
        serif: ['var(--font-serif)', 'Cormorant Garamond', 'Georgia', 'serif'],
        sans: ['var(--font-sans)', 'Plus Jakarta Sans', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        monolith: '0 32px 80px -20px rgba(0, 0, 0, 0.75)',
        card: '0 20px 50px -15px rgba(0, 0, 0, 0.55)',
      },
    },
  },
  plugins: [],
};
