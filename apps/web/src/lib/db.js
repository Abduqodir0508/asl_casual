import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { DEFAULT_PRODUCTS, slugify } from '@asl/shared';
import { broadcastEvent } from './events.js';

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

let supabaseClient = null;

export function getDbMode() {
  return process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
    ? 'supabase'
    : 'local';
}

function getSupabase() {
  if (!supabaseClient) {
    supabaseClient = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      { auth: { persistSession: false } }
    );
  }
  return supabaseClient;
}

async function ensureLocalDb() {
  try {
    const raw = await fs.readFile(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.products)) parsed.products = [...DEFAULT_PRODUCTS];
    if (!Array.isArray(parsed.orders)) parsed.orders = [];
    return parsed;
  } catch {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const initial = {
      products: [...DEFAULT_PRODUCTS],
      orders: [],
      updated_at: new Date().toISOString(),
    };
    await fs.writeFile(DB_FILE, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
}

async function writeLocalDb(db) {
  db.updated_at = new Date().toISOString();
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
}

// =============================================================================
// PRODUCTS
// =============================================================================

export async function listProducts(filters = {}) {
  const { category, featured, search, inStock } = filters;

  if (getDbMode() === 'supabase') {
    let query = getSupabase()
      .from('products')
      .select('*')
      .order('is_featured', { ascending: false })
      .order('updated_at', { ascending: false });

    if (category && category !== 'all') query = query.eq('category', category);
    if (featured === 'true' || featured === true) query = query.eq('is_featured', true);
    if (inStock === 'true' || inStock === true) query = query.gt('stock', 0);

    const { data, error } = await query;
    if (error) throw error;
    let items = data || [];
    if (search) {
      const q = search.toLowerCase();
      items = items.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          (p.description || '').toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q)
      );
    }
    return items;
  }

  const db = await ensureLocalDb();
  let items = [...db.products];

  if (category && category !== 'all') {
    items = items.filter((p) => p.category === category);
  }
  if (featured === 'true' || featured === true) {
    items = items.filter((p) => p.is_featured);
  }
  if (inStock === 'true' || inStock === true) {
    items = items.filter((p) => Number(p.stock) > 0);
  }
  if (search) {
    const q = String(search).toLowerCase();
    items = items.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        (p.slug || '').toLowerCase().includes(q)
    );
  }

  items.sort((a, b) => {
    if (Boolean(b.is_featured) !== Boolean(a.is_featured)) {
      return b.is_featured ? 1 : -1;
    }
    return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
  });

  return items;
}

export async function getProductByIdOrSlug(idOrSlug) {
  if (!idOrSlug) return null;

  if (getDbMode() === 'supabase') {
    const sb = getSupabase();
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);
    const col = isUuid ? 'id' : 'slug';
    const { data, error } = await sb.from('products').select('*').eq(col, idOrSlug).maybeSingle();
    if (error) throw error;
    return data;
  }

  const db = await ensureLocalDb();
  return (
    db.products.find((p) => p.id === idOrSlug || p.slug === idOrSlug) || null
  );
}

export async function createProduct(input) {
  const now = new Date().toISOString();
  const baseSlug = input.slug || slugify(input.title);

  if (getDbMode() === 'supabase') {
    const { data, error } = await getSupabase()
      .from('products')
      .insert({
        ...input,
        slug: `${baseSlug}-${crypto.randomBytes(2).toString('hex')}`,
        updated_at: now,
      })
      .select()
      .single();
    if (error) throw error;
    broadcastEvent('product.created', data);
    return data;
  }

  const db = await ensureLocalDb();
  let uniqueSlug = baseSlug;
  if (db.products.some((p) => p.slug === uniqueSlug)) {
    uniqueSlug = `${baseSlug}-${crypto.randomBytes(2).toString('hex')}`;
  }

  const product = {
    id: `asl-${crypto.randomUUID().slice(0, 8)}`,
    title: input.title,
    slug: uniqueSlug,
    category: input.category || 'kurtka',
    description: input.description || '',
    price_uzs: input.price_uzs,
    compare_price_uzs: input.compare_price_uzs ?? null,
    stock: input.stock ?? 0,
    sizes: input.sizes || ['M', 'L', 'XL', 'XXL'],
    colors: input.colors || [],
    images: input.images?.length ? input.images : ['/products/obsidian-classic.jpg'],
    is_featured: Boolean(input.is_featured),
    updated_at: now,
  };

  db.products.unshift(product);
  await writeLocalDb(db);
  broadcastEvent('product.created', product);
  return product;
}

export async function updateProduct(idOrSlug, updates) {
  const now = new Date().toISOString();

  if (getDbMode() === 'supabase') {
    const existing = await getProductByIdOrSlug(idOrSlug);
    if (!existing) return null;
    const { data, error } = await getSupabase()
      .from('products')
      .update({ ...updates, updated_at: now })
      .eq('id', existing.id)
      .select()
      .single();
    if (error) throw error;
    broadcastEvent('product.updated', data);
    return data;
  }

  const db = await ensureLocalDb();
  const idx = db.products.findIndex((p) => p.id === idOrSlug || p.slug === idOrSlug);
  if (idx === -1) return null;

  const updated = {
    ...db.products[idx],
    ...updates,
    id: db.products[idx].id,
    updated_at: now,
  };
  db.products[idx] = updated;
  await writeLocalDb(db);
  broadcastEvent('product.updated', updated);
  return updated;
}

