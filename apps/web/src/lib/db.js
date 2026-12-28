import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { MongoClient } from 'mongodb';
import { createClient } from '@supabase/supabase-js';
import { DEFAULT_PRODUCTS, CATEGORIES, slugify } from '@asl/shared';
import { broadcastEvent } from './events.js';
import { getStableSecret } from './auth.js';

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

const MONGO_GLOBAL_KEY = '__asl_casual_mongo_promise__';
const MONGO_SEED_KEY = '__asl_casual_mongo_seeded__';

const DEFAULT_CUSTOM_CATEGORIES = CATEGORIES.filter((c) => c.id !== 'all').map((c) => ({
  id: c.id,
  slug: c.id,
  name: c.uz,
  name_ru: c.ru,
  created_at: '2026-12-26T07:00:00.000Z',
}));

let supabaseClient = null;

export function getDbMode() {
  if (process.env.MONGODB_URI) return 'mongodb';
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return 'supabase';
  }
  return 'local';
}

// =============================================================================
// PASSWORD HASHING & USER TOKEN HELPERS
// =============================================================================

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, key] = storedHash.split(':');
  const derived = crypto.scryptSync(String(password), salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function getTokenSecret() {
  return getStableSecret();
}

export function signUserToken(user) {
  const payload = Buffer.from(
    JSON.stringify({
      id: user.id,
      phone: user.phone,
      name: user.name,
      role: user.role || 'user',
      exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getTokenSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyUserToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', getTokenSecret()).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'));
    if (!data?.id || (data.exp && Date.now() > data.exp)) return null;
    return data;
  } catch {
    return null;
  }
}

export function sanitizeUser(user) {
  if (!user) return null;
  const { _id, password_hash, ...safe } = user;
  return safe;
}

// =============================================================================
// MONGODB ATLAS
// =============================================================================

async function getMongoDb() {
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DB_NAME || 'asl_casual';

  if (!globalThis[MONGO_GLOBAL_KEY]) {
    const client = new MongoClient(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8000,
    });
    globalThis[MONGO_GLOBAL_KEY] = client.connect();
  }

  const client = await globalThis[MONGO_GLOBAL_KEY];
  const db = client.db(dbName);

  if (!globalThis[MONGO_SEED_KEY]) {
    globalThis[MONGO_SEED_KEY] = true;
    try {
      const productsCol = db.collection('products');
      await productsCol.createIndex({ slug: 1 }, { unique: true });
      await productsCol.createIndex({ id: 1 }, { unique: true });
      if ((await productsCol.countDocuments()) === 0) {
        await productsCol.insertMany(DEFAULT_PRODUCTS.map((p) => ({ ...p })));
      }

      const categoriesCol = db.collection('categories');
      await categoriesCol.createIndex({ slug: 1 }, { unique: true });
      if ((await categoriesCol.countDocuments()) === 0) {
        await categoriesCol.insertMany(DEFAULT_CUSTOM_CATEGORIES.map((c) => ({ ...c })));
      }

      const usersCol = db.collection('users');
      // Ensure phone unique index is SPARSE so multiple Google users without phone never hit E11000
      try {
        const idxs = await usersCol.indexes();
        const phoneIdx = idxs.find((i) => i.name === 'phone_1');
        if (phoneIdx && !phoneIdx.sparse) {
          await usersCol.dropIndex('phone_1').catch(() => {});
        }
      } catch {
        // Collection may not exist yet
      }
      await usersCol.createIndex({ phone: 1 }, { unique: true, sparse: true });
      await usersCol.createIndex({ email: 1 }, { unique: true, sparse: true });
    } catch {
      globalThis[MONGO_SEED_KEY] = false;
    }
  }

  return db;
}

function cleanDoc(doc) {
  if (!doc) return null;
  const { _id, ...rest } = doc;
  return rest;
}

// =============================================================================
// SUPABASE
// =============================================================================

export function getSupabaseAdmin() {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  if (!supabaseClient) {
    supabaseClient = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      { auth: { persistSession: false } }
    );
  }
  return supabaseClient;
}

// =============================================================================
// LOCAL JSON FALLBACK
// =============================================================================

