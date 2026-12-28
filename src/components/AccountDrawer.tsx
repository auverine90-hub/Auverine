import React, { useEffect, useState } from 'react';
import { LogOut, MapPin, Package, Search, Trash2, X } from 'lucide-react';
import type { AuthUser, OrderRecord, SavedAddress } from '../types/store';

interface AccountDrawerProps {
  isOpen: boolean;
  initialTab: 'profile' | 'orders' | 'track';
  profileName: string;
  profileEmail: string;
  authUser: AuthUser | null;
  authToken?: string | null;
  addresses: SavedAddress[];
  orders: OrderRecord[];
  onClose: () => void;
  onSaveProfile: (name: string, email: string) => void;
  onAddAddress: (addr: SavedAddress) => void;
  onDeleteAddress: (id: string) => void;
  onLogout: () => void;
}

export const AccountDrawer: React.FC<AccountDrawerProps> = ({
  isOpen,
  initialTab,
  profileName,
  profileEmail,
  authUser,
  authToken,
  addresses,
  orders,
  onClose,
  onSaveProfile,
  onAddAddress,
  onDeleteAddress,
  onLogout,
}) => {
  const [tab, setTab] = useState<'profile' | 'orders' | 'track'>(initialTab);
  const [name, setName] = useState(profileName);
  const [email, setEmail] = useState(profileEmail);
  const [trackId, setTrackId] = useState('');
  const [trackEmail, setTrackEmail] = useState(profileEmail);
  const [trackResult, setTrackResult] = useState<OrderRecord | null>(null);
  const [trackError, setTrackError] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [serverOrders, setServerOrders] = useState<OrderRecord[]>([]);
  const [newAddr, setNewAddr] = useState({ label: 'Home', fullName: profileName, phone: '', street: '', city: '', state: '', pinCode: '' });

  useEffect(() => {
    setTab(initialTab);
    setName(profileName);
    setEmail(profileEmail);
    setTrackEmail(profileEmail);
    if (isOpen && authToken) {
      fetch('/api/auth/orders', { headers: { Authorization: `Bearer ${authToken}` } })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (Array.isArray(d?.orders)) setServerOrders(d.orders);
        })
        .catch(() => {});
    }
  }, [isOpen, initialTab, profileName, profileEmail, authToken]);

  if (!isOpen) return null;

  const combinedOrders = serverOrders.length > 0 ? serverOrders : orders;

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError('');
    setTrackResult(null);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(trackId.trim())}?email=${encodeURIComponent(trackEmail.trim())}`);
      const data = await res.json();
      if (!res.ok) setTrackError(data.error || 'Order not found.');
      else setTrackResult(data.order);
    } catch {
      setTrackError('Could not look up order status.');
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    if (!authToken) return;
    setActionMsg('');
    const res = await fetch(`/api/orders/${orderId}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ reason: 'Customer requested cancellation' }),
    });
    const data = await res.json();
    if (!res.ok) {
      setActionMsg(data.error || 'Cancellation failed.');
      return;
    }
    setServerOrders((prev) => prev.map((o) => (o.orderId === orderId ? data.order : o)));
    setActionMsg(`Order ${orderId} cancelled.`);
  };

  const handleReturnOrder = async (orderId: string) => {
    if (!authToken) return;
    setActionMsg('');
    const res = await fetch(`/api/orders/${orderId}/return`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ reason: 'Size / fit exchange or return requested by customer' }),
    });
    const data = await res.json();
    if (!res.ok) {
      setActionMsg(data.error || 'Return request failed.');
      return;
    }
    setServerOrders((prev) => prev.map((o) => (o.orderId === orderId ? data.order : o)));
    setActionMsg(`Return requested for ${orderId}.`);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-black/70 backdrop-blur-xs" onClick={onClose} />
      <div className="animate-drawer-right relative z-10 flex h-full w-full max-w-md flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-primary)]">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-5">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[var(--accent-gold)]">Client Account</p>
            <h2 className="font-display text-2xl text-[var(--text-primary)]">{authUser?.fullName || 'Guest Lookup'}</h2>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex border-b border-[var(--border-subtle)] px-6 text-[10px] font-semibold uppercase tracking-[0.2em]">
          {(['profile', 'orders', 'track'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`mr-6 py-3 border-b-2 transition-colors ${
                tab === t ? 'border-[#B49A6A] text-[var(--text-primary)]' : 'border-transparent text-[var(--text-secondary)]'
              }`}
            >
              {t === 'track' ? 'Track Order' : t}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-6 auv-scroll space-y-6">
          {actionMsg && (
            <p className="border border-[#B49A6A]/40 bg-[#183F32]/25 px-3 py-2 text-xs text-[#F4F0E8]">{actionMsg}</p>
          )}

          {tab === 'profile' && (
            <div className="space-y-6">
              <div className="space-y-3">
                <label className="block text-[10px] uppercase tracking-[0.18em] text-[var(--text-secondary)]">Name</label>
                <input value={name} onChange={(e) => setName(e.target.value)} className="w-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-primary)]" />
                <label className="block text-[10px] uppercase tracking-[0.18em] text-[var(--text-secondary)]">Email</label>
                <input value={email} readOnly={Boolean(authUser)} onChange={(e) => setEmail(e.target.value)} className="w-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-primary)]" />
                <button
                  type="button"
                  onClick={() => { onSaveProfile(name, email); setActionMsg('Profile updated.'); }}
                  className="border border-[#183F32] bg-[#183F32] px-5 py-2 text-[10px] uppercase tracking-[0.2em] text-[#F4F0E8]"
                >
                  Save Profile
                </button>
              </div>

              <div className="border-t border-[var(--border-subtle)] pt-5">
                <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--accent-gold)] mb-3">
                  <MapPin className="h-3.5 w-3.5" /> Saved Addresses
                </p>
                {addresses.map((a) => (
                  <div key={a.id} className="mb-2 flex items-start justify-between border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 text-xs">
                    <div>
                      <p className="font-medium text-[var(--text-primary)]">{a.label} · {a.fullName}</p>
                      <p className="text-[var(--text-secondary)]">{a.street}, {a.city}, {a.state} - {a.pinCode}</p>
                    </div>
                    <button type="button" onClick={() => onDeleteAddress(a.id)} className="text-[var(--text-secondary)] hover:text-red-400">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newAddr.street || !newAddr.pinCode) return;
                    onAddAddress({ ...newAddr, id: `addr_${Date.now()}` });
                    setNewAddr({ label: 'Home', fullName: profileName, phone: '', street: '', city: '', state: '', pinCode: '' });
                  }}
                  className="mt-3 space-y-2"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <input placeholder="Label (Home/Work)" value={newAddr.label} onChange={(e) => setNewAddr((p) => ({ ...p, label: e.target.value }))} className="border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]" />
                    <input placeholder="Phone" value={newAddr.phone} onChange={(e) => setNewAddr((p) => ({ ...p, phone: e.target.value }))} className="border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]" />
                  </div>
                  <input placeholder="Street address" value={newAddr.street} onChange={(e) => setNewAddr((p) => ({ ...p, street: e.target.value }))} className="w-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]" />
                  <div className="grid grid-cols-3 gap-2">
                    <input placeholder="City" value={newAddr.city} onChange={(e) => setNewAddr((p) => ({ ...p, city: e.target.value }))} className="border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]" />
                    <input placeholder="State" value={newAddr.state} onChange={(e) => setNewAddr((p) => ({ ...p, state: e.target.value }))} className="border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]" />
                    <input placeholder="PIN" value={newAddr.pinCode} onChange={(e) => setNewAddr((p) => ({ ...p, pinCode: e.target.value }))} className="border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]" />
                  </div>
                  <button type="submit" className="border border-[var(--border-subtle)] px-4 py-1.5 text-[10px] uppercase tracking-[0.18em] text-[var(--accent-gold)] hover:border-[#B49A6A]">Add Address</button>
                </form>
              </div>
            </div>
          )}

          {tab === 'orders' && (
            <div className="space-y-3">
              {combinedOrders.length === 0 ? (
                <div className="border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 text-center text-xs text-[var(--text-secondary)]">
                  <Package className="mx-auto mb-2 h-6 w-6 text-[#B49A6A]" />
                  No orders recorded yet.
                </div>
              ) : (
                combinedOrders.map((o) => (
                  <div key={o.orderId} className="border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-medium text-[var(--accent-gold)]">{o.orderId}</span>
                      <span className="text-[10px] uppercase tracking-[0.14em] text-[var(--text-primary)]">{o.orderStatus}</span>
                    </div>
                    <p className="text-[var(--text-secondary)]">
                      {new Date(o.createdAt).toLocaleDateString('en-IN')} · <span className="tabular-nums text-[var(--text-primary)]">₹{o.total.toLocaleString('en-IN')}</span>
                    </p>
                    {o.trackingNumber && (
                      <p className="text-[11px] text-[#B49A6A] font-mono">
                        {o.courierName ? `${o.courierName}: ` : 'AWB: '}{o.trackingNumber}
                      </p>
                    )}
                    {authToken && ['Pending', 'Confirmed', 'Processing'].includes(o.orderStatus) && (
                      <button
                        type="button"
                        onClick={() => handleCancelOrder(o.orderId)}
                        className="mt-1 border border-red-400/50 px-3 py-1 text-[10px] uppercase tracking-[0.16em] text-red-400 hover:bg-red-500/10"
                      >
                        Cancel Order
                      </button>
                    )}
                    {authToken && o.orderStatus === 'Delivered' && (
                      <button
                        type="button"
                        onClick={() => handleReturnOrder(o.orderId)}
                        className="mt-1 border border-[#B49A6A]/60 px-3 py-1 text-[10px] uppercase tracking-[0.16em] text-[#B49A6A] hover:bg-[#B49A6A]/10"
                      >
                        Request Return
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'track' && (
            <form onSubmit={handleTrack} className="space-y-3">
              <input required placeholder="Order ID (e.g. AUV-XXXX-1234)" value={trackId} onChange={(e) => setTrackId(e.target.value)} className="w-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2.5 text-xs text-[var(--text-primary)]" />
              <input required type="email" placeholder="Email used at checkout" value={trackEmail} onChange={(e) => setTrackEmail(e.target.value)} className="w-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2.5 text-xs text-[var(--text-primary)]" />
              <button type="submit" className="flex w-full items-center justify-center gap-2 border border-[#183F32] bg-[#183F32] py-2.5 text-[11px] uppercase tracking-[0.2em] text-[#F4F0E8]">
                <Search className="h-3.5 w-3.5" /> Track Order
              </button>
              {trackError && <p className="text-xs text-red-400">{trackError}</p>}
              {trackResult && (
                <div className="border border-[#B49A6A]/40 bg-[var(--bg-card)] p-4 text-xs space-y-1.5">
                  <p className="font-mono text-[var(--accent-gold)]">{trackResult.orderId}</p>
                  <p className="text-[var(--text-primary)]">Status: <strong>{trackResult.orderStatus}</strong></p>
                  <p className="text-[var(--text-secondary)]">Total: ₹{trackResult.total.toLocaleString('en-IN')}</p>
                  {trackResult.trackingNumber && <p className="font-mono text-[#B49A6A]">Tracking: {trackResult.courierName || ''} {trackResult.trackingNumber}</p>}
                </div>
              )}
            </form>
          )}
        </div>

        {authUser && (
          <div className="border-t border-[var(--border-subtle)] p-5">
            <button
              type="button"
              onClick={onLogout}
              className="flex w-full items-center justify-center gap-2 border border-[var(--border-subtle)] py-2.5 text-[11px] uppercase tracking-[0.2em] text-[var(--text-secondary)] hover:border-red-400/60 hover:text-red-400"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
