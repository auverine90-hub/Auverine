import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  Palette,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Tag,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { AdminCoupons } from './AdminCoupons';
import { AdminCustomers } from './AdminCustomers';
import { AdminCustomization } from './AdminCustomization';
import { AdminEmployees } from './AdminEmployees';
import { AdminFinance } from './AdminFinance';
import { AdminOrders } from './AdminOrders';
import { AdminOverview } from './AdminOverview';
import { AdminProducts } from './AdminProducts';
import { AdminSettings } from './AdminSettings';
import { AdminSupport } from './AdminSupport';
import { staffFetch } from './api';

type AdminTab =
  | 'overview'
  | 'products'
  | 'orders'
  | 'customers'
  | 'coupons'
  | 'customization'
  | 'employees'
  | 'finance'
  | 'support'
  | 'settings';

interface AdminPanelProps {
  onExit: () => void;
  onStoreStateUpdated: () => void;
}

const NAV_ITEMS: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'products', label: 'Products & Stock', icon: Package },
  { id: 'orders', label: 'Orders & PDF', icon: ShoppingBag },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'coupons', label: 'Coupons', icon: Tag },
  { id: 'customization', label: 'Website CMS', icon: Palette },
  { id: 'employees', label: 'Employees & Tasks', icon: UserCog },
  { id: 'finance', label: 'Finance & Reports', icon: BarChart3 },
  { id: 'support', label: 'Support & Reviews', icon: MessageSquare },
  { id: 'settings', label: 'Settings & Audit', icon: Settings },
];

