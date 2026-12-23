import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { AuditLogEntry, PlatformDatabase, WhitelabelConfig } from './types.ts';
import { buildSeedDatabase } from './seed.ts';
import { hashPassword } from './auth.ts';
import { getChildGeoEntities } from './geoData.ts';
import { buildDefaultOpenPaySettings } from './openpay.ts';

export function buildDefaultWhitelabel(): WhitelabelConfig {
  return {
    brandName: (process.env.PLATFORM_BRAND_NAME || 'Argxi Reserve').trim(),
    tagline: 'Curated deals, verified drops & member rewards',
    logoUrl: (process.env.PLATFORM_LOGO_URL || '').trim(),
    faviconUrl: '',
    supportEmail: (process.env.PLATFORM_SUPPORT_EMAIL || 'concierge@argxi.local').trim(),
    legalCompanyName: 'Argxi Consumer Group',
    footerText: 'Verified member drops, partner privileges, and transparent rewards.',
    termsUrl: '',
    privacyUrl: '',
    themePreset: 'obsidian-gold',
    fontFamily: 'lato',
    primaryColor: (process.env.PLATFORM_PRIMARY_COLOR || '#111827').trim(),
    accentColor: (process.env.PLATFORM_ACCENT_COLOR || '#B45309').trim(),
    brandGradientFrom: '#D97706',
    brandGradientTo: '#1E3A8A',
    brandGradientDirection: 'diagonal',
    brandShadowStrength: 65,
    defaultTheme: 'light',
    currencyCode: 'USD',
    heroEyebrow: 'Private Member Releases',
    heroHeadline: 'Curated deals and verified giveaways, reserved for members.',
    heroSubheadline:
      'Access limited hardware drops, partner privileges, and cash-value offers with one verified identity profile.',
    heroCtaLabel: 'Claim Member Access',
    featuredBannerEnabled: true,
    featuredBannerText: 'New seasonal collection is open for verified members.',
    featuredBannerCta: 'Explore Drops',
    showPrizePools: true,
    showEntryCounts: true,
    showTruemoiBadge: false,
    enableReferrals: true,
    requireOnboardingAfterOAuth: true,
    showHowItWorks: true,
    showRecentWinners: true,
    showTrustSection: true,
    showFaqSection: true,
    showLocationDiscovery: true,
    showFeaturedCarousel: true,
    showHotPoolsCarousel: true,
    showWinnersCarousel: true,
    carouselAutoplaySeconds: 6,
    featuredCampaignIds: [],
    hotCampaignIds: [],
    freeParticipationDisclosure: '',
    faqItems: [
      {
        id: 'faq_free',
        question: 'How do I join a drop?',
        answer: 'Open any live release, confirm you meet the eligibility criteria, and submit your entry with your member profile.',
      },
      {
        id: 'faq_selection',
        question: 'How are winners selected?',
        answer: 'Eligible entries are evaluated against the published age, location, and account requirements for that release.',
      },
      {
        id: 'faq_verification',
        question: 'Why verify my account?',
        answer: 'Verification unlocks higher-tier releases and streamlines prize fulfillment.',
      },
      {
        id: 'faq_location',
        question: 'How is my location used?',
        answer: 'Your selected country, state, and city determine which regional offers are shown to you.',
      },
      {
        id: 'faq_claim',
        question: 'How do I claim a reward?',
        answer: 'Selected members receive claim instructions inside their account dashboard and notifications.',
      },
    ],
    socialLinks: {
      website: '',
      twitter: '',
      instagram: '',
    },
    updatedAt: new Date().toISOString(),
  };
}

export const DATA_DIR = path.resolve(process.env.DATA_DIR || './data');
export const DB_PATH = path.join(DATA_DIR, 'argxi-audience-db.json');
const LEGACY_DB_PATH = path.join(DATA_DIR, 'meridian-db.json');

