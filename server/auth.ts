import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type { AdminRole, AdminUser, SafeAdminUser } from './types.ts';

export type Permission =
  | 'dashboard:read'
  | 'geo:read'
  | 'audience:read'
  | 'audience:write'
  | 'audience:dsar'
  | 'segments:read'
  | 'segments:write'
  | 'campaigns:read'
  | 'campaigns:write'
  | 'campaigns:simulate'
  | 'acquisition:read'
  | 'analytics:read'
  | 'ai:query'
  | 'trust:read'
  | 'trust:review'
  | 'reports:read'
  | 'reports:export'
  | 'admin:read'
  | 'admin:write'
  | 'audit:read';

const ALL_PERMISSIONS: Permission[] = [
  'dashboard:read',
  'geo:read',
  'audience:read',
  'audience:write',
  'audience:dsar',
  'segments:read',
  'segments:write',
  'campaigns:read',
  'campaigns:write',
  'campaigns:simulate',
  'acquisition:read',
  'analytics:read',
  'ai:query',
  'trust:read',
  'trust:review',
  'reports:read',
  'reports:export',
  'admin:read',
  'admin:write',
  'audit:read',
];

export const ROLE_PERMISSIONS: Record<AdminRole, Permission[]> = {
  super_admin: ALL_PERMISSIONS,
  org_admin: ALL_PERMISSIONS.filter((p) => p !== 'admin:write'),
  campaign_manager: [
    'dashboard:read',
    'geo:read',
    'audience:read',
    'audience:write',
    'segments:read',
    'segments:write',
    'campaigns:read',
    'campaigns:write',
    'campaigns:simulate',
    'acquisition:read',
    'analytics:read',
    'ai:query',
    'trust:read',
    'reports:read',
    'reports:export',
  ],
  data_analyst: [
    'dashboard:read',
    'geo:read',
    'audience:read',
    'segments:read',
    'campaigns:read',
    'campaigns:simulate',
    'acquisition:read',
    'analytics:read',
    'ai:query',
    'trust:read',
    'reports:read',
    'reports:export',
  ],
};

// Session signing secret: uses SESSION_SECRET env or an ephemeral CSPRNG secret per boot.
const SESSION_SECRET = process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
  ? process.env.SESSION_SECRET
  : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

// In-memory revocation set for logout support
const revokedJtis = new Set<string>();

export type AccountType = 'admin' | 'member';

export interface SessionPayload {
  sub: string;
  email: string;
  accountType: AccountType;
  role: AdminRole | 'member';
  orgId: string | null;
  jti: string;
  exp: number;
}

export function hashPassword(password: string, existingSalt?: string): { salt: string; hash: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

export function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function signSessionToken(user: AdminUser): string {
  const payload: SessionPayload = {
    sub: user.id,
    email: user.email,
    accountType: 'admin',
    role: user.role,
    orgId: user.organizationId,
    jti: crypto.randomUUID(),
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function signMemberToken(user: { id: string; email: string; organizationId: string }): string {
  const payload: SessionPayload = {
    sub: user.id,
    email: user.email,
    accountType: 'member',
    role: 'member',
    orgId: user.organizationId,
    jti: crypto.randomUUID(),
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    if (!parsed.jti || revokedJtis.has(parsed.jti)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function revokeToken(token: string): void {
  const payload = verifySessionToken(token);
  if (payload?.jti) revokedJtis.add(payload.jti);
}

export function toSafeAdmin(user: AdminUser): SafeAdminUser {
  const { passwordHash: _ph, passwordSalt: _ps, ...safe } = user;
  return safe;
}

export function hasPermission(role: AdminRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export interface AuthedRequest extends Request {
  session?: SessionPayload;
  adminUser?: AdminUser;
}

export interface MemberAuthedRequest extends Request {
  session?: SessionPayload;
  memberId?: string;
}

export function createAuthMiddleware(getAdminById: (id: string) => AdminUser | undefined) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const token = authHeader.slice(7).trim();
    const payload = verifySessionToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Session expired or invalid' });
      return;
    }
    // Strict RBAC boundary: member tokens can NEVER authenticate admin routes
    if (payload.accountType !== 'admin' || payload.role === 'member') {
      res.status(403).json({ error: 'Administrator privileges required' });
      return;
    }
    const user = getAdminById(payload.sub);
    if (!user || user.status !== 'active') {
      res.status(401).json({ error: 'Account unavailable' });
      return;
    }
    req.session = payload;
    req.adminUser = user;
    next();
  };
}

export function createMemberAuthMiddleware(hasActiveMemberById: (id: string) => boolean) {
  return (req: MemberAuthedRequest, res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Please sign in to your account' });
      return;
    }
    const token = authHeader.slice(7).trim();
    const payload = verifySessionToken(token);
    if (!payload || payload.accountType !== 'member') {
      res.status(401).json({ error: 'Member session expired or invalid' });
      return;
    }
    if (!hasActiveMemberById(payload.sub)) {
      res.status(401).json({ error: 'Account unavailable or deleted' });
      return;
    }
    req.session = payload;
    req.memberId = payload.sub;
    next();
  };
}

export function requirePermission(permission: Permission) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.adminUser || !req.session || req.session.accountType !== 'admin') {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!hasPermission(req.adminUser.role, permission)) {
      res.status(403).json({ error: `Missing permission: ${permission}` });
      return;
    }
    next();
  };
}

/**
 * Resolves the tenant organization scope strictly from the authenticated user.
 * Super admins may optionally scope to a specific organization via query/header.
 */
export function resolveOrganizationId(
  req: AuthedRequest,
  requestedOrgId?: string | null
): string | null {
  if (!req.adminUser) return null;
  if (req.adminUser.role === 'super_admin') {
    if (requestedOrgId === 'all') return null; // global roll-up
    return requestedOrgId || req.adminUser.organizationId || null;
  }
  return req.adminUser.organizationId;
}

export function generateApiKey(): { plaintext: string; prefix: string; hash: string } {
  const random = crypto.randomBytes(24).toString('base64url');
  const plaintext = `axg_${random}`;
  const prefix = plaintext.slice(0, 12);
  const hash = sha256Hex(plaintext);
  return { plaintext, prefix, hash };
}

/**
 * Enforces strict tenant isolation for non-super_admin users.
 */
export function canAccessOrg(req: AuthedRequest, targetOrgId: string | null | undefined): boolean {
  if (!req.adminUser) return false;
  if (req.adminUser.role === 'super_admin') return true;
  if (!targetOrgId) return false;
  return req.adminUser.organizationId === targetOrgId;
}

/**
 * Neutralizes CSV formula injection (CWE-1236) before RFC-4180 quoting.
 */
export function sanitizeCsvCell(value: unknown): string {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

