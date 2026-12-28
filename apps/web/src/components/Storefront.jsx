'use client';

import { useState, useMemo, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { ShoppingBag, Search, Phone, User, LogOut, Bookmark } from 'lucide-react';
import { BRAND, resolveColorImage, t } from '@asl/shared';
import { ACMonogram } from './ACMonogram';
import { ThemeToggle } from './ThemeToggle';
import { OuterwearCarousel } from './OuterwearCarousel';
import { ProductCard } from './ProductCard';
import { BagDrawer } from './BagDrawer';
import { MobileBottomNav } from './MobileBottomNav';
import { useRealtimeProducts } from '@/hooks/useRealtimeProducts';
import { useWishlist } from '@/hooks/useWishlist';
import { useTelegram } from './TelegramProvider';
import { useAuth } from './AuthProvider';

const BAG_STORAGE_KEY = 'asl_casual_bag_v1';

export function Storefront({ initialProducts = [], initialCategories = [] }) {
  const { products, categories, loading } = useRealtimeProducts(
    initialProducts,
    initialCategories
  );
  const { isMiniApp, haptic } = useTelegram();
  const { user, isAuthenticated, openAuthModal, logout } = useAuth();
  const { wishlistIds, wishlistCount, toggleWishlist, isWishlisted } = useWishlist();

  const [lang, setLang] = useState('uz');
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('default');
  const [mobileTab, setMobileTab] = useState('home');
  const [bagOpen, setBagOpen] = useState(false);
  const [bag, setBag] = useState([]);
  const [highlightedId, setHighlightedId] = useState(null);
  const [headerHidden, setHeaderHidden] = useState(false);

  // Mobile-ONLY auto-hide sticky header on scroll (desktop stays fixed via md:translate-y-0)
  useEffect(() => {
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (y < 40) {
        setHeaderHidden(false);
      } else if (y > lastY + 8 && y > 64) {
        setHeaderHidden(true);
      } else if (y < lastY - 6) {
        setHeaderHidden(false);
      }
      lastY = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(BAG_STORAGE_KEY);
      if (saved) setBag(JSON.parse(saved));
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(BAG_STORAGE_KEY, JSON.stringify(bag));
    } catch {
      // Ignore storage errors
    }
  }, [bag]);

  const bagCount = bag.reduce((sum, i) => sum + i.qty, 0);

  const featuredProducts = useMemo(() => {
    const feat = products.filter((p) => p.is_featured);
    return feat.length >= 2 ? feat : products;
  }, [products]);

  const filterChips = useMemo(() => {
    const allChip = {
      slug: 'all',
      name: lang === 'ru' ? 'Все модели' : 'Barchasi',
    };
    const savedChip = {
      slug: '__saved__',
      name:
        lang === 'ru'
          ? `Избранное${wishlistCount > 0 ? ` (${wishlistCount})` : ''}`
          : `Sevimlilar${wishlistCount > 0 ? ` (${wishlistCount})` : ''}`,
      isSaved: true,
    };
    const dynamic = (categories || []).map((c) => ({
      slug: c.slug || c.id,
      name: lang === 'ru' ? c.name_ru || c.name : c.name,
    }));
    return [allChip, savedChip, ...dynamic];
  }, [categories, lang, wishlistCount]);

  const filteredProducts = useMemo(() => {
    const list = products.filter((p) => {
      if (category === '__saved__') {
        if (!wishlistIds.includes(p.id)) return false;
      } else if (category !== 'all' && p.category !== category) {
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          p.title.toLowerCase().includes(q) ||
          (p.description || '').toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
    if (sortBy === 'price_asc') {
      return [...list].sort((a, b) => Number(a.price_uzs) - Number(b.price_uzs));
    }
    if (sortBy === 'price_desc') {
      return [...list].sort((a, b) => Number(b.price_uzs) - Number(a.price_uzs));
    }
    return list;
  }, [products, category, search, sortBy, wishlistIds]);

  const commitToBag = useCallback(
    ({ product, size, color, image }) => {
      haptic('light');
      const resolvedImage = image || resolveColorImage(product, color);
      const key = `${product.id}__${size}__${color}`;
      setBag((prev) => {
        const existing = prev.find((i) => i.key === key);
        if (existing) {
          return prev.map((i) =>
            i.key === key ? { ...i, qty: i.qty + 1, image: resolvedImage } : i
          );
        }
        return [...prev, { key, product, size, color, image: resolvedImage, qty: 1 }];
      });
    },
    [haptic]
  );

  // Auth Gate: require Login / Register before adding to bag
  const handleAddToBag = useCallback(
    (payload) => {
      if (!isAuthenticated) {
        openAuthModal(() => {
          commitToBag(payload);
        });
        return false;
      }
      commitToBag(payload);
      return true;
    },
    [isAuthenticated, openAuthModal, commitToBag]
  );

  const handleQuickOrder = useCallback(
    (payload) => {
      if (!isAuthenticated) {
        openAuthModal(() => {
          commitToBag(payload);
          setBagOpen(true);
        });
        return;
      }
      commitToBag(payload);
      setBagOpen(true);
    },
    [isAuthenticated, openAuthModal, commitToBag]
  );

  const handleUpdateQty = (key, qty) => {
    if (qty <= 0) {
      setBag((prev) => prev.filter((i) => i.key !== key));
      return;
    }
    setBag((prev) => prev.map((i) => (i.key === key ? { ...i, qty } : i)));
  };

  const handleRemoveItem = (key) => {
    setBag((prev) => prev.filter((i) => i.key !== key));
  };

  const handleSelectShowcaseProduct = useCallback((product) => {
    setCategory('all');
    setSearch('');
    setHighlightedId(product?.id || null);

    setTimeout(() => {
      const targetEl =
        (product?.id && document.getElementById(`product-${product.id}`)) ||
        document.getElementById('collection');
      targetEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);

    setTimeout(() => {
      setHighlightedId((prev) => (prev === product?.id ? null : prev));
    }, 2400);
  }, []);

  return (
    <div className="min-h-screen flex flex-col pb-20 md:pb-0">
      {/* Sticky Minimal Luxury Header — auto-hides on mobile scroll down, always visible on desktop */}
      <header
        className={`sticky top-0 z-40 bg-obsidian/88 backdrop-blur-xl border-b border-slateBorder/80 transition-transform duration-300 ease-out md:translate-y-0 ${
          headerHidden ? '-translate-y-full' : 'translate-y-0'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-3 group shrink-0">
            <ACMonogram size={38} />
            <div className="leading-none">
              <p className="font-serif text-lg sm:text-xl tracking-[0.14em] text-offwhite">
                {BRAND.name}
              </p>
              <p className="hidden sm:block text-[9px] uppercase tracking-[0.26em] text-stone/85 mt-0.5">
                {isMiniApp ? 'TELEGRAM MINI APP' : t(lang, 'brandTagline')}
              </p>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-[11px] uppercase tracking-[0.2em] text-mist/70">
            <a href="#showcase" className="hover:text-offwhite transition-colors">
              {t(lang, 'navLookbook')}
            </a>
            <a href="#collection" className="hover:text-offwhite transition-colors">
              {t(lang, 'navCollection')}
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Dark / Cream Light Mode Toggle */}
            <ThemeToggle />

            {/* UZ / RU Language Toggle */}
            <div className="inline-flex p-0.5 rounded-full bg-charcoal border border-slateBorder">
              {['uz', 'ru'].map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase tracking-[0.14em] transition-colors ${
                    lang === code
                      ? 'bg-offwhite text-obsidian'
                      : 'text-mist/60 hover:text-offwhite'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>

            {/* Account Button (Desktop links to /profile) */}
            {isAuthenticated ? (
              <div className="hidden md:flex items-center gap-1.5 h-9 pl-3 pr-1.5 rounded-full bg-charcoal border border-slateBorder">
                <Link
                  href="/profile"
                  className="text-[11px] text-offwhite hover:text-stone max-w-[100px] truncate transition-colors"
                >
                  {user.name}
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  title="Logout"
                  className="w-6 h-6 rounded-full flex items-center justify-center text-mist/55 hover:text-red-300 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal()}
                className="hidden md:flex h-9 px-3 rounded-full bg-charcoal border border-slateBorder items-center gap-1.5 text-mist hover:text-offwhite hover:border-stone/50 transition-colors"
                aria-label="Sign in"
              >
                <User className="w-3.5 h-3.5 text-stone" />
                <span className="text-[11px] uppercase tracking-[0.12em]">
                  Kirish
                </span>
              </button>
            )}

            {/* Bag Trigger (Desktop only — mobile uses bottom nav Korzina to avoid duplicate button) */}
            <button
              type="button"
              onClick={() => setBagOpen(true)}
              className="hidden md:flex relative h-9 px-3.5 rounded-full bg-charcoal border border-slateBorder items-center gap-2 text-offwhite hover:border-stone/60 transition-colors"
              aria-label={t(lang, 'bag')}
            >
              <ShoppingBag className="w-4 h-4 text-stone" />
              <span className="text-[11px] uppercase tracking-[0.16em]">
                {t(lang, 'bag')}
              </span>
              {bagCount > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-stone text-obsidian text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {bagCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Editorial Hero Entrance */}
        <section className="max-w-5xl mx-auto px-4 pt-8 sm:pt-12 pb-2 text-center">
          <p className="inline-flex items-center gap-2 text-[10px] sm:text-[11px] uppercase tracking-[0.28em] text-stone mb-3">
            <span className="w-6 h-px bg-stone/50" />
            {t(lang, 'heroEyebrow')}
            <span className="w-6 h-px bg-stone/50" />
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl md:text-6xl text-offwhite leading-[1.06] tracking-tight max-w-3xl mx-auto">
            {t(lang, 'heroTitle')}
          </h1>
          <p className="text-xs sm:text-sm text-mist/65 max-w-lg mx-auto mt-3">
            {t(lang, 'heroSubtitle')}
          </p>
        </section>

        {/* Signature Horizontal 3D-Perspective Outerwear Carousel (Pure Showcase) */}
        <OuterwearCarousel
          products={featuredProducts}
          lang={lang}
          loading={loading}
          onSelectProduct={handleSelectShowcaseProduct}
        />

        {/* Full Collection Grid */}
        <section
          id="collection"
          className="max-w-7xl mx-auto px-4 sm:px-6 py-14 border-t border-slateBorder/70"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
            <div>
              <p className="text-[10px] uppercase tracking-[0.26em] text-stone mb-2">
                {BRAND.name} • {BRAND.handle}
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl text-offwhite">
                {t(lang, 'catalogTitle')}
              </h2>
              <p className="text-xs sm:text-sm text-mist/55 mt-1 max-w-md">
                {t(lang, 'catalogSubtitle')}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full md:w-auto">
              <div className="relative w-full md:w-64">
                <Search className="w-4 h-4 text-mist/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="catalog-search-input"
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t(lang, 'searchPlaceholder')}
                  className="w-full h-11 pl-10 pr-4 rounded-xl bg-charcoal border border-slateBorder text-sm text-offwhite placeholder:text-mist/35 focus:outline-none focus:border-stone"
                />
              </div>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                aria-label="Sort"
                className="h-11 px-3 rounded-xl bg-charcoal border border-slateBorder text-xs text-offwhite focus:outline-none focus:border-stone"
              >
                <option value="default">{lang === 'ru' ? 'По умолчанию' : 'Saralash'}</option>
                <option value="price_asc">{lang === 'ru' ? 'Сначала дешевле' : 'Arzondan qimmatga'}</option>
                <option value="price_desc">{lang === 'ru' ? 'Сначала дороже' : 'Qimmatdan arzonga'}</option>
              </select>
            </div>
          </div>

          {/* Dynamic Category Filter Chips */}
          <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-7 no-scrollbar">
            {filterChips.map((cat) => {
              const active = category === cat.slug;
              return (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() => setCategory(cat.slug)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium whitespace-nowrap border transition-all ${
                    active
                      ? 'bg-stone text-obsidian border-stone'
                      : 'bg-charcoal text-mist/75 border-slateBorder hover:border-mist/40 hover:text-offwhite'
                  }`}
                >
                  {cat.isSaved && (
                    <Bookmark
                      className="w-3.5 h-3.5"
                      fill={active || wishlistCount > 0 ? 'currentColor' : 'none'}
                    />
                  )}
                  {cat.name}
                </button>
              );
            })}
          </div>

          {loading ? (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-6">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-[340px] sm:h-[460px] rounded-2xl skeleton-lux border border-slateBorder" />
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="py-20 text-center bg-charcoal/50 border border-slateBorder rounded-2xl">
              <p className="text-sm text-mist/60">{t(lang, 'noProducts')}</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-6">
              {filteredProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  lang={lang}
                  onAddToBag={handleAddToBag}
                  wishlisted={isWishlisted(product.id)}
                  onToggleWishlist={toggleWishlist}
                  highlighted={highlightedId === product.id}
                />
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Editorial Footer with Legal, Oferta, Requisites & Copyright */}
      <footer className="border-t border-slateBorder bg-charcoal/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-3">
              <ACMonogram size={36} />
              <div>
                <p className="font-serif text-lg tracking-[0.12em] text-offwhite">
                  {BRAND.name}
                </p>
                <p className="text-[11px] text-mist/55">{t(lang, 'footerNote')}</p>
              </div>
            </div>

            <div className="flex items-center gap-5 flex-wrap justify-center">
              <a
                href={`tel:${BRAND.phoneRaw}`}
                className="inline-flex items-center gap-2 text-xs text-offwhite hover:text-stone transition-colors tabular-nums"
              >
                <Phone className="w-3.5 h-3.5 text-stone" />
                {BRAND.phone}
              </a>
              <a
                href={BRAND.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-mist/65 hover:text-offwhite transition-colors"
              >
                @{BRAND.handle}
              </a>
              <a
                href={BRAND.telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-mist/65 hover:text-offwhite transition-colors"
              >
                Telegram
              </a>
            </div>
          </div>

          {/* Requisites, Legal Links & Copyright */}
          <div className="pt-5 border-t border-slateBorder/60 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-mist/45 text-center sm:text-left">
            <p>
              © 2026 {BRAND.name}. Barcha huquqlar himoyalangan. Toshkent, O‘zbekiston.
            </p>
            <div className="flex items-center gap-4 flex-wrap justify-center">
              <Link href="/privacy-policy" className="hover:text-stone transition-colors">
                Maxfiylik siyosati
              </Link>
              <Link href="/privacy-policy#oferta" className="hover:text-stone transition-colors">
                Ommaviy oferta
              </Link>
              <Link href="/privacy-policy#rekvizitlar" className="hover:text-stone transition-colors">
                Rekvizitlar
              </Link>
            </div>
          </div>
        </div>
      </footer>

      <BagDrawer
        open={bagOpen}
        onClose={() => setBagOpen(false)}
        items={bag}
        lang={lang}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearBag={() => setBag([])}
      />

      {/* Mobile-Only Fixed Bottom Navigation Bar (hidden on md+ and when cart drawer is open) */}
      {!bagOpen && (
        <MobileBottomNav
          activeTab={mobileTab}
          bagCount={bagCount}
          onSelectHome={() => {
            setMobileTab('home');
            setBagOpen(false);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onSelectCatalog={() => {
            setMobileTab('catalog');
            setBagOpen(false);
            const el = document.getElementById('collection');
            el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          onOpenBag={() => {
            setMobileTab('bag');
            setBagOpen(true);
          }}
        />
      )}
    </div>
  );
}
