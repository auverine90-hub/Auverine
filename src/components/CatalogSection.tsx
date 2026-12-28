import React, { useMemo } from 'react';
import { ArrowLeft, SlidersHorizontal, X } from 'lucide-react';
import { ProductCard } from './ProductCard';
import { ALL_CATEGORY_OPTIONS } from '../data/catalog';
import type { CatalogFilters, Product } from '../types/store';

interface CatalogSectionProps {
  products: Product[];
  filters: CatalogFilters;
  wishlistIds: string[];
  onUpdateFilters: (patch: Partial<CatalogFilters>) => void;
  onResetFilters: () => void;
  onBackHome: () => void;
  onToggleWishlist: (productId: string) => void;
  onQuickView: (product: Product) => void;
  onQuickAdd: (product: Product, colorName: string, colorHex: string) => void;
}

export const CatalogSection: React.FC<CatalogSectionProps> = ({
  products,
  filters,
  wishlistIds,
  onUpdateFilters,
  onResetFilters,
  onBackHome,
  onToggleWishlist,
  onQuickView,
  onQuickAdd,
}) => {
  const filtered = useMemo(() => {
    const q = filters.query.trim().toLowerCase();
    let list = products.filter((p) => {
      if (filters.department !== 'all' && p.department !== filters.department && p.department !== 'unisex') {
        return false;
      }
      if (filters.category === 'new-arrivals' && !p.isNewArrival) return false;
      if (filters.category === 'bestsellers' && !p.isBestSeller) return false;
      if (filters.category === 'trending' && !p.isTrending) return false;
      if (filters.category === 'essentials' && !p.isEssential) return false;
      if (
        filters.category !== 'all' &&
        !['new-arrivals', 'bestsellers', 'trending', 'essentials'].includes(filters.category) &&
        p.category !== filters.category
      ) {
        return false;
      }
      if (filters.size && !p.sizes.includes(filters.size)) return false;
      if (filters.color && !p.colors.some((c) => c.name.toLowerCase() === filters.color.toLowerCase())) {
        return false;
      }
      if (filters.priceBand === 'under-4000' && p.price >= 4000) return false;
      if (filters.priceBand === '4000-7000' && (p.price < 4000 || p.price > 7000)) return false;
      if (filters.priceBand === 'above-7000' && p.price <= 7000) return false;
      if (filters.inStockOnly && (!p.inStock || p.stockQty === 0)) return false;
      if (q) {
        const hay = `${p.name} ${p.subtitle} ${p.sku || ''} ${p.categoryLabel} ${p.department} ${p.fabric} ${p.keywords.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (filters.sortBy === 'price-asc') list = [...list].sort((a, b) => a.price - b.price);
    else if (filters.sortBy === 'price-desc') list = [...list].sort((a, b) => b.price - a.price);
    else if (filters.sortBy === 'bestsellers') {
      list = [...list].sort((a, b) => Number(b.isBestSeller) - Number(a.isBestSeller));
    } else {
      list = [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    return list;
  }, [products, filters]);

  const titleLabel =
    filters.category === 'new-arrivals'
      ? 'New Arrivals'
      : filters.category === 'bestsellers'
      ? 'Best Sellers'
      : filters.category === 'trending'
      ? 'Trending Pieces'
      : filters.category === 'essentials'
      ? 'Curated Essentials'
      : filters.department !== 'all'
      ? `${filters.department.charAt(0).toUpperCase() + filters.department.slice(1)} Collection`
      : filters.category !== 'all'
      ? ALL_CATEGORY_OPTIONS.find((c) => c.value === filters.category)?.label || 'Collection'
      : 'All Pieces';

  const hasActiveFilters =
    filters.department !== 'all' ||
    filters.category !== 'all' ||
    Boolean(filters.query) ||
    Boolean(filters.size) ||
    filters.priceBand !== 'all' ||
    filters.inStockOnly;

  return (
    <section className="min-h-[75vh] bg-[var(--bg-primary)] py-12 sm:py-16">
      <div className="mx-auto max-w-[1400px] px-5 sm:px-8">
        <button
          type="button"
          onClick={onBackHome}
          className="mb-6 inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.2em] text-[var(--text-secondary)] hover:text-[var(--accent-gold)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Home
        </button>

        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-6">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[var(--accent-gold)]">
              AUVERINE Archive
            </p>
            <h1 className="mt-2 font-display text-4xl font-normal text-[var(--text-primary)] sm:text-5xl">
              {titleLabel}
            </h1>
          </div>
          <p className="text-xs text-[var(--text-secondary)] tabular-nums">
            {filtered.length} {filtered.length === 1 ? 'piece' : 'pieces'}
          </p>
        </div>

        {/* Filter Bar */}
        <div className="my-6 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--text-secondary)] mr-2">
            <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
            Filter
          </div>

          <select
            value={filters.department}
            onChange={(e) => onUpdateFilters({ department: e.target.value as CatalogFilters['department'] })}
            className="border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-gold)] focus:outline-none"
          >
            <option value="all">All Departments</option>
            <option value="men">Men</option>
            <option value="women">Women</option>
            <option value="unisex">Unisex</option>
          </select>

          <select
            value={filters.category}
            onChange={(e) => onUpdateFilters({ category: e.target.value as CatalogFilters['category'] })}
            className="border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-gold)] focus:outline-none"
          >
            <option value="all">All Categories</option>
            <option value="new-arrivals">New Arrivals</option>
            <option value="bestsellers">Best Sellers</option>
            <option value="trending">Trending</option>
            <option value="essentials">Curated Essentials</option>
            {ALL_CATEGORY_OPTIONS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>

          <select
            value={filters.size}
            onChange={(e) => onUpdateFilters({ size: e.target.value })}
            className="border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-gold)] focus:outline-none"
          >
            <option value="">All Sizes</option>
            {['XS', 'S', 'M', 'L', 'XL', 'XXL'].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={filters.priceBand}
            onChange={(e) => onUpdateFilters({ priceBand: e.target.value as CatalogFilters['priceBand'] })}
            className="border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-gold)] focus:outline-none"
          >
            <option value="all">Any Price</option>
            <option value="under-4000">Under ₹4,000</option>
            <option value="4000-7000">₹4,000 – ₹7,000</option>
            <option value="above-7000">Above ₹7,000</option>
          </select>

          <label className="inline-flex cursor-pointer items-center gap-2 border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={filters.inStockOnly}
              onChange={(e) => onUpdateFilters({ inStockOnly: e.target.checked })}
              className="accent-[#183F32]"
            />
            In stock only
          </label>

          <select
            value={filters.sortBy}
            onChange={(e) => onUpdateFilters({ sortBy: e.target.value as CatalogFilters['sortBy'] })}
            className="ml-auto border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-gold)] focus:outline-none"
          >
            <option value="newest">Sort: Newest</option>
            <option value="bestsellers">Sort: Best Sellers</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1 border border-[var(--border-subtle)] px-3 py-2 text-[11px] text-[var(--accent-gold)] hover:border-[var(--accent-gold)]"
            >
              <X className="h-3 w-3" />
              Clear
            </button>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="border border-[var(--border-subtle)] bg-[var(--bg-secondary)] py-20 text-center">
            <p className="font-display text-2xl text-[var(--text-primary)]">
              No pieces match your current selection.
            </p>
            <p className="mt-2 text-xs text-[var(--text-secondary)]">
              Adjust your department, category, or price filter to explore more of the archive.
            </p>
            <button
              type="button"
              onClick={onResetFilters}
              className="mt-6 border border-[#B49A6A] bg-[#183F32] px-6 py-2.5 text-[11px] uppercase tracking-[0.2em] text-[#F4F0E8]"
            >
              View Entire Archive
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {filtered.map((product) => (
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
        )}
      </div>
    </section>
  );
};
