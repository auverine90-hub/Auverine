import React, { useEffect, useState } from 'react';
import { Heart, Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import { DEPARTMENT_MEGA_CATEGORIES } from '../data/catalog';
import type { ActiveView, ProductCategory, ProductDepartment, SiteConfig } from '../types/store';

interface HeaderProps {
  activeView: ActiveView;
  activeCategory: string;
  activeDepartment: ProductDepartment | 'all';
  cartCount: number;
  wishlistCount: number;
  showAnnouncement: boolean;
  siteConfig: SiteConfig;
  authUserName?: string | null;
  onDismissAnnouncement: () => void;
  onNavigateHome: () => void;
  onOpenCatalog: (
    category?: ProductCategory | 'all' | 'new-arrivals' | 'bestsellers' | 'trending' | 'essentials',
    department?: ProductDepartment | 'all'
  ) => void;
  onOpenSearch: () => void;
  onOpenWishlist: () => void;
  onOpenAccount: () => void;
  onOpenCart: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeView,
  activeCategory,
  activeDepartment,
  cartCount,
  wishlistCount,
  showAnnouncement,
  siteConfig,
  authUserName,
  onDismissAnnouncement,
  onNavigateHome,
  onOpenCatalog,
  onOpenSearch,
  onOpenWishlist,
  onOpenAccount,
  onOpenCart,
}) => {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [megaDept, setMegaDept] = useState<'men' | 'women' | 'unisex' | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const enabledNav = siteConfig.navigation.filter((n) => n.enabled);
  const activeMega = megaDept ? DEPARTMENT_MEGA_CATEGORIES[megaDept] : null;
  const announcementVisible = showAnnouncement && siteConfig.announcement.enabled && siteConfig.announcement.text.trim();

  const handleNavClick = (item: SiteConfig['navigation'][number]) => {
    setMobileOpen(false);
    setMegaDept(null);
    if (item.target === 'home') {
      onNavigateHome();
      return;
    }
    if (item.target === 'collections') {
      const el = document.getElementById('collections-section');
      if (activeView === 'home' && el) {
        el.scrollIntoView({ behavior: 'smooth' });
      } else {
        onOpenCatalog('all', 'all');
      }
      return;
    }
    onOpenCatalog(
      (item.category || 'all') as ProductCategory | 'all' | 'new-arrivals' | 'bestsellers' | 'trending' | 'essentials',
      (item.department || 'all') as ProductDepartment | 'all'
    );
  };

  return (
    <header
      className={`sticky top-0 z-40 transition-colors duration-300 ${
        scrolled
          ? 'bg-[var(--bg-primary)]/95 backdrop-blur-md border-b border-[var(--border-subtle)]'
          : 'bg-[var(--bg-primary)] border-b border-[var(--border-subtle)]/70'
      }`}
      onMouseLeave={() => setMegaDept(null)}
    >
      {announcementVisible && (
        <div className="relative flex items-center justify-center border-b border-[var(--border-subtle)] bg-[#183F32] px-10 py-2 text-center">
          <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#F4F0E8] truncate">
            {siteConfig.announcement.text}
          </p>
          <button
            type="button"
            onClick={onDismissAnnouncement}
            aria-label="Dismiss announcement"
            className="absolute right-3 flex h-6 w-6 items-center justify-center text-[#F4F0E8]/70 transition-colors hover:text-[#B49A6A]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="mx-auto flex h-[68px] max-w-[1400px] items-center justify-between gap-4 px-5 sm:px-8">
        {/* Mobile Menu Trigger + Wordmark */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
            className="flex h-9 w-9 items-center justify-center text-[var(--text-primary)] lg:hidden"
          >
            <Menu className="h-5 w-5" strokeWidth={1.5} />
          </button>
          <button
            type="button"
            onClick={onNavigateHome}
            className="font-display text-2xl font-semibold tracking-[0.3em] text-[var(--text-primary)] transition-opacity hover:opacity-80 sm:text-[26px] whitespace-nowrap shrink-0"
          >
            {siteConfig.logoText || 'AUVERINE'}
          </button>
        </div>

        {/* Desktop Single-Line Navigation */}
        <nav className="hidden items-center gap-6 lg:flex xl:gap-7">
          {enabledNav.map((item) => {
            const dept = item.department;
            const isMegaTrigger = dept === 'men' || dept === 'women' || dept === 'unisex';
            const isActive =
              (item.target === 'home' && activeView === 'home') ||
              (item.target === 'catalog' &&
                activeView === 'catalog' &&
                ((dept && dept !== 'all' && activeDepartment === dept) ||
                  (item.category && item.category !== 'all' && activeCategory === item.category)));
            return (
              <button
                key={item.id}
                type="button"
                data-active={isActive}
                onMouseEnter={() => {
                  if (isMegaTrigger) setMegaDept(dept);
                  else setMegaDept(null);
                }}
                onClick={() => handleNavClick(item)}
                className={`nav-link-underline whitespace-nowrap shrink-0 text-[11px] font-medium uppercase tracking-[0.18em] transition-colors ${
                  isActive ? 'text-[var(--accent-gold)]' : 'text-[var(--text-primary)]/90 hover:text-[var(--accent-gold)]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Utility Icons */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search collection"
            className="flex h-9 w-9 items-center justify-center text-[var(--text-primary)] transition-colors hover:text-[var(--accent-gold)]"
          >
            <Search className="h-[18px] w-[18px]" strokeWidth={1.5} />
          </button>

          <button
            type="button"
            onClick={onOpenAccount}
            aria-label={authUserName ? `Account (${authUserName})` : 'Sign in'}
            className="flex h-9 items-center gap-1.5 px-2 text-[var(--text-primary)] transition-colors hover:text-[var(--accent-gold)]"
          >
            <User className="h-[18px] w-[18px]" strokeWidth={1.5} />
            {authUserName && (
              <span className="hidden max-w-[78px] truncate text-[10px] font-medium uppercase tracking-[0.14em] xl:inline">
                {authUserName.split(' ')[0]}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenWishlist}
            aria-label="Saved pieces"
            className="relative flex h-9 w-9 items-center justify-center text-[var(--text-primary)] transition-colors hover:text-[var(--accent-gold)]"
          >
            <Heart className="h-[18px] w-[18px]" strokeWidth={1.5} />
            {wishlistCount > 0 && (
              <span className="absolute right-0.5 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#B49A6A] px-1 text-[9px] font-semibold text-[#101110] tabular-nums">
                {wishlistCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            aria-label="Shopping bag"
            className="relative flex h-9 w-9 items-center justify-center text-[var(--text-primary)] transition-colors hover:text-[var(--accent-gold)]"
          >
            <ShoppingBag className="h-[18px] w-[18px]" strokeWidth={1.5} />
            {cartCount > 0 && (
              <span className="absolute right-0.5 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#183F32] px-1 text-[9px] font-semibold text-[#F4F0E8] tabular-nums">
                {cartCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Hover Mega Menu (Men / Women / Unisex) */}
      {activeMega && megaDept && (
        <div
          className="hidden border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] lg:block animate-backdrop"
          onMouseLeave={() => setMegaDept(null)}
        >
          <div className="mx-auto grid max-w-[1400px] grid-cols-12 gap-8 px-8 py-8">
            <div className="col-span-4 flex flex-col justify-between">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[var(--accent-gold)]">
                  Department
                </p>
                <h3 className="mt-2 font-display text-3xl text-[var(--text-primary)]">
                  {activeMega.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {activeMega.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onOpenCatalog('all', megaDept);
                  setMegaDept(null);
                }}
                className="mt-6 inline-flex w-fit items-center border-b border-[var(--accent-gold)] pb-1 text-[11px] font-medium uppercase tracking-[0.2em] text-[var(--text-primary)] transition-colors hover:text-[var(--accent-gold)]"
              >
                Explore All {megaDept}
              </button>
            </div>

            <div className="col-span-5 grid grid-cols-2 gap-x-6 gap-y-2.5 self-start">
              {activeMega.items.map((cat) => (
                <button
                  key={cat.label}
                  type="button"
                  onClick={() => {
                    onOpenCatalog(cat.category, megaDept);
                    setMegaDept(null);
                  }}
                  className="text-left text-xs tracking-[0.06em] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="col-span-3">
              <div className="aspect-[4/3] overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-card)]">
                <img
                  src={activeMega.image}
                  alt={activeMega.title}
                  className={`h-full w-full object-cover ${activeMega.imagePosition || 'object-top'} transition-transform duration-500 hover:scale-105`}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Slide-Over Navigation */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="fixed inset-0 bg-black/65 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
          <div className="animate-drawer-left fixed inset-y-0 left-0 flex w-[84%] max-w-xs flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-primary)] p-6">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
              <span className="font-display text-xl tracking-[0.28em] text-[var(--text-primary)]">
                {siteConfig.logoText || 'AUVERINE'}
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
                className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-6 flex-1 space-y-5 overflow-y-auto auv-scroll">
              {enabledNav.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item)}
                  className="block w-full text-left text-xs font-medium uppercase tracking-[0.2em] text-[var(--text-primary)] hover:text-[var(--accent-gold)]"
                >
                  {item.label}
                </button>
              ))}

              <div className="border-t border-[var(--border-subtle)] pt-5 space-y-4">
                {(['men', 'women', 'unisex'] as const).map((dept) => (
                  <div key={dept}>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--accent-gold)] mb-2">
                      {dept}
                    </p>
                    <div className="flex flex-wrap gap-x-4 gap-y-2">
                      {DEPARTMENT_MEGA_CATEGORIES[dept].items.slice(0, 6).map((c) => (
                        <button
                          key={c.label}
                          type="button"
                          onClick={() => {
                            setMobileOpen(false);
                            onOpenCatalog(c.category, dept);
                          }}
                          className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        >
                          {c.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
