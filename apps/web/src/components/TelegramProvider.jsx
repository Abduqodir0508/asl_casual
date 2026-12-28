'use client';

import { createContext, useContext, useEffect, useState, useCallback } from 'react';

const TelegramContext = createContext({
  isMiniApp: false,
  tgUser: null,
  webApp: null,
  haptic: () => {},
});

export function TelegramProvider({ children }) {
  const [state, setState] = useState({
    isMiniApp: false,
    tgUser: null,
    webApp: null,
  });

  useEffect(() => {
    const init = () => {
      const wa = typeof window !== 'undefined' ? window.Telegram?.WebApp : null;
      if (!wa) return false;

      const isInsideTelegram = Boolean(wa.initData && wa.initData.length > 0);
      try {
        wa.ready?.();
        wa.expand?.();
        const saved = localStorage.getItem('asl_casual_theme');
        const bg = saved === 'dark' ? '#0B0C0E' : '#F5EFE6';
        wa.setHeaderColor?.(bg);
        wa.setBackgroundColor?.(bg);
      } catch {
        // Ignore older Telegram client warnings
      }

      setState({
        isMiniApp: isInsideTelegram,
        tgUser: wa.initDataUnsafe?.user || null,
        webApp: wa,
      });
      return true;
    };

    if (!init()) {
      const onLoad = () => init();
      window.addEventListener('load', onLoad, { once: true });
      return () => window.removeEventListener('load', onLoad);
    }
  }, []);

  const haptic = useCallback(
    (type = 'light') => {
      try {
        if (!state.webApp?.HapticFeedback) return;
        if (type === 'success' || type === 'error' || type === 'warning') {
          state.webApp.HapticFeedback.notificationOccurred(type);
        } else {
          state.webApp.HapticFeedback.impactOccurred(type);
        }
      } catch {
        // Safe no-op outside Telegram
      }
    },
    [state.webApp]
  );

  return (
    <TelegramContext.Provider value={{ ...state, haptic }}>
      {children}
    </TelegramContext.Provider>
  );
}

export function useTelegram() {
  return useContext(TelegramContext);
}
