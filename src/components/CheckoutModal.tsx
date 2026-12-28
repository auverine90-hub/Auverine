import React, { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, ShieldCheck, X } from 'lucide-react';
import { INDIAN_STATES } from '../data/catalog';
import type { CartItem, IntegrationStatus, OrderRecord, SavedAddress } from '../types/store';

interface CheckoutModalProps {
  isOpen: boolean;
  items: CartItem[];
  couponCode: string;
  integrationStatus: IntegrationStatus;
  savedAddresses: SavedAddress[];
  defaultEmail: string;
  defaultName: string;
  authToken: string | null;
  onRequireLogin: () => void;
  onClose: () => void;
  onOrderCreated: (order: OrderRecord) => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  isOpen,
  items,
  couponCode,
  integrationStatus,
  savedAddresses,
  defaultEmail,
  defaultName,
  authToken,
  onClose,
  onOrderCreated,
}) => {
  const [fullName, setFullName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [phone, setPhone] = useState('');
  const [street, setStreet] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('Maharashtra');
  const [pinCode, setPinCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'razorpay'>('cod');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState<{
    order: OrderRecord;
    sheetSynced: boolean;
    whatsappUrl: string;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setFullName((v) => v || defaultName);
      setEmail((v) => v || defaultEmail);
      setError('');
      setConfirmation(null);
    }
  }, [isOpen, defaultName, defaultEmail]);

  if (!isOpen) return null;

  const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const estShipping = subtotal >= integrationStatus.freeShippingThreshold ? 0 : (integrationStatus.standardShippingFee ?? 199);
  const estCod = paymentMethod === 'cod' ? integrationStatus.codFee : 0;
  const estTotal = subtotal + estShipping + estCod;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json', 'X-Auverine-Request': '1' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          customer: { fullName, email, phone, street, city, state, pinCode },
          items: items.map((i) => ({ productId: i.productId, size: i.size, color: i.color, quantity: i.quantity })),
          couponCode,
          paymentMethod,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not place order.');
        return;
      }
      setConfirmation({ order: data.order, sheetSynced: data.sheetSynced, whatsappUrl: data.whatsappUrl });
      onOrderCreated(data.order);
    } catch {
      setError('Unable to reach order service. Please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/80 backdrop-blur-xs" onClick={onClose} />
      <div className="relative z-10 max-h-[92vh] w-full max-w-2xl overflow-y-auto border border-[var(--border-subtle)] bg-[var(--bg-primary)] p-6 sm:p-8 auv-scroll">
        <div className="flex items-start justify-between border-b border-[var(--border-subtle)] pb-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[var(--accent-gold)]">Secure Checkout</p>
            <h2 className="font-display text-3xl text-[var(--text-primary)]">
              {confirmation ? 'Order Confirmed' : 'Complete Your Order'}
            </h2>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"><X className="h-5 w-5" /></button>
        </div>

        {confirmation ? (
          <div className="py-8 text-center space-y-5">
            <CheckCircle2 className="mx-auto h-12 w-12 text-[#B49A6A]" strokeWidth={1.4} />
            <div>
              <p className="font-mono text-sm text-[#B49A6A]">{confirmation.order.orderId}</p>
              <p className="mt-2 font-display text-3xl text-[var(--text-primary)]">Thank you, {confirmation.order.customer.fullName}</p>
              <p className="mt-2 text-xs text-[var(--text-secondary)]">
                Total: <strong className="text-[var(--text-primary)] tabular-nums">₹{confirmation.order.total.toLocaleString('en-IN')}</strong> · {confirmation.order.orderStatus}
              </p>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                {confirmation.sheetSynced ? 'Order synced to Google Sheets successfully.' : 'Order recorded in AUVERINE Control Center.'}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row justify-center gap-3 pt-2">
              <a
                href={confirmation.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 border border-[#183F32] bg-[#183F32] px-6 py-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#F4F0E8] hover:bg-[#B49A6A] hover:text-[#101110]"
              >
                Send Details on WhatsApp <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <button type="button" onClick={onClose} className="border border-[var(--border-subtle)] px-6 py-3 text-[11px] uppercase tracking-[0.2em] text-[var(--text-primary)]">
                Continue Browsing
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            {savedAddresses.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {savedAddresses.map((addr) => (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => {
                      setFullName(addr.fullName || fullName);
                      setPhone(addr.phone || phone);
                      setStreet(addr.street);
                      setCity(addr.city);
                      setState(addr.state);
                      setPinCode(addr.pinCode);
                    }}
                    className="border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-[10px] uppercase tracking-[0.14em] text-[#B49A6A] hover:border-[#B49A6A]"
                  >
                    Use {addr.label}
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input required placeholder="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} className="border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2.5 text-xs text-[var(--text-primary)]" />
              <input required type="tel" placeholder="Phone Number" value={phone} onChange={(e) => setPhone(e.target.value)} className="border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2.5 text-xs text-[var(--text-primary)]" />
              <input required type="email" placeholder="Email Address" value={email} onChange={(e) => setEmail(e.target.value)} className="sm:col-span-2 border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2.5 text-xs text-[var(--text-primary)]" />
              <input required placeholder="House / Street / Landmark" value={street} onChange={(e) => setStreet(e.target.value)} className="sm:col-span-2 border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2.5 text-xs text-[var(--text-primary)]" />
              <input required placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} className="border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2.5 text-xs text-[var(--text-primary)]" />
              <select value={state} onChange={(e) => setState(e.target.value)} className="border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2.5 text-xs text-[var(--text-primary)]">
                {INDIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <input required pattern="[1-9][0-9]{5}" placeholder="6-digit PIN Code" value={pinCode} onChange={(e) => setPinCode(e.target.value.replace(/\D/g, '').slice(0, 6))} className="border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] tabular-nums" />
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-4 space-y-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--accent-gold)]">Payment Method</p>
              <label className="flex cursor-pointer items-center justify-between border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 text-xs">
                <span className="flex items-center gap-2.5">
                  <input type="radio" checked={paymentMethod === 'cod'} onChange={() => setPaymentMethod('cod')} className="accent-[#183F32]" />
                  Cash on Delivery (COD)
                </span>
                <span className="text-[var(--text-secondary)] tabular-nums">+₹{integrationStatus.codFee}</span>
              </label>
              <label className={`flex items-center justify-between border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 text-xs ${integrationStatus.razorpayConfigured ? 'cursor-pointer' : 'opacity-50'}`}>
                <span className="flex items-center gap-2.5">
                  <input type="radio" disabled={!integrationStatus.razorpayConfigured} checked={paymentMethod === 'razorpay'} onChange={() => setPaymentMethod('razorpay')} className="accent-[#183F32]" />
                  UPI / Credit &amp; Debit Cards (Gateway)
                </span>
                <span className="text-[10px] uppercase tracking-[0.12em] text-[var(--accent-gold)]">
                  {integrationStatus.razorpayConfigured ? 'Ready' : 'Pending Gateway Keys'}
                </span>
              </label>
              <p className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#B49A6A]" /> Never stores card numbers, CVVs, or UPI PINs.
              </p>
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-4 text-xs space-y-1.5 tabular-nums">
              <div className="flex justify-between text-[var(--text-secondary)]"><span>Subtotal</span><span>₹{subtotal.toLocaleString('en-IN')}</span></div>
              <div className="flex justify-between text-[var(--text-secondary)]"><span>Shipping</span><span>{estShipping === 0 ? 'Complimentary' : `₹${estShipping}`}</span></div>
              {estCod > 0 && <div className="flex justify-between text-[var(--text-secondary)]"><span>COD Fee</span><span>₹{estCod}</span></div>}
              {couponCode && <div className="flex justify-between text-[#B49A6A]"><span>Coupon ({couponCode})</span><span>Calculated on server</span></div>}
              <div className="flex justify-between border-t border-[var(--border-subtle)] pt-2 text-base font-medium text-[var(--text-primary)]"><span>Estimated Total</span><span>₹{estTotal.toLocaleString('en-IN')}</span></div>
            </div>

            {error && <p className="text-xs text-red-400">{error}</p>}

            <button
              type="submit"
              disabled={submitting || items.length === 0}
              className="w-full border border-[#B49A6A] bg-[#183F32] py-3.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#F4F0E8] hover:bg-[#B49A6A] hover:text-[#101110] disabled:opacity-50"
            >
              {submitting ? 'Confirming Order...' : 'Place Order'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
