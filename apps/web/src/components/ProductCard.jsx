'use client';

import { useState } from 'react';
import { ShoppingBag, Check } from 'lucide-react';
import { formatUZS, calcDiscountPercent, t } from '@asl/shared';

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
    const added = onAddToBag({ product, size, color });
    if (added !== false) {
      setAdded(true);
      setTimeout(() => setAdded(false), 1200);
    }
  };

  return (
    <article className="group bg-charcoal border border-slateBorder rounded-2xl overflow-hidden flex flex-col hover:border-stone/45 transition-all duration-300">
      {/* Studio Image Slot */}
      <div className="relative aspect-[3/4] apparel-cutout-frame overflow-hidden p-2 pt-8 pb-3">
        <img
          src={product.images?.[0] || '/products/asl-wool-stone.jpg'}
          alt={product.title}
          className="w-full h-full object-contain object-center apparel-cutout-shadow group-hover:scale-[1.05] transition-transform duration-700"
        />
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          {discount > 0 ? (
            <span className="px-2.5 py-1 rounded-full bg-stone text-obsidian text-[10px] font-bold uppercase tracking-[0.12em] tabular-nums">
              {t(lang, 'saleBadge', { n: discount })}
            </span>
          ) : (
            <span />
          )}
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] backdrop-blur border tabular-nums ${
              inStock
                ? 'bg-obsidian/75 border-slateBorder text-mist/85'
                : 'bg-obsidian/90 border-red-900/50 text-red-300'
            }`}
          >
            {inStock
              ? product.stock <= 10
                ? t(lang, 'onlyLeft', { n: product.stock })
                : `${product.stock} ${t(lang, 'inStock')}`
              : t(lang, 'outOfStock')}
          </span>
        </div>
      </div>

      {/* Details */}
      <div className="p-4 flex-1 flex flex-col gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-[0.2em] text-stone/85 mb-1">
            {product.category}
          </p>
          <h3 className="font-serif text-xl text-offwhite leading-snug line-clamp-1">
            {product.title}
          </h3>
        </div>

        {/* Prices */}
        <div className="flex items-baseline gap-2.5">
          <span className="text-base font-semibold text-offwhite tabular-nums">
            {formatUZS(product.price_uzs, lang)}
          </span>
          {product.compare_price_uzs &&
            Number(product.compare_price_uzs) > Number(product.price_uzs) && (
              <span className="text-xs text-mist/40 line-through tabular-nums">
                {formatUZS(product.compare_price_uzs, lang)}
              </span>
            )}
        </div>

        {/* Swatches + Sizes */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1.5">
            {(product.colors || []).slice(0, 3).map((c) => (
              <button
                key={c.name}
                type="button"
                title={c.name}
                onClick={() => setColor(c.name)}
                className={`w-5 h-5 rounded-full border transition-all flex items-center justify-center ${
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

          <div className="flex items-center gap-1">
            {(product.sizes || ['M', 'L', 'XL']).slice(0, 5).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setSize(sz)}
                className={`px-1.5 py-0.5 rounded text-[10px] font-medium border transition-colors ${
                  size === sz
                    ? 'bg-offwhite text-obsidian border-offwhite'
                    : 'bg-obsidian/60 text-mist/65 border-slateBorder hover:border-mist/40'
                }`}
              >
                {sz}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          disabled={!inStock}
          onClick={handleAdd}
          className="mt-auto h-10 w-full rounded-xl bg-obsidian border border-slateBorder text-offwhite text-[11px] font-semibold uppercase tracking-[0.16em] flex items-center justify-center gap-2 hover:bg-stone hover:text-obsidian hover:border-stone transition-all disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {added ? (
            <>
              <Check className="w-3.5 h-3.5" />
              {t(lang, 'addedToBag')}
            </>
          ) : (
            <>
              <ShoppingBag className="w-3.5 h-3.5" />
              {inStock ? t(lang, 'addToBag') : t(lang, 'outOfStock')}
            </>
          )}
        </button>
      </div>
    </article>
  );
}
