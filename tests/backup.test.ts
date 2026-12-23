import { describe, expect, it } from 'vitest';
import {
  BACKUP_FORMAT_ID,
  createPlatformBackupEnvelope,
  replaceDatabaseInPlace,
  validatePlatformBackupPayload,
} from '../server/backup.ts';
import type { AdminUser, PlatformDatabase } from '../server/types.ts';

function makeMinimalDb(brandName = 'Argxi Reserve', userCount = 2): PlatformDatabase {
  const users = Array.from({ length: userCount }, (_, i) => ({
    id: `usr_${i}`,
    organizationId: 'org_1',
    workspaceId: 'ws_1',
    firstName: 'Test',
    lastName: `User${i}`,
    email: `user${i}@example.com`,
    phone: '+2348000000000',
    verificationStatus: 'fully_verified' as const,
    accountStatus: 'active' as const,
    registeredAt: '2026-01-01T00:00:00.000Z',
    lastActiveAt: '2026-12-01T00:00:00.000Z',
    countryId: 'ctry_ng',
    admin1Id: 'adm1_lagos',
    cityId: 'city_lagos_ikeja',
    locationVerification: 'self_reported' as const,
    locationConfidence: 0.7,
    age: 26,
    ageBracket: '25-34' as const,
    genderVoluntary: 'Prefer not to say' as const,
    registrationSource: 'organic' as const,
    preferredChannel: 'email' as const,
    interests: ['tech'],
    engagementFrequency: 5,
    acquisitionCostUsd: 0,
    verificationScore: 80,
    engagementScore: 60,
    referralContribution: 0,
    riskScore: 5,
    marketingConsent: true,
    analyticsConsent: true,
    previousCampaignIds: [],
    provenanceSource: 'test',
    profileHistory: [],
  }));

  return {
    meta: {
      datasetLabel: 'Test Snapshot',
      isDemonstrationData: false,
      schemaVersion: '1.0.0',
      bootstrappedAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-12-22T00:00:00.000Z',
    },
    whitelabel: { brandName } as PlatformDatabase['whitelabel'],
    organizations: [{ id: 'org_1', name: 'Org 1', slug: 'org-1', primaryRegion: 'Global', cohortMinSize: 5, createdAt: '2026-01-01T00:00:00.000Z' }],
    workspaces: [{ id: 'ws_1', organizationId: 'org_1', name: 'Main', regionFocus: 'Global', defaultCurrency: 'USD', createdAt: '2026-01-01T00:00:00.000Z' }],
    adminUsers: [],
    users,
    identityRecords: [],
    consents: [],
    events: [],
    segments: [],
    campaigns: [],
    entries: [],
    winners: [],
    referralCodes: [],
    referralEvents: [],
    attributions: [],
    fraudSignals: [],
    investigations: [],
    notifications: [],
    integrations: [],
    apiKeys: [],
    webhooks: [],
    retentionPolicies: [],
    reportTemplates: [],
    auditLogs: [],
    fraudRules: {
      autoFlagRiskScore: 70,
      velocityRegistrationsPerHour: 10,
      sharedDeviceThreshold: 3,
      blockDisposableDomains: true,
    },
  };
}

describe('Platform Backup Export & Import Engine', () => {
  it('creates and validates a checksum-verified backup envelope', () => {
    const db = makeMinimalDb('Migrated Brand', 3);
    const envelope = createPlatformBackupEnvelope(db);
    expect(envelope.format).toBe(BACKUP_FORMAT_ID);
    expect(envelope.checksumSha256).toHaveLength(64);
    expect(envelope.counts.users).toBe(3);

    const check = validatePlatformBackupPayload(envelope);
    expect(check.valid).toBe(true);
    expect(check.sourceFormat).toBe('envelope');
    expect(check.checksumVerified).toBe(true);
    expect(check.brandName).toBe('Migrated Brand');
    expect(check.counts?.users).toBe(3);
  });

  it('rejects a tampered backup envelope with checksum mismatch', () => {
    const envelope = createPlatformBackupEnvelope(makeMinimalDb());
    envelope.data.whitelabel.brandName = 'Tampered Brand';

    const check = validatePlatformBackupPayload(envelope);
    expect(check.valid).toBe(false);
    expect(check.checksumVerified).toBe(false);
    expect(check.errors.some((e) => e.toLowerCase().includes('checksum'))).toBe(true);
  });

  it('accepts raw database JSON with a warning and rejects malformed objects', () => {
    const rawCheck = validatePlatformBackupPayload(makeMinimalDb('Raw Host', 1));
    expect(rawCheck.valid).toBe(true);
    expect(rawCheck.sourceFormat).toBe('raw_db');
    expect(rawCheck.warnings.length).toBeGreaterThan(0);

    const badCheck = validatePlatformBackupPayload({ hello: 'world' });
    expect(badCheck.valid).toBe(false);
    expect(badCheck.errors.length).toBeGreaterThan(0);
  });

  it('replaces live database in-place while preserving object identity and current admin', () => {
    const liveDb = makeMinimalDb('Old Host', 1);
    const liveRef = liveDb;
    const incomingDb = makeMinimalDb('New Host', 4);
    const currentAdmin: AdminUser = {
      id: 'adm_current',
      organizationId: null,
      email: 'owner@argxi.local',
      fullName: 'Owner',
      role: 'super_admin',
      passwordSalt: 's',
      passwordHash: 'h',
      mfaEnabled: false,
      status: 'active',
      lastLoginAt: null,
      createdAt: '2026-12-22T00:00:00.000Z',
    };

    const result = replaceDatabaseInPlace(liveDb, incomingDb, { preserveAdmin: currentAdmin });
    expect(result.preservedAdminInjected).toBe(true);
    expect(liveDb).toBe(liveRef);
    expect(liveDb.whitelabel.brandName).toBe('New Host');
    expect(liveDb.users).toHaveLength(4);
    expect(liveDb.adminUsers.some((a) => a.email === 'owner@argxi.local')).toBe(true);
  });
});
