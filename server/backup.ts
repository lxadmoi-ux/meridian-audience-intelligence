import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AdminUser, PlatformDatabase } from './types.ts';

export const BACKUP_FORMAT_ID = 'argxi-platform-backup';
export const BACKUP_FORMAT_VERSION = 1;

export interface BackupCounts {
  organizations: number;
  workspaces: number;
  adminUsers: number;
  users: number;
  identityRecords: number;
  consents: number;
  events: number;
  segments: number;
  campaigns: number;
  entries: number;
  winners: number;
  drawRuns: number;
  referralCodes: number;
  referralEvents: number;
  attributions: number;
  fraudSignals: number;
  investigations: number;
  notifications: number;
  integrations: number;
  apiKeys: number;
  webhooks: number;
  payouts: number;
  retentionPolicies: number;
  reportTemplates: number;
  auditLogs: number;
  customGeoEntities: number;
}

export interface PlatformBackupEnvelope {
  format: typeof BACKUP_FORMAT_ID;
  formatVersion: typeof BACKUP_FORMAT_VERSION;
  exportedAt: string;
  schemaVersion: string;
  checksumSha256: string;
  counts: BackupCounts;
  data: PlatformDatabase;
}

export interface BackupValidationResult {
  valid: boolean;
  sourceFormat: 'envelope' | 'raw_db' | 'unknown';
  checksumVerified: boolean | null;
  exportedAt: string | null;
  schemaVersion: string | null;
  brandName: string | null;
  counts: BackupCounts | null;
  warnings: string[];
  errors: string[];
  database: PlatformDatabase | null;
}

const REQUIRED_ARRAY_KEYS = [
  'organizations',
  'workspaces',
  'adminUsers',
  'users',
  'identityRecords',
  'consents',
  'events',
  'segments',
  'campaigns',
  'entries',
  'winners',
  'referralCodes',
  'referralEvents',
  'attributions',
  'fraudSignals',
  'investigations',
  'notifications',
  'integrations',
  'apiKeys',
  'webhooks',
  'retentionPolicies',
  'reportTemplates',
  'auditLogs',
] as const;

export function computeBackupCounts(db: PlatformDatabase): BackupCounts {
  return {
    organizations: Array.isArray(db.organizations) ? db.organizations.length : 0,
    workspaces: Array.isArray(db.workspaces) ? db.workspaces.length : 0,
    adminUsers: Array.isArray(db.adminUsers) ? db.adminUsers.length : 0,
    users: Array.isArray(db.users) ? db.users.length : 0,
    identityRecords: Array.isArray(db.identityRecords) ? db.identityRecords.length : 0,
    consents: Array.isArray(db.consents) ? db.consents.length : 0,
    events: Array.isArray(db.events) ? db.events.length : 0,
    segments: Array.isArray(db.segments) ? db.segments.length : 0,
    campaigns: Array.isArray(db.campaigns) ? db.campaigns.length : 0,
    entries: Array.isArray(db.entries) ? db.entries.length : 0,
    winners: Array.isArray(db.winners) ? db.winners.length : 0,
    drawRuns: Array.isArray(db.drawRuns) ? db.drawRuns.length : 0,
    referralCodes: Array.isArray(db.referralCodes) ? db.referralCodes.length : 0,
    referralEvents: Array.isArray(db.referralEvents) ? db.referralEvents.length : 0,
    attributions: Array.isArray(db.attributions) ? db.attributions.length : 0,
    fraudSignals: Array.isArray(db.fraudSignals) ? db.fraudSignals.length : 0,
    investigations: Array.isArray(db.investigations) ? db.investigations.length : 0,
    notifications: Array.isArray(db.notifications) ? db.notifications.length : 0,
    integrations: Array.isArray(db.integrations) ? db.integrations.length : 0,
    apiKeys: Array.isArray(db.apiKeys) ? db.apiKeys.length : 0,
    webhooks: Array.isArray(db.webhooks) ? db.webhooks.length : 0,
    payouts: Array.isArray(db.payouts) ? db.payouts.length : 0,
    retentionPolicies: Array.isArray(db.retentionPolicies) ? db.retentionPolicies.length : 0,
    reportTemplates: Array.isArray(db.reportTemplates) ? db.reportTemplates.length : 0,
    auditLogs: Array.isArray(db.auditLogs) ? db.auditLogs.length : 0,
    customGeoEntities: Array.isArray(db.customGeoEntities) ? db.customGeoEntities.length : 0,
  };
}

