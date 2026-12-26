'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Plus,
  Pencil,
  Trash2,
  Package,
  ShoppingBag,
  Lock,
  LogOut,
  Check,
  X,
  RefreshCw,
} from 'lucide-react';
import { formatUZS, ORDER_STATUSES, CATEGORIES, BRAND } from '@asl/shared';
import { ACMonogram } from './ACMonogram';

const EMPTY_FORM = {
  title: '',
  category: 'kurtka',
  description: '',
  price_uzs: '',
  compare_price_uzs: '',
  stock: '10',
  sizes: 'S,M,L,XL,XXL',
  colors: 'Obsidian Black:#111317, Warm Stone:#9E9182',
  images: '/products/obsidian-classic.jpg',
  is_featured: true,
};

export function AdminPanel() {
  const [adminKey, setAdminKey] = useState('');
  const [keyInput, setKeyInput] = useState('');
  const [authed, setAuthed] = useState(false);
  const [authError, setAuthError] = useState(null);

  const [tab, setTab] = useState('products');
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState(null);

  const [editingId, setEditingId] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const showNotice = (msg, tone = 'ok') => {
    setNotice({ msg, tone });
    setTimeout(() => setNotice(null), 2800);
  };

  // Restore saved key
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem('asl_admin_key');
      if (saved) verifyKey(saved);
    } catch {
      // Ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const verifyKey = async (candidate) => {
    setAuthError(null);
    try {
      const res = await fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: candidate }),
      });
      if (!res.ok) throw new Error('Invalid admin key');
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
      const [pRes, oRes] = await Promise.all([
        fetch('/api/products', { cache: 'no-store' }),
        fetch('/api/orders', {
          cache: 'no-store',
          headers: { 'x-admin-key': adminKey },
        }),
      ]);
      const pJson = await pRes.json();
      const oJson = await oRes.json();
      setProducts(pJson.products || []);
      setOrders(oJson.orders || []);
    } catch (err) {
      showNotice(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [authed, adminKey]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Subscribe to SSE realtime events so Telegram Bot edits show instantly here too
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
        }
      } catch {
        // Ignore ping
      }
    };
    return () => es.close();
  }, [authed]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEdit = (p) => {
    setEditingId(p.id);
    setForm({
      title: p.title || '',
      category: p.category || 'kurtka',
      description: p.description || '',
      price_uzs: String(p.price_uzs ?? ''),
      compare_price_uzs: p.compare_price_uzs ? String(p.compare_price_uzs) : '',
      stock: String(p.stock ?? 0),
      sizes: (p.sizes || []).join(','),
      colors: (p.colors || []).map((c) => `${c.name}:${c.hex}`).join(', '),
      images: (p.images || []).join(', '),
      is_featured: Boolean(p.is_featured),
    });
    setFormOpen(true);
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        title: form.title,
        category: form.category,
        description: form.description,
        price_uzs: Number(form.price_uzs),
        compare_price_uzs: form.compare_price_uzs ? Number(form.compare_price_uzs) : null,
        stock: Number(form.stock),
        sizes: form.sizes.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean),
        colors: form.colors.split(',').map((s) => s.trim()).filter(Boolean),
        images: form.images.split(',').map((s) => s.trim()).filter(Boolean),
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

  if (!authed) {
    return (
      <div className="min-h-screen bg-obsidian flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-charcoal border border-slateBorder rounded-2xl p-8 shadow-monolith">
          <div className="flex flex-col items-center text-center mb-7">
            <ACMonogram size={56} useImage className="mb-4" />
            <h1 className="font-serif text-3xl text-offwhite">
              {BRAND.name} Admin
            </h1>
            <p className="text-xs text-mist/55 mt-1">
              Changes sync instantly to Web, Mini App & Telegram Bot
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              verifyKey(keyInput);
            }}
            className="space-y-4"
          >
            <div className="relative">
              <Lock className="w-4 h-4 text-mist/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder="ADMIN_API_KEY"
                className="w-full h-12 pl-10 pr-4 rounded-xl bg-obsidian border border-slateBorder text-sm text-offwhite placeholder:text-mist/35 focus:outline-none focus:border-stone"
              />
            </div>

            {authError && (
              <p className="text-xs text-red-300 bg-red-950/40 border border-red-900/50 rounded-lg px-3 py-2">
                {authError}
              </p>
            )}

            <button
              type="submit"
              className="w-full h-12 rounded-xl bg-stone text-obsidian text-xs font-semibold uppercase tracking-[0.18em] hover:bg-offwhite transition-colors"
            >
              Unlock Console
            </button>
          </form>

          <p className="text-[11px] text-mist/40 text-center mt-5">
            Default local key: <code className="text-stone">asl_admin_change_me_2026</code>
          </p>

          <div className="mt-5 text-center">
            <Link href="/" className="text-xs text-mist/60 hover:text-offwhite">
              ← Back to Storefront
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-obsidian text-offwhite">
      {/* Header */}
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
            <div>
              <h1 className="font-serif text-xl leading-none">ASL CASUAL Admin</h1>
              <p className="text-[10px] uppercase tracking-[0.2em] text-stone mt-0.5">
                Live Sync Active
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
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
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Notice Banner */}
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

        {/* Stats + Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="inline-flex p-1 rounded-xl bg-charcoal border border-slateBorder">
            <button
              type="button"
              onClick={() => setTab('products')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors ${
                tab === 'products'
                  ? 'bg-stone text-obsidian'
                  : 'text-mist/70 hover:text-offwhite'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              Products ({products.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('orders')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors ${
                tab === 'orders'
                  ? 'bg-stone text-obsidian'
                  : 'text-mist/70 hover:text-offwhite'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              Orders ({orders.length})
            </button>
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
                <div className="w-20 h-24 rounded-xl overflow-hidden bg-obsidian border border-slateBorder/70 shrink-0">
                  <img
                    src={p.images?.[0] || '/products/obsidian-classic.jpg'}
                    alt={p.title}
                    className="w-full h-full object-cover"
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
      </main>

      {/* Product Create/Edit Modal */}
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
              <input
                required
                placeholder="Product Title (e.g. Obsidian Classic Kurtka)"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full h-11 px-3.5 rounded-xl bg-obsidian border border-slateBorder text-sm text-offwhite focus:outline-none focus:border-stone"
              />

              <div className="grid grid-cols-2 gap-3">
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="h-11 px-3 rounded-xl bg-obsidian border border-slateBorder text-sm text-offwhite focus:outline-none focus:border-stone"
                >
                  {CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.uz}
                    </option>
                  ))}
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
              <input
                placeholder="Image URLs (comma separated)"
                value={form.images}
                onChange={(e) => setForm({ ...form, images: e.target.value })}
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
                disabled={saving}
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
