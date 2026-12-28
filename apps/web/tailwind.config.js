/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    './src/**/*.{js,jsx}',
    './app/**/*.{js,jsx}',
  ],
  theme: {
    extend: {
      colors: {
        obsidian: 'var(--bg-obsidian)',
        charcoal: 'var(--bg-charcoal)',
        graphite: 'var(--bg-graphite)',
        slateBorder: 'var(--border-slate)',
        mist: 'var(--text-mist)',
        meta: 'var(--text-meta)',
        offwhite: 'var(--text-offwhite)',
        stone: 'var(--accent-stone)',
        stoneDark: 'var(--accent-stone-hover)',
        goldSoft: 'var(--accent-gold-soft)',
        ctaBg: 'var(--cta-bg)',
        ctaText: 'var(--cta-text)',
      },
      fontFamily: {
        serif: ['var(--font-serif)', 'Cormorant Garamond', 'Georgia', 'serif'],
        sans: ['var(--font-sans)', 'Plus Jakarta Sans', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        monolith: 'var(--shadow-monolith)',
        card: 'var(--shadow-card)',
      },
    },
  },
  plugins: [],
};
