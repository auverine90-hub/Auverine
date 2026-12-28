import React, { useEffect, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { formatInr, staffFetch } from './api';
import type { CustomerSummary, OrderRecord } from '../../types/store';

interface AdminCustomersProps {
  token: string | null;
  canManage?: boolean;
}

export const AdminCustomers: React.FC<AdminCustomersProps> = ({ token, canManage = true }) => {
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<CustomerSummary | null>(null);
  const [customerOrders, setCustomerOrders] = useState<OrderRecord[]>([]);
  const [noteInput, setNoteInput] = useState('');
  const [suspendReason, setSuspendReason] = useState('');
  const [msg, setMsg] = useState('');

  const load = async () => {
    const res = await staffFetch('/api/manage/customers', {}, token);
    if (res.ok) {
      const data = await res.json();
      setCustomers(data.customers || []);
    }
  };

  useEffect(() => {
    void load();
  }, [token]);

  const openCustomer = async (c: CustomerSummary) => {
    setSelected(c);
    setSuspendReason(c.suspendReason || '');
    const res = await staffFetch(`/api/manage/customers/${encodeURIComponent(c.email)}/orders`, {}, token);
    if (res.ok) {
      const d = await res.json();
      setCustomerOrders(d.orders || []);
    }
  };

  const handleUpdate = async (patch: Record<string, unknown>) => {
    if (!selected) return;
    const res = await staffFetch(`/api/admin/customers/${encodeURIComponent(selected.email)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }, token);
    if (res.ok) {
      const d = await res.json();
      setSelected(d.customer);
      setCustomers((prev) => prev.map((c) => (c.email === d.customer.email ? d.customer : c)));
      setNoteInput('');
      setMsg('Customer record updated.');
    }
  };

  const handleExport = async () => {
    const res = await staffFetch('/api/admin/customers/export.csv', {}, token);
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `auverine-customers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const filtered = customers.filter((c) =>
    `${c.fullName} ${c.email} ${c.phone}`.toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl text-[#F4F0E8]">Customers</h2>
          <p className="text-xs text-[#A8AAA3]">Live registered customer profiles, order history, internal notes, and account controls.</p>
        </div>
        {canManage && (
          <button type="button" onClick={handleExport} className="inline-flex items-center gap-1.5 border border-[#343832] bg-[#181A18] px-4 py-2 text-[11px] uppercase tracking-[0.16em] text-[#F4F0E8] hover:border-[#B49A6A]">
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
        )}
      </div>

      {msg && <p className="border border-[#B49A6A]/40 bg-[#183F32]/25 px-3 py-2 text-xs text-[#F4F0E8]">{msg}</p>}

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A8AAA3]" />
        <input placeholder="Search customer name, email, or phone..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-full border border-[#343832] bg-[#181A18] py-2 pl-9 pr-3 text-xs text-[#F4F0E8]" />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-7 overflow-x-auto border border-[#343832] bg-[#181A18]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#343832] bg-[#202320] text-[10px] uppercase tracking-[0.16em] text-[#A8AAA3]">
              <tr>
                <th className="p-3">Customer</th>
                <th className="p-3">Auth</th>
                <th className="p-3 text-right">Orders</th>
                <th className="p-3 text-right">Spent</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#343832]/70">
              {filtered.length === 0 ? (
                <tr><td colSpan={5} className="p-8 text-center text-[#A8AAA3]">No customers registered yet.</td></tr>
              ) : (
                filtered.map((c) => (
                  <tr key={c.email} onClick={() => openCustomer(c)} className={`cursor-pointer hover:bg-[#202320] ${selected?.email === c.email ? 'bg-[#183F32]/30' : ''}`}>
                    <td className="p-3"><p className="text-[#F4F0E8]">{c.fullName}</p><p className="text-[10px] text-[#A8AAA3]">{c.email}</p></td>
                    <td className="p-3 uppercase text-[10px] text-[#A8AAA3]">{c.provider}</td>
                    <td className="p-3 text-right tabular-nums text-[#F4F0E8]">{c.orderCount}</td>
                    <td className="p-3 text-right tabular-nums text-[#F4F0E8]">{formatInr(c.totalSpent)}</td>
                    <td className={`p-3 text-[10px] uppercase ${c.suspended ? 'text-red-400' : 'text-emerald-400'}`}>{c.suspended ? 'Suspended' : 'Active'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="xl:col-span-5 border border-[#343832] bg-[#181A18] p-5 text-xs space-y-4">
          {!selected ? (
            <p className="py-10 text-center text-[#A8AAA3]">Select a customer to inspect profile, orders, and notes.</p>
          ) : (
            <>
              <div className="border-b border-[#343832] pb-3">
                <p className="font-display text-2xl text-[#F4F0E8]">{selected.fullName}</p>
                <p className="text-[#A8AAA3]">{selected.email} · {selected.phone || 'No phone'}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-[0.18em] text-[#B49A6A] mb-2">Orders ({customerOrders.length})</p>
                {customerOrders.length === 0 ? <p className="text-[#A8AAA3]">No orders placed.</p> : customerOrders.map((o) => (
                  <div key={o.orderId} className="flex justify-between border-b border-[#343832]/50 py-1.5">
                    <span className="font-mono text-[#B49A6A]">{o.orderId}</span>
                    <span className="tabular-nums text-[#F4F0E8]">{formatInr(o.total)} · {o.orderStatus}</span>
                  </div>
                ))}
              </div>
              {canManage && (
                <>
                  <div className="border-t border-[#343832] pt-3 space-y-2">
                    <p className="text-[10px] uppercase tracking-[0.18em] text-[#B49A6A]">Internal Notes</p>
                    {selected.notes.map((n, i) => <p key={i} className="text-[11px] text-[#A8AAA3]">{n}</p>)}
                    <div className="flex gap-2">
                      <input value={noteInput} onChange={(e) => setNoteInput(e.target.value)} placeholder="Add private note..." className="flex-1 border border-[#343832] bg-[#101110] px-2.5 py-1.5 text-[#F4F0E8]" />
                      <button type="button" onClick={() => noteInput.trim() && handleUpdate({ addNote: noteInput })} className="border border-[#B49A6A] px-3 py-1.5 text-[#B49A6A]">Add</button>
                    </div>
                  </div>
                  <div className="border-t border-[#343832] pt-3 space-y-2">
                    <input value={suspendReason} onChange={(e) => setSuspendReason(e.target.value)} placeholder="Suspension reason (optional)" className="w-full border border-[#343832] bg-[#101110] px-2.5 py-1.5 text-[#F4F0E8]" />
                    <button
                      type="button"
                      onClick={() => handleUpdate({ suspended: !selected.suspended, suspendReason })}
                      className={`w-full border py-2 text-[10px] uppercase tracking-[0.18em] ${selected.suspended ? 'border-emerald-500/60 text-emerald-400' : 'border-red-500/60 text-red-400'}`}
                    >
                      {selected.suspended ? 'Restore Account' : 'Suspend Account'}
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
