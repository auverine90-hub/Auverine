import React from 'react';
import { Heart, Trash2, X } from 'lucide-react';
import { AtelierPlate } from './AtelierPlate';
import type { Product } from '../types/store';

interface WishlistDrawerProps {
  isOpen: boolean;
  products: Product[];
  wishlistIds: string[];
  onClose: () => void;
  onRemove: (productId: string) => void;
  onSelectProduct: (product: Product) => void;
  onMoveToBag: (product: Product) => void;
}

export const WishlistDrawer: React.FC<WishlistDrawerProps> = ({
  isOpen,
  products,
  wishlistIds,
  onClose,
  onRemove,
  onSelectProduct,
  onMoveToBag,
}) => {
  if (!isOpen) return null;
  const saved = products.filter((p) => wishlistIds.includes(p.id));

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-black/70 backdrop-blur-xs" onClick={onClose} />
      <div className="animate-drawer-right relative z-10 flex h-full w-full max-w-md flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-primary)]">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-5">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[var(--accent-gold)]">Saved Pieces</p>
            <h2 className="font-display text-2xl text-[var(--text-primary)]">Wishlist ({saved.length})</h2>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"><X className="h-5 w-5" /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 auv-scroll space-y-4">
          {saved.length === 0 ? (
            <div className="py-16 text-center text-xs text-[var(--text-secondary)]">
              <Heart className="mx-auto mb-3 h-7 w-7 text-[#B49A6A]" strokeWidth={1.4} />
              Save pieces you love to revisit them anytime.
            </div>
          ) : (
            saved.map((p) => (
              <div key={p.id} className="flex gap-4 border-b border-[var(--border-subtle)] pb-4">
                <button type="button" onClick={() => onSelectProduct(p)} className="h-24 w-20 shrink-0 overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-card)]">
                  {p.images[0] ? (
                    <img src={p.images[0]} alt={p.name} className="h-full w-full object-cover object-top" />
                  ) : p.atelierPlate ? (
                    <AtelierPlate variant={p.atelierPlate} label={p.name} />
                  ) : null}
                </button>
                <div className="flex flex-1 flex-col justify-between text-xs">
                  <div className="flex justify-between gap-2">
                    <button type="button" onClick={() => onSelectProduct(p)} className="text-left font-display text-base text-[var(--text-primary)] hover:text-[#B49A6A]">
                      {p.name}
                    </button>
                    <button type="button" onClick={() => onRemove(p.id)} className="text-[var(--text-secondary)] hover:text-red-400">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between pt-2">
                    <span className="tabular-nums text-[var(--text-primary)]">₹{p.price.toLocaleString('en-IN')}</span>
                    <button type="button" onClick={() => onMoveToBag(p)} className="border border-[#B49A6A] px-3 py-1 text-[10px] uppercase tracking-[0.16em] text-[#B49A6A] hover:bg-[#B49A6A] hover:text-[#101110]">
                      Select Size
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
