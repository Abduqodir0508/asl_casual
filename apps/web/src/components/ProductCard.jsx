'use client';

import { useState } from 'react';
import { ShoppingBag, Check, Bookmark } from 'lucide-react';
import { formatUZS, calcDiscountPercent, categoryLabel, resolveColorImage, t } from '@asl/shared';

export function ProductCard({
  product,
  lang = 'uz',
  onAddToBag,
  wishlisted = false,
  onToggleWishlist,
  highlighted = false,
}) {
  const sizes = Array.isArray(product.sizes) && product.sizes.length > 0
    ? product.sizes
    : ['S', 'M', 'L', 'XL'];
  const [size, setSize] = useState(sizes.includes('L') ? 'L' : sizes[0]);
  const [color, setColor] = useState(product.colors?.[0]?.name || 'Classic');
  const [added, setAdded] = useState(false);

  const activeImage = resolveColorImage(product, color);
  const discount = calcDiscountPercent(product.price_uzs, product.compare_price_uzs);
  const inStock = Number(product.stock) > 0;

  const handleAdd = (e) => {
    e?.stopPropagation();
    if (!inStock) return;
    const ok = onAddToBag({ product, size, color, image: activeImage });
    if (ok !== false) {
      setAdded(true);
      setTimeout(() => setAdded(false), 1200);
    }
  };

  return (
    <article
      id={`product-${product.id}`}
      className={`group bg-charcoal border rounded-2xl overflow-hidden flex flex-col transition-all duration-500 ${
        highlighted
          ? 'border-stone ring-2 ring-stone/60 shadow-monolith scale-[1.01]'
          : 'border-slateBorder hover:border-stone/45'
      }`}
    >
      {/* Studio Image Slot — Uniform rounded corners, clean edge-to-edge fill */}
      <div className="relative aspect-[3/4] w-full rounded-t-2xl overflow-hidden bg-obsidian">
        <img
          src={activeImage}
          alt={`${product.title} — ${color}`}
          className="w-full h-full object-cover object-center rounded-[inherit] group-hover:scale-[1.04] transition-all duration-500"
        />
        {/* Soft bottom vignette so glass panel reads cleanly without blocking silhouette */}
        <div className="hidden md:block pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/55 via-black/15 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />

        {/* Top Bar: Discount badge (left) + Izbranniy / Bookmark (right) */}
        <div className="absolute top-2 left-2 right-2 sm:top-3 sm:left-3 sm:right-3 z-10 flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1">
            {discount > 0 && (
              <span className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full bg-stone text-obsidian text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.08em] tabular-nums">
                {t(lang, 'saleBadge', { n: discount })}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleWishlist?.(product.id);
            }}
            aria-label={wishlisted ? 'Remove from favorites' : 'Save to favorites'}
            title={wishlisted ? (lang === 'ru' ? 'В избранном' : 'Sevimlilarda') : (lang === 'ru' ? 'В избранное' : 'Sevimlilarga')}
            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full backdrop-blur border flex items-center justify-center transition-all shrink-0 ${
              wishlisted
                ? 'bg-stone text-obsidian border-stone scale-105'
                : 'bg-obsidian/75 text-offwhite/85 border-slateBorder hover:border-stone/60 hover:text-stone'
            }`}
          >
            <Bookmark
              className="w-3.5 h-3.5 sm:w-4 sm:h-4"
              fill={wishlisted ? 'currentColor' : 'none'}
            />
          </button>
        </div>

        {/* Terrapro-style Light Gradient Hover Panel (Desktop md+ hover only) */}
        <div
          className="hidden md:flex flex-col gap-2 absolute inset-x-0 bottom-0 z-20 px-3 pt-10 pb-3 translate-y-2 opacity-0 pointer-events-none group-hover:translate-y-0 group-hover:opacity-100 group-hover:pointer-events-auto transition-all duration-300 ease-out"
          style={{
            background:
              'linear-gradient(to top, rgba(0, 0, 0, 0.58) 0%, rgba(0, 0, 0, 0.22) 55%, transparent 100%)',
            backdropFilter: 'blur(2px)',
            WebkitBackdropFilter: 'blur(2px)',
          }}
        >
          <div className="flex items-center justify-between gap-2 px-0.5">
            <span className="text-[10px] font-medium uppercase tracking-[0.16em] text-white/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
              {t(lang, 'selectSize')}
            </span>
            <span className="text-[10px] font-medium text-stone tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
              {inStock ? `${product.stock} ${lang === 'ru' ? 'шт.' : 'dona'}` : t(lang, 'outOfStock')}
            </span>
          </div>

          <div className="flex items-center gap-1 flex-wrap">
            {sizes.slice(0, 5).map((sz) => {
              const active = size === sz;
              return (
                <button
                  key={sz}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSize(sz);
                  }}
                  className={`flex-1 min-w-[32px] h-7 px-1.5 rounded-lg text-[11px] font-semibold border transition-all ${
                    active
                      ? 'bg-offwhite text-obsidian border-offwhite shadow-sm'
                      : 'bg-black/35 text-white border-white/30 hover:bg-black/55 hover:border-stone/80'
                  }`}
                >
                  {sz}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={!inStock}
            onClick={handleAdd}
            className="w-full min-h-[40px] px-3 rounded-lg bg-stone/95 text-obsidian text-[11px] font-bold uppercase tracking-[0.12em] flex items-center justify-center gap-1.5 hover:bg-offwhite active:scale-[0.99] transition-all shadow-sm disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {added ? (
              <>
                <Check className="w-4 h-4 shrink-0" />
                <span>{t(lang, 'addedToBag')}</span>
              </>
            ) : (
              <>
                <ShoppingBag className="w-4 h-4 shrink-0" />
                <span>{inStock ? t(lang, 'addToBag') : t(lang, 'outOfStock')}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Product Info (Clean default view on desktop; compact + interactive on mobile) */}
      <div className="p-2.5 sm:p-4 flex-1 flex flex-col gap-2">
        <div>
          <div className="flex items-center justify-between gap-2 mb-0.5">
            <p className="text-[9px] sm:text-[10px] uppercase tracking-[0.16em] text-stone/85 truncate">
              {categoryLabel(product.category, lang)}
            </p>
            <span className="hidden md:inline text-[10px] text-mist/45 tabular-nums shrink-0">
              {inStock ? `${product.stock} ${lang === 'ru' ? 'шт.' : 'dona'}` : t(lang, 'outOfStock')}
            </span>
          </div>
          <h3 className="font-serif text-[15px] sm:text-xl text-offwhite leading-snug line-clamp-2 min-h-[2.2em] sm:min-h-0">
            {product.title}
          </h3>
        </div>

        {/* Prices */}
        <div className="flex flex-col sm:flex-row sm:items-baseline gap-0.5 sm:gap-2.5">
          <span className="text-sm sm:text-base font-semibold text-offwhite tabular-nums leading-tight">
            {formatUZS(product.price_uzs, lang)}
          </span>
          {product.compare_price_uzs &&
            Number(product.compare_price_uzs) > Number(product.price_uzs) && (
              <span className="text-[10px] sm:text-xs text-mist/40 line-through tabular-nums leading-tight">
                {formatUZS(product.compare_price_uzs, lang)}
              </span>
            )}
        </div>

        {/* Color swatches (clean on both desktop & mobile) */}
        {Array.isArray(product.colors) && product.colors.length > 0 && (
          <div className="flex items-center gap-1.5 pt-0.5">
            {product.colors.slice(0, 4).map((c) => (
              <button
                key={c.name}
                type="button"
                title={c.name}
                onClick={() => setColor(c.name)}
                className={`w-5 h-5 rounded-full border transition-all flex items-center justify-center shrink-0 ${
                  color === c.name ? 'border-stone scale-110' : 'border-slateBorder'
                }`}
              >
                <span
                  className="w-3.5 h-3.5 rounded-full"
                  style={{ backgroundColor: c.hex }}
                />
              </button>
            ))}
          </div>
        )}

        {/* Mobile-ONLY always-visible size pills & full-height add button */}
        <div className="md:hidden flex flex-col gap-2 pt-1 mt-auto">
          <div className="flex items-center gap-1 flex-wrap">
            {sizes.slice(0, 5).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setSize(sz)}
                className={`min-w-[28px] h-7 px-1.5 rounded-md text-[10px] font-semibold border transition-colors ${
                  size === sz
                    ? 'bg-offwhite text-obsidian border-offwhite'
                    : 'bg-obsidian/70 text-mist/75 border-slateBorder'
                }`}
              >
                {sz}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={!inStock}
            onClick={handleAdd}
            className="min-h-[44px] px-2.5 w-full rounded-xl bg-stone text-obsidian text-[10px] font-bold uppercase tracking-[0.08em] flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {added ? (
              <>
                <Check className="w-4 h-4 shrink-0" />
                <span className="truncate">{t(lang, 'addedToBag')}</span>
              </>
            ) : (
              <>
                <ShoppingBag className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {inStock ? t(lang, 'addToBag') : t(lang, 'outOfStock')}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}
