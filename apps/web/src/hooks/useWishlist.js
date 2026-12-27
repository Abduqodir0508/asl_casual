'use client';

import { useState, useEffect, useCallback } from 'react';

const WISHLIST_STORAGE_KEY = 'asl_casual_wishlist_v1';

/**
 * Saved / Favorites (Izbranniy / Sevimlilar) hook persisted to localStorage.
 * Works immediately even before sign-in so shoppers can bookmark jackets for later.
 */
export function useWishlist() {
  const [ids, setIds] = useState([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(WISHLIST_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setIds(parsed);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(ids));
    } catch {
      // Ignore storage errors
    }
  }, [ids]);

  const toggleWishlist = useCallback((productId) => {
    if (!productId) return;
    setIds((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId]
    );
  }, []);

  const isWishlisted = useCallback(
    (productId) => ids.includes(productId),
    [ids]
  );

  return {
    wishlistIds: ids,
    wishlistCount: ids.length,
    toggleWishlist,
    isWishlisted,
  };
}
