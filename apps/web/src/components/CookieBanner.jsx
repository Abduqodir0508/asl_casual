'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Cookie } from 'lucide-react';

const COOKIE_KEY = 'asl_casual_cookie_accepted_v1';

export function CookieBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (!localStorage.getItem(COOKIE_KEY)) {
        setVisible(true);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  if (!visible) return null;

  const accept = () => {
    try {
      localStorage.setItem(COOKIE_KEY, '1');
    } catch {
      // Ignore
    }
    setVisible(false);
  };

  return (
    <div className="fixed left-3 right-3 bottom-[74px] md:bottom-4 md:left-auto md:right-4 md:max-w-md z-50 bg-charcoal/95 backdrop-blur-xl border border-slateBorder rounded-2xl p-3.5 sm:p-4 shadow-monolith flex items-center gap-3">
      <Cookie className="w-5 h-5 text-stone shrink-0" />
      <p className="text-[11px] text-mist/80 leading-snug flex-1">
        Saytdan qulay foydalanish va savatni saqlash uchun cookie fayllaridan foydalanamiz.{' '}
        <Link href="/privacy-policy" className="text-stone underline">
          Batafsil
        </Link>
      </p>
      <button
        type="button"
        onClick={accept}
        className="h-9 px-3.5 rounded-xl bg-stone text-obsidian text-[10px] font-bold uppercase tracking-[0.12em] hover:bg-offwhite transition-colors shrink-0"
      >
        OK
      </button>
    </div>
  );
}