export function computeDataChecksum(data: PlatformDatabase): string {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(data), 'utf8')
    .digest('hex');
}

export function createPlatformBackupEnvelope(db: PlatformDatabase): PlatformBackupEnvelope {
  const cloned = JSON.parse(JSON.stringify(db)) as PlatformDatabase;
  return {
    format: BACKUP_FORMAT_ID,
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    schemaVersion: cloned.meta?.schemaVersion || '1.0.0',
    checksumSha256: computeDataChecksum(cloned),
    counts: computeBackupCounts(cloned),
    data: cloned,
  };
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

export function validatePlatformBackupPayload(payload: unknown): BackupValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!isPlainObject(payload)) {
    return {
      valid: false,
      sourceFormat: 'unknown',
      checksumVerified: null,
      exportedAt: null,
      schemaVersion: null,
      brandName: null,
      counts: null,
      warnings: [],
      errors: ['Backup file must be a JSON object.'],
      database: null,
    };
  }

  let sourceFormat: 'envelope' | 'raw_db' = 'raw_db';
  let candidate: Record<string, unknown> = payload;
  let checksumVerified: boolean | null = null;
  let exportedAt: string | null = null;

  if (payload.format === BACKUP_FORMAT_ID) {
    sourceFormat = 'envelope';
    if (typeof payload.exportedAt === 'string') exportedAt = payload.exportedAt;
    if (payload.formatVersion !== BACKUP_FORMAT_VERSION) {
      warnings.push(
        `Backup formatVersion is ${String(payload.formatVersion)}; expected ${BACKUP_FORMAT_VERSION}. Proceeding with best-effort check.`
      );
    }
    if (!isPlainObject(payload.data)) {
      return {
        valid: false,
        sourceFormat,
        checksumVerified: false,
        exportedAt,
        schemaVersion: null,
        brandName: null,
        counts: null,
        warnings,
        errors: ['Backup envelope is missing a valid "data" object.'],
        database: null,
      };
    }
    candidate = payload.data;

    if (typeof payload.checksumSha256 === 'string' && payload.checksumSha256.length > 0) {
      const actual = computeDataChecksum(candidate as unknown as PlatformDatabase);
      const a = Buffer.from(actual, 'utf8');
      const b = Buffer.from(payload.checksumSha256.trim().toLowerCase(), 'utf8');
      checksumVerified = a.length === b.length && crypto.timingSafeEqual(a, b);
      if (!checksumVerified) {
        errors.push('SHA-256 checksum mismatch — backup file may be corrupted or modified.');
      }
    } else {
      checksumVerified = null;
      warnings.push('Backup envelope did not include a SHA-256 checksum.');
    }
  } else {
    warnings.push('Raw database JSON detected (no backup envelope checksum). Verify file source before restoring.');
  }

  if (!isPlainObject(candidate.meta)) {
    errors.push('Missing required "meta" metadata object.');
  }
  for (const key of REQUIRED_ARRAY_KEYS) {
    if (!Array.isArray(candidate[key])) {
      errors.push(`Missing or invalid collection array: "${key}".`);
    }
  }
  if (!isPlainObject(candidate.fraudRules)) {
    errors.push('Missing required "fraudRules" configuration object.');
  }

  const dbObj = candidate as unknown as PlatformDatabase;
  if (Array.isArray(candidate.organizations) && candidate.organizations.length === 0) {
    errors.push('Backup contains zero organizations.');
  }
  if (Array.isArray(candidate.workspaces) && candidate.workspaces.length === 0) {
    errors.push('Backup contains zero workspaces.');
  }
  if (Array.isArray(candidate.adminUsers) && candidate.adminUsers.length === 0) {
    warnings.push('Backup contains zero admin accounts; your current Super Admin login will be preserved.');
  }
  if (Array.isArray(candidate.payouts) && candidate.payouts.length > 0) {
    warnings.push('Make sure OPENPAY_API_KEY and related webhook secrets are set on the new host for live payouts.');
  }
  if (Array.isArray(candidate.apiKeys) && candidate.apiKeys.length > 0) {
    warnings.push('API keys store SHA-256 hashes only and carry over seamlessly (plaintext keys are never exported).');
  }

  if (errors.length > 0) {
    return {
      valid: false,
      sourceFormat,
      checksumVerified,
      exportedAt,
      schemaVersion: isPlainObject(candidate.meta) && typeof candidate.meta.schemaVersion === 'string'
        ? candidate.meta.schemaVersion
        : null,
      brandName: null,
      counts: null,
      warnings,
      errors,
      database: null,
    };
  }

  // Ensure optional collections exist as arrays/objects
  const normalized = JSON.parse(JSON.stringify(dbObj)) as PlatformDatabase;
  if (!Array.isArray(normalized.drawRuns)) normalized.drawRuns = [];
  if (!Array.isArray(normalized.payouts)) normalized.payouts = [];
  if (!Array.isArray(normalized.customGeoEntities)) normalized.customGeoEntities = [];
  if (!normalized.customDemographics || typeof normalized.customDemographics !== 'object') {
    normalized.customDemographics = {};
  }

  return {
    valid: true,
    sourceFormat,
    checksumVerified,
    exportedAt,
    schemaVersion: normalized.meta?.schemaVersion || '1.0.0',
    brandName: normalized.whitelabel?.brandName || null,
    counts: computeBackupCounts(normalized),
    warnings,
    errors: [],
    database: normalized,
  };
}