let memoryDb: PlatformDatabase | null = null;

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function bootstrapWhitelabel(db: PlatformDatabase): boolean {
  const defaults = buildDefaultWhitelabel();
  if (!db.whitelabel) {
    db.whitelabel = defaults;
    return true;
  }
  let changed = false;
  for (const key of Object.keys(defaults) as (keyof WhitelabelConfig)[]) {
    if (db.whitelabel[key] === undefined) {
      (db.whitelabel as any)[key] = defaults[key];
      changed = true;
    }
  }
  if (!db.whitelabel.socialLinks) {
    db.whitelabel.socialLinks = defaults.socialLinks;
    changed = true;
  }
  if (!Array.isArray(db.whitelabel.faqItems)) {
    db.whitelabel.faqItems = defaults.faqItems;
    changed = true;
  }
  // Clear legacy verbose seeded disclosure & FAQ hints if untouched by admin
  if (
    db.whitelabel.freeParticipationDisclosure ===
    'Participation is always free with no purchase necessary. Entering a campaign does not guarantee selection.'
  ) {
    db.whitelabel.freeParticipationDisclosure = '';
    changed = true;
  }
  if (
    Array.isArray(db.whitelabel.faqItems) &&
    db.whitelabel.faqItems.some(
      (item) =>
        item.answer.includes('No purchase or payment method is required') ||
        item.answer.includes('entering does not guarantee winning')
    )
  ) {
    db.whitelabel.faqItems = defaults.faqItems;
    changed = true;
  }
  if (!Array.isArray(db.whitelabel.featuredCampaignIds)) {
    db.whitelabel.featuredCampaignIds = [];
    changed = true;
  }
  if (!Array.isArray(db.whitelabel.hotCampaignIds)) {
    db.whitelabel.hotCampaignIds = [];
    changed = true;
  }
  if (!Array.isArray(db.customGeoEntities)) {
    db.customGeoEntities = [];
    changed = true;
  }
  if (!db.customDemographics || typeof db.customDemographics !== 'object') {
    db.customDemographics = {};
    changed = true;
  }
  if (!db.payoutConfig) {
    db.payoutConfig = buildDefaultOpenPaySettings();
    changed = true;
  }
  if (!Array.isArray(db.payouts)) {
    db.payouts = [];
    changed = true;
  }
  // Ensure OpenPay integration connector exists and reflects runtime env
  const hasOpenPayKey = Boolean(process.env.OPENPAY_API_KEY?.trim());
  const openPayIdx = db.integrations.findIndex((i) => i.providerKey === 'openpay');
  if (openPayIdx === -1) {
    db.integrations.unshift({
      id: 'int_openpay',
      organizationId: db.organizations[0]?.id || 'org_meridian_global',
      providerKey: 'openpay',
      category: 'Payments',
      displayName: 'OpenPay (@fiatden/openpay) — Fiat & Crypto Payouts',
      status: hasOpenPayKey ? 'connected' : 'unconfigured',
      endpointHint: 'Unified fiat bank & crypto wallet winner payouts',
      requiredEnvVar: 'OPENPAY_API_KEY',
      lastSyncAt: hasOpenPayKey ? new Date().toISOString() : null,
    });
    changed = true;
  } else {
    const nextStatus = hasOpenPayKey ? 'connected' : 'unconfigured';
    if (db.integrations[openPayIdx].status !== nextStatus) {
      db.integrations[openPayIdx].status = nextStatus;
      changed = true;
    }
  }
  // Drop removed legacy mapConfig key from persisted JSON
  if ('mapConfig' in (db as unknown as Record<string, unknown>)) {
    delete (db as unknown as Record<string, unknown>).mapConfig;
    changed = true;
  }
  // Backfill localityId (ward/community) deterministically for existing users
  for (let i = 0; i < db.users.length; i++) {
    const u = db.users[i];
    if (!u.localityId && u.cityId) {
      const locs = getChildGeoEntities(u.cityId, db).filter((g) => g.level === 'locality');
      if (locs.length > 0) {
        u.localityId = locs[i % locs.length].id;
        changed = true;
      }
    }
  }
  // Backfill poolFundingStatus consistency for legacy seeded/persisted campaigns
  for (const c of db.campaigns) {
    if (c.id === 'cmp_global_referral' && !c.poolFundingStatus) {
      c.payoutRail = c.payoutRail || 'fiat';
      c.payoutCurrency = c.payoutCurrency || 'USD';
      c.poolFundingStatus = 'funded';
      c.poolFundingRail = 'fiat';
      c.poolFundingCurrency = c.payoutCurrency;
      c.poolFundedAmount = c.poolFundedAmount ?? 6250;
      c.poolRemainingAmount = c.poolRemainingAmount ?? 6250;
      c.poolFundingProvider = c.poolFundingProvider || 'escrow_seed';
      c.poolFundedAt = c.poolFundedAt || c.createdAt;
      c.autoSettleOnEnd = true;
      changed = true;
    } else if (!c.poolFundingStatus) {
      c.poolFundingStatus = c.payoutRail && c.payoutRail !== 'none' ? 'unfunded' : 'not_required';
      changed = true;
    }
  }
  return changed;
}

function bootstrapEnvAdmin(db: PlatformDatabase): boolean {
  const passcode = process.env.PLATFORM_ADMIN_PASSCODE?.trim();
  const email = (process.env.PLATFORM_ADMIN_EMAIL || 'admin@argxi.local').trim().toLowerCase();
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
  if (!fs.existsSync(DB_PATH) && fs.existsSync(LEGACY_DB_PATH)) {
    try {
      fs.copyFileSync(LEGACY_DB_PATH, DB_PATH);
    } catch {
      // ignore legacy migration error
    }
  }
  if (fs.existsSync(DB_PATH)) {
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      memoryDb = JSON.parse(raw) as PlatformDatabase;
      // Refresh Gemini connector status dynamically from runtime env
      const gem = memoryDb.integrations.find((i) => i.providerKey === 'gemini');
      if (gem) {
        gem.status = process.env.GEMINI_API_KEY ? 'connected' : 'unconfigured';
      }
      const changedAdmin = bootstrapEnvAdmin(memoryDb);
      const changedWl = bootstrapWhitelabel(memoryDb);
      if (changedAdmin || changedWl) saveDatabase(memoryDb);
      return memoryDb;
    } catch {
      // Corrupt file backup and rebuild cleanly
      fs.renameSync(DB_PATH, `${DB_PATH}.corrupt.${Date.now()}`);
    }
  }
  memoryDb = buildSeedDatabase();
  bootstrapEnvAdmin(memoryDb);
  bootstrapWhitelabel(memoryDb);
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

export function refreshDatabaseRuntimeState(db: PlatformDatabase): void {
  const gem = db.integrations.find((i) => i.providerKey === 'gemini');
  if (gem) {
    gem.status = process.env.GEMINI_API_KEY ? 'connected' : 'unconfigured';
  }
  bootstrapWhitelabel(db);
  memoryDb = db;
}

export function getDatabaseFileInfo(): { path: string; sizeBytes: number; updatedAt: string | null } {
  try {
    if (fs.existsSync(DB_PATH)) {
      const stat = fs.statSync(DB_PATH);
      return {
        path: DB_PATH,
        sizeBytes: stat.size,
        updatedAt: stat.mtime.toISOString(),
      };
    }
  } catch {
    // ignore stat failure
  }
  return { path: DB_PATH, sizeBytes: 0, updatedAt: null };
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
