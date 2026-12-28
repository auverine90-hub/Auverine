import React, { useEffect, useState } from 'react';
import { Copy, Edit3, Plus, Search, Trash2, X } from 'lucide-react';
import { ALL_CATEGORY_OPTIONS } from '../../data/catalog';
import { formatInr, staffFetch } from './api';
import { ProductMediaManager } from './ProductMediaManager';
import type { Product, ProductCategory, ProductDepartment, StockHistoryEntry } from '../../types/store';

interface AdminProductsProps {
  token: string | null;
  canEdit?: boolean;
  canDelete?: boolean;
  canAdjustInventory?: boolean;
  onChanged?: () => void;
}

export const AdminProducts: React.FC<AdminProductsProps> = ({
  token,
  canEdit = true,
  canDelete = true,
  canAdjustInventory = true,
  onChanged,
}) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [stockHistory, setStockHistory] = useState<StockHistoryEntry[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft' | 'archived'>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [subTab, setSubTab] = useState<'catalog' | 'history'>('catalog');
  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [stockModal, setStockModal] = useState<Product | null>(null);
  const [stockDelta, setStockDelta] = useState(5);
  const [stockSize, setStockSize] = useState('');
  const [stockReason, setStockReason] = useState('Restock shipment received');
  const [newColorName, setNewColorName] = useState('');
  const [newColorHex, setNewColorHex] = useState('#183F32');
  const [message, setMessage] = useState('');

  const load = async () => {
    const res = await staffFetch('/api/manage/products', {}, token);
    if (res.ok) {
      const data = await res.json();
      setProducts(data.products || []);
      setStockHistory(data.stockHistory || []);
    }
  };

  useEffect(() => {
    void load();
  }, [token]);

  const filtered = products.filter((p) => {
    if (statusFilter !== 'all' && (p.status || 'published') !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${p.id} ${p.sku || ''} ${p.name} ${p.categoryLabel} ${p.department}`.toLowerCase().includes(q);
  });

  const openCreate = () => {
    setIsNew(true);
    setEditing({
      name: '',
      subtitle: '',
      department: 'unisex',
      category: 'shirts',
      price: 3490,
      originalPrice: undefined,
      costPrice: undefined,
      description: '',
      fabric: '100% Natural Flax Linen',
      fitNote: 'True to size.',
      sizes: ['XS', 'S', 'M', 'L', 'XL'],
      colors: [{ name: 'Deep Forest', hex: '#183F32' }],
      images: ['/src/assets/images/auverine_mens_linen_shirt_1798433339241.jpg'],
      status: 'published',
      lowStockThreshold: 10,
      isNewArrival: true,
      isBestSeller: false,
      isTrending: false,
      isEssential: false,
    });
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setMessage('');
    const url = isNew ? '/api/manage/products' : `/api/manage/products/${editing.id}`;
    const method = isNew ? 'POST' : 'PATCH';
    const res = await staffFetch(url, { method, body: JSON.stringify(editing) }, token);
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error || 'Could not save product.');
      return;
    }
    setEditing(null);
    setMessage(isNew ? `Created ${data.product.name} (${data.product.sku})` : `Updated ${data.product.name}`);
    await load();
    onChanged?.();
  };

  const handleBulk = async (action: string) => {
    if (selectedIds.length === 0) return;
    const res = await staffFetch('/api/manage/products/bulk', {
      method: 'POST',
      body: JSON.stringify({ ids: selectedIds, action }),
    }, token);
    if (res.ok) {
      setSelectedIds([]);
      setMessage(`Applied "${action}" to ${selectedIds.length} products.`);
      await load();
      onChanged?.();
    }
  };

  const handleDuplicate = async (id: string) => {
    const res = await staffFetch(`/api/manage/products/${id}/duplicate`, { method: 'POST' }, token);
    if (res.ok) {
      setMessage('Product duplicated as draft.');
      await load();
    }
  };

  const handleDelete = async (id: string) => {
    const res = await staffFetch(`/api/admin/products/${id}`, { method: 'DELETE' }, token);
    if (res.ok) {
      setMessage(`Deleted product ${id}.`);
      await load();
      onChanged?.();
    }
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockModal) return;
    const res = await staffFetch('/api/manage/inventory/adjust', {
      method: 'POST',
      body: JSON.stringify({
        productId: stockModal.id,
        change: stockDelta,
        size: stockSize || undefined,
        reason: stockReason,
      }),
    }, token);
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error || 'Stock adjustment failed.');
      return;
    }
    setStockModal(null);
    setMessage(`Inventory updated for ${stockModal.sku}.`);
    await load();
    onChanged?.();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl text-[#F4F0E8]">Products &amp; Inventory</h2>
          <p className="text-xs text-[#A8AAA3]">Search by Product ID, SKU, or title. Manage variants, pricing, publish states, and stock history.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab(subTab === 'catalog' ? 'history' : 'catalog')}
            className="border border-[#343832] bg-[#181A18] px-4 py-2 text-[11px] uppercase tracking-[0.16em] text-[#A8AAA3] hover:text-[#F4F0E8]"
          >
            {subTab === 'catalog' ? `Stock History (${stockHistory.length})` : 'Back to Catalog'}
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 border border-[#B49A6A] bg-[#183F32] px-4 py-2 text-[11px] font-medium uppercase tracking-[0.16em] text-[#F4F0E8] hover:bg-[#B49A6A] hover:text-[#101110]"
            >
              <Plus className="h-3.5 w-3.5" /> Add Product
            </button>
          )}
        </div>
      </div>

      {message && <p className="border border-[#B49A6A]/40 bg-[#183F32]/25 px-3.5 py-2 text-xs text-[#F4F0E8]">{message}</p>}

      {subTab === 'catalog' ? (
        <>
          {/* Search + Filters + Bulk Actions */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A8AAA3]" />
              <input
                placeholder="Search Product ID (auv-001), SKU, or name..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full border border-[#343832] bg-[#181A18] py-2 pl-9 pr-3 text-xs text-[#F4F0E8] focus:border-[#B49A6A] focus:outline-none"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="border border-[#343832] bg-[#181A18] px-3 py-2 text-xs text-[#F4F0E8]"
            >
              <option value="all">All Statuses</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>
            {canEdit && selectedIds.length > 0 && (
              <div className="flex items-center gap-2 text-[11px]">
                <span className="text-[#B49A6A]">{selectedIds.length} selected:</span>
                {['publish', 'draft', 'archive', 'mark_bestseller'].map((act) => (
                  <button
                    key={act}
                    type="button"
                    onClick={() => handleBulk(act)}
                    className="border border-[#343832] bg-[#202320] px-2.5 py-1 text-[#F4F0E8] hover:border-[#B49A6A]"
                  >
                    {act.replace('_', ' ')}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="overflow-x-auto border border-[#343832] bg-[#181A18]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#343832] bg-[#202320] text-[10px] uppercase tracking-[0.16em] text-[#A8AAA3]">
                <tr>
                  {canEdit && <th className="p-3 w-8"><input type="checkbox" checked={selectedIds.length === filtered.length && filtered.length > 0} onChange={(e) => setSelectedIds(e.target.checked ? filtered.map((p) => p.id) : [])} /></th>}
                  <th className="p-3">Product</th>
                  <th className="p-3">SKU / ID</th>
                  <th className="p-3">Dept / Category</th>
                  <th className="p-3 text-right">Price</th>
                  <th className="p-3 text-right">Stock</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#343832]/70">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-[#202320]/60">
                    {canEdit && (
                      <td className="p-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(p.id)}
                          onChange={(e) => setSelectedIds((prev) => e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id))}
                        />
                      </td>
                    )}
                    <td className="p-3">
                      <div className="flex items-center gap-3">
                        <div className="h-11 w-9 shrink-0 overflow-hidden border border-[#343832] bg-[#101110]">
                          {(() => {
                            const firstUrl = p.images[0];
                            const firstAsset = firstUrl
                              ? p.imageAssets?.find(
                                  (a) => a.detailUrl === firstUrl || a.listingUrl === firstUrl || a.originalUrl === firstUrl
                                )
                              : undefined;
                            const thumbSrc = firstAsset?.listingUrl || firstUrl;
                            return thumbSrc ? (
                              <img
                                src={thumbSrc}
                                alt={firstAsset?.altText || ''}
                                className="h-full w-full object-cover object-top"
                              />
                            ) : null;
                          })()}
                        </div>
                        <div>
                          <p className="font-medium text-[#F4F0E8]">{p.name}</p>
                          <p className="text-[10px] text-[#A8AAA3]">{p.sizes.join(', ')}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-3 font-mono text-[11px] text-[#B49A6A]">{p.sku || p.id}</td>
                    <td className="p-3 capitalize text-[#A8AAA3]">{p.department} · {p.categoryLabel}</td>
                    <td className="p-3 text-right tabular-nums text-[#F4F0E8]">{formatInr(p.price)}</td>
                    <td className="p-3 text-right tabular-nums">
                      <span className={p.stockQty === 0 ? 'text-red-400' : (p.stockQty ?? 0) <= (p.lowStockThreshold ?? 10) ? 'text-amber-400' : 'text-emerald-400'}>
                        {p.stockQty ?? '—'}
                      </span>
                    </td>
                    <td className="p-3 uppercase text-[10px] tracking-[0.12em] text-[#A8AAA3]">{p.status || 'published'}</td>
                    <td className="p-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {canAdjustInventory && (
                          <button type="button" onClick={() => { setStockModal(p); setStockSize(p.sizes[0] || ''); }} className="border border-[#343832] px-2 py-1 text-[10px] text-[#B49A6A] hover:border-[#B49A6A]">Stock</button>
                        )}
                        {canEdit && (
                          <>
                            <button type="button" onClick={() => { setIsNew(false); setEditing(structuredClone(p)); }} className="p-1.5 text-[#A8AAA3] hover:text-[#F4F0E8]" title="Edit"><Edit3 className="h-3.5 w-3.5" /></button>
                            <button type="button" onClick={() => handleDuplicate(p.id)} className="p-1.5 text-[#A8AAA3] hover:text-[#F4F0E8]" title="Duplicate"><Copy className="h-3.5 w-3.5" /></button>
                          </>
                        )}
                        {canDelete && (
                          <button type="button" onClick={() => handleDelete(p.id)} className="p-1.5 text-[#A8AAA3] hover:text-red-400" title="Delete"><Trash2 className="h-3.5 w-3.5" /></button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="overflow-x-auto border border-[#343832] bg-[#181A18]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#343832] bg-[#202320] text-[10px] uppercase tracking-[0.16em] text-[#A8AAA3]">
              <tr>
                <th className="p-3">Time</th>
                <th className="p-3">SKU</th>
                <th className="p-3">Product</th>
                <th className="p-3">Size</th>
                <th className="p-3 text-right">Change</th>
                <th className="p-3 text-right">New Qty</th>
                <th className="p-3">Reason</th>
                <th className="p-3">Actor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#343832]/70">
              {stockHistory.length === 0 ? (
                <tr><td colSpan={8} className="p-8 text-center text-[#A8AAA3]">No stock movements recorded yet.</td></tr>
              ) : (
                stockHistory.map((h) => (
                  <tr key={h.id}>
                    <td className="p-3 tabular-nums text-[#A8AAA3]">{new Date(h.createdAt).toLocaleString('en-IN')}</td>
                    <td className="p-3 font-mono text-[#B49A6A]">{h.sku}</td>
                    <td className="p-3 text-[#F4F0E8]">{h.productName}</td>
                    <td className="p-3 text-[#A8AAA3]">{h.size || 'All'}</td>
                    <td className={`p-3 text-right tabular-nums ${h.change > 0 ? 'text-emerald-400' : 'text-red-400'}`}>{h.change > 0 ? `+${h.change}` : h.change}</td>
                    <td className="p-3 text-right tabular-nums text-[#F4F0E8]">{h.newQty}</td>
                    <td className="p-3 text-[#A8AAA3]">{h.reason}</td>
                    <td className="p-3 text-[#A8AAA3]">{h.actor}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Product Editor Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/80" onClick={() => setEditing(null)} />
          <form onSubmit={handleSaveProduct} className="relative z-10 max-h-[92vh] w-full max-w-4xl overflow-y-auto border border-[#343832] bg-[#181A18] p-5 sm:p-6 auv-scroll space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[#343832] pb-3">
              <h3 className="font-display text-2xl text-[#F4F0E8]">{isNew ? 'Add New Product' : `Edit ${editing.name}`}</h3>
              <button type="button" onClick={() => setEditing(null)} className="text-[#A8AAA3] hover:text-[#F4F0E8]"><X className="h-5 w-5" /></button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input required placeholder="Product Title" value={editing.name || ''} onChange={(e) => setEditing((p) => ({ ...p, name: e.target.value }))} className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
              <input placeholder="SKU (auto if blank)" value={editing.sku || ''} onChange={(e) => setEditing((p) => ({ ...p, sku: e.target.value }))} className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8] font-mono" />
              <input placeholder="Subtitle" value={editing.subtitle || ''} onChange={(e) => setEditing((p) => ({ ...p, subtitle: e.target.value }))} className="sm:col-span-2 border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
              <select value={editing.department || 'unisex'} onChange={(e) => setEditing((p) => ({ ...p, department: e.target.value as ProductDepartment }))} className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]">
                <option value="men">Men</option>
                <option value="women">Women</option>
                <option value="unisex">Unisex</option>
              </select>
              <select value={editing.category || 'shirts'} onChange={(e) => setEditing((p) => ({ ...p, category: e.target.value as ProductCategory }))} className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]">
                {ALL_CATEGORY_OPTIONS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
              <input required type="number" placeholder="Price (INR)" value={editing.price ?? ''} onChange={(e) => setEditing((p) => ({ ...p, price: Number(e.target.value) }))} className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
              <input type="number" placeholder="Regular / Strike Price" value={editing.originalPrice ?? ''} onChange={(e) => setEditing((p) => ({ ...p, originalPrice: e.target.value ? Number(e.target.value) : undefined }))} className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
              <input type="number" placeholder="Cost Price (for margin reports)" value={editing.costPrice ?? ''} onChange={(e) => setEditing((p) => ({ ...p, costPrice: e.target.value ? Number(e.target.value) : undefined }))} className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
              <select value={editing.status || 'published'} onChange={(e) => setEditing((p) => ({ ...p, status: e.target.value as Product['status'] }))} className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]">
                <option value="published">Published</option>
                <option value="draft">Draft</option>
                <option value="archived">Archived</option>
              </select>
            </div>
            <textarea rows={3} placeholder="Product description" value={editing.description || ''} onChange={(e) => setEditing((p) => ({ ...p, description: e.target.value }))} className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
            <input placeholder="Fabric details" value={editing.fabric || ''} onChange={(e) => setEditing((p) => ({ ...p, fabric: e.target.value }))} className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />

            {/* Product Colours Editor (links directly to per-colour images below) */}
            <div className="space-y-2 border border-[#343832] bg-[#101110]/60 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#B49A6A]">Available Colours</p>
              <div className="flex flex-wrap gap-2">
                {(editing.colors || []).map((c, idx) => (
                  <span key={`${c.name}-${idx}`} className="inline-flex items-center gap-1.5 border border-[#343832] bg-[#181A18] px-2.5 py-1 text-[11px] text-[#F4F0E8]">
                    <span className="h-2.5 w-2.5 rounded-full border border-white/25" style={{ backgroundColor: c.hex }} />
                    {c.name}
                    {(editing.colors || []).length > 1 && (
                      <button
                        type="button"
                        onClick={() => setEditing((p) => (p ? { ...p, colors: (p.colors || []).filter((_, i) => i !== idx) } : p))}
                        className="text-[#A8AAA3] hover:text-red-400"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  value={newColorName}
                  onChange={(e) => setNewColorName(e.target.value)}
                  placeholder="Add colour (e.g. Obsidian Black)"
                  className="flex-1 min-w-[160px] border border-[#343832] bg-[#181A18] px-2.5 py-1.5 text-[11px] text-[#F4F0E8]"
                />
                <input
                  type="color"
                  value={newColorHex}
                  onChange={(e) => setNewColorHex(e.target.value)}
                  className="h-8 w-10 cursor-pointer border border-[#343832] bg-[#181A18]"
                  aria-label="Colour swatch hex"
                />
                <button
                  type="button"
                  onClick={() => {
                    const clean = newColorName.trim();
                    if (!clean) return;
                    setEditing((p) => {
                      if (!p) return p;
                      const list = p.colors || [];
                      if (list.some((c) => c.name.toLowerCase() === clean.toLowerCase())) return p;
                      return { ...p, colors: [...list, { name: clean, hex: newColorHex }] };
                    });
                    setNewColorName('');
                  }}
                  className="border border-[#343832] bg-[#202320] px-3 py-1.5 text-[10px] uppercase tracking-[0.14em] text-[#F4F0E8] hover:border-[#B49A6A]"
                >
                  Add Colour
                </button>
              </div>
            </div>

            {/* Full Drag-and-Drop Image Upload & Variant Gallery Manager */}
            <ProductMediaManager
              token={token}
              productId={isNew ? undefined : editing.id}
              images={editing.images || []}
              imageAssets={editing.imageAssets || []}
              colors={editing.colors || []}
              onChange={({ images: nextImages, imageAssets: nextAssets }) =>
                setEditing((p) => (p ? { ...p, images: nextImages, imageAssets: nextAssets } : p))
              }
            />

            <input placeholder="Product Video URL (optional HTTPS)" value={editing.videoUrl || ''} onChange={(e) => setEditing((p) => ({ ...p, videoUrl: e.target.value }))} className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
            <input placeholder="Sizes (comma-separated: XS, S, M, L, XL)" value={(editing.sizes || []).join(', ')} onChange={(e) => setEditing((p) => ({ ...p, sizes: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) }))} className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
            <div className="flex flex-wrap gap-4 pt-1">
              {[
                { key: 'isNewArrival', label: 'New Arrival' },
                { key: 'isBestSeller', label: 'Best Seller' },
                { key: 'isTrending', label: 'Trending' },
                { key: 'isEssential', label: 'Curated Essential' },
              ].map((flag) => (
                <label key={flag.key} className="inline-flex items-center gap-2 text-[#F4F0E8]">
                  <input type="checkbox" checked={Boolean(editing[flag.key as keyof Product])} onChange={(e) => setEditing((p) => ({ ...p, [flag.key]: e.target.checked }))} className="accent-[#183F32]" />
                  {flag.label}
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2 border-t border-[#343832] pt-4">
              <button type="button" onClick={() => setEditing(null)} className="border border-[#343832] px-4 py-2 text-[#A8AAA3]">Cancel</button>
              <button type="submit" className="border border-[#B49A6A] bg-[#183F32] px-5 py-2 text-[#F4F0E8] hover:bg-[#B49A6A] hover:text-[#101110]">Save Product</button>
            </div>
          </form>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {stockModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/80" onClick={() => setStockModal(null)} />
          <form onSubmit={handleAdjustStock} className="relative z-10 w-full max-w-md border border-[#343832] bg-[#181A18] p-6 space-y-4 text-xs">
            <h3 className="font-display text-2xl text-[#F4F0E8]">Adjust Stock · {stockModal.name}</h3>
            <p className="text-[#A8AAA3]">Current total: <strong className="text-[#F4F0E8] tabular-nums">{stockModal.stockQty ?? 0}</strong></p>
            <select value={stockSize} onChange={(e) => setStockSize(e.target.value)} className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]">
              <option value="">All / Total Stock</option>
              {stockModal.sizes.map((s) => (
                <option key={s} value={s}>Size {s} (current: {stockModal.sizeStock?.[s] ?? 0})</option>
              ))}
            </select>
            <input type="number" required value={stockDelta} onChange={(e) => setStockDelta(Number(e.target.value))} placeholder="Quantity delta (e.g. 10 or -2)" className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
            <input required value={stockReason} onChange={(e) => setStockReason(e.target.value)} placeholder="Reason for stock change" className="w-full border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setStockModal(null)} className="border border-[#343832] px-4 py-2 text-[#A8AAA3]">Cancel</button>
              <button type="submit" className="border border-[#B49A6A] bg-[#183F32] px-5 py-2 text-[#F4F0E8]">Apply Adjustment</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