async function ensureLocalDb() {
  try {
    const raw = await fs.readFile(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.products)) parsed.products = [...DEFAULT_PRODUCTS];
    if (!Array.isArray(parsed.orders)) parsed.orders = [];
    if (!Array.isArray(parsed.users)) parsed.users = [];
    if (!Array.isArray(parsed.categories) || parsed.categories.length === 0) {
      parsed.categories = [...DEFAULT_CUSTOM_CATEGORIES];
    }
    return parsed;
  } catch {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const initial = {
      products: [...DEFAULT_PRODUCTS],
      orders: [],
      users: [],
      categories: [...DEFAULT_CUSTOM_CATEGORIES],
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
  const mode = getDbMode();

  if (mode === 'mongodb') {
    const db = await getMongoDb();
    const query = {};
    if (category && category !== 'all') query.category = category;
    if (featured === 'true' || featured === true) query.is_featured = true;
    if (inStock === 'true' || inStock === true) query.stock = { $gt: 0 };

    let items = await db
      .collection('products')
      .find(query)
      .sort({ is_featured: -1, updated_at: -1 })
      .toArray();
    items = items.map(cleanDoc);

    if (search) {
      const q = String(search).toLowerCase();
      items = items.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          (p.description || '').toLowerCase().includes(q) ||
          (p.slug || '').toLowerCase().includes(q)
      );
    }
    return items;
  }

  if (mode === 'supabase') {
    let query = getSupabaseAdmin()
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
  const mode = getDbMode();

  if (mode === 'mongodb') {
    const db = await getMongoDb();
    const doc = await db.collection('products').findOne({
      $or: [{ id: idOrSlug }, { slug: idOrSlug }],
    });
    return cleanDoc(doc);
  }

  if (mode === 'supabase') {
    const sb = getSupabaseAdmin();
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);
    const col = isUuid ? 'id' : 'slug';
    const { data, error } = await sb.from('products').select('*').eq(col, idOrSlug).maybeSingle();
    if (error) throw error;
    return data;
  }

  const db = await ensureLocalDb();
  return db.products.find((p) => p.id === idOrSlug || p.slug === idOrSlug) || null;
}

