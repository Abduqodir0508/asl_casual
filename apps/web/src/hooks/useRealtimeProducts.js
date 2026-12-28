'use client';

import { useEffect, useState, useCallback, useRef } from 'react';

/**
 * Realtime catalog sync hook.
 * Strictly reacts to explicit remote/admin CRUD events (`product.*`, `category.*`)
 * so local UI state (like active carousel slide index or auto-rotate timers)
 * never jumps or fights across tabs/sessions.
 */
export function useRealtimeProducts(initialProducts = [], initialCategories = []) {
  const [products, setProducts] = useState(initialProducts);
  const [categories, setCategories] = useState(initialCategories);
  const [loading, setLoading] = useState(initialProducts.length === 0);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState(null);
  const retryRef = useRef(null);

  const fetchProducts = useCallback(async () => {
    try {
      const [pRes, cRes] = await Promise.all([
        fetch('/api/products', { cache: 'no-store' }),
        fetch('/api/categories', { cache: 'no-store' }),
      ]);
      if (!pRes.ok) throw new Error('Failed to load catalog');
      const pData = await pRes.json();
      setProducts(pData.products || []);
      if (cRes.ok) {
        const cData = await cRes.json();
        setCategories(cData.categories || []);
      }
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialProducts.length === 0 || initialCategories.length === 0) {
      fetchProducts();
    }

    let es;
    let closed = false;

    const connect = () => {
      if (closed) return;
      try {
        es = new EventSource('/api/events');

        es.onopen = () => setConnected(true);

        es.onmessage = (evt) => {
          try {
            const msg = JSON.parse(evt.data);
            if (msg.type === 'connected') {
              setConnected(true);
              return;
            }

            // Only apply explicit remote/admin catalog mutations
            if (msg.type === 'product.created' && msg.payload) {
              setProducts((prev) =>
                prev.some((p) => p.id === msg.payload.id)
                  ? prev
                  : [...prev, msg.payload]
              );
            } else if (msg.type === 'product.updated' && msg.payload) {
              setProducts((prev) =>
                prev.map((p) => (p.id === msg.payload.id ? msg.payload : p))
              );
            } else if (msg.type === 'product.deleted' && msg.payload) {
              setProducts((prev) => prev.filter((p) => p.id !== msg.payload.id));
            } else if (msg.type === 'category.created' && msg.payload) {
              setCategories((prev) =>
                prev.some((c) => c.slug === msg.payload.slug)
                  ? prev
                  : [...prev, msg.payload]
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
            // Ignore malformed keepalive chunks
          }
        };

        es.onerror = () => {
          setConnected(false);
          es.close();
          if (!closed) {
            retryRef.current = setTimeout(connect, 4000);
          }
        };
      } catch {
        setConnected(false);
      }
    };

    connect();

    return () => {
      closed = true;
      if (retryRef.current) clearTimeout(retryRef.current);
      if (es) es.close();
    };
  }, [fetchProducts, initialProducts.length, initialCategories.length]);

  return {
    products,
    categories,
    loading,
    connected,
    error,
    refresh: fetchProducts,
  };
}
