'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight, ShoppingBag, Check, Phone, Bookmark } from 'lucide-react';
import { formatUZS, calcDiscountPercent, categoryLabel, resolveColorImage, BRAND, t } from '@asl/shared';
import { AnimatedPrice } from './AnimatedPrice';

const AUTO_ROTATE_MS = 3800;
const RESUME_AFTER_MS = 5000;

export function OuterwearCarousel({
  products = [],
  lang = 'uz',
  onAddToBag,
  onQuickOrder,
  loading = false,
  isWishlisted,
  onToggleWishlist,
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isPausedByInteraction, setIsPausedByInteraction] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [selectedSizes, setSelectedSizes] = useState({});
  const [selectedColors, setSelectedColors] = useState({});
  const [justAddedId, setJustAddedId] = useState(null);

  const dragStartX = useRef(0);
  const wheelLock = useRef(0);
  const resumeTimerRef = useRef(null);
  const stageRef = useRef(null);

  const count = products.length;

  // Clamp index safely if remote admin deletes the last item (never jump unexpectedly)
  useEffect(() => {
    if (count > 0 && activeIndex >= count) {
      setActiveIndex(count - 1);
    }
  }, [count, activeIndex]);

  // Cleanup resume timer on unmount
  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    };
  }, []);

  const pauseAndScheduleResume = useCallback(() => {
    setIsPausedByInteraction(true);
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = setTimeout(() => {
      setIsPausedByInteraction(false);
    }, RESUME_AFTER_MS);
  }, []);

  // Local-only auto-rotation (never touches live sync / SSE)
  useEffect(() => {
    if (count <= 1 || isHovered || isDragging || isPausedByInteraction) return;
    const id = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % count);
    }, AUTO_ROTATE_MS);
    return () => clearInterval(id);
  }, [count, isHovered, isDragging, isPausedByInteraction]);

  const goTo = useCallback(
    (next, { manual = true } = {}) => {
      if (count === 0) return;
      if (manual) pauseAndScheduleResume();
      setActiveIndex(((next % count) + count) % count);
      setTilt({ rx: 0, ry: 0 });
    },
    [count, pauseAndScheduleResume]
  );

  // Keyboard arrow navigation
  useEffect(() => {
    const onKey = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (e.key === 'ArrowRight') goTo(activeIndex + 1);
      if (e.key === 'ArrowLeft') goTo(activeIndex - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIndex, goTo]);

  // Pointer drag / swipe
  const onPointerDown = (e) => {
    if (e.target.closest('button, a, input')) return;
    pauseAndScheduleResume();
    setIsDragging(true);
    dragStartX.current = e.clientX;
    setDragOffset(0);
  };

  const onPointerMove = (e) => {
    if (isDragging) {
      setDragOffset(e.clientX - dragStartX.current);
      return;
    }
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -y * 6, ry: x * 9 });
  };

  const onPointerUp = () => {
    if (!isDragging) return;
    if (dragOffset < -55) goTo(activeIndex + 1);
    else if (dragOffset > 55) goTo(activeIndex - 1);
    setIsDragging(false);
    setDragOffset(0);
  };

  const onWheel = (e) => {
    const absX = Math.abs(e.deltaX);
    const absY = Math.abs(e.deltaY);
    if (absX < 18 && !(e.shiftKey && absY >= 18)) return;
    const now = Date.now();
    if (now - wheelLock.current < 320) return;
    wheelLock.current = now;
    const delta = absX >= absY ? e.deltaX : e.deltaY;
    if (delta > 0) goTo(activeIndex + 1);
    else goTo(activeIndex - 1);
  };

  const getSelectedSize = (p) =>
    selectedSizes[p.id] ||
    (Array.isArray(p.sizes) && p.sizes.includes('L') ? 'L' : p.sizes?.[0] || 'L');

  const getSelectedColor = (p) =>
    selectedColors[p.id] || p.colors?.[0]?.name || 'Obsidian Black';

  const handleAdd = (p) => {
    if (Number(p.stock) <= 0) return;
    pauseAndScheduleResume();
    const color = getSelectedColor(p);
    const added = onAddToBag({
      product: p,
      size: getSelectedSize(p),
      color,
      image: resolveColorImage(p, color),
    });
    if (added !== false) {
      setJustAddedId(p.id);
      setTimeout(() => setJustAddedId(null), 1400);
    }
  };

  if (loading) {
    return (
      <div className="w-full max-w-6xl mx-auto px-4 py-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
          <div className="hidden md:block h-[400px] rounded-2xl skeleton-lux opacity-50" />
          <div className="h-[520px] rounded-2xl skeleton-lux border border-slateBorder" />
          <div className="hidden md:block h-[400px] rounded-2xl skeleton-lux opacity-50" />
        </div>
      </div>
    );
  }

  if (count === 0) {
    return (
      <div className="w-full max-w-3xl mx-auto px-4 py-20 text-center">
        <p className="text-mist/60 text-sm">{t(lang, 'noProducts')}</p>
      </div>
    );
  }

  const getRelativeOffset = (index) => {
    let diff = index - activeIndex;
    if (diff > count / 2) diff -= count;
    if (diff < -count / 2) diff += count;
    return diff;
  };

  const activeProduct = products[activeIndex] || products[0];
  const activeDiscount = calcDiscountPercent(
    activeProduct.price_uzs,
    activeProduct.compare_price_uzs
  );
  const activeSize = getSelectedSize(activeProduct);
  const activeColor = getSelectedColor(activeProduct);

  return (
    <section
      id="showcase"
      className="relative w-full pt-4 pb-14 select-none overflow-hidden"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        setIsHovered(false);
        setTilt({ rx: 0, ry: 0 });
      }}
    >
      {/* 3D Perspective Stage */}
      <div
        ref={stageRef}
        className="perspective-stage relative w-full h-[410px] sm:h-[460px] md:h-[510px] flex items-center justify-center cursor-grab active:cursor-grabbing touch-pan-y"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={() => {
          onPointerUp();
          setTilt({ rx: 0, ry: 0 });
        }}
        onWheel={onWheel}
      >
        <div className="pointer-events-none absolute bottom-6 w-[280px] sm:w-[420px] h-10 rounded-full bg-black/75 blur-2xl" />

        {products.map((product, index) => {
          const offset = getRelativeOffset(index);
          const abs = Math.abs(offset);
          if (abs > 2) return null;

          const isCenter = offset === 0;
          const dragShift = isDragging ? dragOffset * 0.45 : 0;
          const translateX = offset * 285 + dragShift;
          const translateZ = isCenter ? 60 : -110 * abs;
          const rotateY = isCenter
            ? tilt.ry + (isDragging ? dragOffset * 0.03 : 0)
            : offset < 0
            ? 24
            : -24;
          const rotateX = isCenter ? tilt.rx : 0;
          const scale = isCenter ? 1 : abs === 1 ? 0.8 : 0.64;
          const opacity = isCenter ? 1 : abs === 1 ? 0.56 : 0.2;
          const discount = calcDiscountPercent(
            product.price_uzs,
            product.compare_price_uzs
          );

          return (
            <div
              key={product.id}
              onClick={() => {
                if (!isCenter) goTo(index);
              }}
              className="preserve-3d absolute w-[270px] sm:w-[310px] md:w-[345px] will-change-transform"
              style={{
                zIndex: 30 - abs * 10,
                opacity,
                transform: `translate3d(${translateX}px, ${isCenter ? -6 : 10}px, ${translateZ}px) rotateY(${rotateY}deg) rotateX(${rotateX}deg) scale(${scale})`,
                transition: isDragging
                  ? 'opacity 200ms ease'
                  : 'transform 560ms cubic-bezier(0.22, 1, 0.36, 1), opacity 420ms ease',
              }}
            >
              <div
                className={`apparel-cutout-frame rounded-2xl overflow-hidden border transition-colors duration-300 ${
                  isCenter
                    ? 'border-stone/45 shadow-monolith'
                    : 'border-slateBorder/80 shadow-card hover:border-mist/30'
                }`}
              >
                <div className="absolute top-3.5 left-3.5 right-3.5 z-10 flex items-center justify-between gap-2 pointer-events-none">
                  <div className="flex items-center gap-1.5">
                    {discount > 0 && (
                      <span className="px-2.5 py-1 rounded-full bg-stone text-obsidian text-[10px] font-bold tracking-[0.14em] uppercase tabular-nums">
                        {t(lang, 'saleBadge', { n: discount })}
                      </span>
                    )}
                    {product.is_featured && (
                      <span className="px-2.5 py-1 rounded-full bg-obsidian/80 backdrop-blur border border-slateBorder text-mist text-[10px] font-medium tracking-[0.14em] uppercase">
                        {t(lang, 'featuredBadge')}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 pointer-events-auto">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-medium backdrop-blur border tabular-nums ${
                        Number(product.stock) > 0
                          ? 'bg-obsidian/80 border-slateBorder text-mist/90'
                          : 'bg-obsidian/90 border-red-900/50 text-red-300/90'
                      }`}
                    >
                      {Number(product.stock) > 0
                        ? product.stock <= 10
                          ? t(lang, 'onlyLeft', { n: product.stock })
                          : `${product.stock} ${t(lang, 'inStock')}`
                        : t(lang, 'outOfStock')}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleWishlist?.(product.id);
                      }}
                      aria-label="Save to favorites"
                      className={`w-8 h-8 rounded-full backdrop-blur border flex items-center justify-center transition-all ${
                        isWishlisted?.(product.id)
                          ? 'bg-stone text-obsidian border-stone'
                          : 'bg-obsidian/80 text-offwhite border-slateBorder hover:border-stone/60'
                      }`}
                    >
                      <Bookmark
                        className="w-3.5 h-3.5"
                        fill={isWishlisted?.(product.id) ? 'currentColor' : 'none'}
                      />
                    </button>
                  </div>
                </div>

                <div className="relative aspect-[3/4] w-full flex items-center justify-center overflow-hidden p-2 pt-8 pb-12">
                  <img
                    src={resolveColorImage(product, getSelectedColor(product))}
                    alt={`${product.title} — ${getSelectedColor(product)}`}
                    draggable={false}
                    className={`w-full h-full object-contain object-center apparel-cutout-shadow transition-all duration-500 ${
                      isCenter ? 'scale-[1.03]' : 'scale-100'
                    }`}
                  />
                  <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-obsidian via-obsidian/55 to-transparent pointer-events-none" />
                  <div className="absolute inset-x-4 bottom-3.5 flex items-end justify-between gap-2 pointer-events-none">
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.22em] text-stone/90">
                        {categoryLabel(product.category, lang)}
                      </p>
                      <h3 className="font-serif text-xl sm:text-2xl text-offwhite leading-tight line-clamp-1">
                        {product.title}
                      </h3>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        <button
          onClick={() => goTo(activeIndex - 1)}
          aria-label={t(lang, 'prevItem')}
          className="hidden sm:flex absolute left-4 lg:left-10 z-40 w-11 h-11 rounded-full bg-charcoal/85 backdrop-blur border border-slateBorder items-center justify-center text-mist hover:text-offwhite hover:border-stone/60 transition-all"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button
          onClick={() => goTo(activeIndex + 1)}
          aria-label={t(lang, 'nextItem')}
          className="hidden sm:flex absolute right-4 lg:right-10 z-40 w-11 h-11 rounded-full bg-charcoal/85 backdrop-blur border border-slateBorder items-center justify-center text-mist hover:text-offwhite hover:border-stone/60 transition-all"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Active Product Inline Control Deck */}
      <div className="max-w-3xl mx-auto px-4 mt-4">
        <div className="bg-charcoal/80 backdrop-blur-md border border-slateBorder rounded-2xl p-5 sm:p-6 shadow-card">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-5 border-b border-slateBorder/80">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="font-serif text-2xl sm:text-3xl text-offwhite tracking-tight">
                  {activeProduct.title}
                </h2>
                {activeDiscount > 0 && (
                  <span className="px-2 py-0.5 rounded bg-stone/15 border border-stone/35 text-stone text-[10px] font-semibold tracking-[0.12em]">
                    {t(lang, 'saleBadge', { n: activeDiscount })}
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-mist/70 max-w-md leading-relaxed">
                {activeProduct.description}
              </p>
            </div>

            <div className="sm:text-right shrink-0">
              {activeProduct.compare_price_uzs &&
                Number(activeProduct.compare_price_uzs) > Number(activeProduct.price_uzs) && (
                  <p className="text-xs text-mist/45 line-through tabular-nums">
                    {formatUZS(activeProduct.compare_price_uzs, lang)}
                  </p>
                )}
              <p className="text-xl sm:text-2xl font-semibold text-offwhite tracking-tight">
                <AnimatedPrice value={activeProduct.price_uzs} lang={lang} />
              </p>
            </div>
          </div>

          <div className="pt-5 flex flex-col gap-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              {Array.isArray(activeProduct.colors) && activeProduct.colors.length > 0 && (
                <div>
                  <p className="text-[10px] uppercase tracking-[0.2em] text-mist/55 mb-2">
                    {t(lang, 'selectColor')}: <span className="text-offwhite">{activeColor}</span>
                  </p>
                  <div className="flex items-center gap-2">
                    {activeProduct.colors.map((c) => {
                      const active = activeColor === c.name;
                      return (
                        <button
                          key={c.name}
                          type="button"
                          onClick={() => {
                            pauseAndScheduleResume();
                            setSelectedColors((prev) => ({ ...prev, [activeProduct.id]: c.name }));
                          }}
                          title={c.name}
                          className={`w-7 h-7 rounded-full border transition-all flex items-center justify-center ${
                            active
                              ? 'border-stone scale-110 ring-2 ring-stone/25'
                              : 'border-slateBorder hover:border-mist/50'
                          }`}
                        >
                          <span
                            className="w-5 h-5 rounded-full border border-white/10"
                            style={{ backgroundColor: c.hex }}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <p className="text-[10px] uppercase tracking-[0.2em] text-mist/55 mb-2">
                  {t(lang, 'selectSize')}
                </p>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(activeProduct.sizes || ['S', 'M', 'L', 'XL', 'XXL']).map((sz) => {
                    const selected = activeSize === sz;
                    return (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => {
                          pauseAndScheduleResume();
                          setSelectedSizes((prev) => ({ ...prev, [activeProduct.id]: sz }));
                        }}
                        className={`min-w-[40px] h-9 px-2.5 rounded-lg text-xs font-medium tracking-wider border transition-all ${
                          selected
                            ? 'bg-offwhite text-obsidian border-offwhite'
                            : 'bg-obsidian/60 text-mist/80 border-slateBorder hover:border-mist/50'
                        }`}
                      >
                        {sz}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <button
                type="button"
                disabled={Number(activeProduct.stock) <= 0}
                onClick={() => handleAdd(activeProduct)}
                className="flex-1 min-h-[48px] px-4 rounded-xl bg-stone text-obsidian font-bold text-xs uppercase tracking-[0.16em] flex items-center justify-center gap-2 hover:bg-offwhite transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {justAddedId === activeProduct.id ? (
                  <>
                    <Check className="w-4 h-4" />
                    {t(lang, 'addedToBag')}
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-4 h-4" />
                    {Number(activeProduct.stock) > 0
                      ? t(lang, 'addToBag')
                      : t(lang, 'outOfStock')}
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={Number(activeProduct.stock) <= 0}
                onClick={() => {
                  pauseAndScheduleResume();
                  onQuickOrder?.({
                    product: activeProduct,
                    size: activeSize,
                    color: activeColor,
                    image: resolveColorImage(activeProduct, activeColor),
                  });
                }}
                className="min-h-[48px] px-5 rounded-xl bg-obsidian border border-slateBorder text-offwhite text-xs uppercase tracking-[0.16em] font-semibold hover:border-stone/60 transition-colors disabled:opacity-40"
              >
                {t(lang, 'quickOrder')}
              </button>

              <a
                href={`tel:${BRAND.phoneRaw}`}
                className="min-h-[48px] px-4 rounded-xl bg-obsidian border border-slateBorder text-mist/85 hover:text-offwhite hover:border-mist/40 transition-colors flex items-center justify-center gap-2 text-xs tabular-nums"
                title={BRAND.phone}
              >
                <Phone className="w-3.5 h-3.5 text-stone" />
                <span className="sm:hidden">{BRAND.phone}</span>
              </a>
            </div>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between px-1">
          <p className="text-[11px] uppercase tracking-[0.18em] text-mist/40">
            {isHovered || isPausedByInteraction ? 'Paused • resumes automatically' : t(lang, 'dragHint')}
          </p>
          <div className="flex items-center gap-2">
            {products.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                onClick={() => goTo(idx)}
                aria-label={`Slide ${idx + 1}`}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  idx === activeIndex ? 'w-7 bg-stone' : 'w-1.5 bg-slateBorder hover:bg-mist/50'
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
