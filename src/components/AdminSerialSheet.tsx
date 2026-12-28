import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Clock,
  Download,
  FileText,
  MessageCircle,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
} from 'lucide-react';
import type { OrderRecord, ReportStatusResponse } from '../types/store';
import { formatINR } from '../utils/format';

interface AdminSerialSheetProps {
  adminToken: string;
  orders: OrderRecord[];
  whatsappNumber: string;
  onNotice?: (text: string, tone?: 'ok' | 'err') => void;
}

type RangeKey = '6h' | '24h' | 'all';

function buildAuthHeaders(token: string, extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Auverine-Request': '1',
    ...(extra || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function formatIstParts(iso: string): { date: string; time: string } {
  const dt = new Date(iso);
  return {
    date: dt.toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
    time: dt.toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }),
  };
}

function formatCountdown(targetIso: string | null, nowMs: number): string {
  if (!targetIso) return '—';
  const diff = Math.max(0, new Date(targetIso).getTime() - nowMs);
  const totalSec = Math.floor(diff / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function AdminSerialSheet({
  adminToken,
  orders,
  whatsappNumber,
  onNotice = () => {},
}: AdminSerialSheetProps) {
  const [range, setRange] = useState<RangeKey>('6h');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [query, setQuery] = useState('');
  const [reportStatus, setReportStatus] = useState<ReportStatusResponse | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [dispatching, setDispatching] = useState(false);
  const [lastWaUrl, setLastWaUrl] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const fetchReportStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const res = await fetch('/api/admin/reports/status', {
        credentials: 'include',
        headers: buildAuthHeaders(adminToken),
      });
      if (res.ok) {
        const data = (await res.json()) as ReportStatusResponse;
        setReportStatus(data);
      }
    } catch {
      onNotice('Could not load 6-hour report status.', 'err');
    } finally {
      setLoadingStatus(false);
    }
  }, [adminToken, onNotice]);

  useEffect(() => {
    void fetchReportStatus();
  }, [fetchReportStatus]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const filteredSerialOrders = useMemo(() => {
    const cutoff =
      range === '6h'
        ? Date.now() - 6 * 60 * 60 * 1000
        : range === '24h'
        ? Date.now() - 24 * 60 * 60 * 1000
        : 0;
    const q = query.trim().toLowerCase();

    return [...orders]
      .filter((o) => (cutoff > 0 ? new Date(o.createdAt).getTime() >= cutoff : true))
      .filter((o) => {
        if (!q) return true;
        const hay = [
          o.orderId,
          o.customer.fullName,
          o.customer.phone,
          o.customer.email,
          o.customer.city,
          o.customer.pinCode,
          o.orderStatus,
          ...o.items.map((i) => i.name),
        ]
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => {
        const ta = new Date(a.createdAt).getTime();
        const tb = new Date(b.createdAt).getTime();
        return sortOrder === 'asc' ? ta - tb : tb - ta;
      });
  }, [orders, range, query, sortOrder]);

  const windowRevenue = useMemo(
    () =>
      filteredSerialOrders
        .filter((o) => o.orderStatus !== 'Cancelled')
        .reduce((sum, o) => sum + o.total, 0),
    [filteredSerialOrders]
  );

  const downloadBlob = async (url: string, fallbackName: string) => {
    setDownloading(true);
    try {
      const res = await fetch(url, {
        credentials: 'include',
        headers: buildAuthHeaders(adminToken),
      });
      if (!res.ok) {
        onNotice('Could not download PDF file.', 'err');
        return;
      }
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = fallbackName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(objUrl);
      onNotice(`Downloaded ${fallbackName}`);
    } catch {
      onNotice('PDF download failed.', 'err');
    } finally {
      setDownloading(false);
    }
  };

  const handleToggleAutoPdf = async () => {
    if (!reportStatus) return;
    const next = !reportStatus.autoPdfEnabled;
    try {
      const res = await fetch('/api/admin/reports/toggle', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(adminToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ enabled: next }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotice(data.error || 'Could not update auto-report setting.', 'err');
        return;
      }
      setReportStatus((prev) =>
        prev
          ? {
              ...prev,
              autoPdfEnabled: Boolean(data.autoPdfEnabled),
              nextBatchAt: data.nextBatchAt || prev.nextBatchAt,
            }
          : prev
      );
      onNotice(next ? '6-hour auto PDF report enabled' : '6-hour auto PDF report paused');
    } catch {
      onNotice('Failed to update auto-dispatch toggle.', 'err');
    }
  };

  const handleDispatchNow = async () => {
    setDispatching(true);
    try {
      const res = await fetch('/api/admin/reports/dispatch-now', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(adminToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ range }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotice(data.error || 'Failed to generate PDF batch.', 'err');
        return;
      }
      if (data.whatsappUrl) {
        setLastWaUrl(data.whatsappUrl);
      }
      await fetchReportStatus();
      if (data.sent) {
        onNotice(`PDF batch sent automatically to WhatsApp +${whatsappNumber}`);
      } else {
        onNotice(
          'PDF batch created. Configure Meta WhatsApp Cloud API secrets for silent background sending, or click Download PDF / Open WhatsApp.',
          'ok'
        );
      }
    } catch {
      onNotice('Network error while generating report batch.', 'err');
    } finally {
      setDispatching(false);
    }
  };

  const recipientDisplay = reportStatus?.recipientNumber || whatsappNumber || '918455805426';

  return (
    <div className="space-y-6">
      {/* 6-Hour Automated PDF & WhatsApp Control Card */}
      <div className="border border-[#343832] bg-[#181A18] p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-2xl space-y-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.16em] text-[#B49A6A] uppercase">
                <Clock className="h-3.5 w-3.5" />
                <span>6-Hour Automatic PDF &amp; WhatsApp Report</span>
              </span>
              <span
                className={`inline-flex items-center gap-1 border px-2.5 py-0.5 text-[10px] font-semibold tracking-wider uppercase ${
                  reportStatus?.whatsappCloudConfigured
                    ? 'border-[#B49A6A]/50 bg-[#183F32] text-[#F4F0E8]'
                    : 'border-[#343832] bg-[#202320] text-[#A8AAA3]'
                }`}
              >
                <ShieldCheck className="h-3 w-3 text-[#B49A6A]" />
                <span>
                  {reportStatus?.whatsappCloudConfigured
                    ? 'WhatsApp Cloud API Live'
                    : 'Manual PDF Ready · Cloud API Optional'}
                </span>
              </span>
            </div>

            <p className="text-xs leading-relaxed text-[#A8AAA3]">
              Every <strong className="text-[#F4F0E8]">6 hours</strong>, the server compiles recent
              orders into a formatted serial PDF sheet (date &amp; time wise in IST) for your
              business WhatsApp <strong className="text-[#F4F0E8]">+{recipientDisplay}</strong>.
              {!reportStatus?.whatsappCloudConfigured && (
                <span>
                  {' '}
                  For silent background delivery directly into WhatsApp, configure{' '}
                  <code className="border border-[#343832] bg-[#101110] px-1.5 py-0.5 text-[11px] text-[#B49A6A]">
                    WHATSAPP_CLOUD_ACCESS_TOKEN
                  </code>{' '}
                  and{' '}
                  <code className="border border-[#343832] bg-[#101110] px-1.5 py-0.5 text-[11px] text-[#B49A6A]">
                    WHATSAPP_PHONE_NUMBER_ID
                  </code>
                  .
                </span>
              )}
            </p>

            <div className="flex flex-wrap items-center gap-5 pt-1 text-xs tabular-nums">
              <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-[#F4F0E8]">
                <input
                  type="checkbox"
                  checked={reportStatus?.autoPdfEnabled ?? true}
                  onChange={handleToggleAutoPdf}
                  className="h-4 w-4 accent-[#183F32]"
                />
                <span>Auto-generate every 6 hours</span>
              </label>

              <span className="text-[#A8AAA3]">
                Next 6h batch in:{' '}
                <strong className="font-mono text-[#B49A6A]">
                  {reportStatus?.autoPdfEnabled
                    ? formatCountdown(reportStatus.nextBatchAt, nowMs)
                    : 'Paused'}
                </strong>
              </span>

              {reportStatus?.lastBatchAt && (
                <span className="text-[#A8AAA3]">
                  Last generated:{' '}
                  <strong className="text-[#F4F0E8]">
                    {formatIstParts(reportStatus.lastBatchAt).date}{' '}
                    {formatIstParts(reportStatus.lastBatchAt).time}
                  </strong>
                </span>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={downloading}
              onClick={() =>
                downloadBlob(
                  `/api/admin/reports/pdf?range=${range}`,
                  `auverine-serial-orders-${range}-${new Date().toISOString().slice(0, 10)}.pdf`
                )
              }
              className="inline-flex h-10 items-center gap-2 border border-[#343832] bg-[#202320] px-4 text-[11px] font-medium tracking-[0.12em] text-[#F4F0E8] uppercase transition-colors hover:border-[#B49A6A] hover:text-[#B49A6A] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download {range === 'all' ? 'All' : range.toUpperCase()} PDF</span>
            </button>

            <button
              type="button"
              disabled={dispatching}
              onClick={handleDispatchNow}
              className="inline-flex h-10 items-center gap-2 border border-[#B49A6A] bg-[#183F32] px-5 text-[11px] font-medium tracking-[0.12em] text-[#F4F0E8] uppercase transition-colors hover:bg-[#B49A6A] hover:text-[#101110] disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{dispatching ? 'Generating...' : 'Generate & Send PDF Now'}</span>
            </button>

            {lastWaUrl && (
              <a
                href={lastWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-2 border border-[#B49A6A]/60 bg-[#B49A6A]/15 px-4 text-[11px] font-semibold tracking-[0.1em] text-[#B49A6A] uppercase transition-colors hover:bg-[#B49A6A] hover:text-[#101110]"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>Open WhatsApp</span>
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Filters & summary row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="inline-flex border border-[#343832] bg-[#181A18]">
            {(
              [
                { id: '6h' as const, label: 'Last 6 Hours' },
                { id: '24h' as const, label: 'Last 24 Hours' },
                { id: 'all' as const, label: 'All Orders' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`h-10 px-4 text-[11px] font-medium tracking-[0.1em] uppercase transition-colors ${
                  range === opt.id
                    ? 'bg-[#183F32] text-[#F4F0E8]'
                    : 'text-[#A8AAA3] hover:bg-[#202320] hover:text-[#F4F0E8]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="relative min-w-[210px] max-w-xs flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A8AAA3]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter name, phone, order ID..."
              className="h-10 w-full border border-[#343832] bg-[#101110] pl-9 pr-3 text-xs text-[#F4F0E8] placeholder-[#A8AAA3]/60 focus:border-[#B49A6A] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setSortOrder((s) => (s === 'asc' ? 'desc' : 'asc'))}
            className="inline-flex h-10 items-center gap-1.5 border border-[#343832] bg-[#181A18] px-3.5 text-[11px] font-medium text-[#F4F0E8] transition-colors hover:border-[#B49A6A]"
          >
            <ArrowDownUp className="h-3.5 w-3.5 text-[#B49A6A]" />
            <span>{sortOrder === 'asc' ? 'Oldest → Newest (Serial)' : 'Newest → Oldest'}</span>
          </button>
        </div>

        <div className="text-xs text-[#A8AAA3] tabular-nums">
          <strong className="text-[#F4F0E8]">{filteredSerialOrders.length}</strong> orders ·{' '}
          <strong className="text-[#B49A6A]">{formatINR(windowRevenue)}</strong> active value
        </div>
      </div>

      {/* Serial Date & Time-Wise Order Sheet */}
      <div className="overflow-x-auto border border-[#343832] bg-[#181A18]">
        {filteredSerialOrders.length === 0 ? (
          <div className="py-14 text-center text-sm text-[#A8AAA3]">
            No orders found in the selected time window. Switch to{' '}
            <button
              type="button"
              onClick={() => setRange('all')}
              className="font-medium text-[#B49A6A] underline"
            >
              All Orders
            </button>{' '}
            to view the complete serial log.
          </div>
        ) : (
          <table className="w-full min-w-[1360px] border-collapse text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-[#343832] bg-[#202320] text-[10px] font-semibold tracking-[0.11em] text-[#B49A6A] uppercase">
                <th className="px-3 py-3 text-center">Sr. No.</th>
                <th className="px-3 py-3">Date (IST)</th>
                <th className="px-3 py-3">Time (IST)</th>
                <th className="px-3 py-3">Order ID</th>
                <th className="px-3 py-3">Customer Name</th>
                <th className="px-3 py-3">Phone &amp; Email</th>
                <th className="px-3 py-3">Full Address &amp; PIN</th>
                <th className="px-3 py-3">Items Ordered</th>
                <th className="px-3 py-3 text-right">Subtotal</th>
                <th className="px-3 py-3 text-right">Disc.</th>
                <th className="px-3 py-3 text-right">Ship/COD</th>
                <th className="px-3 py-3 text-right">Total</th>
                <th className="px-3 py-3">Payment</th>
                <th className="px-3 py-3">Order Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#343832]">
              {filteredSerialOrders.map((order, idx) => {
                const stamp = formatIstParts(order.createdAt);
                const serialNumber =
                  sortOrder === 'asc' ? idx + 1 : filteredSerialOrders.length - idx;
                return (
                  <tr key={order.orderId} className="align-top transition-colors hover:bg-[#202320]/70">
                    <td className="px-3 py-3 text-center font-mono font-semibold text-[#B49A6A]">
                      #{String(serialNumber).padStart(2, '0')}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-[#F4F0E8]">{stamp.date}</td>
                    <td className="whitespace-nowrap px-3 py-3 font-mono text-[11px] text-[#A8AAA3]">
                      {stamp.time}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 font-semibold text-[#F4F0E8]">
                      {order.orderId}
                    </td>
                    <td className="px-3 py-3 font-medium text-[#F4F0E8]">
                      {order.customer.fullName}
                    </td>
                    <td className="px-3 py-3 text-[#A8AAA3]">
                      <p className="text-[#F4F0E8]">{order.customer.phone}</p>
                      <p>{order.customer.email}</p>
                    </td>
                    <td className="max-w-[210px] px-3 py-3 text-[#A8AAA3]">
                      {order.customer.street}, {order.customer.city}, {order.customer.state} –{' '}
                      {order.customer.pinCode}
                    </td>
                    <td className="max-w-[230px] px-3 py-3 text-[#F4F0E8]">
                      <ul className="space-y-0.5">
                        {order.items.map((item, i) => (
                          <li key={i}>
                            {item.name} ({item.size}/{item.color}) ×{item.quantity}
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right text-[#F4F0E8]">
                      {formatINR(order.subtotal)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right text-[#B49A6A]">
                      {order.discount > 0 ? `−${formatINR(order.discount)}` : '—'}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right text-[#A8AAA3]">
                      {formatINR(order.shipping + order.codFee)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-semibold text-[#F4F0E8]">
                      {formatINR(order.total)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <p className="font-medium uppercase text-[#F4F0E8]">{order.paymentMethod}</p>
                      <p className="text-[10px] text-[#A8AAA3]">{order.paymentStatus}</p>
                    </td>
                    <td className="px-3 py-3 text-[#F4F0E8]">
                      <p>{order.orderStatus}</p>
                      {order.trackingNumber && (
                        <p className="font-mono text-[10px] text-[#A8AAA3]">
                          AWB: {order.trackingNumber}
                        </p>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Generated 6-Hour PDF Batch History */}
      <div className="border border-[#343832] bg-[#181A18]">
        <div className="flex items-center justify-between border-b border-[#343832] bg-[#202320] px-5 py-3">
          <span className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.14em] text-[#B49A6A] uppercase">
            <FileText className="h-3.5 w-3.5" />
            <span>Recent PDF Dispatch History</span>
          </span>
          <button
            type="button"
            onClick={fetchReportStatus}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#F4F0E8] hover:text-[#B49A6A]"
          >
            <RefreshCw className={`h-3 w-3 ${loadingStatus ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {!reportStatus || reportStatus.batches.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-[#A8AAA3]">
            No PDF batches generated yet. Click <strong className="text-[#F4F0E8]">Generate &amp; Send PDF Now</strong> above
            to test immediately, or wait for the automatic 6-hour schedule.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[#343832] text-[10px] font-semibold tracking-[0.12em] text-[#A8AAA3] uppercase">
                  <th className="px-4 py-2.5">Batch ID</th>
                  <th className="px-4 py-2.5">Generated (IST)</th>
                  <th className="px-4 py-2.5">Window</th>
                  <th className="px-4 py-2.5 text-right">Orders</th>
                  <th className="px-4 py-2.5 text-right">Revenue</th>
                  <th className="px-4 py-2.5">Status / Delivery Note</th>
                  <th className="px-4 py-2.5 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#343832]">
                {reportStatus.batches.map((b) => {
                  const st = formatIstParts(b.createdAt);
                  return (
                    <tr key={b.batchId} className="hover:bg-[#202320]/60">
                      <td className="px-4 py-2.5 font-mono font-semibold text-[#B49A6A]">
                        {b.batchId}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-[#A8AAA3]">
                        {st.date}, {st.time}
                      </td>
                      <td className="px-4 py-2.5 text-[#F4F0E8]">
                        {b.windowLabel}
                        <span className="ml-1.5 text-[10px] text-[#A8AAA3] uppercase">
                          ({b.triggeredBy === 'auto_6h' ? 'Auto' : 'Manual'})
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-medium text-[#F4F0E8]">
                        {b.orderCount}
                      </td>
                      <td className="px-4 py-2.5 text-right font-medium text-[#B49A6A]">
                        {formatINR(b.totalRevenue)}
                      </td>
                      <td className="max-w-[280px] px-4 py-2.5">
                        <span
                          className={`inline-block border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                            b.deliveryStatus === 'sent_cloud_api'
                              ? 'border-[#B49A6A]/50 bg-[#183F32] text-[#F4F0E8]'
                              : b.deliveryStatus === 'failed'
                              ? 'border-red-500/40 bg-red-500/10 text-red-400'
                              : 'border-[#343832] bg-[#202320] text-[#A8AAA3]'
                          }`}
                        >
                          {b.deliveryStatus === 'sent_cloud_api'
                            ? 'Sent via Cloud API'
                            : b.deliveryStatus === 'failed'
                            ? 'API Failed'
                            : 'PDF Ready (Manual)'}
                        </span>
                        <p className="mt-0.5 text-[11px] text-[#A8AAA3]">{b.deliveryNote}</p>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            downloadBlob(
                              `/api/admin/reports/batches/${encodeURIComponent(b.batchId)}/pdf`,
                              b.filename
                            )
                          }
                          className="inline-flex h-8 items-center gap-1 border border-[#343832] px-3 text-[10px] font-medium tracking-[0.12em] text-[#F4F0E8] uppercase hover:border-[#B49A6A] hover:text-[#B49A6A]"
                        >
                          <Download className="h-3 w-3" />
                          <span>PDF</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
