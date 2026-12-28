import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import type { AuditLogEntry } from './types.ts';

export const ADMIN_COOKIE_NAME = 'auv_admin_sid';
export const TEAM_COOKIE_NAME = 'auv_team_sid';
export const CUSTOMER_COOKIE_NAME = 'auv_cust_sid';

export function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

export function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  if (!password || !salt || !storedHash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(storedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function safeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(rawVal);
    } catch {
      out[key] = rawVal;
    }
  }
  return out;
}

function isHttpsRequest(req: Request): boolean {
  const forwarded = req.headers['x-forwarded-proto'];
  if (typeof forwarded === 'string' && forwarded.split(',')[0].trim() === 'https') {
    return true;
  }
  return req.secure;
}

export function setAuthCookie(
  req: Request,
  res: Response,
  name: string,
  token: string,
  maxAgeMs: number
): void {
  const isProdOrHttps = process.env.NODE_ENV === 'production' || isHttpsRequest(req);
  const maxAgeSec = Math.max(60, Math.floor(maxAgeMs / 1000));
  const parts = [
    `${name}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isProdOrHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

export function clearAuthCookie(req: Request, res: Response, name: string): void {
  const isProdOrHttps = process.env.NODE_ENV === 'production' || isHttpsRequest(req);
  const parts = [`${name}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isProdOrHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

export function extractToken(req: Request, cookieName: string): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const cookies = parseCookies(req);
  if (cookies[cookieName]) return cookies[cookieName];
  return null;
}

export function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim().slice(0, 64);
  }
  return (req.ip || req.socket?.remoteAddress || 'unknown').slice(0, 64);
}

// Verify same-origin CSRF protection for cookie-authenticated mutating routes
export function passesCsrfCheck(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  // Bearer-authenticated API calls cannot be forged cross-site by browsers
  if (req.headers.authorization?.startsWith('Bearer ')) return true;
  const requestedWith = req.headers['x-auverine-request'];
  if (requestedWith === '1') return true;
  const origin = req.headers.origin;
  const host = req.headers.host;
  if (!origin) return true; // non-browser curl/server clients
  try {
    const parsed = new URL(origin);
    if (!host) return false;
    return parsed.host === host;
  } catch {
    return false;
  }
}

// --- Login Rate Limiter & Temporary Account Lockout ---
interface RateAttemptState {
  failedCount: number;
  windowStart: number;
  lockedUntil: number;
}

const RATE_WINDOW_MS = 15 * 60 * 1000;
const LOCKOUT_MS = 15 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 5;
const attemptMap = new Map<string, RateAttemptState>();

export function checkLoginLockout(bucketKey: string): { locked: boolean; retryAfterSec: number } {
  const state = attemptMap.get(bucketKey);
  if (!state) return { locked: false, retryAfterSec: 0 };
  const now = Date.now();
  if (state.lockedUntil > now) {
    return {
      locked: true,
      retryAfterSec: Math.ceil((state.lockedUntil - now) / 1000),
    };
  }
  if (now - state.windowStart > RATE_WINDOW_MS) {
    attemptMap.delete(bucketKey);
  }
  return { locked: false, retryAfterSec: 0 };
}

export function recordFailedLogin(bucketKey: string): { locked: boolean; remaining: number } {
  const now = Date.now();
  let state = attemptMap.get(bucketKey);
  if (!state || now - state.windowStart > RATE_WINDOW_MS) {
    state = { failedCount: 0, windowStart: now, lockedUntil: 0 };
  }
  state.failedCount += 1;
  if (state.failedCount >= MAX_FAILED_ATTEMPTS) {
    state.lockedUntil = now + LOCKOUT_MS;
    attemptMap.set(bucketKey, state);
    return { locked: true, remaining: 0 };
  }
  attemptMap.set(bucketKey, state);
  return { locked: false, remaining: MAX_FAILED_ATTEMPTS - state.failedCount };
}

export function clearFailedLogins(bucketKey: string): void {
  attemptMap.delete(bucketKey);
}

// CSV Formula Neutralization to protect spreadsheet exports
export function csvEscape(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function appendAuditLog(
  logs: AuditLogEntry[],
  entry: Omit<AuditLogEntry, 'id' | 'timestamp'>
): AuditLogEntry {
  const record: AuditLogEntry = {
    id: `AUD-${Date.now().toString(36).toUpperCase().slice(-5)}-${crypto.randomInt(100, 999)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  };
  logs.unshift(record);
  if (logs.length > 400) logs.pop();
  return record;
}

export function isSafeImageUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 800) return false;
  if (trimmed.startsWith('/src/assets/images/')) {
    return !trimmed.includes('..') && /^\/src\/assets\/images\/[a-zA-Z0-9._-]+$/.test(trimmed);
  }
  if (trimmed.startsWith('/api/media/')) {
    return (
      !trimmed.includes('..') &&
      /^\/api\/media\/img_[a-z0-9]{10,32}\/(original|listing|detail)\.(jpg|jpeg|png|webp)$/.test(
        trimmed
      )
    );
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isSafeHttpsUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const blocked = ['localhost', '127.0.0.1', '0.0.0.0', '169.254.169.254'];
    return !blocked.includes(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
