import React, { useEffect, useState } from 'react';
import {
  Bell,
  Briefcase,
  CheckCircle2,
  ClipboardList,
  LogOut,
  MessageSquare,
  Package,
  Palette,
  ShoppingBag,
  Tag,
  Users,
} from 'lucide-react';
import { AdminCoupons } from './admin/AdminCoupons';
import { AdminCustomers } from './admin/AdminCustomers';
import { AdminCustomization } from './admin/AdminCustomization';
import { AdminOrders } from './admin/AdminOrders';
import { AdminProducts } from './admin/AdminProducts';
import { AdminSupport } from './admin/AdminSupport';
import { staffFetch } from './admin/api';
import type { AuditLogEntry, EmployeeProfile, EmployeeTask, StoreNotification } from '../types/store';

type TeamTab = 'home' | 'orders' | 'products' | 'customers' | 'coupons' | 'customization' | 'support';

interface TeamPortalProps {
  onExit: () => void;
  onStoreStateUpdated: () => void;
}

export const TeamPortal: React.FC<TeamPortalProps> = ({ onExit, onStoreStateUpdated }) => {
  const [checking, setChecking] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [employee, setEmployee] = useState<EmployeeProfile | null>(null);
  const [tasks, setTasks] = useState<EmployeeTask[]>([]);
  const [notifications, setNotifications] = useState<StoreNotification[]>([]);
  const [activity, setActivity] = useState<AuditLogEntry[]>([]);
  const [activeTab, setActiveTab] = useState<TeamTab>('home');

  const [empIdInput, setEmpIdInput] = useState('');
  const [pwInput, setPwInput] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadMe = async (tok?: string | null) => {
    const res = await staffFetch('/api/team/me', {}, tok ?? token);
    if (res.ok) {
      const d = await res.json();
      setEmployee(d.employee);
      setTasks(d.tasks || []);
      setNotifications(d.notifications || []);
      setActivity(d.recentActivity || []);
    } else {
      setEmployee(null);
    }
  };

  useEffect(() => {
    void loadMe(null).finally(() => setChecking(false));
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await staffFetch('/api/team/login', {
        method: 'POST',
        body: JSON.stringify({ employeeId: empIdInput.trim().toUpperCase(), password: pwInput }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'Invalid credentials.');
        return;
      }
      setToken(d.token || null);
      setPwInput('');
      await loadMe(d.token);
    } catch {
      setError('Unable to reach team portal server.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await staffFetch('/api/team/logout', { method: 'POST' }, token).catch(() => {});
    setToken(null);
    setEmployee(null);
  };

  const handleUpdateTask = async (taskId: string, status: EmployeeTask['status']) => {
    const res = await staffFetch(`/api/team/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }, token);
    if (res.ok) await loadMe();
  };

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#101110] text-xs uppercase tracking-[0.25em] text-[#B49A6A]">
        Verifying Team Session...
      </div>
    );
  }

  if (!employee) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#101110] px-5 py-12 text-[#F4F0E8]">
        <div className="w-full max-w-md border border-[#343832] bg-[#181A18] p-8 sm:p-10">
          <div className="flex items-center gap-2 text-[#B49A6A]">
            <Briefcase className="h-5 w-5" strokeWidth={1.5} />
            <span className="text-[10px] font-semibold uppercase tracking-[0.28em]">Staff Workspace</span>
          </div>
          <h1 className="mt-3 font-display text-3xl font-normal">AUVERINE Team Portal</h1>
          <p className="mt-2 text-xs text-[#A8AAA3]">
            Sign in with your administrator-issued Employee ID and password. No public registration is permitted.
          </p>

          <form onSubmit={handleLogin} className="mt-6 space-y-4 text-xs">
            <div>
              <label className="mb-1 block text-[10px] uppercase tracking-[0.18em] text-[#A8AAA3]">Employee ID</label>
              <input
                required
                placeholder="EMP-001"
                value={empIdInput}
                onChange={(e) => setEmpIdInput(e.target.value.toUpperCase())}
                className="w-full border border-[#343832] bg-[#101110] px-3.5 py-2.5 font-mono text-sm text-[#F4F0E8] focus:border-[#B49A6A] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] uppercase tracking-[0.18em] text-[#A8AAA3]">Password</label>
              <input
                required
                type="password"
                value={pwInput}
                onChange={(e) => setPwInput(e.target.value)}
                className="w-full border border-[#343832] bg-[#101110] px-3.5 py-2.5 text-sm text-[#F4F0E8] focus:border-[#B49A6A] focus:outline-none"
              />
            </div>
            {error && <p className="text-red-400">{error}</p>}
            <button
              type="submit"
              disabled={submitting}
              className="w-full border border-[#B49A6A] bg-[#183F32] py-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#F4F0E8] hover:bg-[#B49A6A] hover:text-[#101110] disabled:opacity-50"
            >
              {submitting ? 'Signing In...' : 'Enter Workspace'}
            </button>
          </form>

          <button type="button" onClick={onExit} className="mt-6 block w-full text-center text-[11px] text-[#A8AAA3] hover:text-[#B49A6A]">
            Return to Storefront
          </button>
        </div>
      </div>
    );
  }

  const perms = new Set(employee.permissions);
  const navItems: Array<{ id: TeamTab; label: string; icon: React.ComponentType<{ className?: string }>; allowed: boolean }> = (
    [
      { id: 'home', label: 'My Workspace', icon: ClipboardList, allowed: true },
      { id: 'orders', label: 'Orders', icon: ShoppingBag, allowed: perms.has('orders.view') },
      { id: 'products', label: 'Products & Stock', icon: Package, allowed: perms.has('products.view') || perms.has('inventory.view') },
      { id: 'customers', label: 'Customers', icon: Users, allowed: perms.has('customers.view') },
      { id: 'coupons', label: 'Coupons', icon: Tag, allowed: perms.has('coupons.manage') },
      { id: 'customization', label: 'Site Content', icon: Palette, allowed: perms.has('cms.manage') },
      { id: 'support', label: 'Support & Reviews', icon: MessageSquare, allowed: perms.has('support.manage') || perms.has('reviews.manage') },
    ] satisfies Array<{ id: TeamTab; label: string; icon: React.ComponentType<{ className?: string }>; allowed: boolean }>
  ).filter((n) => n.allowed);

  const pendingCount = tasks.filter((t) => t.status !== 'completed').length;
  const completedCount = tasks.filter((t) => t.status === 'completed').length;

  return (
    <div className="flex min-h-screen bg-[#101110] text-[#F4F0E8]">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#343832] bg-[#181A18] md:flex">
        <div className="border-b border-[#343832] px-6 py-5">
          <p className="font-display text-2xl tracking-[0.26em]">AUVERINE</p>
          <p className="mt-1 text-[10px] uppercase tracking-[0.2em] text-[#B49A6A]">{employee.roleLabel}</p>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-3 px-3.5 py-2.5 text-left text-xs ${
                  activeTab === item.id ? 'border border-[#B49A6A]/40 bg-[#183F32]/60 text-[#F4F0E8]' : 'border border-transparent text-[#A8AAA3] hover:bg-[#202320]'
                }`}
              >
                <Icon className="h-4 w-4 text-[#B49A6A]" />
                {item.label}
              </button>
            );
          })}
        </nav>
        <div className="border-t border-[#343832] p-4 space-y-2 text-xs">
          <p className="font-mono text-[#B49A6A]">{employee.employeeId}</p>
          <p className="text-[#A8AAA3] truncate">{employee.fullName}</p>
          <button type="button" onClick={handleLogout} className="flex w-full items-center justify-center gap-1.5 border border-[#343832] py-2 text-red-400">
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-[#343832] bg-[#181A18] px-6">
          <div>
            <p className="text-xs text-[#F4F0E8]"><strong>{employee.fullName}</strong> · <span className="font-mono text-[#B49A6A]">{employee.employeeId}</span></p>
            <p className="text-[10px] uppercase tracking-[0.16em] text-[#A8AAA3]">{employee.roleLabel}</p>
          </div>
          <button type="button" onClick={handleLogout} className="md:hidden text-xs text-red-400">Sign Out</button>
        </header>

        <main className="flex-1 overflow-y-auto p-6 auv-scroll">
          {activeTab === 'home' && (
            <div className="space-y-6 text-xs">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="border border-[#343832] bg-[#181A18] p-5">
                  <p className="text-[10px] uppercase tracking-[0.18em] text-[#A8AAA3]">Pending Tasks</p>
                  <p className="mt-2 text-3xl tabular-nums text-[#B49A6A]">{pendingCount}</p>
                </div>
                <div className="border border-[#343832] bg-[#181A18] p-5">
                  <p className="text-[10px] uppercase tracking-[0.18em] text-[#A8AAA3]">Completed Tasks</p>
                  <p className="mt-2 text-3xl tabular-nums text-emerald-400">{completedCount}</p>
                </div>
                <div className="border border-[#343832] bg-[#181A18] p-5">
                  <p className="text-[10px] uppercase tracking-[0.18em] text-[#A8AAA3]">Notifications</p>
                  <p className="mt-2 text-3xl tabular-nums text-[#F4F0E8]">{notifications.length}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                <div className="border border-[#343832] bg-[#181A18] p-5 space-y-3">
                  <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B49A6A]">My Assigned Tasks</h3>
                  {tasks.length === 0 ? <p className="text-[#A8AAA3]">No tasks assigned to you right now.</p> : tasks.map((t) => (
                    <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-[#343832]/60 pb-3">
                      <div>
                        <p className="font-medium text-[#F4F0E8]">{t.title}</p>
                        <p className="text-[#A8AAA3]">{t.description || 'No extra notes.'}{t.dueDate ? ` · Due ${t.dueDate}` : ''}</p>
                      </div>
                      <select value={t.status} onChange={(e) => handleUpdateTask(t.id, e.target.value as EmployeeTask['status'])} className="border border-[#343832] bg-[#101110] px-2.5 py-1.5 text-[#F4F0E8]">
                        <option value="pending">Pending</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                      </select>
                    </div>
                  ))}
                </div>

                <div className="border border-[#343832] bg-[#181A18] p-5 space-y-3">
                  <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B49A6A]">
                    <Bell className="h-3.5 w-3.5" /> Notifications &amp; Recent Activity
                  </h3>
                  {notifications.length === 0 && activity.length === 0 ? (
                    <p className="text-[#A8AAA3]">No recent updates.</p>
                  ) : (
                    <>
                      {notifications.slice(0, 5).map((n) => (
                        <div key={n.id} className="border-b border-[#343832]/60 pb-2">
                          <p className="text-[#F4F0E8]">{n.title}</p>
                          <p className="text-[#A8AAA3]">{n.message}</p>
                        </div>
                      ))}
                      {activity.slice(0, 5).map((a) => (
                        <div key={a.id} className="flex items-center gap-2 text-[11px] text-[#A8AAA3]">
                          <CheckCircle2 className="h-3 w-3 text-[#B49A6A]" />
                          <span>{a.details}</span>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'orders' && perms.has('orders.view') && (
            <AdminOrders token={token} canRefund={false} canDelete={false} showSerialSheet={false} />
          )}
          {activeTab === 'products' && (perms.has('products.view') || perms.has('inventory.view')) && (
            <AdminProducts
              token={token}
              canEdit={perms.has('products.edit')}
              canDelete={false}
              canAdjustInventory={perms.has('inventory.update')}
              onChanged={onStoreStateUpdated}
            />
          )}
          {activeTab === 'customers' && perms.has('customers.view') && (
            <AdminCustomers token={token} canManage={false} />
          )}
          {activeTab === 'coupons' && perms.has('coupons.manage') && (
            <AdminCoupons token={token} />
          )}
          {activeTab === 'customization' && perms.has('cms.manage') && (
            <AdminCustomization token={token} onPublished={onStoreStateUpdated} />
          )}
          {activeTab === 'support' && (perms.has('support.manage') || perms.has('reviews.manage')) && (
            <AdminSupport token={token} isAdmin={false} />
          )}
        </main>
      </div>
    </div>
  );
};
