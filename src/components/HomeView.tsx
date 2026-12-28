import React, { useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { ProductCard } from './ProductCard';
import type { PolicyKey, Product, ProductCategory, ProductDepartment, SiteConfig } from '../types/store';

interface HomeViewProps {
  products: Product[];
  wishlistIds: string[];
  siteConfig: SiteConfig;
  onOpenCatalog: (
    category?: ProductCategory | 'all' | 'new-arrivals' | 'bestsellers' | 'trending' | 'essentials',
    department?: ProductDepartment | 'all'
  ) => void;
  onQuickView: (product: Product) => void;
  onQuickAdd: (product: Product, colorName: string, colorHex: string) => void;
  onToggleWishlist: (productId: string) => void;
  onOpenPolicy: (policy: PolicyKey) => void;
  onSubscribe: (email: string, consent: boolean) => Promise<{ ok: boolean; message: string }>;
}

export const HomeView: React.FC<HomeViewProps> = ({
  products,
  wishlistIds,
  siteConfig,
  onOpenCatalog,
  onQuickView,
  onQuickAdd,
  onToggleWishlist,
  onOpenPolicy,
  onSubscribe,
}) => {
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [subMsg, setSubMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const newArrivals = products.filter((p) => p.isNewArrival).slice(0, 4);
  const bestSellers = products.filter((p) => p.isBestSeller).slice(0, 4);
  const trending = products.filter((p) => p.isTrending).slice(0, 4);
  const essentials = products.filter((p) => p.isEssential).slice(0, 4);

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    setSubMsg(null);
    const res = await onSubscribe(email.trim(), consent);
    setSubmitting(false);
    setSubMsg({ ok: res.ok, text: res.message });
    if (res.ok) setEmail('');
  };

  const renderProductRow = (
    key: string,
    eyebrow: string,
    title: string,
    items: Product[],
    targetCategory: 'new-arrivals' | 'bestsellers' | 'trending' | 'essentials'
  ) => {
    if (items.length === 0) return null;
    return (
      <section key={key} className="border-t border-[var(--border-subtle)] bg-[var(--bg-primary)] py-20 sm:py-24">
        <div className="mx-auto max-w-[1400px] px-5 sm:px-8">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[var(--accent-gold)]">
                {eyebrow}
              </p>
              <h2 className="mt-2 font-display text-3xl font-normal text-[var(--text-primary)] sm:text-4xl">
                {title}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onOpenCatalog(targetCategory, 'all')}
              className="group inline-flex items-center gap-2 border-b border-[var(--border-subtle)] pb-1 text-[11px] font-medium uppercase tracking-[0.2em] text-[var(--text-primary)] transition-colors hover:border-[var(--accent-gold)] hover:text-[var(--accent-gold)]"
            >
              View All
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {items.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                isWishlisted={wishlistIds.includes(product.id)}
                onToggleWishlist={onToggleWishlist}
                onQuickView={onQuickView}
                onQuickAdd={onQuickAdd}
              />
            ))}
          </div>
        </div>
      </section>
    );
  };

  const orderedSections = [...siteConfig.sections].sort((a, b) => a.order - b.order);

  const renderSection = (section: SiteConfig['sections'][number]) => {
    if (!section.enabled) return null;

    switch (section.id) {
      case 'hero':
        return (
          <section
            key="hero"
            className="relative flex min-h-[calc(100svh-104px)] max-h-[880px] w-full items-end overflow-hidden bg-[#101110]"
          >
            <img
              src={siteConfig.hero.bannerImage}
              alt={siteConfig.hero.heading}
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover object-[center_20%] opacity-80"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#101110] via-[#101110]/45 to-[#101110]/20" />
            <div className="relative z-10 mx-auto w-full max-w-[1400px] px-5 pb-16 pt-28 sm:px-8 sm:pb-24">
              <div className="max-w-2xl animate-fade-up">
                <p className="text-[11px] font-medium uppercase tracking-[0.3em] text-[#B49A6A]">
                  {siteConfig.hero.eyebrow}
                </p>
                <h1 className="mt-4 font-display text-5xl font-normal leading-[1.03] tracking-[0.04em] text-[#F4F0E8] text-balance sm:text-6xl lg:text-7xl">
                  {siteConfig.hero.heading}
                </h1>
                <p className="mt-5 max-w-lg text-sm leading-relaxed text-[#D8D4CA] sm:text-base">
                  {siteConfig.hero.subtitle}
                </p>
                <div className="mt-8">
                  <button
                    type="button"
                    onClick={() => onOpenCatalog('all', siteConfig.hero.ctaDepartment || 'all')}
                    className="group inline-flex items-center gap-3 border border-[#B49A6A] bg-[#183F32] px-8 py-3.5 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#F4F0E8] transition-colors hover:bg-[#B49A6A] hover:text-[#101110]"
                  >
                    {siteConfig.hero.ctaLabel || 'Shop Now'}
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </button>
                </div>
              </div>
            </div>
          </section>
        );

      case 'departments': {
        const cols = siteConfig.collections.filter((c) => c.enabled);
        if (cols.length === 0) return null;
        return (
          <section
            key="departments"
            id="collections-section"
            className="bg-[var(--bg-secondary)] py-20 sm:py-24"
          >
            <div className="mx-auto max-w-[1400px] px-5 sm:px-8">
              <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[var(--accent-gold)]">
                    Collections
                  </p>
                  <h2 className="mt-2 font-display text-3xl font-normal text-[var(--text-primary)] sm:text-4xl">
                    Dressed for Every Silhouette
                  </h2>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                {cols.map((col) => (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() =>
                      onOpenCatalog(
                        (col.category || 'all') as ProductCategory | 'all',
                        col.department
                      )
                    }
                    className="group relative aspect-[3/4] overflow-hidden border border-[var(--border-subtle)] bg-[#101110] text-left"
                  >
                    <img
                      src={col.image}
                      alt={col.title}
                      referrerPolicy="no-referrer"
                      className={`h-full w-full object-cover ${col.imagePosition || 'object-top'} opacity-85 transition-transform duration-700 group-hover:scale-105`}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#101110]/90 via-[#101110]/25 to-transparent" />
                    <div className="absolute inset-x-6 bottom-6">
                      <h3 className="font-display text-3xl font-normal text-[#F4F0E8]">
                        {col.title}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#CFCBC0]">
                        {col.subtitle}
                      </p>
                      <span className="mt-4 inline-flex items-center gap-2 border-b border-[#B49A6A] pb-1 text-[10px] font-medium uppercase tracking-[0.22em] text-[#B49A6A]">
                        Explore
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </section>
        );
      }

      case 'new-arrivals':
        return renderProductRow('new-arrivals', 'Latest Release', 'New Arrivals', newArrivals, 'new-arrivals');

      case 'best-sellers':
        return renderProductRow('best-sellers', 'Signature Pieces', 'Best Sellers', bestSellers, 'bestsellers');

      case 'trending':
        return renderProductRow('trending', 'In Focus', 'Trending Now', trending.length > 0 ? trending : products.slice(0, 4), 'trending');

      case 'essentials':
        return renderProductRow('essentials', 'Wardrobe Foundations', 'Curated Essentials', essentials.length > 0 ? essentials : products.slice(0, 4), 'essentials');

      case 'story':
        return (
          <section
            key="story"
            className="border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] py-20 sm:py-28"
          >
            <div className="mx-auto grid max-w-[1400px] grid-cols-1 items-center gap-12 px-5 sm:px-8 lg:grid-cols-2 lg:gap-16">
              <div className="aspect-[4/5] overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-card)]">
                <img
                  src={siteConfig.story.image}
                  alt={siteConfig.story.heading}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover object-top"
                />
              </div>
              <div className="max-w-xl">
                <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[var(--accent-gold)]">
                  {siteConfig.story.eyebrow}
                </p>
                <h2 className="mt-4 font-display text-4xl font-normal leading-tight text-[var(--text-primary)] sm:text-5xl">
                  {siteConfig.story.heading}
                </h2>
                <p className="mt-6 text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
                  {siteConfig.story.body}
                </p>
                <div className="mt-8 flex flex-wrap gap-6">
                  <button
                    type="button"
                    onClick={() => onOpenCatalog('all', 'all')}
                    className="border border-[var(--accent-gold)] bg-transparent px-7 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-[var(--text-primary)] transition-colors hover:bg-[#183F32] hover:border-[#183F32] hover:text-[#F4F0E8]"
                  >
                    Shop Now
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenPolicy('story')}
                    className="border-b border-[var(--border-subtle)] pb-1 text-[11px] font-medium uppercase tracking-[0.22em] text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-gold)] hover:text-[var(--accent-gold)]"
                  >
                    Read Craftsmanship Note
                  </button>
                </div>
              </div>
            </div>
          </section>
        );

      case 'newsletter':
        return (
          <section
            key="newsletter"
            className="border-t border-[var(--border-subtle)] bg-[var(--bg-primary)] py-20 sm:py-24"
          >
            <div className="mx-auto max-w-xl px-5 text-center sm:px-8">
              <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[var(--accent-gold)]">
                Private List
              </p>
              <h2 className="mt-3 font-display text-3xl font-normal text-[var(--text-primary)] sm:text-4xl">
                {siteConfig.newsletter.heading}
              </h2>
              <p className="mt-3 text-sm text-[var(--text-secondary)]">
                {siteConfig.newsletter.subtitle}
              </p>
              <form onSubmit={handleNewsletter} className="mt-8 flex flex-col gap-3 sm:flex-row">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email address"
                  className="flex-1 border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 focus:border-[var(--accent-gold)] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="border border-[#183F32] bg-[#183F32] px-7 py-3 text-[11px] font-medium uppercase tracking-[0.22em] text-[#F4F0E8] transition-colors hover:bg-[#B49A6A] hover:border-[#B49A6A] hover:text-[#101110] disabled:opacity-60 whitespace-nowrap"
                >
                  {submitting ? 'Saving...' : siteConfig.newsletter.buttonLabel}
                </button>
              </form>
              <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="accent-[#183F32]"
                />
                I agree to receive occasional collection announcements from AUVERINE.
              </label>
              {subMsg && (
                <p className={`mt-4 flex items-center justify-center gap-1.5 text-xs ${subMsg.ok ? 'text-[#B49A6A]' : 'text-red-400'}`}>
                  {subMsg.ok && <Check className="h-3.5 w-3.5" />}
                  {subMsg.text}
                </p>
              )}
            </div>
          </section>
        );

      default:
        return null;
    }
  };

  return <main className="w-full">{orderedSections.map(renderSection)}</main>;
};
