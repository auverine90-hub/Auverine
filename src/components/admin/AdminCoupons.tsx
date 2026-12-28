import React, { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { staffFetch } from './api';
import type { CouponRecord } from '../../types/store';

export const AdminCoupons: React.FC<{ token: string | null }> = ({ token }) => {
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [form, setForm] = useState({
    code: '',
    description: '',
    type: 'percentage' as 'percentage' | 'fixed',
    value: 10,
    minSubtotal: 2000,
    maxDiscount: '',
    expiryDate: '',
    usageLimit: '',
    perCustomerLimit: '',
    freeShipping: false,
    active: true,
  });
  const [msg, setMsg] = useState('');

  const load = async () => {
    const res = await staffFetch('/api/manage/coupons', {}, token);
    if (res.ok) {
      const d = await res.json();
      setCoupons(d.coupons || []);
    }
  };

  useEffect(() => { void load(); }, [token]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    const res = await staffFetch('/api/manage/coupons', {
      method: 'POST',
      body: JSON.stringify({
        ...form,
        maxDiscount: form.maxDiscount ? Number(form.maxDiscount) : undefined,
        usageLimit: form.usageLimit ? Number(form.usageLimit) : undefined,
        perCustomerLimit: form.perCustomerLimit ? Number(form.perCustomerLimit) : undefined,
      }),
    }, token);
    const d = await res.json();
    if (!res.ok) { setMsg(d.error || 'Could not save coupon.'); return; }
    setMsg(`Saved coupon ${d.coupon.code}.`);
    setForm({ ...form, code: '', description: '' });
    await load();
  };

  const handleToggle = async (c: CouponRecord) => {
    await staffFetch('/api/manage/coupons', { method: 'POST', body: JSON.stringify({ ...c, active: !c.active }) }, token);
    await load();
  };

  const handleDelete = async (code: string) => {
    await staffFetch(`/api/manage/coupons/${code}`, { method: 'DELETE' }, token);
    await load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-3xl text-[#F4F0E8]">Coupons &amp; Discounts</h2>
        <p className="text-xs text-[#A8AAA3]">All coupon codes are enforced strictly server-side during checkout validation.</p>
      </div>
      {msg && <p className="border border-[#B49A6A]/40 bg-[#183F32]/25 px-3 py-2 text-xs text-[#F4F0E8]">{msg}</p>}

      <form onSubmit={handleSave} className="grid grid-cols-1 gap-3 border border-[#343832] bg-[#181A18] p-5 text-xs sm:grid-cols-2 lg:grid-cols-4">
        <input required placeholder="CODE (e.g. PRIVATE20)" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} className="border border-[#343832] bg-[#101110] px-3 py-2 font-mono text-[#F4F0E8]" />
        <input placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
        <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as 'percentage' | 'fixed' })} className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]">
          <option value="percentage">Percentage (%)</option>
          <option value="fixed">Fixed Amount (INR)</option>
        </select>
        <input required type="number" min={1} placeholder="Value" value={form.value} onChange={(e) => setForm({ ...form, value: Number(e.target.value) })} className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
        <input type="number" min={0} placeholder="Min Order (INR)" value={form.minSubtotal} onChange={(e) => setForm({ ...form, minSubtotal: Number(e.target.value) })} className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
        <input type="number" min={0} placeholder="Max Discount (optional)" value={form.maxDiscount} onChange={(e) => setForm({ ...form, maxDiscount: e.target.value })} className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
        <input type="date" placeholder="Expiry date" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
        <input type="number" min={1} placeholder="Usage limit (optional)" value={form.usageLimit} onChange={(e) => setForm({ ...form, usageLimit: e.target.value })} className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
        <label className="inline-flex items-center gap-2 text-[#F4F0E8]">
          <input type="checkbox" checked={form.freeShipping} onChange={(e) => setForm({ ...form, freeShipping: e.target.checked })} className="accent-[#183F32]" />
          Includes Free Shipping
        </label>
        <label className="inline-flex items-center gap-2 text-[#F4F0E8]">
          <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} className="accent-[#183F32]" />
          Active Immediately
        </label>
        <button type="submit" className="lg:col-span-2 border border-[#B49A6A] bg-[#183F32] py-2 text-[11px] uppercase tracking-[0.2em] text-[#F4F0E8] hover:bg-[#B49A6A] hover:text-[#101110]">
          Create / Update Coupon
        </button>
      </form>

      <div className="overflow-x-auto border border-[#343832] bg-[#181A18]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#343832] bg-[#202320] text-[10px] uppercase tracking-[0.16em] text-[#A8AAA3]">
            <tr>
              <th className="p-3">Code</th>
              <th className="p-3">Discount</th>
              <th className="p-3 text-right">Min Order</th>
              <th className="p-3 text-right">Used</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#343832]/70">
            {coupons.map((c) => (
              <tr key={c.code}>
                <td className="p-3"><p className="font-mono text-[#B49A6A]">{c.code}</p><p className="text-[10px] text-[#A8AAA3]">{c.description}</p></td>
                <td className="p-3 tabular-nums text-[#F4F0E8]">{c.type === 'percentage' ? `${c.value}%` : `₹${c.value}`}{c.freeShipping ? ' + Free Ship' : ''}</td>
                <td className="p-3 text-right tabular-nums text-[#A8AAA3]">₹{c.minSubtotal.toLocaleString('en-IN')}</td>
                <td className="p-3 text-right tabular-nums text-[#A8AAA3]">{c.usedCount}{c.usageLimit ? ` / ${c.usageLimit}` : ''}</td>
                <td className="p-3">
                  <button type="button" onClick={() => handleToggle(c)} className={`text-[10px] uppercase tracking-[0.14em] ${c.active ? 'text-emerald-400' : 'text-[#A8AAA3]'}`}>
                    {c.active ? 'Active' : 'Disabled'}
                  </button>
                </td>
                <td className="p-3 text-right">
                  <button type="button" onClick={() => handleDelete(c.code)} className="text-[#A8AAA3] hover:text-red-400"><Trash2 className="h-3.5 w-3.5" /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
