export type RoleKey =
  | 'super_admin'
  | 'order_manager'
  | 'inventory_manager'
  | 'product_manager'
  | 'customer_support'
  | 'marketing_manager'
  | 'warehouse_staff';

export type PermissionKey =
  | 'overview.view'
  | 'orders.view'
  | 'orders.update'
  | 'orders.refund'
  | 'orders.delete'
  | 'inventory.view'
  | 'inventory.update'
  | 'products.view'
  | 'products.edit'
  | 'products.delete'
  | 'customers.view'
  | 'customers.manage'
  | 'coupons.manage'
  | 'cms.manage'
  | 'finance.view'
  | 'employees.manage'
  | 'tasks.manage'
  | 'tasks.own'
  | 'support.manage'
  | 'reviews.manage'
  | 'settings.manage'
  | 'audit.view';

export const ALL_PERMISSIONS: PermissionKey[] = [
  'overview.view',
  'orders.view',
  'orders.update',
  'orders.refund',
  'orders.delete',
  'inventory.view',
  'inventory.update',
  'products.view',
  'products.edit',
  'products.delete',
  'customers.view',
  'customers.manage',
  'coupons.manage',
  'cms.manage',
  'finance.view',
  'employees.manage',
  'tasks.manage',
  'tasks.own',
  'support.manage',
  'reviews.manage',
  'settings.manage',
  'audit.view',
];

export const ROLE_LABELS: Record<RoleKey, string> = {
  super_admin: 'Super Admin',
  order_manager: 'Order Manager',
  inventory_manager: 'Inventory Manager',
  product_manager: 'Product Manager',
  customer_support: 'Customer Support',
  marketing_manager: 'Marketing Manager',
  warehouse_staff: 'Warehouse Staff',
};

export const ROLE_DEFAULT_PERMISSIONS: Record<RoleKey, PermissionKey[]> = {
  super_admin: [...ALL_PERMISSIONS],
  order_manager: ['orders.view', 'orders.update', 'customers.view', 'tasks.own'],
  inventory_manager: ['inventory.view', 'inventory.update', 'products.view', 'tasks.own'],
  product_manager: ['products.view', 'products.edit', 'inventory.view', 'reviews.manage', 'tasks.own'],
  customer_support: ['orders.view', 'customers.view', 'support.manage', 'reviews.manage', 'tasks.own'],
  marketing_manager: ['coupons.manage', 'cms.manage', 'reviews.manage', 'products.view', 'tasks.own'],
  warehouse_staff: ['orders.view', 'orders.update', 'inventory.view', 'inventory.update', 'tasks.own'],
};

export const EMPLOYEE_ASSIGNABLE_ROLES: RoleKey[] = [
  'order_manager',
  'inventory_manager',
  'product_manager',
  'customer_support',
  'marketing_manager',
  'warehouse_staff',
];

export const RESTRICTED_ADMIN_ONLY_PERMISSIONS: PermissionKey[] = [
  'employees.manage',
  'settings.manage',
  'audit.view',
  'orders.delete',
  'orders.refund',
  'finance.view',
];

export interface StoredEmployee {
  employeeId: string;
  fullName: string;
  email: string;
  phone: string;
  role: RoleKey;
  permissions: PermissionKey[];
  salt: string;
  passwordHash: string;
  active: boolean;
  mustChangePassword: boolean;
  createdAt: string;
  lastLoginAt?: string;
}

export interface StaffSession {
  tokenId: string;
  actorType: 'admin' | 'employee';
  actorId: string;
  fullName: string;
  role: RoleKey;
  permissions: PermissionKey[];
  expiresAt: number;
  createdAt: string;
}

export function sanitizeEmployeePermissions(
  role: RoleKey,
  requested?: unknown
): PermissionKey[] {
  if (role === 'super_admin') return [...ALL_PERMISSIONS];
  const base = Array.isArray(requested)
    ? (requested.filter((p): p is PermissionKey =>
        ALL_PERMISSIONS.includes(p as PermissionKey)
      ) as PermissionKey[])
    : ROLE_DEFAULT_PERMISSIONS[role] || ['tasks.own'];

  // Workers must never be granted Super Admin security/financial/permission control
  const filtered = base.filter((p) => !RESTRICTED_ADMIN_ONLY_PERMISSIONS.includes(p));
  if (!filtered.includes('tasks.own')) filtered.push('tasks.own');
  return Array.from(new Set(filtered));
}

export function hasPermission(session: StaffSession | null, permission: PermissionKey): boolean {
  if (!session) return false;
  if (session.actorType === 'admin' && session.role === 'super_admin') return true;
  return session.permissions.includes(permission);
}
