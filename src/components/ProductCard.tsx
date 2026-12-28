import React from 'react';
import { Heart, ShoppingBag } from 'lucide-react';
import { AtelierPlate } from './AtelierPlate';
import type { Product } from '../types/store';

interface ProductCardProps {
  product: Product;
  isWishlisted: boolean;
  onToggleWishlist: (productId: string) => void;
  onQuickView: (product: Product) => void;
  onQuickAdd: (product: Product, colorName: string, colorHex: string) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  isWishlisted,
  onToggleWishlist,
  onQuickView,
  onQuickAdd,
}) => {
  const defaultColor = product.colors[0] || { name: 'Signature', hex: '#183F32' };
  const hasDiscount = product.originalPrice && product.originalPrice > product.price;
  const stockLabel =
    !product.inStock || product.stockQty === 0
      ? 'Sold Out'
      : product.tag || (product.department === 'unisex' ? 'Unisex' : undefined);

  return (
    <article className="group flex flex-col border border-[var(--border-subtle)] bg-[var(--bg-card)] transition-transform duration-300 hover:-translate-y-0.5">
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-[var(--bg-secondary)]">
        <button
          type="button"
          onClick={() => onQuickView(product)}
          className="block h-full w-full text-left"
          aria-label={`View ${product.name}`}
        >
          {(() => {
            const firstUrl = product.images[0];
            const firstAsset = firstUrl
              ? product.imageAssets?.find(
                  (a) => a.detailUrl === firstUrl || a.listingUrl === firstUrl || a.originalUrl === firstUrl
                )
              : undefined;
            const displaySrc = firstAsset?.listingUrl || firstUrl;
            return displaySrc ? (
              <img
                src={displaySrc}
                alt={firstAsset?.altText || product.name}
                loading="lazy"
                referrerPolicy="no-referrer"
                className={`h-full w-full object-cover ${product.imagePosition || 'object-top'} transition-transform duration-700 ease-out group-hover:scale-[1.03]`}
              />
            ) : product.atelierPlate ? (
              <AtelierPlate variant={product.atelierPlate} label={product.name} />
            ) : (
              <div className="flex h-full items-center justify-center bg-[#181A18] font-display text-2xl tracking-[0.25em] text-[#B49A6A]">
                AUVERINE
              </div>
            );
          })()}
        </button>

        {stockLabel && (
          <span className="pointer-events-none absolute left-3 top-3 border border-[var(--border-subtle)] bg-[#101110]/85 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.16em] text-[#F4F0E8] backdrop-blur-xs">
            {stockLabel}
          </span>
        )}

        <button
          type="button"
          onClick={() => onToggleWishlist(product.id)}
          aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
          className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center border border-[var(--border-subtle)] bg-[#101110]/80 text-[#F4F0E8] transition-colors hover:border-[#B49A6A] hover:text-[#B49A6A]"
        >
          <Heart className="h-3.5 w-3.5" fill={isWishlisted ? '#B49A6A' : 'none'} strokeWidth={1.6} />
        </button>

        {product.inStock && (product.stockQty === undefined || product.stockQty > 0) && (
          <button
            type="button"
            onClick={() => onQuickAdd(product, defaultColor.name, defaultColor.hex)}
            className="absolute inset-x-3 bottom-3 flex translate-y-2 items-center justify-center gap-2 border border-[#B49A6A]/70 bg-[#101110]/92 py-2.5 text-[10px] font-medium uppercase tracking-[0.2em] text-[#F4F0E8] opacity-0 backdrop-blur-xs transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 hover:bg-[#183F32]"
          >
            <ShoppingBag className="h-3.5 w-3.5" strokeWidth={1.5} />
            Quick Add
          </button>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-[var(--text-secondary)]">
            {product.department} · {product.categoryLabel}
          </p>
          <button
            type="button"
            onClick={() => onQuickView(product)}
            className="mt-1.5 block text-left font-display text-lg font-medium leading-snug text-[var(--text-primary)] transition-colors hover:text-[var(--accent-gold)]"
          >
            {product.name}
          </button>
        </div>

        <div className="mt-3 flex items-baseline justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]/60">
          <div className="flex items-baseline gap-2 tabular-nums">
            <span className="text-sm font-medium text-[var(--text-primary)]">
              ₹{product.price.toLocaleString('en-IN')}
            </span>
            {hasDiscount && (
              <span className="text-xs text-[var(--text-secondary)] line-through">
                ₹{product.originalPrice!.toLocaleString('en-IN')}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {product.colors.slice(0, 3).map((c) => (
              <span
                key={c.name}
                title={c.name}
                className="h-2.5 w-2.5 rounded-full border border-[var(--border-subtle)]"
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>
        </div>
      </div>
    </article>
  );
};
