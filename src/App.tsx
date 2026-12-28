import React, { useCallback, useEffect, useState } from 'react';
import { signOut } from 'firebase/auth';
import { Check } from 'lucide-react';
import { auth } from './lib/firebase';
import { AccountDrawer } from './components/AccountDrawer';
import { AdminPanel } from './components/admin/AdminPanel';
import { CartDrawer } from './components/CartDrawer';
import { CatalogSection } from './components/CatalogSection';
import { CheckoutModal } from './components/CheckoutModal';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HomeView } from './components/HomeView';
import { LoginPage } from './components/LoginPage';
import { PolicyModal } from './components/PolicyModal';
import { ProductDetailModal } from './components/ProductDetailModal';
import { SearchOverlay } from './components/SearchOverlay';
import { TeamPortal } from './components/TeamPortal';
import { WishlistDrawer } from './components/WishlistDrawer';
import { DEFAULT_SITE_CONFIG, PRODUCTS } from './data/catalog';
import type {
  ActiveView,
  AuthUser,
  CartItem,
  CatalogFilters,
  IntegrationStatus,
  OrderRecord,
  PolicyKey,
  Product,
  ProductCategory,
  ProductDepartment,
  SavedAddress,
  SiteConfig,
} from './types/store';

const STORAGE_KEYS = {
  cart: 'auverine_cart_v1',
  wishlist: 'auverine_wishlist_v1',
  recent: 'auverine_recent_v1',
  profile: 'auverine_profile_v1',
  addresses: 'auverine_addresses_v1',
  orders: 'auverine_orders_v1',
};

function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const DEFAULT_FILTERS: CatalogFilters = {
  department: 'all',
  category: 'all',
  query: '',
  size: '',
  color: '',
  priceBand: 'all',
  inStockOnly: false,
  sortBy: 'newest',
};