export const AdminPanel: React.FC<AdminPanelProps> = ({ onExit, onStoreStateUpdated }) => {
  const [checking, setChecking] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [adminId, setAdminId] = useState<string | null>(null);
  const [formId, setFormId] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    Promise.all([
      staffFetch('/api/admin/status').then((r) => (r.ok ? r.json() : { configured: true })),
      staffFetch('/api/admin/me').then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([status, me]) => {
        setConfigured(Boolean(status.configured));
        if (me?.admin?.actorId) {
          setAdminId(me.admin.actorId);
        }
      })
      .finally(() => setChecking(false));
  }, []);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setSubmitting(true);
    try {
      const endpoint = configured ? '/api/admin/login' : '/api/admin/setup';
      const res = await staffFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({ adminId: formId.trim(), password: formPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === 'SETUP_REQUIRED') setConfigured(false);
        setAuthError(data.error || 'Authentication failed.');
        return;
      }
      setToken(data.token || null);
      setAdminId(data.admin?.actorId || formId.trim());
      setFormPassword('');
      setConfigured(true);
    } catch {
      setAuthError('Unable to reach control center server.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await staffFetch('/api/admin/logout', { method: 'POST' }, token).catch(() => {});
    setToken(null);
    setAdminId(null);
  };

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#101110] text-xs uppercase tracking-[0.25em] text-[#B49A6A]">
        Verifying Control Center Session...
      </div>
    );
  }

  if (!adminId) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#101110] px-5 py-12 text-[#F4F0E8]">
        <div className="w-full max-w-md border border-[#343832] bg-[#181A18] p-8 sm:p-10">
          <div className="flex items-center gap-2 text-[#B49A6A]">
            <ShieldCheck className="h-5 w-5" strokeWidth={1.5} />
            <span className="text-[10px] font-semibold uppercase tracking-[0.28em]">Super Admin Access</span>
          </div>
          <h1 className="mt-3 font-display text-3xl font-normal tracking-[0.06em]">
            AUVERINE Control Center
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#A8AAA3]">
            {configured
              ? 'Restricted server-authenticated console. Failed attempts trigger automatic temporary lockout.'
              : 'First-run setup: claim your Super Admin ID and strong password (10+ characters). This form locks permanently once configured.'}
          </p>

          <form onSubmit={handleAuth} className="mt-6 space-y-4 text-xs">
            <div>
              <label className="mb-1 block text-[10px] uppercase tracking-[0.18em] text-[#A8AAA3]">Admin ID</label>
              <input
                required
                autoComplete="username"
                value={formId}
                onChange={(e) => setFormId(e.target.value)}
                className="w-full border border-[#343832] bg-[#101110] px-3.5 py-2.5 text-sm text-[#F4F0E8] focus:border-[#B49A6A] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] uppercase tracking-[0.18em] text-[#A8AAA3]">Password</label>
              <input
                required
                type="password"
                minLength={configured ? 1 : 10}
                autoComplete={configured ? 'current-password' : 'new-password'}
                value={formPassword}
                onChange={(e) => setFormPassword(e.target.value)}
                className="w-full border border-[#343832] bg-[#101110] px-3.5 py-2.5 text-sm text-[#F4F0E8] focus:border-[#B49A6A] focus:outline-none"
              />
            </div>
            {authError && <p className="text-red-400">{authError}</p>}
            <button
              type="submit"
              disabled={submitting}
              className="w-full border border-[#B49A6A] bg-[#183F32] py-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#F4F0E8] hover:bg-[#B49A6A] hover:text-[#101110] disabled:opacity-50"
            >
              {submitting ? 'Verifying...' : configured ? 'Authenticate' : 'Initialize Super Admin'}
            </button>
          </form>

          <button type="button" onClick={onExit} className="mt-6 block w-full text-center text-[11px] text-[#A8AAA3] hover:text-[#B49A6A]">
            Return to Storefront
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#101110] text-[#F4F0E8]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#343832] bg-[#181A18] lg:flex">
        <div className="border-b border-[#343832] px-6 py-5">
          <p className="font-display text-2xl tracking-[0.28em]">AUVERINE</p>
          <p className="mt-1 text-[10px] uppercase tracking-[0.22em] text-[#B49A6A]">Super Admin Console</p>
        </div>
        <nav className="flex-1 space-y-1 p-3 overflow-y-auto auv-scroll">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-3 px-3.5 py-2.5 text-left text-xs transition-colors ${
                  active
                    ? 'border border-[#B49A6A]/40 bg-[#183F32]/60 text-[#F4F0E8]'
                    : 'border border-transparent text-[#A8AAA3] hover:bg-[#202320] hover:text-[#F4F0E8]'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#B49A6A]' : ''}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
        <div className="border-t border-[#343832] p-4 space-y-2 text-xs">
          <p className="text-[10px] uppercase tracking-[0.16em] text-[#A8AAA3]">Signed in as <strong className="text-[#B49A6A]">{adminId}</strong></p>
          <button type="button" onClick={onExit} className="w-full border border-[#343832] py-2 text-[#A8AAA3] hover:text-[#F4F0E8]">View Storefront</button>
          <button type="button" onClick={handleLogout} className="flex w-full items-center justify-center gap-1.5 border border-[#343832] py-2 text-red-400 hover:border-red-400/50">
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="fixed inset-0 bg-black/75" onClick={() => setSidebarOpen(false)} />
          <aside className="fixed inset-y-0 left-0 flex w-64 flex-col border-r border-[#343832] bg-[#181A18] p-4">
            <div className="flex items-center justify-between border-b border-[#343832] pb-4 mb-3">
              <span className="font-display text-xl tracking-[0.24em]">AUVERINE</span>
              <button type="button" onClick={() => setSidebarOpen(false)}><X className="h-5 w-5" /></button>
            </div>
            <div className="flex-1 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { setActiveTab(item.id); setSidebarOpen(false); }}
                    className={`flex w-full items-center gap-3 px-3 py-2.5 text-xs ${activeTab === item.id ? 'bg-[#183F32] text-[#F4F0E8]' : 'text-[#A8AAA3]'}`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
            </div>
            <button type="button" onClick={handleLogout} className="mt-4 border border-[#343832] py-2 text-xs text-red-400">Sign Out</button>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-[#343832] bg-[#181A18] px-5 sm:px-8">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setSidebarOpen(true)} className="lg:hidden text-[#F4F0E8]">
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#A8AAA3]">
              Control Center <span className="mx-1.5 text-[#343832]">/</span>{' '}
              <span className="text-[#B49A6A]">{NAV_ITEMS.find((n) => n.id === activeTab)?.label}</span>
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <button type="button" onClick={onExit} className="hidden sm:inline border border-[#343832] px-3 py-1.5 text-[10px] uppercase tracking-[0.16em] text-[#A8AAA3] hover:text-[#F4F0E8]">
              Open Storefront
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-5 sm:p-8 auv-scroll">
          {activeTab === 'overview' && <AdminOverview token={token} onNavigateTab={(t) => setActiveTab(t as AdminTab)} />}
          {activeTab === 'products' && <AdminProducts token={token} onChanged={onStoreStateUpdated} />}
          {activeTab === 'orders' && <AdminOrders token={token} />}
          {activeTab === 'customers' && <AdminCustomers token={token} />}
          {activeTab === 'coupons' && <AdminCoupons token={token} />}
          {activeTab === 'customization' && <AdminCustomization token={token} onPublished={onStoreStateUpdated} />}
          {activeTab === 'employees' && <AdminEmployees token={token} />}
          {activeTab === 'finance' && <AdminFinance token={token} />}
          {activeTab === 'support' && <AdminSupport token={token} isAdmin />}
          {activeTab === 'settings' && <AdminSettings token={token} onSaved={onStoreStateUpdated} />}
        </main>
      </div>
    </div>
  );
};
