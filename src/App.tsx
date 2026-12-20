import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import {
  formatPHP,
  type CartItem,
  type Category,
  type MenuItem,
  type NotificationRecord,
  type OrderRecord,
  type RestaurantTable,
  type UserProfile,
} from './lib/domain';
import { api, setAuthToken } from './lib/api';
import { TopNav, type AppView } from './components/TopNav';
import { FoodImage } from './components/FoodImage';
import { CartDrawer } from './components/CartDrawer';
import { ReservationView } from './components/ReservationView';
import { OrdersView } from './components/OrdersView';
import { AuthPanel } from './components/AuthPanel';
import { AdminConsole } from './components/AdminConsole';
import { SchemaDocsPanel } from './components/SchemaDocsPanel';

const HERO_IMAGE = '/src/assets/images/hero_dining_table_1797757153306.jpg';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('menu');
  const [showPublicDocs, setShowPublicDocs] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState('');

  const [selectedCategoryId, setSelectedCategoryId] = useState<number | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [recentOrder, setRecentOrder] = useState<OrderRecord | null>(null);
  const [toastMessage, setToastMessage] = useState('');

  const [user, setUser] = useState<UserProfile | null>(null);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);

  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    setCatalogError('');
    try {
      const [catRes, menuRes, tableRes, authRes] = await Promise.all([
        api.getCategories(),
        api.getMenu(),
        api.getTables(),
        api.getAuthStatus(),
      ]);
      setCategories(catRes.categories.filter((c) => c.isActive));
      setMenuItems(menuRes.items);
      setTables(tableRes.tables);
      setNeedsAdminSetup(authRes.needsAdminSetup);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Unable to load the restaurant menu.');
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const filteredMenu = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (selectedCategoryId !== 'all' && item.categoryId !== selectedCategoryId) return false;
      if (q) {
        const cat = categories.find((c) => c.id === item.categoryId);
        const hay = `${item.name} ${item.description} ${cat?.name ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [menuItems, categories, selectedCategoryId, searchQuery]);

  const cartCount = useMemo(
    () => cart.reduce((sum, entry) => sum + entry.quantity, 0),
    [cart],
  );

  const handleAddToCart = (dish: MenuItem) => {
    setCart((prev) => {
      const existing = prev.find((entry) => entry.menuItem.id === dish.id);
      if (existing) {
        return prev.map((entry) =>
          entry.menuItem.id === dish.id ? { ...entry, quantity: entry.quantity + 1 } : entry,
        );
      }
      return [...prev, { menuItem: dish, quantity: 1 }];
    });
    showToast(`Added ${dish.name} to cart.`);
  };

  const handleUpdateQty = (menuItemId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((entry) =>
          entry.menuItem.id === menuItemId
            ? { ...entry, quantity: entry.quantity + delta }
            : entry,
        )
        .filter((entry) => entry.quantity > 0),
    );
  };

  const handleRemoveItem = (menuItemId: number) => {
    setCart((prev) => prev.filter((entry) => entry.menuItem.id !== menuItemId));
  };

  const handleOrderPlaced = (order: OrderRecord, _notification: NotificationRecord) => {
    setRecentOrder(order);
    showToast(`Order ${order.orderNumber} submitted.`);
  };

  const handleAuthenticated = (
    profile: UserProfile,
    _token: string,
    adminJustClaimed?: boolean,
  ) => {
    setUser(profile);
    if (adminJustClaimed) {
      setNeedsAdminSetup(false);
    }
    if (profile.role === 'admin' || profile.role === 'staff') {
      setActiveView('manage');
    } else {
      setActiveView('orders');
    }
  };

  const handleSignOut = () => {
    setAuthToken(null);
    setUser(null);
    setActiveView('menu');
    showToast('Signed out.');
  };

  const getCategoryLabel = (id: number) => categories.find((c) => c.id === id)?.name || 'Kitchen';

  const scrollToMenu = () => {
    const el = document.getElementById('menu-catalog');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#2C1E16]">
      <TopNav
        activeView={activeView}
        onNavigate={(view) => {
          setShowPublicDocs(false);
          setActiveView(view);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
        user={user}
      />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-md bg-[#2C1E16] px-4 py-2.5 text-sm font-medium text-[#FAF8F4] shadow-lg"
        >
          {toastMessage}
        </div>
      )}

      {/* MAIN VIEWS */}
      {showPublicDocs ? (
        <main className="mx-auto max-w-[1240px] px-4 py-12 sm:px-6 lg:px-8">
          <div className="mb-6">
            <button
              type="button"
              onClick={() => setShowPublicDocs(false)}
              className="cursor-pointer text-xs font-medium text-[#C86026] hover:underline"
            >
              ← Back to Restaurant Storefront
            </button>
          </div>
          <SchemaDocsPanel />
        </main>
      ) : activeView === 'menu' ? (
        <main>
          {/* Editorial Split Hero */}
          <section className="mx-auto max-w-[1240px] px-4 pt-10 pb-8 sm:px-6 lg:px-8 lg:pt-14">
            <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
              <div className="flex flex-col justify-center lg:col-span-6">
                <p className="text-xs font-medium tracking-wide text-[#C86026]">
                  Contemporary Filipino Bistro
                </p>
                <h1 className="font-display mt-3 text-[clamp(2.25rem,4vw,3.75rem)] font-semibold leading-[1.08] tracking-tight text-[#2C1E16]">
                  Seasonal plates, ordered online or served at your table.
                </h1>
                <p className="mt-5 max-w-lg text-base leading-relaxed text-[#6E5A4C]">
                  Slow-braised heirloom recipes, line-caught seafood, and small-batch cafe pours.
                  Order ahead for pickup, dine in from your table, or reserve an evening seating.
                </p>
                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={scrollToMenu}
                    className="cursor-pointer whitespace-nowrap rounded-md bg-[#C86026] px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-[#AD4F1C]"
                  >
                    Explore Menu
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('reserve')}
                    className="cursor-pointer whitespace-nowrap rounded-md border border-[#2C1E16] px-6 py-3 text-sm font-medium text-[#2C1E16] transition-colors hover:bg-[#F2ECE2]"
                  >
                    Reserve a Table
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="h-full overflow-hidden rounded-lg bg-[#F2ECE2]">
                  <img
                    src={HERO_IMAGE}
                    alt="DineEase warm walnut dining table set under terracotta pendant lighting"
                    referrerPolicy="no-referrer"
                    className="h-72 w-full object-cover sm:h-96 lg:h-full lg:min-h-[420px]"
                  />
                </div>
              </div>
            </div>

            {/* 4-column restaurant facts strip below hero split */}
            <div className="mt-10 grid grid-cols-2 border-y border-[#E6DDD0] sm:grid-cols-4 sm:divide-x sm:divide-[#E6DDD0]">
              <div className="border-r border-b border-[#E6DDD0] py-4 pr-4 sm:border-r-0 sm:border-b-0 sm:py-5 sm:pr-6">
                <p className="text-xs text-[#8F7C6E]">Open daily</p>
                <p className="mt-1 font-mono text-sm font-medium text-[#2C1E16]">
                  10:30 AM – 10:00 PM
                </p>
              </div>
              <div className="border-b border-[#E6DDD0] py-4 pl-4 sm:border-b-0 sm:px-6 sm:py-5">
                <p className="text-xs text-[#8F7C6E]">Kitchen dishes</p>
                <p className="mt-1 font-mono text-sm font-medium tabular-nums text-[#2C1E16]">
                  {menuItems.length} fresh items
                </p>
              </div>
              <div className="border-r border-[#E6DDD0] py-4 pr-4 sm:border-r-0 sm:px-6 sm:py-5">
                <p className="text-xs text-[#8F7C6E]">Dining capacity</p>
                <p className="mt-1 font-mono text-sm font-medium tabular-nums text-[#2C1E16]">
                  {tables.length} reservable tables
                </p>
              </div>
              <div className="py-4 pl-4 sm:py-5 sm:pl-6">
                <p className="text-xs text-[#8F7C6E]">Order tracking</p>
                <p className="mt-1 font-mono text-sm font-medium text-[#2C1E16]">
                  Live kitchen updates
                </p>
              </div>
            </div>
          </section>

          {/* Menu Catalog */}
          <section
            id="menu-catalog"
            className="mx-auto max-w-[1240px] px-4 py-12 sm:px-6 lg:px-8"
          >
            <div className="flex flex-col justify-between gap-6 border-b border-[#E6DDD0] pb-6 md:flex-row md:items-end">
              <div>
                <p className="text-xs font-medium tracking-wide text-[#C86026]">Daily Menu</p>
                <h2 className="font-display mt-1 text-3xl font-semibold text-[#2C1E16]">
                  Cooked fresh to order
                </h2>
              </div>

              <div className="relative w-full md:w-72">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#8F7C6E]"
                  aria-hidden="true"
                />
                <label htmlFor="menu-search" className="sr-only">
                  Search menu items
                </label>
                <input
                  id="menu-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search dishes or ingredients"
                  className="w-full rounded-md border border-[#E6DDD0] bg-white py-2.5 pr-3 pl-10 text-sm text-[#2C1E16] focus:border-[#C86026] focus:outline-none focus:ring-2 focus:ring-[#C86026]/20"
                />
              </div>
            </div>

            {/* Category filter segmented tabs */}
            <div className="mt-6 flex flex-wrap gap-1.5" role="tablist" aria-label="Menu categories">
              <button
                type="button"
                role="tab"
                aria-selected={selectedCategoryId === 'all'}
                onClick={() => setSelectedCategoryId('all')}
                className={`cursor-pointer whitespace-nowrap rounded-md px-3.5 py-2 text-xs font-medium transition-colors ${
                  selectedCategoryId === 'all'
                    ? 'bg-[#2C1E16] text-[#FAF8F4]'
                    : 'bg-[#F2ECE2] text-[#4A372B] hover:bg-[#E6DDD0]'
                }`}
              >
                All Dishes
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={selectedCategoryId === cat.id}
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={`cursor-pointer whitespace-nowrap rounded-md px-3.5 py-2 text-xs font-medium transition-colors ${
                    selectedCategoryId === cat.id
                      ? 'bg-[#2C1E16] text-[#FAF8F4]'
                      : 'bg-[#F2ECE2] text-[#4A372B] hover:bg-[#E6DDD0]'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            {catalogError && (
              <p role="alert" className="mt-6 rounded-md bg-[#FBEAEA] px-4 py-3 text-sm text-[#9E2A2B]">
                {catalogError}
              </p>
            )}

            {loadingCatalog ? (
              <div className="mt-8 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div key={n} className="space-y-3">
                    <div className="aspect-[4/3] animate-pulse rounded-lg bg-[#F2ECE2]" />
                    <div className="h-4 w-2/3 animate-pulse rounded bg-[#F2ECE2]" />
                    <div className="h-3 w-full animate-pulse rounded bg-[#F2ECE2]" />
                  </div>
                ))}
              </div>
            ) : filteredMenu.length === 0 ? (
              <div className="mt-12 rounded-lg border border-[#E6DDD0] bg-white px-6 py-12 text-center">
                <p className="font-display text-xl font-medium text-[#2C1E16]">
                  No dishes matched your filter
                </p>
                <p className="mt-2 text-sm text-[#6E5A4C]">
                  Try clearing your search or choosing another category.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategoryId('all');
                    setSearchQuery('');
                  }}
                  className="mt-5 cursor-pointer rounded-md bg-[#2C1E16] px-4 py-2 text-xs font-medium text-[#FAF8F4]"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="mt-8 grid grid-cols-1 gap-x-7 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
                {filteredMenu.map((dish) => {
                  const categoryLabel = getCategoryLabel(dish.categoryId);
                  return (
                    <article key={dish.id} className="group flex flex-col">
                      <FoodImage
                        src={dish.imageUrl}
                        alt={dish.name}
                        categoryLabel={categoryLabel}
                        className="rounded-lg"
                      />
                      <div className="mt-4 flex flex-1 flex-col">
                        <div className="flex items-center gap-2 text-xs text-[#8F7C6E]">
                          <span>{categoryLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{dish.prepMinutes} min</span>
                          {!dish.isAvailable && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#9E2A2B]">Sold out</span>
                            </>
                          )}
                        </div>
                        <h3 className="font-display mt-1.5 text-xl font-semibold leading-snug text-[#2C1E16]">
                          {dish.name}
                        </h3>
                        <p className="mt-1.5 flex-1 text-sm leading-relaxed text-[#6E5A4C]">
                          {dish.description}
                        </p>
                        <div className="mt-4 flex items-center justify-between border-t border-[#E6DDD0] pt-3">
                          <span className="font-mono text-base font-semibold tabular-nums text-[#2C1E16]">
                            {formatPHP(dish.price)}
                          </span>
                          <button
                            type="button"
                            disabled={!dish.isAvailable}
                            onClick={() => handleAddToCart(dish)}
                            aria-label={`Add ${dish.name} to cart`}
                            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md bg-[#2C1E16] px-3.5 py-2 text-xs font-medium text-[#FAF8F4] transition-colors hover:bg-[#C86026] disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{dish.isAvailable ? 'Add to Cart' : 'Unavailable'}</span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Compact Dine-In / Reservation Callout */}
          <section className="mx-auto max-w-[1240px] px-4 pt-4 pb-16 sm:px-6 lg:px-8">
            <div className="flex flex-col items-start justify-between gap-6 rounded-lg bg-[#2C1E16] px-7 py-10 text-[#FAF8F4] sm:px-10 md:flex-row md:items-center">
              <div className="max-w-xl">
                <p className="text-xs font-medium tracking-wide text-[#F5C6A5]">
                  Evening Seating & Group Tables
                </p>
                <h2 className="font-display mt-2 text-2xl font-semibold sm:text-3xl">
                  Planning dinner for two or a family celebration?
                </h2>
                <p className="mt-2 text-sm text-[#D6C7B6]">
                  Check real-time table availability across our Window Nook, Main Dining, Garden
                  Patio, and Private Room.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveView('reserve')}
                className="cursor-pointer whitespace-nowrap rounded-md bg-[#C86026] px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-[#AD4F1C]"
              >
                Book a Table
              </button>
            </div>
          </section>
        </main>
      ) : activeView === 'reserve' ? (
        <main>
          <ReservationView
            user={user}
            onReservationCreated={(_res, _notif) =>
              showToast('Reservation request submitted.')
            }
          />
        </main>
      ) : activeView === 'orders' ? (
        <main>
          <OrdersView
            user={user}
            tables={tables}
            recentOrder={recentOrder}
            onGoToAuth={() => setActiveView('account')}
          />
        </main>
      ) : activeView === 'manage' ? (
        user && (user.role === 'admin' || user.role === 'staff') ? (
          <AdminConsole
            user={user}
            onCatalogChanged={loadCatalog}
            onSignOut={handleSignOut}
          />
        ) : (
          <main>
            <AuthPanel
              user={user}
              needsAdminSetup={needsAdminSetup}
              onAuthenticated={handleAuthenticated}
              onProfileUpdated={(updated) => setUser(updated)}
              onSignOut={handleSignOut}
              onOpenConsole={() => setActiveView('manage')}
              headingOverride={
                user?.role === 'customer'
                  ? 'Administrator or staff sign-in required'
                  : undefined
              }
            />
          </main>
        )
      ) : (
        <main>
          <AuthPanel
            user={user}
            needsAdminSetup={needsAdminSetup}
            onAuthenticated={handleAuthenticated}
            onProfileUpdated={(updated) => setUser(updated)}
            onSignOut={handleSignOut}
            onOpenConsole={() => setActiveView('manage')}
          />
        </main>
      )}

      {/* Calm Restaurant Footer */}
      <footer className="border-t border-[#E6DDD0] bg-[#FAF8F4]">
        <div className="mx-auto flex max-w-[1240px] flex-col items-start justify-between gap-4 px-4 py-8 text-xs text-[#6E5A4C] sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-display text-sm font-semibold text-[#2C1E16]">DineEase</span>
            <span>Open daily 10:30 AM – 10:00 PM</span>
            <span aria-hidden="true">·</span>
            <span>Dine-In, Takeout & Reservations</span>
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => {
                setShowPublicDocs(true);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="cursor-pointer font-medium text-[#4A372B] hover:text-[#C86026] hover:underline"
            >
              PostgreSQL Schema & API Docs
            </button>
            <button
              type="button"
              onClick={() => {
                setShowPublicDocs(false);
                setActiveView('manage');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="cursor-pointer font-medium text-[#4A372B] hover:text-[#C86026] hover:underline"
            >
              Management Console
            </button>
          </div>
        </div>
      </footer>

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cart}
        tables={tables}
        user={user}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={() => setCart([])}
        onOrderPlaced={handleOrderPlaced}
      />
    </div>
  );
}