export async function deleteProduct(idOrSlug) {
  if (getDbMode() === 'supabase') {
    const existing = await getProductByIdOrSlug(idOrSlug);
    if (!existing) return null;
    const { error } = await getSupabase().from('products').delete().eq('id', existing.id);
    if (error) throw error;
    broadcastEvent('product.deleted', { id: existing.id, slug: existing.slug });
    return existing;
  }

  const db = await ensureLocalDb();
  const idx = db.products.findIndex((p) => p.id === idOrSlug || p.slug === idOrSlug);
  if (idx === -1) return null;

  const [removed] = db.products.splice(idx, 1);
  await writeLocalDb(db);
  broadcastEvent('product.deleted', { id: removed.id, slug: removed.slug });
  return removed;
}

// =============================================================================
// ORDERS
// =============================================================================

export async function listOrders({ tgUserId } = {}) {
  if (getDbMode() === 'supabase') {
    let query = getSupabase()
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (tgUserId) query = query.eq('tg_user_id', String(tgUserId));
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }

  const db = await ensureLocalDb();
  let orders = [...db.orders];
  if (tgUserId) {
    orders = orders.filter((o) => String(o.tg_user_id) === String(tgUserId));
  }
  return orders.sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export async function createOrder(orderData) {
  const now = new Date().toISOString();
  const allProducts = await listProducts();
  const productMap = new Map(allProducts.map((p) => [p.id, p]));

  // Server-side price calculation so totals cannot be tampered with
  const normalizedItems = [];
  let totalUzs = 0;

  for (const item of orderData.items) {
    const product = productMap.get(item.product_id || item.id);
    const qty = Math.max(1, Math.min(20, Math.floor(Number(item.qty || item.quantity || 1))));
    const unitPrice = product ? Number(product.price_uzs) : Number(item.price_uzs || 0);
    const lineTotal = unitPrice * qty;
    totalUzs += lineTotal;

    normalizedItems.push({
      product_id: product ? product.id : item.product_id || item.id || 'custom',
      title: product ? product.title : String(item.title || 'Kurtka'),
      size: String(item.size || 'L'),
      color: String(item.color || 'Classic'),
      qty,
      unit_price_uzs: unitPrice,
      line_total_uzs: lineTotal,
    });
  }

  if (getDbMode() === 'supabase') {
    const { data, error } = await getSupabase()
      .from('orders')
      .insert({
        source: orderData.source,
        customer_name: orderData.customer_name,
        phone: orderData.phone,
        tg_user_id: orderData.tg_user_id,
        tg_username: orderData.tg_username,
        address: orderData.address || '',
        notes: orderData.notes || '',
        items_json: normalizedItems,
        total_uzs: totalUzs,
        status: 'new',
        created_at: now,
      })
      .select()
      .single();
    if (error) throw error;
    broadcastEvent('order.created', data);
    await notifyTelegramAdmins(data).catch(() => {});
    return data;
  }

  const db = await ensureLocalDb();
  const order = {
    id: `ORD-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
    source: orderData.source,
    customer_name: orderData.customer_name,
    phone: orderData.phone,
    tg_user_id: orderData.tg_user_id,
    tg_username: orderData.tg_username,
    address: orderData.address || '',
    notes: orderData.notes || '',
    items_json: normalizedItems,
    total_uzs: totalUzs,
    status: 'new',
    created_at: now,
  };

  db.orders.unshift(order);
  await writeLocalDb(db);
  broadcastEvent('order.created', order);
  await notifyTelegramAdmins(order).catch(() => {});
  return order;
}

export async function updateOrderStatus(orderId, status) {
  if (getDbMode() === 'supabase') {
    const { data, error } = await getSupabase()
      .from('orders')
      .update({ status })
      .eq('id', orderId)
      .select()
      .single();
    if (error) throw error;
    broadcastEvent('order.updated', data);
    return data;
  }

  const db = await ensureLocalDb();
  const idx = db.orders.findIndex((o) => o.id === orderId);
  if (idx === -1) return null;

  db.orders[idx] = { ...db.orders[idx], status };
  await writeLocalDb(db);
  broadcastEvent('order.updated', db.orders[idx]);
  return db.orders[idx];
}

// Optional direct Telegram Bot API notification when TELEGRAM_BOT_TOKEN is configured
async function notifyTelegramAdmins(order) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const adminIds = (process.env.ADMIN_TG_IDS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (!token || adminIds.length === 0) return;

  const lines = [
    `🛍 *YANGI BUYURTMA — ASL CASUAL*`,
    `━━━━━━━━━━━━━━━━━━`,
    `🆔 ID: \`${order.id}\``,
    `📍 Manba: *${String(order.source).toUpperCase()}*`,
    `👤 Mijoz: ${order.customer_name}`,
    `📞 Telefon: ${order.phone}`,
    order.address ? `🏠 Manzil: ${order.address}` : null,
    order.notes ? `📝 Izoh: ${order.notes}` : null,
    ``,
    `*Mahsulotlar:*`,
    ...(order.items_json || []).map(
      (i) => `• ${i.title} (${i.size} / ${i.color}) × ${i.qty} = ${Number(i.line_total_uzs).toLocaleString('ru-RU')} so'm`
    ),
    ``,
    `💰 *Jami: ${Number(order.total_uzs).toLocaleString('ru-RU')} so'm*`,
  ].filter(Boolean);

  const text = lines.join('\n');

  await Promise.allSettled(
    adminIds.map((chatId) =>
      fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          parse_mode: 'Markdown',
        }),
      })
    )
  );
}
