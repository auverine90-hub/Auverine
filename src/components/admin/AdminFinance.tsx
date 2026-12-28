import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { formatInr, staffFetch } from './api';

interface FinanceData {
  totalOrders: number;
  activeOrders: number;
  grossRevenue: number;
  discounts: number;
  shippingCollected: number;
  taxCollected: number;
  codFees: number;
  refunds: number;
  netSales: number;
  byPaymentMethod: { cod: number; online: number };
  estimatedGrossMargin: number | null;
  costTrackedItems: number;
  topProducts: Array<{ productId: string; name: string; sku: string; units: number; revenue: number }>;
}

export const AdminFinance: React.FC<{ token: string | null }> = ({ token }) => {
  const [range, setRange] = useState('30d');
  const [data, setData] = useState<FinanceData | null>(null);

  useEffect(() => {
    staffFetch(`/api/admin/finance?range=${range}`, {}, token)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d));
  }, [range, token]);

  const handleExport = async () => {
    const res = await staffFetch('/api/admin/finance/export.csv', {}, token);
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `auverine-finance-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  if (!data) return <p className="text-xs text-[#A8AAA3]">Loading financial ledger...</p>;

  return (
    <div className="space-y-6 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl text-[#F4F0E8]">Finance &amp; Reports</h2>
          <p className="text-xs text-[#A8AAA3]">Net sales exclude cancelled orders and refunds. Profit margin calculates only where product cost price is entered.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex border border-[#343832] bg-[#181A18]">
            {['7d', '30d', '90d', '365d', 'all'].map((r) => (
              <button key={r} type="button" onClick={() => setRange(r)} className={`px-3 py-2 uppercase ${range === r ? 'bg-[#183F32] text-[#F4F0E8]' : 'text-[#A8AAA3]'}`}>
                {r}
              </button>
            ))}
          </div>
          <button type="button" onClick={handleExport} className="inline-flex items-center gap-1.5 border border-[#B49A6A] px-4 py-2 uppercase tracking-[0.16em] text-[#B49A6A]">
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: 'Gross Revenue', value: formatInr(data.grossRevenue) },
          { label: 'Discounts', value: `-${formatInr(data.discounts)}` },
          { label: 'Refunds', value: `-${formatInr(data.refunds)}` },
          { label: 'Net Sales', value: formatInr(data.netSales) },
          { label: 'Shipping Collected', value: formatInr(data.shippingCollected) },
          { label: 'COD Fees', value: formatInr(data.codFees) },
          { label: 'COD vs Online', value: `${formatInr(data.byPaymentMethod.cod)} / ${formatInr(data.byPaymentMethod.online)}` },
          { label: 'Est. Gross Margin', value: data.estimatedGrossMargin !== null ? formatInr(data.estimatedGrossMargin) : 'Add cost prices' },
        ].map((card) => (
          <div key={card.label} className="border border-[#343832] bg-[#181A18] p-4">
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#A8AAA3]">{card.label}</p>
            <p className="mt-2 text-lg font-medium tabular-nums text-[#F4F0E8]">{card.value}</p>
          </div>
        ))}
      </div>

      <div className="border border-[#343832] bg-[#181A18] p-5">
        <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B49A6A]">Product Revenue Performance</h3>
        {data.topProducts.length === 0 ? (
          <p className="text-[#A8AAA3]">No sales recorded in this period.</p>
        ) : (
          <table className="w-full text-left">
            <thead className="border-b border-[#343832] text-[10px] uppercase tracking-[0.16em] text-[#A8AAA3]">
              <tr><th className="py-2">SKU</th><th className="py-2">Product</th><th className="py-2 text-right">Units</th><th className="py-2 text-right">Revenue</th></tr>
            </thead>
            <tbody className="divide-y divide-[#343832]/60">
              {data.topProducts.map((p) => (
                <tr key={p.productId}>
                  <td className="py-2.5 font-mono text-[#B49A6A]">{p.sku}</td>
                  <td className="py-2.5 text-[#F4F0E8]">{p.name}</td>
                  <td className="py-2.5 text-right tabular-nums text-[#A8AAA3]">{p.units}</td>
                  <td className="py-2.5 text-right tabular-nums text-[#F4F0E8]">{formatInr(p.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
