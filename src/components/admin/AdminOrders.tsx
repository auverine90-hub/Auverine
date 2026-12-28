import React, { useEffect, useState } from 'react';
import { Download, Printer, Search, Trash2 } from 'lucide-react';
import { AdminSerialSheet } from '../AdminSerialSheet';
import { formatInr, staffFetch } from './api';
import type { OrderLifecycleStatus, OrderRecord } from '../../types/store';

const LIFECYCLE_STATUSES: OrderLifecycleStatus[] = [
  'Pending', 'Confirmed', 'Processing', 'Packed', 'Shipped', 'Delivered',
  'Cancelled', 'Return requested', 'Returned', 'Refund processing', 'Refunded',
];

interface AdminOrdersProps {
  token: string | null;
  canRefund?: boolean;
  canDelete?: boolean;
  showSerialSheet?: boolean;
}

export const AdminOrders: React.FC<AdminOrdersProps> = ({
  token,
  canRefund = true,
  canDelete = true,
  showSerialSheet = true,
}) => {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [viewMode, setViewMode] = useState<'manage' | 'serial'>('manage');
  const [selected, setSelected] = useState<OrderRecord | null>(null);
  const [courier, setCourier] = useState('');
  const [tracking, setTracking] = useState('');
  const [note, setNote] = useState('');
  const [refundAmount, setRefundAmount] = useState(0);
  const [msg, setMsg] = useState('');

  const load = async () => {
    const res = await staffFetch('/api/manage/orders', {}, token);
    if (res.ok) {
      const data = await res.json();
      setOrders(data.orders || []);
    }
  };

  useEffect(() => {
    void load();
  }, [token]);

  const filtered = orders.filter((o) => {
    if (statusFilter !== 'all' && o.orderStatus !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${o.orderId} ${o.customer.fullName} ${o.customer.phone} ${o.customer.email} ${o.trackingNumber || ''}`.toLowerCase().includes(q);
  });

  const handleUpdate = async (orderId: string, patch: Record<string, unknown>) => {
    setMsg('');
    const res = await staffFetch(`/api/manage/orders/${orderId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }, token);
    const data = await res.json();
    if (!res.ok) {
      setMsg(data.error || 'Could not update order.');
      return;
    }
    setOrders((prev) => prev.map((o) => (o.orderId === orderId ? data.order : o)));
    if (selected?.orderId === orderId) setSelected(data.order);
    setMsg(`Order ${orderId} updated.`);
  };

  const handleDelete = async (orderId: string) => {
    const res = await staffFetch(`/api/admin/orders/${orderId}`, { method: 'DELETE' }, token);
    if (res.ok) {
      setOrders((prev) => prev.filter((o) => o.orderId !== orderId));
      setSelected(null);
      setMsg(`Deleted ${orderId}.`);
    }
  };

  const handlePrintInvoice = async (orderId: string) => {
    const res = await staffFetch(`/api/manage/orders/${orderId}/invoice`, {}, token);
    if (!res.ok) return;
    const html = await res.text();
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `auverine-invoice-${orderId}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handleExportCsv = async () => {
    const res = await staffFetch('/api/admin/orders/export.csv', {}, token);
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `auverine-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl text-[#F4F0E8]">Orders &amp; Fulfillment</h2>
          <p className="text-xs text-[#A8AAA3]">Manage lifecycle statuses, courier tracking, returns, invoices, and the 6-hour serial PDF sheet.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {showSerialSheet && (
            <button
              type="button"
              onClick={() => setViewMode(viewMode === 'manage' ? 'serial' : 'manage')}
              className="border border-[#B49A6A] bg-[#202320] px-4 py-2 text-[11px] uppercase tracking-[0.16em] text-[#B49A6A]"
            >
              {viewMode === 'manage' ? 'Serial Sheet (6h PDF)' : 'Orders Table'}
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 border border-[#343832] bg-[#181A18] px-4 py-2 text-[11px] uppercase tracking-[0.16em] text-[#F4F0E8] hover:border-[#B49A6A]"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
          )}
        </div>
      </div>

      {msg && <p className="border border-[#B49A6A]/40 bg-[#183F32]/25 px-3.5 py-2 text-xs text-[#F4F0E8]">{msg}</p>}

      {viewMode === 'serial' && showSerialSheet ? (
        <AdminSerialSheet
          adminToken={token || ''}
          orders={orders.map((o) => ({
            ...o,
            paymentMethod: o.paymentMethod === 'upi' ? 'razorpay' : o.paymentMethod,
            paymentStatus: (o.paymentStatus === 'refunded' || o.paymentStatus === 'refund_processing' ? 'paid' : o.paymentStatus) as 'cod_pending' | 'awaiting_payment' | 'paid',
            orderStatus: (['Confirmed — Preparing Dispatch', 'Awaiting Payment Verification', 'Packed', 'Shipped', 'Delivered', 'Cancelled'].includes(o.orderStatus) ? o.orderStatus : 'Confirmed — Preparing Dispatch') as 'Confirmed — Preparing Dispatch' | 'Awaiting Payment Verification' | 'Packed' | 'Shipped' | 'Delivered' | 'Cancelled',
          }))}
          whatsappNumber="918455805426"
          onNotice={(text) => setMsg(text)}
        />
      ) : (
        <>
          <div className="flex flex-wrap gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A8AAA3]" />
              <input
                placeholder="Search Order ID, customer, phone, AWB..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full border border-[#343832] bg-[#181A18] py-2 pl-9 pr-3 text-xs text-[#F4F0E8]"
              />
            </div>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="border border-[#343832] bg-[#181A18] px-3 py-2 text-xs text-[#F4F0E8]">
              <option value="all">All Statuses</option>
              {LIFECYCLE_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <div className="xl:col-span-8 overflow-x-auto border border-[#343832] bg-[#181A18]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#343832] bg-[#202320] text-[10px] uppercase tracking-[0.16em] text-[#A8AAA3]">
                  <tr>
                    <th className="p-3">Order ID</th>
                    <th className="p-3">Date</th>
                    <th className="p-3">Customer</th>
                    <th className="p-3 text-right">Total</th>
                    <th className="p-3">Payment</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Invoice</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#343832]/70">
                  {filtered.length === 0 ? (
                    <tr><td colSpan={7} className="p-10 text-center text-[#A8AAA3]">No real orders recorded matching this filter.</td></tr>
                  ) : (
                    filtered.map((o) => (
                      <tr
                        key={o.orderId}
                        onClick={() => { setSelected(o); setCourier(o.courierName || ''); setTracking(o.trackingNumber || ''); setRefundAmount(o.refundAmount || 0); setNote(''); }}
                        className={`cursor-pointer hover:bg-[#202320] ${selected?.orderId === o.orderId ? 'bg-[#183F32]/30' : ''}`}
                      >
                        <td className="p-3 font-mono text-[#B49A6A]">{o.orderId}</td>
                        <td className="p-3 tabular-nums text-[#A8AAA3]">{new Date(o.createdAt).toLocaleDateString('en-IN')}</td>
                        <td className="p-3"><p className="text-[#F4F0E8]">{o.customer.fullName}</p><p className="text-[10px] text-[#A8AAA3]">{o.customer.phone}</p></td>
                        <td className="p-3 text-right tabular-nums text-[#F4F0E8]">{formatInr(o.total)}</td>
                        <td className="p-3 uppercase text-[10px] text-[#A8AAA3]">{o.paymentMethod} · {o.paymentStatus}</td>
                        <td className="p-3 text-[11px] text-[#F4F0E8]">{o.orderStatus}</td>
                        <td className="p-3 text-right">
                          <button type="button" onClick={(e) => { e.stopPropagation(); void handlePrintInvoice(o.orderId); }} className="p-1.5 text-[#A8AAA3] hover:text-[#B49A6A]" title="Download Invoice">
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="xl:col-span-4 border border-[#343832] bg-[#181A18] p-5 text-xs space-y-4">
              {!selected ? (
                <p className="py-10 text-center text-[#A8AAA3]">Select an order row to manage status, courier details, returns, or refunds.</p>
              ) : (
                <>
                  <div className="flex items-start justify-between border-b border-[#343832] pb-3">
                    <div>
                      <p className="font-mono text-sm text-[#B49A6A]">{selected.orderId}</p>
                      <p className="text-[#F4F0E8]">{selected.customer.fullName}</p>
                      <p className="text-[11px] text-[#A8AAA3]">{selected.customer.street}, {selected.customer.city}, {selected.customer.state} - {selected.customer.pinCode}</p>
                    </div>
                    {canDelete && (
                      <button type="button" onClick={() => handleDelete(selected.orderId)} className="text-[#A8AAA3] hover:text-red-400">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[10px] uppercase tracking-[0.18em] text-[#A8AAA3]">Items</p>
                    {selected.items.map((i, idx) => (
                      <div key={idx} className="flex justify-between text-[11px]">
                        <span className="text-[#F4F0E8]">{i.name} ({i.size}/{i.color}) ×{i.quantity}</span>
                        <span className="tabular-nums text-[#A8AAA3]">{formatInr(i.unitPrice * i.quantity)}</span>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2.5 border-t border-[#343832] pt-3">
                    <label className="block text-[10px] uppercase tracking-[0.18em] text-[#A8AAA3]">Order Status</label>
                    <select
                      value={selected.orderStatus}
                      onChange={(e) => handleUpdate(selected.orderId, { orderStatus: e.target.value, note })}
                      className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]"
                    >
                      {LIFECYCLE_STATUSES.map((s) => (
                        <option key={s} value={s} disabled={!canRefund && ['Refund processing', 'Refunded'].includes(s)}>{s}</option>
                      ))}
                    </select>
                    <input placeholder="Courier Name (e.g. BlueDart)" value={courier} onChange={(e) => setCourier(e.target.value)} className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
                    <input placeholder="Tracking / AWB Number" value={tracking} onChange={(e) => setTracking(e.target.value)} className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
                    <input placeholder="Timeline note (optional)" value={note} onChange={(e) => setNote(e.target.value)} className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
                    {canRefund && (
                      <div>
                        <label className="block text-[10px] uppercase tracking-[0.16em] text-[#A8AAA3] mb-1">Refund Amount (INR)</label>
                        <input type="number" min={0} max={selected.total} value={refundAmount} onChange={(e) => setRefundAmount(Number(e.target.value))} className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => handleUpdate(selected.orderId, { courierName: courier, trackingNumber: tracking, note, ...(canRefund ? { refundAmount } : {}) })}
                      className="w-full border border-[#B49A6A] bg-[#183F32] py-2 text-[11px] uppercase tracking-[0.2em] text-[#F4F0E8] hover:bg-[#B49A6A] hover:text-[#101110]"
                    >
                      Save Fulfillment Details
                    </button>
                  </div>

                  {selected.statusHistory && selected.statusHistory.length > 0 && (
                    <div className="border-t border-[#343832] pt-3 space-y-2">
                      <p className="text-[10px] uppercase tracking-[0.18em] text-[#A8AAA3]">Status Timeline</p>
                      {selected.statusHistory.map((h, i) => (
                        <div key={i} className="text-[11px] text-[#A8AAA3]">
                          <strong className="text-[#F4F0E8]">{h.status}</strong> — {h.note} ({h.actor})
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
