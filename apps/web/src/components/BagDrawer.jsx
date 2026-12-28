'use client';

import { useState, useEffect, useRef } from 'react';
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
  CreditCard,
  Copy,
  Check,
  Upload,
  ArrowLeft,
  Loader2,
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

  const [step, setStep] = useState('details'); // 'details' | 'payment'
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

  // Payment card config (loaded strictly from server env via /api/payment-config)
  const [cardConfig, setCardConfig] = useState({
    configured: false,
    cardNumber: '',
    cardHolder: '',
    bankName: '',
  });
  const [copied, setCopied] = useState(false);

  // Receipt upload state
  const [receiptUrl, setReceiptUrl] = useState('');
  const [receiptPreview, setReceiptPreview] = useState('');
  const [receiptName, setReceiptName] = useState('');
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const receiptInputRef = useRef(null);

  useEffect(() => {
    if (tgUser && !guestName) {
      const fullName = [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ');
      if (fullName) setGuestName(fullName);
    }
  }, [tgUser, guestName]);

  // Fetch payment card config when drawer opens
  useEffect(() => {
    if (!open) return;
    fetch('/api/payment-config', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        if (data && typeof data === 'object') setCardConfig(data);
      })
      .catch(() => {});
  }, [open]);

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

  const hasSavedPhone = Boolean(user?.phone && user.phone.replace(/\D/g, '').length >= 9);
  const effectivePhone = hasSavedPhone && !editingPhone ? user.phone : guestPhone.trim();

  // Step 1 -> Step 2 validation
  const handleProceedToPayment = (e) => {
    e.preventDefault();
    if (items.length === 0) return;

    if (!isAuthenticated) {
      openAuthModal();
      return;
    }

    setError(null);
    setAddressError(null);
    setPhoneError(null);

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
      setAddressError(t(lang, 'addressRequiredError'));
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

    setStep('payment');
  };

  const handleCopyCard = async () => {
    const raw = (cardConfig.cardNumber || '').replace(/\s+/g, '');
    if (!raw) return;
    try {
      await navigator.clipboard.writeText(raw);
      setCopied(true);
      haptic('success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for older webviews
      const ta = document.createElement('textarea');
      ta.value = raw;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleReceiptSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!allowed.includes(file.type.toLowerCase())) {
      setError('Faqat PNG, JPG yoki WEBP formatidagi chek rasmini yuklang.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Chek rasmi 5 MB dan oshmasligi kerak.');
      return;
    }

    setUploadingReceipt(true);
    setReceiptName(file.name);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/upload/receipt', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Chek yuklanmadi');
      setReceiptUrl(data.receiptUrl);
      setReceiptPreview(data.receiptUrl);
      haptic('success');
    } catch (err) {
      setError(err.message);
      setReceiptUrl('');
      setReceiptPreview('');
    } finally {
      setUploadingReceipt(false);
      if (receiptInputRef.current) receiptInputRef.current.value = '';
    }
  };

  // Final order submission (STRICTLY requires card_transfer + uploaded receiptUrl)
  const handleFinalSubmit = async () => {
    if (!receiptUrl) {
      setError(
        lang === 'ru'
          ? 'Пожалуйста, загрузите скриншот/фото чека об оплате.'
          : 'Iltimos, to‘lov chekini (skrinshot yoki rasm) yuklang.'
      );
      haptic('error');
      return;
    }

    setError(null);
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
          address: address.trim(),
          coordinates,
          notes,
          paymentMethod: 'card_transfer',
          receiptUrl,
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
      if (!res.ok) throw new Error(data.error || 'Buyurtma yuborilmadi');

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
      setReceiptUrl('');
      setReceiptPreview('');
      setReceiptName('');
      setStep('details');
      onClearBag?.();
    } catch (err) {
      haptic('error');
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setCreatedOrder(null);
    setTelegramStatus(null);
    setStep('details');
    setError(null);
    onClose();
  };

  const buildTelegramMessage = () => {
    const lines = [
      `Assalomu alaykum! ASL CASUAL buyurtma:`,
      user?.name ? `Mijoz: ${user.name}` : null,
      effectivePhone ? `Telefon: ${effectivePhone}` : null,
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
        onClick={resetAndClose}
      />

      <aside className="relative z-10 w-full max-w-md bg-obsidian border-l border-slateBorder h-[100dvh] max-h-[100dvh] flex flex-col overflow-hidden shadow-monolith">
        {/* Fixed Header */}
        <div className="shrink-0 px-4 py-3.5 sm:px-6 sm:py-5 border-b border-slateBorder bg-obsidian flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {step === 'payment' && !createdOrder && (
              <button
                type="button"
                onClick={() => {
                  setStep('details');
                  setError(null);
                }}
                className="w-9 h-9 rounded-full border border-slateBorder flex items-center justify-center text-mist hover:text-offwhite hover:border-stone transition-colors shrink-0"
                aria-label="Orqaga"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div>
              <h2 className="font-serif text-2xl text-offwhite leading-tight">
                {step === 'payment' && !createdOrder
                  ? lang === 'ru'
                    ? 'Оплата картой'
                    : 'Karta orqali to‘lov'
                  : t(lang, 'bag')}
              </h2>
              <p className="text-[11px] uppercase tracking-[0.14em] text-meta tabular-nums">
                {step === 'payment' && !createdOrder
                  ? lang === 'ru'
                    ? 'Перевод и загрузка чека'
                    : 'O‘tkazma va chek yuklash'
                  : lang === 'ru'
                  ? `${totalQty} товар(а)`
                  : `${totalQty} ta mahsulot`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {step === 'details' && items.length > 0 && !createdOrder && (
              <button
                type="button"
                onClick={() => onClearBag?.()}
                className="h-9 px-3 rounded-full border border-slateBorder text-[10px] uppercase tracking-[0.12em] text-mist hover:text-red-500 hover:border-red-500/40 transition-colors"
              >
                {lang === 'ru' ? 'Очистить' : 'Tozalash'}
              </button>
            )}
            <button
              type="button"
              onClick={resetAndClose}
              className="w-10 h-10 rounded-full border border-slateBorder flex items-center justify-center text-mist hover:text-offwhite hover:border-stone transition-colors shrink-0"
              aria-label="Yopish"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Isolated Scrollable Body */}
        <div
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5 space-y-5"
          style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' }}
        >
          {createdOrder ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-8">
              <div className="w-14 h-14 rounded-full bg-goldSoft border border-stone/50 flex items-center justify-center mb-5">
                <CheckCircle2 className="w-7 h-7 text-stone" />
              </div>
              <h3 className="font-serif text-3xl text-offwhite mb-2">
                Buyurtmangiz qabul qilindi!
              </h3>
              <p className="text-sm text-mist max-w-xs mb-6 leading-relaxed">
                Chek tekshirilmoqda, tez orada tasdiqlanadi.
              </p>
              <div className="w-full bg-charcoal border border-slateBorder rounded-xl p-4 text-left mb-6 space-y-2">
                <div className="flex justify-between text-xs text-meta">
                  <span>{lang === 'ru' ? 'ID заказа' : 'Buyurtma ID'}</span>
                  <span className="font-mono font-semibold text-offwhite">{createdOrder.id}</span>
                </div>
                <div className="flex justify-between text-xs text-meta">
                  <span>{lang === 'ru' ? 'Статус оплаты' : 'To‘lov holati'}</span>
                  <span className="px-2 py-0.5 rounded-full bg-goldSoft border border-stone/40 text-stoneDark dark:text-stone font-semibold">
                    Kutilmoqda
                  </span>
                </div>
                {createdOrder.address && (
                  <div className="flex justify-between gap-3 text-xs text-meta">
                    <span className="shrink-0">Manzil</span>
                    <span className="text-right text-offwhite truncate">{createdOrder.address}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm text-offwhite font-semibold tabular-nums pt-2 border-t border-slateBorder">
                  <span>{t(lang, 'subtotal')}</span>
                  <span>{formatUZS(createdOrder.total_uzs, lang)}</span>
                </div>
              </div>
              {telegramStatus && !telegramStatus.ok && (
                <div className="w-full mb-4 px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/40 text-[11px] text-amber-800 dark:text-amber-200 text-left space-y-1">
                  <p className="font-semibold">
                    Buyurtma bazaga saqlandi, lekin Telegram’ga xabar yuborilmadi.
                  </p>
                  {telegramStatus.reason && <p className="opacity-80">{telegramStatus.reason}</p>}
                </div>
              )}
              <div className="flex flex-col w-full gap-2.5">
                <Link
                  href="/profile"
                  onClick={resetAndClose}
                  className="w-full min-h-[46px] rounded-xl bg-ctaBg text-ctaText border border-ctaBg hover:border-stone text-xs font-bold uppercase tracking-[0.16em] flex items-center justify-center transition-all"
                >
                  Buyurtmalarimni ko‘rish
                </Link>
                <button
                  type="button"
                  onClick={resetAndClose}
                  className="w-full min-h-[42px] rounded-xl bg-charcoal border border-slateBorder text-offwhite text-xs font-semibold uppercase tracking-[0.14em] hover:border-stone transition-colors"
                >
                  {t(lang, 'continueShopping')}
                </button>
              </div>
            </div>
          ) : step === 'payment' ? (
            /* STEP 2: CARD TRANSFER ONLY + MANDATORY RECEIPT UPLOAD */
            <div className="space-y-4">
              {/* Total to pay */}
              <div className="bg-charcoal border border-stone/50 rounded-2xl p-4 text-center">
                <p className="text-[10px] uppercase tracking-[0.22em] text-meta mb-1">
                  {lang === 'ru' ? 'Сумма к оплате переводом' : 'Karta orqali to‘lanadigan summa'}
                </p>
                <p className="font-serif text-3xl text-offwhite font-semibold">
                  <AnimatedPrice value={subtotal} lang={lang} />
                </p>
                <p className="text-[11px] text-stoneDark dark:text-stone mt-1 font-medium">
                  Faqat karta orqali to‘lov (naqd to‘lov mavjud emas)
                </p>
              </div>

              {/* Card Details (loaded from env via /api/payment-config) */}
              <div className="bg-charcoal border border-slateBorder rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-offwhite">
                  <CreditCard className="w-4 h-4 text-stone" />
                  <span>{lang === 'ru' ? 'Реквизиты карты' : 'Karta ma’lumotlari'}</span>
                </div>

                {cardConfig.configured ? (
                  <>
                    <div className="p-3.5 rounded-xl bg-obsidian border border-slateBorder flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[10px] uppercase tracking-wider text-meta">
                          {cardConfig.bankName || 'Bank kartasi'}
                        </p>
                        <p className="font-mono text-lg font-bold text-offwhite tracking-wider tabular-nums">
                          {cardConfig.cardNumber}
                        </p>
                        {cardConfig.cardHolder && (
                          <p className="text-xs text-mist mt-0.5 uppercase">
                            {cardConfig.cardHolder}
                          </p>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleCopyCard}
                      className="w-full min-h-[44px] px-4 rounded-xl bg-goldSoft border border-stone/50 text-offwhite text-xs font-semibold flex items-center justify-center gap-2 hover:border-stone transition-colors"
                    >
                      {copied ? (
                        <>
                          <Check className="w-4 h-4 text-stone" />
                          <span>Nusxalandi!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4 text-stone" />
                          <span>Karta raqamini nusxalash</span>
                        </>
                      )}
                    </button>
                  </>
                ) : (
                  <p className="text-xs text-red-600 dark:text-red-300 bg-red-500/10 border border-red-500/30 rounded-xl p-3">
                    Karta ma’lumotlari hali serverda sozlanmagan (PAYMENT_CARD_NUMBER / PAYMENT_CARD_HOLDER / PAYMENT_BANK_NAME).
                  </p>
                )}
              </div>

              {/* Mandatory Receipt Upload */}
              <div className="bg-charcoal border border-slateBorder rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-offwhite">
                    To‘lov cheki (majburiy) *
                  </p>
                  <span className="text-[10px] text-meta">PNG / JPG / WEBP • ≤ 5 MB</span>
                </div>

                <input
                  ref={receiptInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleReceiptSelect}
                  className="hidden"
                  id="receipt-upload-input"
                />

                {receiptPreview ? (
                  <div className="space-y-2.5">
                    <div className="relative rounded-xl overflow-hidden border border-stone/50 bg-obsidian">
                      <img
                        src={receiptPreview}
                        alt="To‘lov cheki"
                        className="w-full max-h-56 object-contain"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-mist truncate">{receiptName || 'Chek yuklandi'}</span>
                      <label
                        htmlFor="receipt-upload-input"
                        className="text-stoneDark dark:text-stone font-semibold underline cursor-pointer shrink-0"
                      >
                        Almashtirish
                      </label>
                    </div>
                  </div>
                ) : (
                  <label
                    htmlFor="receipt-upload-input"
                    className="w-full min-h-[112px] rounded-xl border-2 border-dashed border-slateBorder hover:border-stone bg-obsidian flex flex-col items-center justify-center gap-2 p-4 cursor-pointer transition-colors text-center"
                  >
                    {uploadingReceipt ? (
                      <>
                        <Loader2 className="w-6 h-6 text-stone animate-spin" />
                        <span className="text-xs text-mist">Chek yuklanmoqda...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-6 h-6 text-stone" />
                        <span className="text-xs font-semibold text-offwhite">
                          Chek skrinshotini yoki rasmini yuklang
                        </span>
                        <span className="text-[10px] text-meta">
                          Cheksiz buyurtma yuborib bo‘lmaydi
                        </span>
                      </>
                    )}
                  </label>
                )}
              </div>

              {error && (
                <p className="text-xs text-red-700 dark:text-red-300 bg-red-500/10 border border-red-500/35 rounded-lg px-3 py-2">
                  {error}
                </p>
              )}
            </div>
          ) : items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-16">
              <ShoppingBag className="w-10 h-10 text-slateBorder mb-4" />
              <h3 className="font-serif text-2xl text-offwhite mb-1">
                {t(lang, 'emptyBag')}
              </h3>
              <p className="text-xs text-meta max-w-[220px]">
                {t(lang, 'emptyBagSub')}
              </p>
            </div>
          ) : (
            /* STEP 1: ITEMS + PROFILE/PHONE + ADDRESS/MAP */
            <>
              <div className="space-y-3">
                {items.map((item) => (
                  <div
                    key={item.key}
                    className="flex gap-3.5 bg-charcoal border border-slateBorder rounded-xl p-3"
                  >
                    <div className="w-16 h-20 rounded-lg overflow-hidden bg-graphite shrink-0 border border-slateBorder">
                      <img
                        src={item.image || resolveColorImage(item.product, item.color)}
                        alt={`${item.product.title} — ${item.color}`}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="font-serif text-base text-offwhite truncate">
                            {item.product.title}
                          </h4>
                          <p className="text-[11px] text-meta">
                            {item.size} • {item.color}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.key)}
                          className="text-meta hover:text-red-500 transition-colors p-1"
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
                            className="text-mist hover:text-offwhite"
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
                            className="text-mist hover:text-offwhite"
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

              <form
                id="asl-checkout-form"
                onSubmit={handleProceedToPayment}
                className="space-y-4 pt-4 border-t border-slateBorder"
              >
                <div>
                  <h3 className="font-serif text-xl text-offwhite">
                    {t(lang, 'checkoutTitle')}
                  </h3>
                  <p className="text-[11px] text-meta">
                    To‘lov turi: <strong className="text-offwhite">Karta orqali o‘tkazma</strong> (chek bilan)
                  </p>
                </div>

                {isAuthenticated && user ? (
                  <div className="bg-charcoal border border-stone/45 rounded-xl p-3.5 space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-lg bg-goldSoft border border-stone/40 flex items-center justify-center shrink-0">
                        <UserCheck className="w-4 h-4 text-stoneDark dark:text-stone" />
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
                            Telefon raqamingizni 1 marta kiriting — profilga saqlanadi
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
                        Rasmiylashtirish uchun tizimga kiring
                      </p>
                      <p className="text-[10px] text-meta">
                        Ism va telefon profilingizdan olinadi
                      </p>
                    </div>
                  </button>
                )}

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
                  className="w-full px-3.5 py-2.5 rounded-xl bg-charcoal border border-slateBorder text-sm text-offwhite placeholder:text-meta/70 focus:outline-none focus:border-stone resize-none"
                />

                {error && (
                  <p className="text-xs text-red-700 dark:text-red-300 bg-red-500/10 border border-red-500/35 rounded-lg px-3 py-2">
                    {error}
                  </p>
                )}
              </form>
            </>
          )}
        </div>

        {/* Fixed Footer */}
        {!createdOrder && (
          <div className="shrink-0 px-4 pt-3.5 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-6 border-t border-slateBorder bg-charcoal space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-[0.18em] text-meta">
                {t(lang, 'subtotal')}
              </span>
              <span className="text-xl font-semibold text-offwhite">
                <AnimatedPrice value={subtotal} lang={lang} duration={460} />
              </span>
            </div>

            {items.length > 0 && step === 'details' && (
              <>
                <label className="flex items-start gap-2 text-[10px] text-mist cursor-pointer leading-snug">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    className="mt-0.5 rounded border-slateBorder accent-stone shrink-0"
                  />
                  <span>
                    Men{' '}
                    <Link href="/privacy-policy" onClick={resetAndClose} className="text-stoneDark dark:text-stone underline">
                      Maxfiylik siyosati
                    </Link>{' '}
                    va{' '}
                    <Link href="/privacy-policy#oferta" onClick={resetAndClose} className="text-stoneDark dark:text-stone underline">
                      Ommaviy oferta
                    </Link>{' '}
                    shartlariga roziman.
                  </span>
                </label>

                <button
                  type="submit"
                  form="asl-checkout-form"
                  disabled={!consent}
                  className="w-full min-h-[48px] rounded-xl bg-ctaBg text-ctaText border border-ctaBg hover:border-stone text-xs font-bold uppercase tracking-[0.16em] transition-all disabled:opacity-50"
                >
                  {t(lang, 'placeOrder')}
                </button>

                <Link
                  href="/privacy-policy"
                  onClick={resetAndClose}
                  className="flex items-center justify-center gap-1.5 text-[10px] text-meta hover:text-stone transition-colors text-center leading-snug"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-stone shrink-0" />
                  <span>
                    {t(lang, 'secureCheckoutBadge')} | {t(lang, 'privacyAndTerms')}
                  </span>
                </Link>
              </>
            )}

            {items.length > 0 && step === 'payment' && (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={submitting || uploadingReceipt || !receiptUrl}
                  onClick={handleFinalSubmit}
                  className="w-full min-h-[48px] rounded-xl bg-ctaBg text-ctaText border border-ctaBg hover:border-stone text-xs font-bold uppercase tracking-[0.16em] transition-all disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {submitting ? 'Yuborilmoqda...' : 'Chekni yuborish va tasdiqlash'}
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={buildTelegramMessage()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-9 rounded-xl bg-obsidian border border-slateBorder text-mist text-[10px] font-medium flex items-center justify-center gap-1.5 hover:border-stone hover:text-offwhite transition-colors"
                  >
                    <Send className="w-3 h-3 text-stone" />
                    Telegram
                  </a>
                  <a
                    href={`tel:${BRAND.phoneRaw}`}
                    className="h-9 rounded-xl bg-obsidian border border-slateBorder text-mist text-[10px] font-medium flex items-center justify-center gap-1.5 hover:border-stone hover:text-offwhite transition-colors"
                  >
                    <Phone className="w-3 h-3 text-stone" />
                    Qo‘ng‘iroq
                  </a>
                </div>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