/**
 * Replaces the live in-memory `db` object's properties in-place so every route
 * closure holding `const db = loadDatabase()` immediately reflects the restore.
 */
export function replaceDatabaseInPlace(
  targetDb: PlatformDatabase,
  nextDb: PlatformDatabase,
  options?: {
    preserveAdmin?: AdminUser | null;
  }
): { preservedAdminInjected: boolean } {
  let preservedAdminInjected = false;
  const preserve = options?.preserveAdmin;
  if (preserve) {
    const exists = nextDb.adminUsers.some(
      (a) => a.email.toLowerCase() === preserve.email.toLowerCase()
    );
    if (!exists) {
      nextDb.adminUsers.unshift({ ...preserve });
      preservedAdminInjected = true;
    }
  }

  const targetRecord = targetDb as unknown as Record<string, unknown>;
  for (const key of Object.keys(targetRecord)) {
    delete targetRecord[key];
  }
  const nextRecord = nextDb as unknown as Record<string, unknown>;
  for (const key of Object.keys(nextRecord)) {
    targetRecord[key] = nextRecord[key];
  }
  return { preservedAdminInjected };
}

export function writeSafetyBackupFile(dataDir: string, db: PlatformDatabase): string {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `argxi-audience-db.pre-import.${stamp}.json`;
  const fullPath = path.join(dataDir, filename);
  fs.writeFileSync(fullPath, JSON.stringify(createPlatformBackupEnvelope(db), null, 2), 'utf8');
  // Keep only the 10 most recent pre-import safety snapshots
  try {
    const files = fs
      .readdirSync(dataDir)
      .filter((f) => f.startsWith('argxi-audience-db.pre-import.') && f.endsWith('.json'))
      .sort();
    while (files.length > 10) {
      const oldest = files.shift();
      if (oldest) fs.unlinkSync(path.join(dataDir, oldest));
    }
  } catch {
    // non-fatal cleanup
  }
  return filename;
}

export function listSafetyBackups(dataDir: string): { filename: string; sizeBytes: number; createdAt: string }[] {
  if (!fs.existsSync(dataDir)) return [];
  try {
    return fs
      .readdirSync(dataDir)
      .filter((f) => f.startsWith('argxi-audience-db.pre-import.') && f.endsWith('.json'))
      .map((filename) => {
        const stat = fs.statSync(path.join(dataDir, filename));
        return {
          filename,
          sizeBytes: stat.size,
          createdAt: stat.mtime.toISOString(),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}
