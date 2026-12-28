import React, { useState } from 'react';
import { Minus, Plus, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
import { AtelierPlate } from './AtelierPlate';
import type { CartItem } from '../types/store';

interface CartDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  couponCode: string;
  isAuthenticated: boolean;
  freeShippingThreshold?: number;
  onClose: () => void;
  onUpdateQty: (key: string, delta: number) => void;
  onRemoveItem: (key: string) => void;
  onApplyCoupon: (code: string) => void;
  onCheckout: () => void;
  onContinueShopping: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  items,
  couponCode,
  isAuthenticated,
  freeShippingThreshold = 4999,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onApplyCoupon,
  onCheckout,
  onContinueShopping,
}) => {
  const [couponInput, setCouponInput] = useState(couponCode);
  const [couponStatus, setCouponStatus] = useState<{ ok: boolean; text: string } | null>(null);

  if (!isOpen) return null;

  const subtotal = items.reduce((acc, item) => acc + item.price * item.quantity, 0);
  const remainingForFree = Math.max(0, freeShippingThreshold - subtotal);

  const handleValidateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      onApplyCoupon('');
      setCouponStatus(null);
      return;
    }
    try {
      const res = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, items: items.map((i) => ({ productId: i.productId, quantity: i.quantity })) }),
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        setCouponStatus({ ok: false, text: data.error || 'Coupon not applicable.' });
        return;
      }
      onApplyCoupon(code);
      setCouponStatus({ ok: true, text: `Applied ${code} (-₹${data.discount.toLocaleString('en-IN')})` });
    } catch {
      setCouponStatus({ ok: false, text: 'Unable to validate coupon.' });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-black/70 backdrop-blur-xs" onClick={onClose} />
      <div className="animate-drawer-right relative z-10 flex h-full w-full max-w-md flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-primary)]">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-5">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[var(--accent-gold)]">Shopping Bag</p>
            <h2 className="font-display text-2xl text-[var(--text-primary)]">{items.reduce((a, b) => a + b.quantity, 0)} Pieces</h2>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
            <X className="h-5 w-5" />
          </button>
        </div>

        {items.length > 0 && (
          <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-6 py-2.5 text-[11px] text-[var(--text-secondary)]">
            {remainingForFree === 0
              ? 'Your order qualifies for complimentary shipping.'
              : `Add ₹${remainingForFree.toLocaleString('en-IN')} more for complimentary shipping.`}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-6 auv-scroll space-y-4">
          {items.length === 0 ? (
            <div className="py-16 text-center">
              <ShoppingBag className="mx-auto mb-3 h-7 w-7 text-[#B49A6A]" strokeWidth={1.4} />
              <p className="font-display text-2xl text-[var(--text-primary)]">Your bag is empty</p>
              <button
                type="button"
                onClick={onContinueShopping}
                className="mt-5 border border-[#B49A6A] px-6 py-2.5 text-[11px] uppercase tracking-[0.2em] text-[#B49A6A] hover:bg-[#B49A6A] hover:text-[#101110]"
              >
                Explore Archive
              </button>
            </div>
          ) : (
            items.map((item) => (
              <div key={item.key} className="flex gap-4 border-b border-[var(--border-subtle)] pb-4">
                <div className="h-24 w-20 shrink-0 overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-card)]">
                  {item.image ? (
                    <img src={item.image} alt={item.name} className="h-full w-full object-cover object-top" />
                  ) : item.atelierPlate ? (
                    <AtelierPlate variant={item.atelierPlate} label={item.name} />
                  ) : null}
                </div>
                <div className="flex flex-1 flex-col justify-between text-xs">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-display text-base text-[var(--text-primary)]">{item.name}</p>
                      <button type="button" onClick={() => onRemoveItem(item.key)} className="text-[var(--text-secondary)] hover:text-red-400">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)]">{item.color} · Size {item.size}</p>
                  </div>
                  <div className="flex items-center justify-between pt-2">
                    <div className="flex items-center border border-[var(--border-subtle)] bg-[var(--bg-card)]">
                      <button type="button" onClick={() => onUpdateQty(item.key, -1)} className="px-2 py-1 text-[var(--text-primary)]"><Minus className="h-3 w-3" /></button>
                      <span className="w-6 text-center tabular-nums">{item.quantity}</span>
                      <button type="button" onClick={() => onUpdateQty(item.key, 1)} className="px-2 py-1 text-[var(--text-primary)]"><Plus className="h-3 w-3" /></button>
                    </div>
                    <span className="tabular-nums font-medium text-[var(--text-primary)]">₹{(item.price * item.quantity).toLocaleString('en-IN')}</span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-6 space-y-4">
            <form onSubmit={handleValidateCoupon} className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
                <input
                  placeholder="Promo code (e.g. WELCOME10)"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  className="w-full border border-[var(--border-subtle)] bg-[var(--bg-card)] py-2 pl-9 pr-3 text-xs text-[var(--text-primary)] uppercase"
                />
              </div>
              <button type="submit" className="border border-[var(--border-subtle)] px-4 text-[10px] uppercase tracking-[0.18em] text-[var(--text-primary)] hover:border-[#B49A6A]">Apply</button>
            </form>
            {couponStatus && (
              <p className={`text-[11px] ${couponStatus.ok ? 'text-[#B49A6A]' : 'text-red-400'}`}>{couponStatus.text}</p>
            )}
            <div className="flex items-center justify-between text-sm">
              <span className="text-[var(--text-secondary)]">Estimated Subtotal</span>
              <span className="tabular-nums font-semibold text-[var(--text-primary)]">₹{subtotal.toLocaleString('en-IN')}</span>
            </div>
            <button
              type="button"
              onClick={onCheckout}
              className="w-full border border-[#183F32] bg-[#183F32] py-3.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#F4F0E8] transition-colors hover:bg-[#B49A6A] hover:border-[#B49A6A] hover:text-[#101110]"
            >
              {isAuthenticated ? 'Proceed to Checkout' : 'Sign In & Checkout'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
