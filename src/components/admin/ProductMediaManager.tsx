import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Cloud,
  HardDrive,
  ImagePlus,
  Loader2,
  RefreshCw,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { staffFetch } from './api';
import type {
  MediaFormat,
  MediaSettings,
  ProductColor,
  ProductImageAsset,
} from '../../types/store';

interface ProductMediaManagerProps {
  token: string | null;
  productId?: string;
  images: string[];
  imageAssets: ProductImageAsset[];
  colors: ProductColor[];
  onChange: (next: { images: string[]; imageAssets: ProductImageAsset[] }) => void;
}

interface PendingFileItem {
  localId: string;
  file: File;
  previewUrl: string;
  altText: string;
  colorName: string;
}

interface StorageInfo {
  activeProvider: 'firebase' | 'local';
  firebaseBucketConfigured: boolean;
  firebaseCredentialsConfigured: boolean;
  bucketName: string | null;
}

const DEFAULT_MEDIA_SETTINGS: MediaSettings = {
  maxFileSizeMb: 8,
  allowedFormats: ['jpeg', 'png', 'webp'],
  compressionQuality: 84,
  listingWidth: 640,
  detailWidth: 1400,
  maxImagesPerProduct: 12,
};

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getFormatFromFile(file: File): MediaFormat | null {
  const mime = file.type.toLowerCase();
  if (mime === 'image/jpeg' || mime === 'image/jpg') return 'jpeg';
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  const name = file.name.toLowerCase();
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'jpeg';
  if (name.endsWith('.png')) return 'png';
  if (name.endsWith('.webp')) return 'webp';
  return null;
}

