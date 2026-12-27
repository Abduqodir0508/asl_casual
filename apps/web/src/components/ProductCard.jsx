'use client';

import { useState } from 'react';
import { ShoppingBag, Check } from 'lucide-react';
import { formatUZS, calcDiscountPercent, categoryLabel, t } from '@asl/shared';

export function ProductCard({ product, lang = 'uz', onAddToBag }) {
  const [size, setSize] = useState(
    Array.isArray(product.sizes) && product.sizes.includes('L')
      ? 'L'
      : product.sizes?.[0] || 'L'
  );
  const [color, setColor] = useState(product.colors?.[0]?.name || 'Classic');
  const [added, setAdded] = useState(false);

  const discount = calcDiscountPercent(product.price_uzs, product.compare_price_uzs);
  const inStock = Number(product.stock) > 0;

  const handleAdd = () => {
    if (!inStock) return;
    const ok = onAddToBag({ product, size, color });
    if (ok !== false) {
      setAdded(true);
      setTimeout(() => setAdded(false), 1200);
    }
  };

  return (
    <article className="group bg-charcoal border border-slateBorder rounded-2xl overflow-hidden flex flex-col hover:border-stone/45 transition-all duration-300">
      {/* Studio Image Slot */}
      <div className="relative aspect-[3/4] apparel-cutout-frame overflow-hidden p-1.5 sm:p-2 pt-7 sm:pt-8 pb-2 sm:pb-3">
        <img
          src={product.images?.[0] || '/products/asl-wool-stone.jpg'}
          alt={product.title}
          className="w-full h-full object-contain object-center apparel-cutout-shadow group-hover:scale-[1.05] transition-transform duration-700"
        />
        <div className="absolute top-2 left-2 right-2 sm:top-3 sm:left-3 sm:right-3 flex items-center justify-between gap-1">
          {discount > 0 ? (
            <span className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full bg-stone text-obsidian text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.08em] tabular-nums">
              {t(lang, 'saleBadge', { n: discount })}
            </span>
          ) : (
            <span />
          )}
          <span
            className={`px-1.5 py-0.5 sm:px-2 rounded-full text-[9px] sm:text-[10px] backdrop-blur border tabular-nums truncate max-w-[62%] ${
              inStock
                ? 'bg-obsidian/80 border-slateBorder text-mist/85'
                : 'bg-obsidian/90 border-red-900/50 text-red-300'
            }`}
          >
            {inStock
              ? `${product.stock} ${lang === 'ru' ? 'шт' : 'dona'}`
              : t(lang, 'outOfStock')}
          </span>
        </div>
      </div>

      {/* Details — Compact Uzum-style on mobile, spacious editorial on desktop */}
      <div className="p-2.5 sm:p-4 flex-1 flex flex-col gap-2 sm:gap-3">
        <div>
          <p className="text-[9px] sm:text-[10px] uppercase tracking-[0.16em] text-stone/85 mb-0.5 truncate">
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
              <span className="text-[10px] sm:text-xs text-mist/40 line-through tabular-nums leading-tight">
                {formatUZS(product.compare_price_uzs, lang)}
              </span>
            )}
        </div>

        {/* Swatches + Size Pills (wrap cleanly, zero overflow/clipping) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5">
          {Array.isArray(product.colors) && product.colors.length > 0 && (
            <div className="flex items-center gap-1.5">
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

          <div className="flex items-center gap-1 flex-wrap">
            {(product.sizes || ['M', 'L', 'XL']).slice(0, 5).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setSize(sz)}
                className={`min-w-[26px] h-6 px-1.5 rounded-md text-[10px] font-medium border transition-colors ${
                  size === sz
                    ? 'bg-offwhite text-obsidian border-offwhite'
                    : 'bg-obsidian/70 text-mist/70 border-slateBorder hover:border-mist/40'
                }`}
              >
                {sz}
              </button>
            ))}
          </div>
        </div>

        {/* Solid full-height add-to-cart button (never squished) */}
        <button
          type="button"
          disabled={!inStock}
          onClick={handleAdd}
          className="mt-auto min-h-[44px] px-2.5 w-full rounded-xl bg-stone text-obsidian text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.1em] sm:tracking-[0.14em] flex items-center justify-center gap-1.5 hover:bg-offwhite active:scale-[0.99] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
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
    </article>
  );
}
