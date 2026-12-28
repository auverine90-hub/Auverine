import React, { useEffect, useState } from 'react';
import { Bell, Check, MessageSquare, Star } from 'lucide-react';
import { staffFetch } from './api';
import type { ProductReview, StoreNotification, SupportTicket } from '../../types/store';

interface Subscriber {
  email: string;
  consentedAt: string;
  source: string;
  syncedToEsp: boolean;
}

export const AdminSupport: React.FC<{ token: string | null; isAdmin?: boolean }> = ({ token, isAdmin = true }) => {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [subscribers, setSubscribers] = useState<Subscriber[]>([]);
  const [notifications, setNotifications] = useState<StoreNotification[]>([]);
  const [activeTicket, setActiveTicket] = useState<SupportTicket | null>(null);
  const [reply, setReply] = useState('');
  const [tab, setTab] = useState<'tickets' | 'reviews' | 'subscribers' | 'notifications'>('tickets');

  const load = async () => {
    const res = await staffFetch('/api/manage/support', {}, token);
    if (res.ok) {
      const d = await res.json();
      setTickets(d.tickets || []);
      setReviews(d.reviews || []);
      setSubscribers(d.subscribers || []);
      setNotifications(d.notifications || []);
    }
  };

  useEffect(() => { void load(); }, [token]);

  const handleReply = async (status: SupportTicket['status']) => {
    if (!activeTicket || !reply.trim()) return;
    const res = await staffFetch(`/api/manage/support/tickets/${activeTicket.id}/reply`, {
      method: 'POST',
      body: JSON.stringify({ body: reply.trim(), status }),
    }, token);
    if (res.ok) {
      const d = await res.json();
      setActiveTicket(d.ticket);
      setTickets((prev) => prev.map((t) => (t.id === d.ticket.id ? d.ticket : t)));
      setReply('');
    }
  };

  const handleModerateReview = async (reviewId: string, approved: boolean) => {
    const res = await staffFetch(`/api/manage/reviews/${reviewId}`, {
      method: 'PATCH',
      body: JSON.stringify({ approved }),
    }, token);
    if (res.ok) await load();
  };

  return (
    <div className="space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="font-display text-3xl text-[#F4F0E8]">Support, Reviews &amp; Alerts</h2>
        <div className="flex border border-[#343832] bg-[#181A18]">
          {[
            { k: 'tickets', label: `Tickets (${tickets.length})` },
            { k: 'reviews', label: `Reviews (${reviews.length})` },
            ...(isAdmin ? [{ k: 'subscribers', label: `Subscribers (${subscribers.length})` }] : []),
            { k: 'notifications', label: `Alerts (${notifications.filter((n) => !n.read).length})` },
          ].map((item) => (
            <button key={item.k} type="button" onClick={() => setTab(item.k as typeof tab)} className={`px-3.5 py-2 uppercase tracking-[0.12em] ${tab === item.k ? 'bg-[#183F32] text-[#F4F0E8]' : 'text-[#A8AAA3]'}`}>
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'tickets' && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="xl:col-span-5 border border-[#343832] bg-[#181A18] divide-y divide-[#343832]/70">
            {tickets.length === 0 ? (
              <p className="p-8 text-center text-[#A8AAA3]"><MessageSquare className="mx-auto mb-2 h-5 w-5 text-[#B49A6A]" /> No customer tickets submitted yet.</p>
            ) : tickets.map((t) => (
              <button key={t.id} type="button" onClick={() => setActiveTicket(t)} className={`block w-full p-4 text-left hover:bg-[#202320] ${activeTicket?.id === t.id ? 'bg-[#183F32]/30' : ''}`}>
                <div className="flex justify-between"><span className="font-mono text-[#B49A6A]">{t.id}</span><span className="uppercase text-[10px] text-[#A8AAA3]">{t.status}</span></div>
                <p className="mt-1 font-medium text-[#F4F0E8]">{t.subject}</p>
                <p className="text-[#A8AAA3]">{t.customerName} · {t.customerEmail}</p>
              </button>
            ))}
          </div>
          <div className="xl:col-span-7 border border-[#343832] bg-[#181A18] p-5 space-y-4">
            {!activeTicket ? (
              <p className="py-10 text-center text-[#A8AAA3]">Select a support ticket to view conversation and reply.</p>
            ) : (
              <>
                <div className="border-b border-[#343832] pb-3">
                  <p className="font-display text-2xl text-[#F4F0E8]">{activeTicket.subject}</p>
                  <p className="text-[#A8AAA3]">{activeTicket.customerName} ({activeTicket.customerEmail}){activeTicket.orderId ? ` · Order ${activeTicket.orderId}` : ''}</p>
                </div>
                <div className="space-y-3 max-h-64 overflow-y-auto auv-scroll">
                  {activeTicket.messages.map((m, idx) => (
                    <div key={idx} className={`border p-3 ${m.sender === 'staff' ? 'border-[#B49A6A]/50 bg-[#183F32]/25' : 'border-[#343832] bg-[#202320]'}`}>
                      <p className="text-[10px] uppercase tracking-[0.14em] text-[#B49A6A]">{m.senderName} · {new Date(m.createdAt).toLocaleString('en-IN')}</p>
                      <p className="mt-1 text-[#F4F0E8]">{m.body}</p>
                    </div>
                  ))}
                </div>
                <textarea rows={3} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Type staff response..." className="w-full border border-[#343832] bg-[#101110] p-3 text-[#F4F0E8]" />
                <div className="flex gap-2">
                  <button type="button" onClick={() => handleReply('in_progress')} className="border border-[#B49A6A] px-4 py-2 text-[#B49A6A]">Send Reply</button>
                  <button type="button" onClick={() => handleReply('resolved')} className="border border-[#183F32] bg-[#183F32] px-4 py-2 text-[#F4F0E8]">Reply &amp; Resolve</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {tab === 'reviews' && (
        <div className="space-y-3">
          {reviews.length === 0 ? (
            <div className="border border-[#343832] bg-[#181A18] p-8 text-center text-[#A8AAA3]"><Star className="mx-auto mb-2 h-5 w-5 text-[#B49A6A]" /> No customer reviews pending moderation.</div>
          ) : reviews.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-4 border border-[#343832] bg-[#181A18] p-4">
              <div>
                <p className="text-[#F4F0E8]"><strong>{r.productName}</strong> · {r.rating} ★ — {r.title}</p>
                <p className="mt-1 text-[#A8AAA3]">{r.comment}</p>
                <p className="mt-1 text-[10px] text-[#7D8079]">By {r.customerName} ({r.customerEmail}) {r.verifiedPurchase ? '· Verified Purchase' : ''}</p>
              </div>
              <button type="button" onClick={() => handleModerateReview(r.id, !r.approved)} className={`inline-flex items-center gap-1 border px-3 py-1.5 text-[10px] uppercase tracking-[0.16em] ${r.approved ? 'border-emerald-500/60 text-emerald-400' : 'border-[#B49A6A] text-[#B49A6A]'}`}>
                <Check className="h-3 w-3" /> {r.approved ? 'Published (Hide)' : 'Approve & Publish'}
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === 'subscribers' && isAdmin && (
        <div className="border border-[#343832] bg-[#181A18] overflow-x-auto">
          <table className="w-full text-left">
            <thead className="border-b border-[#343832] bg-[#202320] text-[10px] uppercase tracking-[0.16em] text-[#A8AAA3]">
              <tr><th className="p-3">Email</th><th className="p-3">Date</th><th className="p-3">ESP Synced</th></tr>
            </thead>
            <tbody className="divide-y divide-[#343832]/60">
              {subscribers.length === 0 ? <tr><td colSpan={3} className="p-8 text-center text-[#A8AAA3]">No subscribers yet.</td></tr> : subscribers.map((s) => (
                <tr key={s.email}>
                  <td className="p-3 text-[#F4F0E8]">{s.email}</td>
                  <td className="p-3 text-[#A8AAA3]">{new Date(s.consentedAt).toLocaleString('en-IN')}</td>
                  <td className="p-3 text-[#B49A6A]">{s.syncedToEsp ? 'Synced' : 'Stored locally'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'notifications' && (
        <div className="space-y-2.5">
          {isAdmin && notifications.some((n) => !n.read) && (
            <button type="button" onClick={async () => { await staffFetch('/api/admin/notifications/mark-read', { method: 'POST' }, token); await load(); }} className="border border-[#343832] px-3 py-1.5 text-[10px] uppercase tracking-[0.16em] text-[#B49A6A]">
              Mark All Read
            </button>
          )}
          {notifications.length === 0 ? (
            <div className="border border-[#343832] bg-[#181A18] p-8 text-center text-[#A8AAA3]"><Bell className="mx-auto mb-2 h-5 w-5 text-[#B49A6A]" /> No operational notifications yet.</div>
          ) : notifications.map((n) => (
            <div key={n.id} className={`border p-3.5 ${n.read ? 'border-[#343832] bg-[#181A18]' : 'border-[#B49A6A]/50 bg-[#183F32]/20'}`}>
              <div className="flex justify-between"><strong className="text-[#F4F0E8]">{n.title}</strong><span className="text-[10px] text-[#A8AAA3]">{new Date(n.createdAt).toLocaleString('en-IN')}</span></div>
              <p className="mt-1 text-[#A8AAA3]">{n.message}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
