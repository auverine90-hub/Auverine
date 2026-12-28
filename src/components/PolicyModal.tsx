import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { PolicyKey } from '../types/store';

interface PolicyModalProps {
  policy: PolicyKey | null;
  onClose: () => void;
}

const POLICY_CONTENT: Record<PolicyKey, { title: string; body: string[] }> = {
  story: {
    title: 'The AUVERINE Story',
    body: [
      'AUVERINE is a contemporary quiet-luxury fashion house dressing both men and women beyond passing trends.',
      'Each release prioritizes traceable natural fibres — Belgian flax linen, mulberry silk, and virgin wool hopsack — finished with restrained tailoring and clean architectural drape.',
    ],
  },
  contact: {
    title: 'Contact Concierge',
    body: [
      'Reach our client care desk at auverine90@gmail.com or WhatsApp +91 84558 05426.',
      'You may also raise a direct support ticket below for order assistance, sizing advice, or exchanges.',
    ],
  },
  faq: {
    title: 'Frequently Asked Questions',
    body: [
      'Dispatch: Orders typically ship within 2–3 business days. Metro deliveries arrive in 3–5 business days; other Indian locations in 5–8 business days.',
      'Payments: Cash on Delivery is active nationwide. UPI and card payments activate once merchant gateway credentials are connected.',
      'Sizing: Every product page provides a detailed measurement guide. Relaxed unisex silhouettes are cut for comfortable ease.',
    ],
  },
  shipping: {
    title: 'Shipping & Delivery',
    body: [
      'Complimentary shipping applies automatically on qualifying orders above the active threshold.',
      'Tracking numbers and courier details appear inside your Client Account and Order Tracking view once dispatched.',
    ],
  },
  returns: {
    title: 'Returns & Refunds',
    body: [
      'Unworn garments with original tags may be submitted for return or exchange within 14 days of delivery.',
      'Submit a return request from your Account > Orders view. Approved refunds are processed back to the original payment method or bank account.',
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    body: [
      'Customer account information, shipping addresses, and order records are used solely to fulfill orders and provide client support.',
      'AUVERINE never stores raw card numbers, CVVs, or UPI PINs.',
    ],
  },
  terms: {
    title: 'Terms & Conditions',
    body: [
      'All prices are listed in INR. Final order totals, coupons, and stock availability are validated authoritatively on the server at checkout.',
      'Orders in Pending, Confirmed, or Processing status may be cancelled self-service prior to dispatch.',
    ],
  },
};

export const PolicyModal: React.FC<PolicyModalProps> = ({ policy, onClose }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [orderId, setOrderId] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState('');

  if (!policy) return null;
  const content = POLICY_CONTENT[policy];

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('');
    try {
      const res = await fetch('/api/support/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, orderId, subject, message }),
      });
      const data = await res.json();
      setStatus(data.message || data.error || 'Submitted.');
      if (res.ok) {
        setSubject('');
        setMessage('');
        setOrderId('');
      }
    } catch {
      setStatus('Unable to reach support desk right now.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/75 backdrop-blur-xs" onClick={onClose} />
      <div className="relative z-10 max-h-[88vh] w-full max-w-lg overflow-y-auto border border-[var(--border-subtle)] bg-[var(--bg-primary)] p-7 auv-scroll">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
          <h2 className="font-display text-3xl text-[var(--text-primary)]">{content.title}</h2>
          <button type="button" onClick={onClose} className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"><X className="h-5 w-5" /></button>
        </div>
        <div className="mt-5 space-y-3 text-xs leading-relaxed text-[var(--text-secondary)]">
          {content.body.map((p) => <p key={p}>{p}</p>)}
        </div>

        {policy === 'contact' && (
          <form onSubmit={handleSubmitTicket} className="mt-6 space-y-3 border-t border-[var(--border-subtle)] pt-5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#B49A6A]">Open a Support Ticket</p>
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="Full Name" value={name} onChange={(e) => setName(e.target.value)} className="border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-primary)]" />
              <input required type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} className="border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-primary)]" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Order ID (optional)" value={orderId} onChange={(e) => setOrderId(e.target.value)} className="border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-primary)]" />
              <input required placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} className="border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-primary)]" />
            </div>
            <textarea required rows={3} placeholder="How can our concierge assist?" value={message} onChange={(e) => setMessage(e.target.value)} className="w-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-primary)]" />
            <button type="submit" className="w-full border border-[#183F32] bg-[#183F32] py-2.5 text-[11px] uppercase tracking-[0.2em] text-[#F4F0E8] hover:bg-[#B49A6A] hover:text-[#101110]">Submit Request</button>
            {status && <p className="text-xs text-[#B49A6A]">{status}</p>}
          </form>
        )}
      </div>
    </div>
  );
};
