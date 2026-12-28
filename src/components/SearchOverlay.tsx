import React, { useMemo } from 'react';
import { Search, X } from 'lucide-react';
import type { Product, ProductCategory, ProductDepartment } from '../types/store';

interface SearchOverlayProps {
  isOpen: boolean;
  query: string;
  products: Product[];
  onQueryChange: (q: string) => void;
  onClose: () => void;
  onSelectProduct: (p: Product) => void;
  onSearchSubmit: (q: string) => void;
  onSelectCategory: (cat: ProductCategory | 'all' | 'new-arrivals' | 'bestsellers', dept?: ProductDepartment | 'all') => void;
}

export const SearchOverlay: React.FC<SearchOverlayProps> = ({
  isOpen,
  query,
  products,
  onQueryChange,
  onClose,
  onSelectProduct,
  onSearchSubmit,
  onSelectCategory,
}) => {
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products.slice(0, 4);
    return products
      .filter((p) => `${p.name} ${p.sku || ''} ${p.categoryLabel} ${p.department} ${p.keywords.join(' ')}`.toLowerCase().includes(q))
      .slice(0, 6);
  }, [query, products]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col">
      <div className="fixed inset-0 bg-black/75 backdrop-blur-xs" onClick={onClose} />
      <div className="relative z-10 border-b border-[var(--border-subtle)] bg-[var(--bg-primary)] px-5 py-8 sm:px-8">
        <div className="mx-auto max-w-4xl">
          <div className="flex items-center justify-between gap-4 border-b border-[var(--accent-gold)] pb-3">
            <Search className="h-5 w-5 text-[#B49A6A]" strokeWidth={1.5} />
            <input
              autoFocus
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onSearchSubmit(query);
                if (e.key === 'Escape') onClose();
              }}
              placeholder="Search dresses, linen shirts, blazers, SKU..."
              className="flex-1 bg-transparent font-display text-2xl text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none"
            />
            <button type="button" onClick={onClose} className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-5 flex flex-wrap gap-2 text-[10px] uppercase tracking-[0.18em]">
            {[
              { label: 'Men', dept: 'men' as const, cat: 'all' as const },
              { label: 'Women', dept: 'women' as const, cat: 'all' as const },
              { label: 'Unisex', dept: 'unisex' as const, cat: 'all' as const },
              { label: 'New Arrivals', dept: 'all' as const, cat: 'new-arrivals' as const },
              { label: 'Best Sellers', dept: 'all' as const, cat: 'bestsellers' as const },
            ].map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => onSelectCategory(chip.cat, chip.dept)}
                className="border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-[var(--text-secondary)] hover:border-[#B49A6A] hover:text-[var(--text-primary)]"
              >
                {chip.label}
              </button>
            ))}
          </div>

          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {matches.map((p) => (
              <button key={p.id} type="button" onClick={() => onSelectProduct(p)} className="border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2 text-left hover:border-[#B49A6A]">
                {p.images[0] && (
                  <img src={p.images[0]} alt={p.name} className="aspect-[3/4] w-full object-cover object-top" />
                )}
                <p className="mt-2 truncate font-display text-sm text-[var(--text-primary)]">{p.name}</p>
                <p className="text-[11px] tabular-nums text-[var(--text-secondary)]">₹{p.price.toLocaleString('en-IN')}</p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
