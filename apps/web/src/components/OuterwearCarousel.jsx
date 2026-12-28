'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { calcDiscountPercent, categoryLabel, t } from '@asl/shared';

const AUTO_ROTATE_MS = 3800;
const RESUME_AFTER_MS = 5000;

/**
 * Pure editorial 3D-perspective outerwear showcase carousel.
 * All purchasing, sizing, colors & cart actions live in the full catalog below.
 * Clicking any jacket smoothly scrolls to that item in `#collection`.
 */
export function OuterwearCarousel({
  products = [],
  lang = 'uz',
  loading = false,
  onSelectProduct,
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isPausedByInteraction, setIsPausedByInteraction] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  const dragStartX = useRef(0);
  const didDragRef = useRef(false);
  const wheelLock = useRef(0);
  const resumeTimerRef = useRef(null);
  const stageRef = useRef(null);

  const count = products.length;

  useEffect(() => {
    if (count > 0 && activeIndex >= count) {
      setActiveIndex(count - 1);
    }
  }, [count, activeIndex]);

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

  const onPointerDown = (e) => {
    if (e.target.closest('button, a')) return;
    pauseAndScheduleResume();
    setIsDragging(true);
    didDragRef.current = false;
    dragStartX.current = e.clientX;
    setDragOffset(0);
  };

  const onPointerMove = (e) => {
    if (isDragging) {
      const delta = e.clientX - dragStartX.current;
      if (Math.abs(delta) > 8) didDragRef.current = true;
      setDragOffset(delta);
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

  const handleCardClick = (product, index, isCenter) => {
    if (didDragRef.current) return;
    if (!isCenter) {
      goTo(index);
      // Also allow scrolling straight to that product in catalog
      onSelectProduct?.(product);
      return;
    }
    onSelectProduct?.(product);
  };

  if (loading) {
    return (
      <div className="w-full max-w-6xl mx-auto px-4 py-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
          <div className="hidden md:block h-[400px] rounded-2xl skeleton-lux opacity-50" />
          <div className="h-[500px] rounded-2xl skeleton-lux border border-slateBorder" />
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

  return (
    <section
      id="showcase"
      className="relative w-full pt-4 pb-10 sm:pb-12 select-none overflow-hidden"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        setIsHovered(false);
        setTilt({ rx: 0, ry: 0 });
      }}
    >
      {/* 3D Perspective Stage — compact on mobile, editorial on desktop */}
      <div
        ref={stageRef}
        className="perspective-stage relative w-full h-[270px] sm:h-[400px] md:h-[480px] flex items-center justify-center cursor-grab active:cursor-grabbing touch-pan-y"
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
          const spread = isMobile ? 132 : 280;
          const translateX = offset * spread + dragShift;
          const translateZ = isCenter ? (isMobile ? 35 : 60) : (isMobile ? -70 : -110) * abs;
          const rotateY = isCenter
            ? tilt.ry + (isDragging ? dragOffset * 0.03 : 0)
            : offset < 0
            ? 24
            : -24;
          const rotateX = isCenter ? tilt.rx : 0;
          const scale = isCenter ? 1 : abs === 1 ? (isMobile ? 0.78 : 0.8) : 0.62;
          const opacity = isCenter ? 1 : abs === 1 ? 0.56 : 0.2;
          const discount = calcDiscountPercent(
            product.price_uzs,
            product.compare_price_uzs
          );

          return (
            <div
              key={product.id}
              role="button"
              tabIndex={isCenter ? 0 : -1}
              onClick={() => handleCardClick(product, index, isCenter)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectProduct?.(product);
                }
              }}
              className="preserve-3d absolute w-[172px] sm:w-[270px] md:w-[330px] will-change-transform cursor-pointer"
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
                    ? 'border-stone/45 shadow-monolith hover:border-stone/75'
                    : 'border-slateBorder/80 shadow-card hover:border-mist/30'
                }`}
              >
                {/* Minimal editorial badges */}
                <div className="absolute top-3.5 left-3.5 right-3.5 z-10 flex items-center justify-between gap-2 pointer-events-none">
                  {discount > 0 ? (
                    <span className="px-2.5 py-1 rounded-full bg-stone text-[#141312] text-[10px] font-bold tracking-[0.14em] uppercase tabular-nums shadow-sm">
                      {t(lang, 'saleBadge', { n: discount })}
                    </span>
                  ) : (
                    <span />
                  )}
                  {product.is_featured && (
                    <span className="px-2.5 py-1 rounded-full bg-[#FAF6F0]/90 dark:bg-[#16181D]/90 backdrop-blur border border-[#DDD2C2] dark:border-[#262930] text-[#141312] dark:text-[#F4F5F6] text-[10px] font-semibold tracking-[0.14em] uppercase">
                      {t(lang, 'featuredBadge')}
                    </span>
                  )}
                </div>

                {/* Pure cutout showcase image — uniform rounded corners, edge-to-edge */}
                <div className="relative aspect-[3/4] w-full rounded-[inherit] flex items-center justify-center overflow-hidden bg-obsidian">
                  <img
                    src={product.images?.[0] || '/products/asl-wool-stone.jpg'}
                    alt={product.title}
                    draggable={false}
                    className={`w-full h-full object-cover object-center rounded-[inherit] transition-transform duration-700 ${
                      isCenter ? 'scale-[1.03]' : 'scale-100'
                    }`}
                  />
                  <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/85 via-black/45 to-transparent pointer-events-none" />
                  <div className="absolute inset-x-3 bottom-2.5 sm:inset-x-4 sm:bottom-4 pointer-events-none">
                    <p className="text-[8px] sm:text-[10px] uppercase tracking-[0.2em] text-[#DFC48C] truncate">
                      {categoryLabel(product.category, lang)}
                    </p>
                    <h3 className="font-serif text-sm sm:text-2xl text-white leading-tight line-clamp-1">
                      {product.title}
                    </h3>
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {/* Left / Right Navigation Arrows */}
        <button
          type="button"
          onClick={() => goTo(activeIndex - 1)}
          aria-label={t(lang, 'prevItem')}
          className="hidden sm:flex absolute left-4 lg:left-10 z-40 w-11 h-11 rounded-full bg-charcoal/85 backdrop-blur border border-slateBorder items-center justify-center text-mist hover:text-offwhite hover:border-stone/60 transition-all"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => goTo(activeIndex + 1)}
          aria-label={t(lang, 'nextItem')}
          className="hidden sm:flex absolute right-4 lg:right-10 z-40 w-11 h-11 rounded-full bg-charcoal/85 backdrop-blur border border-slateBorder items-center justify-center text-mist hover:text-offwhite hover:border-stone/60 transition-all"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Minimal Dot Indicators + Catalog Scroll Hint */}
      <div className="max-w-xl mx-auto px-4 mt-2 flex flex-col items-center gap-3">
        <div className="flex items-center gap-2">
          {products.map((p, idx) => (
            <button
              key={p.id}
              type="button"
              onClick={() => goTo(idx)}
              aria-label={`Slide ${idx + 1}`}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                idx === activeIndex ? 'w-8 bg-stone' : 'w-1.5 bg-slateBorder hover:bg-mist/50'
              }`}
            />
          ))}
        </div>
        <p className="text-[10px] uppercase tracking-[0.2em] text-mist/40 text-center">
          {lang === 'ru'
            ? 'Нажмите на модель, чтобы перейти к каталогу'
            : 'Katalogda ko‘rish uchun kiyim ustiga bosing'}
        </p>
      </div>
    </section>
  );
}
