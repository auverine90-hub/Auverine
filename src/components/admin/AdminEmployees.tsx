import React, { useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { staffFetch } from './api';
import type { EmployeeProfile, EmployeeTask } from '../../types/store';

interface RoleOption {
  key: string;
  label: string;
  defaultPermissions: string[];
}

const ASSIGNABLE_PERMISSIONS = [
  'orders.view',
  'orders.update',
  'inventory.view',
  'inventory.update',
  'products.view',
  'products.edit',
  'customers.view',
  'coupons.manage',
  'cms.manage',
  'support.manage',
  'reviews.manage',
];

export const AdminEmployees: React.FC<{ token: string | null }> = ({ token }) => {
  const [employees, setEmployees] = useState<EmployeeProfile[]>([]);
  const [tasks, setTasks] = useState<EmployeeTask[]>([]);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [nextId, setNextId] = useState('EMP-001');
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    role: 'order_manager',
    permissions: ['orders.view', 'orders.update', 'customers.view'],
  });
  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    assignedToId: '',
    priority: 'medium',
    dueDate: '',
  });
  const [msg, setMsg] = useState('');

  const load = async () => {
    const res = await staffFetch('/api/admin/employees', {}, token);
    if (res.ok) {
      const d = await res.json();
      setEmployees(d.employees || []);
      setTasks(d.tasks || []);
      setRoles(d.roles || []);
      setNextId(d.nextEmployeeId || 'EMP-001');
      if (!taskForm.assignedToId && d.employees?.[0]) {
        setTaskForm((p) => ({ ...p, assignedToId: d.employees[0].employeeId }));
      }
    }
  };

  useEffect(() => { void load(); }, [token]);

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    const res = await staffFetch('/api/admin/employees', {
      method: 'POST',
      body: JSON.stringify(form),
    }, token);
    const d = await res.json();
    if (!res.ok) { setMsg(d.error || 'Could not create employee.'); return; }
    setMsg(`Created ${d.employee.fullName} (${d.employee.employeeId}). Share their ID & password securely — login at /team-portal/login.`);
    setForm({ ...form, fullName: '', email: '', phone: '', password: '' });
    await load();
  };

  const handleToggleActive = async (emp: EmployeeProfile) => {
    await staffFetch(`/api/admin/employees/${emp.employeeId}`, {
      method: 'PATCH',
      body: JSON.stringify({ active: !emp.active }),
    }, token);
    await load();
  };

  const handleResetPassword = async (employeeId: string) => {
    const tempPass = `Auv-${Math.random().toString(36).slice(2, 8)}9!`;
    const res = await staffFetch(`/api/admin/employees/${employeeId}`, {
      method: 'PATCH',
      body: JSON.stringify({ newPassword: tempPass }),
    }, token);
    if (res.ok) {
      setMsg(`Password reset for ${employeeId}. New temporary password (copy now): ${tempPass}`);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await staffFetch('/api/admin/tasks', {
      method: 'POST',
      body: JSON.stringify(taskForm),
    }, token);
    if (res.ok) {
      setMsg('Task assigned.');
      setTaskForm({ ...taskForm, title: '', description: '' });
      await load();
    }
  };

  const togglePerm = (perm: string) => {
    setForm((prev) => ({
      ...prev,
      permissions: prev.permissions.includes(perm)
        ? prev.permissions.filter((p) => p !== perm)
        : [...prev.permissions, perm],
    }));
  };

  return (
    <div className="space-y-6 text-xs">
      <div>
        <h2 className="font-display text-3xl text-[#F4F0E8]">Employees &amp; Tasks</h2>
        <p className="text-xs text-[#A8AAA3]">Create staff accounts with granular permissions (zero public signup). Workers sign in separately at <span className="font-mono text-[#B49A6A]">/team-portal/login</span>.</p>
      </div>
      {msg && <p className="border border-[#B49A6A]/40 bg-[#183F32]/25 px-3 py-2 text-[#F4F0E8]">{msg}</p>}

      <form onSubmit={handleCreateEmployee} className="border border-[#343832] bg-[#181A18] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B49A6A]">
            <UserPlus className="h-4 w-4" /> Create Employee ({nextId})
          </h3>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <input required placeholder="Full Name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
          <input required type="email" placeholder="Work Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
          <input placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
          <input required type="password" minLength={8} placeholder="Temp Password (8+)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
          <select
            value={form.role}
            onChange={(e) => {
              const r = roles.find((x) => x.key === e.target.value);
              setForm({
                ...form,
                role: e.target.value,
                permissions: r ? r.defaultPermissions.filter((p) => p !== 'tasks.own') : [],
              });
            }}
            className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]"
          >
            {roles.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap gap-3">
          {ASSIGNABLE_PERMISSIONS.map((perm) => (
            <label key={perm} className="inline-flex items-center gap-1.5 border border-[#343832] bg-[#202320] px-2.5 py-1 text-[11px] text-[#F4F0E8]">
              <input type="checkbox" checked={form.permissions.includes(perm)} onChange={() => togglePerm(perm)} className="accent-[#183F32]" />
              {perm}
            </label>
          ))}
        </div>
        <button type="submit" className="border border-[#B49A6A] bg-[#183F32] px-5 py-2 uppercase tracking-[0.18em] text-[#F4F0E8] hover:bg-[#B49A6A] hover:text-[#101110]">Create Account</button>
      </form>

      <div className="overflow-x-auto border border-[#343832] bg-[#181A18]">
        <table className="w-full text-left">
          <thead className="border-b border-[#343832] bg-[#202320] text-[10px] uppercase tracking-[0.16em] text-[#A8AAA3]">
            <tr>
              <th className="p-3">ID</th>
              <th className="p-3">Employee</th>
              <th className="p-3">Role</th>
              <th className="p-3">Permissions</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#343832]/70">
            {employees.length === 0 ? (
              <tr><td colSpan={6} className="p-8 text-center text-[#A8AAA3]">No employee accounts created yet.</td></tr>
            ) : (
              employees.map((e) => (
                <tr key={e.employeeId}>
                  <td className="p-3 font-mono text-[#B49A6A]">{e.employeeId}</td>
                  <td className="p-3"><p className="text-[#F4F0E8]">{e.fullName}</p><p className="text-[10px] text-[#A8AAA3]">{e.email}</p></td>
                  <td className="p-3 text-[#F4F0E8]">{e.roleLabel}</td>
                  <td className="p-3 text-[10px] text-[#A8AAA3]">{e.permissions.join(', ')}</td>
                  <td className={`p-3 text-[10px] uppercase ${e.active ? 'text-emerald-400' : 'text-red-400'}`}>{e.active ? 'Active' : 'Inactive'}</td>
                  <td className="p-3 text-right space-x-2 whitespace-nowrap">
                    <button type="button" onClick={() => handleResetPassword(e.employeeId)} className="border border-[#343832] px-2.5 py-1 text-[10px] text-[#B49A6A]">Reset PW</button>
                    <button type="button" onClick={() => handleToggleActive(e)} className="border border-[#343832] px-2.5 py-1 text-[10px] text-[#F4F0E8]">{e.active ? 'Deactivate' : 'Activate'}</button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Task Assignment */}
      <form onSubmit={handleCreateTask} className="border border-[#343832] bg-[#181A18] p-5 space-y-3">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B49A6A]">Assign Worker Task</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <input required placeholder="Task title" value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
          <select required value={taskForm.assignedToId} onChange={(e) => setTaskForm({ ...taskForm, assignedToId: e.target.value })} className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]">
            <option value="">Select Employee</option>
            {employees.filter((e) => e.active).map((e) => <option key={e.employeeId} value={e.employeeId}>{e.employeeId} — {e.fullName}</option>)}
          </select>
          <select value={taskForm.priority} onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })} className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]">
            <option value="low">Low Priority</option>
            <option value="medium">Medium Priority</option>
            <option value="high">High Priority</option>
          </select>
          <input type="date" value={taskForm.dueDate} onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })} className="border border-[#343832] bg-[#101110] px-3 py-2 text-[#F4F0E8]" />
          <button type="submit" disabled={employees.length === 0} className="border border-[#B49A6A] bg-[#183F32] px-4 py-2 uppercase tracking-[0.16em] text-[#F4F0E8] disabled:opacity-40">Assign</button>
        </div>
        {tasks.length > 0 && (
          <div className="pt-2 space-y-1.5">
            {tasks.map((t) => (
              <div key={t.id} className="flex justify-between border-b border-[#343832]/50 py-1.5">
                <span className="text-[#F4F0E8]">{t.title} <span className="text-[#A8AAA3]">→ {t.assignedToName}</span></span>
                <span className="uppercase text-[10px] text-[#B49A6A]">{t.status}{t.dueDate ? ` · Due ${t.dueDate}` : ''}</span>
              </div>
            ))}
          </div>
        )}
      </form>
    </div>
  );
};
