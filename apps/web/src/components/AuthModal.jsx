'use client';

import { useState, useEffect } from 'react';
import { Lock, Phone, User, ShoppingBag } from 'lucide-react';
import { ACMonogram } from './ACMonogram';

export function AuthModal({
  open,
  required = false,
  externalError = null,
  hasPendingItem = false,
  onClose,
  onSuccess,
}) {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+998 ');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (externalError) setError(externalError);
  }, [externalError]);

  // Block Escape key dismissal when auth is mandatory
  useEffect(() => {
    if (!open || !required) return;
    const onKey = (e) => {
      if (e.key === 'Escape') e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, required]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        mode === 'login' ? { phone, password } : { name, phone, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Authentication failed');

      onSuccess?.(data.user, data.token);
      setPassword('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      {/* Non-dismissible backdrop when login is mandatory */}
      <div
        className="absolute inset-0 bg-obsidian/92 backdrop-blur-md"
        onClick={() => {
          if (!required) onClose?.();
        }}
      />
      <div className="relative z-10 w-full max-w-md bg-charcoal border border-slateBorder rounded-2xl p-6 sm:p-7 shadow-monolith">
        <div className="flex flex-col items-center text-center mb-5">
          <ACMonogram size={52} className="mb-3" />
          <h2 className="font-serif text-3xl text-offwhite">
            {mode === 'login' ? 'Kirish' : 'Ro‘yxatdan o‘tish'}
          </h2>
          <p className="text-xs text-mist/60 mt-1">
            {required
              ? 'ASL CASUAL do‘koniga kirish uchun hisobingizga kiring yoki ro‘yxatdan o‘ting'
              : hasPendingItem
              ? 'Savatga qo‘shish uchun hisobingizga kiring — tanlangan mahsulot darhol qo‘shiladi.'
              : 'ASL CASUAL shaxsiy hisobingizga kiring'}
          </p>
        </div>

        {hasPendingItem && (
          <div className="mb-4 px-3 py-2 rounded-xl bg-stone/10 border border-stone/30 flex items-center gap-2 text-[11px] text-stone">
            <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
            <span>Tanlangan mahsulot sizni kutmoqda</span>
          </div>
        )}

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-obsidian border border-slateBorder mb-5">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`h-9 rounded-lg text-xs font-semibold transition-colors ${
              mode === 'login'
                ? 'bg-stone text-obsidian'
                : 'text-mist/65 hover:text-offwhite'
            }`}
          >
            Kirish
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`h-9 rounded-lg text-xs font-semibold transition-colors ${
              mode === 'register'
                ? 'bg-stone text-obsidian'
                : 'text-mist/65 hover:text-offwhite'
            }`}
          >
            Ro‘yxatdan o‘tish
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'register' && (
            <div className="relative">
              <User className="w-4 h-4 text-mist/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                required
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ismingiz"
                className="w-full h-11 pl-10 pr-4 rounded-xl bg-obsidian border border-slateBorder text-sm text-offwhite placeholder:text-mist/35 focus:outline-none focus:border-stone"
              />
            </div>
          )}

          <div className="relative">
            <Phone className="w-4 h-4 text-mist/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              required
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+998 90 123 45 67"
              className="w-full h-11 pl-10 pr-4 rounded-xl bg-obsidian border border-slateBorder text-sm text-offwhite tabular-nums placeholder:text-mist/35 focus:outline-none focus:border-stone"
            />
          </div>

          <div className="relative">
            <Lock className="w-4 h-4 text-mist/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              required
              type="password"
              minLength={4}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Parol (kamida 4 belgi)"
              className="w-full h-11 pl-10 pr-4 rounded-xl bg-obsidian border border-slateBorder text-sm text-offwhite placeholder:text-mist/35 focus:outline-none focus:border-stone"
            />
          </div>

          {error && (
            <p className="text-xs text-red-300 bg-red-950/40 border border-red-900/50 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[46px] rounded-xl bg-ctaBg text-ctaText border border-ctaBg hover:border-stone text-xs font-bold uppercase tracking-[0.18em] transition-all disabled:opacity-50"
          >
            {loading ? '...' : mode === 'login' ? 'Kirish' : 'Hisob yaratish'}
          </button>

          {/* Divider */}
          <div className="flex items-center gap-2 pt-1 text-[10px] uppercase tracking-[0.16em] text-mist/35">
            <span className="flex-1 h-px bg-slateBorder" />
            <span>yoki</span>
            <span className="flex-1 h-px bg-slateBorder" />
          </div>

          {/* Real Google OAuth 2.0 Sign-In (cream surface in Light, charcoal in Dark) */}
          <a
            href="/api/auth/google"
            className="w-full min-h-[46px] rounded-xl bg-obsidian border border-slateBorder text-offwhite text-xs font-semibold flex items-center justify-center gap-2.5 hover:border-stone hover:bg-graphite transition-colors shadow-sm"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
              />
            </svg>
            <span>Google bilan kirish</span>
          </a>
        </form>
      </div>
    </div>
  );
}
