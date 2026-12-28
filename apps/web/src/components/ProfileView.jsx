'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  User,
  LogOut,
  Package,
  MapPin,
  Clock,
  CheckCircle2,
  Truck,
  ShoppingBag,
  XCircle,
} from 'lucide-react';
import { formatUZS, BRAND } from '@asl/shared';
import { ACMonogram } from './ACMonogram';
import { ThemeToggle } from './ThemeToggle';
import { useAuth } from './AuthProvider';

const STEPS = [
  { key: 'new', label: 'Qabul qilindi', icon: Clock },
  { key: 'confirmed', label: 'Tayyorlanmoqda', icon: Package },
  { key: 'shipped', label: 'Kuryerda', icon: Truck },
  { key: 'delivered', label: 'Yetkazildi', icon: CheckCircle2 },
];

function getStepIndex(status) {
  const idx = STEPS.findIndex((s) => s.key === status);
  return idx === -1 ? 0 : idx;
}

export function ProfileView() {
  const { user, token, isAuthenticated, openAuthModal, logout } = useAuth();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const loadOrders = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/orders/me', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) {
          logout();
          openAuthModal();
          return;
        }
        throw new Error(data.error || 'Buyurtmalarni yuklab bo‘lmadi');
      }
      setOrders(data.orders || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadOrders();
    const onFocus = () => loadOrders();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [loadOrders]);

  // Live order status updates via SSE
  useEffect(() => {
    if (!isAuthenticated || !user) return;
    const es = new EventSource('/api/events');
    es.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.type === 'order.updated' && msg.payload?.id) {
          setOrders((prev) =>
            prev.map((o) => (o.id === msg.payload.id ? msg.payload : o))
          );
        } else if (
          msg.type === 'order.created' &&
          msg.payload &&
          (msg.payload.user_id === user.id || msg.payload.phone === user.phone)
        ) {
          setOrders((prev) =>
            prev.some((o) => o.id === msg.payload.id) ? prev : [msg.payload, ...prev]
          );
        }
      } catch {
        // Ignore pings
      }
    };
    return () => es.close();
  }, [isAuthenticated, user]);

  return (
    <div className="min-h-screen bg-obsidian text-offwhite pb-20 md:pb-10">
      <header className="sticky top-0 z-30 bg-obsidian/90 backdrop-blur-xl border-b border-slateBorder">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="w-9 h-9 rounded-full border border-slateBorder flex items-center justify-center text-mist hover:text-offwhite hover:border-stone/50 transition-colors"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <ACMonogram size={32} />
            <div>
              <h1 className="font-serif text-xl leading-none">Mening profilim</h1>
              <p className="text-[10px] uppercase tracking-[0.2em] text-stone mt-0.5">
                {BRAND.name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            {isAuthenticated && (
              <button
                type="button"
                onClick={logout}
                className="h-9 px-3.5 rounded-full bg-charcoal border border-slateBorder text-xs text-mist hover:text-red-500 flex items-center gap-1.5 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Chiqish</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        {!isAuthenticated ? (
          <div className="bg-charcoal border border-slateBorder rounded-2xl p-10 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-obsidian border border-slateBorder flex items-center justify-center mx-auto">
              <User className="w-6 h-6 text-stone" />
            </div>
            <h2 className="font-serif text-3xl text-offwhite">
              Shaxsiy kabinetga kiring
            </h2>
            <p className="text-xs sm:text-sm text-mist/60 max-w-sm mx-auto">
              Buyurtmalar tarixi va yetkazib berish holatini real vaqtda kuzatish uchun hisobingizga kiring.
            </p>
            <button
              type="button"
              onClick={() => openAuthModal()}
              className="px-7 py-3 rounded-xl bg-stone text-obsidian text-xs font-semibold uppercase tracking-[0.18em] hover:bg-offwhite transition-colors"
            >
              Kirish / Ro‘yxatdan o‘tish
            </button>
          </div>
        ) : (
          <>
            {/* Profile Info Card */}
            <section className="bg-charcoal border border-slateBorder rounded-2xl p-6 flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-stone/15 border border-stone/40 flex items-center justify-center shrink-0">
                <User className="w-6 h-6 text-stone" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-[0.22em] text-stone">
                  Tasdiqlangan mijoz
                </p>
                <h2 className="font-serif text-2xl sm:text-3xl text-offwhite truncate">
                  {user?.name}
                </h2>
                <p className="text-sm text-mist/75 tabular-nums">{user?.phone}</p>
              </div>
            </section>

            {/* Order History + Live Status Tracker */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-2xl sm:text-3xl text-offwhite">
                  Buyurtmalarim ({orders.length})
                </h2>
                <Link
                  href="/#collection"
                  className="text-xs text-stone hover:underline"
                >
                  + Yangi xarid
                </Link>
              </div>

              {error && (
                <div className="px-4 py-3 rounded-xl bg-red-950/40 border border-red-900/50 text-xs text-red-200 flex items-center justify-between gap-3">
                  <span>{error}</span>
                  <button
                    type="button"
                    onClick={loadOrders}
                    className="underline text-stone shrink-0"
                  >
                    Qayta urinish
                  </button>
                </div>
              )}

              {loading ? (
                <div className="space-y-3">
                  {[1, 2].map((n) => (
                    <div key={n} className="h-44 rounded-2xl skeleton-lux border border-slateBorder" />
                  ))}
                </div>
              ) : orders.length === 0 ? (
                <div className="bg-charcoal/60 border border-slateBorder rounded-2xl p-12 text-center space-y-3">
                  <ShoppingBag className="w-9 h-9 text-slateBorder mx-auto" />
                  <p className="text-sm text-mist/65">
                    Hozircha buyurtmalaringiz yo‘q.
                  </p>
                  <Link
                    href="/#collection"
                    className="inline-block px-5 py-2.5 rounded-xl bg-stone text-obsidian text-xs font-semibold uppercase tracking-[0.16em]"
                  >
                    Katalogga o‘tish
                  </Link>
                </div>
              ) : (
                <div className="space-y-4">
                  {orders.map((o) => {
                    const isCancelled = o.status === 'cancelled';
                    const stepIdx = getStepIndex(o.status);

                    return (
                      <article
                        key={o.id}
                        className="bg-charcoal border border-slateBorder rounded-2xl p-5 space-y-5"
                      >
                        {/* Order Header */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slateBorder/80">
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <span className="font-mono text-xs font-semibold text-stone">
                              {o.id}
                            </span>
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                                o.paymentStatus === 'paid'
                                  ? 'bg-emerald-500/12 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                                  : o.paymentStatus === 'rejected'
                                  ? 'bg-red-500/12 border-red-500/40 text-red-700 dark:text-red-300'
                                  : 'bg-goldSoft border-stone/45 text-stoneDark dark:text-stone'
                              }`}
                            >
                              {o.paymentStatus === 'paid'
                                ? 'Tasdiqlangan'
                                : o.paymentStatus === 'rejected'
                                ? 'Rad etilgan'
                                : 'Kutilmoqda'}
                            </span>
                            <span className="text-[11px] text-mist/45 tabular-nums">
                              {new Date(o.created_at).toLocaleString()}
                            </span>
                          </div>
                          <span className="text-base font-semibold text-offwhite tabular-nums">
                            {formatUZS(o.total_uzs)}
                          </span>
                        </div>

                        {/* Live Delivery Progress Bar */}
                        {isCancelled ? (
                          <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-red-950/35 border border-red-900/50 text-xs text-red-200">
                            <XCircle className="w-4 h-4 shrink-0" />
                            <span>Buyurtma bekor qilingan</span>
                          </div>
                        ) : (
                          <div className="grid grid-cols-4 gap-2">
                            {STEPS.map((st, idx) => {
                              const Icon = st.icon;
                              const done = idx <= stepIdx;
                              const active = idx === stepIdx;
                              return (
                                <div key={st.key} className="flex flex-col items-center text-center gap-1.5">
                                  <div
                                    className={`w-9 h-9 rounded-full border flex items-center justify-center transition-all ${
                                      done
                                        ? 'bg-stone text-obsidian border-stone'
                                        : 'bg-obsidian text-mist/35 border-slateBorder'
                                    } ${active ? 'ring-4 ring-stone/20' : ''}`}
                                  >
                                    <Icon className="w-4 h-4" />
                                  </div>
                                  <span
                                    className={`text-[10px] leading-tight font-medium ${
                                      done ? 'text-offwhite' : 'text-mist/40'
                                    }`}
                                  >
                                    {st.label}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Ordered Items & Address */}
                        <div className="space-y-2 text-xs text-mist/75">
                          <div className="space-y-2">
                            {(o.items_json || []).map((i, idx) => (
                              <div key={idx} className="flex items-center justify-between gap-2.5">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {i.image && (
                                    <img
                                      src={i.image}
                                      alt={i.title}
                                      className="w-9 h-11 rounded-md object-contain bg-black border border-slateBorder/70 shrink-0"
                                    />
                                  )}
                                  <span className="truncate">
                                    {i.title} ({i.size} / {i.color}) × {i.qty}
                                  </span>
                                </div>
                                <span className="tabular-nums text-offwhite shrink-0">
                                  {formatUZS(i.line_total_uzs)}
                                </span>
                              </div>
                            ))}
                          </div>

                          {o.address && (
                            <p className="flex items-start gap-1.5 text-[11px] text-mist/55 pt-2 border-t border-slateBorder/50">
                              <MapPin className="w-3.5 h-3.5 text-stone shrink-0 mt-0.5" />
                              <span>{o.address}</span>
                            </p>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
