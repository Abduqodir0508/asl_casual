const API_BASE = (process.env.API_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const ADMIN_KEY = process.env.ADMIN_API_KEY || 'asl_admin_change_me_2026';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'x-admin-key': ADMIN_KEY,
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `API ${res.status}: ${path}`);
  }
  return data;
}

export const api = {
  baseUrl: API_BASE,

  async listProducts(params = {}) {
    const qs = new URLSearchParams(params).toString();
    const data = await request(`/api/products${qs ? `?${qs}` : ''}`);
    return data.products || [];
  },

  async createProduct(payload) {
    const data = await request('/api/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return data.product;
  },

  async updateProduct(idOrSlug, payload) {
    const data = await request(`/api/products/${encodeURIComponent(idOrSlug)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return data.product;
  },

  async deleteProduct(idOrSlug) {
    const data = await request(`/api/products/${encodeURIComponent(idOrSlug)}`, {
      method: 'DELETE',
    });
    return data.deleted;
  },

  async listOrders(tgUserId) {
    const qs = tgUserId ? `?tg_user_id=${encodeURIComponent(tgUserId)}` : '';
    const data = await request(`/api/orders${qs}`);
    return data.orders || [];
  },

  async createOrder(payload) {
    const data = await request('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return data.order;
  },

  async updateOrderStatus(orderId, status) {
    const data = await request(`/api/orders/${encodeURIComponent(orderId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    return data.order;
  },
};