function resolveViewFromLocation(): ActiveView {
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  if (path.startsWith('/control-center') || hash === '#admin') return 'control-center';
  if (path.startsWith('/team-portal')) return 'team-portal';
  if (path === '/login') return 'login';
  if (path === '/shop') return 'catalog';
  return 'home';
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>(resolveViewFromLocation);
  const [filters, setFilters] = useState<CatalogFilters>(DEFAULT_FILTERS);
  const [showAnnouncement, setShowAnnouncement] = useState(true);

  const [siteConfig, setSiteConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);
  const [liveProducts, setLiveProducts] = useState<Product[]>(PRODUCTS);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [maintenanceMessage, setMaintenanceMessage] = useState('');

  const [cart, setCart] = useState<CartItem[]>(() => loadJSON(STORAGE_KEYS.cart, []));
  const [wishlistIds, setWishlistIds] = useState<string[]>(() => loadJSON(STORAGE_KEYS.wishlist, []));
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() => loadJSON(STORAGE_KEYS.recent, []));
  const [profile, setProfile] = useState<{ name: string; email: string }>(() => loadJSON(STORAGE_KEYS.profile, { name: '', email: '' }));
  const [addresses, setAddresses] = useState<SavedAddress[]>(() => loadJSON(STORAGE_KEYS.addresses, []));
  const [orders, setOrders] = useState<OrderRecord[]>(() => loadJSON(STORAGE_KEYS.orders, []));
  const [couponCode, setCouponCode] = useState('');

  const [integrationStatus, setIntegrationStatus] = useState<IntegrationStatus>({
    razorpayConfigured: false,
    newsletterConfigured: false,
    codEnabled: true,
    freeShippingThreshold: 4999,
    standardShippingFee: 199,
    codFee: 99,
    supportEmail: 'auverine90@gmail.com',
  });

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [wishlistOpen, setWishlistOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [accountInitialTab, setAccountInitialTab] = useState<'profile' | 'orders' | 'track'>('profile');
  const [activePolicy, setActivePolicy] = useState<PolicyKey | null>(null);

  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [pendingCheckout, setPendingCheckout] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => setToast(message), []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Sync local shopping preferences
  useEffect(() => { window.localStorage.setItem(STORAGE_KEYS.cart, JSON.stringify(cart)); }, [cart]);
  useEffect(() => { window.localStorage.setItem(STORAGE_KEYS.wishlist, JSON.stringify(wishlistIds)); }, [wishlistIds]);
  useEffect(() => { window.localStorage.setItem(STORAGE_KEYS.recent, JSON.stringify(recentlyViewedIds)); }, [recentlyViewedIds]);
  useEffect(() => { window.localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(profile)); }, [profile]);
  useEffect(() => { window.localStorage.setItem(STORAGE_KEYS.addresses, JSON.stringify(addresses)); }, [addresses]);
  useEffect(() => { window.localStorage.setItem(STORAGE_KEYS.orders, JSON.stringify(orders)); }, [orders]);

  // Apply live CMS theme mode, custom accent colors & SEO meta tags
  useEffect(() => {
    const html = document.documentElement;
    if (siteConfig.themeMode === 'light') html.classList.remove('dark');
    else html.classList.add('dark');
    html.style.setProperty('--accent-gold', siteConfig.accentColor || '#B49A6A');
    html.style.setProperty('--accent-primary', siteConfig.primaryColor || '#183F32');
    if (siteConfig.seo?.title) document.title = siteConfig.seo.title;
  }, [siteConfig]);

  const refreshStoreState = useCallback(() => {
    fetch('/api/config/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setIntegrationStatus(d);
          setMaintenanceMode(Boolean(d.maintenanceMode));
          setMaintenanceMessage(d.maintenanceMessage || '');
        }
      })
      .catch(() => {});

    fetch('/api/store/state')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        if (d.siteConfig) setSiteConfig(d.siteConfig);
        if (Array.isArray(d.products) && d.products.length > 0) setLiveProducts(d.products);
        if (typeof d.maintenanceMode === 'boolean') setMaintenanceMode(d.maintenanceMode);
        if (typeof d.maintenanceMessage === 'string') setMaintenanceMessage(d.maintenanceMessage);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshStoreState();
    fetch('/api/auth/me', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.user) setAuthUser(d.user);
      })
      .catch(() => {});
  }, [refreshStoreState]);

  useEffect(() => {
    const onRouteChange = () => setActiveView(resolveViewFromLocation());
    window.addEventListener('popstate', onRouteChange);
    window.addEventListener('hashchange', onRouteChange);
    return () => {
      window.removeEventListener('popstate', onRouteChange);
      window.removeEventListener('hashchange', onRouteChange);
    };
  }, []);

  const navigate = useCallback((view: ActiveView, path = '/') => {
    if (window.location.pathname !== path) {
      window.history.pushState(null, '', path);
    }
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenCatalog = useCallback(
    (
      category: ProductCategory | 'all' | 'new-arrivals' | 'bestsellers' | 'trending' | 'essentials' = 'all',
      department: ProductDepartment | 'all' = 'all'
    ) => {
      setFilters({ ...DEFAULT_FILTERS, category, department });
      setSearchOpen(false);
      navigate('catalog', '/shop');
    },
    [navigate]
  );

  const handleOpenProduct = useCallback((product: Product) => {
    setSelectedProduct(product);
    setSearchOpen(false);
    setWishlistOpen(false);
    setRecentlyViewedIds((prev) => [product.id, ...prev.filter((id) => id !== product.id)].slice(0, 6));
  }, []);

  const handleToggleWishlist = useCallback(
    (productId: string) => {
      setWishlistIds((prev) => {
        const exists = prev.includes(productId);
        showToast(exists ? 'Removed from wishlist' : 'Saved to wishlist');
        return exists ? prev.filter((id) => id !== productId) : [productId, ...prev];
      });
    },
    [showToast]
  );

  const handleAddToCart = useCallback(
    (product: Product, size: string, colorName: string, colorHex: string, quantity: number, openDrawer = true) => {
      const key = `${product.id}__${size}__${colorName}`;
      setCart((prev) => {
        const existing = prev.find((i) => i.key === key);
        if (existing) {
          return prev.map((i) => (i.key === key ? { ...i, quantity: Math.min(10, i.quantity + quantity) } : i));
        }
        return [
          ...prev,
          {
            key,
            productId: product.id,
            name: product.name,
            price: product.price,
            originalPrice: product.originalPrice,
            size,
            color: colorName,
            colorHex,
            quantity,
            image: product.images[0],
            atelierPlate: product.atelierPlate,
          },
        ];
      });
      showToast(`Added ${product.name} (${size}) to bag`);
      if (openDrawer) setCartOpen(true);
    },
    [showToast]
  );

  const handleQuickAdd = useCallback(
    (product: Product, colorName: string, colorHex: string) => {
      const sz = product.sizes.includes('M') ? 'M' : product.sizes[0] || 'M';
      handleAddToCart(product, sz, colorName, colorHex, 1, true);
    },
    [handleAddToCart]
  );

  const redirectToLoginForCheckout = useCallback(() => {
    setCartOpen(false);
    setSelectedProduct(null);
    setCheckoutOpen(false);
    setPendingCheckout(true);
    navigate('login', '/login');
  }, [navigate]);

  const handleAuthSuccess = useCallback(
    (token: string, user: AuthUser) => {
      setAuthToken(token);
      setAuthUser(user);
      setProfile({ name: user.fullName, email: user.email });
      showToast(`Welcome, ${user.fullName.split(' ')[0]}`);
      if (pendingCheckout) {
        setPendingCheckout(false);
        navigate('home', '/');
        setCheckoutOpen(true);
      } else {
        navigate('home', '/');
      }
    },
    [navigate, pendingCheckout, showToast]
  );

  const handleLogout = useCallback(async () => {
    const token = authToken;
    setAuthToken(null);
    setAuthUser(null);
    setAccountOpen(false);
    setCheckoutOpen(false);
    signOut(auth).catch(() => {});
    fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }).catch(() => {});
    showToast('Signed out');
  }, [authToken, showToast]);

  const handleBuyNow = useCallback(
    (product: Product, size: string, colorName: string, colorHex: string, quantity: number) => {
      handleAddToCart(product, size, colorName, colorHex, quantity, false);
      setSelectedProduct(null);
      if (!authUser) redirectToLoginForCheckout();
      else setCheckoutOpen(true);
    },
    [authUser, handleAddToCart, redirectToLoginForCheckout]
  );

  const handleNewsletterSubscribe = useCallback(async (email: string, consent: boolean) => {
    try {
      const res = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, consent }),
      });
      const d = await res.json();
      if (!res.ok) return { ok: false, message: d.error || 'Could not subscribe.' };
      return { ok: true, message: d.message };
    } catch {
      return { ok: false, message: 'Unable to reach newsletter service.' };
    }
  }, []);

  const cartCount = cart.reduce((acc, i) => acc + i.quantity, 0);

  // Separate Super Admin Control Center (/control-center/login & /control-center)
  if (activeView === 'control-center') {
    return (
      <AdminPanel
        onExit={() => {
          navigate('home', '/');
          refreshStoreState();
        }}
        onStoreStateUpdated={refreshStoreState}
      />
    );
  }

  // Separate Employee / Workers Portal (/team-portal/login & /team-portal)
  if (activeView === 'team-portal') {
    return (
      <TeamPortal
        onExit={() => {
          navigate('home', '/');
          refreshStoreState();
        }}
        onStoreStateUpdated={refreshStoreState}
      />
    );
  }

  // Maintenance Mode Gate for public storefront
  if (maintenanceMode) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#101110] px-6 text-center text-[#F4F0E8]">
        <p className="font-display text-4xl tracking-[0.3em]">{siteConfig.logoText}</p>
        <p className="mt-4 text-[10px] font-semibold uppercase tracking-[0.28em] text-[#B49A6A]">Private Maintenance</p>
        <p className="mt-4 max-w-md text-sm leading-relaxed text-[#A8AAA3]">
          {maintenanceMessage || 'AUVERINE is preparing the next seasonal presentation.'}
        </p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <Header
        activeView={activeView}
        activeCategory={filters.category}
        activeDepartment={filters.department}
        cartCount={cartCount}
        wishlistCount={wishlistIds.length}
        showAnnouncement={showAnnouncement}
        siteConfig={siteConfig}
        authUserName={authUser?.fullName || null}
        onDismissAnnouncement={() => setShowAnnouncement(false)}
        onNavigateHome={() => navigate('home', '/')}
        onOpenCatalog={handleOpenCatalog}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenWishlist={() => setWishlistOpen(true)}
        onOpenAccount={() => {
          if (!authUser) {
            setPendingCheckout(false);
            navigate('login', '/login');
          } else {
            setAccountInitialTab('profile');
            setAccountOpen(true);
          }
        }}
        onOpenCart={() => setCartOpen(true)}
      />

      <div className="flex-1">
        {activeView === 'home' ? (
          <HomeView
            products={liveProducts}
            wishlistIds={wishlistIds}
            siteConfig={siteConfig}
            onOpenCatalog={handleOpenCatalog}
            onQuickView={handleOpenProduct}
            onQuickAdd={handleQuickAdd}
            onToggleWishlist={handleToggleWishlist}
            onOpenPolicy={(p) => setActivePolicy(p)}
            onSubscribe={handleNewsletterSubscribe}
          />
        ) : activeView === 'login' ? (
          <LoginPage
            pendingCheckout={pendingCheckout}
            cartCount={cartCount}
            onSuccess={handleAuthSuccess}
            onContinueExploring={() => {
              setPendingCheckout(false);
              navigate('home', '/');
            }}
          />
        ) : (
          <CatalogSection
            products={liveProducts}
            filters={filters}
            wishlistIds={wishlistIds}
            onUpdateFilters={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
            onResetFilters={() => setFilters(DEFAULT_FILTERS)}
            onBackHome={() => navigate('home', '/')}
            onToggleWishlist={handleToggleWishlist}
            onQuickView={handleOpenProduct}
            onQuickAdd={handleQuickAdd}
          />
        )}
      </div>

      <Footer
        siteConfig={siteConfig}
        onOpenCatalog={handleOpenCatalog}
        onOpenPolicy={(p) => setActivePolicy(p)}
        onOpenTrackOrder={() => {
          setAccountInitialTab('track');
          setAccountOpen(true);
        }}
      />

      <SearchOverlay
        isOpen={searchOpen}
        query={filters.query}
        products={liveProducts}
        onQueryChange={(q) => setFilters((prev) => ({ ...prev, query: q }))}
        onClose={() => setSearchOpen(false)}
        onSelectProduct={handleOpenProduct}
        onSearchSubmit={(q) => {
          setFilters((prev) => ({ ...prev, query: q, category: 'all', department: 'all' }));
          setSearchOpen(false);
          navigate('catalog', '/shop');
        }}
        onSelectCategory={handleOpenCatalog}
      />

      <ProductDetailModal
        product={selectedProduct}
        allProducts={liveProducts}
        recentlyViewedIds={recentlyViewedIds}
        isWishlisted={selectedProduct ? wishlistIds.includes(selectedProduct.id) : false}
        onClose={() => setSelectedProduct(null)}
        onSelectProduct={handleOpenProduct}
        onToggleWishlist={handleToggleWishlist}
        onAddToCart={(p, sz, col, hex, qty) => {
          setSelectedProduct(null);
          handleAddToCart(p, sz, col, hex, qty, true);
        }}
        onBuyNow={handleBuyNow}
      />

      <CartDrawer
        isOpen={cartOpen}
        items={cart}
        couponCode={couponCode}
        isAuthenticated={Boolean(authUser)}
        freeShippingThreshold={integrationStatus.freeShippingThreshold}
        onClose={() => setCartOpen(false)}
        onUpdateQty={(key, delta) =>
          setCart((prev) =>
            prev.map((i) => (i.key === key ? { ...i, quantity: Math.min(10, i.quantity + delta) } : i)).filter((i) => i.quantity > 0)
          )
        }
        onRemoveItem={(key) => setCart((prev) => prev.filter((i) => i.key !== key))}
        onApplyCoupon={setCouponCode}
        onCheckout={() => {
          setCartOpen(false);
          if (!authUser) redirectToLoginForCheckout();
          else setCheckoutOpen(true);
        }}
        onContinueShopping={() => {
          setCartOpen(false);
          handleOpenCatalog('all');
        }}
      />

      <WishlistDrawer
        isOpen={wishlistOpen}
        products={liveProducts}
        wishlistIds={wishlistIds}
        onClose={() => setWishlistOpen(false)}
        onRemove={handleToggleWishlist}
        onSelectProduct={handleOpenProduct}
        onMoveToBag={(p) => {
          setWishlistOpen(false);
          handleOpenProduct(p);
        }}
      />

      <CheckoutModal
        isOpen={checkoutOpen}
        items={cart}
        couponCode={couponCode}
        integrationStatus={integrationStatus}
        savedAddresses={addresses}
        defaultEmail={authUser?.email || profile.email}
        defaultName={authUser?.fullName || profile.name}
        authToken={authToken}
        onRequireLogin={redirectToLoginForCheckout}
        onClose={() => setCheckoutOpen(false)}
        onOrderCreated={(order) => {
          setOrders((prev) => [order, ...prev]);
          setCart([]);
          setCouponCode('');
          showToast(`Order ${order.orderId} confirmed`);
          refreshStoreState();
        }}
      />

      <AccountDrawer
        isOpen={accountOpen}
        initialTab={accountInitialTab}
        profileName={authUser?.fullName || profile.name}
        profileEmail={authUser?.email || profile.email}
        authUser={authUser}
        authToken={authToken}
        addresses={addresses}
        orders={orders}
        onClose={() => setAccountOpen(false)}
        onSaveProfile={(name, email) => setProfile({ name, email })}
        onAddAddress={(a) => setAddresses((prev) => [a, ...prev])}
        onDeleteAddress={(id) => setAddresses((prev) => prev.filter((a) => a.id !== id))}
        onLogout={handleLogout}
      />

      <PolicyModal policy={activePolicy} onClose={() => setActivePolicy(null)} />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 z-[70] flex -translate-x-1/2 items-center gap-2 border border-[#B49A6A]/50 bg-[#183F32] px-5 py-3 text-xs font-medium text-[#F4F0E8] shadow-lg"
        >
          <Check className="h-3.5 w-3.5 text-[#B49A6A]" strokeWidth={2} />
          <span className="whitespace-nowrap">{toast}</span>
        </div>
      )}
    </div>
  );
}
