import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';
import multer from 'multer';
import {
  cert as adminCert,
  getApp as getAdminApp,
  getApps as getAdminApps,
  initializeApp as initializeAdminApp,
} from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { createServer as createViteServer } from 'vite';
import {
  deleteStoredMediaObject,
  getMediaStorageInfo,
  processAndStoreImage,
  resolveLocalMediaFile,
  type StoredMediaObject,
} from './server/mediaStorage.ts';
import {
  ALLOWED_CATEGORIES,
  CATEGORY_LABELS,
  createInitialCoupons,
  createInitialProducts,
  createInitialSettings,
  createInitialSiteConfig,
} from './server/defaults.ts';
import {
  buildInvoiceHtml,
  buildOrdersPdfBuffer,
  buildOrdersWhatsAppSummaryText,
} from './server/pdf.ts';
import {
  ALL_PERMISSIONS,
  EMPLOYEE_ASSIGNABLE_ROLES,
  ROLE_DEFAULT_PERMISSIONS,
  ROLE_LABELS,
  hasPermission,
  sanitizeEmployeePermissions,
  type PermissionKey,
  type RoleKey,
  type StaffSession,
  type StoredEmployee,
} from './server/rbac.ts';
import {
  ADMIN_COOKIE_NAME,
  CUSTOMER_COOKIE_NAME,
  TEAM_COOKIE_NAME,
  appendAuditLog,
  checkLoginLockout,
  clearAuthCookie,
  clearFailedLogins,
  csvEscape,
  extractToken,
  getClientIp,
  hashPassword,
  isSafeHttpsUrl,
  isSafeImageUrl,
  passesCsrfCheck,
  recordFailedLogin,
  safeStringEqual,
  setAuthCookie,
  verifyPassword,
} from './server/security.ts';
import type {
  AuditLogEntry,
  CouponRecord,
  CustomerAddress,
  EmployeeTask,
  MediaFormat,
  NewsletterSubscriber,
  OrderLifecycleStatus,
  OrderPaymentStatus,
  ProductCategory,
  ProductDepartment,
  ProductImageAsset,
  ProductReview,
  ProductStatus,
  ProductTag,
  ServerProduct,
  SiteConfig,
  SiteConfigVersion,
  StockHistoryEntry,
  StoreNotification,
  StoreSettings,
  StoredOrder,
  StoredUser,
  SupportTicket,
} from './server/types.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Guarded Firebase Admin init solely for verifying Google ID tokens (requires no IAM role)
function getFirebaseProjectId(): string | null {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: string };
    const id = raw.projectId?.trim();
    if (!id || id === 'remixed-project-id') return null;
    return id;
  } catch {
    return null;
  }
}

const FIREBASE_PROJECT_ID = getFirebaseProjectId();
function initFirebaseAdminApp() {
  if (!FIREBASE_PROJECT_ID) return null;
  if (getAdminApps().length) return getAdminApp();
  const saRaw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (saRaw) {
    try {
      const parsed = JSON.parse(saRaw) as Record<string, string>;
      return initializeAdminApp({
        projectId: FIREBASE_PROJECT_ID,
        credential: adminCert(parsed),
      });
    } catch {
      console.error('FIREBASE_SERVICE_ACCOUNT_JSON could not be parsed; falling back to default project init.');
    }
  }
  return initializeAdminApp({ projectId: FIREBASE_PROJECT_ID });
}

const firebaseAdminApp = initFirebaseAdminApp();

const PORT = Number(process.env.PORT || 3000);
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const STAFF_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const MAX_STORED_BATCHES = 20;

// --- In-memory authoritative server stores (zero fake orders, reviews, or customers) ---
const storeSettings: StoreSettings = createInitialSettings();
let publishedSiteConfig: SiteConfig = createInitialSiteConfig();
let draftSiteConfig: SiteConfig = structuredClone(publishedSiteConfig);
const siteConfigVersions: SiteConfigVersion[] = [
  {
    versionId: 'VER-001',
    label: 'Initial Dark Luxury Launch',
    savedAt: new Date().toISOString(),
    savedBy: 'System',
    config: structuredClone(publishedSiteConfig),
  },
];

const productsStore = new Map<string, ServerProduct>();
for (const p of createInitialProducts()) productsStore.set(p.id, p);

const stockHistory: StockHistoryEntry[] = [];
const mediaAssetsStore = new Map<string, StoredMediaObject>();
const couponsStore = new Map<string, CouponRecord>();
for (const c of createInitialCoupons()) couponsStore.set(c.code, c);

function isAssetReferencedAnywhere(assetId: string, excludeProductId?: string): boolean {
  const entry = mediaAssetsStore.get(assetId);
  const urls = entry
    ? [entry.asset.originalUrl, entry.asset.listingUrl, entry.asset.detailUrl]
    : [];
  for (const prod of productsStore.values()) {
    if (excludeProductId && prod.id === excludeProductId) continue;
    if (prod.imageAssets?.some((a) => a.id === assetId)) return true;
    if (urls.some((u) => prod.images.includes(u))) return true;
  }
  const siteJson = JSON.stringify([publishedSiteConfig, draftSiteConfig]);
  if (siteJson.includes(assetId) || urls.some((u) => u && siteJson.includes(u))) return true;
  return false;
}

async function cleanupUnreferencedAssetIds(assetIds: string[]): Promise<number> {
  let removed = 0;
  for (const id of new Set(assetIds)) {
    const obj = mediaAssetsStore.get(id);
    if (!obj) continue;
    if (!isAssetReferencedAnywhere(id)) {
      await deleteStoredMediaObject(obj, firebaseAdminApp);
      mediaAssetsStore.delete(id);
      removed += 1;
    }
  }
  return removed;
}

function sanitizeImageAssetsArray(raw: unknown): ProductImageAsset[] {
  if (!Array.isArray(raw)) return [];
  const out: ProductImageAsset[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as Record<string, unknown>;
    const id = isSafeString(e.id, 48);
    if (!id) continue;
    const known = mediaAssetsStore.get(id)?.asset;
    if (known) {
      out.push({
        ...known,
        altText: isSafeString(e.altText, 160) || known.altText,
        colorName: isSafeString(e.colorName, 48) || undefined,
      });
    } else {
      const origUrl = isSafeString(e.originalUrl, 800);
      const listUrl = isSafeString(e.listingUrl, 800);
      const detailUrl = isSafeString(e.detailUrl, 800);
      if (!isSafeImageUrl(origUrl) || !isSafeImageUrl(listUrl) || !isSafeImageUrl(detailUrl)) continue;
      out.push({
        id,
        originalUrl: origUrl,
        listingUrl: listUrl,
        detailUrl: detailUrl,
        mimeType: isSafeString(e.mimeType, 32) || 'image/webp',
        format: e.format === 'jpeg' || e.format === 'png' || e.format === 'webp' ? e.format : 'webp',
        width: Math.max(0, Math.round(Number(e.width) || 0)),
        height: Math.max(0, Math.round(Number(e.height) || 0)),
        originalSizeBytes: Math.max(0, Math.round(Number(e.originalSizeBytes) || 0)),
        listingSizeBytes: Math.max(0, Math.round(Number(e.listingSizeBytes) || 0)),
        detailSizeBytes: Math.max(0, Math.round(Number(e.detailSizeBytes) || 0)),
        altText: isSafeString(e.altText, 160),
        colorName: isSafeString(e.colorName, 48) || undefined,
        storageProvider: e.storageProvider === 'firebase' ? 'firebase' : 'local',
        uploadedBy: isSafeString(e.uploadedBy, 64) || 'staff',
        uploadedAt: isSafeString(e.uploadedAt, 40) || new Date().toISOString(),
      });
    }
    if (out.length >= 24) break;
  }
  return out;
}

const usersStore = new Map<string, StoredUser>();
const ordersStore = new Map<string, StoredOrder>();
const employeesStore = new Map<string, StoredEmployee>();
const tasksStore = new Map<string, EmployeeTask>();
const ticketsStore = new Map<string, SupportTicket>();
const reviewsStore = new Map<string, ProductReview>();
const newsletterStore = new Map<string, NewsletterSubscriber>();
const notificationsStore: StoreNotification[] = [];
const auditLogs: AuditLogEntry[] = [];

// Sessions
interface CustomerSession {
  userId: string;
  email: string;
  fullName: string;
  expiresAt: number;
}
const customerSessions = new Map<string, CustomerSession>();
const adminSessions = new Map<string, StaffSession>();
const teamSessions = new Map<string, StaffSession>();

// Super Admin credential (env-configured or atomic one-time first-run claim — never hardcoded)
interface AdminCredential {
  adminId: string;
  salt: string;
  passwordHash: string;
}
let claimedAdminCredential: AdminCredential | null = null;

function getEnvAdminCredentials(): { adminId: string; password: string } | null {
  const password = process.env.ADMIN_PASSWORD?.trim();
  if (!password) return null;
  const adminId = (process.env.ADMIN_ID?.trim() || 'admin').toLowerCase();
  return { adminId, password };
}

function isAdminConfigured(): boolean {
  return Boolean(getEnvAdminCredentials() || claimedAdminCredential);
}

// PDF batch reporting
interface StoredPdfBatch {
  batchId: string;
  createdAt: string;
  windowLabel: string;
  windowHours: number | null;
  orderCount: number;
  totalRevenue: number;
  triggeredBy: 'auto_6h' | 'manual';
  deliveryStatus: 'sent_cloud_api' | 'ready_manual' | 'failed';
  deliveryNote: string;
  filename: string;
  pdfBuffer: Buffer;
}
const pdfBatchHistory: StoredPdfBatch[] = [];
let nextBatchAtMs = Date.now() + SIX_HOURS_MS;
let lastBatchAtIso: string | null = null;
let reportSchedulerTimer: ReturnType<typeof setInterval> | null = null;

// --- Utility helpers ---
function isValidEmail(email: unknown): email is string {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}
function isValidIndianPin(pin: unknown): pin is string {
  return typeof pin === 'string' && /^[1-9][0-9]{5}$/.test(pin.trim());
}
function isSafeString(val: unknown, maxLen: number): string {
  return typeof val === 'string' ? val.trim().slice(0, maxLen) : '';
}
function isSafeProductId(raw: string): boolean {
  return /^[a-z0-9][a-z0-9_-]{2,31}$/.test(raw);
}
function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || `piece-${Date.now().toString(36)}`
  );
}
function sanitizeStringArray(raw: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    const clean = isSafeString(item, maxLen);
    if (clean && !out.includes(clean)) out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}
function sanitizeColorsArray(raw: unknown): Array<{ name: string; hex: string }> {
  if (!Array.isArray(raw)) return [];
  const out: Array<{ name: string; hex: string }> = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const name = isSafeString(obj.name, 40);
    const hexRaw = isSafeString(obj.hex, 12);
    const hex = /^#[0-9a-fA-F]{6}$/.test(hexRaw) ? hexRaw.toUpperCase() : '#183F32';
    if (name) out.push({ name, hex });
    if (out.length >= 12) break;
  }
  return out;
}

function addNotification(
  type: StoreNotification['type'],
  title: string,
  message: string,
  targetAudience: string = 'admin'
): void {
  notificationsStore.unshift({
    id: `NTF-${Date.now().toString(36).toUpperCase().slice(-5)}-${crypto.randomInt(100, 999)}`,
    type,
    title,
    message,
    read: false,
    targetAudience,
    createdAt: new Date().toISOString(),
  });
  if (notificationsStore.length > 200) notificationsStore.pop();
}

function getNextProductId(): string {
  let maxNum = 13;
  for (const id of productsStore.keys()) {
    const m = /^auv-(\d+)$/i.exec(id);
    if (m) maxNum = Math.max(maxNum, Number(m[1]));
  }
  let candidate = `auv-${String(maxNum + 1).padStart(3, '0')}`;
  while (productsStore.has(candidate)) {
    maxNum += 1;
    candidate = `auv-${String(maxNum + 1).padStart(3, '0')}`;
  }
  return candidate;
}

function getNextEmployeeId(): string {
  let maxNum = 0;
  for (const id of employeesStore.keys()) {
    const m = /^EMP-(\d+)$/i.exec(id);
    if (m) maxNum = Math.max(maxNum, Number(m[1]));
  }
  return `EMP-${String(maxNum + 1).padStart(3, '0')}`;
}

function isRazorpayConfigured(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim());
}
function isNewsletterConfigured(): boolean {
  const url = process.env.NEWSLETTER_WEBHOOK_URL?.trim();
  return Boolean(url && isSafeHttpsUrl(url));
}
function isEmailServiceConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim() || process.env.SMTP_HOST?.trim());
}
function isWhatsAppCloudConfigured(): boolean {
  const token = process.env.WHATSAPP_CLOUD_ACCESS_TOKEN?.trim();
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  return Boolean(token && phoneId && /^\d{6,24}$/.test(phoneId));
}

// --- Session extraction helpers ---
function getCustomerSession(req: Request): CustomerSession | null {
  const token = extractToken(req, CUSTOMER_COOKIE_NAME);
  if (!token) return null;
  const s = customerSessions.get(token);
  if (!s) return null;
  if (Date.now() > s.expiresAt) {
    customerSessions.delete(token);
    return null;
  }
  return s;
}

function getAdminSession(req: Request): StaffSession | null {
  const token = extractToken(req, ADMIN_COOKIE_NAME);
  if (!token) return null;
  const s = adminSessions.get(token);
  if (!s) return null;
  if (Date.now() > s.expiresAt) {
    adminSessions.delete(token);
    return null;
  }
  return s;
}

function getTeamSession(req: Request): StaffSession | null {
  const token = extractToken(req, TEAM_COOKIE_NAME);
  if (!token) return null;
  const s = teamSessions.get(token);
  if (!s) return null;
  if (Date.now() > s.expiresAt) {
    teamSessions.delete(token);
    return null;
  }
  const emp = employeesStore.get(s.actorId);
  if (!emp || !emp.active) {
    teamSessions.delete(token);
    return null;
  }
  // Keep live permissions synced with server store
  s.permissions = emp.permissions;
  s.role = emp.role;
  return s;
}

function getAnyStaffSession(req: Request): StaffSession | null {
  // Prefer admin session if present; otherwise valid employee session
  return getAdminSession(req) || getTeamSession(req);
}

function requireAdmin(req: Request, res: Response): StaffSession | null {
  const admin = getAdminSession(req);
  if (!admin) {
    // Distinguish authenticated employee attempting admin route (403) vs anonymous (401)
    if (getTeamSession(req)) {
      res.status(403).json({ error: 'Super Admin privileges required for this action.' });
      return null;
    }
    res.status(401).json({ error: 'Admin authentication required.' });
    return null;
  }
  if (!passesCsrfCheck(req)) {
    res.status(403).json({ error: 'Invalid request origin.' });
    return null;
  }
  return admin;
}

function requireStaffPermission(
  req: Request,
  res: Response,
  permission: PermissionKey
): StaffSession | null {
  const staff = getAnyStaffSession(req);
  if (!staff) {
    res.status(401).json({ error: 'Authentication required.' });
    return null;
  }
  if (!passesCsrfCheck(req)) {
    res.status(403).json({ error: 'Invalid request origin.' });
    return null;
  }
  if (!hasPermission(staff, permission)) {
    res.status(403).json({ error: `Permission denied: requires ${permission}.` });
    return null;
  }
  return staff;
}

