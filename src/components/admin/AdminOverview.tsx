import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowUpRight, Package, ShoppingBag, Users, Wallet } from 'lucide-react';
import { formatInr, staffFetch } from './api';
import type { CustomerSummary, OrderRecord } from '../../types/store';

interface OverviewData {
  kpis: {
    totalRevenue: number;
    todayRevenue: number;
    monthlyRevenue: number;
    totalOrders: number;
    pendingOrders: number;
    processingOrders: number;
    shippedOrders: number;
    deliveredOrders: number;
    cancelledOrders: number;
    returnOrders: number;
    totalCustomers: number;
    newCustomers: number;
    totalProducts: number;
    lowStockCount: number;
    outOfStockCount: number;
    totalEmployees: number;
    activeEmployees: number;
    openTickets: number;
  };
  trend: Array<{ date: string; revenue: number; orders: number }>;
  bestSellingProducts: Array<{ productId: string; name: string; sku: string; units: number; revenue: number }>;
  recentOrders: OrderRecord[];
  recentCustomers: CustomerSummary[];
  lowStockAlerts: Array<{ id: string; sku: string; name: string; stockQty: number; lowStockThreshold: number; inStock: boolean }>;
}

interface AdminOverviewProps {
  token: string | null;
  onNavigateTab: (tab: string) => void;
}

