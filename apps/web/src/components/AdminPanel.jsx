'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Plus,
  Pencil,
  Trash2,
  Package,
  ShoppingBag,
  Users,
  Tags,
  Activity,
  Lock,
  LogOut,
  Check,
  X,
  RefreshCw,
  Upload,
  Image as ImageIcon,
} from 'lucide-react';
import { formatUZS, ORDER_STATUSES, BRAND, slugify } from '@asl/shared';
import { ACMonogram } from './ACMonogram';
import { ThemeToggle } from './ThemeToggle';

const EMPTY_FORM = {
  title: '',
  category: 'kurtka',
  description: '',
  price_uzs: '',
  compare_price_uzs: '',
  stock: '10',
  sizes: 'S,M,L,XL,XXL',
  colors: 'Obsidian Black:#111317, Warm Stone:#9E9182',
  images: ['/products/asl-wool-stone.jpg'],
  is_featured: true,
};

export function AdminPanel() {
  const [adminKey, setAdminKey] = useState('');
  const [authed, setAuthed] = useState(false);
  const [verifying, setVerifying] = useState(true);
  const [authError, setAuthError] = useState(null);

  const [tab, setTab] = useState('products');
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [users, setUsers] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState(null);

  // Product modal
  const [editingId, setEditingId] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadMeta, setUploadMeta] = useState(null);
  const fileInputRef = useRef(null);

  // Category creation / rename form
  const [catName, setCatName] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [catSaving, setCatSaving] = useState(false);
  const [renamingSlug, setRenamingSlug] = useState(null);
  const [renameValue, setRenameValue] = useState('');

  // Inline "+ Yangi kategoriya" inside the Product Add/Edit modal
  const [creatingInlineCat, setCreatingInlineCat] = useState(false);
  const [inlineCatName, setInlineCatName] = useState('');

  const showNotice = (msg, tone = 'ok') => {
    setNotice({ msg, tone });
    setTimeout(() => setNotice(null), 3000);
  };

  useEffect(() => {
    const initAuth = async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const tgAuth = params.get('tg_auth');
        if (tgAuth) {
          const ok = await verifyTgAuth(tgAuth);
          // Clean token from address bar once verified
          window.history.replaceState({}, '', window.location.pathname);
          if (ok) return;
        }
        const saved = sessionStorage.getItem('asl_admin_key');
        if (saved) {
          await verifyKey(saved);
        }
      } finally {
        setVerifying(false);
      }
    };
    initAuth();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const verifyTgAuth = async (tgAuth) => {
    setAuthError(null);
    try {
      const res = await fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tg_auth: tgAuth }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Ruxsat yo‘q');
      const token = data.token || tgAuth;
      setAdminKey(token);
      setAuthed(true);
      sessionStorage.setItem('asl_admin_key', token);
      return true;
    } catch (err) {
      setAuthError(err.message);
      setAuthed(false);
      return false;
    }
  };

  const verifyKey = async (candidate) => {
    setAuthError(null);
    try {
      const res = await fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: candidate }),
      });
      if (!res.ok) throw new Error('Ruxsat yo‘q');
      setAdminKey(candidate);
      setAuthed(true);
      sessionStorage.setItem('asl_admin_key', candidate);
    } catch (err) {
      setAuthError(err.message);
      setAuthed(false);
    }
  };

  const loadData = useCallback(async () => {
    if (!authed || !adminKey) return;
    setLoading(true);
    try {
      const headers = { 'x-admin-key': adminKey };
      const [pRes, oRes, uRes, cRes] = await Promise.all([
        fetch('/api/products', { cache: 'no-store' }),
        fetch('/api/orders', { cache: 'no-store', headers }),
        fetch('/api/users', { cache: 'no-store', headers }),
        fetch('/api/categories', { cache: 'no-store' }),
      ]);
      const [pJson, oJson, uJson, cJson] = await Promise.all([
        pRes.json(),
        oRes.json(),
        uRes.json(),
        cRes.json(),
      ]);
      setProducts(pJson.products || []);
      setOrders(oJson.orders || []);
      setUsers(uJson.users || []);
      setCategories(cJson.categories || []);
    } catch (err) {
      showNotice(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [authed, adminKey]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Realtime SSE updates
  useEffect(() => {
    if (!authed) return;
    const es = new EventSource('/api/events');
    es.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.type === 'product.created' && msg.payload) {
          setProducts((prev) =>
            prev.some((p) => p.id === msg.payload.id) ? prev : [msg.payload, ...prev]
          );
        } else if (msg.type === 'product.updated' && msg.payload) {
          setProducts((prev) =>
            prev.map((p) => (p.id === msg.payload.id ? msg.payload : p))
          );
        } else if (msg.type === 'product.deleted' && msg.payload) {
          setProducts((prev) => prev.filter((p) => p.id !== msg.payload.id));
        } else if (msg.type === 'order.created' && msg.payload) {
          setOrders((prev) =>
            prev.some((o) => o.id === msg.payload.id) ? prev : [msg.payload, ...prev]
          );
          showNotice(`New order #${msg.payload.id} received!`);
        } else if (msg.type === 'order.updated' && msg.payload) {
          setOrders((prev) =>
            prev.map((o) => (o.id === msg.payload.id ? msg.payload : o))
          );
        } else if (msg.type === 'user.created' && msg.payload) {
          setUsers((prev) =>
            prev.some((u) => u.id === msg.payload.id) ? prev : [msg.payload, ...prev]
          );
        } else if (msg.type === 'category.created' && msg.payload) {
          setCategories((prev) =>
            prev.some((c) => c.slug === msg.payload.slug) ? prev : [...prev, msg.payload]
          );
        } else if (msg.type === 'category.updated' && msg.payload) {
          setCategories((prev) =>
            prev.map((c) =>
              c.slug === msg.payload.slug || c.id === msg.payload.id ? msg.payload : c
            )
          );
        } else if (msg.type === 'category.deleted' && msg.payload) {
          setCategories((prev) =>
            prev.filter((c) => c.slug !== msg.payload.slug && c.id !== msg.payload.id)
          );
        }
      } catch {
        // Ignore keepalive pings
      }
    };
    return () => es.close();
  }, [authed]);

  const activeOrdersCount = orders.filter((o) =>
    ['new', 'confirmed', 'shipped'].includes(o.status)
  ).length;

  const openCreate = () => {
    setEditingId(null);
    setUploadMeta(null);
    setCreatingInlineCat(false);
    setInlineCatName('');
    setForm({
      ...EMPTY_FORM,
      category: categories[0]?.slug || 'kurtka',
    });
    setFormOpen(true);
  };

  const openEdit = (p) => {
    setEditingId(p.id);
    setUploadMeta(null);
    setCreatingInlineCat(false);
    setInlineCatName('');
    setForm({
      title: p.title || '',
      category: p.category || categories[0]?.slug || 'kurtka',
      description: p.description || '',
      price_uzs: String(p.price_uzs ?? ''),
      compare_price_uzs: p.compare_price_uzs ? String(p.compare_price_uzs) : '',
      stock: String(p.stock ?? 0),
      sizes: (p.sizes || []).join(','),
      colors: (p.colors || []).map((c) => `${c.name}:${c.hex}`).join(', '),
      images: Array.isArray(p.images) && p.images.length > 0 ? p.images : ['/products/asl-wool-stone.jpg'],
      is_featured: Boolean(p.is_featured),
    });
    setFormOpen(true);
  };

  // Real File Picker Upload (<input type="file" accept="image/*">)
  const handleFileSelected = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setUploadMeta(null);

    try {
      const fd = new FormData();
      fd.append('file', file);

      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'x-admin-key': adminKey },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');

      setForm((prev) => ({ ...prev, images: [data.url] }));
      setUploadMeta(
        data.storage === 'supabase'
          ? `Uploaded to Supabase Storage (${file.name})`
          : `Ready for preview (${file.name})`
      );
      showNotice('Image uploaded');
    } catch (err) {
      showNotice(err.message, 'error');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const createAndSelectInlineCategory = async (rawName) => {
    const clean = String(rawName || '').trim();
    if (!clean || clean.length < 2) {
      throw new Error('Kategoriya nomi kamida 2 ta harf bo‘lsin');
    }
    const desiredSlug = slugify(clean);
    const existing = categories.find(
      (c) =>
        String(c.name || '').trim().toLowerCase() === clean.toLowerCase() ||
        String(c.slug || '').toLowerCase() === desiredSlug
    );
    if (existing) {
      setForm((prev) => ({ ...prev, category: existing.slug }));
      setCreatingInlineCat(false);
      setInlineCatName('');
      return existing.slug;
    }

    const res = await fetch('/api/categories', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-key': adminKey,
      },
      body: JSON.stringify({ name: clean, slug: desiredSlug }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Kategoriya saqlanmadi');

    setCategories((prev) =>
      prev.some((c) => c.slug === data.category.slug) ? prev : [...prev, data.category]
    );
    setForm((prev) => ({ ...prev, category: data.category.slug }));
    setCreatingInlineCat(false);
    setInlineCatName('');
    showNotice(`Kategoriya qo‘shildi: "${data.category.name}"`);
    return data.category.slug;
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      let selectedCategory = form.category;
      if (creatingInlineCat && inlineCatName.trim()) {
        selectedCategory = await createAndSelectInlineCategory(inlineCatName);
      }

      const payload = {
        title: form.title,
        category: selectedCategory,
        description: form.description,
        price_uzs: Number(form.price_uzs),
        compare_price_uzs: form.compare_price_uzs ? Number(form.compare_price_uzs) : null,
        stock: Number(form.stock),
        sizes: form.sizes.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean),
        colors: form.colors.split(',').map((s) => s.trim()).filter(Boolean),
        images: form.images.length > 0 ? form.images : ['/products/asl-wool-stone.jpg'],
        is_featured: form.is_featured,
      };

      const url = editingId ? `/api/products/${editingId}` : '/api/products';
      const method = editingId ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Save failed');

      setFormOpen(false);
      showNotice(editingId ? 'Product updated & synced live' : 'Product added & synced live');
      await loadData();
    } catch (err) {
      showNotice(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async (p) => {
    if (!confirm(`Delete "${p.title}"? This syncs to Web, Mini App & Bot immediately.`)) return;
    try {
      const res = await fetch(`/api/products/${p.id}`, {
        method: 'DELETE',
        headers: { 'x-admin-key': adminKey },
      });
      if (!res.ok) throw new Error('Delete failed');
      showNotice('Product deleted');
    } catch (err) {
      showNotice(err.message, 'error');
    }
  };

  const handleOrderStatus = async (orderId, status) => {
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error('Status update failed');
      showNotice(`Order ${orderId} → ${status}`);
    } catch (err) {
      showNotice(err.message, 'error');
    }
  };

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setCatSaving(true);
    try {
      const res = await fetch('/api/categories', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({
          name: catName.trim(),
          slug: (catSlug.trim() || slugify(catName)).toLowerCase(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create category');
      setCatName('');
      setCatSlug('');
      showNotice(`Category "${data.category.name}" added`);
    } catch (err) {
      showNotice(err.message, 'error');
    } finally {
      setCatSaving(false);
    }
  };

  const handleRenameCategory = async (c) => {
    const clean = renameValue.trim();
    if (!clean || clean.length < 2) return;
    try {
      const res = await fetch(`/api/categories/${encodeURIComponent(c.slug || c.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({ name: clean }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Rename failed');
      setRenamingSlug(null);
      setRenameValue('');
      showNotice(`Category renamed → "${data.category.name}"`);
    } catch (err) {
      showNotice(err.message, 'error');
    }
  };

  const handleDeleteCategory = async (c) => {
    const usedCount = products.filter((p) => p.category === (c.slug || c.id)).length;
    const warning =
      usedCount > 0
        ? `Diqqat: "${c.name}" kategoriyasida ${usedCount} ta mahsulot bor. Baribir o‘chirishni xohlaysizmi?`
        : `"${c.name}" kategoriyasini o‘chirasizmi?`;
    if (!confirm(warning)) return;
    try {
      const res = await fetch(`/api/categories/${encodeURIComponent(c.slug || c.id)}`, {
        method: 'DELETE',
        headers: { 'x-admin-key': adminKey },
      });
      if (!res.ok) throw new Error('Delete failed');
      showNotice(`Category "${c.name}" deleted`);
    } catch (err) {
      showNotice(err.message, 'error');
    }
  };

  if (!authed) {
    return (
      <div className="min-h-screen bg-obsidian flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-charcoal border border-slateBorder rounded-2xl p-8 shadow-monolith text-center space-y-5">
          <div className="flex flex-col items-center">
            <ACMonogram size={56} className="mb-4" />
            <h1 className="font-serif text-3xl text-offwhite">{BRAND.name}</h1>
            <p className="text-xs text-mist/60 mt-1.5 leading-relaxed">
              {verifying
                ? 'Telegram admin ruxsati tekshirilmoqda...'
                : 'Admin panelga faqat Telegram botdagi /start tugmasi orqali avtomatik kiriladi.'}
            </p>
          </div>

          {!verifying && (
            <div className="p-4 rounded-xl bg-obsidian border border-slateBorder flex items-center justify-center gap-2 text-xs text-stone">
              <Lock className="w-4 h-4 shrink-0" />
              <span>{authError || 'Faqat tasdiqlangan admin uchun'}</span>
            </div>
          )}

          <div className="pt-1">
            <Link
              href="/"
              className="inline-flex items-center justify-center h-11 px-6 rounded-xl bg-stone text-obsidian text-xs font-semibold uppercase tracking-[0.16em] hover:bg-offwhite transition-colors"
            >
              Do‘konga qaytish
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-obsidian text-offwhite">
      <header className="sticky top-0 z-40 bg-obsidian/90 backdrop-blur-xl border-b border-slateBorder">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="w-9 h-9 rounded-full border border-slateBorder flex items-center justify-center text-mist hover:text-offwhite hover:border-stone/50 transition-colors"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <ACMonogram size={34} />
            <div>
              <h1 className="font-serif text-xl leading-none">Salom admin 👋</h1>
              <p className="text-[10px] uppercase tracking-[0.2em] text-stone mt-0.5">
                {BRAND.name} Boshqaruv
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button
              type="button"
              onClick={loadData}
              className="h-9 px-3 rounded-lg bg-charcoal border border-slateBorder text-mist hover:text-offwhite flex items-center gap-1.5 text-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => {
                sessionStorage.removeItem('asl_admin_key');
                setAuthed(false);
                setAdminKey('');
              }}
              className="h-9 px-3 rounded-lg bg-charcoal border border-slateBorder text-mist hover:text-red-300 flex items-center gap-1.5 text-xs"
              aria-label="Logout"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {notice && (
          <div
            className={`px-4 py-3 rounded-xl border text-xs font-medium flex items-center gap-2 ${
              notice.tone === 'error'
                ? 'bg-red-950/50 border-red-900/50 text-red-200'
                : 'bg-stone/15 border-stone/40 text-stone'
            }`}
          >
            <Check className="w-4 h-4" />
            {notice.msg}
          </div>
        )}

        {/* Summary Metric Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            icon={<Users className="w-4 h-4 text-stone" />}
            label="Registered Users"
            value={users.length}
            sub="Verified accounts"
          />
          <MetricCard
            icon={<ShoppingBag className="w-4 h-4 text-stone" />}
            label="Total Orders"
            value={orders.length}
            sub="Web · Mini App · Bot"
          />
          <MetricCard
            icon={<Activity className="w-4 h-4 text-stone" />}
            label="Active / Checkout"
            value={activeOrdersCount}
            sub="New, confirmed & shipped"
          />
          <MetricCard
            icon={<Package className="w-4 h-4 text-stone" />}
            label="Catalog Models"
            value={products.length}
            sub={`${categories.length} categories`}
          />
        </section>

        {/* Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="inline-flex p-1 rounded-xl bg-charcoal border border-slateBorder overflow-x-auto">
            <TabButton active={tab === 'products'} onClick={() => setTab('products')}>
              <Package className="w-3.5 h-3.5" />
              Products ({products.length})
            </TabButton>
            <TabButton active={tab === 'categories'} onClick={() => setTab('categories')}>
              <Tags className="w-3.5 h-3.5" />
              Categories ({categories.length})
            </TabButton>
            <TabButton active={tab === 'orders'} onClick={() => setTab('orders')}>
              <ShoppingBag className="w-3.5 h-3.5" />
              Orders ({orders.length})
            </TabButton>
            <TabButton active={tab === 'users'} onClick={() => setTab('users')}>
              <Users className="w-3.5 h-3.5" />
              Users ({users.length})
            </TabButton>
          </div>

          {tab === 'products' && (
            <button
              type="button"
              onClick={openCreate}
              className="h-10 px-5 rounded-xl bg-stone text-obsidian text-xs font-semibold uppercase tracking-[0.15em] flex items-center justify-center gap-2 hover:bg-offwhite transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add Product
            </button>
          )}
        </div>

        {/* PRODUCTS TAB */}
        {tab === 'products' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {products.map((p) => (
              <div
                key={p.id}
                className="bg-charcoal border border-slateBorder rounded-2xl p-4 flex gap-4"
              >
                <div className="w-20 h-24 rounded-xl overflow-hidden bg-black border border-slateBorder/70 shrink-0">
                  <img
                    src={p.images?.[0] || '/products/asl-wool-stone.jpg'}
                    alt={p.title}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-serif text-lg text-offwhite truncate">
                        {p.title}
                      </h3>
                      {p.is_featured && (
                        <span className="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-stone/20 text-stone shrink-0">
                          Hero
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-offwhite tabular-nums mt-0.5">
                      {formatUZS(p.price_uzs)}
                    </p>
                    <p className="text-[11px] text-mist/55 mt-0.5 tabular-nums">
                      Stock: {p.stock} • {p.category}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => openEdit(p)}
                      className="flex-1 h-8 rounded-lg bg-obsidian border border-slateBorder text-[11px] text-mist hover:text-offwhite hover:border-stone/50 flex items-center justify-center gap-1"
                    >
                      <Pencil className="w-3 h-3" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteProduct(p)}
                      className="h-8 w-8 rounded-lg bg-obsidian border border-slateBorder text-mist/70 hover:text-red-300 hover:border-red-900/60 flex items-center justify-center"
                      aria-label="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* CATEGORIES TAB */}
        {tab === 'categories' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={handleCreateCategory}
              className="bg-charcoal border border-slateBorder rounded-2xl p-6 space-y-4 h-fit"
            >
              <div>
                <h2 className="font-serif text-2xl text-offwhite">New Category</h2>
                <p className="text-xs text-mist/55 mt-0.5">
                  Automatically appears in the product selector & storefront filters.
                </p>
              </div>
              <input
                required
                placeholder="Category name (e.g. Leather Jackets)"
                value={catName}
                onChange={(e) => {
                  const val = e.target.value;
                  setCatName(val);
                  setCatSlug(slugify(val));
                }}
                className="w-full h-11 px-3.5 rounded-xl bg-obsidian border border-slateBorder text-sm text-offwhite focus:outline-none focus:border-stone"
              />
              <input
                required
                placeholder="Slug (e.g. leather)"
                value={catSlug}
                onChange={(e) => setCatSlug(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-obsidian border border-slateBorder text-sm font-mono text-mist focus:outline-none focus:border-stone"
              />
              <button
                type="submit"
                disabled={catSaving}
                className="w-full h-11 rounded-xl bg-stone text-obsidian text-xs font-semibold uppercase tracking-[0.16em] hover:bg-offwhite transition-colors disabled:opacity-50"
              >
                {catSaving ? 'Adding...' : 'Add Category'}
              </button>
            </form>

            <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 h-fit">
              {categories.map((c) => {
                const usedCount = products.filter((p) => p.category === (c.slug || c.id)).length;
                const isRenaming = renamingSlug === (c.slug || c.id);
                return (
                  <div
                    key={c.slug || c.id}
                    className="bg-charcoal border border-slateBorder rounded-2xl p-4 flex items-center justify-between gap-3"
                  >
                    {isRenaming ? (
                      <div className="flex-1 flex items-center gap-2 min-w-0">
                        <input
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          className="flex-1 min-w-0 h-9 px-2.5 rounded-lg bg-obsidian border border-stone text-sm text-offwhite focus:outline-none"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => handleRenameCategory(c)}
                          className="h-9 w-9 rounded-lg bg-stone text-obsidian flex items-center justify-center shrink-0"
                          aria-label="Save name"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingSlug(null)}
                          className="h-9 w-9 rounded-lg bg-obsidian border border-slateBorder text-mist flex items-center justify-center shrink-0"
                          aria-label="Cancel rename"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="min-w-0">
                          <p className="font-serif text-xl text-offwhite truncate">{c.name}</p>
                          <p className="text-[11px] font-mono text-stone/85 truncate">
                            {c.slug} • {usedCount} ta
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingSlug(c.slug || c.id);
                              setRenameValue(c.name);
                            }}
                            className="h-9 w-9 rounded-lg bg-obsidian border border-slateBorder text-mist/70 hover:text-offwhite hover:border-stone/60 flex items-center justify-center"
                            aria-label="Rename category"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCategory(c)}
                            className="h-9 w-9 rounded-lg bg-obsidian border border-slateBorder text-mist/60 hover:text-red-500 hover:border-red-500/40 flex items-center justify-center"
                            aria-label="Delete category"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ORDERS TAB */}
        {tab === 'orders' && (
          <div className="space-y-3">
            {orders.length === 0 ? (
              <div className="bg-charcoal border border-slateBorder rounded-2xl p-12 text-center text-sm text-mist/55">
                No orders yet. Orders from Web, Mini App, and Telegram Bot appear here live.
              </div>
            ) : (
              orders.map((o) => (
                <div
                  key={o.id}
                  className="bg-charcoal border border-slateBorder rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs text-stone font-semibold">
                        {o.id}
                      </span>
                      <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-obsidian border border-slateBorder text-mist/70">
                        {o.source}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                          o.paymentStatus === 'paid'
                            ? 'bg-emerald-500/12 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                            : o.paymentStatus === 'rejected'
                            ? 'bg-red-500/12 border-red-500/40 text-red-700 dark:text-red-300'
                            : 'bg-goldSoft border-stone/45 text-stoneDark dark:text-stone'
                        }`}
                      >
                        {o.paymentStatus === 'paid'
                          ? 'To‘langan'
                          : o.paymentStatus === 'rejected'
                          ? 'Rad etilgan'
                          : 'Chek kutilmoqda'}
                      </span>
                      <span className="text-[11px] text-mist/45">
                        {new Date(o.created_at).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-offwhite">
                      {o.customer_name} • <span className="tabular-nums text-stone">{o.phone}</span>
                    </p>
                    <p className="text-xs text-mist/60">
                      {(o.items_json || [])
                        .map((i) => `${i.title} (${i.size}/${i.color}) ×${i.qty}`)
                        .join(' · ')}
                    </p>
                    {o.address && (
                      <p className="text-xs text-mist/70">
                        📍 {o.address}
                        {o.coordinates?.lat && o.coordinates?.lng && (
                          <a
                            href={`https://maps.google.com/?q=${o.coordinates.lat},${o.coordinates.lng}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="ml-2 text-stone hover:underline font-mono text-[10px]"
                          >
                            ({o.coordinates.lat.toFixed(4)}, {o.coordinates.lng.toFixed(4)})
                          </a>
                        )}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right">
                      <p className="text-[10px] uppercase tracking-wider text-mist/45">
                        Total
                      </p>
                      <p className="text-base font-semibold text-offwhite tabular-nums">
                        {formatUZS(o.total_uzs)}
                      </p>
                    </div>
                    <select
                      value={o.status}
                      onChange={(e) => handleOrderStatus(o.id, e.target.value)}
                      className="h-9 px-3 rounded-lg bg-obsidian border border-slateBorder text-xs text-offwhite focus:outline-none focus:border-stone"
                    >
                      {ORDER_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* USERS TAB */}
        {tab === 'users' && (
          <div className="space-y-3">
            {users.length === 0 ? (
              <div className="bg-charcoal border border-slateBorder rounded-2xl p-12 text-center text-sm text-mist/55">
                No registered users yet.
              </div>
            ) : (
              users.map((u) => (
                <div
                  key={u.id}
                  className="bg-charcoal border border-slateBorder rounded-2xl p-4 flex items-center justify-between gap-4"
                >
                  <div>
                    <p className="font-serif text-xl text-offwhite">{u.name}</p>
                    <p className="text-xs text-stone tabular-nums">{u.phone}</p>
                  </div>
                  <p className="text-[11px] text-mist/45 tabular-nums">
                    {new Date(u.created_at).toLocaleDateString()}
                  </p>
                </div>
              ))
            )}
          </div>
        )}
      </main>

      {/* Product Create/Edit Modal with Real File Picker */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-charcoal border border-slateBorder rounded-2xl p-6 shadow-monolith">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-serif text-2xl text-offwhite">
                {editingId ? 'Edit Product' : 'New Product'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="w-8 h-8 rounded-full border border-slateBorder flex items-center justify-center text-mist hover:text-offwhite"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-3.5">
              {/* Real Image File Picker + Live Preview */}
              <div className="bg-obsidian border border-dashed border-slateBorder rounded-xl p-4 flex items-center gap-4">
                <div className="w-20 h-24 rounded-lg bg-black border border-slateBorder/80 overflow-hidden shrink-0 flex items-center justify-center">
                  {form.images?.[0] ? (
                    <img
                      src={form.images[0]}
                      alt="Preview"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <ImageIcon className="w-6 h-6 text-mist/30" />
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-2">
                  <p className="text-xs font-medium text-offwhite">
                    Product Image
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileSelected}
                    className="hidden"
                    id="product-image-picker"
                  />
                  <label
                    htmlFor="product-image-picker"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-charcoal border border-slateBorder text-xs text-offwhite cursor-pointer hover:border-stone/60 transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5 text-stone" />
                    {uploading ? 'Uploading...' : 'Choose Image File'}
                  </label>
                  <p className="text-[10px] text-mist/45 truncate">
                    {uploadMeta || 'PNG/JPG up to 5 MB • Supabase Storage or instant preview'}
                  </p>
                </div>
              </div>

              <input
                required
                placeholder="Product Title (e.g. Stone Wool Field Jacket)"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full h-11 px-3.5 rounded-xl bg-obsidian border border-slateBorder text-sm text-offwhite focus:outline-none focus:border-stone"
              />

              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={creatingInlineCat ? '__new__' : form.category}
                    onChange={(e) => {
                      if (e.target.value === '__new__') {
                        setCreatingInlineCat(true);
                      } else {
                        setCreatingInlineCat(false);
                        setForm({ ...form, category: e.target.value });
                      }
                    }}
                    className="h-11 px-3 rounded-xl bg-obsidian border border-slateBorder text-sm text-offwhite focus:outline-none focus:border-stone"
                  >
                    {categories.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                    <option value="__new__">+ Yangi kategoriya</option>
                  </select>
                  <input
                    required
                    type="number"
                    min="0"
                    placeholder="Stock"
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: e.target.value })}
                    className="h-11 px-3.5 rounded-xl bg-obsidian border border-slateBorder text-sm text-offwhite tabular-nums focus:outline-none focus:border-stone"
                  />
                </div>

                {creatingInlineCat && (
                  <div className="flex items-center gap-2 p-2.5 rounded-xl bg-obsidian border border-stone/45">
                    <input
                      type="text"
                      value={inlineCatName}
                      onChange={(e) => setInlineCatName(e.target.value)}
                      placeholder="Yangi kategoriya (masalan: Puxovik)"
                      className="flex-1 min-w-0 h-9 px-3 rounded-lg bg-charcoal border border-slateBorder text-sm text-offwhite focus:outline-none focus:border-stone"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() =>
                        createAndSelectInlineCategory(inlineCatName).catch((err) =>
                          showNotice(err.message, 'error')
                        )
                      }
                      className="h-9 px-3.5 rounded-lg bg-ctaBg text-ctaText text-xs font-semibold shrink-0 hover:opacity-90"
                    >
                      Qo‘shish
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  type="number"
                  min="0"
                  placeholder="Price (UZS)"
                  value={form.price_uzs}
                  onChange={(e) => setForm({ ...form, price_uzs: e.target.value })}
                  className="h-11 px-3.5 rounded-xl bg-obsidian border border-slateBorder text-sm text-offwhite tabular-nums focus:outline-none focus:border-stone"
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Old Price (optional)"
                  value={form.compare_price_uzs}
                  onChange={(e) => setForm({ ...form, compare_price_uzs: e.target.value })}
                  className="h-11 px-3.5 rounded-xl bg-obsidian border border-slateBorder text-sm text-offwhite tabular-nums focus:outline-none focus:border-stone"
                />
              </div>

              <input
                placeholder="Sizes (comma separated: S,M,L,XL,XXL)"
                value={form.sizes}
                onChange={(e) => setForm({ ...form, sizes: e.target.value })}
                className="w-full h-11 px-3.5 rounded-xl bg-obsidian border border-slateBorder text-sm text-offwhite focus:outline-none focus:border-stone"
              />
              <input
                placeholder="Colors (Name:#hex, Name:#hex)"
                value={form.colors}
                onChange={(e) => setForm({ ...form, colors: e.target.value })}
                className="w-full h-11 px-3.5 rounded-xl bg-obsidian border border-slateBorder text-sm text-offwhite focus:outline-none focus:border-stone"
              />
              <textarea
                rows={3}
                placeholder="Description"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border border-slateBorder text-sm text-offwhite focus:outline-none focus:border-stone resize-none"
              />

              <label className="flex items-center gap-2.5 text-xs text-mist cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_featured}
                  onChange={(e) => setForm({ ...form, is_featured: e.target.checked })}
                  className="rounded border-slateBorder accent-stone"
                />
                Feature in Hero 3D Carousel
              </label>

              <button
                type="submit"
                disabled={saving || uploading}
                className="w-full h-12 rounded-xl bg-stone text-obsidian text-xs font-semibold uppercase tracking-[0.18em] hover:bg-offwhite transition-colors disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save & Sync Live'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function MetricCard({ icon, label, value, sub }) {
  return (
    <div className="bg-charcoal border border-slateBorder rounded-2xl p-5 flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-[10px] uppercase tracking-[0.2em] text-mist/55">
          {label}
        </span>
        {icon}
      </div>
      <p className="font-serif text-4xl text-offwhite tabular-nums leading-none">
        {value}
      </p>
      <p className="text-[11px] text-mist/45">{sub}</p>
    </div>
  );
}

function TabButton({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
        active ? 'bg-stone text-obsidian' : 'text-mist/70 hover:text-offwhite'
      }`}
    >
      {children}
    </button>
  );
}
