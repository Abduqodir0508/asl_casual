'use client';

import { Home, LayoutGrid, ShoppingBag, User } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useAuth } from './AuthProvider';

/**
 * Mobile-ONLY fixed bottom navigation bar (Uzum-style).
 * Strictly hidden on desktop/tablet (`md:hidden`).
 * Exactly 4 items: Glavniy, Katalog, Korzina, Profil.
 */
export function MobileBottomNav({
  activeTab = 'home',
  bagCount = 0,
  onSelectHome,
  onSelectCatalog,
  onOpenBag,
}) {
  const router = useRouter();
  const { isAuthenticated, openAuthModal } = useAuth();

  const handleProfile = () => {
    if (!isAuthenticated) {
      openAuthModal(() => router.push('/profile'));
      return;
    }
    router.push('/profile');
  };

  return (
    <nav
      aria-label="Mobile Navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-[60] bg-obsidian/98 backdrop-blur-xl border-t border-slateBorder px-2 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-4 h-16">
        <NavButton
          active={activeTab === 'home'}
          label="Glavniy"
          icon={<Home className="w-5 h-5" />}
          onClick={onSelectHome}
        />
        <NavButton
          active={activeTab === 'catalog'}
          label="Katalog"
          icon={<LayoutGrid className="w-5 h-5" />}
          onClick={onSelectCatalog}
        />
        <NavButton
          active={activeTab === 'bag'}
          label="Korzina"
          badge={bagCount}
          icon={<ShoppingBag className="w-5 h-5" />}
          onClick={onOpenBag}
        />
        <NavButton
          active={activeTab === 'profile'}
          label="Profil"
          icon={<User className="w-5 h-5" />}
          onClick={handleProfile}
        />
      </div>
    </nav>
  );
}

function NavButton({ active, label, icon, badge = 0, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative flex flex-col items-center justify-center gap-1 transition-colors ${
        active ? 'text-stone' : 'text-mist/55 active:text-offwhite'
      }`}
    >
      <div className="relative">
        {icon}
        {badge > 0 && (
          <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-stone text-obsidian text-[9px] font-bold flex items-center justify-center tabular-nums">
            {badge}
          </span>
        )}
      </div>
      <span className="text-[10px] font-medium tracking-wide">{label}</span>
    </button>
  );
}
