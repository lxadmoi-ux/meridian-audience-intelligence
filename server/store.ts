import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { AuditLogEntry, PlatformDatabase } from './types.ts';
import { buildSeedDatabase } from './seed.ts';
import { hashPassword } from './auth.ts';

const DATA_DIR = path.resolve(process.env.DATA_DIR || './data');
const DB_PATH = path.join(DATA_DIR, 'meridian-db.json');

let memoryDb: PlatformDatabase | null = null;

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function bootstrapEnvAdmin(db: PlatformDatabase): boolean {
  const passcode = process.env.PLATFORM_ADMIN_PASSCODE?.trim();
  const email = (process.env.PLATFORM_ADMIN_EMAIL || 'admin@meridian.local').trim().toLowerCase();
  if (!passcode || db.adminUsers.length > 0) return false;
  const { salt, hash } = hashPassword(passcode);
  db.adminUsers.push({
    id: `adm_${crypto.randomUUID().slice(0, 8)}`,
    organizationId: null,
    email,
    fullName: 'Platform Super Admin',
    role: 'super_admin',
    passwordSalt: salt,
    passwordHash: hash,
    mfaEnabled: false,
    status: 'active',
    lastLoginAt: null,
    createdAt: new Date().toISOString(),
  });
  db.auditLogs.push({
    id: `aud_${crypto.randomUUID().slice(0, 8)}`,
    organizationId: null,
    actorId: null,
    actorLabel: 'Env Bootstrap',
    action: 'ADMIN_BOOTSTRAPPED',
    entityType: 'admin_user',
    detail: `Super admin account ${email} bootstrapped from environment.`,
    createdAt: new Date().toISOString(),
  });
  return true;
}

export function loadDatabase(): PlatformDatabase {
  if (memoryDb) return memoryDb;
  ensureDir();
  if (fs.existsSync(DB_PATH)) {
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      memoryDb = JSON.parse(raw) as PlatformDatabase;
      // Refresh Gemini connector status dynamically from runtime env
      const gem = memoryDb.integrations.find((i) => i.providerKey === 'gemini');
      if (gem) {
        gem.status = process.env.GEMINI_API_KEY ? 'connected' : 'unconfigured';
      }
      if (bootstrapEnvAdmin(memoryDb)) saveDatabase(memoryDb);
      return memoryDb;
    } catch {
      // Corrupt file backup and rebuild cleanly
      fs.renameSync(DB_PATH, `${DB_PATH}.corrupt.${Date.now()}`);
    }
  }
  memoryDb = buildSeedDatabase();
  bootstrapEnvAdmin(memoryDb);
  saveDatabase(memoryDb);
  return memoryDb;
}

export function saveDatabase(db: PlatformDatabase): void {
  ensureDir();
  db.meta.updatedAt = new Date().toISOString();
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
  memoryDb = db;
}

export function appendAudit(
  db: PlatformDatabase,
  entry: Omit<AuditLogEntry, 'id' | 'createdAt'>
): void {
  db.auditLogs.push({
    ...entry,
    id: `aud_${crypto.randomUUID().slice(0, 10)}`,
    createdAt: new Date().toISOString(),
  });
  if (db.auditLogs.length > 5000) {
    db.auditLogs = db.auditLogs.slice(-5000);
  }
}