export async function createProduct(input) {
  const now = new Date().toISOString();
  const baseSlug = input.slug || slugify(input.title);
  const mode = getDbMode();

  const buildProduct = (slug) => ({
    id: `asl-${crypto.randomUUID().slice(0, 8)}`,
    title: input.title,
    slug,
    category: input.category || 'kurtka',
    description: input.description || '',
    price_uzs: input.price_uzs,
    compare_price_uzs: input.compare_price_uzs ?? null,
    stock: input.stock ?? 0,
    sizes: input.sizes || ['M', 'L', 'XL', 'XXL'],
    colors: input.colors || [],
    images: input.images?.length ? input.images : ['/products/asl-wool-stone.jpg'],
    is_featured: Boolean(input.is_featured),
    updated_at: now,
  });

  if (mode === 'mongodb') {
    const db = await getMongoDb();
    const col = db.collection('products');
    const exists = await col.findOne({ slug: baseSlug });
    const uniqueSlug = exists
      ? `${baseSlug}-${crypto.randomBytes(2).toString('hex')}`
      : baseSlug;
    const product = buildProduct(uniqueSlug);
    await col.insertOne({ ...product });
    broadcastEvent('product.created', product);
    return product;
  }

  if (mode === 'supabase') {
    const { data, error } = await getSupabaseAdmin()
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

  const product = buildProduct(uniqueSlug);
  db.products.unshift(product);
  await writeLocalDb(db);
  broadcastEvent('product.created', product);
  return product;
}

export async function updateProduct(idOrSlug, updates) {
  const now = new Date().toISOString();
  const mode = getDbMode();

  if (mode === 'mongodb') {
    const db = await getMongoDb();
    const safeUpdates = { ...updates, updated_at: now };
    delete safeUpdates.id;
    delete safeUpdates._id;
    const result = await db.collection('products').findOneAndUpdate(
      { $or: [{ id: idOrSlug }, { slug: idOrSlug }] },
      { $set: safeUpdates },
      { returnDocument: 'after' }
    );
    const updated = cleanDoc(result);
    if (updated) broadcastEvent('product.updated', updated);
    return updated;
  }

  if (mode === 'supabase') {
    const existing = await getProductByIdOrSlug(idOrSlug);
    if (!existing) return null;
    const { data, error } = await getSupabaseAdmin()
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
  const mode = getDbMode();

  if (mode === 'mongodb') {
    const db = await getMongoDb();
    const result = await db.collection('products').findOneAndDelete({
      $or: [{ id: idOrSlug }, { slug: idOrSlug }],
    });
    const removed = cleanDoc(result);
    if (removed) {
      broadcastEvent('product.deleted', { id: removed.id, slug: removed.slug });
    }
    return removed;
  }

  if (mode === 'supabase') {
    const existing = await getProductByIdOrSlug(idOrSlug);
    if (!existing) return null;
    const { error } = await getSupabaseAdmin().from('products').delete().eq('id', existing.id);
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
// CATEGORIES
// =============================================================================

export async function listCategories() {
  const mode = getDbMode();

  if (mode === 'mongodb') {
    const db = await getMongoDb();
    const docs = await db.collection('categories').find({}).sort({ created_at: 1 }).toArray();
    return docs.length > 0 ? docs.map(cleanDoc) : [...DEFAULT_CUSTOM_CATEGORIES];
  }

  if (mode === 'supabase') {
    const { data, error } = await getSupabaseAdmin()
      .from('categories')
      .select('*')
      .order('created_at', { ascending: true });
    if (error) return [...DEFAULT_CUSTOM_CATEGORIES];
    return data?.length ? data : [...DEFAULT_CUSTOM_CATEGORIES];
  }

  const db = await ensureLocalDb();
  return db.categories || [...DEFAULT_CUSTOM_CATEGORIES];
}

export async function createCategory({ name, slug, name_ru }) {
  const cleanName = String(name || '').trim();
  const cleanSlug = slugify(slug || cleanName);
  const nameLower = cleanName.toLowerCase();
  const category = {
    id: cleanSlug,
    slug: cleanSlug,
    name: cleanName,
    name_ru: String(name_ru || cleanName).trim(),
    created_at: new Date().toISOString(),
  };

  const mode = getDbMode();

  if (mode === 'mongodb') {
    const db = await getMongoDb();
    const col = db.collection('categories');
    const all = await col.find({}).toArray();
    const dup = all.find(
      (c) =>
        String(c.slug || '').toLowerCase() === cleanSlug ||
        String(c.name || '').trim().toLowerCase() === nameLower
    );
    if (dup) throw new Error('Category already exists');
    await col.insertOne({ ...category });
    broadcastEvent('category.created', category);
    return category;
  }

  if (mode === 'supabase') {
    const { data, error } = await getSupabaseAdmin()
      .from('categories')
      .insert(category)
      .select()
      .single();
    if (error) throw error;
    broadcastEvent('category.created', data);
    return data;
  }

  const db = await ensureLocalDb();
  if (
    db.categories.some(
      (c) =>
        String(c.slug || '').toLowerCase() === cleanSlug ||
        String(c.name || '').trim().toLowerCase() === nameLower
    )
  ) {
    throw new Error('Category already exists');
  }
  db.categories.push(category);
  await writeLocalDb(db);
  broadcastEvent('category.created', category);
  return category;
}

export async function updateCategory(idOrSlug, { name, name_ru }) {
  const cleanName = String(name || '').trim();
  if (!cleanName || cleanName.length < 2) {
    throw new Error('Category name must be at least 2 characters');
  }
  const updates = {
    name: cleanName,
    name_ru: String(name_ru || cleanName).trim(),
  };
  const mode = getDbMode();

  if (mode === 'mongodb') {
    const db = await getMongoDb();
    const result = await db.collection('categories').findOneAndUpdate(
      { $or: [{ id: idOrSlug }, { slug: idOrSlug }] },
      { $set: updates },
      { returnDocument: 'after' }
    );
    const updated = cleanDoc(result);
    if (updated) broadcastEvent('category.updated', updated);
    return updated;
  }

  if (mode === 'supabase') {
    const { data, error } = await getSupabaseAdmin()
      .from('categories')
      .update(updates)
      .eq('slug', idOrSlug)
      .select()
      .maybeSingle();
    if (error) throw error;
    if (data) broadcastEvent('category.updated', data);
    return data;
  }

  const db = await ensureLocalDb();
  const idx = db.categories.findIndex((c) => c.id === idOrSlug || c.slug === idOrSlug);
  if (idx === -1) return null;
  db.categories[idx] = { ...db.categories[idx], ...updates };
  await writeLocalDb(db);
  broadcastEvent('category.updated', db.categories[idx]);
  return db.categories[idx];
}

export async function deleteCategory(idOrSlug) {
  const mode = getDbMode();

  if (mode === 'mongodb') {
    const db = await getMongoDb();
    const removed = cleanDoc(
      await db.collection('categories').findOneAndDelete({
        $or: [{ id: idOrSlug }, { slug: idOrSlug }],
      })
    );
    if (removed) broadcastEvent('category.deleted', { id: removed.id, slug: removed.slug });
    return removed;
  }

  if (mode === 'supabase') {
    const { data, error } = await getSupabaseAdmin()
      .from('categories')
      .delete()
      .eq('slug', idOrSlug)
      .select()
      .maybeSingle();
    if (error) throw error;
    if (data) broadcastEvent('category.deleted', { id: data.id, slug: data.slug });
    return data;
  }

  const db = await ensureLocalDb();
  const idx = db.categories.findIndex((c) => c.id === idOrSlug || c.slug === idOrSlug);
  if (idx === -1) return null;
  const [removed] = db.categories.splice(idx, 1);
  await writeLocalDb(db);
  broadcastEvent('category.deleted', { id: removed.id, slug: removed.slug });
  return removed;
}

// =============================================================================
// USERS (Auth Gate & Admin Metrics)
// =============================================================================

export function normalizePhone(phone) {
  return String(phone || '').replace(/[^\d+]/g, '').trim();
}

export async function findUserByPhone(phone) {
  const normalized = normalizePhone(phone);
  const tail9 = phoneTail9(phone);
  if (!normalized && !tail9) return null;
  const mode = getDbMode();

  if (mode === 'mongodb') {
    const db = await getMongoDb();
    const col = db.collection('users');
    const exact = await col.findOne({ phone: normalized });
    if (exact) return cleanDoc(exact);
    if (tail9 && tail9.length === 9) {
      const regexDoc = await col.findOne({ phone: { $regex: `${tail9}$` } });
      if (regexDoc) return cleanDoc(regexDoc);
    }
    return null;
  }

  if (mode === 'supabase') {
    const sb = getSupabaseAdmin();
    const { data } = await sb.from('users').select('*').eq('phone', normalized).maybeSingle();
    if (data) return data;
    if (tail9 && tail9.length === 9) {
      const { data: list } = await sb.from('users').select('*');
      return (list || []).find((u) => phoneTail9(u.phone) === tail9) || null;
    }
    return null;
  }

  const db = await ensureLocalDb();
  return (
    db.users.find((u) => u.phone === normalized) ||
    (tail9 && tail9.length === 9
      ? db.users.find((u) => phoneTail9(u.phone) === tail9)
      : null) ||
    null
  );
}

export async function createUser({ name, phone, password }) {
  const normalized = normalizePhone(phone);
  const existing = await findUserByPhone(normalized);
  if (existing) throw new Error('This phone number is already registered');

  // Always store canonical +998XXXXXXXXX format for 9-digit local numbers
  const digits = normalized.replace(/\D/g, '');
  const canonicalPhone =
    digits.length === 9 ? `+998${digits}` : digits.length === 12 && digits.startsWith('998') ? `+${digits}` : normalized;

  const user = {
    id: `usr-${crypto.randomUUID().slice(0, 8)}`,
    name: String(name || '').trim(),
    phone: canonicalPhone,
    password_hash: hashPassword(password),
    role: 'user',
    created_at: new Date().toISOString(),
  };

  const mode = getDbMode();

  if (mode === 'mongodb') {
    const db = await getMongoDb();
    await db.collection('users').insertOne({ ...user });
    const safe = sanitizeUser(user);
    broadcastEvent('user.created', safe);
    return safe;
  }

  if (mode === 'supabase') {
    const { data, error } = await getSupabaseAdmin()
      .from('users')
      .insert(user)
      .select()
      .single();
    if (error) throw error;
    const safe = sanitizeUser(data);
    broadcastEvent('user.created', safe);
    return safe;
  }

  const db = await ensureLocalDb();
  db.users.unshift(user);
  await writeLocalDb(db);
  const safe = sanitizeUser(user);
  broadcastEvent('user.created', safe);
  return safe;
}

export async function upsertGoogleUser({ email, name, google_id, avatar }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) throw new Error('Google email missing');
  const cleanName = String(name || cleanEmail.split('@')[0]).trim();
  const mode = getDbMode();

  const buildUser = () => ({
    id: `usr-${crypto.randomUUID().slice(0, 8)}`,
    name: cleanName,
    email: cleanEmail,
    google_id: String(google_id || ''),
    avatar: avatar || null,
    provider: 'google',
    role: 'user',
    created_at: new Date().toISOString(),
  });

  if (mode === 'mongodb') {
    const db = await getMongoDb();
    const col = db.collection('users');
    const orQuery = [{ email: cleanEmail }];
    if (google_id) orQuery.push({ google_id: String(google_id) });

    const existing = await col.findOne({ $or: orQuery });
    if (existing) {
      await col.updateOne(
        { id: existing.id },
        {
          $set: {
            name: cleanName,
            email: cleanEmail,
            google_id: String(google_id || existing.google_id || ''),
            avatar: avatar || existing.avatar || null,
            provider: 'google',
          },
        }
      );
      return sanitizeUser({
        ...existing,
        name: cleanName,
        email: cleanEmail,
        avatar: avatar || existing.avatar || null,
        provider: 'google',
      });
    }

    const user = buildUser();
    try {
      await col.insertOne({ ...user });
    } catch (err) {
      // Auto-repair legacy non-sparse unique `phone_1` index if E11000 occurs on phone
      if (err?.code === 11000 && String(err?.message || '').includes('phone_1')) {
        await col.dropIndex('phone_1').catch(() => {});
        await col.createIndex({ phone: 1 }, { unique: true, sparse: true }).catch(() => {});
        await col.insertOne({ ...user });
      } else {
        throw err;
      }
    }
    const safe = sanitizeUser(user);
    broadcastEvent('user.created', safe);
    return safe;
  }

  if (mode === 'supabase') {
    const sb = getSupabaseAdmin();
    const { data: existing } = await sb.from('users').select('*').eq('email', cleanEmail).maybeSingle();
    if (existing) return sanitizeUser(existing);
    const user = buildUser();
    const { data, error } = await sb.from('users').insert(user).select().single();
    if (error) throw error;
    const safe = sanitizeUser(data);
    broadcastEvent('user.created', safe);
    return safe;
  }

  const db = await ensureLocalDb();
  const existing = db.users.find((u) => u.email === cleanEmail || (google_id && u.google_id === String(google_id)));
  if (existing) {
    existing.name = cleanName;
    if (avatar) existing.avatar = avatar;
    await writeLocalDb(db);
    return sanitizeUser(existing);
  }
  const user = buildUser();
  db.users.unshift(user);
  await writeLocalDb(db);
  const safe = sanitizeUser(user);
  broadcastEvent('user.created', safe);
  return safe;
}

export async function updateUserPhone(userId, phone) {
  if (!userId) return null;
  const normalized = normalizePhone(phone);
  const digits = normalized.replace(/\D/g, '');
  const canonicalPhone =
    digits.length === 9
      ? `+998${digits}`
      : digits.length === 12 && digits.startsWith('998')
      ? `+${digits}`
      : normalized;
  if (!canonicalPhone) return null;

  const mode = getDbMode();

  if (mode === 'mongodb') {
    const db = await getMongoDb();
    const col = db.collection('users');
    const existing = await col.findOne({ id: userId });
    if (!existing) return null;
    try {
      await col.updateOne({ id: userId }, { $set: { phone: canonicalPhone } });
      return sanitizeUser({ ...existing, phone: canonicalPhone });
    } catch {
      return sanitizeUser(existing);
    }
  }

  if (mode === 'supabase') {
    const { data, error } = await getSupabaseAdmin()
      .from('users')
      .update({ phone: canonicalPhone })
      .eq('id', userId)
      .select()
      .maybeSingle();
    if (error) return null;
    return sanitizeUser(data);
  }

  const db = await ensureLocalDb();
  const idx = db.users.findIndex((u) => u.id === userId);
  if (idx === -1) return null;
  db.users[idx] = { ...db.users[idx], phone: canonicalPhone };
  await writeLocalDb(db);
  return sanitizeUser(db.users[idx]);
}

export async function listUsers() {
  const mode = getDbMode();

  if (mode === 'mongodb') {
    const db = await getMongoDb();
    const docs = await db.collection('users').find({}).sort({ created_at: -1 }).toArray();
    return docs.map(sanitizeUser);
  }

  if (mode === 'supabase') {
    const { data, error } = await getSupabaseAdmin()
      .from('users')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) return [];
    return (data || []).map(sanitizeUser);
  }

  const db = await ensureLocalDb();
  return [...db.users].map(sanitizeUser);
}

// =============================================================================
// ORDERS
// =============================================================================

export async function listOrders({ tgUserId } = {}) {
  const mode = getDbMode();

  if (mode === 'mongodb') {
    const db = await getMongoDb();
    const query = tgUserId ? { tg_user_id: String(tgUserId) } : {};
    const docs = await db
      .collection('orders')
      .find(query)
      .sort({ created_at: -1 })
      .limit(100)
      .toArray();
    return docs.map(cleanDoc);
  }

  if (mode === 'supabase') {
    let query = getSupabaseAdmin()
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

export function phoneTail9(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 9 ? digits.slice(-9) : digits;
}

export async function listOrdersForUser({ userId, phone } = {}) {
  const normalizedPhone = normalizePhone(phone);
  const tail9 = phoneTail9(phone);
  if (!userId && !normalizedPhone && !tail9) return [];

  const all = await listOrders();
  return all.filter((o) => {
    if (userId && o.user_id && String(o.user_id) === String(userId)) return true;
    if (normalizedPhone && normalizePhone(o.phone) === normalizedPhone) return true;
    if (tail9 && tail9.length === 9 && phoneTail9(o.phone) === tail9) return true;
    return false;
  });
}

export async function createOrder(orderData) {
  const now = new Date().toISOString();
  const allProducts = await listProducts();
  const productMap = new Map(allProducts.map((p) => [p.id, p]));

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
      image: item.image || product?.images?.[0] || null,
      qty,
      unit_price_uzs: unitPrice,
      line_total_uzs: lineTotal,
    });
  }

  // Auto-link order to existing user account by phone AND save phone on Google profile once
  let resolvedUserId = orderData.user_id || null;
  if (resolvedUserId && orderData.phone) {
    await updateUserPhone(resolvedUserId, orderData.phone).catch(() => {});
  } else if (!resolvedUserId && orderData.phone) {
    const matchedUser = await findUserByPhone(orderData.phone).catch(() => null);
    if (matchedUser?.id) resolvedUserId = matchedUser.id;
  }

  const order = {
    id: `ORD-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
    source: orderData.source,
    user_id: resolvedUserId,
    customer_name: orderData.customer_name,
    phone: orderData.phone,
    tg_user_id: orderData.tg_user_id,
    tg_username: orderData.tg_username,
    address: orderData.address || '',
    coordinates: orderData.coordinates || null,
    notes: orderData.notes || '',
    items_json: normalizedItems,
    total_uzs: totalUzs,
    paymentMethod: 'card_transfer',
    paymentStatus: 'pending_review',
    orderStatus: 'new',
    receiptUrl: orderData.receiptUrl || null,
    status: 'new',
    created_at: now,
  };

  const mode = getDbMode();

  if (mode === 'mongodb') {
    const db = await getMongoDb();
    await db.collection('orders').insertOne({ ...order });
    broadcastEvent('order.created', order);
    const telegram = await notifyTelegramAdmins(order);
    return { ...order, _telegram: telegram };
  }

  if (mode === 'supabase') {
    const { data, error } = await getSupabaseAdmin()
      .from('orders')
      .insert({
        source: order.source,
        customer_name: order.customer_name,
        phone: order.phone,
        tg_user_id: order.tg_user_id,
        tg_username: order.tg_username,
        address: order.address,
        notes: order.notes,
        items_json: order.items_json,
        total_uzs: order.total_uzs,
        status: order.status,
        created_at: order.created_at,
      })
      .select()
      .single();
    if (error) throw error;
    broadcastEvent('order.created', data);
    const telegram = await notifyTelegramAdmins(data);
    return { ...data, _telegram: telegram };
  }

  const db = await ensureLocalDb();
  db.orders.unshift(order);
  await writeLocalDb(db);
  broadcastEvent('order.created', order);
  const telegram = await notifyTelegramAdmins(order);
  return { ...order, _telegram: telegram };
}

export async function updateOrderStatus(orderId, status) {
  const mode = getDbMode();

  if (mode === 'mongodb') {
    const db = await getMongoDb();
    const result = await db.collection('orders').findOneAndUpdate(
      { id: orderId },
      { $set: { status, orderStatus: status } },
      { returnDocument: 'after' }
    );
    const updated = cleanDoc(result);
    if (updated) broadcastEvent('order.updated', updated);
    return updated;
  }

  if (mode === 'supabase') {
    const { data, error } = await getSupabaseAdmin()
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

  db.orders[idx] = { ...db.orders[idx], status, orderStatus: status };
  await writeLocalDb(db);
  broadcastEvent('order.updated', db.orders[idx]);
  return db.orders[idx];
}

export async function updateOrderPayment(orderId, { paymentStatus, status }) {
  const mode = getDbMode();
  const updates = {
    paymentStatus,
    ...(status ? { status, orderStatus: status } : {}),
  };

  if (mode === 'mongodb') {
    const db = await getMongoDb();
    const result = await db.collection('orders').findOneAndUpdate(
      { id: orderId },
      { $set: updates },
      { returnDocument: 'after' }
    );
    const updated = cleanDoc(result);
    if (updated) broadcastEvent('order.updated', updated);
    return updated;
  }

  if (mode === 'supabase') {
    const { data, error } = await getSupabaseAdmin()
      .from('orders')
      .update({
        payment_status: paymentStatus,
        ...(status ? { status } : {}),
      })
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
  db.orders[idx] = { ...db.orders[idx], ...updates };
  await writeLocalDb(db);
  broadcastEvent('order.updated', db.orders[idx]);
  return db.orders[idx];
}

// Direct Telegram Bot API alert to ADMIN_TG_IDS (configured strictly via env vars)
async function notifyTelegramAdmins(order) {
  const token = String(
    process.env.TELEGRAM_BOT_TOKEN || process.env.BOT_TOKEN || ''
  ).trim();
  const adminIds = [
    process.env.ADMIN_TG_IDS,
    process.env.ADMIN_USER_ID,
    process.env.ADMIN_CHAT_IDS,
    process.env.ADMIN_CHAT_ID,
  ]
    .filter(Boolean)
    .flatMap((v) => String(v).split(','))
    .map((s) => s.trim())
    .filter(Boolean);

  if (!token) {
    return { ok: false, sent: 0, failed: 0, reason: 'Missing TELEGRAM_BOT_TOKEN env var' };
  }
  if (adminIds.length === 0) {
    return { ok: false, sent: 0, failed: 0, reason: 'Missing ADMIN_TG_IDS env var' };
  }

  const uniqueAdminIds = [...new Set(adminIds)];

  const esc = (s) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const coords = order.coordinates?.lat && order.coordinates?.lng ? order.coordinates : null;
  const gmapsUrl = coords
    ? `https://maps.google.com/?q=${coords.lat},${coords.lng}`
    : null;
  const yandexUrl = coords
    ? `https://yandex.uz/maps/?pt=${coords.lng},${coords.lat}&z=16&l=map`
    : null;

  const userLines = [
    `👤 <b>Mijoz:</b> ${esc(order.customer_name)}`,
    `📞 <b>Telefon:</b> ${esc(order.phone)}`,
    order.tg_username ? `💬 <b>Telegram:</b> @${esc(String(order.tg_username).replace(/^@/, ''))}` : null,
    order.tg_user_id ? `🪪 <b>TG ID:</b> <code>${esc(order.tg_user_id)}</code>` : null,
    order.user_id ? `🔑 <b>User ID:</b> <code>${esc(order.user_id)}</code>` : null,
  ].filter(Boolean);

  const itemLines = (order.items_json || []).map(
    (i, idx) =>
      `${idx + 1}. <b>${esc(i.title)}</b>\n    O‘lcham: ${esc(i.size)} | Rang: ${esc(i.color)} | ${i.qty} dona × ${Number(i.unit_price_uzs).toLocaleString('ru-RU')} = <b>${Number(i.line_total_uzs).toLocaleString('ru-RU')} so'm</b>`
  );

  const lines = [
    `🛍 <b>YANGI BUYURTMA — ASL CASUAL</b>`,
    `━━━━━━━━━━━━━━━━━━`,
    `🆔 <b>Buyurtma:</b> <code>${esc(order.id)}</code>`,
    `📍 <b>Manba:</b> ${esc(String(order.source || 'web').toUpperCase())}`,
    ``,
    ...userLines,
    ``,
    order.address ? `🏠 <b>Manzil:</b> ${esc(order.address)}` : null,
    coords
      ? `🗺 <b>Xarita:</b> <a href="${gmapsUrl}">Google Maps</a> · <a href="${yandexUrl}">Yandex Maps</a>\n📌 <code>${coords.lat}, ${coords.lng}</code>`
      : null,
    order.notes ? `📝 <b>Izoh:</b> ${esc(order.notes)}` : null,
    ``,
    `<b>Buyurtma tarkibi:</b>`,
    ...itemLines,
    ``,
    `💰 <b>JAMI: ${Number(order.total_uzs).toLocaleString('ru-RU')} so'm</b>`,
  ].filter((l) => l !== null);

  const text = lines.join('\n');
  const replyMarkup = {
    inline_keyboard: [
      [
        { text: '✅ Tasdiqlash', callback_data: `pay_approve:${order.id}` },
        { text: '❌ Rad etish', callback_data: `pay_reject:${order.id}` },
      ],
    ],
  };

  // Parse inline base64 data URL into Blob if needed for Telegram sendPhoto
  let dataUrlBlob = null;
  let dataUrlExt = 'jpg';
  if (order.receiptUrl?.startsWith('data:image/')) {
    const match = order.receiptUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (match) {
      const mime = match[1];
      const b64 = match[2];
      dataUrlExt = mime.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg';
      dataUrlBlob = new Blob([Buffer.from(b64, 'base64')], { type: mime });
    }
  }

  const results = await Promise.all(
    uniqueAdminIds.map(async (chatId) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      try {
        // Prefer sendPhoto when receipt image exists
        if (order.receiptUrl) {
          let photoRes;
          if (dataUrlBlob) {
            const fd = new FormData();
            fd.append('chat_id', chatId);
            fd.append('photo', dataUrlBlob, `receipt-${order.id}.${dataUrlExt}`);
            fd.append('caption', text.slice(0, 1020));
            fd.append('parse_mode', 'HTML');
            fd.append('reply_markup', JSON.stringify(replyMarkup));
            photoRes = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
              method: 'POST',
              signal: controller.signal,
              body: fd,
            });
          } else {
            photoRes = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: controller.signal,
              body: JSON.stringify({
                chat_id: chatId,
                photo: order.receiptUrl,
                caption: text.slice(0, 1020),
                parse_mode: 'HTML',
                reply_markup: replyMarkup,
              }),
            });
          }
          const photoData = await photoRes.json().catch(() => ({}));
          if (photoRes.ok && photoData.ok) {
            return { chatId, ok: true };
          }
        }

        // Fallback to sendMessage if sendPhoto fails or no receipt URL
        const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            chat_id: chatId,
            text,
            parse_mode: 'HTML',
            disable_web_page_preview: true,
            reply_markup: replyMarkup,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          return { chatId, ok: false, error: data.description || `HTTP ${res.status}` };
        }
        return { chatId, ok: true };
      } catch (err) {
        return { chatId, ok: false, error: err.message };
      } finally {
        clearTimeout(timer);
      }
    })
  );

  const sent = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok);
  return {
    ok: sent > 0,
    sent,
    failed: failed.length,
    reason: failed.length > 0 && sent === 0 ? failed.map((f) => f.error).join('; ') : null,
  };
}
