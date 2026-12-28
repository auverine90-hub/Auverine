import React, { useEffect, useState } from 'react';
import { Download, Shield } from 'lucide-react';
import { staffFetch } from './api';
import type { AuditLogEntry } from '../../types/store';

export const AdminSettings: React.FC<{ token: string | null; onSaved?: () => void }> = ({ token, onSaved }) => {
  const [settings, setSettings] = useState<Record<string, unknown> | null>(null);
  const [integrations, setIntegrations] = useState<Record<string, boolean>>({});
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [msg, setMsg] = useState('');

  const load = async () => {
    const [sRes, lRes] = await Promise.all([
      staffFetch('/api/admin/settings', {}, token),
      staffFetch('/api/admin/audit-logs', {}, token),
    ]);
    if (sRes.ok) {
      const d = await sRes.json();
      setSettings(d.settings);
      setIntegrations(d.integrations || {});
    }
    if (lRes.ok) {
      const d = await lRes.json();
      setLogs(d.logs || []);
    }
  };

  useEffect(() => { void load(); }, [token]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setMsg('');
    const res = await staffFetch('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(settings),
    }, token);
    const d = await res.json();
    if (!res.ok) { setMsg(d.error || 'Failed to save settings.'); return; }
    setSettings(d.settings);
    setMsg('Store settings saved.');
    onSaved?.();
    void load();
  };

  const handleBackup = async () => {
    const res = await staffFetch('/api/admin/backup/export', {}, token);
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `auverine-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  if (!settings) return <p className="text-xs text-[#A8AAA3]">Loading centralized settings...</p>;

  return (
    <div className="space-y-6 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl text-[#F4F0E8]">Settings, Payments &amp; Security</h2>
          <p className="text-xs text-[#A8AAA3]">Secrets (API keys, passwords, webhooks) stay strictly in server environment variables — never displayed in the browser.</p>
        </div>
        <button type="button" onClick={handleBackup} className="inline-flex items-center gap-1.5 border border-[#B49A6A] px-4 py-2 uppercase tracking-[0.16em] text-[#B49A6A]">
          <Download className="h-3.5 w-3.5" /> Export JSON Backup
        </button>
      </div>

      {msg && <p className="border border-[#B49A6A]/40 bg-[#183F32]/25 px-3 py-2 text-[#F4F0E8]">{msg}</p>}

      {/* Integration Readiness Matrix */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        {[
          { label: 'Firebase Google Sign-In', ok: integrations.firebaseGoogleConfigured },
          { label: 'Firebase Cloud Storage', ok: integrations.firebaseStorageConfigured },
          { label: 'Razorpay Gateway', ok: integrations.razorpayConfigured },
          { label: 'WhatsApp Cloud PDF', ok: integrations.whatsappCloudConfigured },
          { label: 'Email / SMTP / Resend', ok: integrations.emailServiceConfigured },
          { label: 'Newsletter ESP', ok: integrations.newsletterConfigured },
        ].map((i) => (
          <div key={i.label} className="border border-[#343832] bg-[#181A18] p-3">
            <p className="text-[10px] uppercase tracking-[0.12em] text-[#A8AAA3]">{i.label}</p>
            <p className={`mt-1.5 font-medium ${i.ok ? 'text-emerald-400' : 'text-amber-400'}`}>
              {i.ok ? 'Connected' : 'Env Setup Needed'}
            </p>
          </div>
        ))}
      </div>

      <form onSubmit={handleSave} className="grid grid-cols-1 gap-4 border border-[#343832] bg-[#181A18] p-6 lg:grid-cols-2">
        <label className="space-y-1"><span className="text-[#A8AAA3]">Support Email</span><input value={String(settings.supportEmail || '')} onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })} className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" /></label>
        <label className="space-y-1"><span className="text-[#A8AAA3]">Business WhatsApp (digits with country code)</span><input value={String(settings.whatsappNumber || '')} onChange={(e) => setSettings({ ...settings, whatsappNumber: e.target.value })} className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8] font-mono" /></label>
        <label className="space-y-1 lg:col-span-2"><span className="text-[#A8AAA3]">Google Apps Script Order Webhook URL</span><input value={String(settings.googleAppsScriptUrl || '')} onChange={(e) => setSettings({ ...settings, googleAppsScriptUrl: e.target.value })} className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" /></label>
        <label className="space-y-1"><span className="text-[#A8AAA3]">Free Shipping Threshold (INR)</span><input type="number" value={Number(settings.freeShippingThreshold || 0)} onChange={(e) => setSettings({ ...settings, freeShippingThreshold: Number(e.target.value) })} className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" /></label>
        <label className="space-y-1"><span className="text-[#A8AAA3]">Standard Shipping Fee (INR)</span><input type="number" value={Number(settings.standardShippingFee || 0)} onChange={(e) => setSettings({ ...settings, standardShippingFee: Number(e.target.value) })} className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" /></label>
        <label className="space-y-1"><span className="text-[#A8AAA3]">COD Fee (INR)</span><input type="number" value={Number(settings.codFee || 0)} onChange={(e) => setSettings({ ...settings, codFee: Number(e.target.value) })} className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" /></label>
        <label className="space-y-1"><span className="text-[#A8AAA3]">Tax Rate (%)</span><input type="number" step="0.1" value={Number(settings.taxPercent || 0)} onChange={(e) => setSettings({ ...settings, taxPercent: Number(e.target.value) })} className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" /></label>

        <div className="lg:col-span-2 flex flex-wrap gap-6 border-t border-[#343832] pt-4">
          <label className="inline-flex items-center gap-2 text-[#F4F0E8]"><input type="checkbox" checked={Boolean(settings.codEnabled)} onChange={(e) => setSettings({ ...settings, codEnabled: e.target.checked })} className="accent-[#183F32]" /> Cash on Delivery Enabled</label>
          <label className="inline-flex items-center gap-2 text-[#F4F0E8]"><input type="checkbox" checked={Boolean(settings.autoPdfEnabled)} onChange={(e) => setSettings({ ...settings, autoPdfEnabled: e.target.checked })} className="accent-[#183F32]" /> Automatic 6-Hour PDF Batch Enabled</label>
          <label className="inline-flex items-center gap-2 text-amber-400"><input type="checkbox" checked={Boolean(settings.maintenanceMode)} onChange={(e) => setSettings({ ...settings, maintenanceMode: e.target.checked })} className="accent-[#183F32]" /> Maintenance Mode (hides storefront checkout)</label>
        </div>

        <label className="lg:col-span-2 space-y-1"><span className="text-[#A8AAA3]">Maintenance Banner Message</span><input value={String(settings.maintenanceMessage || '')} onChange={(e) => setSettings({ ...settings, maintenanceMessage: e.target.value })} className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" /></label>

        {/* Product Image Upload & Optimization Policy */}
        <div className="lg:col-span-2 space-y-3 border-t border-[#343832] pt-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B49A6A]">
            Product Media Upload &amp; Optimization Policy
          </p>
          {(() => {
            const media = (settings.mediaSettings as {
              maxFileSizeMb: number;
              allowedFormats: Array<'jpeg' | 'png' | 'webp'>;
              compressionQuality: number;
              listingWidth: number;
              detailWidth: number;
              maxImagesPerProduct: number;
            }) || {
              maxFileSizeMb: 8,
              allowedFormats: ['jpeg', 'png', 'webp'],
              compressionQuality: 84,
              listingWidth: 640,
              detailWidth: 1400,
              maxImagesPerProduct: 12,
            };
            const updateMedia = (patch: Partial<typeof media>) =>
              setSettings({ ...settings, mediaSettings: { ...media, ...patch } });
            return (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <label className="space-y-1">
                  <span className="text-[#A8AAA3]">Max File Size (MB, 1–25)</span>
                  <input
                    type="number"
                    min={1}
                    max={25}
                    value={media.maxFileSizeMb}
                    onChange={(e) => updateMedia({ maxFileSizeMb: Number(e.target.value) })}
                    className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#A8AAA3]">Max Images Per Product (1–24)</span>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={media.maxImagesPerProduct}
                    onChange={(e) => updateMedia({ maxImagesPerProduct: Number(e.target.value) })}
                    className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#A8AAA3]">WebP Quality ({media.compressionQuality}%)</span>
                  <input
                    type="range"
                    min={50}
                    max={98}
                    value={media.compressionQuality}
                    onChange={(e) => updateMedia({ compressionQuality: Number(e.target.value) })}
                    className="mt-2 w-full accent-[#B49A6A]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#A8AAA3]">Listing Card Width (px)</span>
                  <input
                    type="number"
                    min={320}
                    max={1000}
                    step={20}
                    value={media.listingWidth}
                    onChange={(e) => updateMedia({ listingWidth: Number(e.target.value) })}
                    className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#A8AAA3]">Product Detail Width (px)</span>
                  <input
                    type="number"
                    min={800}
                    max={2200}
                    step={50}
                    value={media.detailWidth}
                    onChange={(e) => updateMedia({ detailWidth: Number(e.target.value) })}
                    className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]"
                  />
                </label>
                <div className="space-y-1">
                  <span className="text-[#A8AAA3]">Allowed Formats</span>
                  <div className="flex flex-wrap gap-3 pt-2">
                    {(['jpeg', 'png', 'webp'] as const).map((fmt) => {
                      const checked = media.allowedFormats.includes(fmt);
                      return (
                        <label key={fmt} className="inline-flex items-center gap-1.5 text-[#F4F0E8] uppercase">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              const next = checked
                                ? media.allowedFormats.filter((x) => x !== fmt)
                                : [...media.allowedFormats, fmt];
                              if (next.length > 0) updateMedia({ allowedFormats: next });
                            }}
                            className="accent-[#183F32]"
                          />
                          {fmt === 'jpeg' ? 'JPG/JPEG' : fmt.toUpperCase()}
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })()}
        </div>

        <div className="lg:col-span-2">
          <button type="submit" className="border border-[#B49A6A] bg-[#183F32] px-6 py-2.5 uppercase tracking-[0.2em] text-[#F4F0E8] hover:bg-[#B49A6A] hover:text-[#101110]">Save Settings</button>
        </div>
      </form>

      {/* Security & Activity Audit Log */}
      <div className="border border-[#343832] bg-[#181A18] p-5">
        <h3 className="mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B49A6A]">
          <Shield className="h-4 w-4" /> Security &amp; Activity Audit Log
        </h3>
        <div className="overflow-x-auto max-h-80 overflow-y-auto auv-scroll">
          <table className="w-full text-left">
            <thead className="border-b border-[#343832] text-[10px] uppercase tracking-[0.14em] text-[#A8AAA3]">
              <tr><th className="py-2 pr-3">Time</th><th className="py-2 pr-3">Actor</th><th className="py-2 pr-3">Action</th><th className="py-2 pr-3">Details</th><th className="py-2">IP</th></tr>
            </thead>
            <tbody className="divide-y divide-[#343832]/50">
              {logs.length === 0 ? <tr><td colSpan={5} className="py-6 text-center text-[#A8AAA3]">No security events logged yet.</td></tr> : logs.map((l) => (
                <tr key={l.id}>
                  <td className="py-2 pr-3 tabular-nums text-[#A8AAA3] whitespace-nowrap">{new Date(l.timestamp).toLocaleString('en-IN')}</td>
                  <td className="py-2 pr-3 text-[#F4F0E8]">{l.actorName} <span className="text-[10px] text-[#B49A6A]">({l.actorRole})</span></td>
                  <td className="py-2 pr-3 font-mono text-[11px] text-[#B49A6A]">{l.action}</td>
                  <td className="py-2 pr-3 text-[#A8AAA3]">{l.details}</td>
                  <td className="py-2 font-mono text-[10px] text-[#7D8079]">{l.ip}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
