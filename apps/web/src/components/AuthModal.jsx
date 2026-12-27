'use client';

import { useState } from 'react';
import { X, Lock, Phone, User, ShoppingBag } from 'lucide-react';
import { ACMonogram } from './ACMonogram';

export function AuthModal({ open, hasPendingItem = false, onClose, onSuccess }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+998 ');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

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
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/75 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-md bg-charcoal border border-slateBorder rounded-2xl p-6 sm:p-7 shadow-monolith">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 w-8 h-8 rounded-full border border-slateBorder flex items-center justify-center text-mist hover:text-offwhite hover:border-stone/50 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex flex-col items-center text-center mb-5">
          <ACMonogram size={48} className="mb-3" />
          <h2 className="font-serif text-3xl text-offwhite">
            {mode === 'login' ? 'Kirish' : 'Ro‘yxatdan o‘tish'}
          </h2>
          <p className="text-xs text-mist/60 mt-1">
            {hasPendingItem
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
            className="w-full h-11 rounded-xl bg-stone text-obsidian text-xs font-semibold uppercase tracking-[0.18em] hover:bg-offwhite transition-colors disabled:opacity-50"
          >
            {loading
              ? '...'
              : mode === 'login'
              ? 'Kirish'
              : 'Hisob yaratish'}
          </button>

          {/* Ready slot for future Google / Email OAuth integration */}
          <div className="pt-2 space-y-2">
            <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.16em] text-mist/35">
              <span className="flex-1 h-px bg-slateBorder" />
              <span>yoki</span>
              <span className="flex-1 h-px bg-slateBorder" />
            </div>
            <button
              type="button"
              disabled
              className="w-full h-10 rounded-xl bg-obsidian border border-slateBorder text-mist/45 text-[11px] font-medium flex items-center justify-center gap-2 cursor-not-allowed"
            >
              <span>Google / Email bilan kirish (tez orada)</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
