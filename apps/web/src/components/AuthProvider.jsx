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
  updateUserPhone: () => {},
  logout: () => {},
});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [hydrated, setHydrated] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);
  const [externalError, setExternalError] = useState(null);
  const [isProtectedRoute, setIsProtectedRoute] = useState(false);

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

  useEffect(() => {
    const path = window.location.pathname;
    const isExempt =
      path.startsWith('/console-ac9') ||
      path.startsWith('/privacy-policy') ||
      path.startsWith('/admin');
    setIsProtectedRoute(!isExempt);

    // 1. Handle Google OAuth callback redirect params
    const params = new URLSearchParams(window.location.search);
    const gToken = params.get('google_token');
    const gUserRaw = params.get('google_user');
    const authErr = params.get('auth_error');

    if (gToken && gUserRaw) {
      try {
        const gUser = JSON.parse(gUserRaw);
        persistAuth(gUser, gToken);
        setModalOpen(false);
        window.history.replaceState({}, '', window.location.pathname);
        setHydrated(true);
        return;
      } catch {
        // Fall through
      }
    }

    if (authErr) {
      const detail = params.get('detail');
      const messages = {
        google_not_configured:
          'Google OAuth hali serverda sozlanmagan (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET kerak).',
        google_cancelled: 'Google orqali kirish bekor qilindi.',
        google_state_mismatch: 'Xavfsizlik tekshiruvi muvaffaqiyatsiz. Qayta urinib ko‘ring.',
        google_token_exchange: `Google token almashinuvi xatosi${detail ? `: ${detail}` : ''}`,
        google_profile_fetch: `Google profilini olishda xatolik${detail ? `: ${detail}` : ''}`,
        google_db_upsert: `Bazaga saqlashda xatolik (MongoDB)${detail ? `: ${detail}` : ''}`,
        google_failed: 'Google orqali kirishda xatolik yuz berdi.',
      };
      setExternalError(
        messages[authErr] ||
          `Google kirish xatosi (${authErr}${detail ? `: ${detail}` : ''})`
      );
      window.history.replaceState({}, '', window.location.pathname);
    }

    // 2. Restore saved session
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

    // Mandatory auth gate on storefront/Mini App when unauthenticated
    if (!hasSession && !isExempt) {
      setModalOpen(true);
    }
    setHydrated(true);
  }, [persistAuth]);

  const openAuthModal = useCallback((onAuthenticatedCallback = null) => {
    setExternalError(null);
    if (typeof onAuthenticatedCallback === 'function') {
      setPendingAction(() => onAuthenticatedCallback);
    } else {
      setPendingAction(null);
    }
    setModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    // Strictly prevent closing if user is unauthenticated on storefront
    if (!user && isProtectedRoute) return;
    setModalOpen(false);
    setPendingAction(null);
  }, [user, isProtectedRoute]);

  const handleAuthenticated = useCallback(
    (authedUser, authedToken) => {
      persistAuth(authedUser, authedToken);
      setExternalError(null);
      setModalOpen(false);
      const cb = pendingAction;
      setPendingAction(null);
      if (typeof cb === 'function') {
        setTimeout(() => cb(authedUser), 40);
      }
    },
    [pendingAction, persistAuth]
  );

  const updateUserPhoneLocal = useCallback((nextPhone) => {
    setUser((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, phone: nextPhone };
      try {
        const raw = localStorage.getItem(AUTH_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        localStorage.setItem(
          AUTH_STORAGE_KEY,
          JSON.stringify({ ...parsed, user: updated })
        );
      } catch {
        // Ignore storage errors
      }
      return updated;
    });
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    setToken(null);
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // Ignore
    }
    if (isProtectedRoute) {
      setModalOpen(true);
    }
  }, [isProtectedRoute]);

  const mandatoryGate = hydrated && !user && isProtectedRoute;

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(user && token),
        openAuthModal,
        closeAuthModal,
        updateUserPhone: updateUserPhoneLocal,
        logout,
      }}
    >
      {children}
      <AuthModal
        open={modalOpen || mandatoryGate}
        required={mandatoryGate}
        externalError={externalError}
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
