'use client';

import { useEffect, useState, useCallback, useRef } from 'react';

export function useRealtimeProducts(initialProducts = []) {
  const [products, setProducts] = useState(initialProducts);
  const [loading, setLoading] = useState(initialProducts.length === 0);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState(null);
  const [lastEvent, setLastEvent] = useState(null);
  const retryRef = useRef(null);

  const fetchProducts = useCallback(async () => {
    try {
      const res = await fetch('/api/products', { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to load catalog');
      const data = await res.json();
      setProducts(data.products || []);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialProducts.length === 0) {
      fetchProducts();
    }

    let es;
    let closed = false;

    const connect = () => {
      if (closed) return;
      try {
        es = new EventSource('/api/events');

        es.onopen = () => {
          setConnected(true);
        };

        es.onmessage = (evt) => {
          try {
            const msg = JSON.parse(evt.data);
            if (msg.type === 'connected') {
              setConnected(true);
              return;
            }
            setLastEvent(msg);

            if (msg.type === 'product.created' && msg.payload) {
              setProducts((prev) => {
                if (prev.some((p) => p.id === msg.payload.id)) return prev;
                return [msg.payload, ...prev];
              });
            } else if (msg.type === 'product.updated' && msg.payload) {
              setProducts((prev) =>
                prev.map((p) => (p.id === msg.payload.id ? msg.payload : p))
              );
            } else if (msg.type === 'product.deleted' && msg.payload) {
              setProducts((prev) => prev.filter((p) => p.id !== msg.payload.id));
            }
          } catch {
            // Ignore malformed keepalive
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
  }, [fetchProducts, initialProducts.length]);

  return {
    products,
    loading,
    connected,
    error,
    lastEvent,
    refresh: fetchProducts,
  };
}
