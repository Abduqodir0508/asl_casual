/**
 * Format an integer amount into UZS display string: "1 050 000 so'm"
 */
export function formatUZS(value, lang = 'uz') {
  const num = Number(value);
  if (!Number.isFinite(num)) return lang === 'ru' ? '0 сум' : "0 so'm";
  const rounded = Math.round(num);
  const formatted = rounded
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return lang === 'ru' ? `${formatted} сум` : `${formatted} so'm`;
}

/**
 * Calculate discount percentage between compare_price_uzs and price_uzs.
 */
export function calcDiscountPercent(price, comparePrice) {
  const p = Number(price);
  const cp = Number(comparePrice);
  if (!Number.isFinite(p) || !Number.isFinite(cp) || cp <= p || cp <= 0) {
    return 0;
  }
  return Math.round(((cp - p) / cp) * 100);
}

/**
 * Create a clean URL-safe slug from a title.
 */
export function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\u0400-\u04FF\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '') || `item-${Date.now()}`;
}

export const ORDER_STATUSES = ['new', 'confirmed', 'shipped', 'delivered', 'cancelled'];

export const BRAND = {
  name: 'ASL CASUAL',
  handle: 'asl_casual',
  phone: '+998 (94) 889-44-02',
  phoneRaw: '+998948894402',
  telegramUrl: 'https://t.me/aslcasual_bot',
  instagramUrl: 'https://instagram.com/asl_casual',
};

export const CATEGORIES = [
  { id: 'all', uz: 'Barchasi', ru: 'Все модели' },
  { id: 'kurtka', uz: 'Klassik kurtka', ru: 'Классическая куртка' },
  { id: 'wool', uz: 'Jun kurtka', ru: 'Шерстяная куртка' },
  { id: 'coat', uz: 'Palto & Trench', ru: 'Пальто и тренч' },
  { id: 'bomber', uz: 'Bomber', ru: 'Бомбер' },
];

export function categoryLabel(slug, lang = 'uz') {
  const key = String(slug || '').toLowerCase().trim();
  const match = CATEGORIES.find((c) => c.id === key);
  if (match) return lang === 'ru' ? match.ru : match.uz;
  return String(slug || '');
}
