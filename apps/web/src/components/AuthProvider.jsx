'use client';

import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { AuthModal } from './AuthModal';

const AUTH_STORAGE_KEY = 'asl_casual_auth_v1';

const AuthContext = createContext({
  user: null,
  token: null,
  isAuthenticated: false,
  openAuthModal: () => {},
  closeAuthModal: () => {},
  logout: () => {},
});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);

  useEffect(() => {
    let hasSession = false;
    try {
      const raw = localStorage.getItem(AUTH_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.user && parsed?.token) {
          setUser(parsed.user);
          setToken(parsed.token);
          hasSession = true;
        }
      }
    } catch {
      // Ignore storage errors
    }

    // Show login/register modal once per session on storefront entry if unauthenticated
    try {
      const path = window.location.pathname;
      const alreadyPrompted = sessionStorage.getItem('asl_auth_prompted_v1');
      const isPublicStore = path === '/' || path === '/miniapp';
      if (!hasSession && isPublicStore && !alreadyPrompted) {
        sessionStorage.setItem('asl_auth_prompted_v1', '1');
        setTimeout(() => setModalOpen(true), 250);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const persistAuth = useCallback((nextUser, nextToken) => {
    setUser(nextUser);
    setToken(nextToken);
    try {
      localStorage.setItem(
        AUTH_STORAGE_KEY,
        JSON.stringify({ user: nextUser, token: nextToken })
      );
    } catch {
      // Ignore storage errors
    }
  }, []);

  const openAuthModal = useCallback((onAuthenticatedCallback = null) => {
    if (typeof onAuthenticatedCallback === 'function') {
      setPendingAction(() => onAuthenticatedCallback);
    } else {
      setPendingAction(null);
    }
    setModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setModalOpen(false);
    setPendingAction(null);
  }, []);

  const handleAuthenticated = useCallback(
    (authedUser, authedToken) => {
      persistAuth(authedUser, authedToken);
      setModalOpen(false);
      const cb = pendingAction;
      setPendingAction(null);
      if (typeof cb === 'function') {
        setTimeout(() => cb(authedUser), 40);
      }
    },
    [pendingAction, persistAuth]
  );

  const logout = useCallback(() => {
    setUser(null);
    setToken(null);
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(user && token),
        openAuthModal,
        closeAuthModal,
        logout,
      }}
    >
      {children}
      <AuthModal
        open={modalOpen}
        hasPendingItem={Boolean(pendingAction)}
        onClose={closeAuthModal}
        onSuccess={handleAuthenticated}
      />
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
