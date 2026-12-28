import Script from 'next/script';
import './globals.css';
import { ThemeProvider } from '@/components/ThemeProvider';
import { TelegramProvider } from '@/components/TelegramProvider';
import { AuthProvider } from '@/components/AuthProvider';
import { CookieBanner } from '@/components/CookieBanner';
import { ErrorBoundary } from '@/components/ErrorBoundary';

export const metadata = {
  title: 'ASL CASUAL — Premium Menswear & Outerwear',
  description:
    'Erkaklar uchun premium kurtkalar va klassik kundalik ustki kiyimlar. Xitoydan import. Buyurtma: +998 (94) 889-44-02.',
  icons: {
    icon: [{ url: '/brand/ac-monogram.jpg', type: 'image/jpeg' }],
    apple: [{ url: '/brand/ac-monogram.jpg', type: 'image/jpeg' }],
  },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: '#F5EFE6',
};

// Runs synchronously before first paint to prevent theme flash (FOUC)
const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('asl_casual_theme');if(t==='dark'){document.documentElement.classList.add('dark');}else{document.documentElement.classList.remove('dark');}}catch(e){}})();`;

export default function RootLayout({ children }) {
  return (
    <html lang="uz" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-obsidian text-offwhite font-sans antialiased selection:bg-stone/30 selection:text-offwhite min-h-screen overflow-x-hidden">
        <Script
          src="https://telegram.org/js/telegram-web-app.js"
          strategy="beforeInteractive"
        />
        <ErrorBoundary>
          <ThemeProvider>
            <TelegramProvider>
              <AuthProvider>
                {children}
                <CookieBanner />
              </AuthProvider>
            </TelegramProvider>
          </ThemeProvider>
        </ErrorBoundary>
      </body>
    </html>
  );
}