function createCustomerSession(req: Request, res: Response, user: StoredUser): string {
  const token = crypto.randomBytes(32).toString('hex');
  customerSessions.set(token, {
    userId: user.id,
    email: user.email,
    fullName: user.fullName,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  setAuthCookie(req, res, CUSTOMER_COOKIE_NAME, token, SESSION_TTL_MS);
  return token;
}

function createStaffSession(
  req: Request,
  res: Response,
  opts: {
    actorType: 'admin' | 'employee';
    actorId: string;
    fullName: string;
    role: RoleKey;
    permissions: PermissionKey[];
  }
): { token: string; session: StaffSession } {
  const token = crypto.randomBytes(32).toString('hex');
  const session: StaffSession = {
    tokenId: token.slice(0, 10),
    actorType: opts.actorType,
    actorId: opts.actorId,
    fullName: opts.fullName,
    role: opts.role,
    permissions: opts.permissions,
    createdAt: new Date().toISOString(),
    expiresAt: Date.now() + STAFF_SESSION_TTL_MS,
  };
  if (opts.actorType === 'admin') {
    adminSessions.set(token, session);
    setAuthCookie(req, res, ADMIN_COOKIE_NAME, token, STAFF_SESSION_TTL_MS);
  } else {
    teamSessions.set(token, session);
    setAuthCookie(req, res, TEAM_COOKIE_NAME, token, STAFF_SESSION_TTL_MS);
  }
  return { token, session };
}

function serializeEmployee(e: StoredEmployee) {
  return {
    employeeId: e.employeeId,
    fullName: e.fullName,
    email: e.email,
    phone: e.phone,
    role: e.role,
    roleLabel: ROLE_LABELS[e.role],
    permissions: e.permissions,
    active: e.active,
    mustChangePassword: e.mustChangePassword,
    createdAt: e.createdAt,
    lastLoginAt: e.lastLoginAt || null,
  };
}

function serializeCustomer(u: StoredUser) {
  const customerOrders = Array.from(ordersStore.values()).filter(
    (o) => o.customer.email === u.email
  );
  const totalSpent = customerOrders
    .filter((o) => !['Cancelled', 'Refunded'].includes(o.orderStatus))
    .reduce((sum, o) => sum + o.total, 0);
  return {
    id: u.id,
    fullName: u.fullName,
    email: u.email,
    phone: u.phone || '',
    provider: u.provider,
    emailVerified: u.emailVerified,
    suspended: u.suspended,
    suspendReason: u.suspendReason || '',
    notes: u.notes,
    addresses: u.addresses,
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt || null,
    orderCount: customerOrders.length,
    totalSpent,
  };
}

// --- Authoritative Inventory, Coupon & Pricing Calculation ---
function adjustProductStock(
  product: ServerProduct,
  change: number,
  reason: string,
  actor: string,
  size?: string
): { ok: boolean; error?: string } {
  const prevTotal = product.stockQty;
  if (size) {
    const currentSize = product.sizeStock[size] ?? 0;
    const nextSize = currentSize + change;
    if (nextSize < 0) {
      return { ok: false, error: `Insufficient stock for ${product.name} (Size ${size}).` };
    }
    product.sizeStock[size] = nextSize;
    product.stockQty = Object.values(product.sizeStock).reduce((a, b) => a + b, 0);
  } else {
    const nextTotal = prevTotal + change;
    if (nextTotal < 0) {
      return { ok: false, error: `Insufficient stock for ${product.name}.` };
    }
    product.stockQty = nextTotal;
  }
  product.inStock = product.stockQty > 0;
  stockHistory.unshift({
    id: `STK-${Date.now().toString(36).toUpperCase().slice(-5)}-${crypto.randomInt(100, 999)}`,
    productId: product.id,
    sku: product.sku,
    productName: product.name,
    change,
    previousQty: prevTotal,
    newQty: product.stockQty,
    size,
    reason,
    actor,
    createdAt: new Date().toISOString(),
  });
  if (stockHistory.length > 500) stockHistory.pop();

  if (product.stockQty <= product.lowStockThreshold) {
    addNotification(
      'low_stock',
      product.stockQty === 0 ? 'Out of Stock Alert' : 'Low Stock Alert',
      `${product.name} (${product.sku}) has ${product.stockQty} units remaining.`,
      'admin'
    );
  }
  return { ok: true };
}

function validateAndComputeCoupon(
  codeRaw: string,
  items: StoredOrder['items'],
  subtotal: number,
  customerEmail?: string
): { coupon?: CouponRecord; discount: number; freeShipping: boolean; error?: string } {
  const code = codeRaw.trim().toUpperCase();
  if (!code) return { discount: 0, freeShipping: false };
  const coupon = couponsStore.get(code);
  if (!coupon || !coupon.active) {
    return { discount: 0, freeShipping: false, error: `Coupon "${code}" is invalid or inactive.` };
  }
  const now = Date.now();
  if (coupon.startDate && new Date(coupon.startDate).getTime() > now) {
    return { discount: 0, freeShipping: false, error: `Coupon "${code}" is not active yet.` };
  }
  if (coupon.expiryDate && new Date(coupon.expiryDate).getTime() < now) {
    return { discount: 0, freeShipping: false, error: `Coupon "${code}" has expired.` };
  }
  if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
    return { discount: 0, freeShipping: false, error: `Coupon "${code}" usage limit reached.` };
  }
  if (coupon.perCustomerLimit && customerEmail) {
    const usedByCustomer = Array.from(ordersStore.values()).filter(
      (o) =>
        o.customer.email === customerEmail &&
        o.couponCode === code &&
        o.orderStatus !== 'Cancelled'
    ).length;
    if (usedByCustomer >= coupon.perCustomerLimit) {
      return {
        discount: 0,
        freeShipping: false,
        error: `You have already reached the usage limit for "${code}".`,
      };
    }
  }
  if (subtotal < coupon.minSubtotal) {
    return {
      discount: 0,
      freeShipping: false,
      error: `Minimum order ₹${coupon.minSubtotal.toLocaleString('en-IN')} required for "${code}".`,
    };
  }

  let eligibleSubtotal = subtotal;
  if (coupon.scopeType === 'product' && coupon.scopeValues.length > 0) {
    eligibleSubtotal = items
      .filter((i) => coupon.scopeValues.includes(i.productId))
      .reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  } else if (coupon.scopeType === 'category' && coupon.scopeValues.length > 0) {
    eligibleSubtotal = items
      .filter((i) => {
        const prod = productsStore.get(i.productId);
        return prod && coupon.scopeValues.includes(prod.category);
      })
      .reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  }
  if (eligibleSubtotal <= 0) {
    return {
      discount: 0,
      freeShipping: false,
      error: `Coupon "${code}" does not apply to the items in your bag.`,
    };
  }

  let discount =
    coupon.type === 'percentage'
      ? Math.round((eligibleSubtotal * coupon.value) / 100)
      : Math.min(eligibleSubtotal, Math.round(coupon.value));
  if (coupon.maxDiscount && discount > coupon.maxDiscount) {
    discount = coupon.maxDiscount;
  }
  return { coupon, discount, freeShipping: coupon.freeShipping };
}

function computeAuthoritativeTotals(
  rawItems: unknown,
  couponCodeRaw: unknown,
  paymentMethod: 'cod' | 'razorpay' | 'upi',
  customerEmail?: string
):
  | { error: string }
  | {
      items: StoredOrder['items'];
      coupon?: CouponRecord;
      discount: number;
      subtotal: number;
      shipping: number;
      taxAmount: number;
      codFee: number;
      total: number;
    } {
  if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 30) {
    return { error: 'Please include at least one valid product in your order.' };
  }

  const normalizedItems: StoredOrder['items'] = [];
  let subtotal = 0;

  for (const entry of rawItems) {
    if (!entry || typeof entry !== 'object') {
      return { error: 'Invalid item format in order payload.' };
    }
    const candidate = entry as Record<string, unknown>;
    const productId = isSafeString(candidate.productId, 32).toLowerCase();
    const product = productsStore.get(productId);
    if (!product || product.status !== 'published' || !product.inStock) {
      return { error: `Item ${product?.name || productId || 'unknown'} is currently unavailable.` };
    }
    const quantityNum = Number(candidate.quantity);
    if (!Number.isInteger(quantityNum) || quantityNum < 1 || quantityNum > 10) {
      return { error: `Invalid quantity requested for ${product.name}.` };
    }
    const size = isSafeString(candidate.size, 16) || product.sizes[0] || 'M';
    const color = isSafeString(candidate.color, 40) || product.colors[0]?.name || 'Signature Shade';

    // Transactional stock validation to prevent overselling
    const availableSizeQty =
      size in product.sizeStock ? product.sizeStock[size] : product.stockQty;
    if (availableSizeQty < quantityNum) {
      return {
        error: `Only ${Math.max(0, availableSizeQty)} unit(s) remaining for ${product.name} (${size}).`,
      };
    }

    normalizedItems.push({
      productId: product.id,
      sku: product.sku,
      name: product.name,
      size,
      color,
      quantity: quantityNum,
      unitPrice: product.price,
    });
    subtotal += product.price * quantityNum;
  }

  const couponCode = isSafeString(couponCodeRaw, 32).toUpperCase();
  let appliedCoupon: CouponRecord | undefined;
  let discount = 0;
  let couponFreeShipping = false;
  if (couponCode) {
    const res = validateAndComputeCoupon(couponCode, normalizedItems, subtotal, customerEmail);
    if (res.error) return { error: res.error };
    appliedCoupon = res.coupon;
    discount = res.discount;
    couponFreeShipping = res.freeShipping;
  }

  const afterDiscount = Math.max(0, subtotal - discount);
  const shipping =
    couponFreeShipping || afterDiscount >= storeSettings.freeShippingThreshold
      ? 0
      : storeSettings.standardShippingFee;
  const taxAmount =
    storeSettings.taxPercent > 0 && !storeSettings.taxInclusive
      ? Math.round((afterDiscount * storeSettings.taxPercent) / 100)
      : 0;
  const codFee = paymentMethod === 'cod' ? storeSettings.codFee : 0;
  const total = afterDiscount + shipping + taxAmount + codFee;

  return { items: normalizedItems, coupon: appliedCoupon, discount, subtotal, shipping, taxAmount, codFee, total };
}

function generateOrderId(): string {
  const randomSuffix = crypto.randomInt(1000, 9999);
  const stamp = Date.now().toString(36).toUpperCase().slice(-4);
  return `AUV-${stamp}-${randomSuffix}`;
}

function parseProductPatch(
  body: Record<string, unknown>,
  currentPrice: number
): { patch: Partial<ServerProduct> } | { error: string } {
  const patch: Partial<ServerProduct> = {};
  if (body.name !== undefined) {
    const name = isSafeString(body.name, 120);
    if (name.length < 2) return { error: 'Product name must be at least 2 characters.' };
    patch.name = name;
    patch.slug = slugify(name);
  }
  if (body.sku !== undefined) {
    const sku = isSafeString(body.sku, 40).toUpperCase();
    if (sku.length >= 2) patch.sku = sku;
  }
  if (body.subtitle !== undefined) patch.subtitle = isSafeString(body.subtitle, 140);
  if (body.department !== undefined) {
    const dept = isSafeString(body.department, 16).toLowerCase() as ProductDepartment;
    if (!['women', 'men', 'unisex'].includes(dept)) {
      return { error: 'Select a valid department (women, men, or unisex).' };
    }
    patch.department = dept;
  }
  if (body.category !== undefined) {
    const cat = isSafeString(body.category, 32) as ProductCategory;
    if (!ALLOWED_CATEGORIES.includes(cat)) {
      return { error: 'Select a valid product category.' };
    }
    patch.category = cat;
    patch.categoryLabel = CATEGORY_LABELS[cat];
  }
  let effectivePrice = currentPrice;
  if (body.price !== undefined) {
    const price = Math.round(Number(body.price));
    if (!Number.isFinite(price) || price < 100 || price > 500000) {
      return { error: 'Price must be between ₹100 and ₹5,00,000.' };
    }
    patch.price = price;
    effectivePrice = price;
  }
  if (body.originalPrice !== undefined) {
    if (body.originalPrice === '' || body.originalPrice === null) {
      patch.originalPrice = undefined;
    } else {
      const orig = Math.round(Number(body.originalPrice));
      if (!Number.isFinite(orig) || orig < 0 || orig > 500000) {
        return { error: 'Original price is invalid.' };
      }
      patch.originalPrice = orig > effectivePrice ? orig : undefined;
    }
  }
  if (body.costPrice !== undefined) {
    if (body.costPrice === '' || body.costPrice === null) {
      patch.costPrice = undefined;
    } else {
      const cost = Math.round(Number(body.costPrice));
      if (Number.isFinite(cost) && cost >= 0 && cost <= 500000) patch.costPrice = cost;
    }
  }
  if (body.description !== undefined) patch.description = isSafeString(body.description, 2000);
  if (body.fabric !== undefined) patch.fabric = isSafeString(body.fabric, 300);
  if (body.fitNote !== undefined) patch.fitNote = isSafeString(body.fitNote, 300);
  if (body.care !== undefined) patch.care = sanitizeStringArray(body.care, 12, 140);
  if (body.sizes !== undefined) {
    const sizes = sanitizeStringArray(body.sizes, 12, 16);
    if (sizes.length === 0) return { error: 'Include at least one size.' };
    patch.sizes = sizes;
  }
  if (body.colors !== undefined) {
    const colors = sanitizeColorsArray(body.colors);
    if (colors.length === 0) return { error: 'Include at least one color.' };
    patch.colors = colors;
  }
  if (body.images !== undefined) {
    if (!Array.isArray(body.images)) return { error: 'Images must be an array.' };
    const safeImages: string[] = [];
    for (const raw of body.images) {
      if (typeof raw !== 'string' || !raw.trim()) continue;
      if (!isSafeImageUrl(raw)) {
        return { error: 'Each image must be a valid HTTPS URL or an AUVERINE asset.' };
      }
      safeImages.push(raw.trim());
      if (safeImages.length >= 24) break;
    }
    patch.images = safeImages;
  }
  if (body.imageAssets !== undefined) {
    patch.imageAssets = sanitizeImageAssetsArray(body.imageAssets);
  }
  if (body.videoUrl !== undefined) {
    const v = isSafeString(body.videoUrl, 400);
    if (!v) patch.videoUrl = undefined;
    else if (isSafeHttpsUrl(v)) patch.videoUrl = v;
    else return { error: 'Product video URL must be a valid HTTPS URL.' };
  }
  if (body.imagePosition !== undefined) {
    const allowedPos = ['object-top', 'object-center', 'object-bottom', 'object-[78%_14%]', 'object-[75%_18%]'];
    const pos = isSafeString(body.imagePosition, 40);
    patch.imagePosition = allowedPos.includes(pos) ? pos : 'object-top';
  }
  if (body.atelierPlate !== undefined) {
    if (!body.atelierPlate || body.atelierPlate === 'none') patch.atelierPlate = undefined;
    else if (body.atelierPlate === 'wide-leg-trousers' || body.atelierPlate === 'everyday-top') {
      patch.atelierPlate = body.atelierPlate;
    }
  }
  if (body.tag !== undefined) {
    const allowedTags: ProductTag[] = ['New Arrival', 'Best Seller', 'Atelier Edition', 'Trending', 'Essential'];
    if (!body.tag) patch.tag = undefined;
    else if (allowedTags.includes(body.tag as ProductTag)) patch.tag = body.tag as ProductTag;
  }
  if (body.status !== undefined) {
    const allowedSt: ProductStatus[] = ['published', 'draft', 'archived'];
    if (allowedSt.includes(body.status as ProductStatus)) patch.status = body.status as ProductStatus;
  }
  if (body.lowStockThreshold !== undefined) {
    const n = Math.round(Number(body.lowStockThreshold));
    if (Number.isFinite(n) && n >= 0 && n <= 1000) patch.lowStockThreshold = n;
  }
  if (typeof body.isNewArrival === 'boolean') patch.isNewArrival = body.isNewArrival;
  if (typeof body.isBestSeller === 'boolean') patch.isBestSeller = body.isBestSeller;
  if (typeof body.isTrending === 'boolean') patch.isTrending = body.isTrending;
  if (typeof body.isEssential === 'boolean') patch.isEssential = body.isEssential;
  if (typeof body.inStock === 'boolean') patch.inStock = body.inStock;
  if (body.keywords !== undefined) {
    patch.keywords = sanitizeStringArray(body.keywords, 24, 40).map((k) => k.toLowerCase());
  }
  if (body.seoTitle !== undefined) patch.seoTitle = isSafeString(body.seoTitle, 120);
  if (body.seoDescription !== undefined) patch.seoDescription = isSafeString(body.seoDescription, 280);
  return { patch };
}

function filterOrdersByHours(windowHours: number | null): StoredOrder[] {
  const cutoff = windowHours ? Date.now() - windowHours * 60 * 60 * 1000 : 0;
  return Array.from(ordersStore.values())
    .filter((o) => (windowHours ? new Date(o.createdAt).getTime() >= cutoff : true))
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
}

