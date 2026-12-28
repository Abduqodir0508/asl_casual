import { slugify, ORDER_STATUSES } from './format.js';

export function normalizeColors(colors) {
  if (!Array.isArray(colors)) return [];
  return colors
    .map((c) => {
      if (typeof c === 'string') {
        const trimmed = c.trim();
        if (!trimmed) return null;
        // Support "Name:#hex" syntax from bot or quick forms
        const [name, hex] = trimmed.split(':').map((s) => s.trim());
        return {
          name: name || 'Classic',
          hex: hex && /^#[0-9a-fA-F]{3,8}$/.test(hex) ? hex : guessHex(name),
        };
      }
      if (c && typeof c === 'object') {
        return {
          name: String(c.name || 'Classic').trim(),
          hex: /^#[0-9a-fA-F]{3,8}$/.test(c.hex || '') ? c.hex : guessHex(c.name),
        };
      }
      return null;
    })
    .filter(Boolean);
}

function guessHex(name = '') {
  const n = String(name).toLowerCase();
  if (n.includes('black') || n.includes('obsidian') || n.includes('qora') || n.includes('черн')) return '#111317';
  if (n.includes('stone') || n.includes('beige') || n.includes('sand') || n.includes('qum') || n.includes('беж')) return '#B7A793';
  if (n.includes('white') || n.includes('ivory') || n.includes('oq') || n.includes('бел')) return '#EAECEF';
  if (n.includes('navy') || n.includes('ko‘k') || n.includes('темно-син')) return '#1E2A3A';
  if (n.includes('olive') || n.includes('khaki') || n.includes('хаки')) return '#4A4E43';
  if (n.includes('brown') || n.includes('coffee') || n.includes('корич')) return '#4A3B32';
  if (n.includes('silver') || n.includes('mist') || n.includes('kulrang')) return '#8C929C';
  return '#3A3E46';
}

export function validateProductInput(input, { partial = false } = {}) {
  const errors = [];
  const data = {};

  if (!partial || input.title !== undefined) {
    const title = String(input.title || '').trim();
    if (!title || title.length < 2) errors.push('Title is required (min 2 chars)');
    else data.title = title;
  }

  if (!partial || input.slug !== undefined) {
    const baseSlug = input.slug ? String(input.slug).trim() : data.title;
    if (baseSlug) data.slug = slugify(baseSlug);
  }

  if (!partial || input.category !== undefined) {
    data.category = String(input.category || 'kurtka').trim().toLowerCase();
  }

  if (!partial || input.description !== undefined) {
    data.description = String(input.description || '').trim();
  }

  if (!partial || input.price_uzs !== undefined) {
    const price = Number(input.price_uzs);
    if (!Number.isFinite(price) || price < 0) errors.push('Valid price_uzs is required');
    else data.price_uzs = Math.round(price);
  }

  if (!partial || input.compare_price_uzs !== undefined) {
    if (input.compare_price_uzs === null || input.compare_price_uzs === '') {
      data.compare_price_uzs = null;
    } else {
      const cp = Number(input.compare_price_uzs);
      if (!Number.isFinite(cp) || cp < 0) errors.push('compare_price_uzs must be a positive number');
      else data.compare_price_uzs = Math.round(cp);
    }
  }

  if (!partial || input.stock !== undefined) {
    const stock = Number(input.stock ?? 0);
    if (!Number.isFinite(stock) || stock < 0) errors.push('stock must be >= 0');
    else data.stock = Math.floor(stock);
  }

  if (!partial || input.sizes !== undefined) {
    const raw = Array.isArray(input.sizes)
      ? input.sizes
      : String(input.sizes || 'S,M,L,XL,XXL')
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean);
    data.sizes = raw.length > 0 ? raw : ['M', 'L', 'XL', 'XXL'];
  }

  if (!partial || input.colors !== undefined) {
    data.colors = normalizeColors(input.colors);
  }

  if (!partial || input.images !== undefined) {
    const imgs = Array.isArray(input.images)
      ? input.images
      : String(input.images || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
    data.images = imgs;
  }

  if (!partial || input.is_featured !== undefined) {
    data.is_featured = Boolean(input.is_featured);
  }

  return { valid: errors.length === 0, errors, data };
}

export function sanitizeText(value, maxLen = 400) {
  return String(value || '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function isValidUzPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  // Accept +998XXXXXXXXX (12 digits) or 9-digit local number
  if (digits.length === 12 && digits.startsWith('998')) return true;
  if (digits.length === 9) return true;
  return false;
}

export function validateOrderInput(input) {
  const errors = [];
  const source = ['web', 'miniapp', 'bot'].includes(input.source) ? input.source : 'web';
  const customer_name = sanitizeText(input.customer_name, 100);
  const phone = sanitizeText(input.phone, 24);
  const address = sanitizeText(input.address, 300);
  const notes = sanitizeText(input.notes, 300);
  const items = Array.isArray(input.items) ? input.items : Array.isArray(input.items_json) ? input.items_json : [];

  if (!customer_name || customer_name.length < 2) errors.push('Customer name is required');
  if (!isValidUzPhone(phone)) errors.push('Please enter a valid +998 phone number');
  if (source !== 'bot' && (!address || address.length < 5)) {
    errors.push('Delivery address is required');
  }
  if (items.length === 0) errors.push('Order must contain at least one item');

  const paymentMethod = String(input.paymentMethod || 'card_transfer').trim();
  const receiptUrl = String(input.receiptUrl || '').trim();

  if (source !== 'bot') {
    if (paymentMethod !== 'card_transfer') {
      errors.push('Only card transfer payment is accepted');
    }
    if (
      !receiptUrl ||
      !(receiptUrl.startsWith('https://') || receiptUrl.startsWith('http://') || receiptUrl.startsWith('data:image/'))
    ) {
      errors.push('To‘lov cheki rasmi yuklanishi shart');
    }
  }

  let coordinates = null;
  if (input.coordinates && typeof input.coordinates === 'object') {
    const lat = Number(input.coordinates.lat);
    const lng = Number(input.coordinates.lng);
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      coordinates = {
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
      };
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    data: {
      source,
      customer_name,
      phone,
      tg_user_id: input.tg_user_id ? String(input.tg_user_id).replace(/[^\d]/g, '') : null,
      tg_username: input.tg_username ? sanitizeText(input.tg_username, 64) : null,
      address,
      coordinates,
      notes,
      items,
      paymentMethod: 'card_transfer',
      paymentStatus: 'pending_review',
      orderStatus: 'new',
      receiptUrl: receiptUrl || null,
      status: ORDER_STATUSES.includes(input.status) ? input.status : 'new',
    },
  };
}
