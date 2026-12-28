import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, RotateCcw, Save } from 'lucide-react';
import { staffFetch } from './api';
import type { SiteConfig } from '../../types/store';

interface VersionSummary {
  versionId: string;
  label: string;
  savedAt: string;
  savedBy: string;
}

export const AdminCustomization: React.FC<{ token: string | null; onPublished?: () => void }> = ({
  token,
  onPublished,
}) => {
  const [draft, setDraft] = useState<SiteConfig | null>(null);
  const [versions, setVersions] = useState<VersionSummary[]>([]);
  const [publishLabel, setPublishLabel] = useState('');
  const [msg, setMsg] = useState('');

  const load = async () => {
    const res = await staffFetch('/api/manage/cms', {}, token);
    if (res.ok) {
      const d = await res.json();
      setDraft(d.draft);
      setVersions(d.versions || []);
    }
  };

  useEffect(() => { void load(); }, [token]);

  if (!draft) return <p className="text-xs text-[#A8AAA3]">Loading website customization builder...</p>;

  const handleSaveDraft = async () => {
    setMsg('');
    const res = await staffFetch('/api/manage/cms/draft', {
      method: 'PATCH',
      body: JSON.stringify({ config: draft }),
    }, token);
    if (res.ok) setMsg('Draft saved. Preview changes before publishing live.');
  };

  const handlePublish = async () => {
    setMsg('');
    const res = await staffFetch('/api/manage/cms/publish', {
      method: 'POST',
      body: JSON.stringify({ config: draft, label: publishLabel || 'Manual CMS Update' }),
    }, token);
    if (res.ok) {
      setPublishLabel('');
      setMsg('Website customization published live to storefront.');
      await load();
      onPublished?.();
    }
  };

  const handleRestore = async (versionId: string) => {
    const res = await staffFetch(`/api/manage/cms/restore/${versionId}`, { method: 'POST' }, token);
    if (res.ok) {
      const d = await res.json();
      setDraft(d.draft);
      setMsg(`Restored version ${versionId} and published live.`);
      onPublished?.();
    }
  };

  const moveSection = (idx: number, dir: -1 | 1) => {
    const list = [...draft.sections].sort((a, b) => a.order - b.order);
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= list.length) return;
    [list[idx], list[swapIdx]] = [list[swapIdx], list[idx]];
    const reordered = list.map((s, i) => ({ ...s, order: i + 1 }));
    setDraft({ ...draft, sections: reordered });
  };

  return (
    <div className="space-y-6 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl text-[#F4F0E8]">Website Customization CMS</h2>
          <p className="text-xs text-[#A8AAA3]">Edit branding, theme colors, hero, homepage sections, announcement bar, footer, and SEO with version restore.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={handleSaveDraft} className="border border-[#343832] bg-[#181A18] px-4 py-2 uppercase tracking-[0.16em] text-[#F4F0E8] hover:border-[#B49A6A]">
            Save Draft
          </button>
          <input placeholder="Release label (optional)" value={publishLabel} onChange={(e) => setPublishLabel(e.target.value)} className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
          <button type="button" onClick={handlePublish} className="inline-flex items-center gap-1.5 border border-[#B49A6A] bg-[#183F32] px-4 py-2 uppercase tracking-[0.16em] text-[#F4F0E8] hover:bg-[#B49A6A] hover:text-[#101110]">
            <Save className="h-3.5 w-3.5" /> Publish Live
          </button>
        </div>
      </div>

      {msg && <p className="border border-[#B49A6A]/40 bg-[#183F32]/25 px-3 py-2 text-[#F4F0E8]">{msg}</p>}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Branding & Theme */}
        <div className="border border-[#343832] bg-[#181A18] p-5 space-y-3">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B49A6A]">Branding &amp; Theme Control</h3>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1"><span className="text-[#A8AAA3]">Logo Wordmark</span><input value={draft.logoText} onChange={(e) => setDraft({ ...draft, logoText: e.target.value })} className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" /></label>
            <label className="space-y-1"><span className="text-[#A8AAA3]">Storefront Theme</span>
              <select value={draft.themeMode} onChange={(e) => setDraft({ ...draft, themeMode: e.target.value as 'dark' | 'light' })} className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]">
                <option value="dark">Quiet Luxury Dark</option>
                <option value="light">Warm Atelier Light</option>
              </select>
            </label>
            <label className="space-y-1"><span className="text-[#A8AAA3]">Accent Gold</span><input type="color" value={draft.accentColor} onChange={(e) => setDraft({ ...draft, accentColor: e.target.value })} className="h-9 w-full cursor-pointer border border-[#343832] bg-[#101110]" /></label>
            <label className="space-y-1"><span className="text-[#A8AAA3]">Primary Forest</span><input type="color" value={draft.primaryColor} onChange={(e) => setDraft({ ...draft, primaryColor: e.target.value })} className="h-9 w-full cursor-pointer border border-[#343832] bg-[#101110]" /></label>
          </div>
          <label className="inline-flex items-center gap-2 pt-2 text-[#F4F0E8]">
            <input type="checkbox" checked={draft.announcement.enabled} onChange={(e) => setDraft({ ...draft, announcement: { ...draft.announcement, enabled: e.target.checked } })} className="accent-[#183F32]" />
            Show Announcement Bar
          </label>
          <input value={draft.announcement.text} onChange={(e) => setDraft({ ...draft, announcement: { ...draft.announcement, text: e.target.value } })} className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
        </div>

        {/* Hero Banner */}
        <div className="border border-[#343832] bg-[#181A18] p-5 space-y-3">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B49A6A]">Homepage Hero</h3>
          <input placeholder="Eyebrow" value={draft.hero.eyebrow} onChange={(e) => setDraft({ ...draft, hero: { ...draft.hero, eyebrow: e.target.value } })} className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
          <input placeholder="Main Heading" value={draft.hero.heading} onChange={(e) => setDraft({ ...draft, hero: { ...draft.hero, heading: e.target.value } })} className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
          <input placeholder="Subtitle" value={draft.hero.subtitle} onChange={(e) => setDraft({ ...draft, hero: { ...draft.hero, subtitle: e.target.value } })} className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
          <div className="grid grid-cols-2 gap-3">
            <input placeholder="Button Label" value={draft.hero.ctaLabel} onChange={(e) => setDraft({ ...draft, hero: { ...draft.hero, ctaLabel: e.target.value } })} className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
            <input placeholder="Banner Image URL" value={draft.hero.bannerImage} onChange={(e) => setDraft({ ...draft, hero: { ...draft.hero, bannerImage: e.target.value } })} className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
          </div>
        </div>

        {/* Homepage Section Builder */}
        <div className="border border-[#343832] bg-[#181A18] p-5 space-y-2.5">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B49A6A]">Homepage Section Builder</h3>
          {[...draft.sections].sort((a, b) => a.order - b.order).map((sec, idx, arr) => (
            <div key={sec.id} className="flex items-center justify-between border border-[#343832] bg-[#202320] px-3 py-2">
              <label className="flex items-center gap-2.5 text-[#F4F0E8]">
                <input type="checkbox" checked={sec.enabled} onChange={(e) => {
                  const next = draft.sections.map((s) => s.id === sec.id ? { ...s, enabled: e.target.checked } : s);
                  setDraft({ ...draft, sections: next });
                }} className="accent-[#183F32]" />
                {sec.label}
              </label>
              <div className="flex items-center gap-1">
                <button type="button" disabled={idx === 0} onClick={() => moveSection(idx, -1)} className="p-1 text-[#A8AAA3] hover:text-[#F4F0E8] disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5" /></button>
                <button type="button" disabled={idx === arr.length - 1} onClick={() => moveSection(idx, 1)} className="p-1 text-[#A8AAA3] hover:text-[#F4F0E8] disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5" /></button>
              </div>
            </div>
          ))}
        </div>

        {/* Footer & SEO */}
        <div className="border border-[#343832] bg-[#181A18] p-5 space-y-3">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B49A6A]">Footer &amp; SEO Settings</h3>
          <input placeholder="SEO Meta Title" value={draft.seo.title} onChange={(e) => setDraft({ ...draft, seo: { ...draft.seo, title: e.target.value } })} className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
          <textarea rows={2} placeholder="SEO Description" value={draft.seo.description} onChange={(e) => setDraft({ ...draft, seo: { ...draft.seo, description: e.target.value } })} className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
          <div className="grid grid-cols-2 gap-3">
            <input placeholder="Support Email" value={draft.footer.email} onChange={(e) => setDraft({ ...draft, footer: { ...draft.footer, email: e.target.value } })} className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
            <input placeholder="Phone" value={draft.footer.phone} onChange={(e) => setDraft({ ...draft, footer: { ...draft.footer, phone: e.target.value } })} className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
          </div>
          <input placeholder="Footer About" value={draft.footer.aboutText} onChange={(e) => setDraft({ ...draft, footer: { ...draft.footer, aboutText: e.target.value } })} className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
        </div>
      </div>

      {/* Version History */}
      <div className="border border-[#343832] bg-[#181A18] p-5">
        <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B49A6A]">Published Version History &amp; Restore</h3>
        <div className="space-y-2">
          {versions.map((v) => (
            <div key={v.versionId} className="flex flex-wrap items-center justify-between gap-2 border-b border-[#343832]/60 pb-2">
              <div>
                <span className="font-mono text-[#B49A6A] mr-2">{v.versionId}</span>
                <span className="text-[#F4F0E8]">{v.label}</span>
                <span className="ml-2 text-[#A8AAA3]">by {v.savedBy} · {new Date(v.savedAt).toLocaleString('en-IN')}</span>
              </div>
              <button type="button" onClick={() => handleRestore(v.versionId)} className="inline-flex items-center gap-1 border border-[#343832] px-3 py-1 text-[10px] uppercase tracking-[0.14em] text-[#B49A6A] hover:border-[#B49A6A]">
                <RotateCcw className="h-3 w-3" /> Restore
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
