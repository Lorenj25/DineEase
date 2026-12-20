import { Menu, ShoppingBag, X } from 'lucide-react';
import { useState } from 'react';
import type { UserProfile } from '../lib/domain';

export type AppView = 'menu' | 'reserve' | 'orders' | 'account' | 'manage';

interface TopNavProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  cartCount: number;
  onOpenCart: () => void;
  user: UserProfile | null;
}

export function TopNav({ activeView, onNavigate, cartCount, onOpenCart, user }: TopNavProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'menu', label: 'Menu' },
    { id: 'reserve', label: 'Reserve' },
    { id: 'orders', label: 'Orders' },
    {
      id: 'manage',
      label: user && (user.role === 'admin' || user.role === 'staff') ? 'Console' : 'Manage',
    },
    { id: 'account', label: user ? 'Profile' : 'Sign In' },
  ];

  const handleSelect = (view: AppView) => {
    onNavigate(view);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#E6DDD0] bg-[#FAF8F4]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single wordmark */}
        <button
          type="button"
          onClick={() => handleSelect('menu')}
          className="font-display cursor-pointer whitespace-nowrap shrink-0 text-2xl font-semibold tracking-tight text-[#2C1E16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C86026] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF8F4]"
        >
          DineEase
        </button>

        {/* Zone 2: Clean single-line text navigation */}
        <nav aria-label="Main navigation" className="hidden items-center gap-7 md:flex">
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`relative cursor-pointer whitespace-nowrap shrink-0 py-1 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C86026] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF8F4] ${
                  active ? 'text-[#2C1E16]' : 'text-[#6E5A4C] hover:text-[#2C1E16]'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute right-0 -bottom-0.5 left-0 h-[1.5px] bg-[#C86026]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenCart}
            aria-label={`Open shopping cart, ${cartCount} items`}
            className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap shrink-0 rounded-md bg-[#2C1E16] px-4 py-2 text-sm font-medium text-[#FAF8F4] transition-colors duration-150 hover:bg-[#4A372B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C86026] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF8F4]"
          >
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            <span>Cart</span>
            <span className="font-mono tabular-nums text-[#F5C6A5]">{cartCount}</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-md border border-[#E6DDD0] text-[#2C1E16] md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-[#E6DDD0] bg-[#FAF8F4] px-4 py-3 md:hidden"
        >
          <div className="flex flex-col gap-1">
            {navItems.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  className={`flex h-11 cursor-pointer items-center justify-between rounded-md px-3 text-left text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[#F2ECE2] text-[#2C1E16]'
                      : 'text-[#6E5A4C] hover:bg-[#F2ECE2]/60 hover:text-[#2C1E16]'
                  }`}
                >
                  <span>{item.label}</span>
                  {active && <span className="text-xs text-[#C86026]">Active</span>}
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
}