async function sendPdfViaWhatsAppCloudApi(
  pdfBuffer: Buffer,
  filename: string,
  caption: string,
  recipientDigits: string
): Promise<{ sent: boolean; note: string }> {
  const token = process.env.WHATSAPP_CLOUD_ACCESS_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (!token || !phoneNumberId || !/^\d{6,24}$/.test(phoneNumberId)) {
    return {
      sent: false,
      note: 'PDF generated · Set WHATSAPP_CLOUD_ACCESS_TOKEN & WHATSAPP_PHONE_NUMBER_ID on the server for silent automatic WhatsApp delivery.',
    };
  }
  const cleanRecipient = recipientDigits.replace(/\D/g, '').slice(0, 15);
  if (cleanRecipient.length < 10) return { sent: false, note: 'Invalid merchant WhatsApp number.' };

  try {
    const form = new FormData();
    form.append('messaging_product', 'whatsapp');
    form.append('file', new Blob([new Uint8Array(pdfBuffer)], { type: 'application/pdf' }), filename);
    const mediaRes = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/media`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
      signal: AbortSignal.timeout(15000),
    });
    if (!mediaRes.ok) {
      return { sent: false, note: `WhatsApp media upload returned HTTP ${mediaRes.status}.` };
    }
    const mediaData = (await mediaRes.json()) as { id?: string };
    if (!mediaData.id) return { sent: false, note: 'WhatsApp API did not return a media ID.' };
    const msgRes = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: cleanRecipient,
        type: 'document',
        document: { id: mediaData.id, filename, caption: caption.slice(0, 900) },
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!msgRes.ok) {
      return { sent: false, note: `WhatsApp message dispatch returned HTTP ${msgRes.status}.` };
    }
    return { sent: true, note: `Sent automatically to WhatsApp +${cleanRecipient} via Cloud API.` };
  } catch {
    return { sent: false, note: 'Could not reach Meta WhatsApp Cloud API. PDF saved for download.' };
  }
}

async function createAndDispatchPdfBatch(
  windowHours: number | null,
  triggeredBy: 'auto_6h' | 'manual'
): Promise<{ batch: StoredPdfBatch; whatsappUrl: string }> {
  const createdAt = new Date().toISOString();
  const orders = filterOrdersByHours(windowHours);
  const windowLabel =
    windowHours === 6
      ? 'Last 6 Hours Orders'
      : windowHours === 24
      ? 'Last 24 Hours Orders'
      : 'All Serial Orders';
  const totalRevenue = orders
    .filter((o) => !['Cancelled', 'Refunded'].includes(o.orderStatus))
    .reduce((sum, o) => sum + o.total, 0);
  const batchId = `RPT-${Date.now().toString(36).toUpperCase().slice(-5)}-${crypto.randomInt(100, 999)}`;
  const dateSlug = createdAt.slice(0, 10);
  const filename = `auverine-${windowHours ? `${windowHours}h` : 'all'}-orders-${dateSlug}-${batchId.toLowerCase()}.pdf`;

  const pdfBuffer = await buildOrdersPdfBuffer(orders, windowLabel, createdAt, storeSettings.whatsappNumber);
  const summaryText = buildOrdersWhatsAppSummaryText(orders, windowLabel, createdAt);
  const waRes = await sendPdfViaWhatsAppCloudApi(pdfBuffer, filename, summaryText, storeSettings.whatsappNumber);
  const deliveryStatus: StoredPdfBatch['deliveryStatus'] = waRes.sent
    ? 'sent_cloud_api'
    : isWhatsAppCloudConfigured()
    ? 'failed'
    : 'ready_manual';

  const batch: StoredPdfBatch = {
    batchId,
    createdAt,
    windowLabel,
    windowHours,
    orderCount: orders.length,
    totalRevenue,
    triggeredBy,
    deliveryStatus,
    deliveryNote: waRes.note,
    filename,
    pdfBuffer,
  };
  pdfBatchHistory.unshift(batch);
  if (pdfBatchHistory.length > MAX_STORED_BATCHES) pdfBatchHistory.pop();
  lastBatchAtIso = createdAt;
  if (triggeredBy === 'auto_6h') nextBatchAtMs = Date.now() + SIX_HOURS_MS;

  const whatsappUrl = `https://wa.me/${storeSettings.whatsappNumber}?text=${encodeURIComponent(summaryText)}`;
  return { batch, whatsappUrl };
}

function serializeBatch(b: StoredPdfBatch) {
  return {
    batchId: b.batchId,
    createdAt: b.createdAt,
    windowLabel: b.windowLabel,
    windowHours: b.windowHours,
    orderCount: b.orderCount,
    totalRevenue: b.totalRevenue,
    triggeredBy: b.triggeredBy,
    deliveryStatus: b.deliveryStatus,
    deliveryNote: b.deliveryNote,
    filename: b.filename,
  };
}

function sanitizeSiteConfig(raw: Record<string, unknown>, base: SiteConfig): SiteConfig {
  const next: SiteConfig = structuredClone(base);
  if (typeof raw.brandName === 'string') next.brandName = isSafeString(raw.brandName, 40) || base.brandName;
  if (typeof raw.tagline === 'string') next.tagline = isSafeString(raw.tagline, 120);
  if (typeof raw.logoText === 'string') next.logoText = isSafeString(raw.logoText, 40) || base.logoText;
  if (raw.themeMode === 'dark' || raw.themeMode === 'light') next.themeMode = raw.themeMode;
  if (typeof raw.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.accentColor)) {
    next.accentColor = raw.accentColor.toUpperCase();
  }
  if (typeof raw.primaryColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.primaryColor)) {
    next.primaryColor = raw.primaryColor.toUpperCase();
  }
  if (raw.announcement && typeof raw.announcement === 'object') {
    const a = raw.announcement as Record<string, unknown>;
    if (typeof a.enabled === 'boolean') next.announcement.enabled = a.enabled;
    if (typeof a.text === 'string') next.announcement.text = isSafeString(a.text, 220);
    if (typeof a.linkLabel === 'string') next.announcement.linkLabel = isSafeString(a.linkLabel, 40);
    if (typeof a.startDate === 'string') next.announcement.startDate = isSafeString(a.startDate, 32);
    if (typeof a.endDate === 'string') next.announcement.endDate = isSafeString(a.endDate, 32);
  }
  if (raw.hero && typeof raw.hero === 'object') {
    const h = raw.hero as Record<string, unknown>;
    if (typeof h.eyebrow === 'string') next.hero.eyebrow = isSafeString(h.eyebrow, 80);
    if (typeof h.heading === 'string') next.hero.heading = isSafeString(h.heading, 120);
    if (typeof h.subtitle === 'string') next.hero.subtitle = isSafeString(h.subtitle, 200);
    if (typeof h.ctaLabel === 'string') next.hero.ctaLabel = isSafeString(h.ctaLabel, 40);
    if (h.ctaDepartment === 'all' || h.ctaDepartment === 'men' || h.ctaDepartment === 'women' || h.ctaDepartment === 'unisex') {
      next.hero.ctaDepartment = h.ctaDepartment;
    }
    if (typeof h.bannerImage === 'string' && isSafeImageUrl(h.bannerImage)) next.hero.bannerImage = h.bannerImage.trim();
    if (typeof h.secondaryImage === 'string' && isSafeImageUrl(h.secondaryImage)) next.hero.secondaryImage = h.secondaryImage.trim();
  }
  if (raw.story && typeof raw.story === 'object') {
    const s = raw.story as Record<string, unknown>;
    if (typeof s.eyebrow === 'string') next.story.eyebrow = isSafeString(s.eyebrow, 60);
    if (typeof s.heading === 'string') next.story.heading = isSafeString(s.heading, 140);
    if (typeof s.body === 'string') next.story.body = isSafeString(s.body, 800);
    if (typeof s.image === 'string' && isSafeImageUrl(s.image)) next.story.image = s.image.trim();
  }
  if (raw.newsletter && typeof raw.newsletter === 'object') {
    const n = raw.newsletter as Record<string, unknown>;
    if (typeof n.heading === 'string') next.newsletter.heading = isSafeString(n.heading, 100);
    if (typeof n.subtitle === 'string') next.newsletter.subtitle = isSafeString(n.subtitle, 220);
    if (typeof n.buttonLabel === 'string') next.newsletter.buttonLabel = isSafeString(n.buttonLabel, 40);
  }
  if (raw.footer && typeof raw.footer === 'object') {
    const f = raw.footer as Record<string, unknown>;
    if (typeof f.aboutText === 'string') next.footer.aboutText = isSafeString(f.aboutText, 300);
    if (typeof f.email === 'string') next.footer.email = isSafeString(f.email, 120);
    if (typeof f.phone === 'string') next.footer.phone = isSafeString(f.phone, 40);
    if (typeof f.instagramUrl === 'string' && (!f.instagramUrl.trim() || isSafeHttpsUrl(f.instagramUrl))) {
      next.footer.instagramUrl = f.instagramUrl.trim();
    }
    if (typeof f.studioCity === 'string') next.footer.studioCity = isSafeString(f.studioCity, 100);
    if (typeof f.copyrightText === 'string') next.footer.copyrightText = isSafeString(f.copyrightText, 120);
  }
  if (raw.seo && typeof raw.seo === 'object') {
    const seo = raw.seo as Record<string, unknown>;
    if (typeof seo.title === 'string') next.seo.title = isSafeString(seo.title, 120);
    if (typeof seo.description === 'string') next.seo.description = isSafeString(seo.description, 280);
    if (typeof seo.ogImage === 'string' && isSafeImageUrl(seo.ogImage)) next.seo.ogImage = seo.ogImage.trim();
  }
  if (Array.isArray(raw.navigation)) {
    next.navigation = raw.navigation.slice(0, 10).map((item, idx) => {
      const o = item as Record<string, unknown>;
      return {
        id: isSafeString(o.id, 32) || `nav-${idx}`,
        label: isSafeString(o.label, 32) || 'Link',
        target: isSafeString(o.target, 32) || 'catalog',
        department: ['all', 'men', 'women', 'unisex'].includes(String(o.department))
          ? (o.department as ProductDepartment | 'all')
          : 'all',
        category: isSafeString(o.category, 32) || 'all',
        enabled: o.enabled !== false,
      };
    });
  }
  if (Array.isArray(raw.collections)) {
    next.collections = raw.collections.slice(0, 8).map((item, idx) => {
      const o = item as Record<string, unknown>;
      const img = typeof o.image === 'string' && isSafeImageUrl(o.image) ? o.image.trim() : base.collections[0]?.image || '';
      return {
        id: isSafeString(o.id, 32) || `col-${idx}`,
        title: isSafeString(o.title, 60) || 'Collection',
        subtitle: isSafeString(o.subtitle, 160),
        department: ['all', 'men', 'women', 'unisex'].includes(String(o.department))
          ? (o.department as ProductDepartment | 'all')
          : 'all',
        category: isSafeString(o.category, 32) || 'all',
        image: img,
        imagePosition: isSafeString(o.imagePosition, 40) || 'object-top',
        enabled: o.enabled !== false,
      };
    });
  }
  if (Array.isArray(raw.sections)) {
    const allowedIds = ['hero', 'departments', 'new-arrivals', 'best-sellers', 'trending', 'essentials', 'story', 'newsletter'];
    next.sections = raw.sections
      .filter((s) => s && typeof s === 'object' && allowedIds.includes(String((s as Record<string, unknown>).id)))
      .map((s, idx) => {
        const o = s as Record<string, unknown>;
        return {
          id: o.id as SiteConfig['sections'][number]['id'],
          label: isSafeString(o.label, 60) || String(o.id),
          enabled: o.enabled !== false,
          order: Number.isFinite(Number(o.order)) ? Number(o.order) : idx + 1,
        };
      })
      .sort((a, b) => a.order - b.order);
  }
  return next;
}

function buildFinanceSummary(rangeDays: number | null) {
  const cutoff = rangeDays ? Date.now() - rangeDays * 86400000 : 0;
  const allOrders = Array.from(ordersStore.values()).filter((o) =>
    rangeDays ? new Date(o.createdAt).getTime() >= cutoff : true
  );
  const nonCancelled = allOrders.filter((o) => o.orderStatus !== 'Cancelled');
  const grossRevenue = nonCancelled.reduce((s, o) => s + o.subtotal, 0);
  const discounts = nonCancelled.reduce((s, o) => s + o.discount, 0);
  const shippingCollected = nonCancelled.reduce((s, o) => s + o.shipping, 0);
  const taxCollected = nonCancelled.reduce((s, o) => s + o.taxAmount, 0);
  const codFees = nonCancelled.reduce((s, o) => s + o.codFee, 0);
  const refunds = allOrders.reduce((s, o) => s + (o.refundAmount || 0), 0);
  const netSales = Math.max(
    0,
    nonCancelled.reduce((s, o) => s + o.total, 0) - refunds
  );

  let costTrackedRevenue = 0;
  let totalCostKnown = 0;
  let itemsWithCost = 0;
  const productPerf = new Map<string, { productId: string; name: string; sku: string; units: number; revenue: number }>();

  for (const o of nonCancelled) {
    for (const item of o.items) {
      const rev = item.unitPrice * item.quantity;
      const cur = productPerf.get(item.productId) || {
        productId: item.productId,
        name: item.name,
        sku: item.sku,
        units: 0,
        revenue: 0,
      };
      cur.units += item.quantity;
      cur.revenue += rev;
      productPerf.set(item.productId, cur);
      const prod = productsStore.get(item.productId);
      if (prod && typeof prod.costPrice === 'number' && prod.costPrice > 0) {
        costTrackedRevenue += rev;
        totalCostKnown += prod.costPrice * item.quantity;
        itemsWithCost += item.quantity;
      }
    }
  }

  const byPaymentMethod = {
    cod: nonCancelled.filter((o) => o.paymentMethod === 'cod').reduce((s, o) => s + o.total, 0),
    online: nonCancelled
      .filter((o) => o.paymentMethod === 'razorpay' || o.paymentMethod === 'upi')
      .reduce((s, o) => s + o.total, 0),
  };

  // Daily trend buckets
  const bucketMap = new Map<string, { date: string; revenue: number; orders: number }>();
  for (const o of nonCancelled) {
    const day = o.createdAt.slice(0, 10);
    const b = bucketMap.get(day) || { date: day, revenue: 0, orders: 0 };
    b.revenue += o.total;
    b.orders += 1;
    bucketMap.set(day, b);
  }
  const trend = Array.from(bucketMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  return {
    totalOrders: allOrders.length,
    activeOrders: nonCancelled.length,
    grossRevenue,
    discounts,
    shippingCollected,
    taxCollected,
    codFees,
    refunds,
    netSales,
    byPaymentMethod,
    estimatedGrossMargin:
      itemsWithCost > 0 ? costTrackedRevenue - totalCostKnown : null,
    costTrackedItems: itemsWithCost,
    topProducts: Array.from(productPerf.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8),
    trend,
  };
}

function buildOverviewMetrics(rangeDays: number | null) {
  const orders = Array.from(ordersStore.values());
  const cutoff = rangeDays ? Date.now() - rangeDays * 86400000 : 0;
  const scopedOrders = rangeDays
    ? orders.filter((o) => new Date(o.createdAt).getTime() >= cutoff)
    : orders;
  const todayStr = new Date().toISOString().slice(0, 10);
  const monthStr = todayStr.slice(0, 7);

  const nonCancelled = (list: StoredOrder[]) => list.filter((o) => o.orderStatus !== 'Cancelled');
  const totalRevenue = nonCancelled(orders).reduce((s, o) => s + o.total - (o.refundAmount || 0), 0);
  const todayRevenue = nonCancelled(orders.filter((o) => o.createdAt.startsWith(todayStr))).reduce(
    (s, o) => s + o.total - (o.refundAmount || 0),
    0
  );
  const monthlyRevenue = nonCancelled(orders.filter((o) => o.createdAt.startsWith(monthStr))).reduce(
    (s, o) => s + o.total - (o.refundAmount || 0),
    0
  );

  const countByStatus = (status: OrderLifecycleStatus) =>
    scopedOrders.filter((o) => o.orderStatus === status).length;

  const products = Array.from(productsStore.values());
  const lowStockProducts = products.filter((p) => p.stockQty > 0 && p.stockQty <= p.lowStockThreshold);
  const outOfStockProducts = products.filter((p) => p.stockQty === 0 || !p.inStock);

  const customers = Array.from(usersStore.values());
  const newCustomers = rangeDays
    ? customers.filter((c) => new Date(c.createdAt).getTime() >= cutoff).length
    : customers.length;

  const finance = buildFinanceSummary(rangeDays);

  return {
    kpis: {
      totalRevenue,
      todayRevenue,
      monthlyRevenue,
      totalOrders: scopedOrders.length,
      pendingOrders: countByStatus('Pending') + countByStatus('Confirmed'),
      processingOrders: countByStatus('Processing') + countByStatus('Packed'),
      shippedOrders: countByStatus('Shipped'),
      deliveredOrders: countByStatus('Delivered'),
      cancelledOrders: countByStatus('Cancelled'),
      returnOrders: countByStatus('Return requested') + countByStatus('Returned'),
      totalCustomers: customers.length,
      newCustomers,
      totalProducts: products.length,
      lowStockCount: lowStockProducts.length,
      outOfStockCount: outOfStockProducts.length,
      totalEmployees: employeesStore.size,
      activeEmployees: Array.from(employeesStore.values()).filter((e) => e.active).length,
      openTickets: Array.from(ticketsStore.values()).filter((t) => t.status === 'open' || t.status === 'in_progress').length,
    },
    trend: finance.trend,
    bestSellingProducts: finance.topProducts,
    recentOrders: orders
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 6),
    recentCustomers: customers
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 6)
      .map(serializeCustomer),
    lowStockAlerts: [...outOfStockProducts, ...lowStockProducts].slice(0, 8).map((p) => ({
      id: p.id,
      sku: p.sku,
      name: p.name,
      stockQty: p.stockQty,
      lowStockThreshold: p.lowStockThreshold,
      inStock: p.inStock,
    })),
  };
}

