'use client';

import { Sun, Moon } from 'lucide-react';
import { useTheme } from './ThemeProvider';

export function ThemeToggle({ className = '' }) {
  const { isDark, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to cream light mode' : 'Switch to dark mode'}
      title={isDark ? 'Krem (Light) rejim' : 'Qorong‘i (Dark) rejim'}
      className={`h-9 w-9 rounded-full bg-charcoal border border-slateBorder flex items-center justify-center text-offwhite hover:border-stone hover:bg-graphite transition-colors shrink-0 ${className}`}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-stone" />
      ) : (
        <Moon className="w-4 h-4 text-offwhite" />
      )}
    </button>
  );
}
