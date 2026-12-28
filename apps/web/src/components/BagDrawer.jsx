'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  X,
  Minus,
  Plus,
  Trash2,
  Phone,
  Send,
  CheckCircle2,
  ShoppingBag,
  ShieldCheck,
  UserCheck,
  LogIn,
} from 'lucide-react';
import { formatUZS, resolveColorImage, isValidUzPhone, BRAND, t } from '@asl/shared';
import { useTelegram } from './TelegramProvider';
import { useAuth } from './AuthProvider';
import { ToshkentMapPicker } from './ToshkentMapPicker';
import { AnimatedPrice } from './AnimatedPrice';

export function BagDrawer({
  open,
  onClose,
  items = [],
  lang = 'uz',
  onUpdateQty,
  onRemoveItem,
  onClearBag,
}) {
  const { isMiniApp, tgUser, haptic } = useTelegram();
  const { user, token, isAuthenticated, openAuthModal, updateUserPhone } = useAuth();

  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('+998 ');
  const [editingPhone, setEditingPhone] = useState(false);
  const [phoneError, setPhoneError] = useState(null);
  const [address, setAddress] = useState('');
  const [coordinates, setCoordinates] = useState(null);
  const [notes, setNotes] = useState('');
  const [addressError, setAddressError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [createdOrder, setCreatedOrder] = useState(null);
  const [telegramStatus, setTelegramStatus] = useState(null);
  const [consent, setConsent] = useState(true);

  useEffect(() => {
    if (tgUser && !guestName) {
      const fullName = [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ');
      if (fullName) setGuestName(fullName);
    }
  }, [tgUser, guestName]);

  // Lock background body scroll cleanly when drawer is open (restores exact scrollY without jumping)
  useEffect(() => {
    if (!open) return;
    const scrollY = window.scrollY;
    const { body, documentElement } = document;
    const prevOverflow = body.style.overflow;
    const prevPosition = body.style.position;
    const prevTop = body.style.top;
    const prevLeft = body.style.left;
    const prevRight = body.style.right;
    const prevWidth = body.style.width;
    const prevHtmlOverflow = documentElement.style.overflow;

    body.style.overflow = 'hidden';
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';
    documentElement.style.overflow = 'hidden';

    return () => {
      body.style.overflow = prevOverflow;
      body.style.position = prevPosition;
      body.style.top = prevTop;
      body.style.left = prevLeft;
      body.style.right = prevRight;
      body.style.width = prevWidth;
      documentElement.style.overflow = prevHtmlOverflow;
      window.scrollTo(0, scrollY);
    };
  }, [open]);

  const subtotal = items.reduce(
    (sum, item) => sum + Number(item.product.price_uzs) * item.qty,
    0
  );

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (items.length === 0) return;

    if (!isAuthenticated) {
      openAuthModal();
      return;
    }

    setError(null);
    setAddressError(null);
    setPhoneError(null);

    const hasSavedPhone = Boolean(user?.phone && user.phone.replace(/\D/g, '').length >= 9);
    const effectivePhone = hasSavedPhone && !editingPhone ? user.phone : guestPhone.trim();
    if (!isValidUzPhone(effectivePhone)) {
      setPhoneError(
        lang === 'ru'
          ? 'Введите корректный номер телефона (+998...)'
          : 'Iltimos, to‘g‘ri telefon raqam kiriting (+998...)'
      );
      haptic('error');
      return;
    }

    const trimmedAddress = address.trim();
    if (!trimmedAddress || trimmedAddress.length < 5) {
      const msg = t(lang, 'addressRequiredError');
      setAddressError(msg);
      haptic('error');
      return;
    }

    if (!consent) {
      setError(
        lang === 'ru'
          ? 'Подтвердите согласие с политикой конфиденциальности и офертой.'
          : 'Maxfiylik siyosati va oferta shartlariga rozilik bildiring.'
      );
      haptic('error');
      return;
    }

    setSubmitting(true);

    try {
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch('/api/orders', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          source: isMiniApp ? 'miniapp' : 'web',
          customer_name: user?.name || guestName,
          phone: effectivePhone,
          address: trimmedAddress,
          coordinates,
          notes,
          tg_user_id: tgUser?.id || null,
          tg_username: tgUser?.username || null,
          items: items.map((i) => ({
            product_id: i.product.id,
            title: i.product.title,
            size: i.size,
            color: i.color,
            image: i.image || resolveColorImage(i.product, i.color),
            qty: i.qty,
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Order failed');

      haptic('success');
      if (effectivePhone && effectivePhone !== user?.phone) {
        updateUserPhone?.(effectivePhone);
      }
      setEditingPhone(false);
      setCreatedOrder(data.order);
      setTelegramStatus(data.telegram || null);
      setAddress('');
      setCoordinates(null);
      setNotes('');
      onClearBag?.();
    } catch (err) {
      haptic('error');
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const buildTelegramMessage = () => {
    const lines = [
      `Assalomu alaykum! ASL CASUAL buyurtma:`,
      user?.name ? `Mijoz: ${user.name}` : null,
      user?.phone ? `Telefon: ${user.phone}` : null,
      ``,
      ...items.map(
        (i) =>
          `- ${i.product.title} (${i.size} / ${i.color}) x${i.qty} = ${formatUZS(
            i.product.price_uzs * i.qty,
            lang
          )}`
      ),
      ``,
      address ? `Manzil: ${address}` : null,
      coordinates?.lat && coordinates?.lng
        ? `Xarita: https://maps.google.com/?q=${coordinates.lat},${coordinates.lng}`
        : null,
      notes ? `Izoh: ${notes}` : null,
      `Jami: ${formatUZS(subtotal, lang)}`,
    ].filter((l) => l !== null);
    return `https://t.me/aslcasual_bot?text=${encodeURIComponent(lines.join('\n'))}`;
  };

  if (!open) return null;

  const totalQty = items.reduce((s, i) => s + i.qty, 0);

  return (
    <div className="fixed inset-0 z-[70] flex justify-end overscroll-contain">
      <div
        className="absolute inset-0 bg-black/65 backdrop-blur-sm"
        onClick={() => {
          setCreatedOrder(null);
          setTelegramStatus(null);
          onClose();
        }}
      />

      <aside className="relative z-10 w-full max-w-md bg-obsidian border-l border-slateBorder h-[100dvh] max-h-[100dvh] flex flex-col overflow-hidden shadow-monolith">
        {/* Fixed Header */}
        <div className="shrink-0 px-4 py-3.5 sm:px-6 sm:py-5 border-b border-slateBorder bg-obsidian flex items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-2xl text-offwhite leading-tight">{t(lang, 'bag')}</h2>
            <p className="text-[11px] uppercase tracking-[0.14em] text-mist/55 tabular-nums">
              {lang === 'ru' ? `${totalQty} товар(а)` : `${totalQty} ta mahsulot`}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {items.length > 0 && !createdOrder && (
              <button
                type="button"
                onClick={() => onClearBag?.()}
                className="h-9 px-3 rounded-full border border-slateBorder text-[10px] uppercase tracking-[0.12em] text-mist/65 hover:text-red-300 hover:border-red-900/50 transition-colors"
              >
                {lang === 'ru' ? 'Очистить' : 'Tozalash'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setCreatedOrder(null);
                setTelegramStatus(null);
                onClose();
              }}
              className="w-10 h-10 rounded-full border border-slateBorder flex items-center justify-center text-mist hover:text-offwhite hover:border-stone/50 transition-colors shrink-0"
              aria-label="Yopish"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Isolated Scrollable Body (iOS Safari / Telegram WebView safe) */}
        <div
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5 space-y-5"
          style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' }}
        >
          {createdOrder ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-10">
              <div className="w-14 h-14 rounded-full bg-stone/15 border border-stone/40 flex items-center justify-center mb-5">
                <CheckCircle2 className="w-7 h-7 text-stone" />
              </div>
              <h3 className="font-serif text-3xl text-offwhite mb-2">
                {t(lang, 'orderSuccessTitle')}
              </h3>
              <p className="text-sm text-mist/70 max-w-xs mb-6 leading-relaxed">
                {t(lang, 'orderSuccessSub', { id: createdOrder.id })}
              </p>
              <div className="w-full bg-charcoal border border-slateBorder rounded-xl p-4 text-left mb-6 space-y-1.5">
                <div className="flex justify-between text-xs text-mist/60">
                  <span>{lang === 'ru' ? 'ID заказа' : 'Buyurtma ID'}</span>
                  <span className="font-mono text-offwhite">{createdOrder.id}</span>
                </div>
                {createdOrder.address && (
                  <div className="flex justify-between gap-3 text-xs text-mist/60">
                    <span className="shrink-0">Manzil</span>
                    <span className="text-right text-offwhite truncate">{createdOrder.address}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm text-offwhite font-semibold tabular-nums pt-1 border-t border-slateBorder/60">
                  <span>{t(lang, 'subtotal')}</span>
                  <span>{formatUZS(createdOrder.total_uzs, lang)}</span>
                </div>
              </div>
              {telegramStatus && !telegramStatus.ok && (
                <div className="w-full mb-4 px-3.5 py-2.5 rounded-xl bg-amber-950/35 border border-amber-800/50 text-[11px] text-amber-200 text-left space-y-1">
                  <p className="font-semibold">
                    {lang === 'ru'
                      ? 'Заказ сохранён, но уведомление в Telegram не отправлено'
                      : 'Buyurtma bazaga saqlandi, lekin Telegram’ga xabar yuborilmadi'}
                  </p>
                  {telegramStatus.reason && (
                    <p className="opacity-80">{telegramStatus.reason}</p>
                  )}
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  setCreatedOrder(null);
                  setTelegramStatus(null);
                  onClose();
                }}
                className="px-7 py-3 rounded-xl bg-stone text-obsidian text-xs font-semibold uppercase tracking-[0.18em] hover:bg-offwhite transition-colors"
              >
                {t(lang, 'continueShopping')}
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-16">
              <ShoppingBag className="w-10 h-10 text-slateBorder mb-4" />
              <h3 className="font-serif text-2xl text-offwhite mb-1">
                {t(lang, 'emptyBag')}
              </h3>
              <p className="text-xs text-mist/55 max-w-[220px]">
                {t(lang, 'emptyBagSub')}
              </p>
            </div>
          ) : (
            <>
              {/* Bag Items */}
              <div className="space-y-3">
                {items.map((item) => (
                  <div
                    key={item.key}
                    className="flex gap-3.5 bg-charcoal border border-slateBorder rounded-xl p-3"
                  >
                    <div className="w-16 h-20 rounded-lg overflow-hidden bg-black shrink-0 border border-slateBorder/70">
                      <img
                        src={item.image || resolveColorImage(item.product, item.color)}
                        alt={`${item.product.title} — ${item.color}`}
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="font-serif text-base text-offwhite truncate">
                            {item.product.title}
                          </h4>
                          <p className="text-[11px] text-mist/55">
                            {item.size} • {item.color}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.key)}
                          className="text-mist/40 hover:text-red-300 transition-colors p-1"
                          aria-label="Remove item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between pt-2">
                        <div className="inline-flex items-center gap-2 bg-obsidian border border-slateBorder rounded-lg px-2 py-1">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.key, item.qty - 1)}
                            className="text-mist/70 hover:text-offwhite"
                            aria-label="Decrease"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="text-xs font-medium text-offwhite tabular-nums min-w-[14px] text-center">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.key, item.qty + 1)}
                            className="text-mist/70 hover:text-offwhite"
                            aria-label="Increase"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <span className="text-xs font-semibold text-offwhite">
                          <AnimatedPrice value={item.product.price_uzs * item.qty} lang={lang} />
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Profile-Driven Checkout Form */}
              <form
                id="asl-checkout-form"
                onSubmit={handleCheckout}
                className="space-y-4 pt-4 border-t border-slateBorder"
              >
                <div>
                  <h3 className="font-serif text-xl text-offwhite">
                    {t(lang, 'checkoutTitle')}
                  </h3>
                  <p className="text-[11px] text-mist/55">
                    {t(lang, 'checkoutSubtitle')}
                  </p>
                </div>

                {/* Logged-in Profile Badge + One-Time Google Phone Input */}
                {isAuthenticated && user ? (
                  <div className="bg-charcoal border border-[#C5A059]/45 rounded-xl p-3.5 space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-lg bg-[rgba(197,160,89,0.14)] border border-[#C5A059]/40 flex items-center justify-center shrink-0">
                        <UserCheck className="w-4 h-4 text-[#A8843E]" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-offwhite truncate">
                          {user.name}
                        </p>
                        {user.phone && !editingPhone ? (
                          <div className="flex items-center justify-between gap-2 mt-0.5">
                            <p className="text-xs font-medium text-stoneDark dark:text-stone tabular-nums">
                              {user.phone}
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setGuestPhone(user.phone);
                                setEditingPhone(true);
                              }}
                              className="text-[10px] font-semibold underline text-mist hover:text-offwhite shrink-0"
                            >
                              {lang === 'ru' ? 'Изменить' : "O'zgartirish"}
                            </button>
                          </div>
                        ) : (
                          <p className="text-[10px] text-meta mt-0.5">
                            {lang === 'ru'
                              ? 'Введите телефон один раз — сохраним в профиль'
                              : 'Telefon raqamingizni 1 marta kiriting — profilga saqlanadi'}
                          </p>
                        )}
                      </div>
                    </div>

                    {(!user.phone || editingPhone) && (
                      <div className="space-y-1.5">
                        <input
                          required
                          type="tel"
                          value={guestPhone}
                          onChange={(e) => {
                            setGuestPhone(e.target.value);
                            if (phoneError) setPhoneError(null);
                          }}
                          placeholder="+998 90 123 45 67"
                          className={`w-full h-11 px-3.5 rounded-xl bg-obsidian border text-sm text-offwhite tabular-nums placeholder:text-meta/70 focus:outline-none focus:border-stone ${
                            phoneError ? 'border-red-500' : 'border-slateBorder'
                          }`}
                        />
                        {phoneError && (
                          <p className="text-[11px] text-red-600 dark:text-red-300">{phoneError}</p>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => openAuthModal()}
                    className="w-full p-3.5 rounded-xl bg-charcoal border border-stone/40 text-left flex items-center gap-3 hover:border-stone transition-colors"
                  >
                    <LogIn className="w-4 h-4 text-stone shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-offwhite">
                        {lang === 'ru' ? 'Войдите для оформления' : 'Rasmiylashtirish uchun tizimga kiring'}
                      </p>
                      <p className="text-[10px] text-mist/55">
                        {lang === 'ru' ? 'Имя и телефон подтянутся из профиля' : 'Ism va telefon profilingizdan olinadi'}
                      </p>
                    </div>
                  </button>
                )}

                {/* Mandatory Delivery Address + Dark Toshkent Map Picker */}
                <ToshkentMapPicker
                  address={address}
                  onAddressChange={(val) => {
                    setAddress(val);
                    if (addressError && val.trim().length >= 5) setAddressError(null);
                  }}
                  coordinates={coordinates}
                  onCoordinatesChange={setCoordinates}
                  lang={lang}
                  error={addressError}
                />

                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t(lang, 'customerNotes')}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-charcoal border border-slateBorder text-sm text-offwhite placeholder:text-mist/35 focus:outline-none focus:border-stone resize-none"
                />

                {error && (
                  <p className="text-xs text-red-300 bg-red-950/40 border border-red-900/50 rounded-lg px-3 py-2">
                    {error}
                  </p>
                )}
              </form>
            </>
          )}
        </div>

        {/* Fixed Footer — Always anchored at bottom inside drawer */}
        {!createdOrder && (
          <div className="shrink-0 px-4 pt-3.5 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-6 border-t border-slateBorder bg-charcoal space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-[0.18em] text-mist/60">
                {t(lang, 'subtotal')}
              </span>
              <span className="text-xl font-semibold text-offwhite">
                <AnimatedPrice value={subtotal} lang={lang} duration={460} />
              </span>
            </div>

            {items.length > 0 && (
              <>
                <label className="flex items-start gap-2 text-[10px] text-mist/70 cursor-pointer leading-snug">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    className="mt-0.5 rounded border-slateBorder accent-stone shrink-0"
                  />
                  <span>
                    Men{' '}
                    <Link href="/privacy-policy" onClick={onClose} className="text-stone underline">
                      Maxfiylik siyosati
                    </Link>{' '}
                    va{' '}
                    <Link href="/privacy-policy#oferta" onClick={onClose} className="text-stone underline">
                      Ommaviy oferta
                    </Link>{' '}
                    shartlariga roziman.
                  </span>
                </label>

                <button
                  type="submit"
                  form="asl-checkout-form"
                  disabled={submitting || !consent}
                  className="w-full min-h-[48px] rounded-xl bg-ctaBg text-ctaText border border-ctaBg hover:border-stone text-xs font-bold uppercase tracking-[0.16em] transition-all disabled:opacity-50"
                >
                  {submitting ? '...' : t(lang, 'placeOrder')}
                </button>

                {/* Security & Privacy Policy Badge directly under BUYURTMA BERISH */}
                <Link
                  href="/privacy-policy"
                  onClick={onClose}
                  className="flex items-center justify-center gap-1.5 text-[10px] text-mist/60 hover:text-stone transition-colors text-center leading-snug"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-stone shrink-0" />
                  <span>
                    {t(lang, 'secureCheckoutBadge')} | {t(lang, 'privacyAndTerms')}
                  </span>
                </Link>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <a
                    href={buildTelegramMessage()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-10 rounded-xl bg-obsidian border border-slateBorder text-mist text-[11px] font-medium flex items-center justify-center gap-1.5 hover:border-stone/50 hover:text-offwhite transition-colors"
                  >
                    <Send className="w-3.5 h-3.5 text-stone" />
                    {t(lang, 'orderViaTelegram')}
                  </a>
                  <a
                    href={`tel:${BRAND.phoneRaw}`}
                    className="h-10 rounded-xl bg-obsidian border border-slateBorder text-mist text-[11px] font-medium flex items-center justify-center gap-1.5 hover:border-stone/50 hover:text-offwhite transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5 text-stone" />
                    {t(lang, 'callAdmin')}
                  </a>
                </div>
              </>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