// =========================================================================
// Express Application Setup
// =========================================================================
async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Baseline security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // --- PUBLIC STOREFRONT ENDPOINTS ---
  app.get('/api/config/status', (_req: Request, res: Response) => {
    res.json({
      razorpayConfigured: isRazorpayConfigured(),
      newsletterConfigured: isNewsletterConfigured(),
      emailServiceConfigured: isEmailServiceConfigured(),
      whatsappCloudConfigured: isWhatsAppCloudConfigured(),
      codEnabled: storeSettings.codEnabled,
      upiEnabled: storeSettings.upiEnabled && isRazorpayConfigured(),
      cardGatewayEnabled: storeSettings.cardGatewayEnabled && isRazorpayConfigured(),
      gatewayMode: storeSettings.gatewayMode,
      freeShippingThreshold: storeSettings.freeShippingThreshold,
      standardShippingFee: storeSettings.standardShippingFee,
      codFee: storeSettings.codFee,
      taxPercent: storeSettings.taxPercent,
      supportEmail: storeSettings.supportEmail || null,
      maintenanceMode: storeSettings.maintenanceMode,
      maintenanceMessage: storeSettings.maintenanceMessage,
    });
  });

  app.get('/api/store/state', (_req: Request, res: Response) => {
    const published = Array.from(productsStore.values()).filter((p) => p.status === 'published');
    res.json({
      siteConfig: publishedSiteConfig,
      maintenanceMode: storeSettings.maintenanceMode,
      maintenanceMessage: storeSettings.maintenanceMessage,
      settings: {
        announcement: publishedSiteConfig.announcement.enabled ? publishedSiteConfig.announcement.text : '',
        freeShippingThreshold: storeSettings.freeShippingThreshold,
        standardShippingFee: storeSettings.standardShippingFee,
        codEnabled: storeSettings.codEnabled,
        codFee: storeSettings.codFee,
        taxPercent: storeSettings.taxPercent,
        taxInclusive: storeSettings.taxInclusive,
        whatsappNumber: storeSettings.whatsappNumber,
      },
      products: published,
      activeCouponsHint: Array.from(couponsStore.values())
        .filter((c) => c.active)
        .map((c) => ({ code: c.code, description: c.description, minSubtotal: c.minSubtotal })),
    });
  });

  app.get('/api/store/products/:productId/reviews', (req: Request, res: Response) => {
    const productId = isSafeString(req.params.productId, 32).toLowerCase();
    const approved = Array.from(reviewsStore.values())
      .filter((r) => r.productId === productId && r.approved)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ reviews: approved });
  });

  app.post('/api/store/products/:productId/reviews', (req: Request, res: Response) => {
    const session = getCustomerSession(req);
    const productId = isSafeString(req.params.productId, 32).toLowerCase();
    const product = productsStore.get(productId);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const customerName = isSafeString(req.body?.customerName || session?.fullName, 80);
    const customerEmail = isSafeString(req.body?.customerEmail || session?.email, 160).toLowerCase();
    const rating = Math.min(5, Math.max(1, Math.round(Number(req.body?.rating) || 5)));
    const title = isSafeString(req.body?.title, 100);
    const comment = isSafeString(req.body?.comment, 800);
    if (!customerName || !isValidEmail(customerEmail) || comment.length < 6) {
      res.status(400).json({ error: 'Please complete your name, email, and review comment.' });
      return;
    }
    const verifiedPurchase = Array.from(ordersStore.values()).some(
      (o) => o.customer.email === customerEmail && o.items.some((i) => i.productId === productId)
    );
    const review: ProductReview = {
      id: `REV-${Date.now().toString(36).toUpperCase().slice(-5)}-${crypto.randomInt(100, 999)}`,
      productId,
      productName: product.name,
      customerName,
      customerEmail,
      rating,
      title: title || 'Customer Review',
      comment,
      verifiedPurchase,
      approved: false, // Moderation queue
      createdAt: new Date().toISOString(),
    };
    reviewsStore.set(review.id, review);
    addNotification('ticket', 'New Review Pending Moderation', `${customerName} reviewed ${product.name}.`, 'admin');
    res.status(201).json({
      review,
      message: 'Thank you. Your review has been submitted for moderation.',
    });
  });

  app.post('/api/coupons/validate', (req: Request, res: Response) => {
    const code = isSafeString(req.body?.code, 32).toUpperCase();
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    const session = getCustomerSession(req);
    const normalized: StoredOrder['items'] = [];
    let subtotal = 0;
    for (const entry of rawItems) {
      const pid = isSafeString((entry as Record<string, unknown>)?.productId, 32).toLowerCase();
      const qty = Math.max(1, Math.min(10, Math.round(Number((entry as Record<string, unknown>)?.quantity) || 1)));
      const p = productsStore.get(pid);
      if (p) {
        normalized.push({ productId: p.id, sku: p.sku, name: p.name, size: 'M', color: 'Default', quantity: qty, unitPrice: p.price });
        subtotal += p.price * qty;
      }
    }
    const result = validateAndComputeCoupon(code, normalized, subtotal, session?.email);
    if (result.error) {
      res.status(400).json({ valid: false, error: result.error });
      return;
    }
    res.json({
      valid: true,
      code,
      discount: result.discount,
      freeShipping: result.freeShipping,
      description: result.coupon?.description || '',
    });
  });

  app.post('/api/pincode/check', (req: Request, res: Response) => {
    const pinCode = isSafeString(req.body?.pinCode, 10);
    if (!isValidIndianPin(pinCode)) {
      res.status(400).json({ error: 'Please enter a valid 6-digit Indian PIN code.' });
      return;
    }
    const metroPrefixes = ['11', '40', '56', '50', '60', '70', '38', '41'];
    const isMetro = metroPrefixes.some((prefix) => pinCode.startsWith(prefix));
    res.json({
      serviceable: true,
      pinCode,
      estimatedDays: isMetro ? '3–5 business days' : '5–8 business days',
      codAvailable: storeSettings.codEnabled,
      estimateNotice: 'Estimated schedule · Connect a courier API (e.g., Shiprocket) for live ETAs.',
    });
  });

  app.post('/api/support/tickets', (req: Request, res: Response) => {
    const session = getCustomerSession(req);
    const customerName = isSafeString(req.body?.name || session?.fullName, 100);
    const customerEmail = isSafeString(req.body?.email || session?.email, 160).toLowerCase();
    const orderId = isSafeString(req.body?.orderId, 40).toUpperCase() || undefined;
    const subject = isSafeString(req.body?.subject, 140);
    const message = isSafeString(req.body?.message, 1500);
    if (customerName.length < 2 || !isValidEmail(customerEmail) || subject.length < 3 || message.length < 6) {
      res.status(400).json({ error: 'Please fill in your name, email, subject, and message.' });
      return;
    }
    const now = new Date().toISOString();
    const ticket: SupportTicket = {
      id: `TKT-${Date.now().toString(36).toUpperCase().slice(-5)}-${crypto.randomInt(100, 999)}`,
      customerName,
      customerEmail,
      orderId,
      subject,
      status: 'open',
      priority: orderId ? 'high' : 'medium',
      messages: [{ sender: 'customer', senderName: customerName, body: message, createdAt: now }],
      createdAt: now,
      updatedAt: now,
    };
    ticketsStore.set(ticket.id, ticket);
    addNotification('ticket', 'New Support Request', `${customerName}: ${subject}`, 'admin');
    res.status(201).json({ ticket, message: `Support ticket ${ticket.id} created. Our team will respond shortly.` });
  });

  app.post('/api/newsletter/subscribe', async (req: Request, res: Response) => {
    const email = isSafeString(req.body?.email, 160).toLowerCase();
    const consent = req.body?.consent === true;
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (!consent) {
      res.status(400).json({ error: 'Please confirm privacy consent before subscribing.' });
      return;
    }
    const webhookUrl = process.env.NEWSLETTER_WEBHOOK_URL?.trim();
    if (!webhookUrl || !isSafeHttpsUrl(webhookUrl)) {
      newsletterStore.set(email, {
        email,
        consentedAt: new Date().toISOString(),
        source: 'storefront',
        syncedToEsp: false,
      });
      res.status(202).json({
        subscribed: false,
        mode: 'pending_integration',
        message: 'Saved in the admin subscriber list. Connect NEWSLETTER_WEBHOOK_URL to activate automated email dispatch.',
      });
      return;
    }
    try {
      const upstream = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, source: 'auverine-storefront', consentedAt: new Date().toISOString() }),
        signal: AbortSignal.timeout(10000),
      });
      newsletterStore.set(email, {
        email,
        consentedAt: new Date().toISOString(),
        source: 'storefront',
        syncedToEsp: upstream.ok,
      });
      if (!upstream.ok) {
        res.status(502).json({ error: 'Newsletter provider could not complete subscription.' });
        return;
      }
      res.json({ subscribed: true, mode: 'live', message: 'Welcome to AUVERINE. You are subscribed to private dispatches.' });
    } catch {
      res.status(502).json({ error: 'Unable to reach newsletter service at this moment.' });
    }
  });

  // --- CUSTOMER AUTHENTICATION & ACCOUNT ---
  app.post('/api/auth/register', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    const fullName = isSafeString(req.body?.fullName, 100);
    const email = isSafeString(req.body?.email, 160).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const phone = isSafeString(req.body?.phone, 24);
    if (fullName.length < 2) {
      res.status(400).json({ error: 'Please enter your full name.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be at least 8 characters.' });
      return;
    }
    if (usersStore.has(email)) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const user: StoredUser = {
      id: `usr_${crypto.randomBytes(8).toString('hex')}`,
      fullName,
      email,
      phone,
      salt,
      passwordHash: hashPassword(password, salt),
      provider: 'email',
      emailVerified: false,
      suspended: false,
      notes: [],
      addresses: [],
      createdAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
    };
    usersStore.set(email, user);
    appendAuditLog(auditLogs, {
      actorId: user.id,
      actorName: user.fullName,
      actorRole: 'customer',
      ip,
      action: 'customer.register',
      target: email,
      details: 'New customer registered',
      severity: 'info',
    });
    const token = createCustomerSession(req, res, user);
    res.status(201).json({
      token,
      user: { id: user.id, fullName: user.fullName, email: user.email, phone: user.phone, emailVerified: user.emailVerified },
      emailVerificationNote: isEmailServiceConfigured()
        ? 'Verification email queued.'
        : 'Connect SMTP/RESEND_API_KEY on the server to send live email verification links.',
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    const email = isSafeString(req.body?.email, 160).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!isValidEmail(email) || !password) {
      res.status(400).json({ error: 'Please enter both your email and password.' });
      return;
    }
    const lockKey = `cust:${ip}:${email}`;
    const lock = checkLoginLockout(lockKey);
    if (lock.locked) {
      res.status(429).json({
        error: `Too many failed attempts. Please wait ${Math.ceil(lock.retryAfterSec / 60)} minute(s) before trying again.`,
      });
      return;
    }
    const user = usersStore.get(email);
    if (!user || !verifyPassword(password, user.salt, user.passwordHash)) {
      recordFailedLogin(lockKey);
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (user.suspended) {
      res.status(403).json({
        error: user.suspendReason
          ? `Account suspended: ${user.suspendReason}`
          : 'This account has been suspended. Contact support.',
      });
      return;
    }
    clearFailedLogins(lockKey);
    user.lastLoginAt = new Date().toISOString();
    const token = createCustomerSession(req, res, user);
    res.json({
      token,
      user: { id: user.id, fullName: user.fullName, email: user.email, phone: user.phone || '', emailVerified: user.emailVerified },
    });
  });

  app.post('/api/auth/forgot-password', (req: Request, res: Response) => {
    const email = isSafeString(req.body?.email, 160).toLowerCase();
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    res.status(isEmailServiceConfigured() ? 200 : 202).json({
      sent: isEmailServiceConfigured(),
      message: isEmailServiceConfigured()
        ? 'If an account matches this email, password reset instructions will be sent.'
        : 'Password reset emails require an email provider (SMTP/Resend) configured on the server. Reach support via WhatsApp +91 84558 05426 for assistance.',
    });
  });

  app.post('/api/auth/google', async (req: Request, res: Response) => {
    if (!firebaseAdminApp) {
      res.status(503).json({ error: 'Google Sign-In is not configured on this server yet.' });
      return;
    }
    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    if (!idToken || idToken.length > 8192) {
      res.status(400).json({ error: 'Missing Google sign-in token.' });
      return;
    }
    try {
      const decoded = await getAdminAuth(firebaseAdminApp).verifyIdToken(idToken);
      const email = typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : '';
      if (!email || decoded.email_verified !== true) {
        res.status(401).json({ error: 'Google account email must be verified before signing in.' });
        return;
      }
      const existing = usersStore.get(email);
      if (existing?.suspended) {
        res.status(403).json({ error: 'This account has been suspended. Contact support.' });
        return;
      }
      const fullName =
        isSafeString(decoded.name, 100) ||
        email.split('@')[0]?.replace(/[._-]+/g, ' ') ||
        'AUVERINE Member';
      const user: StoredUser = existing || {
        id: `ggl_${decoded.uid.slice(0, 28)}`,
        fullName,
        email,
        salt: '',
        passwordHash: '',
        provider: 'google',
        emailVerified: true,
        suspended: false,
        notes: [],
        addresses: [],
        createdAt: new Date().toISOString(),
      };
      user.lastLoginAt = new Date().toISOString();
      user.emailVerified = true;
      usersStore.set(email, user);
      const token = createCustomerSession(req, res, user);
      res.json({
        token,
        user: { id: user.id, fullName: user.fullName, email: user.email, phone: user.phone || '', emailVerified: true },
      });
    } catch {
      res.status(401).json({ error: 'Google sign-in could not be verified. Please try again.' });
    }
  });

  app.get('/api/auth/me', (req: Request, res: Response) => {
    const session = getCustomerSession(req);
    if (!session) {
      res.status(401).json({ error: 'Not signed in.' });
      return;
    }
    const user = usersStore.get(session.email);
    res.json({
      user: {
        id: session.userId,
        fullName: user?.fullName || session.fullName,
        email: session.email,
        phone: user?.phone || '',
        emailVerified: user?.emailVerified || false,
        addresses: user?.addresses || [],
      },
    });
  });

  app.patch('/api/auth/profile', (req: Request, res: Response) => {
    const session = getCustomerSession(req);
    if (!session) {
      res.status(401).json({ error: 'Not signed in.' });
      return;
    }
    const user = usersStore.get(session.email);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    if (typeof req.body?.fullName === 'string' && req.body.fullName.trim().length >= 2) {
      user.fullName = isSafeString(req.body.fullName, 100);
      session.fullName = user.fullName;
    }
    if (typeof req.body?.phone === 'string') {
      user.phone = isSafeString(req.body.phone, 24);
    }
    if (Array.isArray(req.body?.addresses)) {
      user.addresses = req.body.addresses.slice(0, 8).map((a: Record<string, unknown>, idx: number) => ({
        id: isSafeString(a.id, 32) || `addr-${idx}-${Date.now()}`,
        label: isSafeString(a.label, 30) || 'Home',
        fullName: isSafeString(a.fullName, 100),
        phone: isSafeString(a.phone, 24),
        street: isSafeString(a.street, 240),
        city: isSafeString(a.city, 80),
        state: isSafeString(a.state, 80),
        pinCode: isSafeString(a.pinCode, 10),
      })) as CustomerAddress[];
    }
    res.json({ user: serializeCustomer(user) });
  });

  app.get('/api/auth/orders', (req: Request, res: Response) => {
    const session = getCustomerSession(req);
    if (!session) {
      res.status(401).json({ error: 'Not signed in.' });
      return;
    }
    const myOrders = Array.from(ordersStore.values())
      .filter((o) => o.customer.email === session.email)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ orders: myOrders });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const token = extractToken(req, CUSTOMER_COOKIE_NAME);
    if (token) customerSessions.delete(token);
    clearAuthCookie(req, res, CUSTOMER_COOKIE_NAME);
    res.json({ ok: true });
  });

  // --- SUPER ADMIN AUTHENTICATION (/control-center/login) ---
  app.get('/api/admin/status', (_req: Request, res: Response) => {
    res.json({
      configured: isAdminConfigured(),
      envControlled: Boolean(getEnvAdminCredentials()),
      require2FAHint: storeSettings.require2FAHint,
    });
  });

  app.post('/api/admin/setup', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (getEnvAdminCredentials()) {
      res.status(403).json({ error: 'Admin credentials are configured via server environment variables.' });
      return;
    }
    if (claimedAdminCredential) {
      res.status(403).json({ error: 'Super Admin access has already been claimed. Please sign in.' });
      return;
    }
    const adminId = isSafeString(req.body?.adminId, 80).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (adminId.length < 3) {
      res.status(400).json({ error: 'Admin ID must be at least 3 characters.' });
      return;
    }
    if (password.length < 10 || password.length > 128) {
      res.status(400).json({ error: 'Super Admin password must be at least 10 characters.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    claimedAdminCredential = { adminId, salt, passwordHash: hashPassword(password, salt) };
    const { token, session } = createStaffSession(req, res, {
      actorType: 'admin',
      actorId: adminId,
      fullName: 'Super Administrator',
      role: 'super_admin',
      permissions: [...ALL_PERMISSIONS],
    });
    appendAuditLog(auditLogs, {
      actorId: adminId,
      actorName: 'Super Administrator',
      actorRole: 'super_admin',
      ip,
      action: 'admin.setup',
      target: 'control-center',
      details: 'Initial Super Admin credentials configured',
      severity: 'security',
    });
    res.status(201).json({
      token,
      admin: { actorId: session.actorId, fullName: session.fullName, role: session.role, permissions: session.permissions },
    });
  });

  app.post('/api/admin/login', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    const adminId = isSafeString(req.body?.adminId, 80).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!adminId || !password) {
      res.status(400).json({ error: 'Enter your Admin ID and password.' });
      return;
    }
    const lockKey = `admin:${ip}:${adminId}`;
    const lock = checkLoginLockout(lockKey);
    if (lock.locked) {
      appendAuditLog(auditLogs, {
        actorId: adminId,
        actorName: adminId,
        actorRole: 'unknown',
        ip,
        action: 'admin.login_blocked',
        target: 'control-center',
        details: `Account temporarily locked (${lock.retryAfterSec}s remaining)`,
        severity: 'security',
      });
      res.status(429).json({
        error: `Account temporarily locked after repeated failed attempts. Retry in ${Math.ceil(lock.retryAfterSec / 60)} minute(s).`,
      });
      return;
    }

    const envCreds = getEnvAdminCredentials();
    let valid = false;
    let resolvedId = adminId;

    if (envCreds) {
      valid = safeStringEqual(adminId, envCreds.adminId) && safeStringEqual(password, envCreds.password);
      resolvedId = envCreds.adminId;
    } else if (claimedAdminCredential) {
      valid =
        safeStringEqual(adminId, claimedAdminCredential.adminId) &&
        verifyPassword(password, claimedAdminCredential.salt, claimedAdminCredential.passwordHash);
      resolvedId = claimedAdminCredential.adminId;
    } else {
      res.status(403).json({
        code: 'SETUP_REQUIRED',
        error: 'Super Admin account has not been initialized yet.',
      });
      return;
    }

    if (!valid) {
      const attempt = recordFailedLogin(lockKey);
      appendAuditLog(auditLogs, {
        actorId: adminId,
        actorName: adminId,
        actorRole: 'unknown',
        ip,
        action: 'admin.login_failed',
        target: 'control-center',
        details: attempt.locked
          ? 'Lockout triggered after 5 failed attempts'
          : `Failed login (${attempt.remaining} attempts left)`,
        severity: 'security',
      });
      res.status(attempt.locked ? 429 : 401).json({
        error: attempt.locked
          ? 'Too many failed attempts. Account locked for 15 minutes.'
          : 'Invalid admin credentials.',
      });
      return;
    }

    clearFailedLogins(lockKey);
    const { token, session } = createStaffSession(req, res, {
      actorType: 'admin',
      actorId: resolvedId,
      fullName: 'Super Administrator',
      role: 'super_admin',
      permissions: [...ALL_PERMISSIONS],
    });
    appendAuditLog(auditLogs, {
      actorId: resolvedId,
      actorName: 'Super Administrator',
      actorRole: 'super_admin',
      ip,
      action: 'admin.login',
      target: 'control-center',
      details: 'Super Admin signed in',
      severity: 'info',
    });
    res.json({
      token,
      admin: { actorId: session.actorId, fullName: session.fullName, role: session.role, permissions: session.permissions },
    });
  });

  app.get('/api/admin/me', (req: Request, res: Response) => {
    const admin = getAdminSession(req);
    if (!admin) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }
    res.json({
      admin: { actorId: admin.actorId, fullName: admin.fullName, role: admin.role, permissions: admin.permissions },
    });
  });

  app.post('/api/admin/logout', (req: Request, res: Response) => {
    const admin = getAdminSession(req);
    const token = extractToken(req, ADMIN_COOKIE_NAME);
    if (token) adminSessions.delete(token);
    clearAuthCookie(req, res, ADMIN_COOKIE_NAME);
    if (admin) {
      appendAuditLog(auditLogs, {
        actorId: admin.actorId,
        actorName: admin.fullName,
        actorRole: admin.role,
        ip: getClientIp(req),
        action: 'admin.logout',
        target: 'control-center',
        details: 'Super Admin signed out',
        severity: 'info',
      });
    }
    res.json({ ok: true });
  });

  // --- EMPLOYEE / TEAM PORTAL AUTHENTICATION (/team-portal/login) ---
  app.post('/api/team/login', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    const employeeId = isSafeString(req.body?.employeeId, 40).toUpperCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!employeeId || !password) {
      res.status(400).json({ error: 'Enter your Employee ID and password.' });
      return;
    }
    const lockKey = `emp:${ip}:${employeeId}`;
    const lock = checkLoginLockout(lockKey);
    if (lock.locked) {
      res.status(429).json({
        error: `Account temporarily locked. Please retry in ${Math.ceil(lock.retryAfterSec / 60)} minute(s).`,
      });
      return;
    }
    const emp = employeesStore.get(employeeId);
    if (!emp || !verifyPassword(password, emp.salt, emp.passwordHash)) {
      const attempt = recordFailedLogin(lockKey);
      appendAuditLog(auditLogs, {
        actorId: employeeId,
        actorName: employeeId,
        actorRole: 'employee',
        ip,
        action: 'team.login_failed',
        target: 'team-portal',
        details: attempt.locked ? 'Employee login locked for 15 min' : 'Invalid employee credentials',
        severity: 'security',
      });
      res.status(attempt.locked ? 429 : 401).json({
        error: attempt.locked
          ? 'Too many failed attempts. Account locked for 15 minutes.'
          : 'Invalid Employee ID or password.',
      });
      return;
    }
    if (!emp.active) {
      res.status(403).json({ error: 'This employee account has been deactivated by the administrator.' });
      return;
    }
    clearFailedLogins(lockKey);
    emp.lastLoginAt = new Date().toISOString();
    const { token, session } = createStaffSession(req, res, {
      actorType: 'employee',
      actorId: emp.employeeId,
      fullName: emp.fullName,
      role: emp.role,
      permissions: emp.permissions,
    });
    appendAuditLog(auditLogs, {
      actorId: emp.employeeId,
      actorName: emp.fullName,
      actorRole: emp.role,
      ip,
      action: 'team.login',
      target: 'team-portal',
      details: `${ROLE_LABELS[emp.role]} signed into Team Portal`,
      severity: 'info',
    });
    res.json({
      token,
      employee: {
        ...serializeEmployee(emp),
        sessionExpiresAt: session.expiresAt,
      },
    });
  });

  app.get('/api/team/me', (req: Request, res: Response) => {
    const team = getTeamSession(req);
    if (!team) {
      res.status(401).json({ error: 'Employee authentication required.' });
      return;
    }
    const emp = employeesStore.get(team.actorId);
    if (!emp) {
      res.status(401).json({ error: 'Account unavailable.' });
      return;
    }
    const myTasks = Array.from(tasksStore.values()).filter((t) => t.assignedToId === emp.employeeId);
    const myNotifications = notificationsStore.filter(
      (n) => n.targetAudience === 'all_staff' || n.targetAudience === emp.employeeId
    );
    const myActivity = auditLogs.filter((l) => l.actorId === emp.employeeId).slice(0, 15);
    res.json({
      employee: serializeEmployee(emp),
      tasks: myTasks,
      notifications: myNotifications.slice(0, 20),
      recentActivity: myActivity,
    });
  });

  app.post('/api/team/logout', (req: Request, res: Response) => {
    const team = getTeamSession(req);
    const token = extractToken(req, TEAM_COOKIE_NAME);
    if (token) teamSessions.delete(token);
    clearAuthCookie(req, res, TEAM_COOKIE_NAME);
    if (team) {
      appendAuditLog(auditLogs, {
        actorId: team.actorId,
        actorName: team.fullName,
        actorRole: team.role,
        ip: getClientIp(req),
        action: 'team.logout',
        target: 'team-portal',
        details: 'Employee signed out',
        severity: 'info',
      });
    }
    res.json({ ok: true });
  });

  app.patch('/api/team/tasks/:taskId', (req: Request, res: Response) => {
    const staff = requireStaffPermission(req, res, 'tasks.own');
    if (!staff) return;
    const taskId = isSafeString(req.params.taskId, 32).toUpperCase();
    const task = tasksStore.get(taskId);
    if (!task) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    if (staff.actorType !== 'admin' && task.assignedToId !== staff.actorId) {
      res.status(403).json({ error: 'You can only update your own assigned tasks.' });
      return;
    }
    const nextStatus = req.body?.status;
    if (nextStatus === 'pending' || nextStatus === 'in_progress' || nextStatus === 'completed') {
      task.status = nextStatus;
      task.updatedAt = new Date().toISOString();
      appendAuditLog(auditLogs, {
        actorId: staff.actorId,
        actorName: staff.fullName,
        actorRole: staff.role,
        ip: getClientIp(req),
        action: 'task.status_update',
        target: taskId,
        details: `Marked "${task.title}" as ${nextStatus}`,
        severity: 'info',
      });
    }
    res.json({ task });
  });

  // =========================================================================
  // ADMIN-ONLY & RBAC MANAGEMENT API ROUTES
  // =========================================================================

  // Overview analytics (Super Admin)
  app.get('/api/admin/overview', (req: Request, res: Response) => {
    if (!requireAdmin(req, res)) return;
    const rangeParam = isSafeString(req.query.range, 16);
    const rangeDays =
      rangeParam === '1d' ? 1 : rangeParam === '7d' ? 7 : rangeParam === '30d' ? 30 : rangeParam === '90d' ? 90 : rangeParam === '365d' ? 365 : null;
    res.json(buildOverviewMetrics(rangeDays));
  });

  // Finance & Reports (Super Admin only)
  app.get('/api/admin/finance', (req: Request, res: Response) => {
    if (!requireAdmin(req, res)) return;
    const rangeParam = isSafeString(req.query.range, 16);
    const rangeDays =
      rangeParam === '1d' ? 1 : rangeParam === '7d' ? 7 : rangeParam === '30d' ? 30 : rangeParam === '90d' ? 90 : rangeParam === '365d' ? 365 : null;
    res.json(buildFinanceSummary(rangeDays));
  });

  app.get('/api/admin/finance/export.csv', (req: Request, res: Response) => {
    if (!requireAdmin(req, res)) return;
    const headers = ['Order ID', 'Date', 'Customer', 'Status', 'Payment', 'Subtotal', 'Discount', 'Shipping', 'Tax', 'COD Fee', 'Refund', 'Total'];
    const rows = Array.from(ordersStore.values())
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((o) =>
        [
          o.orderId,
          o.createdAt,
          o.customer.fullName,
          o.orderStatus,
          o.paymentMethod.toUpperCase(),
          o.subtotal,
          o.discount,
          o.shipping,
          o.taxAmount,
          o.codFee,
          o.refundAmount || 0,
          o.total,
        ]
          .map(csvEscape)
          .join(',')
      );
    const csv = [headers.map(csvEscape).join(','), ...rows].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="auverine-finance-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(csv);
  });

  // --- Products & Inventory (RBAC: products.view / products.edit / inventory.update) ---
  app.get('/api/manage/products', (req: Request, res: Response) => {
    const staff = getAnyStaffSession(req);
    if (!staff || (!hasPermission(staff, 'products.view') && !hasPermission(staff, 'inventory.view'))) {
      res.status(staff ? 403 : 401).json({ error: 'Access denied.' });
      return;
    }
    const q = isSafeString(req.query.q, 80).toLowerCase();
    let list = Array.from(productsStore.values());
    if (q) {
      list = list.filter(
        (p) =>
          p.id.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.name.toLowerCase().includes(q) ||
          p.categoryLabel.toLowerCase().includes(q)
      );
    }
    res.json({
      products: list,
      stockHistory: stockHistory.slice(0, 100),
      nextProductId: getNextProductId(),
    });
  });

  // Backward-compatible alias for Super Admin panel
  app.get('/api/admin/products', (req: Request, res: Response) => {
    if (!requireAdmin(req, res)) return;
    res.json({
      products: Array.from(productsStore.values()),
      stockHistory: stockHistory.slice(0, 100),
      nextProductId: getNextProductId(),
    });
  });

  app.post('/api/manage/products', (req: Request, res: Response) => {
    const staff = requireStaffPermission(req, res, 'products.edit');
    if (!staff) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const productId = isSafeString(body.id, 32).toLowerCase() || getNextProductId();
    if (!isSafeProductId(productId)) {
      res.status(400).json({ error: 'Product ID must be 3–32 lowercase alphanumeric/hyphen characters.' });
      return;
    }
    if (productsStore.has(productId)) {
      res.status(409).json({ error: `Product ID "${productId}" already exists.` });
      return;
    }
    const name = isSafeString(body.name, 120);
    if (name.length < 2) {
      res.status(400).json({ error: 'Enter a valid product title.' });
      return;
    }
    const price = Math.round(Number(body.price));
    if (!Number.isFinite(price) || price < 100 || price > 500000) {
      res.status(400).json({ error: 'Price must be between ₹100 and ₹5,00,000.' });
      return;
    }
    const parsed = parseProductPatch(body, price);
    if ('error' in parsed) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    const p = parsed.patch;
    const sizes = p.sizes && p.sizes.length > 0 ? p.sizes : ['XS', 'S', 'M', 'L', 'XL'];
    const sizeStock: Record<string, number> = {};
    const incomingSizeStock =
      body.sizeStock && typeof body.sizeStock === 'object' ? (body.sizeStock as Record<string, unknown>) : {};
    for (const sz of sizes) {
      const n = Math.round(Number(incomingSizeStock[sz]));
      sizeStock[sz] = Number.isFinite(n) && n >= 0 ? Math.min(n, 10000) : 8;
    }
    const totalStock = Object.values(sizeStock).reduce((a, b) => a + b, 0);
    const category = p.category || 'dresses';
    const created: ServerProduct = {
      id: productId,
      sku: p.sku || `SKU-${productId.toUpperCase()}`,
      slug: p.slug || slugify(name),
      name,
      subtitle: p.subtitle || `${CATEGORY_LABELS[category]} · AUVERINE`,
      department: p.department || 'unisex',
      category,
      categoryLabel: CATEGORY_LABELS[category],
      price,
      originalPrice: p.originalPrice,
      costPrice: p.costPrice,
      description: p.description || 'Crafted in limited runs from natural luxury fibres.',
      fabric: p.fabric || 'Natural luxury woven blend',
      care: p.care && p.care.length > 0 ? p.care : ['Dry clean recommended'],
      fitNote: p.fitNote || 'True to size.',
      sizes,
      colors: p.colors && p.colors.length > 0 ? p.colors : [{ name: 'Deep Forest', hex: '#183F32' }],
      images: p.images || [],
      imageAssets: p.imageAssets || [],
      videoUrl: p.videoUrl,
      imagePosition: p.imagePosition || 'object-top',
      atelierPlate: p.atelierPlate,
      tag: p.tag,
      status: p.status || 'published',
      stockQty: totalStock,
      lowStockThreshold: p.lowStockThreshold ?? 10,
      sizeStock,
      isNewArrival: p.isNewArrival ?? true,
      isBestSeller: p.isBestSeller ?? false,
      isTrending: p.isTrending ?? false,
      isEssential: p.isEssential ?? false,
      inStock: totalStock > 0,
      rating: 5.0,
      reviewCount: 0,
      createdAt: new Date().toISOString().slice(0, 10),
      keywords: p.keywords || [productId, ...name.toLowerCase().split(/\s+/)],
      seoTitle: p.seoTitle,
      seoDescription: p.seoDescription,
    };
    productsStore.set(productId, created);
    appendAuditLog(auditLogs, {
      actorId: staff.actorId,
      actorName: staff.fullName,
      actorRole: staff.role,
      ip: getClientIp(req),
      action: 'product.create',
      target: productId,
      details: `Created product "${created.name}" (${created.sku})`,
      severity: 'info',
    });
    res.status(201).json({ product: created, nextProductId: getNextProductId() });
  });

  app.patch('/api/manage/products/:productId', (req: Request, res: Response) => {
    const staff = requireStaffPermission(req, res, 'products.edit');
    if (!staff) return;
    const productId = isSafeString(req.params.productId, 32).toLowerCase();
    const product = productsStore.get(productId);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const parsed = parseProductPatch(body, product.price);
    if ('error' in parsed) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    const previousAssetIds = (product.imageAssets || []).map((a) => a.id);
    Object.assign(product, parsed.patch);
    if (body.sizeStock && typeof body.sizeStock === 'object') {
      const incoming = body.sizeStock as Record<string, unknown>;
      for (const sz of product.sizes) {
        if (incoming[sz] !== undefined) {
          const n = Math.round(Number(incoming[sz]));
          if (Number.isFinite(n) && n >= 0) product.sizeStock[sz] = Math.min(n, 10000);
        }
      }
      product.stockQty = Object.values(product.sizeStock).reduce((a, b) => a + b, 0);
      product.inStock = product.stockQty > 0;
    }
    // Remove orphaned cloud/local media files that are no longer referenced by any product or CMS
    if (parsed.patch.imageAssets !== undefined) {
      const nextIds = new Set((product.imageAssets || []).map((a) => a.id));
      const removedIds = previousAssetIds.filter((id) => !nextIds.has(id));
      if (removedIds.length > 0) {
        void cleanupUnreferencedAssetIds(removedIds);
      }
    }
    appendAuditLog(auditLogs, {
      actorId: staff.actorId,
      actorName: staff.fullName,
      actorRole: staff.role,
      ip: getClientIp(req),
      action: 'product.update',
      target: productId,
      details: `Updated "${product.name}"`,
      severity: 'info',
    });
    res.json({ product });
  });

  app.post('/api/manage/products/:productId/duplicate', (req: Request, res: Response) => {
    const staff = requireStaffPermission(req, res, 'products.edit');
    if (!staff) return;
    const productId = isSafeString(req.params.productId, 32).toLowerCase();
    const source = productsStore.get(productId);
    if (!source) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const newId = getNextProductId();
    const copy: ServerProduct = structuredClone(source);
    copy.id = newId;
    copy.sku = `SKU-${newId.toUpperCase()}`;
    copy.name = `${source.name} (Copy)`;
    copy.slug = slugify(copy.name);
    copy.status = 'draft';
    copy.createdAt = new Date().toISOString().slice(0, 10);
    productsStore.set(newId, copy);
    res.status(201).json({ product: copy, nextProductId: getNextProductId() });
  });

  app.post('/api/manage/products/bulk', (req: Request, res: Response) => {
    const staff = requireStaffPermission(req, res, 'products.edit');
    if (!staff) return;
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map((x: unknown) => isSafeString(x, 32).toLowerCase()) : [];
    const action = isSafeString(req.body?.action, 32);
    let updated = 0;
    for (const id of ids) {
      const p = productsStore.get(id);
      if (!p) continue;
      if (action === 'publish') p.status = 'published';
      else if (action === 'draft') p.status = 'draft';
      else if (action === 'archive') p.status = 'archived';
      else if (action === 'in_stock') p.inStock = true;
      else if (action === 'out_of_stock') p.inStock = false;
      else if (action === 'mark_bestseller') p.isBestSeller = true;
      else if (action === 'mark_new') p.isNewArrival = true;
      updated += 1;
    }
    appendAuditLog(auditLogs, {
      actorId: staff.actorId,
      actorName: staff.fullName,
      actorRole: staff.role,
      ip: getClientIp(req),
      action: 'product.bulk_edit',
      target: `${updated} items`,
      details: `Applied bulk action "${action}"`,
      severity: 'info',
    });
    res.json({ updated });
  });

  app.post('/api/manage/inventory/adjust', (req: Request, res: Response) => {
    const staff = requireStaffPermission(req, res, 'inventory.update');
    if (!staff) return;
    const productId = isSafeString(req.body?.productId, 32).toLowerCase();
    const product = productsStore.get(productId);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const change = Math.round(Number(req.body?.change));
    const size = isSafeString(req.body?.size, 16) || undefined;
    const reason = isSafeString(req.body?.reason, 160) || 'Manual stock adjustment';
    if (!Number.isFinite(change) || change === 0 || Math.abs(change) > 5000) {
      res.status(400).json({ error: 'Enter a valid non-zero quantity adjustment.' });
      return;
    }
    const result = adjustProductStock(product, change, reason, staff.fullName, size);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    appendAuditLog(auditLogs, {
      actorId: staff.actorId,
      actorName: staff.fullName,
      actorRole: staff.role,
      ip: getClientIp(req),
      action: 'inventory.adjust',
      target: product.sku,
      details: `${change > 0 ? `+${change}` : change}${size ? ` (${size})` : ''} — ${reason}`,
      severity: 'info',
    });
    res.json({ product, stockHistory: stockHistory.slice(0, 60) });
  });

  app.delete('/api/admin/products/:productId', async (req: Request, res: Response) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const productId = isSafeString(req.params.productId, 32).toLowerCase();
    const target = productsStore.get(productId);
    if (!target) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const assetIdsToCheck = (target.imageAssets || []).map((a) => a.id);
    productsStore.delete(productId);
    const cleanedFiles = await cleanupUnreferencedAssetIds(assetIdsToCheck);
    appendAuditLog(auditLogs, {
      actorId: admin.actorId,
      actorName: admin.fullName,
      actorRole: admin.role,
      ip: getClientIp(req),
      action: 'product.delete',
      target: productId,
      details: `Deleted "${target.name}" (${cleanedFiles} unreferenced image asset${cleanedFiles === 1 ? '' : 's'} removed from storage)`,
      severity: 'warning',
    });
    res.json({ deleted: true, productId, cleanedMediaCount: cleanedFiles });
  });

  // =========================================================================
  // Product Image Upload, Optimization & Management APIs
  // =========================================================================
  const uploadMiddleware = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: 25 * 1024 * 1024, // Hard ceiling; dynamic admin limit enforced immediately below
      files: 12,
    },
  });

  // Public serving endpoint for local-disk fallback media (strict path confinement + immutable cache)
  app.get('/api/media/:assetId/:filename', (req: Request, res: Response) => {
    const assetId = isSafeString(req.params.assetId, 48);
    const filename = isSafeString(req.params.filename, 32);
    const filePath = resolveLocalMediaFile(assetId, filename);
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).end();
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const ct =
      ext === '.webp'
        ? 'image/webp'
        : ext === '.png'
        ? 'image/png'
        : 'image/jpeg';
    res.setHeader('Content-Type', ct);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(filePath);
  });

  // Media policy & active storage info for authenticated staff with products.edit/view
  app.get('/api/manage/media/config', (req: Request, res: Response) => {
    const staff = getAnyStaffSession(req);
    if (!staff || (!hasPermission(staff, 'products.view') && !hasPermission(staff, 'products.edit'))) {
      res.status(staff ? 403 : 401).json({ error: 'Access denied.' });
      return;
    }
    res.json({
      mediaSettings: storeSettings.mediaSettings,
      storage: getMediaStorageInfo(),
    });
  });

  // Upload one or more product images (RBAC: products.edit or cms.manage)
  app.post('/api/manage/media/upload', (req: Request, res: Response) => {
    const staff = getAnyStaffSession(req);
    if (!staff || (!hasPermission(staff, 'products.edit') && !hasPermission(staff, 'cms.manage'))) {
      res.status(staff ? 403 : 401).json({ error: 'Unauthorized: product media upload requires edit permissions.' });
      return;
    }

    uploadMiddleware.array('files', 12)(req, res, async (multerErr: unknown) => {
      if (multerErr) {
        const msg =
          multerErr instanceof multer.MulterError && multerErr.code === 'LIMIT_FILE_SIZE'
            ? 'File exceeds maximum allowed upload limit (25 MB hard ceiling).'
            : multerErr instanceof Error
            ? multerErr.message
            : 'Invalid multipart upload.';
        res.status(400).json({ error: msg });
        return;
      }

      const files = Array.isArray(req.files) ? (req.files as Express.Multer.File[]) : [];
      if (files.length === 0) {
        res.status(400).json({ error: 'No image files received.' });
        return;
      }

      const policy = storeSettings.mediaSettings;
      const maxBytes = policy.maxFileSizeMb * 1024 * 1024;
      const productHint = isSafeString(req.body?.productId, 32) || 'catalog';
      const defaultColor = isSafeString(req.body?.colorName, 48) || undefined;
      let altTexts: string[] = [];
      let colorNames: string[] = [];
      try {
        if (typeof req.body?.altTexts === 'string') {
          const parsed = JSON.parse(req.body.altTexts);
          if (Array.isArray(parsed)) altTexts = parsed.map((x) => isSafeString(x, 160));
        }
        if (typeof req.body?.colorNames === 'string') {
          const parsed = JSON.parse(req.body.colorNames);
          if (Array.isArray(parsed)) colorNames = parsed.map((x) => isSafeString(x, 48));
        }
      } catch {
        // Ignore malformed optional metadata arrays
      }

      const uploaded: ProductImageAsset[] = [];
      const errors: Array<{ filename: string; error: string }> = [];

      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        const safeName = isSafeString(file.originalname, 120) || `image-${i + 1}`;
        if (file.size <= 0) {
          errors.push({ filename: safeName, error: 'File is empty.' });
          continue;
        }
        if (file.size > maxBytes) {
          errors.push({
            filename: safeName,
            error: `File is ${(file.size / (1024 * 1024)).toFixed(1)} MB — exceeds Admin limit of ${policy.maxFileSizeMb} MB.`,
          });
          continue;
        }
        try {
          const stored = await processAndStoreImage({
            buffer: file.buffer,
            originalFilename: safeName,
            altText: altTexts[i] || '',
            colorName: colorNames[i] || defaultColor,
            productHint,
            uploadedBy: staff.actorId,
            settings: policy,
            firebaseAdminApp,
          });
          mediaAssetsStore.set(stored.assetId, stored);
          uploaded.push(stored.asset);
        } catch (err) {
          errors.push({
            filename: safeName,
            error: err instanceof Error ? err.message : 'Failed to validate or optimize image.',
          });
        }
      }

      if (uploaded.length === 0) {
        res.status(400).json({
          error: errors[0]?.error || 'No images could be uploaded.',
          errors,
        });
        return;
      }

      appendAuditLog(auditLogs, {
        actorId: staff.actorId,
        actorName: staff.fullName,
        actorRole: staff.role,
        ip: getClientIp(req),
        action: 'media.upload',
        target: productHint,
        details: `Uploaded ${uploaded.length} optimized image${uploaded.length === 1 ? '' : 's'} via ${uploaded[0].storageProvider} storage${errors.length ? ` (${errors.length} rejected)` : ''}`,
        severity: 'info',
      });

      res.status(201).json({
        assets: uploaded,
        errors,
        storage: getMediaStorageInfo(),
      });
    });
  });

  // Delete an uploaded image asset if no longer referenced by any product or CMS config
  app.delete('/api/manage/media/:assetId', async (req: Request, res: Response) => {
    const staff = getAnyStaffSession(req);
    if (!staff || (!hasPermission(staff, 'products.edit') && !hasPermission(staff, 'cms.manage'))) {
      res.status(staff ? 403 : 401).json({ error: 'Access denied.' });
      return;
    }
    const assetId = isSafeString(req.params.assetId, 48);
    const excludeProductId = isSafeString(req.query.excludeProductId, 32).toLowerCase() || undefined;
    const obj = mediaAssetsStore.get(assetId);
    if (!obj) {
      res.json({ deleted: false, reason: 'not_found' });
      return;
    }
    if (isAssetReferencedAnywhere(assetId, excludeProductId)) {
      res.json({ deleted: false, reason: 'still_referenced' });
      return;
    }
    await deleteStoredMediaObject(obj, firebaseAdminApp);
    mediaAssetsStore.delete(assetId);
    appendAuditLog(auditLogs, {
      actorId: staff.actorId,
      actorName: staff.fullName,
      actorRole: staff.role,
      ip: getClientIp(req),
      action: 'media.delete',
      target: assetId,
      details: `Removed unreferenced image asset from ${obj.storageProvider} storage`,
      severity: 'info',
    });
    res.json({ deleted: true, assetId });
  });

  // --- Orders Management (RBAC: orders.view / orders.update / orders.refund / orders.delete) ---
  app.get('/api/manage/orders', (req: Request, res: Response) => {
    const staff = requireStaffPermission(req, res, 'orders.view');
    if (!staff) return;
    const orders = Array.from(ordersStore.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    res.json({ orders });
  });

  app.get('/api/admin/orders', (req: Request, res: Response) => {
    if (!requireAdmin(req, res)) return;
    const orders = Array.from(ordersStore.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    res.json({ orders });
  });

  app.patch('/api/manage/orders/:orderId', (req: Request, res: Response) => {
    const staff = requireStaffPermission(req, res, 'orders.update');
    if (!staff) return;
    const orderId = isSafeString(req.params.orderId, 40).toUpperCase();
    const order = ordersStore.get(orderId);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const allowedStatuses: OrderLifecycleStatus[] = [
      'Pending', 'Confirmed', 'Processing', 'Packed', 'Shipped', 'Delivered',
      'Cancelled', 'Return requested', 'Returned', 'Refund processing', 'Refunded',
    ];
    const allowedPayStatuses: OrderPaymentStatus[] = [
      'cod_pending', 'awaiting_payment', 'paid', 'refund_processing', 'refunded',
    ];

    const prevStatus = order.orderStatus;
    if (typeof req.body?.orderStatus === 'string') {
      const next = req.body.orderStatus as OrderLifecycleStatus;
      if (allowedStatuses.includes(next)) {
        if (['Refund processing', 'Refunded'].includes(next) && !hasPermission(staff, 'orders.refund')) {
          res.status(403).json({ error: 'Only Super Admin can process refunds.' });
          return;
        }
        order.orderStatus = next;
        if (next === 'Cancelled' && order.stockDeducted) {
          for (const item of order.items) {
            const p = productsStore.get(item.productId);
            if (p) adjustProductStock(p, item.quantity, `Order ${order.orderId} cancelled — restocked`, staff.fullName, item.size);
          }
          order.stockDeducted = false;
        }
        if (prevStatus !== next) {
          order.statusHistory.push({
            status: next,
            note: isSafeString(req.body?.note, 200) || `Status updated to ${next}`,
            actor: staff.fullName,
            timestamp: new Date().toISOString(),
          });
        }
      }
    }
    if (typeof req.body?.paymentStatus === 'string') {
      const nextPay = req.body.paymentStatus as OrderPaymentStatus;
      if (allowedPayStatuses.includes(nextPay)) {
        if (['refund_processing', 'refunded'].includes(nextPay) && !hasPermission(staff, 'orders.refund')) {
          res.status(403).json({ error: 'Only Super Admin can modify refund payment status.' });
          return;
        }
        order.paymentStatus = nextPay;
      }
    }
    if (req.body?.refundAmount !== undefined && hasPermission(staff, 'orders.refund')) {
      const amt = Math.round(Number(req.body.refundAmount));
      if (Number.isFinite(amt) && amt >= 0 && amt <= order.total) order.refundAmount = amt;
    }
    if (typeof req.body?.courierName === 'string') order.courierName = isSafeString(req.body.courierName, 80);
    if (typeof req.body?.trackingNumber === 'string') order.trackingNumber = isSafeString(req.body.trackingNumber, 80);
    if (typeof req.body?.assignedTo === 'string' && staff.actorType === 'admin') {
      order.assignedTo = isSafeString(req.body.assignedTo, 40);
    }
    if (typeof req.body?.internalNotes === 'string') {
      order.internalNotes = isSafeString(req.body.internalNotes, 500);
    }
    if (req.body?.returnDecision === 'approve' || req.body?.returnDecision === 'reject') {
      if (order.returnRequest) {
        order.returnRequest.status = req.body.returnDecision === 'approve' ? 'approved' : 'rejected';
        order.returnRequest.adminNote = isSafeString(req.body?.note, 200);
      }
    }
    appendAuditLog(auditLogs, {
      actorId: staff.actorId,
      actorName: staff.fullName,
      actorRole: staff.role,
      ip: getClientIp(req),
      action: 'order.update',
      target: order.orderId,
      details: `Order status: ${order.orderStatus}${order.trackingNumber ? ` · AWB ${order.trackingNumber}` : ''}`,
      severity: 'info',
    });
    res.json({ order });
  });

  app.delete('/api/admin/orders/:orderId', (req: Request, res: Response) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const orderId = isSafeString(req.params.orderId, 40).toUpperCase();
    if (!ordersStore.delete(orderId)) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    appendAuditLog(auditLogs, {
      actorId: admin.actorId,
      actorName: admin.fullName,
      actorRole: admin.role,
      ip: getClientIp(req),
      action: 'order.delete',
      target: orderId,
      details: 'Deleted order record',
      severity: 'warning',
    });
    res.json({ deleted: true, orderId });
  });

  app.get('/api/manage/orders/:orderId/invoice', (req: Request, res: Response) => {
    const staff = requireStaffPermission(req, res, 'orders.view');
    if (!staff) return;
    const orderId = isSafeString(req.params.orderId, 40).toUpperCase();
    const order = ordersStore.get(orderId);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const html = buildInvoiceHtml(order, storeSettings.supportEmail, `+${storeSettings.whatsappNumber}`);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  });

  app.get('/api/admin/orders/export.csv', (req: Request, res: Response) => {
    if (!requireAdmin(req, res)) return;
    const headers = ['Order ID', 'Date', 'Customer', 'Phone', 'Email', 'City', 'PIN', 'Items', 'Total', 'Payment', 'Status', 'Courier', 'Tracking'];
    const rows = Array.from(ordersStore.values())
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((o) =>
        [
          o.orderId,
          o.createdAt,
          o.customer.fullName,
          o.customer.phone,
          o.customer.email,
          o.customer.city,
          o.customer.pinCode,
          o.items.map((i) => `${i.name} (${i.size}/${i.color}) x${i.quantity}`).join('; '),
          o.total,
          o.paymentMethod.toUpperCase(),
          o.orderStatus,
          o.courierName || '',
          o.trackingNumber || '',
        ]
          .map(csvEscape)
          .join(',')
      );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="auverine-orders-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send([headers.map(csvEscape).join(','), ...rows].join('\n'));
  });

  // --- Customers Management ---
  app.get('/api/manage/customers', (req: Request, res: Response) => {
    const staff = requireStaffPermission(req, res, 'customers.view');
    if (!staff) return;
    const q = isSafeString(req.query.q, 80).toLowerCase();
    let list = Array.from(usersStore.values()).map(serializeCustomer);
    if (q) {
      list = list.filter(
        (c) => c.fullName.toLowerCase().includes(q) || c.email.toLowerCase().includes(q) || c.phone.includes(q)
      );
    }
    res.json({ customers: list });
  });

  app.get('/api/manage/customers/:email/orders', (req: Request, res: Response) => {
    const staff = requireStaffPermission(req, res, 'customers.view');
    if (!staff) return;
    const email = isSafeString(req.params.email, 160).toLowerCase();
    const orders = Array.from(ordersStore.values())
      .filter((o) => o.customer.email === email)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ orders });
  });

  app.patch('/api/admin/customers/:email', (req: Request, res: Response) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const email = isSafeString(req.params.email, 160).toLowerCase();
    const user = usersStore.get(email);
    if (!user) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }
    if (typeof req.body?.suspended === 'boolean') {
      user.suspended = req.body.suspended;
      user.suspendReason = user.suspended ? isSafeString(req.body?.suspendReason, 240) : undefined;
      if (user.suspended) {
        for (const [tok, s] of customerSessions.entries()) {
          if (s.email === email) customerSessions.delete(tok);
        }
      }
    }
    if (typeof req.body?.addNote === 'string' && req.body.addNote.trim()) {
      user.notes.unshift(`[${new Date().toISOString().slice(0, 10)}] ${isSafeString(req.body.addNote, 300)}`);
    }
    appendAuditLog(auditLogs, {
      actorId: admin.actorId,
      actorName: admin.fullName,
      actorRole: admin.role,
      ip: getClientIp(req),
      action: 'customer.update',
      target: email,
      details: user.suspended ? `Suspended customer: ${user.suspendReason || ''}` : 'Updated customer record',
      severity: user.suspended ? 'warning' : 'info',
    });
    res.json({ customer: serializeCustomer(user) });
  });

  app.get('/api/admin/customers/export.csv', (req: Request, res: Response) => {
    if (!requireAdmin(req, res)) return;
    const headers = ['ID', 'Name', 'Email', 'Phone', 'Provider', 'Verified', 'Orders', 'Total Spent', 'Suspended', 'Joined'];
    const rows = Array.from(usersStore.values())
      .map(serializeCustomer)
      .map((c) =>
        [c.id, c.fullName, c.email, c.phone, c.provider, c.emailVerified, c.orderCount, c.totalSpent, c.suspended, c.createdAt]
          .map(csvEscape)
          .join(',')
      );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="auverine-customers-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send([headers.map(csvEscape).join(','), ...rows].join('\n'));
  });

  // --- Coupons Management ---
  app.get('/api/manage/coupons', (req: Request, res: Response) => {
    const staff = requireStaffPermission(req, res, 'coupons.manage');
    if (!staff) return;
    res.json({ coupons: Array.from(couponsStore.values()) });
  });

  app.post('/api/manage/coupons', (req: Request, res: Response) => {
    const staff = requireStaffPermission(req, res, 'coupons.manage');
    if (!staff) return;
    const code = isSafeString(req.body?.code, 32).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (code.length < 3) {
      res.status(400).json({ error: 'Coupon code must be at least 3 alphanumeric characters.' });
      return;
    }
    const type = req.body?.type === 'fixed' ? 'fixed' : 'percentage';
    const value = Math.round(Number(req.body?.value));
    if (!Number.isFinite(value) || value < 1 || (type === 'percentage' && value > 90)) {
      res.status(400).json({ error: type === 'percentage' ? 'Percentage must be 1–90.' : 'Enter a valid fixed discount amount.' });
      return;
    }
    const coupon: CouponRecord = {
      code,
      description: isSafeString(req.body?.description, 160) || `${type === 'percentage' ? `${value}% off` : `₹${value} off`}`,
      type,
      value,
      minSubtotal: Math.max(0, Math.round(Number(req.body?.minSubtotal) || 0)),
      maxDiscount: req.body?.maxDiscount ? Math.max(0, Math.round(Number(req.body.maxDiscount))) : undefined,
      startDate: isSafeString(req.body?.startDate, 32) || undefined,
      expiryDate: isSafeString(req.body?.expiryDate, 32) || undefined,
      usageLimit: req.body?.usageLimit ? Math.max(1, Math.round(Number(req.body.usageLimit))) : undefined,
      perCustomerLimit: req.body?.perCustomerLimit ? Math.max(1, Math.round(Number(req.body.perCustomerLimit))) : undefined,
      usedCount: couponsStore.get(code)?.usedCount || 0,
      scopeType: ['all', 'category', 'product'].includes(req.body?.scopeType) ? req.body.scopeType : 'all',
      scopeValues: sanitizeStringArray(req.body?.scopeValues, 20, 40),
      freeShipping: req.body?.freeShipping === true,
      active: req.body?.active !== false,
      createdAt: couponsStore.get(code)?.createdAt || new Date().toISOString(),
    };
    couponsStore.set(code, coupon);
    appendAuditLog(auditLogs, {
      actorId: staff.actorId,
      actorName: staff.fullName,
      actorRole: staff.role,
      ip: getClientIp(req),
      action: 'coupon.save',
      target: code,
      details: `${type === 'percentage' ? `${value}%` : `₹${value}`} · Active: ${coupon.active}`,
      severity: 'info',
    });
    res.status(201).json({ coupon });
  });

  app.delete('/api/manage/coupons/:code', (req: Request, res: Response) => {
    const staff = requireStaffPermission(req, res, 'coupons.manage');
    if (!staff) return;
    const code = isSafeString(req.params.code, 32).toUpperCase();
    if (!couponsStore.delete(code)) {
      res.status(404).json({ error: 'Coupon not found.' });
      return;
    }
    res.json({ deleted: true, code });
  });

  // --- Website Customization CMS (draft, preview, publish, version history & restore) ---
  app.get('/api/manage/cms', (req: Request, res: Response) => {
    const staff = requireStaffPermission(req, res, 'cms.manage');
    if (!staff) return;
    res.json({
      published: publishedSiteConfig,
      draft: draftSiteConfig,
      versions: siteConfigVersions.map((v) => ({
        versionId: v.versionId,
        label: v.label,
        savedAt: v.savedAt,
        savedBy: v.savedBy,
      })),
    });
  });

  app.patch('/api/manage/cms/draft', (req: Request, res: Response) => {
    const staff = requireStaffPermission(req, res, 'cms.manage');
    if (!staff) return;
    draftSiteConfig = sanitizeSiteConfig((req.body?.config || req.body || {}) as Record<string, unknown>, draftSiteConfig);
    res.json({ draft: draftSiteConfig });
  });

  app.post('/api/manage/cms/publish', (req: Request, res: Response) => {
    const staff = requireStaffPermission(req, res, 'cms.manage');
    if (!staff) return;
    if (req.body?.config && typeof req.body.config === 'object') {
      draftSiteConfig = sanitizeSiteConfig(req.body.config as Record<string, unknown>, draftSiteConfig);
    }
    publishedSiteConfig = structuredClone(draftSiteConfig);
    const label = isSafeString(req.body?.label, 80) || `Published ${new Date().toLocaleDateString('en-IN')}`;
    const version: SiteConfigVersion = {
      versionId: `VER-${String(siteConfigVersions.length + 1).padStart(3, '0')}`,
      label,
      savedAt: new Date().toISOString(),
      savedBy: staff.fullName,
      config: structuredClone(publishedSiteConfig),
    };
    siteConfigVersions.unshift(version);
    if (siteConfigVersions.length > 25) siteConfigVersions.pop();
    appendAuditLog(auditLogs, {
      actorId: staff.actorId,
      actorName: staff.fullName,
      actorRole: staff.role,
      ip: getClientIp(req),
      action: 'cms.publish',
      target: version.versionId,
      details: `Published website customization: "${label}"`,
      severity: 'info',
    });
    res.json({ published: publishedSiteConfig, version });
  });

  app.post('/api/manage/cms/restore/:versionId', (req: Request, res: Response) => {
    const staff = requireStaffPermission(req, res, 'cms.manage');
    if (!staff) return;
    const versionId = isSafeString(req.params.versionId, 32).toUpperCase();
    const found = siteConfigVersions.find((v) => v.versionId === versionId);
    if (!found) {
      res.status(404).json({ error: 'Version not found.' });
      return;
    }
    draftSiteConfig = structuredClone(found.config);
    publishedSiteConfig = structuredClone(found.config);
    appendAuditLog(auditLogs, {
      actorId: staff.actorId,
      actorName: staff.fullName,
      actorRole: staff.role,
      ip: getClientIp(req),
      action: 'cms.restore',
      target: versionId,
      details: `Restored site version "${found.label}"`,
      severity: 'warning',
    });
    res.json({ published: publishedSiteConfig, draft: draftSiteConfig });
  });

  // --- Employees & Tasks Management (Super Admin only) ---
  app.get('/api/admin/employees', (req: Request, res: Response) => {
    if (!requireAdmin(req, res)) return;
    res.json({
      employees: Array.from(employeesStore.values()).map(serializeEmployee),
      tasks: Array.from(tasksStore.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      roles: EMPLOYEE_ASSIGNABLE_ROLES.map((r) => ({
        key: r,
        label: ROLE_LABELS[r],
        defaultPermissions: ROLE_DEFAULT_PERMISSIONS[r],
      })),
      nextEmployeeId: getNextEmployeeId(),
    });
  });

  app.post('/api/admin/employees', (req: Request, res: Response) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const fullName = isSafeString(req.body?.fullName, 100);
    const email = isSafeString(req.body?.email, 160).toLowerCase();
    const phone = isSafeString(req.body?.phone, 24);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const role = (req.body?.role || 'order_manager') as RoleKey;
    if (fullName.length < 2 || !isValidEmail(email)) {
      res.status(400).json({ error: 'Provide a valid employee name and email.' });
      return;
    }
    if (!EMPLOYEE_ASSIGNABLE_ROLES.includes(role)) {
      res.status(400).json({ error: 'Select a valid employee role.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Temporary password must be at least 8 characters.' });
      return;
    }
    const employeeId = isSafeString(req.body?.employeeId, 24).toUpperCase() || getNextEmployeeId();
    if (employeesStore.has(employeeId)) {
      res.status(409).json({ error: `Employee ID ${employeeId} already exists.` });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const emp: StoredEmployee = {
      employeeId,
      fullName,
      email,
      phone,
      role,
      permissions: sanitizeEmployeePermissions(role, req.body?.permissions),
      salt,
      passwordHash: hashPassword(password, salt),
      active: true,
      mustChangePassword: true,
      createdAt: new Date().toISOString(),
    };
    employeesStore.set(employeeId, emp);
    appendAuditLog(auditLogs, {
      actorId: admin.actorId,
      actorName: admin.fullName,
      actorRole: admin.role,
      ip: getClientIp(req),
      action: 'employee.create',
      target: employeeId,
      details: `Created ${ROLE_LABELS[role]} account for ${fullName}`,
      severity: 'security',
    });
    res.status(201).json({ employee: serializeEmployee(emp), nextEmployeeId: getNextEmployeeId() });
  });

  app.patch('/api/admin/employees/:employeeId', (req: Request, res: Response) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const employeeId = isSafeString(req.params.employeeId, 24).toUpperCase();
    const emp = employeesStore.get(employeeId);
    if (!emp) {
      res.status(404).json({ error: 'Employee not found.' });
      return;
    }
    if (typeof req.body?.fullName === 'string' && req.body.fullName.trim().length >= 2) {
      emp.fullName = isSafeString(req.body.fullName, 100);
    }
    if (typeof req.body?.email === 'string' && isValidEmail(req.body.email)) {
      emp.email = req.body.email.trim().toLowerCase();
    }
    if (typeof req.body?.phone === 'string') emp.phone = isSafeString(req.body.phone, 24);
    if (typeof req.body?.active === 'boolean') {
      emp.active = req.body.active;
      if (!emp.active) {
        for (const [tok, s] of teamSessions.entries()) {
          if (s.actorId === employeeId) teamSessions.delete(tok);
        }
      }
    }
    if (req.body?.role && EMPLOYEE_ASSIGNABLE_ROLES.includes(req.body.role as RoleKey)) {
      emp.role = req.body.role as RoleKey;
    }
    if (Array.isArray(req.body?.permissions)) {
      emp.permissions = sanitizeEmployeePermissions(emp.role, req.body.permissions);
    }
    if (typeof req.body?.newPassword === 'string' && req.body.newPassword.length >= 8) {
      const salt = crypto.randomBytes(16).toString('hex');
      emp.salt = salt;
      emp.passwordHash = hashPassword(req.body.newPassword, salt);
      emp.mustChangePassword = true;
    }
    appendAuditLog(auditLogs, {
      actorId: admin.actorId,
      actorName: admin.fullName,
      actorRole: admin.role,
      ip: getClientIp(req),
      action: 'employee.update',
      target: employeeId,
      details: `Updated ${emp.fullName} (Active: ${emp.active}, Role: ${ROLE_LABELS[emp.role]})`,
      severity: 'security',
    });
    res.json({ employee: serializeEmployee(emp) });
  });

  app.post('/api/admin/tasks', (req: Request, res: Response) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const title = isSafeString(req.body?.title, 120);
    const description = isSafeString(req.body?.description, 600);
    const assignedToId = isSafeString(req.body?.assignedToId, 24).toUpperCase();
    const emp = employeesStore.get(assignedToId);
    if (title.length < 3 || !emp) {
      res.status(400).json({ error: 'Provide a task title and select an active employee.' });
      return;
    }
    const now = new Date().toISOString();
    const task: EmployeeTask = {
      id: `TSK-${Date.now().toString(36).toUpperCase().slice(-5)}-${crypto.randomInt(100, 999)}`,
      title,
      description,
      assignedToId: emp.employeeId,
      assignedToName: emp.fullName,
      priority: ['low', 'medium', 'high'].includes(req.body?.priority) ? req.body.priority : 'medium',
      status: 'pending',
      dueDate: isSafeString(req.body?.dueDate, 32) || undefined,
      createdBy: admin.fullName,
      createdAt: now,
      updatedAt: now,
    };
    tasksStore.set(task.id, task);
    addNotification('task', 'New Task Assigned', `${title}${task.dueDate ? ` · Due ${task.dueDate}` : ''}`, emp.employeeId);
    res.status(201).json({ task });
  });

  // --- Support Tickets, Reviews, Newsletter & Notifications ---
  app.get('/api/manage/support', (req: Request, res: Response) => {
    const staff = getAnyStaffSession(req);
    if (!staff || (!hasPermission(staff, 'support.manage') && !hasPermission(staff, 'reviews.manage'))) {
      res.status(staff ? 403 : 401).json({ error: 'Access denied.' });
      return;
    }
    res.json({
      tickets: hasPermission(staff, 'support.manage')
        ? Array.from(ticketsStore.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        : [],
      reviews: hasPermission(staff, 'reviews.manage')
        ? Array.from(reviewsStore.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        : [],
      subscribers: staff.actorType === 'admin' ? Array.from(newsletterStore.values()) : [],
      notifications: notificationsStore.slice(0, 50),
    });
  });

  app.post('/api/manage/support/tickets/:ticketId/reply', (req: Request, res: Response) => {
    const staff = requireStaffPermission(req, res, 'support.manage');
    if (!staff) return;
    const ticketId = isSafeString(req.params.ticketId, 32).toUpperCase();
    const ticket = ticketsStore.get(ticketId);
    if (!ticket) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }
    const body = isSafeString(req.body?.body, 1500);
    if (body.length < 2) {
      res.status(400).json({ error: 'Reply message cannot be empty.' });
      return;
    }
    ticket.messages.push({
      sender: 'staff',
      senderName: staff.fullName,
      body,
      createdAt: new Date().toISOString(),
    });
    if (['open', 'in_progress', 'resolved', 'closed'].includes(req.body?.status)) {
      ticket.status = req.body.status;
    } else {
      ticket.status = 'in_progress';
    }
    ticket.updatedAt = new Date().toISOString();
    res.json({ ticket });
  });

  app.patch('/api/manage/reviews/:reviewId', (req: Request, res: Response) => {
    const staff = requireStaffPermission(req, res, 'reviews.manage');
    if (!staff) return;
    const reviewId = isSafeString(req.params.reviewId, 32).toUpperCase();
    const review = reviewsStore.get(reviewId);
    if (!review) {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }
    if (typeof req.body?.approved === 'boolean') {
      review.approved = req.body.approved;
      const product = productsStore.get(review.productId);
      if (product) {
        const approvedForProd = Array.from(reviewsStore.values()).filter(
          (r) => r.productId === product.id && r.approved
        );
        product.reviewCount = approvedForProd.length;
        if (approvedForProd.length > 0) {
          product.rating = Number(
            (approvedForProd.reduce((s, r) => s + r.rating, 0) / approvedForProd.length).toFixed(1)
          );
        }
      }
    }
    res.json({ review });
  });

  app.post('/api/admin/notifications/mark-read', (req: Request, res: Response) => {
    if (!requireAdmin(req, res)) return;
    for (const n of notificationsStore) n.read = true;
    res.json({ ok: true });
  });

  // --- Settings, Security Audit Logs & Backup (Super Admin only) ---
  app.get('/api/admin/settings', (req: Request, res: Response) => {
    if (!requireAdmin(req, res)) return;
    res.json({
      settings: storeSettings,
      integrations: {
        razorpayConfigured: isRazorpayConfigured(),
        whatsappCloudConfigured: isWhatsAppCloudConfigured(),
        newsletterConfigured: isNewsletterConfigured(),
        emailServiceConfigured: isEmailServiceConfigured(),
        firebaseGoogleConfigured: Boolean(firebaseAdminApp),
        firebaseStorageConfigured: getMediaStorageInfo().firebaseCredentialsConfigured,
      },
      storage: getMediaStorageInfo(),
    });
  });

  app.patch('/api/admin/settings', (req: Request, res: Response) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const b = req.body || {};
    if (typeof b.storeName === 'string') storeSettings.storeName = isSafeString(b.storeName, 60) || storeSettings.storeName;
    if (typeof b.supportEmail === 'string' && isValidEmail(b.supportEmail)) storeSettings.supportEmail = b.supportEmail.trim().toLowerCase();
    if (typeof b.whatsappNumber === 'string') {
      const digits = b.whatsappNumber.replace(/\D/g, '').slice(0, 15);
      if (digits.length >= 10) storeSettings.whatsappNumber = digits.length === 10 ? `91${digits}` : digits;
    }
    if (typeof b.googleAppsScriptUrl === 'string') {
      const c = b.googleAppsScriptUrl.trim();
      if (!c) storeSettings.googleAppsScriptUrl = '';
      else if (isSafeHttpsUrl(c)) storeSettings.googleAppsScriptUrl = c;
      else {
        res.status(400).json({ error: 'Google Apps Script URL must be a valid HTTPS URL.' });
        return;
      }
    }
    if (b.freeShippingThreshold !== undefined) {
      const n = Math.round(Number(b.freeShippingThreshold));
      if (Number.isFinite(n) && n >= 0 && n <= 200000) storeSettings.freeShippingThreshold = n;
    }
    if (b.standardShippingFee !== undefined) {
      const n = Math.round(Number(b.standardShippingFee));
      if (Number.isFinite(n) && n >= 0 && n <= 5000) storeSettings.standardShippingFee = n;
    }
    if (b.taxPercent !== undefined) {
      const n = Number(b.taxPercent);
      if (Number.isFinite(n) && n >= 0 && n <= 35) storeSettings.taxPercent = n;
    }
    if (typeof b.taxInclusive === 'boolean') storeSettings.taxInclusive = b.taxInclusive;
    if (typeof b.codEnabled === 'boolean') storeSettings.codEnabled = b.codEnabled;
    if (b.codFee !== undefined) {
      const n = Math.round(Number(b.codFee));
      if (Number.isFinite(n) && n >= 0 && n <= 2000) storeSettings.codFee = n;
    }
    if (typeof b.upiEnabled === 'boolean') storeSettings.upiEnabled = b.upiEnabled;
    if (typeof b.cardGatewayEnabled === 'boolean') storeSettings.cardGatewayEnabled = b.cardGatewayEnabled;
    if (b.gatewayMode === 'test' || b.gatewayMode === 'live') storeSettings.gatewayMode = b.gatewayMode;
    if (typeof b.autoPdfEnabled === 'boolean') storeSettings.autoPdfEnabled = b.autoPdfEnabled;
    if (typeof b.maintenanceMode === 'boolean') storeSettings.maintenanceMode = b.maintenanceMode;
    if (typeof b.maintenanceMessage === 'string') storeSettings.maintenanceMessage = isSafeString(b.maintenanceMessage, 300);
    if (typeof b.require2FAHint === 'boolean') storeSettings.require2FAHint = b.require2FAHint;
    if (b.mediaSettings && typeof b.mediaSettings === 'object') {
      const m = b.mediaSettings as Record<string, unknown>;
      if (m.maxFileSizeMb !== undefined) {
        const n = Math.round(Number(m.maxFileSizeMb));
        if (Number.isFinite(n) && n >= 1 && n <= 25) storeSettings.mediaSettings.maxFileSizeMb = n;
      }
      if (m.compressionQuality !== undefined) {
        const n = Math.round(Number(m.compressionQuality));
        if (Number.isFinite(n) && n >= 50 && n <= 98) storeSettings.mediaSettings.compressionQuality = n;
      }
      if (m.listingWidth !== undefined) {
        const n = Math.round(Number(m.listingWidth));
        if (Number.isFinite(n) && n >= 320 && n <= 1000) storeSettings.mediaSettings.listingWidth = n;
      }
      if (m.detailWidth !== undefined) {
        const n = Math.round(Number(m.detailWidth));
        if (Number.isFinite(n) && n >= 800 && n <= 2200) storeSettings.mediaSettings.detailWidth = n;
      }
      if (m.maxImagesPerProduct !== undefined) {
        const n = Math.round(Number(m.maxImagesPerProduct));
        if (Number.isFinite(n) && n >= 1 && n <= 24) storeSettings.mediaSettings.maxImagesPerProduct = n;
      }
      if (Array.isArray(m.allowedFormats)) {
        const valid = (m.allowedFormats as unknown[]).filter(
          (f): f is MediaFormat => f === 'jpeg' || f === 'png' || f === 'webp'
        );
        if (valid.length > 0) storeSettings.mediaSettings.allowedFormats = Array.from(new Set(valid));
      }
    }

    appendAuditLog(auditLogs, {
      actorId: admin.actorId,
      actorName: admin.fullName,
      actorRole: admin.role,
      ip: getClientIp(req),
      action: 'settings.update',
      target: 'store-settings',
      details: `Updated store configuration (Maintenance: ${storeSettings.maintenanceMode}, COD: ${storeSettings.codEnabled})`,
      severity: 'warning',
    });
    res.json({ settings: storeSettings });
  });

  app.get('/api/admin/audit-logs', (req: Request, res: Response) => {
    if (!requireAdmin(req, res)) return;
    res.json({ logs: auditLogs.slice(0, 200) });
  });

  app.get('/api/admin/backup/export', (req: Request, res: Response) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const backup = {
      exportedAt: new Date().toISOString(),
      products: Array.from(productsStore.values()),
      orders: Array.from(ordersStore.values()),
      customers: Array.from(usersStore.values()).map(serializeCustomer),
      coupons: Array.from(couponsStore.values()),
      siteConfig: publishedSiteConfig,
      settings: { ...storeSettings, googleAppsScriptUrl: storeSettings.googleAppsScriptUrl ? '[configured]' : '' },
      employees: Array.from(employeesStore.values()).map(serializeEmployee),
      tasks: Array.from(tasksStore.values()),
    };
    appendAuditLog(auditLogs, {
      actorId: admin.actorId,
      actorName: admin.fullName,
      actorRole: admin.role,
      ip: getClientIp(req),
      action: 'backup.export',
      target: 'full-snapshot',
      details: 'Exported JSON store snapshot (no secrets/passwords included)',
      severity: 'security',
    });
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="auverine-backup-${new Date().toISOString().slice(0, 10)}.json"`);
    res.send(JSON.stringify(backup, null, 2));
  });

  // --- Preserved 6-Hour Serial Order Sheet PDF & WhatsApp Reporting ---
  app.get('/api/admin/reports/status', (req: Request, res: Response) => {
    if (!requireAdmin(req, res)) return;
    res.json({
      whatsappCloudConfigured: isWhatsAppCloudConfigured(),
      autoPdfEnabled: storeSettings.autoPdfEnabled,
      intervalHours: 6,
      recipientNumber: storeSettings.whatsappNumber,
      nextBatchAt: new Date(nextBatchAtMs).toISOString(),
      lastBatchAt: lastBatchAtIso,
      batches: pdfBatchHistory.map(serializeBatch),
    });
  });

  app.post('/api/admin/reports/toggle', (req: Request, res: Response) => {
    if (!requireAdmin(req, res)) return;
    storeSettings.autoPdfEnabled = req.body?.enabled === true;
    if (storeSettings.autoPdfEnabled && nextBatchAtMs <= Date.now()) {
      nextBatchAtMs = Date.now() + SIX_HOURS_MS;
    }
    res.json({ autoPdfEnabled: storeSettings.autoPdfEnabled, nextBatchAt: new Date(nextBatchAtMs).toISOString() });
  });

  app.get('/api/admin/reports/pdf', async (req: Request, res: Response) => {
    if (!requireAdmin(req, res)) return;
    const rangeParam = isSafeString(req.query.range, 16).toLowerCase();
    const windowHours = rangeParam === '6h' ? 6 : rangeParam === '24h' ? 24 : null;
    const windowLabel = windowHours === 6 ? 'Last 6 Hours Orders' : windowHours === 24 ? 'Last 24 Hours Orders' : 'All Serial Orders';
    try {
      const pdfBuffer = await buildOrdersPdfBuffer(
        filterOrdersByHours(windowHours),
        windowLabel,
        new Date().toISOString(),
        storeSettings.whatsappNumber
      );
      const filename = `auverine-serial-orders-${windowHours ? `${windowHours}h` : 'all'}-${new Date().toISOString().slice(0, 10)}.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Length', String(pdfBuffer.length));
      res.send(pdfBuffer);
    } catch {
      res.status(500).json({ error: 'Failed to generate order sheet PDF.' });
    }
  });

  app.get('/api/admin/reports/batches/:batchId/pdf', (req: Request, res: Response) => {
    if (!requireAdmin(req, res)) return;
    const batchId = isSafeString(req.params.batchId, 32).toUpperCase();
    const found = pdfBatchHistory.find((b) => b.batchId === batchId);
    if (!found) {
      res.status(404).json({ error: 'Report batch not found.' });
      return;
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${found.filename.replace(/[^a-zA-Z0-9._-]/g, '')}"`);
    res.setHeader('Content-Length', String(found.pdfBuffer.length));
    res.send(found.pdfBuffer);
  });

  app.post('/api/admin/reports/dispatch-now', async (req: Request, res: Response) => {
    if (!requireAdmin(req, res)) return;
    const rangeParam = isSafeString(req.body?.range, 16).toLowerCase();
    const windowHours = rangeParam === '6h' ? 6 : rangeParam === '24h' ? 24 : null;
    try {
      const { batch, whatsappUrl } = await createAndDispatchPdfBatch(windowHours, 'manual');
      res.json({
        batch: serializeBatch(batch),
        sent: batch.deliveryStatus === 'sent_cloud_api',
        whatsappCloudConfigured: isWhatsAppCloudConfigured(),
        whatsappUrl,
        message: batch.deliveryNote,
      });
    } catch {
      res.status(500).json({ error: 'Could not generate or dispatch PDF report.' });
    }
  });

  // --- CUSTOMER ORDER CREATION, CANCELLATION, RETURN & TRACKING ---
  app.post('/api/orders', async (req: Request, res: Response) => {
    const session = getCustomerSession(req);
    if (!session) {
      res.status(401).json({
        code: 'AUTH_REQUIRED',
        error: 'Please sign in to your AUVERINE account before placing an order.',
      });
      return;
    }
    if (storeSettings.maintenanceMode) {
      res.status(503).json({ error: 'Store checkout is temporarily paused for maintenance.' });
      return;
    }

    const rawMethod = req.body?.paymentMethod;
    const paymentMethod: 'cod' | 'razorpay' | 'upi' =
      rawMethod === 'razorpay' ? 'razorpay' : rawMethod === 'upi' ? 'upi' : 'cod';

    if (paymentMethod === 'cod' && !storeSettings.codEnabled) {
      res.status(400).json({ error: 'Cash on Delivery is currently disabled.' });
      return;
    }
    if ((paymentMethod === 'razorpay' || paymentMethod === 'upi') && !isRazorpayConfigured()) {
      res.status(503).json({
        code: 'INTEGRATION_NOT_CONFIGURED',
        error: 'Online payments require RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET on the server. Choose Cash on Delivery to place an order.',
      });
      return;
    }

    const customerRaw = req.body?.customer ?? {};
    const fullName = isSafeString(customerRaw.fullName, 100);
    const email = isSafeString(customerRaw.email || session.email, 160).toLowerCase();
    const phone = isSafeString(customerRaw.phone, 24);
    const street = isSafeString(customerRaw.street, 240);
    const city = isSafeString(customerRaw.city, 80);
    const state = isSafeString(customerRaw.state, 80);
    const pinCode = isSafeString(customerRaw.pinCode, 10);

    if (fullName.length < 2 || !isValidEmail(email) || phone.replace(/\D/g, '').length < 10) {
      res.status(400).json({ error: 'Please complete valid contact details.' });
      return;
    }
    if (street.length < 5 || city.length < 2 || state.length < 2 || !isValidIndianPin(pinCode)) {
      res.status(400).json({ error: 'Please enter a complete shipping address and 6-digit PIN code.' });
      return;
    }

    const computed = computeAuthoritativeTotals(req.body?.items, req.body?.couponCode, paymentMethod, session.email);
    if ('error' in computed) {
      res.status(400).json({ error: computed.error });
      return;
    }

    // Deduct stock atomically for COD orders immediately; online orders deduct upon verified payment
    const deductNow = paymentMethod === 'cod';
    if (deductNow) {
      for (const item of computed.items) {
        const prod = productsStore.get(item.productId);
        if (prod) {
          adjustProductStock(prod, -item.quantity, `Order reserved`, session.fullName, item.size);
        }
      }
    }
    if (computed.coupon) computed.coupon.usedCount += 1;

    const now = new Date().toISOString();
    const order: StoredOrder = {
      orderId: generateOrderId(),
      createdAt: now,
      customerId: session.userId,
      customer: { fullName, email, phone, street, city, state, pinCode },
      items: computed.items,
      couponCode: computed.coupon?.code,
      subtotal: computed.subtotal,
      discount: computed.discount,
      shipping: computed.shipping,
      taxAmount: computed.taxAmount,
      codFee: computed.codFee,
      refundAmount: 0,
      total: computed.total,
      paymentMethod,
      paymentStatus: paymentMethod === 'cod' ? 'cod_pending' : 'awaiting_payment',
      orderStatus: paymentMethod === 'cod' ? 'Confirmed' : 'Pending',
      stockDeducted: deductNow,
      statusHistory: [
        {
          status: paymentMethod === 'cod' ? 'Confirmed' : 'Pending',
          note: paymentMethod === 'cod' ? 'Order confirmed via Cash on Delivery' : 'Awaiting verified payment callback',
          actor: 'System',
          timestamp: now,
        },
      ],
    };

    ordersStore.set(order.orderId, order);
    addNotification(
      'order',
      `New Order ${order.orderId}`,
      `${order.customer.fullName} · ₹${order.total.toLocaleString('en-IN')} (${order.paymentMethod.toUpperCase()})`,
      'all_staff'
    );

    const itemsSummary = order.items
      .map((i) => `${i.name} (${i.color}, ${i.size}) x${i.quantity} = ₹${i.unitPrice * i.quantity}`)
      .join(' | ');
    const waLines = [
      `*New AUVERINE Order — ${order.orderId}*`,
      '',
      '*Customer Details:*',
      `Name: ${order.customer.fullName}`,
      `Phone: ${order.customer.phone}`,
      `Email: ${order.customer.email}`,
      `Address: ${order.customer.street}, ${order.customer.city}, ${order.customer.state} - ${order.customer.pinCode}`,
      '',
      '*Items Ordered:*',
      ...order.items.map(
        (i, idx) => `${idx + 1}. ${i.name} (${i.color}, Size ${i.size}) x ${i.quantity} - ₹${i.unitPrice * i.quantity}`
      ),
      '',
      `Subtotal: ₹${order.subtotal}`,
      ...(order.discount > 0 ? [`Discount (${order.couponCode || 'Promo'}): -₹${order.discount}`] : []),
      `Shipping: ${order.shipping === 0 ? 'Complimentary' : `₹${order.shipping}`}`,
      ...(order.codFee > 0 ? [`COD Fee: ₹${order.codFee}`] : []),
      `*Total: ₹${order.total}*`,
      `Payment: ${order.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Online Payment'}`,
    ];
    const whatsappUrl = `https://wa.me/${storeSettings.whatsappNumber}?text=${encodeURIComponent(waLines.join('\n'))}`;

    // Forward order via POST to connected Google Apps Script Web App URL
    let sheetSynced = false;
    const scriptUrl = storeSettings.googleAppsScriptUrl.trim();
    if (scriptUrl && isSafeHttpsUrl(scriptUrl)) {
      try {
        const gsRes = await fetch(scriptUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          redirect: 'follow',
          body: JSON.stringify({
            orderId: order.orderId,
            createdAt: order.createdAt,
            date: new Date(order.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
            name: order.customer.fullName,
            fullName: order.customer.fullName,
            email: order.customer.email,
            phone: order.customer.phone,
            street: order.customer.street,
            city: order.customer.city,
            state: order.customer.state,
            pinCode: order.customer.pinCode,
            address: `${order.customer.street}, ${order.customer.city}, ${order.customer.state} - ${order.customer.pinCode}`,
            items: order.items,
            itemsSummary,
            subtotal: order.subtotal,
            discount: order.discount,
            couponCode: order.couponCode || '',
            shipping: order.shipping,
            codFee: order.codFee,
            total: order.total,
            paymentMethod: order.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Online Payment',
            orderStatus: order.orderStatus,
            whatsappNumber: storeSettings.whatsappNumber,
          }),
          signal: AbortSignal.timeout(10000),
        });
        sheetSynced = gsRes.ok;
      } catch {
        sheetSynced = false;
      }
    }

    res.status(201).json({ order, sheetSynced, whatsappUrl });
  });

  app.post('/api/orders/:orderId/cancel', (req: Request, res: Response) => {
    const session = getCustomerSession(req);
    if (!session) {
      res.status(401).json({ error: 'Please sign in to cancel an order.' });
      return;
    }
    const orderId = isSafeString(req.params.orderId, 40).toUpperCase();
    const order = ordersStore.get(orderId);
    if (!order || order.customer.email !== session.email) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (!['Pending', 'Confirmed', 'Processing'].includes(order.orderStatus)) {
      res.status(400).json({ error: `Orders in "${order.orderStatus}" status cannot be cancelled self-service.` });
      return;
    }
    order.orderStatus = 'Cancelled';
    if (order.stockDeducted) {
      for (const item of order.items) {
        const p = productsStore.get(item.productId);
        if (p) adjustProductStock(p, item.quantity, `Customer cancelled ${order.orderId}`, session.fullName, item.size);
      }
      order.stockDeducted = false;
    }
    order.statusHistory.push({
      status: 'Cancelled',
      note: isSafeString(req.body?.reason, 200) || 'Cancelled by customer',
      actor: session.fullName,
      timestamp: new Date().toISOString(),
    });
    res.json({ order });
  });

  app.post('/api/orders/:orderId/return', (req: Request, res: Response) => {
    const session = getCustomerSession(req);
    if (!session) {
      res.status(401).json({ error: 'Please sign in to request a return.' });
      return;
    }
    const orderId = isSafeString(req.params.orderId, 40).toUpperCase();
    const order = ordersStore.get(orderId);
    if (!order || order.customer.email !== session.email) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (order.orderStatus !== 'Delivered') {
      res.status(400).json({ error: 'Returns can be requested once an order is delivered.' });
      return;
    }
    const reason = isSafeString(req.body?.reason, 300);
    if (reason.length < 4) {
      res.status(400).json({ error: 'Please share a brief reason for your return request.' });
      return;
    }
    order.orderStatus = 'Return requested';
    order.returnRequest = {
      reason,
      requestedAt: new Date().toISOString(),
      status: 'requested',
    };
    order.statusHistory.push({
      status: 'Return requested',
      note: reason,
      actor: session.fullName,
      timestamp: new Date().toISOString(),
    });
    addNotification('return', `Return Requested: ${order.orderId}`, `${session.fullName}: ${reason}`, 'admin');
    res.json({ order });
  });

  // Razorpay payment creation & timing-safe HMAC verification
  app.post('/api/payments/razorpay/create-order', async (req: Request, res: Response) => {
    if (!isRazorpayConfigured()) {
      res.status(503).json({ code: 'INTEGRATION_NOT_CONFIGURED', error: 'Razorpay credentials are not configured.' });
      return;
    }
    const orderId = isSafeString(req.body?.orderId, 40).toUpperCase();
    const order = ordersStore.get(orderId);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const keyId = process.env.RAZORPAY_KEY_ID!.trim();
    const keySecret = process.env.RAZORPAY_KEY_SECRET!.trim();
    try {
      const rpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ amount: Math.round(order.total * 100), currency: 'INR', receipt: order.orderId }),
      });
      if (!rpRes.ok) {
        res.status(502).json({ error: 'Payment gateway could not initialize the order.' });
        return;
      }
      const data = (await rpRes.json()) as { id: string; amount: number; currency: string };
      order.razorpayOrderId = data.id;
      res.json({ keyId, razorpayOrderId: data.id, amount: data.amount, currency: data.currency, orderId: order.orderId });
    } catch {
      res.status(502).json({ error: 'Payment gateway request failed.' });
    }
  });

  app.post('/api/payments/razorpay/verify', (req: Request, res: Response) => {
    if (!isRazorpayConfigured()) {
      res.status(503).json({ code: 'INTEGRATION_NOT_CONFIGURED', error: 'Razorpay verification unavailable.' });
      return;
    }
    const orderId = isSafeString(req.body?.orderId, 40).toUpperCase();
    const razorpayOrderId = isSafeString(req.body?.razorpay_order_id, 80);
    const razorpayPaymentId = isSafeString(req.body?.razorpay_payment_id, 80);
    const signature = isSafeString(req.body?.razorpay_signature, 160);
    const order = ordersStore.get(orderId);
    if (!order || order.razorpayOrderId !== razorpayOrderId || !signature || !razorpayPaymentId) {
      res.status(400).json({ error: 'Invalid payment verification parameters.' });
      return;
    }
    const expectedHex = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!.trim())
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    const providedBuf = Buffer.from(signature, 'hex');
    if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
      res.status(400).json({ error: 'Payment signature verification failed.' });
      return;
    }
    order.paymentStatus = 'paid';
    order.orderStatus = 'Confirmed';
    if (!order.stockDeducted) {
      for (const item of order.items) {
        const p = productsStore.get(item.productId);
        if (p) adjustProductStock(p, -item.quantity, `Paid order ${order.orderId}`, 'Payment Gateway', item.size);
      }
      order.stockDeducted = true;
    }
    order.statusHistory.push({
      status: 'Confirmed',
      note: `Verified payment ${razorpayPaymentId}`,
      actor: 'Payment Gateway',
      timestamp: new Date().toISOString(),
    });
    res.json({ verified: true, order });
  });

  app.get('/api/orders/:orderId', (req: Request, res: Response) => {
    const orderId = isSafeString(req.params.orderId, 40).toUpperCase();
    const email = isSafeString(req.query.email, 160).toLowerCase();
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Provide the email used at checkout to track your order.' });
      return;
    }
    const order = ordersStore.get(orderId);
    if (!order || order.customer.email !== email) {
      res.status(404).json({ error: 'No matching order was found for that ID and email.' });
      return;
    }
    res.json({
      order: {
        orderId: order.orderId,
        createdAt: order.createdAt,
        items: order.items,
        total: order.total,
        subtotal: order.subtotal,
        discount: order.discount,
        shipping: order.shipping,
        codFee: order.codFee,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        orderStatus: order.orderStatus,
        courierName: order.courierName,
        trackingNumber: order.trackingNumber,
        statusHistory: order.statusHistory,
        shippingCity: `${order.customer.city}, ${order.customer.state}`,
      },
    });
  });

  // --- Frontend Serving & SPA Fallback ---
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AUVERINE platform server running on http://localhost:${PORT}`);
  });

  // Start automatic 6-hour PDF batch scheduler
  reportSchedulerTimer = setInterval(() => {
    if (!storeSettings.autoPdfEnabled) return;
    if (Date.now() < nextBatchAtMs) return;
    void createAndDispatchPdfBatch(6, 'auto_6h').catch(() => {
      nextBatchAtMs = Date.now() + SIX_HOURS_MS;
    });
  }, 60 * 1000);

  const stopScheduler = () => {
    if (reportSchedulerTimer) {
      clearInterval(reportSchedulerTimer);
      reportSchedulerTimer = null;
    }
  };
  process.once('SIGTERM', stopScheduler);
  process.once('SIGINT', stopScheduler);
}

startServer();
