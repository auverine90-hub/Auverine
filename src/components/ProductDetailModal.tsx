import React, { useEffect, useState } from 'react';
import { Heart, Minus, Plus, Ruler, ShieldCheck, Star, Truck, X } from 'lucide-react';
import { AtelierPlate } from './AtelierPlate';
import type { Product, ProductReview } from '../types/store';

interface ProductDetailModalProps {
  product: Product | null;
  allProducts: Product[];
  recentlyViewedIds: string[];
  isWishlisted: boolean;
  onClose: () => void;
  onSelectProduct: (product: Product) => void;
  onToggleWishlist: (productId: string) => void;
  onAddToCart: (p: Product, sz: string, colorName: string, colorHex: string, qty: number) => void;
  onBuyNow: (p: Product, sz: string, colorName: string, colorHex: string, qty: number) => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  allProducts,
  isWishlisted,
  onClose,
  onSelectProduct,
  onToggleWishlist,
  onAddToCart,
  onBuyNow,
}) => {
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColorIdx, setSelectedColorIdx] = useState(0);
  const [qty, setQty] = useState(1);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [activeTab, setActiveTab] = useState<'details' | 'shipping' | 'size-guide' | 'reviews'>('details');
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [revName, setRevName] = useState('');
  const [revEmail, setRevEmail] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revComment, setRevComment] = useState('');
  const [revMsg, setRevMsg] = useState('');

  useEffect(() => {
    if (!product) return;
    setSelectedSize(product.sizes[0] || 'M');
    setSelectedColorIdx(0);
    setQty(1);
    setActiveImageIdx(0);
    setActiveTab('details');
    setRevMsg('');
    fetch(`/api/store/products/${product.id}/reviews`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.reviews) setReviews(d.reviews);
      })
      .catch(() => {});
  }, [product]);

  if (!product) return null;

  const selectedColor = product.colors[selectedColorIdx] || product.colors[0] || { name: 'Signature', hex: '#183F32' };
  const assetByUrl = new Map((product.imageAssets || []).flatMap((a) => [[a.detailUrl, a], [a.listingUrl, a], [a.originalUrl, a]] as Array<[string, NonNullable<typeof product.imageAssets>[number]]>));
  const colorSpecificUrls = product.images.filter(
    (u) => assetByUrl.get(u)?.colorName?.toLowerCase() === selectedColor.name.toLowerCase()
  );
  const sharedUrls = product.images.filter((u) => !assetByUrl.get(u)?.colorName);
  const galleryUrls =
    colorSpecificUrls.length > 0
      ? [...colorSpecificUrls, ...sharedUrls]
      : sharedUrls.length > 0
      ? sharedUrls
      : product.images;
  const safeImageIdx = activeImageIdx < galleryUrls.length ? activeImageIdx : 0;
  const activeUrl = galleryUrls[safeImageIdx] || '';
  const activeAsset = assetByUrl.get(activeUrl);
  const sizeAvailable =
    product.sizeStock && selectedSize in product.sizeStock
      ? product.sizeStock[selectedSize]
      : product.stockQty ?? (product.inStock ? 10 : 0);
  const outOfStock = !product.inStock || sizeAvailable <= 0;
  const related = allProducts
    .filter((p) => p.id !== product.id && (p.department === product.department || p.category === product.category))
    .slice(0, 4);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setRevMsg('');
    try {
      const res = await fetch(`/api/store/products/${product.id}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: revName,
          customerEmail: revEmail,
          rating: revRating,
          title: revTitle,
          comment: revComment,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRevMsg(data.error || 'Could not submit review.');
        return;
      }
      setRevMsg(data.message || 'Review submitted for moderation.');
      setRevTitle('');
      setRevComment('');
    } catch {
      setRevMsg('Network error submitting review.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4">
      <div className="fixed inset-0 bg-black/75 backdrop-blur-xs" onClick={onClose} />
      <div className="relative z-10 flex h-full w-full max-w-6xl flex-col overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-primary)] sm:h-[92vh]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close product view"
          className="absolute right-4 top-4 z-20 flex h-9 w-9 items-center justify-center border border-[var(--border-subtle)] bg-[#101110]/85 text-[#F4F0E8] hover:border-[#B49A6A]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex-1 overflow-y-auto auv-scroll">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Gallery Left */}
            <div className="lg:col-span-6 bg-[var(--bg-secondary)] p-4 sm:p-6">
              <div className="aspect-[3/4] w-full overflow-hidden border border-[var(--border-subtle)] bg-[#101110]">
                {activeUrl ? (
                  <img
                    src={activeAsset?.detailUrl || activeUrl}
                    alt={activeAsset?.altText || product.name}
                    referrerPolicy="no-referrer"
                    className={`h-full w-full object-cover ${product.imagePosition || 'object-top'}`}
                  />
                ) : product.atelierPlate ? (
                  <AtelierPlate variant={product.atelierPlate} label={product.name} />
                ) : (
                  <div className="flex h-full items-center justify-center font-display text-3xl tracking-[0.26em] text-[#B49A6A]">
                    AUVERINE
                  </div>
                )}
              </div>
              {galleryUrls.length > 1 && (
                <div className="mt-3 flex gap-2 overflow-x-auto">
                  {galleryUrls.map((img, i) => {
                    const thumbAsset = assetByUrl.get(img);
                    return (
                      <button
                        key={`${img}-${i}`}
                        type="button"
                        onClick={() => setActiveImageIdx(i)}
                        className={`h-20 w-16 shrink-0 overflow-hidden border ${
                          i === safeImageIdx ? 'border-[#B49A6A]' : 'border-[var(--border-subtle)]'
                        }`}
                      >
                        <img
                          src={thumbAsset?.listingUrl || img}
                          alt={thumbAsset?.altText || ''}
                          className="h-full w-full object-cover object-top"
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Contiguous Purchase Module Right */}
            <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-medium uppercase tracking-[0.22em] text-[var(--accent-gold)]">
                  <span>
                    {product.department} · {product.categoryLabel}
                  </span>
                  {product.sku && (
                    <span className="font-mono text-[var(--text-secondary)]">{product.sku}</span>
                  )}
                </div>

                <h2 className="mt-3 font-display text-3xl font-normal text-[var(--text-primary)] sm:text-4xl">
                  {product.name}
                </h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">{product.subtitle}</p>

                <div className="mt-5 flex items-baseline gap-3 tabular-nums">
                  <span className="text-2xl font-medium text-[var(--text-primary)]">
                    ₹{product.price.toLocaleString('en-IN')}
                  </span>
                  {product.originalPrice && product.originalPrice > product.price && (
                    <span className="text-sm text-[var(--text-secondary)] line-through">
                      ₹{product.originalPrice.toLocaleString('en-IN')}
                    </span>
                  )}
                  <span className="text-[11px] text-[var(--text-secondary)]">Inclusive of taxes</span>
                </div>

                {/* Color selection */}
                <div className="mt-6">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--text-secondary)]">
                    Colour: <span className="text-[var(--text-primary)]">{selectedColor.name}</span>
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-2.5">
                    {product.colors.map((c, idx) => (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => {
                          setSelectedColorIdx(idx);
                          setActiveImageIdx(0);
                        }}
                        className={`flex items-center gap-2 border px-3 py-1.5 text-xs transition-colors ${
                          idx === selectedColorIdx
                            ? 'border-[#B49A6A] bg-[var(--bg-card)] text-[var(--text-primary)]'
                            : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <span className="h-3 w-3 rounded-full border border-white/20" style={{ backgroundColor: c.hex }} />
                        {c.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Size selection */}
                <div className="mt-6">
                  <div className="flex items-center justify-between">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--text-secondary)]">
                      Size: <span className="text-[var(--text-primary)]">{selectedSize}</span>
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('size-guide')}
                      className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.16em] text-[var(--accent-gold)] hover:underline"
                    >
                      <Ruler className="h-3 w-3" />
                      Size Guide
                    </button>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {product.sizes.map((sz) => {
                      const szQty = product.sizeStock && sz in product.sizeStock ? product.sizeStock[sz] : 1;
                      return (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => setSelectedSize(sz)}
                          className={`min-w-[48px] border px-3 py-2 text-xs font-medium tabular-nums transition-colors ${
                            sz === selectedSize
                              ? 'border-[#B49A6A] bg-[#183F32] text-[#F4F0E8]'
                              : szQty <= 0
                              ? 'border-[var(--border-subtle)] text-[var(--text-secondary)]/50 line-through'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:border-[#B49A6A]'
                          }`}
                        >
                          {sz}
                        </button>
                      );
                    })}
                  </div>
                  <p className={`mt-2 text-[11px] tabular-nums ${outOfStock ? 'text-red-400' : sizeAvailable <= 3 ? 'text-[#B49A6A]' : 'text-[var(--text-secondary)]'}`}>
                    {outOfStock
                      ? 'Currently out of stock in this size'
                      : sizeAvailable <= 3
                      ? `Only ${sizeAvailable} left in size ${selectedSize}`
                      : `In stock (${sizeAvailable} available)`}
                  </p>
                </div>

                {/* Quantity + Actions */}
                <div className="mt-6 flex flex-col gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex items-center border border-[var(--border-subtle)] bg-[var(--bg-card)]">
                      <button
                        type="button"
                        onClick={() => setQty((q) => Math.max(1, q - 1))}
                        className="px-3 py-2.5 text-[var(--text-primary)] hover:text-[#B49A6A]"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-8 text-center text-xs tabular-nums">{qty}</span>
                      <button
                        type="button"
                        onClick={() => setQty((q) => Math.min(Math.max(1, sizeAvailable), 10, q + 1))}
                        className="px-3 py-2.5 text-[var(--text-primary)] hover:text-[#B49A6A]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={outOfStock}
                      onClick={() => onAddToCart(product, selectedSize, selectedColor.name, selectedColor.hex, qty)}
                      className="flex-1 border border-[#183F32] bg-[#183F32] py-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#F4F0E8] transition-colors hover:bg-[#B49A6A] hover:border-[#B49A6A] hover:text-[#101110] disabled:opacity-40"
                    >
                      {outOfStock ? 'Out of Stock' : 'Add to Bag'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleWishlist(product.id)}
                      aria-label="Toggle wishlist"
                      className="flex h-[42px] w-[42px] items-center justify-center border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:border-[#B49A6A]"
                    >
                      <Heart className="h-4 w-4" fill={isWishlisted ? '#B49A6A' : 'none'} />
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={outOfStock}
                    onClick={() => onBuyNow(product, selectedSize, selectedColor.name, selectedColor.hex, qty)}
                    className="w-full border border-[#B49A6A] bg-transparent py-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B49A6A] transition-colors hover:bg-[#B49A6A] hover:text-[#101110] disabled:opacity-40"
                  >
                    Buy Now
                  </button>
                </div>

                {/* Info Tabs */}
                <div className="mt-8 border-t border-[var(--border-subtle)] pt-5">
                  <div className="flex gap-5 overflow-x-auto border-b border-[var(--border-subtle)] pb-2.5 text-[10px] font-semibold uppercase tracking-[0.18em]">
                    {(['details', 'size-guide', 'shipping', 'reviews'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setActiveTab(t)}
                        className={`whitespace-nowrap transition-colors ${
                          activeTab === t ? 'text-[var(--accent-gold)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {t === 'size-guide' ? 'Size Guide' : t === 'reviews' ? `Reviews (${reviews.length})` : t}
                      </button>
                    ))}
                  </div>

                  <div className="mt-4 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {activeTab === 'details' && (
                      <div className="space-y-3">
                        <p>{product.description}</p>
                        <p><strong className="text-[var(--text-primary)]">Fabric:</strong> {product.fabric}</p>
                        <p><strong className="text-[var(--text-primary)]">Fit:</strong> {product.fitNote}</p>
                        {product.care.length > 0 && (
                          <ul className="list-disc pl-4 space-y-1">
                            {product.care.map((c) => <li key={c}>{c}</li>)}
                          </ul>
                        )}
                      </div>
                    )}
                    {activeTab === 'size-guide' && (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-[11px] tabular-nums">
                          <thead>
                            <tr className="border-b border-[var(--border-subtle)] text-[var(--text-primary)]">
                              <th className="py-2 pr-3">Size</th>
                              <th className="py-2 pr-3">Chest (in)</th>
                              <th className="py-2 pr-3">Waist (in)</th>
                              <th className="py-2">Hip (in)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--border-subtle)]/50">
                            {[
                              ['XS', '34–35', '27–28', '36–37'],
                              ['S', '36–37', '29–30', '38–39'],
                              ['M', '38–40', '31–33', '40–42'],
                              ['L', '41–43', '34–36', '43–45'],
                              ['XL', '44–46', '37–39', '46–48'],
                              ['XXL', '47–49', '40–42', '49–51'],
                            ].map((row) => (
                              <tr key={row[0]}>
                                <td className="py-2 pr-3 font-medium text-[var(--text-primary)]">{row[0]}</td>
                                <td className="py-2 pr-3">{row[1]}</td>
                                <td className="py-2 pr-3">{row[2]}</td>
                                <td className="py-2">{row[3]}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                    {activeTab === 'shipping' && (
                      <div className="space-y-2.5">
                        <p className="flex items-start gap-2"><Truck className="h-4 w-4 text-[#B49A6A] shrink-0 mt-0.5" /> Complimentary shipping on orders above ₹4,999. Standard delivery 3–8 business days across India.</p>
                        <p className="flex items-start gap-2"><ShieldCheck className="h-4 w-4 text-[#B49A6A] shrink-0 mt-0.5" /> 14-day return &amp; exchange window for unworn garments with original atelier tags.</p>
                      </div>
                    )}
                    {activeTab === 'reviews' && (
                      <div className="space-y-4">
                        {reviews.length === 0 ? (
                          <p>No published reviews yet for this piece. Share your experience below.</p>
                        ) : (
                          reviews.map((r) => (
                            <div key={r.id} className="border-b border-[var(--border-subtle)]/60 pb-3">
                              <div className="flex items-center justify-between">
                                <span className="font-medium text-[var(--text-primary)]">{r.customerName}</span>
                                <span className="flex items-center gap-0.5 text-[#B49A6A]">
                                  {Array.from({ length: r.rating }).map((_, i) => <Star key={i} className="h-3 w-3 fill-current" />)}
                                </span>
                              </div>
                              <p className="mt-1 font-medium text-[var(--text-primary)]">{r.title}</p>
                              <p className="mt-0.5">{r.comment}</p>
                            </div>
                          ))
                        )}
                        <form onSubmit={handleSubmitReview} className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
                          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--text-primary)]">Write a Review</p>
                          <div className="grid grid-cols-2 gap-2">
                            <input required placeholder="Your name" value={revName} onChange={(e) => setRevName(e.target.value)} className="border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-primary)]" />
                            <input required type="email" placeholder="Your email" value={revEmail} onChange={(e) => setRevEmail(e.target.value)} className="border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-primary)]" />
                          </div>
                          <div className="flex gap-2">
                            <input placeholder="Headline" value={revTitle} onChange={(e) => setRevTitle(e.target.value)} className="flex-1 border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-primary)]" />
                            <select value={revRating} onChange={(e) => setRevRating(Number(e.target.value))} className="border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-primary)]">
                              {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} ★</option>)}
                            </select>
                          </div>
                          <textarea required rows={2} placeholder="Share fit, fabric & finish notes..." value={revComment} onChange={(e) => setRevComment(e.target.value)} className="w-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-primary)]" />
                          <button type="submit" className="border border-[#B49A6A] px-4 py-2 text-[10px] uppercase tracking-[0.2em] text-[#B49A6A] hover:bg-[#B49A6A] hover:text-[#101110]">Submit Review</button>
                          {revMsg && <p className="text-[11px] text-[#B49A6A]">{revMsg}</p>}
                        </form>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {related.length > 0 && (
            <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-6 sm:p-8">
              <p className="mb-4 text-[10px] font-semibold uppercase tracking-[0.24em] text-[var(--accent-gold)]">
                You May Also Consider
              </p>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {related.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectProduct(item)}
                    className="group border border-[var(--border-subtle)] bg-[var(--bg-card)] text-left"
                  >
                    <div className="aspect-[3/4] overflow-hidden bg-[#101110]">
                      {item.images[0] ? (
                        <img src={item.images[0]} alt={item.name} className={`h-full w-full object-cover ${item.imagePosition || 'object-top'} group-hover:scale-105 transition-transform`} />
                      ) : item.atelierPlate ? (
                        <AtelierPlate variant={item.atelierPlate} label={item.name} />
                      ) : null}
                    </div>
                    <div className="p-3">
                      <p className="truncate font-display text-base text-[var(--text-primary)]">{item.name}</p>
                      <p className="mt-1 text-xs tabular-nums text-[var(--text-secondary)]">₹{item.price.toLocaleString('en-IN')}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
