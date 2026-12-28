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
  const sizes =
    Array.isArray(product.sizes) && product.sizes.length > 0
      ? product.sizes
      : ['S', 'M', 'L', 'XL'];
  const defaultColor = product.colors?.[0]?.name || 'Classic';
  const [size, setSize] = useState(sizes.includes('L') ? 'L' : sizes[0]);
  const [added, setAdded] = useState(false);

  const activeImage = resolveColorImage(product, defaultColor);
  const discount = calcDiscountPercent(product.price_uzs, product.compare_price_uzs);
  const inStock = Number(product.stock) > 0;

  const handleAdd = (e) => {
    e?.stopPropagation();
    if (!inStock) return;
    const ok = onAddToBag({ product, size, color: defaultColor, image: activeImage });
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
      {/* Studio Image Container — Cream in Light mode, Obsidian in Dark mode */}
      <div className="relative aspect-[3/4] w-full rounded-t-2xl overflow-hidden bg-[#EDE4D6] dark:bg-[#0B0C0E] border-b border-slateBorder">
        <img
          src={activeImage}
          alt={product.title}
          className="w-full h-full object-cover object-center rounded-[inherit] group-hover:scale-[1.04] transition-transform duration-500"
        />

        {/* Top Bar: Discount badge (left) + Izbranniy / Bookmark (right) */}
        <div className="absolute top-2 left-2 right-2 sm:top-3 sm:left-3 sm:right-3 z-10 flex items-center justify-between gap-1.5">
          {discount > 0 ? (
            <span className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full bg-stone text-[#141312] text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.08em] tabular-nums shadow-sm">
              {t(lang, 'saleBadge', { n: discount })}
            </span>
          ) : (
            <span />
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleWishlist?.(product.id);
            }}
            aria-label={wishlisted ? 'Remove from favorites' : 'Save to favorites'}
            title={
              wishlisted
                ? lang === 'ru'
                  ? 'В избранном'
                  : 'Sevimlilarda'
                : lang === 'ru'
                ? 'В избранное'
                : 'Sevimlilarga'
            }
            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full backdrop-blur-md border flex items-center justify-center transition-all shrink-0 shadow-sm ${
              wishlisted
                ? 'bg-[#C5A059] text-[#141312] border-[#C5A059] scale-105'
                : 'bg-[#FAF6F0]/90 text-[#141312] border-[#DDD2C2] hover:bg-[#FAF6F0] hover:border-[#C5A059] hover:text-[#A8843E] dark:bg-[#16181D]/90 dark:text-[#F4F5F6] dark:border-[#262930] dark:hover:border-[#C8B9A6] dark:hover:text-[#C8B9A6]'
            }`}
          >
            <Bookmark
              className="w-3.5 h-3.5 sm:w-4 sm:h-4"
              fill={wishlisted ? 'currentColor' : 'none'}
            />
          </button>
        </div>
      </div>

      {/* Clean Uniform Card Body (Desktop & Mobile) */}
      <div className="p-2.5 sm:p-4 flex-1 flex flex-col gap-2 sm:gap-3">
        <div>
          <p className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-[0.16em] text-[#A8843E] dark:text-[#C8B9A6] mb-0.5 truncate">
            {categoryLabel(product.category, lang)}
          </p>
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
              <span className="text-[10px] sm:text-xs text-meta line-through tabular-nums leading-tight">
                {formatUZS(product.compare_price_uzs, lang)}
              </span>
            )}
        </div>

        {/* Always-Visible Size Selector + Add to Bag Button (below price) */}
        <div className="flex flex-col gap-2 sm:gap-2.5 pt-0.5 mt-auto">
          <div className="flex items-center gap-1 sm:gap-1.5 flex-wrap">
            {sizes.slice(0, 5).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setSize(sz)}
                className={`min-w-[28px] sm:min-w-[36px] h-7 sm:h-8 px-1.5 sm:px-2 rounded-md sm:rounded-lg text-[10px] sm:text-[11px] font-semibold border transition-colors ${
                  size === sz
                    ? 'bg-ctaBg text-ctaText border-ctaBg'
                    : 'bg-charcoal text-mist border-slateBorder hover:border-stone hover:text-offwhite'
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
            className="min-h-[44px] px-3 w-full rounded-xl bg-ctaBg text-ctaText border border-ctaBg hover:border-stone text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.08em] sm:tracking-[0.12em] flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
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