export const AdminOverview: React.FC<AdminOverviewProps> = ({ token, onNavigateTab }) => {
  const [range, setRange] = useState('30d');
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    staffFetch(`/api/admin/overview?range=${range}`, {}, token)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, [range, token]);

  if (loading && !data) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="h-28 animate-pulse border border-[#343832] bg-[#181A18]" />
        ))}
      </div>
    );
  }

  if (!data) {
    return <p className="text-sm text-[#A8AAA3]">Unable to load live overview metrics.</p>;
  }

  const { kpis, trend, bestSellingProducts, recentOrders, recentCustomers, lowStockAlerts } = data;
  const maxRev = Math.max(1, ...trend.map((t) => t.revenue));

  const primaryCards = [
    { label: 'Total Revenue', value: formatInr(kpis.totalRevenue), sub: `Today ${formatInr(kpis.todayRevenue)} · Month ${formatInr(kpis.monthlyRevenue)}`, icon: Wallet },
    { label: 'Total Orders', value: String(kpis.totalOrders), sub: `${kpis.pendingOrders} pending · ${kpis.processingOrders} processing`, icon: ShoppingBag },
    { label: 'Customers', value: String(kpis.totalCustomers), sub: `${kpis.newCustomers} new in selected range`, icon: Users },
    { label: 'Catalog & Stock', value: `${kpis.totalProducts} SKUs`, sub: `${kpis.lowStockCount} low · ${kpis.outOfStockCount} out`, icon: Package },
  ];

  const statusBreakdown = [
    { label: 'Pending / Confirmed', value: kpis.pendingOrders, tone: 'text-[#B49A6A]' },
    { label: 'Processing / Packed', value: kpis.processingOrders, tone: 'text-[#F4F0E8]' },
    { label: 'Shipped', value: kpis.shippedOrders, tone: 'text-emerald-300' },
    { label: 'Delivered', value: kpis.deliveredOrders, tone: 'text-emerald-400' },
    { label: 'Returns', value: kpis.returnOrders, tone: 'text-amber-400' },
    { label: 'Cancelled', value: kpis.cancelledOrders, tone: 'text-red-400' },
    { label: 'Employees', value: `${kpis.activeEmployees}/${kpis.totalEmployees}`, tone: 'text-[#F4F0E8]' },
    { label: 'Open Tickets', value: kpis.openTickets, tone: 'text-[#B49A6A]' },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Date Range */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl text-[#F4F0E8]">Live Executive Overview</h2>
          <p className="text-xs text-[#A8AAA3]">All figures come strictly from real server records — zero placeholder orders.</p>
        </div>
        <div className="flex border border-[#343832] bg-[#181A18] text-[11px]">
          {[
            { k: '1d', label: 'Today' },
            { k: '7d', label: '7D' },
            { k: '30d', label: '30D' },
            { k: '90d', label: '90D' },
            { k: 'all', label: 'All' },
          ].map((opt) => (
            <button
              key={opt.k}
              type="button"
              onClick={() => setRange(opt.k)}
              className={`px-3.5 py-2 transition-colors ${range === opt.k ? 'bg-[#183F32] text-[#F4F0E8]' : 'text-[#A8AAA3] hover:text-[#F4F0E8]'}`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Primary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {primaryCards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="border border-[#343832] bg-[#181A18] p-5">
              <div className="flex items-center justify-between text-[#A8AAA3]">
                <span className="text-[10px] font-semibold uppercase tracking-[0.2em]">{c.label}</span>
                <Icon className="h-4 w-4 text-[#B49A6A]" strokeWidth={1.5} />
              </div>
              <p className="mt-3 text-2xl font-medium text-[#F4F0E8] tabular-nums">{c.value}</p>
              <p className="mt-1.5 text-[11px] text-[#A8AAA3] tabular-nums">{c.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Operational Status Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
        {statusBreakdown.map((s) => (
          <div key={s.label} className="border border-[#343832] bg-[#202320] px-3.5 py-3">
            <p className="text-[10px] uppercase tracking-[0.12em] text-[#A8AAA3] truncate">{s.label}</p>
            <p className={`mt-1 text-lg font-medium tabular-nums ${s.tone}`}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Charts & Low Stock */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-8 border border-[#343832] bg-[#181A18] p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-[#B49A6A]">Revenue Trend</h3>
            <span className="text-[11px] text-[#A8AAA3] tabular-nums">{trend.length} active day(s)</span>
          </div>
          {trend.length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center border border-dashed border-[#343832] text-center text-xs text-[#A8AAA3]">
              <p>No completed orders in this date range yet.</p>
              <p className="mt-1 text-[11px] text-[#7D8079]">Live revenue bars populate automatically as customer orders arrive.</p>
            </div>
          ) : (
            <div className="h-52 w-full">
              <svg viewBox="0 0 600 180" className="h-full w-full overflow-visible">
                {[0, 0.5, 1].map((pct) => (
                  <line key={pct} x1="0" y1={150 - pct * 130} x2="600" y2={150 - pct * 130} stroke="#343832" strokeDasharray="3 3" />
                ))}
                {trend.map((pt, idx) => {
                  const barW = Math.max(12, Math.min(48, 520 / trend.length - 8));
                  const gap = (560 - barW * trend.length) / Math.max(1, trend.length);
                  const x = 20 + idx * (barW + gap);
                  const h = Math.max(4, (pt.revenue / maxRev) * 128);
                  return (
                    <g key={pt.date}>
                      <rect x={x} y={150 - h} width={barW} height={h} fill="#183F32" stroke="#B49A6A" strokeWidth="0.6" />
                      <text x={x + barW / 2} y="168" fill="#A8AAA3" fontSize="9" textAnchor="middle">
                        {pt.date.slice(5)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </div>

        <div className="xl:col-span-4 border border-[#343832] bg-[#181A18] p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-amber-400">
              <AlertTriangle className="h-3.5 w-3.5" /> Low Stock Alerts
            </h3>
            <button type="button" onClick={() => onNavigateTab('products')} className="text-[10px] uppercase tracking-[0.16em] text-[#B49A6A] hover:underline">
              Manage
            </button>
          </div>
          {lowStockAlerts.length === 0 ? (
            <p className="text-xs text-[#A8AAA3]">All products are comfortably above their low-stock thresholds.</p>
          ) : (
            <ul className="space-y-2.5 text-xs">
              {lowStockAlerts.map((item) => (
                <li key={item.id} className="flex items-center justify-between border-b border-[#343832]/60 pb-2">
                  <div className="min-w-0 pr-2">
                    <p className="truncate text-[#F4F0E8]">{item.name}</p>
                    <p className="font-mono text-[10px] text-[#A8AAA3]">{item.sku}</p>
                  </div>
                  <span className={`tabular-nums shrink-0 font-medium ${item.stockQty === 0 ? 'text-red-400' : 'text-amber-400'}`}>
                    {item.stockQty === 0 ? 'Out' : `${item.stockQty} left`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Recent Orders, Best Sellers, Recent Customers */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="border border-[#343832] bg-[#181A18] p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-[#B49A6A]">Recent Orders</h3>
            <button type="button" onClick={() => onNavigateTab('orders')} className="inline-flex items-center gap-0.5 text-[10px] text-[#A8AAA3] hover:text-[#F4F0E8]">
              All <ArrowUpRight className="h-3 w-3" />
            </button>
          </div>
          {recentOrders.length === 0 ? (
            <p className="text-xs text-[#A8AAA3]">No orders placed yet.</p>
          ) : (
            <div className="space-y-2.5 text-xs">
              {recentOrders.map((o) => (
                <div key={o.orderId} className="flex items-center justify-between border-b border-[#343832]/60 pb-2">
                  <div>
                    <p className="font-mono text-[#B49A6A]">{o.orderId}</p>
                    <p className="text-[#A8AAA3]">{o.customer.fullName}</p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="text-[#F4F0E8]">{formatInr(o.total)}</p>
                    <p className="text-[10px] text-[#A8AAA3]">{o.orderStatus}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="border border-[#343832] bg-[#181A18] p-5">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-[#B49A6A]">Best-Selling Pieces</h3>
          {bestSellingProducts.length === 0 ? (
            <p className="text-xs text-[#A8AAA3]">Will rank automatically after real orders are recorded.</p>
          ) : (
            <div className="space-y-2.5 text-xs">
              {bestSellingProducts.map((bp) => (
                <div key={bp.productId} className="flex items-center justify-between border-b border-[#343832]/60 pb-2">
                  <div className="min-w-0 pr-2">
                    <p className="truncate text-[#F4F0E8]">{bp.name}</p>
                    <p className="font-mono text-[10px] text-[#A8AAA3]">{bp.sku} · {bp.units} sold</p>
                  </div>
                  <span className="tabular-nums text-[#F4F0E8]">{formatInr(bp.revenue)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="border border-[#343832] bg-[#181A18] p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-[#B49A6A]">Recent Customers</h3>
            <button type="button" onClick={() => onNavigateTab('customers')} className="inline-flex items-center gap-0.5 text-[10px] text-[#A8AAA3] hover:text-[#F4F0E8]">
              All <ArrowUpRight className="h-3 w-3" />
            </button>
          </div>
          {recentCustomers.length === 0 ? (
            <p className="text-xs text-[#A8AAA3]">No registered customers yet.</p>
          ) : (
            <div className="space-y-2.5 text-xs">
              {recentCustomers.map((c) => (
                <div key={c.id} className="flex items-center justify-between border-b border-[#343832]/60 pb-2">
                  <div className="min-w-0 pr-2">
                    <p className="truncate text-[#F4F0E8]">{c.fullName}</p>
                    <p className="truncate text-[10px] text-[#A8AAA3]">{c.email}</p>
                  </div>
                  <span className="tabular-nums text-[#A8AAA3]">{c.orderCount} orders</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