export const ProductMediaManager: React.FC<ProductMediaManagerProps> = ({
  token,
  productId,
  images,
  imageAssets,
  colors,
  onChange,
}) => {
  const [policy, setPolicy] = useState<MediaSettings>(DEFAULT_MEDIA_SETTINGS);
  const [storage, setStorage] = useState<StorageInfo | null>(null);
  const [pending, setPending] = useState<PendingFileItem[]>([]);
  const [targetColor, setTargetColor] = useState('');
  const [colorFilter, setColorFilter] = useState<string>('__all__');
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [replaceIdx, setReplaceIdx] = useState<number | null>(null);
  const [manualUrl, setManualUrl] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const pendingRef = useRef<PendingFileItem[]>([]);
  pendingRef.current = pending;

  useEffect(() => {
    let active = true;
    staffFetch('/api/manage/media/config', {}, token)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (data.mediaSettings) setPolicy(data.mediaSettings);
        if (data.storage) setStorage(data.storage);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [token]);

  // Revoke object URLs on unmount to prevent memory leaks
  useEffect(() => {
    return () => {
      for (const p of pendingRef.current) {
        URL.revokeObjectURL(p.previewUrl);
      }
    };
  }, []);

  // Build unified editable list aligned by display URL
  const assetByUrl = useMemo(() => {
    const map = new Map<string, ProductImageAsset>();
    for (const a of imageAssets) {
      map.set(a.detailUrl, a);
      map.set(a.listingUrl, a);
      map.set(a.originalUrl, a);
    }
    return map;
  }, [imageAssets]);

  const galleryItems = useMemo(() => {
    return images.map((url, idx) => ({
      url,
      idx,
      asset: assetByUrl.get(url) || null,
    }));
  }, [images, assetByUrl]);

  const visibleItems = useMemo(() => {
    if (colorFilter === '__all__') return galleryItems;
    if (colorFilter === '__general__') return galleryItems.filter((g) => !g.asset?.colorName);
    return galleryItems.filter(
      (g) => g.asset?.colorName?.toLowerCase() === colorFilter.toLowerCase()
    );
  }, [galleryItems, colorFilter]);

  const acceptMime = useMemo(
    () =>
      policy.allowedFormats
        .map((f) => (f === 'jpeg' ? 'image/jpeg' : f === 'png' ? 'image/png' : 'image/webp'))
        .join(','),
    [policy.allowedFormats]
  );

  const stageFiles = (fileList: FileList | File[]) => {
    setNotice(null);
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    const maxBytes = policy.maxFileSizeMb * 1024 * 1024;
    const remainingSlots = Math.max(0, policy.maxImagesPerProduct - images.length - pending.length);
    if (remainingSlots <= 0) {
      setNotice({
        tone: 'err',
        text: `Maximum ${policy.maxImagesPerProduct} images per product reached.`,
      });
      return;
    }

    const accepted: PendingFileItem[] = [];
    const rejected: string[] = [];

    for (const file of incoming) {
      if (accepted.length >= remainingSlots) {
        rejected.push(`${file.name} (slot limit reached)`);
        continue;
      }
      const fmt = getFormatFromFile(file);
      if (!fmt || !policy.allowedFormats.includes(fmt)) {
        rejected.push(
          `${file.name} (only ${policy.allowedFormats.map((f) => f.toUpperCase()).join(', ')} allowed)`
        );
        continue;
      }
      if (file.size > maxBytes) {
        rejected.push(`${file.name} (${formatBytes(file.size)} exceeds ${policy.maxFileSizeMb} MB limit)`);
        continue;
      }
      accepted.push({
        localId: `p_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        altText: file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 120),
        colorName: targetColor,
      });
    }

    if (accepted.length > 0) {
      setPending((prev) => [...prev, ...accepted]);
    }
    if (rejected.length > 0) {
      setNotice({
        tone: 'err',
        text: `Skipped: ${rejected.slice(0, 3).join('; ')}${rejected.length > 3 ? ` (+${rejected.length - 3} more)` : ''}`,
      });
    }
  };

  const removePending = (localId: string) => {
    setPending((prev) => {
      const target = prev.find((p) => p.localId === localId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.localId !== localId);
    });
  };

  const uploadMultipart = (
    formData: FormData,
    onProgress: (pct: number) => void
  ): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> => {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/manage/media/upload', true);
      xhr.withCredentials = true;
      xhr.setRequestHeader('X-Auverine-Request', '1');
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && ev.total > 0) {
          onProgress(Math.min(96, Math.round((ev.loaded / ev.total) * 100)));
        }
      };
      xhr.onload = () => {
        let parsed: Record<string, unknown> = {};
        try {
          parsed = JSON.parse(xhr.responseText || '{}');
        } catch {
          parsed = { error: 'Unexpected server response.' };
        }
        onProgress(100);
        resolve({ ok: xhr.status >= 200 && xhr.status < 300, status: xhr.status, data: parsed });
      };
      xhr.onerror = () => reject(new Error('Network error while uploading image.'));
      xhr.send(formData);
    });
  };

  const handleUploadQueue = async () => {
    if (pending.length === 0 || uploading) return;
    setUploading(true);
    setProgress(4);
    setNotice(null);

    try {
      const fd = new FormData();
      if (productId) fd.append('productId', productId);
      fd.append('altTexts', JSON.stringify(pending.map((p) => p.altText)));
      fd.append('colorNames', JSON.stringify(pending.map((p) => p.colorName)));
      for (const item of pending) {
        fd.append('files', item.file, item.file.name);
      }

      const res = await uploadMultipart(fd, setProgress);
      if (!res.ok) {
        setNotice({ tone: 'err', text: String(res.data.error || 'Upload failed.') });
        return;
      }

      const uploaded = Array.isArray(res.data.assets)
        ? (res.data.assets as ProductImageAsset[])
        : [];
      const errors = Array.isArray(res.data.errors)
        ? (res.data.errors as Array<{ filename: string; error: string }>)
        : [];
      if (res.data.storage) {
        setStorage(res.data.storage as StorageInfo);
      }

      const nextImages = [...images, ...uploaded.map((a) => a.detailUrl)];
      const nextAssets = [...imageAssets, ...uploaded];
      onChange({ images: nextImages, imageAssets: nextAssets });

      for (const p of pending) URL.revokeObjectURL(p.previewUrl);
      setPending([]);

      if (errors.length > 0) {
        setNotice({
          tone: 'ok',
          text: `Uploaded ${uploaded.length} optimized image${uploaded.length === 1 ? '' : 's'}. ${errors.length} rejected: ${errors[0].error}`,
        });
      } else {
        setNotice({
          tone: 'ok',
          text: `Uploaded and optimized ${uploaded.length} image${uploaded.length === 1 ? '' : 's'} successfully (WebP listing + detail variants ready).`,
        });
      }
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Upload failed.',
      });
    } finally {
      setUploading(false);
      setTimeout(() => setProgress(0), 600);
    }
  };

  const handleReplaceFile = async (file: File | undefined) => {
    if (!file || replaceIdx === null) return;
    const targetUrl = images[replaceIdx];
    const oldAsset = assetByUrl.get(targetUrl) || null;
    setUploading(true);
    setProgress(8);
    setNotice(null);

    try {
      const fd = new FormData();
      if (productId) fd.append('productId', productId);
      fd.append('altTexts', JSON.stringify([oldAsset?.altText || file.name.replace(/\.[^.]+$/, '')]));
      fd.append('colorNames', JSON.stringify([oldAsset?.colorName || '']));
      fd.append('files', file, file.name);

      const res = await uploadMultipart(fd, setProgress);
      if (!res.ok) {
        setNotice({ tone: 'err', text: String(res.data.error || 'Could not replace image.') });
        return;
      }
      const newAsset = ((res.data.assets as ProductImageAsset[]) || [])[0];
      if (!newAsset) {
        setNotice({ tone: 'err', text: 'Replacement image was not returned by the server.' });
        return;
      }

      const nextImages = [...images];
      nextImages[replaceIdx] = newAsset.detailUrl;
      const nextAssets = imageAssets.filter((a) => !oldAsset || a.id !== oldAsset.id);
      nextAssets.push(newAsset);
      onChange({ images: nextImages, imageAssets: nextAssets });

      setNotice({ tone: 'ok', text: 'Image replaced and optimized. Save product to commit changes.' });
    } catch (err) {
      setNotice({ tone: 'err', text: err instanceof Error ? err.message : 'Replace failed.' });
    } finally {
      setUploading(false);
      setReplaceIdx(null);
      setTimeout(() => setProgress(0), 600);
    }
  };

  const reorderImages = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= images.length || toIdx >= images.length) return;
    const nextImages = [...images];
    const [moved] = nextImages.splice(fromIdx, 1);
    nextImages.splice(toIdx, 0, moved);
    onChange({ images: nextImages, imageAssets });
  };

  const setPrimary = (idx: number) => {
    if (idx <= 0 || idx >= images.length) return;
    reorderImages(idx, 0);
    setNotice({ tone: 'ok', text: 'Primary product image updated.' });
  };

  const updateAssetMeta = (asset: ProductImageAsset, patch: Partial<Pick<ProductImageAsset, 'altText' | 'colorName'>>) => {
    const nextAssets = imageAssets.map((a) => (a.id === asset.id ? { ...a, ...patch } : a));
    onChange({ images, imageAssets: nextAssets });
  };

  const handleDeleteImage = async (idx: number) => {
    const url = images[idx];
    const asset = assetByUrl.get(url) || null;
    const nextImages = images.filter((_, i) => i !== idx);
    const nextAssets = asset ? imageAssets.filter((a) => a.id !== asset.id) : imageAssets;
    onChange({ images: nextImages, imageAssets: nextAssets });

    if (asset && !productId) {
      // Newly uploaded unsaved asset — clean immediately from storage
      await staffFetch(`/api/manage/media/${encodeURIComponent(asset.id)}`, { method: 'DELETE' }, token).catch(() => {});
    }
    setNotice({
      tone: 'ok',
      text: asset
        ? 'Image removed. Unreferenced storage files will be cleaned up automatically when saved.'
        : 'Image link removed.',
    });
  };

  const handleAddManualUrl = () => {
    const trimmed = manualUrl.trim();
    if (!trimmed) return;
    if (!trimmed.startsWith('https://') && !trimmed.startsWith('/src/assets/images/') && !trimmed.startsWith('/api/media/')) {
      setNotice({ tone: 'err', text: 'Enter a valid HTTPS image URL or AUVERINE asset path.' });
      return;
    }
    if (images.includes(trimmed)) {
      setManualUrl('');
      return;
    }
    onChange({ images: [...images, trimmed], imageAssets });
    setManualUrl('');
    setNotice({ tone: 'ok', text: 'External image URL added.' });
  };

  return (
    <div className="space-y-4 border border-[#343832] bg-[#101110]/70 p-4">
      {/* Header & Storage Provider Badge */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#343832] pb-2.5">
        <div>
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B49A6A]">
            <ImagePlus className="h-3.5 w-3.5" />
            Product Images &amp; Colour Variants
          </p>
          <p className="mt-0.5 text-[11px] text-[#A8AAA3]">
            Upload from phone, tablet, or computer. Auto-optimized to WebP ({policy.listingWidth}px listing / {policy.detailWidth}px detail). Max {policy.maxFileSizeMb} MB · {policy.allowedFormats.map((f) => f.toUpperCase()).join(', ')}.
          </p>
        </div>
        {storage && (
          <span
            className="inline-flex items-center gap-1.5 border border-[#343832] bg-[#181A18] px-2.5 py-1 text-[10px] uppercase tracking-[0.12em] text-[#F4F0E8]"
            title={
              storage.activeProvider === 'firebase'
                ? `Connected to Firebase Storage bucket ${storage.bucketName || ''}`
                : 'Using server disk storage fallback. Set FIREBASE_STORAGE_ENABLED=true or GOOGLE_APPLICATION_CREDENTIALS to switch to Firebase Storage.'
            }
          >
            {storage.activeProvider === 'firebase' ? (
              <>
                <Cloud className="h-3 w-3 text-emerald-400" />
                Firebase Storage
              </>
            ) : (
              <>
                <HardDrive className="h-3 w-3 text-[#B49A6A]" />
                Server Media Store
              </>
            )}
          </span>
        )}
      </div>

      {/* Drag & Drop + Browse Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          if (e.dataTransfer.files?.length) stageFiles(e.dataTransfer.files);
        }}
        className={`flex flex-col items-center justify-center border border-dashed px-4 py-6 text-center transition-colors ${
          dragActive
            ? 'border-[#B49A6A] bg-[#183F32]/25'
            : 'border-[#343832] bg-[#181A18] hover:border-[#B49A6A]/60'
        }`}
      >
        <Upload className="h-6 w-6 text-[#B49A6A]" strokeWidth={1.6} />
        <p className="mt-2 text-xs font-medium text-[#F4F0E8]">
          Drag &amp; drop product photos here
        </p>
        <p className="mt-0.5 text-[11px] text-[#A8AAA3]">
          or select multiple photos from your phone, tablet, or computer
        </p>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          {colors.length > 0 && (
            <select
              value={targetColor}
              onChange={(e) => setTargetColor(e.target.value)}
              aria-label="Assign uploaded photos to colour"
              className="border border-[#343832] bg-[#101110] px-2.5 py-2 text-[11px] text-[#F4F0E8]"
            >
              <option value="">Target: General Gallery</option>
              {colors.map((c) => (
                <option key={c.name} value={c.name}>
                  Colour: {c.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 border border-[#B49A6A] bg-[#183F32] px-4 py-2 text-[11px] font-medium uppercase tracking-[0.14em] text-[#F4F0E8] hover:bg-[#B49A6A] hover:text-[#101110]"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            Browse Files
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={acceptMime}
            className="hidden"
            onChange={(e) => {
              if (e.target.files) stageFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={replaceInputRef}
            type="file"
            accept={acceptMime}
            className="hidden"
            onChange={(e) => {
              void handleReplaceFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {/* Upload Progress & Status Messages */}
      {uploading && (
        <div className="space-y-1.5 border border-[#B49A6A]/40 bg-[#181A18] p-3">
          <div className="flex items-center justify-between text-[11px] text-[#F4F0E8]">
            <span className="inline-flex items-center gap-1.5">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#B49A6A]" />
              Uploading &amp; optimizing image variants...
            </span>
            <span className="font-mono text-[#B49A6A]">{progress}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden bg-[#101110]">
            <div
              className="h-full bg-[#B49A6A] transition-all duration-200"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {notice && (
        <div
          className={`flex items-center justify-between gap-2 border px-3 py-2 text-[11px] ${
            notice.tone === 'ok'
              ? 'border-[#B49A6A]/40 bg-[#183F32]/25 text-[#F4F0E8]'
              : 'border-red-500/40 bg-red-500/10 text-red-300'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            {notice.tone === 'ok' && <CheckCircle2 className="h-3.5 w-3.5 text-[#B49A6A]" />}
            {notice.text}
          </span>
          <button type="button" onClick={() => setNotice(null)} className="text-[#A8AAA3] hover:text-[#F4F0E8]">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Pre-Upload Staging Preview Queue */}
      {pending.length > 0 && (
        <div className="space-y-3 border border-[#B49A6A]/40 bg-[#181A18] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B49A6A]">
              Ready to Upload ({pending.length})
            </span>
            <button
              type="button"
              disabled={uploading}
              onClick={handleUploadQueue}
              className="inline-flex items-center gap-1.5 border border-[#B49A6A] bg-[#183F32] px-4 py-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-[#F4F0E8] hover:bg-[#B49A6A] hover:text-[#101110] disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              Upload {pending.length} {pending.length === 1 ? 'Image' : 'Images'}
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {pending.map((item) => (
              <div key={item.localId} className="flex gap-2.5 border border-[#343832] bg-[#101110] p-2">
                <img
                  src={item.previewUrl}
                  alt={item.altText}
                  className="h-20 w-16 shrink-0 object-cover object-top"
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-start justify-between gap-1">
                    <p className="truncate text-[11px] text-[#F4F0E8]">{item.file.name}</p>
                    <button
                      type="button"
                      onClick={() => removePending(item.localId)}
                      className="text-[#A8AAA3] hover:text-red-400"
                      title="Remove from queue"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="text-[10px] text-[#A8AAA3] tabular-nums">{formatBytes(item.file.size)}</p>
                  <input
                    value={item.altText}
                    onChange={(e) =>
                      setPending((prev) =>
                        prev.map((p) => (p.localId === item.localId ? { ...p, altText: e.target.value } : p))
                      )
                    }
                    placeholder="Alt text (accessibility/SEO)"
                    className="w-full border border-[#343832] bg-[#181A18] px-2 py-1 text-[10px] text-[#F4F0E8]"
                  />
                  {colors.length > 0 && (
                    <select
                      value={item.colorName}
                      onChange={(e) =>
                        setPending((prev) =>
                          prev.map((p) => (p.localId === item.localId ? { ...p, colorName: e.target.value } : p))
                        )
                      }
                      className="w-full border border-[#343832] bg-[#181A18] px-2 py-1 text-[10px] text-[#F4F0E8]"
                    >
                      <option value="">General Gallery</option>
                      {colors.map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Colour Filter Tabs for Existing Gallery */}
      {galleryItems.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5 border-b border-[#343832] pb-2">
            {[
              { id: '__all__', label: `All (${galleryItems.length})` },
              {
                id: '__general__',
                label: `General (${galleryItems.filter((g) => !g.asset?.colorName).length})`,
              },
              ...colors.map((c) => ({
                id: c.name,
                label: `${c.name} (${galleryItems.filter((g) => g.asset?.colorName?.toLowerCase() === c.name.toLowerCase()).length})`,
                hex: c.hex,
              })),
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setColorFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-[10px] uppercase tracking-[0.12em] ${
                  colorFilter === tab.id
                    ? 'border-[#B49A6A] bg-[#183F32] text-[#F4F0E8]'
                    : 'border-[#343832] bg-[#181A18] text-[#A8AAA3] hover:text-[#F4F0E8]'
                }`}
              >
                {'hex' in tab && tab.hex && (
                  <span className="h-2 w-2 rounded-full border border-white/25" style={{ backgroundColor: tab.hex }} />
                )}
                {tab.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleItems.map(({ url, idx, asset }) => {
              const isPrimary = idx === 0;
              return (
                <div
                  key={`${url}-${idx}`}
                  draggable
                  onDragStart={() => setDraggedIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (draggedIdx !== null) reorderImages(draggedIdx, idx);
                    setDraggedIdx(null);
                  }}
                  onDragEnd={() => setDraggedIdx(null)}
                  className={`flex flex-col border bg-[#181A18] transition-colors ${
                    isPrimary ? 'border-[#B49A6A]' : 'border-[#343832]'
                  }`}
                >
                  <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#101110]">
                    <img
                      src={asset?.listingUrl || url}
                      alt={asset?.altText || `Product image ${idx + 1}`}
                      className="h-full w-full object-cover object-top"
                    />
                    {isPrimary && (
                      <span className="absolute left-2 top-2 inline-flex items-center gap-1 bg-[#B49A6A] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-[#101110]">
                        <Star className="h-2.5 w-2.5 fill-current" /> Primary
                      </span>
                    )}
                    {asset?.colorName && (
                      <span className="absolute bottom-2 left-2 border border-[#B49A6A]/50 bg-[#101110]/85 px-2 py-0.5 text-[9px] uppercase tracking-[0.12em] text-[#F4F0E8]">
                        {asset.colorName}
                      </span>
                    )}
                  </div>

                  <div className="space-y-2 p-2.5">
                    {asset ? (
                      <>
                        <input
                          value={asset.altText}
                          onChange={(e) => updateAssetMeta(asset, { altText: e.target.value })}
                          placeholder="Alt text"
                          className="w-full border border-[#343832] bg-[#101110] px-2 py-1 text-[10px] text-[#F4F0E8]"
                        />
                        {colors.length > 0 && (
                          <select
                            value={asset.colorName || ''}
                            onChange={(e) =>
                              updateAssetMeta(asset, { colorName: e.target.value || undefined })
                            }
                            className="w-full border border-[#343832] bg-[#101110] px-2 py-1 text-[10px] text-[#F4F0E8]"
                          >
                            <option value="">General Gallery</option>
                            {colors.map((c) => (
                              <option key={c.name} value={c.name}>
                                Colour: {c.name}
                              </option>
                            ))}
                          </select>
                        )}
                        <p className="text-[9px] tabular-nums text-[#A8AAA3]">
                          {asset.width}×{asset.height} · List {formatBytes(asset.listingSizeBytes)} · Detail {formatBytes(asset.detailSizeBytes)}
                        </p>
                      </>
                    ) : (
                      <p className="truncate text-[9px] text-[#A8AAA3]" title={url}>
                        Linked asset: {url}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-1 border-t border-[#343832] pt-2">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => reorderImages(idx, idx - 1)}
                          className="border border-[#343832] p-1 text-[#A8AAA3] hover:border-[#B49A6A] hover:text-[#F4F0E8] disabled:opacity-30"
                          title="Move left"
                        >
                          <ArrowLeft className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === images.length - 1}
                          onClick={() => reorderImages(idx, idx + 1)}
                          className="border border-[#343832] p-1 text-[#A8AAA3] hover:border-[#B49A6A] hover:text-[#F4F0E8] disabled:opacity-30"
                          title="Move right"
                        >
                          <ArrowRight className="h-3 w-3" />
                        </button>
                        {!isPrimary && (
                          <button
                            type="button"
                            onClick={() => setPrimary(idx)}
                            className="border border-[#343832] px-1.5 py-1 text-[9px] uppercase text-[#B49A6A] hover:border-[#B49A6A]"
                            title="Set as primary image"
                          >
                            Primary
                          </button>
                        )}
                      </div>
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setReplaceIdx(idx);
                            replaceInputRef.current?.click();
                          }}
                          className="border border-[#343832] p-1 text-[#A8AAA3] hover:border-[#B49A6A] hover:text-[#F4F0E8]"
                          title="Replace image"
                        >
                          <RefreshCw className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteImage(idx)}
                          className="border border-[#343832] p-1 text-[#A8AAA3] hover:border-red-500/60 hover:text-red-400"
                          title="Delete image"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Optional Direct HTTPS URL fallback */}
      <div className="flex gap-2 border-t border-[#343832] pt-3">
        <input
          value={manualUrl}
          onChange={(e) => setManualUrl(e.target.value)}
          placeholder="Optional: add existing HTTPS image URL..."
          className="flex-1 border border-[#343832] bg-[#181A18] px-2.5 py-1.5 text-[11px] text-[#F4F0E8]"
        />
        <button
          type="button"
          onClick={handleAddManualUrl}
          className="border border-[#343832] bg-[#202320] px-3 py-1.5 text-[10px] uppercase tracking-[0.14em] text-[#F4F0E8] hover:border-[#B49A6A]"
        >
          Add URL
        </button>
      </div>
    </div>
  );
};
