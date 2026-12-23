import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import express, { type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';
import {
  DATA_DIR,
  loadDatabase,
  saveDatabase,
  appendAudit,
  buildDefaultWhitelabel,
  getDatabaseFileInfo,
  refreshDatabaseRuntimeState,
} from './server/store.ts';
import {
  computeBackupCounts,
  createPlatformBackupEnvelope,
  listSafetyBackups,
  replaceDatabaseInPlace,
  validatePlatformBackupPayload,
  writeSafetyBackupFile,
} from './server/backup.ts';
import {
  canAccessOrg,
  createAuthMiddleware,
  createMemberAuthMiddleware,
  generateApiKey,
  hashPassword,
  requirePermission,
  resolveOrganizationId,
  revokeToken,
  ROLE_PERMISSIONS,
  sanitizeCsvCell,
  sha256Hex,
  signMemberToken,
  signSessionToken,
  toSafeAdmin,
  verifyPassword,
  type AuthedRequest,
  type MemberAuthedRequest,
} from './server/auth.ts';
import {
  TRUEMOI_SDK_VERSION,
  TRUEMOI_SESSION_COOKIE,
  TRUEMOI_STATE_COOKIE,
  TRUEMOI_WEBHOOK_SIGNATURE_HEADER,
  WEBHOOK_EVENT_TYPES,
  applyTruemoiSnapshotToUser,
  consumePendingOAuthState,
  createPkcePair,
  createTruemoiDeveloperClient,
  createTruemoiIdentityClient,
  createTruemoiOAuthClient,
  deleteTruemoiSession,
  extractTruemoiVerificationSnapshot,
  getTruemoiConfig,
  getTruemoiSession,
  getTruemoiSessionByMember,
  getVerifiedCountry,
  isAllowedRequestOrigin,
  parseTruemoiPortalReturn,
  refreshTruemoiSession,
  renderOAuthCallbackHtml,
  saveTruemoiSession,
  storePendingOAuthState,
  verifyWebhookSignature,
  type WebhookEvent,
} from './server/truemoi.ts';
import {
  checkCampaignEligibility,
  computeAttribution,
  computeAudiencePropensityScores,
  computeDashboardMetrics,
  computeEquityAndFairnessIntelligence,
  computeGeoAggregations,
  computeGeoGapSignals,
  computeGeoTrends,
  computePayoutIntelligence,
  computeSmartCampaignRecommendations,
  DEFAULT_DRAW_POLICY,
  DEFAULT_OPPORTUNITY_WEIGHTS,
  evaluateFraudForUser,
  evaluateSegmentNode,
  matchesUserGeo,
  previewSegment,
  resolveDrawPolicy,
  selectFairWinners,
  simulateCampaign,
  simulateFairDraw,
} from './server/engines.ts';
import {
  AD_CONTEXT_AGE_BRACKETS,
  buildAudienceContext,
  estimateAgeCohortReach,
  evaluateAdEligibility,
  getAudienceContextSchemaContract,
  signAudienceContextToken,
  verifyAudienceContextToken,
  type AdEligibilityCriteria,
} from './server/adContext.ts';
import {
  DEFAULT_CRYPTO_NETWORKS,
  WEBHOOK_SIGNATURE_HEADER,
  WEBHOOK_SIGNATURE_V1_HEADER,
  WEBHOOK_TIMESTAMP_HEADER,
  approveOpenPayPayoutRemote,
  approxUsdValue,
  buildDefaultOpenPaySettings,
  cancelOpenPayPayoutRemote,
  createPoolFundingCharge,
  dispatchBulkOpenPayPayouts,
  dispatchOpenPayPayout,
  getCurrencyMeta,
  getOpenPayRuntimeConfig,
  hasMatchingPayoutAccount,
  hashPayoutDestination,
  listAvailableCurrencies,
  quoteOpenPayFx,
  rejectOpenPayPayoutRemote,
  summarizeDestination,
  toMinorUnits,
  toSafePayoutAccount,
  validateCryptoAddress,
  verifyPoolFundingCharge,
  verifyWebhookSignature as verifyOpenPayWebhookSignature,
} from './server/openpay.ts';
import {
  GEO_ENTITIES,
  INTEREST_TAXONOMY,
  getAllGeoEntities,
  getGeoBreadcrumb,
  getGeoEntityById,
  resolveGeoLineage,
} from './server/geoData.ts';
import { generateReport, REPORT_CATALOG, reportToCsv } from './server/reports.ts';
import type {
  AdminRole,
  AudienceSegment,
  AudienceUser,
  Campaign,
  CampaignDrawPolicy,
  DrawRunRecord,
  OpportunityWeights,
  SegmentRuleGroup,
} from './server/types.ts';

const app = express();
const PORT = Number(process.env.PORT || 3000);
app.disable('x-powered-by');
// CRITICAL for AI Studio Nginx reverse proxy (X-Forwarded-Proto: https) so Secure SameSite=None cookies emit properly
app.set('trust proxy', 1);
app.use(cookieParser());
const standardJsonParser = express.json({
  limit: '2mb',
  verify: (req: Request & { rawBody?: string }, _res, buf) => {
    if (
      req.originalUrl?.startsWith('/api/webhooks/truemoi') ||
      req.originalUrl?.startsWith('/api/webhooks/openpay')
    ) {
      req.rawBody = buf.toString('utf8');
    }
  },
});
const backupJsonParser = express.json({ limit: '50mb' });
app.use((req, res, next) => {
  if (
    req.originalUrl?.startsWith('/api/admin/backup/validate') ||
    req.originalUrl?.startsWith('/api/admin/backup/import')
  ) {
    backupJsonParser(req, res, next);
    return;
  }
  standardJsonParser(req, res, next);
});

// Security headers suitable for preview iframe & enterprise deployment
const allowedCorsOrigins = new Set(
  (process.env['CORS_ALLOWED_ORIGINS'] || '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean)
);
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin.replace(/\/+$/, '') : '';
  const isPublicSchema = req.path === '/api/v1/audience/schema';
  const isBridgeRoute =
    req.path.startsWith('/api/v1/audience/') || req.path === '/api/v1/ad-events/ingest';
  if (isPublicSchema) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  } else if (isBridgeRoute && origin && allowedCorsOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-API-Key, X-Audience-Token');
  }
  if (req.method === 'OPTIONS' && (isPublicSchema || isBridgeRoute)) {
    res.status(204).end();
    return;
  }
  next();
});

const db = loadDatabase();
const requireAuth = createAuthMiddleware((id) => db.adminUsers.find((a) => a.id === id));
const requireMemberAuth = createMemberAuthMiddleware((id) =>
  db.users.some((u) => u.id === id && u.accountStatus !== 'deleted' && u.accountStatus !== 'suspended')
);

function toSafeMember(u: AudienceUser) {
  const { passwordHash: _ph, passwordSalt: _ps, payoutAccount, ...safe } = u;
  return {
    ...safe,
    payoutAccount: toSafePayoutAccount(payoutAccount),
    hasPassword: Boolean(u.passwordHash),
    truemoiLinked: Boolean(u.truemoiSub),
    onboardingCompleted: Boolean(u.onboardingCompletedAt),
    countryName: getGeoEntityById(u.countryId, db)?.name || u.countryId,
    admin1Name: getGeoEntityById(u.admin1Id, db)?.name || u.admin1Id,
    cityName: getGeoEntityById(u.cityId, db)?.name || u.cityId,
    localityName: u.localityId ? getGeoEntityById(u.localityId, db)?.name || u.localityId : '',
  };
}

function getMemberBundle(u: AudienceUser) {
  const nowMs = Date.now();
  const entries = db.entries
    .filter((e) => e.userId === u.id)
    .map((e) => {
      const c = db.campaigns.find((x) => x.id === e.campaignId);
      const won = db.winners.find((w) => w.entryId === e.id);
      const campaignEnded = c ? new Date(c.endsAt).getTime() < nowMs || c.status === 'ended' : false;
      let selectionStatus:
        | 'participating'
        | 'campaign_closed'
        | 'draw_pending'
        | 'selected'
        | 'not_selected'
        | 'verification_required'
        | 'reward_processing'
        | 'reward_delivered' = 'participating';
      if (won) {
        if (won.claimStatus === 'fulfilled') selectionStatus = 'reward_delivered';
        else if (won.claimStatus === 'verified') selectionStatus = 'reward_processing';
        else selectionStatus = 'selected';
      } else if (u.verificationStatus === 'unverified' && c?.eligibility.requireVerification) {
        selectionStatus = 'verification_required';
      } else if (campaignEnded) {
        const hasWinners = c ? db.winners.some((w) => w.campaignId === c.id) : false;
        selectionStatus = hasWinners ? 'not_selected' : 'draw_pending';
      }
      return {
        ...e,
        entryReference: e.id.toUpperCase(),
        campaignName: c?.name || e.campaignId,
        campaignSlug: c?.slug || '',
        campaignCategory: c?.category || '',
        campaignStatus: c?.status || '',
        campaignEndsAt: c?.endsAt || null,
        selectionStatus,
        winner: won
          ? {
              id: won.id,
              rewardTitle: won.rewardTitle,
              claimStatus: won.claimStatus,
              payoutRail: won.payoutRail || c?.payoutRail || 'none',
              payoutAmount: won.payoutAmount ?? null,
              payoutCurrency: won.payoutCurrency || c?.payoutCurrency || null,
              payoutNetwork: won.payoutNetwork || c?.payoutNetwork || null,
              payoutStatus: won.payoutStatus || 'not_required',
              selectedAt: won.selectedAt,
              rewardValueUsd:
                c?.rewards.find((r) => r.title === won.rewardTitle)?.unitValueUsd ?? null,
            }
          : null,
      };
    })
    .sort((a, b) => new Date(b.enteredAt).getTime() - new Date(a.enteredAt).getTime());

  const rewards = entries
    .filter((e) => e.winner)
    .map((e) => {
      const won = e.winner!;
      const c = db.campaigns.find((x) => x.id === e.campaignId);
      const rewardDef = c?.rewards.find((r) => r.title === won.rewardTitle);
      const rawWinner = db.winners.find((w) => w.id === won.id);
      const needsDest =
        (won.payoutRail === 'fiat' || won.payoutRail === 'crypto') &&
        rawWinner?.payoutStatus === 'awaiting_destination';
      return {
        id: won.id,
        campaignId: e.campaignId,
        campaignName: e.campaignName,
        campaignSlug: e.campaignSlug,
        sponsorName: db.whitelabel?.brandName || 'Platform Sponsor',
        rewardTitle: won.rewardTitle,
        rewardType: rewardDef?.rewardType || 'merch',
        valueUsd: won.rewardValueUsd,
        payoutRail: won.payoutRail,
        payoutAmount: won.payoutAmount,
        payoutCurrency: won.payoutCurrency,
        payoutNetwork: won.payoutNetwork,
        payoutStatus: rawWinner?.payoutStatus || 'not_required',
        selectedAt: won.selectedAt,
        claimStatus: won.claimStatus,
        verificationRequired: u.verificationStatus !== 'fully_verified',
        claimInstructions:
          won.claimStatus === 'fulfilled' || rawWinner?.payoutStatus === 'success'
            ? 'Payout and fulfillment confirmed.'
            : needsDest
              ? `Add your ${won.payoutRail === 'crypto' ? `${won.payoutCurrency || 'crypto'} wallet` : `${won.payoutCurrency || 'bank'} account`} in Verification & Security to receive your reward.`
              : rawWinner?.payoutStatus === 'processing'
                ? 'Your OpenPay payout is currently processing.'
                : rawWinner?.payoutStatus === 'awaiting_approval'
                  ? 'Your reward is verified and awaiting final payout approval.'
                  : won.claimStatus === 'verified'
                    ? 'Verification confirmed. Fulfillment is in progress.'
                    : 'Complete identity verification under Verification to confirm prize claim.',
      };
    });

  // Real derived notifications from actual user activity & campaigns (zero fake alerts)
  const notifications: {
    id: string;
    category: 'entry' | 'deadline' | 'verification' | 'winner' | 'campaign';
    title: string;
    body: string;
    createdAt: string;
    campaignSlug?: string;
  }[] = [];

  for (const r of rewards) {
    const payoutHint =
      r.payoutRail === 'fiat' || r.payoutRail === 'crypto'
        ? r.payoutStatus === 'success'
          ? ` (${r.payoutAmount ?? ''} ${r.payoutCurrency || ''} credited via OpenPay)`
          : r.payoutStatus === 'awaiting_destination'
            ? ` — add your ${r.payoutRail === 'crypto' ? 'wallet' : 'bank account'} to receive payout`
            : r.payoutStatus === 'processing'
              ? ' — OpenPay payout processing'
              : ''
        : '';
    notifications.push({
      id: `notif_win_${r.id}`,
      category: 'winner',
      title: r.claimStatus === 'fulfilled' || r.payoutStatus === 'success'
        ? `Reward delivered: ${r.rewardTitle}`
        : `Selected for ${r.rewardTitle}`,
      body:
        r.claimStatus === 'fulfilled' || r.payoutStatus === 'success'
          ? `Fulfillment for "${r.campaignName}" has been confirmed${payoutHint}.`
          : `You were selected in "${r.campaignName}"${payoutHint}. Review your status in My Rewards.`,
      createdAt: r.selectedAt,
      campaignSlug: r.campaignSlug,
    });
  }

  for (const e of entries) {
    notifications.push({
      id: `notif_entry_${e.id}`,
      category: 'entry',
      title: `Entry recorded: ${e.campaignName}`,
      body: `Reference ${e.entryReference} confirmed.`,
      createdAt: e.enteredAt,
      campaignSlug: e.campaignSlug,
    });
    if (e.campaignEndsAt && e.campaignStatus === 'active') {
      const msLeft = new Date(e.campaignEndsAt).getTime() - nowMs;
      if (msLeft > 0 && msLeft < 7 * 86_400_000) {
        const days = Math.max(1, Math.ceil(msLeft / 86_400_000));
        notifications.push({
          id: `notif_due_${e.campaignId}`,
          category: 'deadline',
          title: `Closing in ${days}d: ${e.campaignName}`,
          body: `This active release closes on ${new Date(e.campaignEndsAt).toLocaleDateString()}.`,
          createdAt: new Date(nowMs - 3600_000).toISOString(),
          campaignSlug: e.campaignSlug,
        });
      }
    }
  }

  if (u.verificationStatus !== 'fully_verified') {
    notifications.push({
      id: `notif_verify_${u.id}`,
      category: 'verification',
      title: 'Complete verification for verified-only drops',
      body: 'Connecting Truemoi Identity helps confirm eligibility and speed up reward claims.',
      createdAt: u.registeredAt,
    });
  }

  notifications.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const referralsMade = db.referralEvents.filter((r) => r.referrerUserId === u.id).length;
  return {
    member: toSafeMember(u),
    entries,
    rewards,
    notifications: notifications.slice(0, 30),
    referralsMade,
    consents: db.consents.filter((c) => c.userId === u.id).slice(-20).reverse(),
  };
}

function ageToBracket(age: number): AudienceUser['ageBracket'] {
  if (age < 25) return '18-24';
  if (age < 35) return '25-34';
  if (age < 45) return '35-44';
  if (age < 55) return '45-54';
  return '55+';
}

const BASE_OAUTH_COOKIE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_OAUTH_COOKIE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

// Simple in-memory rate limiter for public endpoints & API ingestion
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string, maxPerMin: number): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (bucket.count >= maxPerMin) return false;
  bucket.count += 1;
  return true;
}

function getCohortMinSize(orgId: string | null): number {
  if (!orgId) return Number(process.env.COHORT_MIN_SIZE || 5);
  return db.organizations.find((o) => o.id === orgId)?.cohortMinSize || 5;
}

// =========================================================================
// HEALTH & METADATA
// =========================================================================
app.get('/api/health', (_req, res) => {
  const truemoiCfg = getTruemoiConfig();
  const openPayCfg = getOpenPayRuntimeConfig(db.payoutConfig || buildDefaultOpenPaySettings());
  res.json({
    ok: true,
    service: 'argxi-audience',
    isDemonstrationData: db.meta.isDemonstrationData,
    datasetLabel: db.meta.datasetLabel,
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
    readiness: {
      hasSessionSecret: Boolean(process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16),
      hasAudienceContextSecret: Boolean(process.env.AUDIENCE_CONTEXT_SECRET && process.env.AUDIENCE_CONTEXT_SECRET.length >= 16),
      hasTruemoiOAuth: truemoiCfg.configured,
      hasTruemoiWebhookSecret: truemoiCfg.hasWebhookSecret,
      hasOpenPayKey: openPayCfg.hasApiKey,
      hasOpenPayWebhookSecret: openPayCfg.hasWebhookSecret,
      truemoiSdkVersion: TRUEMOI_SDK_VERSION,
    },
  });
});

app.get('/api/meta/taxonomy', (_req, res) => {
  res.json({
    geoEntities: GEO_ENTITIES,
    interests: INTEREST_TAXONOMY,
    rolePermissions: ROLE_PERMISSIONS,
    reportCatalog: REPORT_CATALOG,
    datasetLabel: db.meta.datasetLabel,
    isDemonstrationData: db.meta.isDemonstrationData,
  });
});

// =========================================================================
// AUTHENTICATION (First-run claim + scrypt + HMAC Bearer token in memory)
// =========================================================================
app.get('/api/auth/status', (_req, res) => {
  res.json({
    requiresBootstrap: db.adminUsers.length === 0,
    envPasscodeConfigured: Boolean(process.env.PLATFORM_ADMIN_PASSCODE),
    hasOrganizations: db.organizations.length > 0,
  });
});

const bootstrapSchema = z.object({
  fullName: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(8).max(128),
});

app.post('/api/auth/bootstrap', (req, res) => {
  if (db.adminUsers.length > 0) {
    res.status(409).json({ error: 'Platform administrator already exists. Sign in instead.' });
    return;
  }
  const parsed = bootstrapSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid setup payload' });
    return;
  }
  const { salt, hash } = hashPassword(parsed.data.password);
  const admin = {
    id: `adm_${crypto.randomUUID().slice(0, 8)}`,
    organizationId: null,
    email: parsed.data.email.trim().toLowerCase(),
    fullName: parsed.data.fullName.trim(),
    role: 'super_admin' as AdminRole,
    passwordSalt: salt,
    passwordHash: hash,
    mfaEnabled: false,
    status: 'active' as const,
    lastLoginAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  };
  db.adminUsers.push(admin);
  appendAudit(db, {
    organizationId: null,
    actorId: admin.id,
    actorLabel: admin.email,
    action: 'FIRST_RUN_SUPER_ADMIN_CLAIMED',
    entityType: 'admin_user',
    entityId: admin.id,
    detail: 'Initial super administrator claimed on first run.',
  });
  saveDatabase(db);
  const token = signSessionToken(admin);
  res.status(201).json({
    token,
    user: toSafeAdmin(admin),
    permissions: ROLE_PERMISSIONS[admin.role],
    organizations: db.organizations,
    workspaces: db.workspaces,
  });
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

app.post('/api/auth/login', (req, res) => {
  const ip = req.ip || 'local';
  if (!checkRateLimit(`login:${ip}`, 30)) {
    res.status(429).json({ error: 'Too many login attempts. Please retry shortly.' });
    return;
  }
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid email and password are required.' });
    return;
  }
  const email = parsed.data.email.trim().toLowerCase();
  const user = db.adminUsers.find((a) => a.email === email);
  if (!user || user.status !== 'active' || !verifyPassword(parsed.data.password, user.passwordSalt, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid credentials.' });
    return;
  }
  user.lastLoginAt = new Date().toISOString();
  appendAudit(db, {
    organizationId: user.organizationId,
    actorId: user.id,
    actorLabel: user.email,
    action: 'ADMIN_SIGN_IN',
    entityType: 'admin_user',
    entityId: user.id,
    detail: `Signed in as ${user.role}.`,
  });
  saveDatabase(db);
  const token = signSessionToken(user);
  const orgs = user.role === 'super_admin'
    ? db.organizations
    : db.organizations.filter((o) => o.id === user.organizationId);
  const workspaces = user.role === 'super_admin'
    ? db.workspaces
    : db.workspaces.filter((w) => w.organizationId === user.organizationId);
  res.json({
    token,
    user: toSafeAdmin(user),
    permissions: ROLE_PERMISSIONS[user.role],
    organizations: orgs,
    workspaces,
  });
});

app.post('/api/auth/logout', (req, res) => {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) revokeToken(header.slice(7).trim());
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  const user = req.adminUser!;
  const orgs = user.role === 'super_admin'
    ? db.organizations
    : db.organizations.filter((o) => o.id === user.organizationId);
  const workspaces = user.role === 'super_admin'
    ? db.workspaces
    : db.workspaces.filter((w) => w.organizationId === user.organizationId);
  res.json({
    user: toSafeAdmin(user),
    permissions: ROLE_PERMISSIONS[user.role],
    organizations: orgs,
    workspaces,
  });
});

// =========================================================================
// DASHBOARD & NOTIFICATIONS
// =========================================================================
app.get('/api/dashboard', requireAuth, requirePermission('dashboard:read'), (req: AuthedRequest, res) => {
  const orgId = resolveOrganizationId(req, req.query.orgId as string | undefined);
  const rangeDays = Math.min(365, Math.max(7, Number(req.query.rangeDays) || 30));
  const data = computeDashboardMetrics(db, orgId, rangeDays);
  const notifications = db.notifications
    .filter((n) => !orgId || n.organizationId === orgId)
    .slice(0, 12);
  res.json({ ...data, notifications });
});

app.post('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
  const note = db.notifications.find((n) => n.id === req.params.id);
  if (!note || !canAccessOrg(req, note.organizationId)) {
    res.status(404).json({ error: 'Notification not found' });
    return;
  }
  note.read = true;
  saveDatabase(db);
  res.json({ ok: true });
});

// =========================================================================
// GEOGRAPHIC INTELLIGENCE (strictly separates first-party vs external data)
// =========================================================================
const geoLevelSchema = z.enum(['country', 'admin1', 'city', 'locality']);

app.get('/api/geo/search', requireAuth, requirePermission('geo:read'), (req: AuthedRequest, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const all = getAllGeoEntities(db).filter((g) => g.level !== 'continent');
  const matches = q
    ? all.filter((g) => g.name.toLowerCase().includes(q) || g.localLevelLabel.toLowerCase().includes(q))
    : all.slice(0, 20);
  res.json({
    results: matches.slice(0, 25).map((g) => ({
      id: g.id,
      name: g.name,
      level: g.level,
      localLevelLabel: g.localLevelLabel,
      parentId: g.parentId,
      breadcrumb: getGeoBreadcrumb(g.id, db)
        .filter((b) => b.level !== 'continent')
        .map((b) => b.name)
        .join(' › '),
    })),
  });
});

app.get('/api/geo/world', requireAuth, requirePermission('geo:read'), (req: AuthedRequest, res) => {
  const orgId = resolveOrganizationId(req, req.query.orgId as string | undefined);
  const rangeDays = Math.min(365, Math.max(7, Number(req.query.rangeDays) || 30));
  const parsedLevel = geoLevelSchema.safeParse(req.query.level || 'country');
  const level = parsedLevel.success ? parsedLevel.data : 'country';
  const parentId = (req.query.parentId as string | undefined) || null;
  const rows = computeGeoAggregations(
    db,
    orgId,
    level,
    parentId,
    rangeDays,
    DEFAULT_OPPORTUNITY_WEIGHTS,
    getCohortMinSize(orgId)
  );
  const gapSignals = computeGeoGapSignals(db, orgId, rows, 6);
  const trendSeries = computeGeoTrends(db, orgId, parentId, Math.min(90, rangeDays));
  res.json({
    level,
    parentId,
    rangeDays,
    rows,
    gapSignals,
    trendSeries,
    separationNotice: 'First-party registered platform audience and external population reference estimates are strictly separated.',
  });
});

app.get('/api/geo/entity/:id', requireAuth, requirePermission('geo:read'), (req: AuthedRequest, res) => {
  const orgId = resolveOrganizationId(req, req.query.orgId as string | undefined);
  const rangeDays = Math.min(365, Math.max(7, Number(req.query.rangeDays) || 30));
  const entity = getGeoEntityById(req.params.id, db);
  if (!entity) {
    res.status(404).json({ error: 'Geographic entity not found' });
    return;
  }
  const level: 'country' | 'admin1' | 'city' | 'locality' =
    entity.level === 'continent' || entity.level === 'country'
      ? 'country'
      : entity.level === 'admin1' || entity.level === 'admin2'
        ? 'admin1'
        : entity.level === 'city'
          ? 'city'
          : 'locality';
  const allAtLevel = computeGeoAggregations(db, orgId, level, null, rangeDays, DEFAULT_OPPORTUNITY_WEIGHTS, getCohortMinSize(orgId));
  const summary = allAtLevel.find((r) => r.geoId === entity.id) || null;
  const childLevel: 'admin1' | 'city' | 'locality' | null =
    entity.level === 'country'
      ? 'admin1'
      : entity.level === 'admin1'
        ? 'city'
        : entity.level === 'city'
          ? 'locality'
          : null;
  const children = childLevel
    ? computeGeoAggregations(db, orgId, childLevel, entity.id, rangeDays, DEFAULT_OPPORTUNITY_WEIGHTS, getCohortMinSize(orgId))
    : [];
  const gapSignals = computeGeoGapSignals(db, orgId, children, 6);
  const trendSeries = computeGeoTrends(db, orgId, entity.id, Math.min(90, rangeDays));

  const users = db.users.filter((u) => {
    if (orgId && u.organizationId !== orgId) return false;
    if (u.accountStatus === 'deleted') return false;
    return matchesUserGeo(u, entity);
  });
  const ageMap = new Map<string, number>();
  const interestMap = new Map<string, number>();
  const channelMap = new Map<string, number>();
  const verificationBreakdown = { fully_verified: 0, phone_verified: 0, email_verified: 0, unverified: 0 };
  const truemoiBreakdown = { verified: 0, in_review: 0, failed: 0, unverified: 0 };
  let lowRisk = 0;
  let mediumRisk = 0;
  let highRisk = 0;
  for (const u of users) {
    ageMap.set(u.ageBracket, (ageMap.get(u.ageBracket) || 0) + 1);
    channelMap.set(u.registrationSource, (channelMap.get(u.registrationSource) || 0) + 1);
    for (const i of u.interests) interestMap.set(i, (interestMap.get(i) || 0) + 1);
    verificationBreakdown[u.verificationStatus] = (verificationBreakdown[u.verificationStatus] || 0) + 1;
    if (u.truemoiVerificationStatus === 'verified') truemoiBreakdown.verified += 1;
    else if (u.truemoiVerificationStatus === 'in_review') truemoiBreakdown.in_review += 1;
    else if (u.truemoiVerificationStatus === 'failed' || u.truemoiVerificationStatus === 'resubmission_required') truemoiBreakdown.failed += 1;
    else truemoiBreakdown.unverified += 1;
    if (u.riskScore >= 60) highRisk += 1;
    else if (u.riskScore >= 30) mediumRisk += 1;
    else lowRisk += 1;
  }
  const minCohort = getCohortMinSize(orgId);
  const suppressed = users.length > 0 && users.length < minCohort && (entity.level === 'city' || entity.level === 'locality');

  const userIds = new Set(users.map((u) => u.id));
  const winnersCount = (db.winners || []).filter((w) => userIds.has(w.userId)).length;

  const activeCampaignsHere = db.campaigns.filter(
    (c) =>
      (!orgId || c.organizationId === orgId) &&
      (c.targetGeoIds.length === 0 ||
        c.targetGeoIds.includes(entity.id) ||
        (entity.parentId ? c.targetGeoIds.includes(entity.parentId) : false))
  );

  res.json({
    entity,
    breadcrumb: getGeoBreadcrumb(entity.id, db),
    summary,
    children,
    gapSignals,
    trendSeries,
    suppressed,
    cohortMinSize: minCohort,
    winnersCount: suppressed ? 0 : winnersCount,
    firstPartyBreakdowns: {
      ageBrackets: suppressed ? [] : Array.from(ageMap.entries()).map(([label, count]) => ({ label, count })),
      topInterests: suppressed ? [] : Array.from(interestMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([label, count]) => ({ label, count })),
      acquisitionChannels: suppressed ? [] : Array.from(channelMap.entries()).sort((a, b) => b[1] - a[1]).map(([label, count]) => ({ label, count })),
      verificationBreakdown: suppressed ? null : verificationBreakdown,
      truemoiBreakdown: suppressed ? null : truemoiBreakdown,
      riskBreakdown: suppressed ? null : { low: lowRisk, medium: mediumRisk, high: highRisk },
    },
    campaigns: activeCampaignsHere.map((c) => ({ id: c.id, name: c.name, status: c.status, category: c.category })),
  });
});

const opportunitySchema = z.object({
  orgId: z.string().optional(),
  level: z.enum(['country', 'admin1', 'city', 'locality']).default('country'),
  parentId: z.string().optional().nullable(),
  weights: z.object({
    population: z.number().min(0).max(100),
    untappedHeadroom: z.number().min(0).max(100),
    growthRate: z.number().min(0).max(100),
    engagement: z.number().min(0).max(100),
    conversionRate: z.number().min(0).max(100),
    costEfficiency: z.number().min(0).max(100),
  }),
});

app.post('/api/geo/opportunity', requireAuth, requirePermission('geo:read'), (req: AuthedRequest, res) => {
  const parsed = opportunitySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid opportunity weights' });
    return;
  }
  const orgId = resolveOrganizationId(req, parsed.data.orgId);
  const rows = computeGeoAggregations(
    db,
    orgId,
    parsed.data.level,
    parsed.data.parentId || null,
    30,
    parsed.data.weights as OpportunityWeights,
    getCohortMinSize(orgId)
  ).sort((a, b) => b.opportunityScore - a.opportunityScore);
  res.json({
    rows,
    gapSignals: computeGeoGapSignals(db, orgId, rows, 6),
    weightsUsed: parsed.data.weights,
    formula: 'Normalized weighted sum of Addressable Population, Untapped Headroom, Growth Velocity, Engagement Score, Conversion Rate, and CPA Cost Efficiency (0–100).',
  });
});

app.get('/api/geo/compare', requireAuth, requirePermission('geo:read'), (req: AuthedRequest, res) => {
  const orgId = resolveOrganizationId(req, req.query.orgId as string | undefined);
  const ids = String(req.query.ids || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 6);
  const minCohort = getCohortMinSize(orgId);
  const countries = computeGeoAggregations(db, orgId, 'country', null, 30, DEFAULT_OPPORTUNITY_WEIGHTS, minCohort);
  const admin1 = computeGeoAggregations(db, orgId, 'admin1', null, 30, DEFAULT_OPPORTUNITY_WEIGHTS, minCohort);
  const cities = computeGeoAggregations(db, orgId, 'city', null, 30, DEFAULT_OPPORTUNITY_WEIGHTS, minCohort);
  const localities = computeGeoAggregations(db, orgId, 'locality', null, 30, DEFAULT_OPPORTUNITY_WEIGHTS, minCohort);
  const lookup = new Map([...countries, ...admin1, ...cities, ...localities].map((r) => [r.geoId, r]));
  res.json({ locations: ids.map((id) => lookup.get(id)).filter(Boolean) });
});

// =========================================================================
// ADMIN GEOGRAPHIC DIRECTORY (Dynamic States, LGAs & Wards/Communities)
// =========================================================================
app.get('/api/admin/geo', requireAuth, requirePermission('admin:read'), (_req: AuthedRequest, res) => {
  const all = getAllGeoEntities(db);
  const counts = {
    countries: all.filter((g) => g.level === 'country').length,
    admin1: all.filter((g) => g.level === 'admin1').length,
    cities: all.filter((g) => g.level === 'city').length,
    localities: all.filter((g) => g.level === 'locality').length,
    custom: (db.customGeoEntities || []).length,
  };
  const entities = all
    .filter((g) => g.level !== 'continent')
    .map((g) => ({
      ...g,
      parentName: g.parentId ? getGeoEntityById(g.parentId, db)?.name || null : null,
      estimatedPopulation: db.customDemographics?.[g.id]?.estimatedPopulation ?? null,
      addressableAdultPopulation: db.customDemographics?.[g.id]?.addressableAdultPopulation ?? null,
    }));
  res.json({ counts, entities, customEntities: (db.customGeoEntities || []).map((g) => ({ ...g, parentName: g.parentId ? getGeoEntityById(g.parentId, db)?.name || null : null, demo: db.customDemographics?.[g.id] || null })) });
});

const createGeoSchema = z.object({
  parentId: z.string().min(2),
  level: z.enum(['admin1', 'city', 'locality']),
  localLevelLabel: z.string().min(2).max(40),
  name: z.string().min(2).max(80),
  estimatedPopulation: z.number().int().min(0).max(500_000_000).optional(),
  addressableAdultPopulation: z.number().int().min(0).max(500_000_000).optional(),
  sourceName: z.string().max(80).optional(),
  medianAge: z.number().min(10).max(80).optional(),
});

const EXPECTED_PARENT_LEVEL: Record<'admin1' | 'city' | 'locality', string> = {
  admin1: 'country',
  city: 'admin1',
  locality: 'city',
};

app.post('/api/admin/geo', requireAuth, requirePermission('admin:write'), (req: AuthedRequest, res) => {
  const parsed = createGeoSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid geographic entity' });
    return;
  }
  const d = parsed.data;
  const parent = getGeoEntityById(d.parentId, db);
  if (!parent || parent.level !== EXPECTED_PARENT_LEVEL[d.level]) {
    res.status(400).json({ error: `Parent must be a valid ${EXPECTED_PARENT_LEVEL[d.level]}.` });
    return;
  }
  const slug = d.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 24);
  const id = `cgeo_${d.level}_${slug}_${crypto.randomBytes(2).toString('hex')}`;
  const entity = {
    id,
    parentId: parent.id,
    level: d.level,
    localLevelLabel: d.localLevelLabel.trim(),
    name: d.name.trim(),
    lon: parent.lon,
    lat: parent.lat,
    isCustom: true,
  };
  if (!Array.isArray(db.customGeoEntities)) db.customGeoEntities = [];
  db.customGeoEntities.push(entity);
  if (d.estimatedPopulation && d.estimatedPopulation > 0) {
    if (!db.customDemographics) db.customDemographics = {};
    db.customDemographics[id] = {
      geoId: id,
      estimatedPopulation: d.estimatedPopulation,
      addressableAdultPopulation: d.addressableAdultPopulation && d.addressableAdultPopulation > 0
        ? d.addressableAdultPopulation
        : Math.round(d.estimatedPopulation * 0.65),
      medianAge: d.medianAge ?? 24,
      urbanSharePct: 75,
      internetPenetrationPct: 65,
      sourceName: d.sourceName?.trim() || 'Admin Manual Reference',
      sourceVintage: new Date().getFullYear().toString(),
      confidenceLevel: 'low',
      coverageNote: 'Admin-supplied locality estimate.',
      isReferenceEstimate: true,
    };
  }
  appendAudit(db, {
    organizationId: req.adminUser?.organizationId || null,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'GEO_ENTITY_CREATED',
    entityType: 'geo_entity',
    entityId: id,
    detail: `Added ${entity.localLevelLabel} "${entity.name}" under ${parent.name}.`,
  });
  saveDatabase(db);
  res.status(201).json({ entity });
});

const bulkGeoImportSchema = z.object({
  parentId: z.string().min(2),
  level: z.enum(['admin1', 'city', 'locality']),
  localLevelLabel: z.string().min(2).max(40),
  items: z.array(
    z.object({
      name: z.string().min(2).max(80),
      estimatedPopulation: z.number().int().min(0).max(500_000_000).optional(),
    })
  ).min(1).max(200),
});

app.post('/api/admin/geo/import', requireAuth, requirePermission('admin:write'), (req: AuthedRequest, res) => {
  const parsed = bulkGeoImportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid import payload' });
    return;
  }
  const { parentId, level, localLevelLabel, items } = parsed.data;
  const parent = getGeoEntityById(parentId, db);
  if (!parent || parent.level !== EXPECTED_PARENT_LEVEL[level]) {
    res.status(400).json({ error: `Parent must be a valid ${EXPECTED_PARENT_LEVEL[level]}.` });
    return;
  }
  if (!Array.isArray(db.customGeoEntities)) db.customGeoEntities = [];
  if (!db.customDemographics) db.customDemographics = {};
  const existingNames = new Set(
    getAllGeoEntities(db)
      .filter((g) => g.parentId === parent.id)
      .map((g) => g.name.toLowerCase())
  );
  const created: typeof db.customGeoEntities = [];
  let skipped = 0;
  for (const item of items) {
    const cleanName = item.name.trim();
    if (!cleanName || existingNames.has(cleanName.toLowerCase())) {
      skipped += 1;
      continue;
    }
    existingNames.add(cleanName.toLowerCase());
    const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 24);
    const id = `cgeo_${level}_${slug}_${crypto.randomBytes(2).toString('hex')}`;
    const entity = {
      id,
      parentId: parent.id,
      level,
      localLevelLabel: localLevelLabel.trim(),
      name: cleanName,
      lon: parent.lon,
      lat: parent.lat,
      isCustom: true,
    };
    db.customGeoEntities.push(entity);
    created.push(entity);
    if (item.estimatedPopulation && item.estimatedPopulation > 0) {
      db.customDemographics[id] = {
        geoId: id,
        estimatedPopulation: item.estimatedPopulation,
        addressableAdultPopulation: Math.round(item.estimatedPopulation * 0.65),
        medianAge: 24,
        urbanSharePct: 75,
        internetPenetrationPct: 65,
        sourceName: 'Admin Bulk Import',
        sourceVintage: new Date().getFullYear().toString(),
        confidenceLevel: 'low',
        coverageNote: 'Imported locality reference estimate.',
        isReferenceEstimate: true,
      };
    }
  }
  appendAudit(db, {
    organizationId: req.adminUser?.organizationId || null,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'GEO_DIRECTORY_IMPORTED',
    entityType: 'geo_entity',
    entityId: parent.id,
    detail: `Imported ${created.length} ${localLevelLabel} entries under ${parent.name} (${skipped} skipped).`,
  });
  saveDatabase(db);
  res.status(201).json({ createdCount: created.length, skipped, created });
});

app.delete('/api/admin/geo/:id', requireAuth, requirePermission('admin:write'), (req: AuthedRequest, res) => {
  const idx = (db.customGeoEntities || []).findIndex((g) => g.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Custom geographic entry not found (built-in entries cannot be deleted).' });
    return;
  }
  const target = db.customGeoEntities![idx];
  const hasChildren = getAllGeoEntities(db).some((g) => g.parentId === target.id);
  if (hasChildren) {
    res.status(409).json({ error: 'Remove child localities first before deleting this parent entry.' });
    return;
  }
  const usedByUser = db.users.some(
    (u) => u.admin1Id === target.id || u.cityId === target.id || u.localityId === target.id
  );
  if (usedByUser) {
    res.status(409).json({ error: 'This locality is linked to registered member profiles and cannot be deleted.' });
    return;
  }
  db.customGeoEntities!.splice(idx, 1);
  if (db.customDemographics?.[target.id]) {
    delete db.customDemographics[target.id];
  }
  appendAudit(db, {
    organizationId: req.adminUser?.organizationId || null,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'GEO_ENTITY_DELETED',
    entityType: 'geo_entity',
    entityId: target.id,
    detail: `Removed custom ${target.localLevelLabel} "${target.name}".`,
  });
  saveDatabase(db);
  res.json({ deleted: true, id: target.id });
});

// =========================================================================
// UNIFIED AUDIENCE CDP & DSAR / DEDUPLICATION
// =========================================================================
app.get('/api/audience', requireAuth, requirePermission('audience:read'), (req: AuthedRequest, res) => {
  const orgId = resolveOrganizationId(req, req.query.orgId as string | undefined);
  const search = String(req.query.search || '').trim().toLowerCase();
  const countryId = req.query.countryId as string | undefined;
  const status = req.query.status as string | undefined;
  const verification = req.query.verification as string | undefined;
  const interest = req.query.interest as string | undefined;
  const consent = req.query.consent as string | undefined;
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(10, Number(req.query.limit) || 25));

  let rows = db.users.filter((u) => (!orgId || u.organizationId === orgId) && u.accountStatus !== 'deleted');
  if (search) {
    rows = rows.filter(
      (u) =>
        `${u.firstName} ${u.lastName}`.toLowerCase().includes(search) ||
        u.email.toLowerCase().includes(search) ||
        u.id.toLowerCase().includes(search)
    );
  }
  if (countryId) rows = rows.filter((u) => u.countryId === countryId || u.admin1Id === countryId || u.cityId === countryId);
  if (status) rows = rows.filter((u) => u.accountStatus === status);
  if (verification) rows = rows.filter((u) => u.verificationStatus === verification);
  if (interest) rows = rows.filter((u) => u.interests.includes(interest));
  if (consent === 'opted_in') rows = rows.filter((u) => u.marketingConsent);
  if (consent === 'opted_out') rows = rows.filter((u) => !u.marketingConsent);

  const total = rows.length;
  const start = (page - 1) * limit;
  const items = rows.slice(start, start + limit).map((u) => ({
    ...u,
    countryName: getGeoEntityById(u.countryId, db)?.name || u.countryId,
    admin1Name: getGeoEntityById(u.admin1Id, db)?.name || u.admin1Id,
    cityName: getGeoEntityById(u.cityId, db)?.name || u.cityId,
    localityName: u.localityId ? getGeoEntityById(u.localityId, db)?.name || u.localityId : '',
  }));
  res.json({ total, page, limit, items });
});

app.get('/api/audience/duplicates', requireAuth, requirePermission('audience:read'), (req: AuthedRequest, res) => {
  const orgId = resolveOrganizationId(req, req.query.orgId as string | undefined);
  const users = db.users.filter((u) => (!orgId || u.organizationId === orgId) && u.accountStatus !== 'deleted');
  const byEmail = new Map<string, AudienceUser[]>();
  for (const u of users) {
    const key = u.email.trim().toLowerCase();
    const list = byEmail.get(key) || [];
    list.push(u);
    byEmail.set(key, list);
  }
  const clusters = Array.from(byEmail.entries())
    .filter(([, list]) => list.length > 1)
    .map(([email, list]) => ({
      matchKey: email,
      matchMethod: 'deterministic_email_exact',
      note: 'Deterministic match on normalized email (IP addresses are never used as identity keys).',
      profiles: list.map((u) => ({
        id: u.id,
        fullName: `${u.firstName} ${u.lastName}`,
        email: u.email,
        verificationStatus: u.verificationStatus,
        registeredAt: u.registeredAt,
      })),
    }));
  res.json({ clusters });
});

app.post('/api/audience/dedupe', requireAuth, requirePermission('audience:write'), (req: AuthedRequest, res) => {
  const schema = z.object({ canonicalUserId: z.string(), mergeUserId: z.string() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success || parsed.data.canonicalUserId === parsed.data.mergeUserId) {
    res.status(400).json({ error: 'Valid canonical and merge user IDs are required.' });
    return;
  }
  const primary = db.users.find((u) => u.id === parsed.data.canonicalUserId);
  const secondary = db.users.find((u) => u.id === parsed.data.mergeUserId);
  if (!primary || !secondary || primary.organizationId !== secondary.organizationId) {
    res.status(404).json({ error: 'Matching profiles not found in same organization.' });
    return;
  }
  primary.interests = Array.from(new Set([...primary.interests, ...secondary.interests]));
  primary.previousCampaignIds = Array.from(new Set([...primary.previousCampaignIds, ...secondary.previousCampaignIds]));
  primary.referralContribution += secondary.referralContribution;
  primary.profileHistory.push({
    at: new Date().toISOString(),
    field: 'identity_merge',
    note: `Deterministically merged duplicate profile ${secondary.id} into canonical record.`,
  });
  secondary.accountStatus = 'deleted';
  db.identityRecords.push({
    id: `idn_m_${crypto.randomUUID().slice(0, 8)}`,
    organizationId: primary.organizationId,
    canonicalUserId: primary.id,
    identifierType: 'email',
    identifierHash: sha256Hex(secondary.email.toLowerCase()),
    matchMethod: 'deterministic_verified',
    mergedFromUserId: secondary.id,
    createdAt: new Date().toISOString(),
  });
  appendAudit(db, {
    organizationId: primary.organizationId,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'AUDIENCE_DEDUPE_MERGED',
    entityType: 'audience_user',
    entityId: primary.id,
    detail: `Merged ${secondary.id} into ${primary.id} by deterministic email key.`,
  });
  saveDatabase(db);
  res.json({ ok: true, canonicalUserId: primary.id });
});

app.get('/api/audience/:id', requireAuth, requirePermission('audience:read'), (req: AuthedRequest, res) => {
  const user = db.users.find((u) => u.id === req.params.id);
  const orgId = resolveOrganizationId(req);
  if (!user || (orgId && user.organizationId !== orgId)) {
    res.status(404).json({ error: 'Audience profile not found' });
    return;
  }
  res.json({
    profile: {
      ...user,
      countryName: getGeoEntityById(user.countryId, db)?.name || user.countryId,
      admin1Name: getGeoEntityById(user.admin1Id, db)?.name || user.admin1Id,
      cityName: getGeoEntityById(user.cityId, db)?.name || user.cityId,
      localityName: user.localityId ? getGeoEntityById(user.localityId, db)?.name || user.localityId : '',
    },
    events: db.events.filter((e) => e.userId === user.id).slice(-25).reverse(),
    consents: db.consents.filter((c) => c.userId === user.id),
    entries: db.entries.filter((e) => e.userId === user.id),
    fraudSignals: db.fraudSignals.filter((s) => s.userId === user.id),
    referralCode: db.referralCodes.find((r) => r.userId === user.id)?.code || null,
  });
});

const createAudienceSchema = z.object({
  organizationId: z.string().optional(),
  firstName: z.string().min(1).max(60),
  lastName: z.string().min(1).max(60),
  email: z.string().email(),
  phone: z.string().min(5).max(30),
  cityId: z.string(),
  age: z.number().int().min(13).max(110),
  genderVoluntary: z.enum(['Female', 'Male', 'Non-binary', 'Prefer not to say']).default('Prefer not to say'),
  interests: z.array(z.string()).default([]),
  registrationSource: z.enum(['organic', 'campaign', 'referral', 'paid', 'partner', 'direct']).default('organic'),
  marketingConsent: z.boolean().default(false),
  analyticsConsent: z.boolean().default(true),
  guardianConsent: z.boolean().optional(),
});

function createAudienceProfile(
  input: z.infer<typeof createAudienceSchema> & { countryId?: string; admin1Id?: string; localityId?: string },
  orgId: string,
  provenance: string
) {
  const lineage = resolveGeoLineage(
    {
      countryId: input.countryId,
      admin1Id: input.admin1Id,
      cityId: input.cityId,
      localityId: input.localityId,
    },
    db
  );
  if (!lineage.ok) throw new Error(lineage.error);
  const country = getGeoEntityById(lineage.countryId, db);
  const admin1 = getGeoEntityById(lineage.admin1Id, db);
  const city = getGeoEntityById(lineage.cityId, db);
  if (!country || !admin1 || !city) throw new Error('Incomplete geographic hierarchy');

  const now = new Date().toISOString();
  const id = `usr_${crypto.randomUUID().slice(0, 8)}`;
  const ageBracket: AudienceUser['ageBracket'] =
    input.age <= 24 ? '18-24' : input.age <= 34 ? '25-34' : input.age <= 44 ? '35-44' : input.age <= 54 ? '45-54' : '55+';
  const ws = db.workspaces.find((w) => w.organizationId === orgId)?.id || db.workspaces[0].id;

  const user: AudienceUser = {
    id,
    organizationId: orgId,
    workspaceId: ws,
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    email: input.email.trim().toLowerCase(),
    phone: input.phone.trim(),
    verificationStatus: 'email_verified',
    accountStatus: 'active',
    registeredAt: now,
    lastActiveAt: now,
    countryId: lineage.countryId,
    admin1Id: lineage.admin1Id,
    cityId: lineage.cityId,
    localityId: lineage.localityId,
    locationVerification: 'self_reported',
    locationConfidence: 0.72,
    age: input.age,
    ageBracket,
    genderVoluntary: input.genderVoluntary,
    registrationSource: input.registrationSource,
    preferredChannel: 'email',
    interests: input.interests,
    engagementFrequency: 1,
    acquisitionCostUsd: input.registrationSource === 'paid' ? 2.4 : input.registrationSource === 'referral' ? 0.65 : 0.35,
    verificationScore: 65,
    engagementScore: 45,
    referralContribution: 0,
    riskScore: 0,
    marketingConsent: input.marketingConsent,
    analyticsConsent: input.analyticsConsent,
    guardianConsent: input.guardianConsent,
    previousCampaignIds: [],
    provenanceSource: provenance,
    profileHistory: [{ at: now, field: 'account', note: `Created via ${provenance}` }],
  };

  const fraudCheck = evaluateFraudForUser(db, user, db.fraudRules);
  user.riskScore = fraudCheck.riskScore;
  if (fraudCheck.riskScore >= db.fraudRules.autoFlagRiskScore) {
    user.accountStatus = 'review';
    const sigIds: string[] = [];
    for (const s of fraudCheck.signals) {
      const sid = `sig_${crypto.randomUUID().slice(0, 8)}`;
      sigIds.push(sid);
      db.fraudSignals.push({
        id: sid,
        organizationId: orgId,
        userId: user.id,
        signalType: s.signalType,
        severity: s.severity,
        riskPoints: s.riskPoints,
        summary: s.summary,
        evidence: {},
        detectedAt: now,
      });
    }
    db.investigations.unshift({
      id: `inv_${crypto.randomUUID().slice(0, 8)}`,
      organizationId: orgId,
      userId: user.id,
      status: 'open',
      compositeRiskScore: fraudCheck.riskScore,
      signalIds: sigIds,
      createdAt: now,
      updatedAt: now,
    });
  }

  db.users.unshift(user);
  db.identityRecords.push({
    id: `idn_${crypto.randomUUID().slice(0, 8)}`,
    organizationId: orgId,
    canonicalUserId: user.id,
    identifierType: 'email',
    identifierHash: sha256Hex(user.email),
    matchMethod: 'deterministic_verified',
    createdAt: now,
  });
  db.consents.push(
    {
      id: `cns_m_${crypto.randomUUID().slice(0, 8)}`,
      organizationId: orgId,
      userId: user.id,
      purpose: 'marketing',
      granted: user.marketingConsent,
      legalBasis: 'Explicit Opt-in',
      sourceChannel: provenance,
      recordedAt: now,
    },
    {
      id: `cns_a_${crypto.randomUUID().slice(0, 8)}`,
      organizationId: orgId,
      userId: user.id,
      purpose: 'analytics',
      granted: user.analyticsConsent,
      legalBasis: 'Explicit Opt-in',
      sourceChannel: provenance,
      recordedAt: now,
    }
  );
  const code = `${user.firstName.slice(0, 3).toUpperCase()}${Math.floor(100 + Math.random() * 899)}`;
  db.referralCodes.push({ code, organizationId: orgId, userId: user.id, createdAt: now });
  db.events.push({
    id: `evt_${crypto.randomUUID().slice(0, 8)}`,
    organizationId: orgId,
    userId: user.id,
    eventType: 'registration',
    channel: user.registrationSource,
    geoId: city.id,
    properties: { provenance },
    occurredAt: now,
  });
  return { user, referralCode: code };
}

app.post('/api/audience', requireAuth, requirePermission('audience:write'), (req: AuthedRequest, res) => {
  const parsed = createAudienceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile data' });
    return;
  }
  const orgId = resolveOrganizationId(req, parsed.data.organizationId) || db.organizations[0].id;
  try {
    const { user, referralCode } = createAudienceProfile(parsed.data, orgId, 'Admin Console Entry');
    appendAudit(db, {
      organizationId: orgId,
      actorId: req.adminUser!.id,
      actorLabel: req.adminUser!.email,
      action: 'AUDIENCE_CREATED',
      entityType: 'audience_user',
      entityId: user.id,
      detail: `Created profile ${user.email}.`,
    });
    saveDatabase(db);
    res.status(201).json({ user, referralCode });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.patch('/api/audience/:id/consent', requireAuth, requirePermission('audience:write'), (req: AuthedRequest, res) => {
  const schema = z.object({ marketingConsent: z.boolean().optional(), analyticsConsent: z.boolean().optional() });
  const parsed = schema.safeParse(req.body);
  const user = db.users.find((u) => u.id === req.params.id);
  if (!parsed.success || !user || !canAccessOrg(req, user.organizationId)) {
    res.status(404).json({ error: 'Profile not found or invalid consent payload' });
    return;
  }
  const now = new Date().toISOString();
  if (typeof parsed.data.marketingConsent === 'boolean') {
    user.marketingConsent = parsed.data.marketingConsent;
    db.consents.push({
      id: `cns_${crypto.randomUUID().slice(0, 8)}`,
      organizationId: user.organizationId,
      userId: user.id,
      purpose: 'marketing',
      granted: parsed.data.marketingConsent,
      legalBasis: 'Admin Recorded Preference Update',
      sourceChannel: 'admin_console',
      recordedAt: now,
      withdrawnAt: parsed.data.marketingConsent ? null : now,
    });
  }
  if (typeof parsed.data.analyticsConsent === 'boolean') {
    user.analyticsConsent = parsed.data.analyticsConsent;
    db.consents.push({
      id: `cns_${crypto.randomUUID().slice(0, 8)}`,
      organizationId: user.organizationId,
      userId: user.id,
      purpose: 'analytics',
      granted: parsed.data.analyticsConsent,
      legalBasis: 'Admin Recorded Preference Update',
      sourceChannel: 'admin_console',
      recordedAt: now,
      withdrawnAt: parsed.data.analyticsConsent ? null : now,
    });
  }
  appendAudit(db, {
    organizationId: user.organizationId,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'CONSENT_UPDATED',
    entityType: 'audience_user',
    entityId: user.id,
    detail: `Updated consent flags (marketing=${user.marketingConsent}, analytics=${user.analyticsConsent}).`,
  });
  saveDatabase(db);
  res.json({ user });
});

app.post('/api/audience/:id/dsar', requireAuth, requirePermission('audience:dsar'), (req: AuthedRequest, res) => {
  const schema = z.object({ action: z.enum(['export', 'delete', 'correct']), note: z.string().optional() });
  const parsed = schema.safeParse(req.body);
  const user = db.users.find((u) => u.id === req.params.id);
  if (!parsed.success || !user || !canAccessOrg(req, user.organizationId)) {
    res.status(404).json({ error: 'Profile not found' });
    return;
  }
  if (parsed.data.action === 'export') {
    appendAudit(db, {
      organizationId: user.organizationId,
      actorId: req.adminUser!.id,
      actorLabel: req.adminUser!.email,
      action: 'DSAR_DATA_EXPORTED',
      entityType: 'audience_user',
      entityId: user.id,
      detail: 'Exported personal data archive for subject access request.',
    });
    saveDatabase(db);
    res.json({
      exportedAt: new Date().toISOString(),
      profile: user,
      consents: db.consents.filter((c) => c.userId === user.id),
      events: db.events.filter((e) => e.userId === user.id),
    });
    return;
  }
  if (parsed.data.action === 'delete') {
    user.accountStatus = 'deleted';
    user.firstName = 'Redacted';
    user.lastName = 'User';
    user.email = `redacted+${user.id}@deleted.invalid`;
    user.phone = '';
    user.marketingConsent = false;
    user.analyticsConsent = false;
    appendAudit(db, {
      organizationId: user.organizationId,
      actorId: req.adminUser!.id,
      actorLabel: req.adminUser!.email,
      action: 'DSAR_PROFILE_ANONYMIZED',
      entityType: 'audience_user',
      entityId: user.id,
      detail: parsed.data.note || 'Profile PII anonymized under right to erasure.',
    });
    saveDatabase(db);
    res.json({ ok: true, status: 'deleted' });
    return;
  }
  user.profileHistory.push({
    at: new Date().toISOString(),
    field: 'dsar_correction',
    note: parsed.data.note || 'Correction logged by administrator.',
  });
  appendAudit(db, {
    organizationId: user.organizationId,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'DSAR_CORRECTION_LOGGED',
    entityType: 'audience_user',
    entityId: user.id,
    detail: parsed.data.note || 'Data subject correction recorded.',
  });
  saveDatabase(db);
  res.json({ ok: true });
});

// =========================================================================
// SEGMENTATION BUILDER (Nested AND/OR + privacy suppression + versioning)
// =========================================================================
app.get('/api/segments', requireAuth, requirePermission('segments:read'), (req: AuthedRequest, res) => {
  const orgId = resolveOrganizationId(req, req.query.orgId as string | undefined);
  const users = db.users.filter((u) => !orgId || u.organizationId === orgId);
  const minSize = getCohortMinSize(orgId);
  const list = db.segments
    .filter((s) => !orgId || s.organizationId === orgId)
    .map((s) => {
      const p = previewSegment(users, s.conditionTree, minSize);
      return {
        ...s,
        liveEstimate: {
          totalMatching: p.totalMatching,
          eligibleForActivation: p.eligibleForActivation,
          excludedNoMarketingConsent: p.excludedNoMarketingConsent,
          suppressedByPrivacyThreshold: p.suppressedByPrivacyThreshold,
          verifiedPct: p.verifiedPct,
          avgEngagement: p.avgEngagement,
        },
      };
    });
  res.json({ segments: list, cohortMinSize: minSize });
});

app.post('/api/segments/preview', requireAuth, requirePermission('segments:read'), (req: AuthedRequest, res) => {
  const orgId = resolveOrganizationId(req, req.body?.orgId);
  const tree = req.body?.conditionTree as SegmentRuleGroup | undefined;
  if (!tree || tree.type !== 'group') {
    res.status(400).json({ error: 'Valid conditionTree group is required.' });
    return;
  }
  const users = db.users.filter((u) => !orgId || u.organizationId === orgId);
  const p = previewSegment(users, tree, getCohortMinSize(orgId));
  const { matchingUsers, ...summary } = p;
  res.json({
    ...summary,
    sampleProfiles: matchingUsers.slice(0, 8).map((u) => ({
      id: u.id,
      name: `${u.firstName} ${u.lastName}`,
      country: getGeoEntityById(u.countryId, db)?.name || u.countryId,
      age: u.age,
      verificationStatus: u.verificationStatus,
      marketingConsent: u.marketingConsent,
      engagementScore: u.engagementScore,
    })),
  });
});

app.post('/api/segments', requireAuth, requirePermission('segments:write'), (req: AuthedRequest, res) => {
  const schema = z.object({
    organizationId: z.string().optional(),
    name: z.string().min(2).max(120),
    description: z.string().max(400).default(''),
    segmentType: z.enum(['dynamic', 'static']).default('dynamic'),
    conditionTree: z.any(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success || parsed.data.conditionTree?.type !== 'group') {
    res.status(400).json({ error: 'Valid segment name and condition tree are required.' });
    return;
  }
  const orgId = resolveOrganizationId(req, parsed.data.organizationId) || db.organizations[0].id;
  const users = db.users.filter((u) => u.organizationId === orgId);
  const preview = previewSegment(users, parsed.data.conditionTree, getCohortMinSize(orgId));
  const now = new Date().toISOString();
  const seg: AudienceSegment = {
    id: `seg_${crypto.randomUUID().slice(0, 8)}`,
    organizationId: orgId,
    workspaceId: db.workspaces.find((w) => w.organizationId === orgId)?.id || db.workspaces[0].id,
    name: parsed.data.name.trim(),
    description: parsed.data.description,
    segmentType: parsed.data.segmentType,
    version: 1,
    conditionTree: parsed.data.conditionTree,
    createdBy: req.adminUser!.email,
    createdAt: now,
    updatedAt: now,
    history: [
      {
        version: 1,
        updatedAt: now,
        actorLabel: req.adminUser!.email,
        note: 'Initial segment version saved.',
        totalMatching: preview.totalMatching,
        eligibleForActivation: preview.eligibleForActivation,
      },
    ],
  };
  db.segments.unshift(seg);
  appendAudit(db, {
    organizationId: orgId,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'SEGMENT_CREATED',
    entityType: 'segment',
    entityId: seg.id,
    detail: `Created segment "${seg.name}" (${preview.totalMatching} matching).`,
  });
  saveDatabase(db);
  res.status(201).json({ segment: seg });
});

app.put('/api/segments/:id', requireAuth, requirePermission('segments:write'), (req: AuthedRequest, res) => {
  const seg = db.segments.find((s) => s.id === req.params.id);
  if (!seg || !canAccessOrg(req, seg.organizationId)) {
    res.status(404).json({ error: 'Segment not found' });
    return;
  }
  const tree = (req.body.conditionTree || seg.conditionTree) as SegmentRuleGroup;
  seg.name = req.body.name?.trim() || seg.name;
  seg.description = typeof req.body.description === 'string' ? req.body.description : seg.description;
  seg.conditionTree = tree;
  seg.version += 1;
  seg.updatedAt = new Date().toISOString();
  const preview = previewSegment(
    db.users.filter((u) => u.organizationId === seg.organizationId),
    tree,
    getCohortMinSize(seg.organizationId)
  );
  seg.history.push({
    version: seg.version,
    updatedAt: seg.updatedAt,
    actorLabel: req.adminUser!.email,
    note: req.body.note || `Updated to version ${seg.version}`,
    totalMatching: preview.totalMatching,
    eligibleForActivation: preview.eligibleForActivation,
  });
  appendAudit(db, {
    organizationId: seg.organizationId,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'SEGMENT_UPDATED',
    entityType: 'segment',
    entityId: seg.id,
    detail: `Updated "${seg.name}" to v${seg.version}.`,
  });
  saveDatabase(db);
  res.json({ segment: seg });
});

app.post('/api/segments/:id/duplicate', requireAuth, requirePermission('segments:write'), (req: AuthedRequest, res) => {
  const orig = db.segments.find((s) => s.id === req.params.id);
  if (!orig || !canAccessOrg(req, orig.organizationId)) {
    res.status(404).json({ error: 'Segment not found' });
    return;
  }
  const now = new Date().toISOString();
  const copy: AudienceSegment = {
    ...JSON.parse(JSON.stringify(orig)),
    id: `seg_${crypto.randomUUID().slice(0, 8)}`,
    name: `${orig.name} (Copy)`,
    version: 1,
    createdBy: req.adminUser!.email,
    createdAt: now,
    updatedAt: now,
  };
  db.segments.unshift(copy);
  saveDatabase(db);
  res.status(201).json({ segment: copy });
});

app.get('/api/segments/:id/export', requireAuth, requirePermission('reports:export'), (req: AuthedRequest, res) => {
  const seg = db.segments.find((s) => s.id === req.params.id);
  if (!seg || !canAccessOrg(req, seg.organizationId)) {
    res.status(404).json({ error: 'Segment not found' });
    return;
  }
  const preview = previewSegment(
    db.users.filter((u) => u.organizationId === seg.organizationId),
    seg.conditionTree,
    getCohortMinSize(seg.organizationId)
  );
  if (preview.suppressedByPrivacyThreshold) {
    res.status(403).json({ error: `Export requires at least ${preview.cohortMinSize} matching profiles.` });
    return;
  }
  const header = 'id,first_name,last_name,country,age_bracket,verification_status,marketing_consent,engagement_score';
  const rows = preview.matchingUsers
    .filter((u) => u.marketingConsent)
    .map((u) => [
      u.id,
      u.firstName,
      u.lastName,
      getGeoEntityById(u.countryId, db)?.name || u.countryId,
      u.ageBracket,
      u.verificationStatus,
      u.marketingConsent,
      u.engagementScore,
    ].map(sanitizeCsvCell).join(','));
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="argxi-${seg.id}.csv"`);
  res.send(`${header}\n${rows.join('\n')}\n`);
});

// =========================================================================
// CAMPAIGNS & SIMULATOR + PUBLIC LANDING PAGE (/c/:slug)
// =========================================================================
app.get('/api/campaigns', requireAuth, requirePermission('campaigns:read'), (req: AuthedRequest, res) => {
  const orgId = resolveOrganizationId(req, req.query.orgId as string | undefined);
  const items = db.campaigns
    .filter((c) => !orgId || c.organizationId === orgId)
    .map((c) => {
      const ce = db.entries.filter((e) => e.campaignId === c.id);
      const maxEntries = Math.max(1, c.maxEntries || 1);
      const spotsRemaining = Math.max(0, maxEntries - ce.length);
      const fillPct = Number(Math.min(100, (ce.length / maxEntries) * 100).toFixed(1));
      const policy = resolveDrawPolicy(c);
      return {
        ...c,
        closeOnMaxEntries: c.closeOnMaxEntries !== false,
        drawPolicy: policy,
        stats: {
          totalEntries: ce.length,
          verifiedEntries: ce.filter((e) => e.status === 'verified' || e.status === 'qualified').length,
          qualifiedEntries: ce.filter((e) => e.status === 'qualified').length,
          reviewEntries: ce.filter((e) => e.status === 'review').length,
          winnersCount: db.winners.filter((w) => w.campaignId === c.id).length,
          drawRunsCount: (db.drawRuns || []).filter((d) => d.campaignId === c.id).length,
          spotsRemaining,
          fillPct,
        },
        winners: db.winners.filter((w) => w.campaignId === c.id),
      };
    });
  res.json({ campaigns: items });
});

app.post('/api/campaigns/simulate', requireAuth, requirePermission('campaigns:simulate'), (req: AuthedRequest, res) => {
  const schema = z.object({
    orgId: z.string().optional(),
    scenarios: z.array(
      z.object({
        name: z.string().min(1),
        targetGeoIds: z.array(z.string()).default([]),
        budgetUsd: z.number().min(100).max(5_000_000),
        durationDays: z.number().int().min(1).max(365),
        expectedEntryIncentiveUsd: z.number().min(0).max(50_000),
        channelMix: z.enum(['organic', 'campaign', 'referral', 'paid', 'partner', 'direct']),
        payoutRail: z.enum(['fiat', 'crypto', 'none']).optional(),
      })
    ).min(1).max(4),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide 1 to 4 valid campaign scenarios.' });
    return;
  }
  const orgId = resolveOrganizationId(req, parsed.data.orgId);
  const results = parsed.data.scenarios.map((s) => simulateCampaign(db, orgId, s));
  res.json({ results });
});

app.post('/api/campaigns', requireAuth, requirePermission('campaigns:write'), (req: AuthedRequest, res) => {
  const schema = z.object({
    organizationId: z.string().optional(),
    name: z.string().min(3).max(120),
    description: z.string().max(800).default(''),
    category: z.enum([
      'Giveaway', 'Sweepstakes', 'Referral', 'Reward', 'Registration', 'Waitlist',
      'Ambassador', 'Community', 'Location Promotion', 'Survey', 'Quiz', 'Engagement',
    ]),
    status: z.enum(['draft', 'scheduled', 'active', 'paused', 'ended']).default('draft'),
    segmentId: z.string().nullable().optional(),
    targetGeoIds: z.array(z.string()).default([]),
    accentColor: z.string().default('#2563EB'),
    budgetUsd: z.number().min(0).default(5000),
    payoutRail: z.enum(['fiat', 'crypto', 'none']).default('none'),
    payoutCurrency: z.string().max(12).optional(),
    payoutNetwork: z.string().max(24).optional(),
    autoPayoutOnVerify: z.boolean().optional(),
    autoSettleOnEnd: z.boolean().optional(),
    closeOnMaxEntries: z.boolean().optional(),
    drawPolicy: z.object({
      mode: z.enum(['balanced_equity', 'zero_win_region', 'new_user_priority', 'win_drought', 'uniform']).default('balanced_equity'),
      winnerCount: z.number().int().min(1).max(500).default(3),
      regionGranularity: z.enum(['country', 'admin1', 'city']).default('admin1'),
      zeroWinRegionBoost: z.number().min(1).max(8).default(2.5),
      newUserBoost: z.number().min(1).max(8).default(1.8),
      newUserWindowDays: z.number().int().min(1).max(365).default(30),
      droughtBoost: z.number().min(1).max(8).default(2.2),
      droughtWindowDays: z.number().int().min(1).max(730).default(60),
      winnerCooldownDays: z.number().int().min(0).max(365).default(14),
      maxWinsPerRegion: z.number().int().min(1).max(100).nullable().optional(),
      guaranteeZeroWinRegions: z.boolean().default(true),
    }).optional(),
    poolFundingAmount: z.number().min(0).optional(),
    sponsorName: z.string().max(120).optional().nullable(),
    durationDays: z.number().int().min(1).max(365).default(30),
    maxEntries: z.number().int().min(1).default(5000),
    eligibility: z.object({
      minAge: z.number().int().min(13).max(90).default(18),
      maxAge: z.number().int().min(18).max(110).default(65),
      guardianConsentUnder18: z.boolean().default(false),
      allowedGeoIds: z.array(z.string()).default([]),
      requireVerification: z.boolean().default(true),
      requireMarketingConsent: z.boolean().default(true),
      allowPreviousParticipants: z.boolean().default(true),
      dailyEntryLimit: z.number().int().min(1).max(10).default(1),
      requiredActions: z.array(z.enum(['registration', 'email_verify', 'phone_verify', 'referral', 'survey', 'profile_complete'])).default(['registration', 'email_verify']),
    }),
    rewards: z.array(
      z.object({
        tier: z.enum(['Grand Prize', 'Secondary', 'Instant Reward']),
        rewardType: z.enum(['Cash', 'Physical Prize', 'Digital Reward', 'Voucher', 'Discount Code']),
        title: z.string().min(2),
        unitValueUsd: z.number().min(0),
        quantity: z.number().int().min(1),
        payoutRail: z.enum(['fiat', 'crypto', 'none']).optional(),
        payoutCurrency: z.string().max(12).optional(),
        payoutNetwork: z.string().max(24).optional(),
        payoutAmount: z.number().min(0).optional(),
      })
    ).default([]),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid campaign payload' });
    return;
  }
  const settings = db.payoutConfig || buildDefaultOpenPaySettings();
  if (parsed.data.payoutRail !== 'none' && !settings.enabledRails.includes(parsed.data.payoutRail)) {
    res.status(400).json({ error: `${parsed.data.payoutRail.toUpperCase()} payouts are currently disabled in Admin Payout Settings.` });
    return;
  }
  const orgId = resolveOrganizationId(req, parsed.data.organizationId) || db.organizations[0].id;
  const now = new Date();
  const slugBase = parsed.data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
  const slug = `${slugBase}-${crypto.randomUUID().slice(0, 4)}`;
  const rail = parsed.data.payoutRail;
  const payoutCurrency =
    rail === 'fiat'
      ? (parsed.data.payoutCurrency || settings.defaultFiatCurrency).toUpperCase()
      : rail === 'crypto'
        ? (parsed.data.payoutCurrency || settings.defaultCryptoAsset).toUpperCase()
        : undefined;
  const payoutNetwork =
    rail === 'crypto'
      ? (parsed.data.payoutNetwork || settings.defaultCryptoNetwork).toUpperCase()
      : undefined;

  const requiresFunding = rail === 'fiat' || rail === 'crypto';
  const rewardPoolTotal = parsed.data.rewards.reduce((sum, r) => sum + (r.payoutAmount ?? r.unitValueUsd) * r.quantity, 0);
  const initialStatus = requiresFunding && parsed.data.status === 'active' ? 'draft' : parsed.data.status;

  const campaign: Campaign = {
    id: `cmp_${crypto.randomUUID().slice(0, 8)}`,
    organizationId: orgId,
    workspaceId: db.workspaces.find((w) => w.organizationId === orgId)?.id || db.workspaces[0].id,
    slug,
    name: parsed.data.name.trim(),
    description: parsed.data.description,
    category: parsed.data.category,
    status: initialStatus,
    segmentId: parsed.data.segmentId || null,
    targetGeoIds: parsed.data.targetGeoIds,
    accentColor: parsed.data.accentColor,
    eligibility: parsed.data.eligibility,
    rewards: parsed.data.rewards.map((r) => ({
      ...r,
      id: `rwd_${crypto.randomUUID().slice(0, 6)}`,
      payoutRail: r.payoutRail || rail,
      payoutCurrency: r.payoutCurrency || payoutCurrency,
      payoutNetwork: r.payoutNetwork || payoutNetwork,
      payoutAmount: r.payoutAmount ?? r.unitValueUsd,
    })),
    budgetUsd: parsed.data.budgetUsd || rewardPoolTotal,
    payoutRail: rail,
    payoutCurrency,
    payoutNetwork,
    autoPayoutOnVerify: Boolean(parsed.data.autoPayoutOnVerify),
    sponsorName: parsed.data.sponsorName?.trim() || null,
    poolFundingStatus: requiresFunding ? 'unfunded' : 'not_required',
    poolFundingRail: rail,
    poolFundingCurrency: payoutCurrency,
    poolFundedAmount: 0,
    poolRemainingAmount: 0,
    poolFundingReference: null,
    poolFundingCheckoutUrl: null,
    poolFundingProvider: null,
    poolFundedAt: null,
    autoSettleOnEnd: requiresFunding ? (parsed.data.autoSettleOnEnd ?? true) : false,
    settledAt: null,
    closeOnMaxEntries: parsed.data.closeOnMaxEntries ?? true,
    closedReason: null,
    drawPolicy: {
      ...DEFAULT_DRAW_POLICY,
      winnerCount: Math.max(
        1,
        parsed.data.drawPolicy?.winnerCount ||
          parsed.data.rewards.reduce((s, r) => s + Math.max(1, r.quantity || 1), 0) ||
          3
      ),
      ...(parsed.data.drawPolicy || {}),
    },
    startsAt: now.toISOString(),
    endsAt: new Date(now.getTime() + parsed.data.durationDays * 86_400_000).toISOString(),
    timezone: 'UTC',
    maxEntries: parsed.data.maxEntries,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
  db.campaigns.unshift(campaign);
  appendAudit(db, {
    organizationId: orgId,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'CAMPAIGN_CREATED',
    entityType: 'campaign',
    entityId: campaign.id,
    detail: `Created ${campaign.category} campaign "${campaign.name}" (${rail !== 'none' ? `${rail.toUpperCase()} ${payoutCurrency}${payoutNetwork ? ` / ${payoutNetwork}` : ''} — awaiting pool funding` : 'non-monetary'}).`,
  });
  saveDatabase(db);
  res.status(201).json({
    campaign,
    requiresFunding,
    suggestedPoolAmount: parsed.data.poolFundingAmount || rewardPoolTotal || parsed.data.budgetUsd,
  });
});

app.patch('/api/campaigns/:id/status', requireAuth, requirePermission('campaigns:write'), (req: AuthedRequest, res) => {
  const schema = z.object({ status: z.enum(['draft', 'scheduled', 'active', 'paused', 'ended']) });
  const parsed = schema.safeParse(req.body);
  const campaign = db.campaigns.find((c) => c.id === req.params.id);
  if (!parsed.success || !campaign || !canAccessOrg(req, campaign.organizationId)) {
    res.status(404).json({ error: 'Campaign not found or invalid status' });
    return;
  }
  const needsFunding =
    (campaign.payoutRail === 'fiat' || campaign.payoutRail === 'crypto') &&
    campaign.poolFundingStatus &&
    campaign.poolFundingStatus !== 'funded' &&
    campaign.poolFundingStatus !== 'not_required';
  if (parsed.data.status === 'active' && needsFunding) {
    res.status(409).json({
      error: `Fund the ${campaign.payoutRail!.toUpperCase()} prize pool before activating this campaign.`,
      code: 'POOL_NOT_FUNDED',
    });
    return;
  }
  campaign.status = parsed.data.status;
  campaign.updatedAt = new Date().toISOString();
  appendAudit(db, {
    organizationId: campaign.organizationId,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'CAMPAIGN_STATUS_CHANGED',
    entityType: 'campaign',
    entityId: campaign.id,
    detail: `Status updated to ${campaign.status}.`,
  });
  saveDatabase(db);
  res.json({ campaign });
});

app.get('/api/campaigns/:id/entries', requireAuth, requirePermission('campaigns:read'), (req: AuthedRequest, res) => {
  const campaign = db.campaigns.find((c) => c.id === req.params.id);
  if (!campaign || !canAccessOrg(req, campaign.organizationId)) {
    res.status(404).json({ error: 'Campaign not found' });
    return;
  }
  const statusFilter = String(req.query.status || '');
  const list = db.entries
    .filter((e) => e.campaignId === campaign.id && (!statusFilter || e.status === statusFilter))
    .slice(0, 100)
    .map((e) => {
      const u = db.users.find((x) => x.id === e.userId);
      return {
        ...e,
        participantName: u ? `${u.firstName} ${u.lastName}` : e.userId,
        participantEmail: u?.email || '—',
        country: u ? getGeoEntityById(u.countryId, db)?.name || u.countryId : '—',
        riskScore: u?.riskScore ?? 0,
      };
    });
  res.json({ entries: list, winners: db.winners.filter((w) => w.campaignId === campaign.id) });
});

app.patch('/api/campaigns/:id/winners/:winnerId', requireAuth, requirePermission('campaigns:write'), (req: AuthedRequest, res) => {
  const schema = z.object({ claimStatus: z.enum(['pending', 'verified', 'fulfilled']) });
  const parsed = schema.safeParse(req.body);
  const campaign = db.campaigns.find((c) => c.id === req.params.id);
  if (!parsed.success || !campaign || !canAccessOrg(req, campaign.organizationId)) {
    res.status(404).json({ error: 'Campaign or winner not found' });
    return;
  }
  const winner = db.winners.find((w) => w.id === req.params.winnerId && w.campaignId === campaign.id);
  if (!winner) {
    res.status(404).json({ error: 'Winner record not found' });
    return;
  }
  winner.claimStatus = parsed.data.claimStatus;
  appendAudit(db, {
    organizationId: campaign.organizationId,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'WINNER_CLAIM_UPDATED',
    entityType: 'campaign_winner',
    entityId: winner.id,
    detail: `Updated claim status for ${winner.winnerName} to ${winner.claimStatus}.`,
  });
  saveDatabase(db);
  res.json({ winner });
});

const drawPolicyPatchSchema = z.object({
  closeOnMaxEntries: z.boolean().optional(),
  maxEntries: z.number().int().min(1).max(1_000_000).optional(),
  mode: z.enum(['balanced_equity', 'zero_win_region', 'new_user_priority', 'win_drought', 'uniform']).optional(),
  winnerCount: z.number().int().min(1).max(500).optional(),
  regionGranularity: z.enum(['country', 'admin1', 'city']).optional(),
  zeroWinRegionBoost: z.number().min(1).max(8).optional(),
  newUserBoost: z.number().min(1).max(8).optional(),
  newUserWindowDays: z.number().int().min(1).max(365).optional(),
  droughtBoost: z.number().min(1).max(8).optional(),
  droughtWindowDays: z.number().int().min(1).max(730).optional(),
  winnerCooldownDays: z.number().int().min(0).max(365).optional(),
  maxWinsPerRegion: z.number().int().min(1).max(100).nullable().optional(),
  guaranteeZeroWinRegions: z.boolean().optional(),
});

function buildDrawPolicyPublicSummary(campaign: Campaign) {
  const p = resolveDrawPolicy(campaign);
  const modeLabels: Record<CampaignDrawPolicy['mode'], string> = {
    balanced_equity: 'Balanced Equity (Location + Newcomers + Anti-Fatigue)',
    zero_win_region: 'Location Growth (Zero-Win Region Boost)',
    new_user_priority: 'New Member Priority',
    win_drought: 'Anti-Fatigue (Longest Win Drought)',
    uniform: 'Uniform Random (CSPRNG)',
  };
  return {
    mode: p.mode,
    modeLabel: modeLabels[p.mode],
    winnerCount: p.winnerCount,
    regionGranularity: p.regionGranularity,
    guaranteeZeroWinRegions: p.guaranteeZeroWinRegions,
    winnerCooldownDays: p.winnerCooldownDays,
  };
}

function recordDrawRunAndWinners(
  campaign: Campaign,
  actorLabel: string,
  drawResult: ReturnType<typeof selectFairWinners>
) {
  if (!db.drawRuns) db.drawRuns = [];
  const rail = campaign.payoutRail || 'none';
  const pickedWinners = [];
  const runWinnerRecords = [];

  for (const sel of drawResult.selected) {
    const reward = sel.reward;
    const wRail = reward?.payoutRail || rail;
    const name = `${sel.user.firstName} ${sel.user.lastName}`.trim();
    const initials = `${(sel.user.firstName || 'M')[0] || 'M'}.${sel.user.lastName ? ` ${sel.user.lastName[0]}.` : ''}`;
    const w = {
      id: `win_${crypto.randomUUID().slice(0, 8)}`,
      campaignId: campaign.id,
      rewardId: reward?.id || 'rwd_default',
      rewardTitle: reward?.title || 'Campaign Prize',
      entryId: sel.entryId,
      userId: sel.user.id,
      winnerName: name,
      countryId: sel.user.countryId,
      selectedAt: drawResult.executedAt,
      claimStatus: 'pending' as const,
      payoutRail: wRail,
      payoutAmount: wRail !== 'none' ? (reward?.payoutAmount ?? reward?.unitValueUsd ?? 0) : 0,
      payoutCurrency: wRail !== 'none' ? (reward?.payoutCurrency || campaign.payoutCurrency || 'USD') : undefined,
      payoutNetwork: wRail === 'crypto' ? (reward?.payoutNetwork || campaign.payoutNetwork || 'TRC20') : undefined,
      payoutStatus: wRail !== 'none' ? ('awaiting_destination' as const) : ('not_required' as const),
      drawBatchId: drawResult.batchId,
      drawOrder: sel.drawOrder,
      selectionWeight: sel.selectionWeight,
      selectionReason: sel.selectionReason,
      regionName: sel.regionName,
    };
    db.winners.push(w);
    pickedWinners.push(w);
    runWinnerRecords.push({
      winnerId: w.id,
      userId: sel.user.id,
      winnerName: name,
      winnerInitials: initials,
      regionId: sel.regionId,
      regionName: sel.regionName,
      rewardTitle: w.rewardTitle,
      drawOrder: sel.drawOrder,
      selectionWeight: sel.selectionWeight,
      selectionReason: sel.selectionReason,
    });
  }

  const runRecord: DrawRunRecord = {
    id: drawResult.batchId,
    campaignId: campaign.id,
    organizationId: campaign.organizationId,
    executedAt: drawResult.executedAt,
    actorLabel,
    algorithmMode: drawResult.policy.mode,
    policySnapshot: drawResult.policy,
    seedCommitment: drawResult.seedCommitment,
    serverSeed: drawResult.serverSeed,
    publicEntropy: drawResult.publicEntropy,
    winnerCountRequested: drawResult.policy.winnerCount,
    winnerCountSelected: pickedWinners.length,
    eligiblePoolSize: drawResult.eligiblePoolSize,
    excludedCooldownCount: drawResult.excludedCooldownCount,
    excludedRegionCapCount: drawResult.excludedRegionCapCount,
    fairnessMetrics: drawResult.fairnessMetrics,
    winners: runWinnerRecords,
  };
  db.drawRuns.unshift(runRecord);
  return { pickedWinners, runRecord };
}

function handlePostEntryCapacityCheck(campaign: Campaign, actorLabel: string): boolean {
  if (campaign.closeOnMaxEntries === false || !campaign.maxEntries || campaign.maxEntries <= 0) {
    return false;
  }
  const currentCount = db.entries.filter((e) => e.campaignId === campaign.id).length;
  if (currentCount < campaign.maxEntries) return false;

  campaign.status = 'ended';
  campaign.closedReason = 'capacity_reached';
  campaign.updatedAt = new Date().toISOString();
  appendAudit(db, {
    organizationId: campaign.organizationId,
    actorId: null,
    actorLabel,
    action: 'POOL_AUTO_CLOSED_CAPACITY',
    entityType: 'campaign',
    entityId: campaign.id,
    detail: `Pool "${campaign.name}" automatically closed upon reaching ${currentCount}/${campaign.maxEntries} required participants.`,
  });
  db.notifications.unshift({
    id: `ntf_${crypto.randomUUID().slice(0, 8)}`,
    organizationId: campaign.organizationId,
    category: 'campaign',
    title: `Pool reached capacity: ${campaign.name}`,
    message: `${currentCount}/${campaign.maxEntries} entrants joined. Pool auto-closed${campaign.autoSettleOnEnd ? ' and queued for winner settlement.' : '.'}`,
    read: false,
    createdAt: campaign.updatedAt,
  });

  if (
    (campaign.payoutRail === 'fiat' || campaign.payoutRail === 'crypto') &&
    campaign.autoSettleOnEnd !== false &&
    !campaign.settledAt
  ) {
    setImmediate(() => {
      void settleCampaignPool(campaign, 'system:capacity_reached');
    });
  }
  return true;
}

app.patch('/api/campaigns/:id/draw-policy', requireAuth, requirePermission('campaigns:write'), (req: AuthedRequest, res) => {
  const parsed = drawPolicyPatchSchema.safeParse(req.body);
  const campaign = db.campaigns.find((c) => c.id === req.params.id);
  if (!parsed.success || !campaign || !canAccessOrg(req, campaign.organizationId)) {
    res.status(400).json({ error: parsed.success ? 'Campaign not found' : parsed.error.issues[0]?.message });
    return;
  }
  if (typeof parsed.data.closeOnMaxEntries === 'boolean') {
    campaign.closeOnMaxEntries = parsed.data.closeOnMaxEntries;
  }
  if (typeof parsed.data.maxEntries === 'number') {
    campaign.maxEntries = parsed.data.maxEntries;
  }
  const { closeOnMaxEntries: _c, maxEntries: _m, ...policyFields } = parsed.data;
  void _c; void _m;
  campaign.drawPolicy = resolveDrawPolicy(campaign, policyFields);
  campaign.updatedAt = new Date().toISOString();
  appendAudit(db, {
    organizationId: campaign.organizationId,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'CAMPAIGN_DRAW_POLICY_UPDATED',
    entityType: 'campaign',
    entityId: campaign.id,
    detail: `Updated draw policy to ${campaign.drawPolicy.mode} (${campaign.drawPolicy.winnerCount} winners, auto-close: ${campaign.closeOnMaxEntries !== false}).`,
  });
  saveDatabase(db);
  res.json({ campaign });
});

app.post('/api/campaigns/:id/simulate-draw', requireAuth, requirePermission('campaigns:read'), (req: AuthedRequest, res) => {
  const campaign = db.campaigns.find((c) => c.id === req.params.id);
  if (!campaign || !canAccessOrg(req, campaign.organizationId)) {
    res.status(404).json({ error: 'Campaign not found' });
    return;
  }
  const parsed = drawPolicyPatchSchema.safeParse(req.body || {});
  const override = parsed.success ? parsed.data : {};
  const simulation = simulateFairDraw(db, campaign, {
    count: override.winnerCount,
    policyOverride: override,
    iterations: Number(req.body?.iterations) || 80,
  });
  res.json({ simulation });
});

app.get('/api/campaigns/:id/draw-runs', requireAuth, requirePermission('campaigns:read'), (req: AuthedRequest, res) => {
  const campaign = db.campaigns.find((c) => c.id === req.params.id);
  if (!campaign || !canAccessOrg(req, campaign.organizationId)) {
    res.status(404).json({ error: 'Campaign not found' });
    return;
  }
  const runs = (db.drawRuns || []).filter((d) => d.campaignId === campaign.id);
  res.json({ drawRuns: runs });
});

app.post('/api/campaigns/:id/select-winners', requireAuth, requirePermission('campaigns:write'), (req: AuthedRequest, res) => {
  const campaign = db.campaigns.find((c) => c.id === req.params.id);
  if (!campaign || !canAccessOrg(req, campaign.organizationId)) {
    res.status(404).json({ error: 'Campaign not found' });
    return;
  }
  const parsedOverride = drawPolicyPatchSchema.safeParse(req.body?.policyOverride || {});
  const policyOverride = parsedOverride.success ? parsedOverride.data : undefined;
  const requestedCount = Math.max(
    1,
    Math.min(500, Math.floor(Number(req.body?.count) || policyOverride?.winnerCount || resolveDrawPolicy(campaign).winnerCount))
  );
  const existingWinnersOffset = db.winners.filter((w) => w.campaignId === campaign.id).length;

  const drawResult = selectFairWinners(db, campaign, {
    count: requestedCount,
    policyOverride,
    skipExistingRewardsOffset: existingWinnersOffset,
  });

  if (!drawResult.selected.length) {
    res.status(400).json({
      error:
        drawResult.excludedCooldownCount > 0
          ? `No eligible entries remain after excluding ${drawResult.excludedCooldownCount} participant(s) in winner cooldown.`
          : 'No additional verified & qualified entries available for winner selection.',
    });
    return;
  }

  const { pickedWinners, runRecord } = recordDrawRunAndWinners(campaign, req.adminUser!.email, drawResult);
  appendAudit(db, {
    organizationId: campaign.organizationId,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'CAMPAIGN_WINNERS_DRAWN',
    entityType: 'campaign',
    entityId: campaign.id,
    detail: `Drafted ${pickedWinners.length} winner(s) via ${drawResult.policy.mode} (batch ${runRecord.id}, ${runRecord.fairnessMetrics.distinctRegionsAwarded} regions, ${runRecord.fairnessMetrics.zeroWinRegionWinners} zero-win region, ${runRecord.fairnessMetrics.newUserWinners} newcomer).`,
  });
  saveDatabase(db);
  res.json({ winners: pickedWinners, drawRun: runRecord });
});

// Public unauthenticated campaign endpoint
app.get('/api/public/campaigns/:slug', (req, res) => {
  const campaign = db.campaigns.find((c) => c.slug === req.params.slug);
  if (!campaign) {
    res.status(404).json({ error: 'Campaign not found' });
    return;
  }
  const org = db.organizations.find((o) => o.id === campaign.organizationId);
  const entryCount = db.entries.filter((e) => e.campaignId === campaign.id).length;
  const maxEntries = Math.max(1, campaign.maxEntries || 1);
  const spotsRemaining = Math.max(0, maxEntries - entryCount);
  const fillPct = Number(Math.min(100, (entryCount / maxEntries) * 100).toFixed(1));
  const hasDrawProof = (db.drawRuns || []).some((d) => d.campaignId === campaign.id);
  res.json({
    campaign: {
      id: campaign.id,
      slug: campaign.slug,
      name: campaign.name,
      description: campaign.description,
      category: campaign.category,
      status: campaign.status,
      accentColor: campaign.accentColor,
      startsAt: campaign.startsAt,
      endsAt: campaign.endsAt,
      eligibility: campaign.eligibility,
      rewards: campaign.rewards,
      maxEntries: campaign.maxEntries,
      entryCount,
      spotsRemaining,
      fillPct,
      closeOnMaxEntries: campaign.closeOnMaxEntries !== false,
      closedReason: campaign.closedReason || null,
      drawPolicySummary: buildDrawPolicyPublicSummary(campaign),
      hasDrawProof,
      payoutRail: campaign.payoutRail || 'none',
      payoutCurrency: campaign.payoutCurrency || null,
      payoutNetwork: campaign.payoutNetwork || null,
      poolFundingStatus: campaign.poolFundingStatus || (campaign.payoutRail && campaign.payoutRail !== 'none' ? 'unfunded' : 'not_required'),
      poolFundedAmount: campaign.poolFundedAmount ?? 0,
      poolRemainingAmount: campaign.poolRemainingAmount ?? 0,
      poolFundingCurrency: campaign.poolFundingCurrency || campaign.payoutCurrency || null,
      autoSettleOnEnd: Boolean(campaign.autoSettleOnEnd),
      sponsorName: campaign.sponsorName || null,
      organizationName: campaign.sponsorName || org?.name || 'Argxi Audience Partner',
    },
    geoCities: getAllGeoEntities(db).filter((g) => g.level === 'city').map((c) => {
      const a1 = getGeoEntityById(c.parentId || '', db);
      const co = getGeoEntityById(a1?.parentId || '', db);
      return { id: c.id, label: `${c.name}, ${a1?.name || ''} (${co?.name || ''})`, countryId: co?.id, admin1Id: a1?.id };
    }),
    geoOptions: {
      countries: getAllGeoEntities(db).filter((g) => g.level === 'country').map((g) => ({ id: g.id, name: g.name, isoAlpha2: g.isoAlpha2 })),
      admin1: getAllGeoEntities(db).filter((g) => g.level === 'admin1').map((g) => ({ id: g.id, parentId: g.parentId, name: g.name, label: g.localLevelLabel })),
      cities: getAllGeoEntities(db).filter((g) => g.level === 'city').map((g) => ({ id: g.id, parentId: g.parentId, name: g.name, label: g.localLevelLabel })),
      localities: getAllGeoEntities(db).filter((g) => g.level === 'locality').map((g) => ({ id: g.id, parentId: g.parentId, name: g.name, label: g.localLevelLabel })),
    },
    interests: INTEREST_TAXONOMY,
  });
});

// Public anonymized provably fair draw proof (Zero PII exposed)
app.get('/api/public/campaigns/:slug/draw-proof', (req, res) => {
  const campaign = db.campaigns.find((c) => c.slug === req.params.slug);
  if (!campaign) {
    res.status(404).json({ error: 'Campaign not found' });
    return;
  }
  const runs = (db.drawRuns || [])
    .filter((d) => d.campaignId === campaign.id)
    .map((d) => ({
      id: d.id,
      executedAt: d.executedAt,
      algorithmMode: d.algorithmMode,
      seedCommitment: d.seedCommitment,
      serverSeed: d.serverSeed,
      publicEntropy: d.publicEntropy,
      eligiblePoolSize: d.eligiblePoolSize,
      excludedCooldownCount: d.excludedCooldownCount,
      winnerCountSelected: d.winnerCountSelected,
      fairnessMetrics: d.fairnessMetrics,
      winners: d.winners.map((w) => ({
        drawOrder: w.drawOrder,
        winnerInitials: w.winnerInitials,
        regionName: w.regionName,
        rewardTitle: w.rewardTitle,
        selectionReason: w.selectionReason,
      })),
    }));
  res.json({
    campaignId: campaign.id,
    slug: campaign.slug,
    drawPolicySummary: buildDrawPolicyPublicSummary(campaign),
    drawRuns: runs,
  });
});

// Track shared pool link clicks for viral K-factor & funnel attribution
app.post('/api/public/campaigns/:slug/share-click', (req, res) => {
  const ip = req.ip || 'local';
  if (!checkRateLimit(`share_click:${ip}`, 40)) {
    res.status(429).json({ error: 'Rate limit exceeded' });
    return;
  }
  const campaign = db.campaigns.find((c) => c.slug === req.params.slug);
  if (!campaign) {
    res.status(404).json({ error: 'Campaign not found' });
    return;
  }
  const refCode = typeof req.body?.referralCode === 'string' ? req.body.referralCode.trim().toUpperCase() : '';
  if (!refCode) {
    res.json({ ok: true, tracked: false });
    return;
  }
  const refRecord = db.referralCodes.find((r) => r.code.toUpperCase() === refCode);
  if (!refRecord) {
    res.json({ ok: true, tracked: false });
    return;
  }
  db.referralEvents.push({
    id: `rev_${crypto.randomUUID().slice(0, 8)}`,
    organizationId: campaign.organizationId,
    referralCode: refRecord.code,
    referrerUserId: refRecord.userId,
    campaignId: campaign.id,
    stage: 'click',
    occurredAt: new Date().toISOString(),
  });
  saveDatabase(db);
  res.json({ ok: true, tracked: true });
});

app.post('/api/public/campaigns/:slug/enter', (req, res) => {
  const ip = req.ip || 'local';
  if (!checkRateLimit(`entry:${ip}`, 20)) {
    res.status(429).json({ error: 'Rate limit exceeded. Try again shortly.' });
    return;
  }
  const campaign = db.campaigns.find((c) => c.slug === req.params.slug);
  if (!campaign || campaign.status !== 'active') {
    res.status(400).json({ error: 'This campaign is not currently accepting entries.' });
    return;
  }
  const existingEntryCount = db.entries.filter((e) => e.campaignId === campaign.id).length;
  if (campaign.closeOnMaxEntries !== false && campaign.maxEntries > 0 && existingEntryCount >= campaign.maxEntries) {
    campaign.status = 'ended';
    campaign.closedReason = 'capacity_reached';
    saveDatabase(db);
    res.status(409).json({
      error: `This pool has reached its ${campaign.maxEntries}-participant capacity and is now closed.`,
      code: 'POOL_CAPACITY_REACHED',
    });
    return;
  }
  if (
    (campaign.payoutRail === 'fiat' || campaign.payoutRail === 'crypto') &&
    campaign.poolFundingStatus &&
    campaign.poolFundingStatus !== 'funded' &&
    campaign.poolFundingStatus !== 'not_required'
  ) {
    res.status(409).json({
      error: 'This prize pool is awaiting funding before entries open.',
      code: 'POOL_NOT_FUNDED',
    });
    return;
  }
  const schema = z.object({
    firstName: z.string().min(1).max(60),
    lastName: z.string().min(1).max(60),
    email: z.string().email(),
    phone: z.string().min(5).max(30),
    countryId: z.string().optional(),
    admin1Id: z.string().optional(),
    cityId: z.string(),
    localityId: z.string().optional(),
    age: z.number().int().min(13).max(110),
    interests: z.array(z.string()).default([]),
    marketingConsent: z.boolean(),
    guardianConsent: z.boolean().optional(),
    referralCode: z.string().optional().nullable(),
    payoutAccount: z
      .object({
        preferredRail: z.enum(['fiat', 'crypto']),
        fiatCurrency: z.string().max(12).optional(),
        bankCode: z.string().max(24).optional(),
        bankName: z.string().max(80).optional(),
        accountNumber: z.string().max(34).optional(),
        accountName: z.string().max(100).optional(),
        cryptoAsset: z.string().max(12).optional(),
        cryptoNetwork: z.string().max(24).optional(),
        walletAddress: z.string().max(128).optional(),
      })
      .optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Please complete all required fields.' });
    return;
  }
  const lineage = resolveGeoLineage(
    {
      countryId: parsed.data.countryId,
      admin1Id: parsed.data.admin1Id,
      cityId: parsed.data.cityId,
      localityId: parsed.data.localityId,
    },
    db
  );
  if (!lineage.ok) {
    res.status(400).json({ error: lineage.error || 'Please select a valid location.' });
    return;
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();
  const existingUser = db.users.find(
    (u) => u.organizationId === campaign.organizationId && u.email === normalizedEmail && u.accountStatus !== 'deleted'
  );

  // Enforce pre-entry payout credentials for fiat/crypto pools BEFORE joining
  if (campaign.payoutRail === 'fiat' || campaign.payoutRail === 'crypto') {
    const candidateAcct = parsed.data.payoutAccount
      ? {
          ...(existingUser?.payoutAccount || {}),
          preferredRail: campaign.payoutRail,
          fiatCurrency: parsed.data.payoutAccount.fiatCurrency?.toUpperCase() || campaign.payoutCurrency || 'USD',
          bankCode: parsed.data.payoutAccount.bankCode?.trim() || existingUser?.payoutAccount?.bankCode,
          bankName: parsed.data.payoutAccount.bankName?.trim() || existingUser?.payoutAccount?.bankName,
          accountNumber: parsed.data.payoutAccount.accountNumber?.replace(/\s+/g, '') || existingUser?.payoutAccount?.accountNumber,
          accountName: parsed.data.payoutAccount.accountName?.trim() || existingUser?.payoutAccount?.accountName || `${parsed.data.firstName} ${parsed.data.lastName}`.trim(),
          cryptoAsset: parsed.data.payoutAccount.cryptoAsset?.toUpperCase() || campaign.payoutCurrency || 'USDT',
          cryptoNetwork: parsed.data.payoutAccount.cryptoNetwork?.toUpperCase() || campaign.payoutNetwork || 'TRC20',
          walletAddress: parsed.data.payoutAccount.walletAddress?.trim() || existingUser?.payoutAccount?.walletAddress,
          updatedAt: new Date().toISOString(),
        }
      : existingUser?.payoutAccount;
    const payoutCheck = hasMatchingPayoutAccount(candidateAcct, campaign.payoutRail, campaign.payoutNetwork);
    if (!payoutCheck.ok) {
      res.status(400).json({
        error: payoutCheck.reason,
        code: 'PAYOUT_DESTINATION_REQUIRED',
        requiredRail: campaign.payoutRail,
        requiredCurrency: campaign.payoutCurrency || (campaign.payoutRail === 'crypto' ? 'USDT' : 'USD'),
        requiredNetwork: campaign.payoutNetwork || undefined,
      });
      return;
    }
  }

  // Enforce real verification status (never bypass with hardcoded email_verified)
  const eligibility = checkCampaignEligibility(campaign, {
    age: parsed.data.age,
    countryId: lineage.countryId,
    admin1Id: lineage.admin1Id,
    cityId: lineage.cityId,
    localityId: lineage.localityId,
    verificationStatus: existingUser?.verificationStatus || 'unverified',
    truemoiVerificationStatus: existingUser?.truemoiVerificationStatus,
    marketingConsent: parsed.data.marketingConsent,
    guardianConsent: parsed.data.guardianConsent,
    previousCampaignIds: existingUser?.previousCampaignIds || [],
  });
  if (!eligibility.eligible) {
    const needsVerify =
      campaign.eligibility.requireVerification &&
      (!existingUser ||
        existingUser.verificationStatus === 'unverified' ||
        existingUser.truemoiVerificationStatus === 'failed');
    res.status(403).json({
      error: eligibility.reasons.join(' '),
      code: needsVerify ? 'VERIFICATION_REQUIRED' : 'INELIGIBLE',
      reasons: eligibility.reasons,
    });
    return;
  }

  let user = existingUser;
  let personalRefCode = '';
  if (!user) {
    const created = createAudienceProfile(
      {
        firstName: parsed.data.firstName,
        lastName: parsed.data.lastName,
        email: normalizedEmail,
        phone: parsed.data.phone,
        countryId: lineage.countryId,
        admin1Id: lineage.admin1Id,
        cityId: lineage.cityId,
        localityId: lineage.localityId,
        age: parsed.data.age,
        genderVoluntary: 'Prefer not to say',
        interests: parsed.data.interests,
        registrationSource: parsed.data.referralCode ? 'referral' : 'campaign',
        marketingConsent: parsed.data.marketingConsent,
        analyticsConsent: true,
        guardianConsent: parsed.data.guardianConsent,
      },
      campaign.organizationId,
      `Public Campaign /c/${campaign.slug}`
    );
    user = created.user;
    personalRefCode = created.referralCode;
  } else {
    personalRefCode = db.referralCodes.find((r) => r.userId === user!.id)?.code || '';
  }

  // Persist submitted payout credentials onto the participant profile and re-evaluate anti-sybil fraud signals
  if (parsed.data.payoutAccount && (campaign.payoutRail === 'fiat' || campaign.payoutRail === 'crypto')) {
    const p = parsed.data.payoutAccount;
    user.payoutAccount = {
      ...(user.payoutAccount || {}),
      preferredRail: campaign.payoutRail,
      fiatCurrency: p.fiatCurrency?.toUpperCase() || user.payoutAccount?.fiatCurrency || campaign.payoutCurrency || 'USD',
      bankCode: p.bankCode?.trim() || user.payoutAccount?.bankCode,
      bankName: p.bankName?.trim() || user.payoutAccount?.bankName,
      accountNumber: p.accountNumber?.replace(/\s+/g, '') || user.payoutAccount?.accountNumber,
      accountName: p.accountName?.trim() || user.payoutAccount?.accountName || `${user.firstName} ${user.lastName}`.trim(),
      cryptoAsset: p.cryptoAsset?.toUpperCase() || user.payoutAccount?.cryptoAsset || campaign.payoutCurrency || 'USDT',
      cryptoNetwork: p.cryptoNetwork?.toUpperCase() || user.payoutAccount?.cryptoNetwork || campaign.payoutNetwork || 'TRC20',
      walletAddress: p.walletAddress?.trim() || user.payoutAccount?.walletAddress,
      updatedAt: new Date().toISOString(),
    };
    const payoutFraud = evaluateFraudForUser(db, user, db.fraudRules);
    user.riskScore = Math.max(user.riskScore, payoutFraud.riskScore);
    if (payoutFraud.riskScore >= db.fraudRules.autoFlagRiskScore && !db.investigations.some((i) => i.userId === user!.id && i.status === 'open')) {
      const nowIso = new Date().toISOString();
      const sigIds: string[] = [];
      for (const s of payoutFraud.signals) {
        const sid = `sig_${crypto.randomUUID().slice(0, 8)}`;
        sigIds.push(sid);
        db.fraudSignals.push({
          id: sid,
          organizationId: user.organizationId,
          userId: user.id,
          signalType: s.signalType,
          severity: s.severity,
          riskPoints: s.riskPoints,
          summary: s.summary,
          evidence: { source: 'public_campaign_entry' },
          detectedAt: nowIso,
        });
      }
      db.investigations.unshift({
        id: `inv_${crypto.randomUUID().slice(0, 8)}`,
        organizationId: user.organizationId,
        userId: user.id,
        status: 'open',
        compositeRiskScore: user.riskScore,
        signalIds: sigIds,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  }

  const already = db.entries.find((e) => e.campaignId === campaign.id && e.userId === user!.id);
  if (already) {
    res.status(409).json({ error: 'You have already entered this campaign.', entryId: already.id, referralCode: personalRefCode });
    return;
  }

  const entry = {
    id: `ent_${crypto.randomUUID().slice(0, 8)}`,
    campaignId: campaign.id,
    organizationId: campaign.organizationId,
    userId: user.id,
    status: (user.riskScore >= db.fraudRules.autoFlagRiskScore ? 'review' : 'qualified') as 'review' | 'qualified',
    entryPoints: 1,
    validatedActions: ['registration', 'email_verify'],
    referralCodeUsed: parsed.data.referralCode || null,
    enteredAt: new Date().toISOString(),
  };
  db.entries.unshift(entry);
  user.previousCampaignIds.push(campaign.id);

  // Attribute referral if valid code supplied
  if (parsed.data.referralCode) {
    const refRecord = db.referralCodes.find((r) => r.code.toUpperCase() === parsed.data.referralCode!.toUpperCase());
    if (refRecord && refRecord.userId !== user.id) {
      const refOwner = db.users.find((u) => u.id === refRecord.userId);
      if (refOwner) refOwner.referralContribution += 1;
      const now = new Date().toISOString();
      (['click', 'registration_start', 'completed', 'verified', 'qualified'] as const).forEach((stage, i) => {
        db.referralEvents.push({
          id: `rev_${crypto.randomUUID().slice(0, 8)}_${i}`,
          organizationId: campaign.organizationId,
          referralCode: refRecord.code,
          referrerUserId: refRecord.userId,
          referredUserId: user!.id,
          campaignId: campaign.id,
          stage,
          occurredAt: now,
        });
      });
    }
  }

  db.events.push({
    id: `evt_${crypto.randomUUID().slice(0, 8)}`,
    organizationId: campaign.organizationId,
    userId: user.id,
    eventType: 'campaign_entry',
    channel: parsed.data.referralCode ? 'referral' : 'campaign',
    campaignId: campaign.id,
    geoId: lineage.cityId,
    properties: { entryStatus: entry.status },
    occurredAt: entry.enteredAt,
  });
  const poolClosed = handlePostEntryCapacityCheck(campaign, 'system:public_entry_cap');
  saveDatabase(db);
  res.status(201).json({
    ok: true,
    entryId: entry.id,
    status: entry.status,
    referralCode: personalRefCode,
    shareUrl: `/c/${campaign.slug}?ref=${personalRefCode}`,
    poolClosedByCapacity: poolClosed,
  });
});

// =========================================================================
// ACQUISITION & REFERRALS
// =========================================================================
app.get('/api/acquisition', requireAuth, requirePermission('acquisition:read'), (req: AuthedRequest, res) => {
  const orgId = resolveOrganizationId(req, req.query.orgId as string | undefined);
  const model = ((req.query.model as string) || 'linear_multi_touch') as 'first_touch' | 'last_touch' | 'linear_multi_touch';
  const attribution = computeAttribution(db, orgId, model);
  const refEvents = db.referralEvents.filter((r) => !orgId || r.organizationId === orgId);
  const stages: { stage: string; label: string; count: number }[] = [
    { stage: 'click', label: 'Referral Clicks', count: refEvents.filter((r) => r.stage === 'click').length },
    { stage: 'registration_start', label: 'Registration Starts', count: refEvents.filter((r) => r.stage === 'registration_start').length },
    { stage: 'completed', label: 'Completed Signups', count: refEvents.filter((r) => r.stage === 'completed').length },
    { stage: 'verified', label: 'Verified Accounts', count: refEvents.filter((r) => r.stage === 'verified').length },
    { stage: 'qualified', label: 'Campaign Qualified', count: refEvents.filter((r) => r.stage === 'qualified').length },
    { stage: 'retained', label: 'Retained Users', count: refEvents.filter((r) => r.stage === 'retained').length },
  ];

  const leaderboard = db.users
    .filter((u) => (!orgId || u.organizationId === orgId) && u.referralContribution > 0 && u.accountStatus !== 'deleted')
    .sort((a, b) => b.referralContribution - a.referralContribution)
    .slice(0, 12)
    .map((u) => ({
      userId: u.id,
      name: `${u.firstName} ${u.lastName}`,
      country: getGeoEntityById(u.countryId, db)?.name || u.countryId,
      code: db.referralCodes.find((c) => c.userId === u.id)?.code || '—',
      referrals: u.referralContribution,
      verificationStatus: u.verificationStatus,
      riskScore: u.riskScore,
    }));

  res.json({ model, attribution, referralFunnel: stages, leaderboard });
});

// =========================================================================
// ANALYTICS, CLUSTERS, COHORTS & GEMINI AI ASSISTANT
// =========================================================================
app.get('/api/analytics/insights', requireAuth, requirePermission('analytics:read'), (req: AuthedRequest, res) => {
  const orgId = resolveOrganizationId(req, req.query.orgId as string | undefined);
  const rangeDays = Math.min(365, Math.max(7, Number(req.query.rangeDays) || 30));
  const users = db.users.filter((u) => (!orgId || u.organizationId === orgId) && u.accountStatus !== 'deleted');

  // Behavioral clusters (deterministic rule-based clustering over live user attributes)
  const clusters = [
    {
      name: 'Power Advocates',
      description: 'High engagement (≥65), verified, and active referrers.',
      users: users.filter((u) => u.engagementScore >= 65 && u.verificationStatus !== 'unverified' && u.referralContribution > 0),
    },
    {
      name: 'Core Engaged Audience',
      description: 'Consistent engagement (≥50) with low fraud risk.',
      users: users.filter((u) => u.engagementScore >= 50 && u.referralContribution === 0 && u.riskScore < 40),
    },
    {
      name: 'Cooling / At-Risk of Churn',
      description: 'Previously opted-in users with declining activity (engagement < 40).',
      users: users.filter((u) => u.engagementScore < 40 && u.marketingConsent && u.riskScore < 50),
    },
    {
      name: 'Unverified Prospects',
      description: 'Incomplete verification funnel requiring email/SMS nudge.',
      users: users.filter((u) => u.verificationStatus === 'unverified' && u.riskScore < 50),
    },
    {
      name: 'Trust Review Cohort',
      description: 'Accounts showing automated risk signals awaiting human review.',
      users: users.filter((u) => u.riskScore >= 50),
    },
  ].map((c) => ({
    name: c.name,
    description: c.description,
    size: c.users.length,
    avgEngagement: c.users.length ? Number((c.users.reduce((s, u) => s + u.engagementScore, 0) / c.users.length).toFixed(1)) : 0,
    avgCpaUsd: c.users.length ? Number((c.users.reduce((s, u) => s + u.acquisitionCostUsd, 0) / c.users.length).toFixed(2)) : 0,
  }));

  // Real activity-based monthly registration cohort retention matrix
  const nowMs = Date.now();
  const cohorts = ['Month -3', 'Month -2', 'Month -1', 'Current'].map((label, idx) => {
    const startDays = (3 - idx) * 30;
    const endDays = startDays + 30;
    const grp = users.filter((u) => {
      const d = (nowMs - new Date(u.registeredAt).getTime()) / 86_400_000;
      return d >= startDays && d < endDays;
    });
    const d7 = grp.filter((u) => {
      const lifespan = (new Date(u.lastActiveAt).getTime() - new Date(u.registeredAt).getTime()) / 86_400_000;
      return lifespan >= 7 || (nowMs - new Date(u.registeredAt).getTime()) / 86_400_000 < 7;
    }).length;
    const d30 = grp.filter((u) => {
      const ageDays = (nowMs - new Date(u.registeredAt).getTime()) / 86_400_000;
      if (ageDays < 30) return (nowMs - new Date(u.lastActiveAt).getTime()) / 86_400_000 <= 14;
      const lifespan = (new Date(u.lastActiveAt).getTime() - new Date(u.registeredAt).getTime()) / 86_400_000;
      return lifespan >= 21 || (nowMs - new Date(u.lastActiveAt).getTime()) / 86_400_000 <= 30;
    }).length;
    const d60 = grp.filter((u) => {
      const ageDays = (nowMs - new Date(u.registeredAt).getTime()) / 86_400_000;
      if (ageDays < 60) return (nowMs - new Date(u.lastActiveAt).getTime()) / 86_400_000 <= 21;
      const lifespan = (new Date(u.lastActiveAt).getTime() - new Date(u.registeredAt).getTime()) / 86_400_000;
      return lifespan >= 45 || (nowMs - new Date(u.lastActiveAt).getTime()) / 86_400_000 <= 30;
    }).length;
    return {
      cohort: label,
      size: grp.length,
      w1Pct: grp.length ? Number(((d7 / grp.length) * 100).toFixed(0)) : 0,
      d30Pct: grp.length ? Number(((d30 / grp.length) * 100).toFixed(0)) : 0,
      d60Pct: grp.length ? Number(((d60 / grp.length) * 100).toFixed(0)) : 0,
    };
  });

  // Interest affinity performance (count, verified %, avg engagement, avg CPA)
  const interestBuckets = new Map<string, { count: number; verified: number; engSum: number; cpaSum: number }>();
  for (const u of users) {
    const isVerified = u.verificationStatus !== 'unverified' ? 1 : 0;
    for (const interest of u.interests) {
      const b = interestBuckets.get(interest) || { count: 0, verified: 0, engSum: 0, cpaSum: 0 };
      b.count += 1;
      b.verified += isVerified;
      b.engSum += u.engagementScore;
      b.cpaSum += u.acquisitionCostUsd;
      interestBuckets.set(interest, b);
    }
  }
  const interestPerformance = Array.from(interestBuckets.entries())
    .map(([interest, b]) => ({
      interest,
      users: b.count,
      verifiedPct: b.count ? Number(((b.verified / b.count) * 100).toFixed(1)) : 0,
      avgEngagement: b.count ? Number((b.engSum / b.count).toFixed(1)) : 0,
      avgCpaUsd: b.count ? Number((b.cpaSum / b.count).toFixed(2)) : 0,
    }))
    .sort((a, b) => b.users - a.users);

  // Country x Channel cross-tab matrix (top 6 countries)
  const channels = ['organic', 'campaign', 'referral', 'paid', 'partner', 'direct'] as const;
  const countryTotals = new Map<string, number>();
  for (const u of users) {
    countryTotals.set(u.countryId, (countryTotals.get(u.countryId) || 0) + 1);
  }
  const topCountryIds = Array.from(countryTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([id]) => id);
  const geoChannelMatrix = topCountryIds.map((cid) => {
    const cUsers = users.filter((u) => u.countryId === cid);
    const counts: Record<string, number> = {};
    for (const ch of channels) counts[ch] = 0;
    for (const u of cUsers) counts[u.registrationSource] = (counts[u.registrationSource] || 0) + 1;
    const avgCpaUsd = cUsers.length ? Number((cUsers.reduce((s, u) => s + u.acquisitionCostUsd, 0) / cUsers.length).toFixed(2)) : 0;
    return {
      geoId: cid,
      country: getGeoEntityById(cid, db)?.name || cid,
      total: cUsers.length,
      avgCpaUsd,
      channels: counts,
    };
  });

  const dashboard = computeDashboardMetrics(db, orgId, rangeDays);
  const totalInSeries = dashboard.growthSeries.reduce((s, d) => s + d.registrations, 0);
  const totalVerifiedInSeries = dashboard.growthSeries.reduce((s, d) => s + d.verified, 0);

  const equityIntelligence = computeEquityAndFairnessIntelligence(db, orgId);
  const orgCampIds = new Set(db.campaigns.filter((c) => !orgId || c.organizationId === orgId).map((c) => c.id));
  const orgRefEvents = db.referralEvents.filter((r) => !orgId || r.organizationId === orgId);
  const orgEntries = db.entries.filter((e) => !orgId || e.organizationId === orgId);
  const orgWinners = db.winners.filter((w) => orgCampIds.has(w.campaignId));
  const orgPayoutsPaid = (db.payouts || []).filter((p) => (!orgId || p.organizationId === orgId) && p.status === 'success');
  const poolFunnel = [
    { stage: 'Share Clicks', count: orgRefEvents.filter((r) => r.stage === 'click').length },
    { stage: 'Entries', count: orgEntries.length },
    { stage: 'Qualified', count: orgEntries.filter((e) => e.status === 'qualified').length },
    { stage: 'Winners Drawn', count: orgWinners.length },
    { stage: 'Payouts Credited', count: orgPayoutsPaid.length },
  ];

  res.json({
    rangeDays,
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
    clusters,
    cohorts,
    interestPerformance,
    geoChannelMatrix,
    channelKeys: channels,
    dailyVelocity: dashboard.growthSeries,
    velocitySummary: {
      totalRegistrations: totalInSeries,
      totalVerified: totalVerifiedInSeries,
      verificationRatePct: totalInSeries ? Number(((totalVerifiedInSeries / totalInSeries) * 100).toFixed(1)) : 0,
      avgDailyRegistrations: dashboard.growthSeries.length ? Number((totalInSeries / dashboard.growthSeries.length).toFixed(1)) : 0,
    },
    anomalies: dashboard.anomalies,
    equityIntelligence,
    poolFunnel,
    forecastNext30Days: {
      projectedNewUsers: Math.round(dashboard.kpis.newUsers * (1 + Math.max(-0.2, Math.min(0.45, dashboard.kpis.growthPct / 100)))),
      baselineNewUsers30d: dashboard.kpis.newUsers,
      growthAssumptionPct: Number(Math.max(-20, Math.min(45, dashboard.kpis.growthPct)).toFixed(1)),
      disclosure: `Simple linear trend projection anchored to the trailing ${rangeDays}-day cohort velocity.`,
    },
  });
});

app.post('/api/ai/query', requireAuth, requirePermission('ai:query'), async (req: AuthedRequest, res) => {
  const schema = z.object({ question: z.string().min(4).max(500), orgId: z.string().optional(), rangeDays: z.number().int().min(7).max(365).default(30) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a clear analytics question (4–500 characters).' });
    return;
  }
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server. Add it in your deployment environment to enable live AI analytics queries.',
    });
    return;
  }
  const orgId = resolveOrganizationId(req, parsed.data.orgId);
  const dash = computeDashboardMetrics(db, orgId, parsed.data.rangeDays);
  const countries = computeGeoAggregations(db, orgId, 'country', null, parsed.data.rangeDays).slice(0, 8);
  const admin1 = computeGeoAggregations(db, orgId, 'admin1', null, parsed.data.rangeDays).slice(0, 10);
  const attribution = computeAttribution(db, orgId, 'linear_multi_touch');

  const contextPayload = {
    datasetNotice: db.meta.datasetLabel,
    dateRangeDays: parsed.data.rangeDays,
    kpis: dash.kpis,
    topCountries: countries.map((c) => ({
      country: c.name,
      registered: c.firstParty.registeredUsers,
      verified: c.firstParty.verifiedUsers,
      growthPct: c.firstParty.growthRatePct,
      avgCpaUsd: c.firstParty.avgAcquisitionCostUsd,
      opportunityScore: c.opportunityScore,
      externalRefPopulation: c.externalEstimate?.estimatedPopulation ?? null,
    })),
    topSubNationalRegions: admin1.map((a) => ({
      region: a.name,
      registered: a.firstParty.registeredUsers,
      growthPct: a.firstParty.growthRatePct,
      engagement: a.firstParty.avgEngagement,
      opportunityScore: a.opportunityScore,
    })),
    channelAttribution: attribution,
    topInterests: dash.topInterests,
    openAnomalies: dash.anomalies,
  };

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction:
        'You are Argxi Audience Analytics Assistant. Answer strictly using the provided aggregated JSON metrics. Never fabricate user counts or claim live external census figures are platform users. Always cite specific numbers, date ranges, and data limitations.',
      input: `Question: ${parsed.data.question}\n\nAuthorized aggregated dataset:\n${JSON.stringify(contextPayload)}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            answer: { type: 'string' },
            keyMetricsCited: { type: 'array', items: { type: 'string' } },
            recommendedAction: { type: 'string' },
            dataLimitations: { type: 'string' },
          },
          required: ['answer', 'keyMetricsCited', 'recommendedAction', 'dataLimitations'],
        },
      },
    });
    const text = interaction.output_text || '{}';
    const result = JSON.parse(text);
    appendAudit(db, {
      organizationId: orgId,
      actorId: req.adminUser!.id,
      actorLabel: req.adminUser!.email,
      action: 'AI_ANALYTICS_QUERY',
      entityType: 'analytics',
      detail: parsed.data.question.slice(0, 120),
    });
    saveDatabase(db);
    res.json({
      ...result,
      dateRangeDays: parsed.data.rangeDays,
      datasetLabel: db.meta.datasetLabel,
    });
  } catch (err) {
    res.status(502).json({
      error: `AI query failed: ${(err as Error).message || 'Upstream model error'}`,
    });
  }
});

// =========================================================================
// FRAUD DETECTION & TRUST QUEUE
// =========================================================================
app.get('/api/trust', requireAuth, requirePermission('trust:read'), (req: AuthedRequest, res) => {
  const orgId = resolveOrganizationId(req, req.query.orgId as string | undefined);
  const cases = db.investigations
    .filter((i) => !orgId || i.organizationId === orgId)
    .map((c) => {
      const u = db.users.find((x) => x.id === c.userId);
      const signals = db.fraudSignals.filter((s) => c.signalIds.includes(s.id));
      return {
        ...c,
        userName: u ? `${u.firstName} ${u.lastName}` : c.userId,
        userEmail: u?.email || '—',
        country: u ? getGeoEntityById(u.countryId, db)?.name || u.countryId : '—',
        accountStatus: u?.accountStatus || 'unknown',
        signals,
      };
    });
  const totalReviewed = cases.filter((c) => c.status === 'cleared' || c.status === 'suspended').length;
  const falsePositives = cases.filter((c) => c.falsePositive).length;
  res.json({
    cases,
    rules: db.fraudRules,
    stats: {
      open: cases.filter((c) => c.status === 'open').length,
      reviewing: cases.filter((c) => c.status === 'reviewing').length,
      cleared: cases.filter((c) => c.status === 'cleared').length,
      suspended: cases.filter((c) => c.status === 'suspended').length,
      falsePositiveRatePct: totalReviewed ? Number(((falsePositives / totalReviewed) * 100).toFixed(1)) : 0,
    },
  });
});

app.post('/api/trust/cases/:id/decision', requireAuth, requirePermission('trust:review'), (req: AuthedRequest, res) => {
  const schema = z.object({
    decision: z.enum(['reviewing', 'cleared', 'suspended', 'appealed']),
    note: z.string().min(3).max(400),
    falsePositive: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  const c = db.investigations.find((i) => i.id === req.params.id);
  if (!parsed.success || !c || !canAccessOrg(req, c.organizationId)) {
    res.status(404).json({ error: 'Investigation case not found or invalid decision' });
    return;
  }
  c.status = parsed.data.decision;
  c.resolutionNote = parsed.data.note;
  c.assignedTo = req.adminUser!.email;
  c.falsePositive = parsed.data.falsePositive ?? (parsed.data.decision === 'cleared');
  c.updatedAt = new Date().toISOString();
  const user = db.users.find((u) => u.id === c.userId);
  if (user) {
    if (parsed.data.decision === 'cleared') user.accountStatus = 'active';
    if (parsed.data.decision === 'suspended') user.accountStatus = 'suspended';
    if (parsed.data.decision === 'reviewing' || parsed.data.decision === 'appealed') user.accountStatus = 'review';
  }
  appendAudit(db, {
    organizationId: c.organizationId,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: `TRUST_CASE_${parsed.data.decision.toUpperCase()}`,
    entityType: 'investigation',
    entityId: c.id,
    detail: parsed.data.note,
  });
  saveDatabase(db);
  res.json({ ok: true, case: c });
});

app.put('/api/trust/rules', requireAuth, requirePermission('trust:review'), (req: AuthedRequest, res) => {
  const schema = z.object({
    autoFlagRiskScore: z.number().int().min(20).max(95),
    velocityRegistrationsPerHour: z.number().int().min(2).max(100),
    sharedDeviceThreshold: z.number().int().min(2).max(30),
    blockDisposableDomains: z.boolean(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid fraud threshold values' });
    return;
  }
  db.fraudRules = parsed.data;
  appendAudit(db, {
    organizationId: null,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'FRAUD_RULES_UPDATED',
    entityType: 'fraud_rules',
    detail: `Updated auto-flag threshold to ${parsed.data.autoFlagRiskScore}.`,
  });
  saveDatabase(db);
  res.json({ rules: db.fraudRules });
});

// =========================================================================
// ENTERPRISE REPORTS (13 reports + CSV/JSON export + saved templates)
// =========================================================================
app.get('/api/reports/catalog', requireAuth, requirePermission('reports:read'), (req: AuthedRequest, res) => {
  const orgId = resolveOrganizationId(req, req.query.orgId as string | undefined);
  res.json({
    catalog: REPORT_CATALOG,
    templates: db.reportTemplates.filter((t) => !orgId || t.organizationId === orgId),
  });
});

app.get('/api/reports/:type', requireAuth, requirePermission('reports:read'), (req: AuthedRequest, res) => {
  const orgId = resolveOrganizationId(req, req.query.orgId as string | undefined);
  const rangeDays = Math.min(365, Math.max(7, Number(req.query.rangeDays) || 30));
  const report = generateReport(db, orgId, req.params.type, rangeDays, getCohortMinSize(orgId));
  const format = String(req.query.format || 'json');
  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="argxi-audience-${report.reportKey}.csv"`);
    res.send(reportToCsv(report));
    return;
  }
  res.json(report);
});

app.post('/api/reports/templates', requireAuth, requirePermission('reports:read'), (req: AuthedRequest, res) => {
  const schema = z.object({ reportType: z.string(), title: z.string().min(2).max(120), dateRangeDays: z.number().int().min(7).max(365) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid report template payload' });
    return;
  }
  const orgId = resolveOrganizationId(req) || db.organizations[0].id;
  const tpl = {
    id: `rpt_tpl_${crypto.randomUUID().slice(0, 6)}`,
    organizationId: orgId,
    reportType: parsed.data.reportType,
    title: parsed.data.title,
    dateRangeDays: parsed.data.dateRangeDays,
    createdBy: req.adminUser!.email,
    createdAt: new Date().toISOString(),
  };
  db.reportTemplates.unshift(tpl);
  saveDatabase(db);
  res.status(201).json({ template: tpl });
});

// =========================================================================
// GOVERNANCE, ADMIN, API KEYS, WEBHOOKS, RETENTION & AUDIT LOGS
// =========================================================================
app.get('/api/admin/overview', requireAuth, requirePermission('admin:read'), (req: AuthedRequest, res) => {
  const orgId = resolveOrganizationId(req, req.query.orgId as string | undefined);
  const canWriteAdmin = req.adminUser!.role === 'super_admin';
  res.json({
    organizations: canWriteAdmin ? db.organizations : db.organizations.filter((o) => o.id === orgId),
    workspaces: canWriteAdmin ? db.workspaces : db.workspaces.filter((w) => w.organizationId === orgId),
    adminUsers: db.adminUsers
      .filter((a) => canWriteAdmin || a.organizationId === orgId)
      .map(toSafeAdmin),
    integrations: db.integrations,
    apiKeys: db.apiKeys
      .filter((k) => !orgId || k.organizationId === orgId)
      .map(({ keyHashSha256: _h, ...safe }) => safe),
    webhooks: db.webhooks.filter((w) => !orgId || w.organizationId === orgId),
    retentionPolicies: db.retentionPolicies.filter((r) => !orgId || r.organizationId === orgId),
    auditLogs: db.auditLogs
      .filter((a) => !orgId || !a.organizationId || a.organizationId === orgId)
      .slice(-100)
      .reverse(),
  });
});

app.post('/api/admin/orgs', requireAuth, requirePermission('admin:write'), (req: AuthedRequest, res) => {
  const schema = z.object({ name: z.string().min(2), primaryRegion: z.string().min(2), cohortMinSize: z.number().int().min(3).max(50).default(5) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid organization details' });
    return;
  }
  const org = {
    id: `org_${crypto.randomUUID().slice(0, 8)}`,
    name: parsed.data.name.trim(),
    slug: parsed.data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    primaryRegion: parsed.data.primaryRegion,
    cohortMinSize: parsed.data.cohortMinSize,
    createdAt: new Date().toISOString(),
  };
  db.organizations.push(org);
  db.workspaces.push({
    id: `ws_${crypto.randomUUID().slice(0, 8)}`,
    organizationId: org.id,
    name: `${org.name} Default Workspace`,
    regionFocus: org.primaryRegion,
    defaultCurrency: 'USD',
    createdAt: org.createdAt,
  });
  appendAudit(db, {
    organizationId: org.id,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'ORGANIZATION_CREATED',
    entityType: 'organization',
    entityId: org.id,
    detail: `Created organization "${org.name}" (cohort min k=${org.cohortMinSize}).`,
  });
  saveDatabase(db);
  res.status(201).json({ organization: org });
});

app.post('/api/admin/users', requireAuth, requirePermission('admin:write'), (req: AuthedRequest, res) => {
  const schema = z.object({
    fullName: z.string().min(2),
    email: z.string().email(),
    password: z.string().min(8),
    role: z.enum(['super_admin', 'org_admin', 'campaign_manager', 'data_analyst']),
    organizationId: z.string().nullable(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid team member fields' });
    return;
  }
  if (db.adminUsers.some((a) => a.email === parsed.data.email.trim().toLowerCase())) {
    res.status(409).json({ error: 'An admin account with this email already exists.' });
    return;
  }
  const { salt, hash } = hashPassword(parsed.data.password);
  const adm = {
    id: `adm_${crypto.randomUUID().slice(0, 8)}`,
    organizationId: parsed.data.role === 'super_admin' ? null : parsed.data.organizationId || db.organizations[0].id,
    email: parsed.data.email.trim().toLowerCase(),
    fullName: parsed.data.fullName.trim(),
    role: parsed.data.role,
    passwordSalt: salt,
    passwordHash: hash,
    mfaEnabled: false,
    status: 'active' as const,
    lastLoginAt: null,
    createdAt: new Date().toISOString(),
  };
  db.adminUsers.push(adm);
  appendAudit(db, {
    organizationId: adm.organizationId,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'ADMIN_USER_CREATED',
    entityType: 'admin_user',
    entityId: adm.id,
    detail: `Added ${adm.email} with role ${adm.role}.`,
  });
  saveDatabase(db);
  res.status(201).json({ adminUser: toSafeAdmin(adm) });
});

app.post('/api/admin/api-keys', requireAuth, requirePermission('admin:write'), (req: AuthedRequest, res) => {
  const schema = z.object({
    name: z.string().min(2).max(80),
    organizationId: z.string().optional(),
    scopes: z.array(z.enum(['events:write', 'audience:read', 'segments:read', 'campaigns:read', 'ad_context:read'])).min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'API key name and at least one scope are required.' });
    return;
  }
  const { plaintext, prefix, hash } = generateApiKey();
  const orgId = parsed.data.organizationId || db.organizations[0].id;
  const record = {
    id: `key_${crypto.randomUUID().slice(0, 8)}`,
    organizationId: orgId,
    name: parsed.data.name.trim(),
    keyPrefix: prefix,
    keyHashSha256: hash,
    scopes: parsed.data.scopes,
    rateLimitPerMin: 120,
    revoked: false,
    usageCount: 0,
    lastUsedAt: null,
    createdAt: new Date().toISOString(),
  };
  db.apiKeys.unshift(record);
  appendAudit(db, {
    organizationId: orgId,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'API_KEY_CREATED',
    entityType: 'api_key',
    entityId: record.id,
    detail: `Minted API key "${record.name}" (${prefix}…).`,
  });
  saveDatabase(db);
  // Plaintext returned strictly once upon creation
  const { keyHashSha256: _h, ...safe } = record;
  res.status(201).json({ apiKey: safe, plaintextKeyOnce: plaintext });
});

app.post('/api/admin/api-keys/:id/revoke', requireAuth, requirePermission('admin:write'), (req: AuthedRequest, res) => {
  const k = db.apiKeys.find((x) => x.id === req.params.id);
  if (!k || !canAccessOrg(req, k.organizationId)) {
    res.status(404).json({ error: 'API key not found' });
    return;
  }
  k.revoked = true;
  appendAudit(db, {
    organizationId: k.organizationId,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'API_KEY_REVOKED',
    entityType: 'api_key',
    entityId: k.id,
    detail: `Revoked API key "${k.name}".`,
  });
  saveDatabase(db);
  res.json({ ok: true });
});

// =========================================================================
// FULL PLATFORM DATA BACKUP, VALIDATION & MIGRATION RESTORE (SUPER ADMIN)
// =========================================================================
function requireSuperAdmin(req: AuthedRequest, res: Response, next: express.NextFunction) {
  if (!req.adminUser || req.adminUser.role !== 'super_admin') {
    res.status(403).json({ error: 'Only a Super Admin can export or import the full platform database.' });
    return;
  }
  next();
}

app.get('/api/admin/backup/summary', requireAuth, requirePermission('admin:write'), requireSuperAdmin, (_req: AuthedRequest, res) => {
  res.json({
    schemaVersion: db.meta?.schemaVersion || '1.0.0',
    brandName: db.whitelabel?.brandName || 'Argxi Reserve',
    updatedAt: db.meta?.updatedAt || null,
    file: getDatabaseFileInfo(),
    counts: computeBackupCounts(db),
    safetyBackups: listSafetyBackups(DATA_DIR),
  });
});

app.get('/api/admin/backup/export', requireAuth, requirePermission('admin:write'), requireSuperAdmin, (req: AuthedRequest, res) => {
  const mode = String(req.query.format || 'envelope').toLowerCase() === 'raw' ? 'raw' : 'envelope';
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  appendAudit(db, {
    organizationId: null,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'PLATFORM_BACKUP_EXPORTED',
    entityType: 'platform_backup',
    detail: `Exported full platform database snapshot (${mode} format, ${db.users.length} users, ${db.campaigns.length} campaigns).`,
  });
  saveDatabase(db);

  const payload = mode === 'raw' ? db : createPlatformBackupEnvelope(db);
  const filename =
    mode === 'raw'
      ? `argxi-audience-db-${stamp}.json`
      : `argxi-platform-backup-${stamp}.json`;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(JSON.stringify(payload, null, 2));
});

app.post('/api/admin/backup/validate', requireAuth, requirePermission('admin:write'), requireSuperAdmin, (req: AuthedRequest, res) => {
  const rawPayload =
    req.body && typeof req.body === 'object' && 'backup' in req.body
      ? (req.body as { backup: unknown }).backup
      : req.body;
  const check = validatePlatformBackupPayload(rawPayload);
  res.json({
    valid: check.valid,
    sourceFormat: check.sourceFormat,
    checksumVerified: check.checksumVerified,
    exportedAt: check.exportedAt,
    schemaVersion: check.schemaVersion,
    brandName: check.brandName,
    counts: check.counts,
    currentCounts: computeBackupCounts(db),
    warnings: check.warnings,
    errors: check.errors,
  });
});

app.post('/api/admin/backup/import', requireAuth, requirePermission('admin:write'), requireSuperAdmin, (req: AuthedRequest, res) => {
  const body = (req.body || {}) as {
    backup?: unknown;
    confirmReplace?: boolean;
    preserveCurrentAdmin?: boolean;
  };
  if (body.confirmReplace !== true) {
    res.status(400).json({ error: 'Explicit confirmation (confirmReplace: true) is required before overwriting platform data.' });
    return;
  }
  const check = validatePlatformBackupPayload(body.backup);
  if (!check.valid || !check.database) {
    res.status(400).json({
      error: check.errors[0] || 'Backup file failed validation.',
      errors: check.errors,
      warnings: check.warnings,
    });
    return;
  }

  // Automatic pre-import safety snapshot written before mutating live state
  let safetySnapshotFile: string | null = null;
  try {
    safetySnapshotFile = writeSafetyBackupFile(DATA_DIR, db);
  } catch (err) {
    res.status(500).json({
      error: `Failed to write pre-import safety backup: ${(err as Error).message}`,
    });
    return;
  }

  const preserveCurrentAdmin = body.preserveCurrentAdmin !== false;
  const { preservedAdminInjected } = replaceDatabaseInPlace(db, check.database, {
    preserveAdmin: preserveCurrentAdmin ? req.adminUser! : null,
  });
  refreshDatabaseRuntimeState(db);
  appendAudit(db, {
    organizationId: null,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'PLATFORM_BACKUP_IMPORTED',
    entityType: 'platform_backup',
    detail: `Restored platform snapshot (${check.sourceFormat}, ${db.users.length} users, ${db.campaigns.length} campaigns). Safety snapshot: ${safetySnapshotFile}.`,
  });
  saveDatabase(db);

  res.json({
    ok: true,
    sourceFormat: check.sourceFormat,
    checksumVerified: check.checksumVerified,
    preservedAdminInjected,
    safetySnapshotFile,
    counts: computeBackupCounts(db),
    brandName: db.whitelabel?.brandName || 'Argxi Reserve',
    warnings: check.warnings,
  });
});

function isSafeWebhookUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    if (h === 'localhost' || h.endsWith('.local') || h === '0.0.0.0' || h === '::1') return false;
    if (/^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(h)) return false;
    return true;
  } catch {
    return false;
  }
}

app.post('/api/admin/webhooks', requireAuth, requirePermission('admin:write'), (req: AuthedRequest, res) => {
  const schema = z.object({ name: z.string().min(2).max(100), url: z.string().url(), events: z.array(z.string()).min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success || !isSafeWebhookUrl(parsed.data.url)) {
    res.status(400).json({ error: 'Webhook URL must use public HTTPS (private/localhost targets are blocked).' });
    return;
  }
  const wh = {
    id: `wh_${crypto.randomUUID().slice(0, 8)}`,
    organizationId: resolveOrganizationId(req) || db.organizations[0].id,
    name: parsed.data.name,
    url: parsed.data.url,
    events: parsed.data.events,
    active: true,
    lastDeliveryStatus: 'idle' as const,
    createdAt: new Date().toISOString(),
  };
  db.webhooks.unshift(wh);
  appendAudit(db, {
    organizationId: wh.organizationId,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'WEBHOOK_CREATED',
    entityType: 'webhook',
    entityId: wh.id,
    detail: `Registered HTTPS webhook "${wh.name}".`,
  });
  saveDatabase(db);
  res.status(201).json({ webhook: wh });
});

app.patch('/api/admin/webhooks/:id', requireAuth, requirePermission('admin:write'), (req: AuthedRequest, res) => {
  const wh = db.webhooks.find((w) => w.id === req.params.id);
  if (!wh || !canAccessOrg(req, wh.organizationId)) {
    res.status(404).json({ error: 'Webhook not found' });
    return;
  }
  if (typeof req.body?.active === 'boolean') wh.active = req.body.active;
  appendAudit(db, {
    organizationId: wh.organizationId,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'WEBHOOK_TOGGLED',
    entityType: 'webhook',
    entityId: wh.id,
    detail: `Webhook "${wh.name}" set active=${wh.active}.`,
  });
  saveDatabase(db);
  res.json({ webhook: wh });
});

app.delete('/api/admin/webhooks/:id', requireAuth, requirePermission('admin:write'), (req: AuthedRequest, res) => {
  const idx = db.webhooks.findIndex((w) => w.id === req.params.id);
  if (idx === -1 || !canAccessOrg(req, db.webhooks[idx].organizationId)) {
    res.status(404).json({ error: 'Webhook not found' });
    return;
  }
  const [removed] = db.webhooks.splice(idx, 1);
  appendAudit(db, {
    organizationId: removed.organizationId,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'WEBHOOK_DELETED',
    entityType: 'webhook',
    entityId: removed.id,
    detail: `Removed webhook "${removed.name}".`,
  });
  saveDatabase(db);
  res.json({ ok: true });
});

app.put('/api/admin/retention/:id', requireAuth, requirePermission('admin:write'), (req: AuthedRequest, res) => {
  const schema = z.object({
    retentionDays: z.number().int().min(7).max(3650),
    disposalAction: z.enum(['anonymize', 'delete', 'archive']),
  });
  const parsed = schema.safeParse(req.body);
  const policy = db.retentionPolicies.find((r) => r.id === req.params.id);
  if (!parsed.success || !policy || !canAccessOrg(req, policy.organizationId)) {
    res.status(404).json({ error: 'Retention policy not found or invalid values' });
    return;
  }
  policy.retentionDays = parsed.data.retentionDays;
  policy.disposalAction = parsed.data.disposalAction;
  policy.updatedAt = new Date().toISOString();
  appendAudit(db, {
    organizationId: policy.organizationId,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'RETENTION_POLICY_UPDATED',
    entityType: 'retention_policy',
    entityId: policy.id,
    detail: `${policy.dataCategory}: ${policy.retentionDays}d (${policy.disposalAction}).`,
  });
  saveDatabase(db);
  res.json({ policy });
});

// =========================================================================
// PUBLIC API-KEY AUTHENTICATED EVENT INGESTION (/api/v1/events)
// =========================================================================
app.post('/api/v1/events', (req: Request, res: Response) => {
  const providedKey = String(req.headers['x-api-key'] || '').trim();
  if (!providedKey) {
    res.status(401).json({ error: 'Missing X-API-Key header' });
    return;
  }
  const hash = sha256Hex(providedKey);
  const keyRec = db.apiKeys.find((k) => k.keyHashSha256 === hash && !k.revoked);
  if (!keyRec || !keyRec.scopes.includes('events:write')) {
    res.status(403).json({ error: 'Invalid, revoked, or unscoped API key' });
    return;
  }
  if (!checkRateLimit(`apikey:${keyRec.id}`, keyRec.rateLimitPerMin)) {
    res.status(429).json({ error: 'Rate limit exceeded' });
    return;
  }
  const schema = z.object({
    userId: z.string(),
    eventType: z.enum(['session_active', 'campaign_view', 'campaign_entry', 'referral_click', 'survey_completed', 'profile_updated']),
    channel: z.enum(['organic', 'campaign', 'referral', 'paid', 'partner', 'direct']).default('direct'),
    geoId: z.string().default('city_lagos_ikeja'),
    properties: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).default({}),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid event payload' });
    return;
  }
  const evt = {
    id: `evt_api_${crypto.randomUUID().slice(0, 8)}`,
    organizationId: keyRec.organizationId,
    userId: parsed.data.userId,
    eventType: parsed.data.eventType,
    channel: parsed.data.channel,
    geoId: parsed.data.geoId,
    properties: parsed.data.properties,
    occurredAt: new Date().toISOString(),
  };
  db.events.push(evt);
  keyRec.usageCount += 1;
  keyRec.lastUsedAt = evt.occurredAt;
  saveDatabase(db);
  res.status(202).json({ accepted: true, eventId: evt.id });
});

// =========================================================================
// AD NETWORK BRIDGE — ZERO-PII AUDIENCE CONTEXT & AGE-CRITERIA INTELLIGENCE
// =========================================================================
function buildGeoLookupMap() {
  return new Map(getAllGeoEntities(db).map((g) => [g.id, g]));
}

function getMatchedSegmentIdsForUser(user: AudienceUser): string[] {
  const nowMs = Date.now();
  return db.segments
    .filter((s) => s.organizationId === user.organizationId)
    .filter((s) => {
      if (s.segmentType === 'static') {
        return Array.isArray(s.staticUserIds) && s.staticUserIds.includes(user.id);
      }
      return evaluateSegmentNode(user, s.conditionTree, nowMs);
    })
    .map((s) => s.id);
}

function authenticateApiKeyRequest(
  req: Request,
  res: Response,
  requiredScopes: readonly ('events:write' | 'audience:read' | 'segments:read' | 'campaigns:read' | 'ad_context:read')[]
) {
  const providedKey = String(req.headers['x-api-key'] || '').trim();
  if (!providedKey) {
    res.status(401).json({ error: 'Missing X-API-Key header' });
    return null;
  }
  const hash = sha256Hex(providedKey);
  const keyRec = db.apiKeys.find((k) => k.keyHashSha256 === hash && !k.revoked);
  if (!keyRec || !requiredScopes.some((scope) => keyRec.scopes.includes(scope))) {
    res.status(403).json({ error: 'Invalid, revoked, or unscoped API key' });
    return null;
  }
  if (!checkRateLimit(`apikey:${keyRec.id}`, keyRec.rateLimitPerMin)) {
    res.status(429).json({ error: 'Rate limit exceeded' });
    return null;
  }
  keyRec.usageCount += 1;
  keyRec.lastUsedAt = new Date().toISOString();
  return keyRec;
}

const adEligibilityCriteriaSchema = z.object({
  id: z.string().max(120).optional(),
  minAge: z.number().int().min(13).max(120).nullable().optional(),
  maxAge: z.number().int().min(13).max(120).nullable().optional(),
  ageBrackets: z.array(z.enum(AD_CONTEXT_AGE_BRACKETS)).max(7).nullable().optional(),
  requireAgeVerified: z.boolean().optional(),
  allowedCountries: z.array(z.string().trim().length(2)).max(250).nullable().optional(),
  excludedCountries: z.array(z.string().trim().length(2)).max(250).nullable().optional(),
  requiredInterests: z.array(z.string().trim().min(1).max(60)).max(30).nullable().optional(),
  requiredSegmentIds: z.array(z.string().trim().min(1).max(80)).max(30).nullable().optional(),
  minVerificationTier: z.number().int().min(0).max(5).nullable().optional(),
  requireMarketingConsent: z.boolean().optional(),
  maxRiskBucket: z.enum(['low', 'medium', 'high']).nullable().optional(),
});

// Public machine-readable contract endpoint so external ad networks stay synced
app.get('/api/v1/audience/schema', (req: Request, res: Response) => {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000').split(',')[0].trim();
  const baseUrl = (process.env['APP_URL'] || `${proto}://${host}`).replace(/\/+$/, '');
  res.json(getAudienceContextSchemaContract(baseUrl));
});

// Member-facing: mint their own short-lived zero-PII signed Audience Context Token
app.get('/api/member/ad-context-token', requireMemberAuth, (req: MemberAuthedRequest, res) => {
  const user = db.users.find((u) => u.id === req.memberId && u.accountStatus === 'active');
  if (!user) {
    res.status(404).json({ error: 'Member not found or inactive' });
    return;
  }
  const geoById = buildGeoLookupMap();
  const matchedSegmentIds = getMatchedSegmentIdsForUser(user);
  const claims = buildAudienceContext(user, { geoById, matchedSegmentIds });
  const signed = signAudienceContextToken(claims);
  res.json({
    token: signed.token,
    headerName: 'X-Audience-Token',
    expiresAt: signed.expiresAt,
    signingConfigured: signed.signingConfigured,
    claims,
  });
});

// Server-to-server: resolve zero-PII audience context & signed token by userId or truemoiSub
app.post('/api/v1/audience/context', (req: Request, res: Response) => {
  const keyRec = authenticateApiKeyRequest(req, res, ['ad_context:read', 'audience:read']);
  if (!keyRec) return;

  const schema = z.object({
    userId: z.string().trim().min(1).max(120).optional(),
    truemoiSub: z.string().trim().min(1).max(200).optional(),
    ttlSeconds: z.number().int().min(60).max(3600).optional(),
  }).refine((v) => Boolean(v.userId || v.truemoiSub), {
    message: 'Provide either userId or truemoiSub',
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid request' });
    return;
  }

  const user = db.users.find(
    (u) =>
      u.organizationId === keyRec.organizationId &&
      u.accountStatus === 'active' &&
      ((parsed.data.userId && u.id === parsed.data.userId) ||
        (parsed.data.truemoiSub && u.truemoiSub === parsed.data.truemoiSub))
  );
  if (!user) {
    saveDatabase(db);
    res.status(404).json({ error: 'Audience profile not found in organization' });
    return;
  }

  const geoById = buildGeoLookupMap();
  const matchedSegmentIds = getMatchedSegmentIdsForUser(user);
  const claims = buildAudienceContext(user, {
    geoById,
    matchedSegmentIds,
    ttlSeconds: parsed.data.ttlSeconds,
  });
  const signed = signAudienceContextToken(claims);
  saveDatabase(db);
  res.json({
    token: signed.token,
    expiresAt: signed.expiresAt,
    signingConfigured: signed.signingConfigured,
    claims,
  });
});

// Server-to-server: verify an incoming axc1.* audience token signature & expiry
app.post('/api/v1/audience/context/verify', (req: Request, res: Response) => {
  const keyRec = authenticateApiKeyRequest(req, res, ['ad_context:read', 'audience:read']);
  if (!keyRec) return;

  const schema = z.object({ token: z.string().min(10).max(8192) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'token is required' });
    return;
  }

  const result = verifyAudienceContextToken(parsed.data.token);
  saveDatabase(db);
  if (!result.valid) {
    res.status(401).json({ valid: false, reason: result.reason });
    return;
  }
  res.json({ valid: true, claims: result.claims });
});

// Server-to-server: evaluate advertiser age/geo/consent criteria for one or many ad candidates
app.post('/api/v1/audience/evaluate-ad', (req: Request, res: Response) => {
  const keyRec = authenticateApiKeyRequest(req, res, ['ad_context:read', 'audience:read']);
  if (!keyRec) return;

  const schema = z.object({
    audienceToken: z.string().max(8192).optional(),
    userId: z.string().trim().max(120).optional(),
    truemoiSub: z.string().trim().max(200).optional(),
    ads: z.array(adEligibilityCriteriaSchema).min(1).max(100),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid evaluation payload' });
    return;
  }

  let claims = null;
  let tokenWarning: string | null = null;
  if (parsed.data.audienceToken) {
    const verified = verifyAudienceContextToken(parsed.data.audienceToken);
    if (verified.valid) {
      claims = verified.claims;
    } else {
      tokenWarning = verified.reason;
    }
  } else if (parsed.data.userId || parsed.data.truemoiSub) {
    const user = db.users.find(
      (u) =>
        u.organizationId === keyRec.organizationId &&
        u.accountStatus === 'active' &&
        ((parsed.data.userId && u.id === parsed.data.userId) ||
          (parsed.data.truemoiSub && u.truemoiSub === parsed.data.truemoiSub))
    );
    if (user) {
      claims = buildAudienceContext(user, {
        geoById: buildGeoLookupMap(),
        matchedSegmentIds: getMatchedSegmentIdsForUser(user),
      });
    }
  }

  const decisions = parsed.data.ads.map((ad) =>
    evaluateAdEligibility(claims, ad as AdEligibilityCriteria)
  );
  const eligibleIds = decisions
    .filter((d) => d.eligible && d.id)
    .sort((a, b) => b.relevanceScore - a.relevanceScore)
    .map((d) => d.id as string);

  saveDatabase(db);
  res.json({
    hasVerifiedContext: Boolean(claims),
    tokenWarning,
    ageBracket: claims?.ageBracket ?? 'unknown',
    ageAssurance: claims?.ageAssurance ?? 'unverified',
    consentMode: claims?.consentMode ?? 'contextual_only',
    eligibleIds,
    decisions,
  });
});

// Server-to-server: k-anonymous age-band reach estimate for advertisers planning ads
app.post('/api/v1/audience/age-reach', (req: Request, res: Response) => {
  const keyRec = authenticateApiKeyRequest(req, res, ['ad_context:read', 'audience:read', 'segments:read']);
  if (!keyRec) return;

  const parsed = adEligibilityCriteriaSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid criteria' });
    return;
  }

  const orgUsers = db.users.filter((u) => u.organizationId === keyRec.organizationId);
  const minCohort = getCohortMinSize(keyRec.organizationId);
  const result = estimateAgeCohortReach(orgUsers, parsed.data as AdEligibilityCriteria, minCohort, {
    geoById: buildGeoLookupMap(),
    segmentMatcher: getMatchedSegmentIdsForUser,
  });
  saveDatabase(db);
  res.json(result);
});

// Server-to-server: close the feedback loop from Ad/Watch network back into audience intelligence
app.post('/api/v1/ad-events/ingest', (req: Request, res: Response) => {
  const keyRec = authenticateApiKeyRequest(req, res, ['events:write']);
  if (!keyRec) return;

  const schema = z.object({
    eventType: z.enum(['ad_impression', 'ad_click', 'watch_complete', 'ad_conversion']),
    userId: z.string().trim().max(120).optional(),
    truemoiSub: z.string().trim().max(200).optional(),
    creativeId: z.string().trim().min(1).max(120),
    placementId: z.string().trim().max(120).optional(),
    country: z.string().trim().max(4).optional(),
    ageBracket: z.enum(AD_CONTEXT_AGE_BRACKETS).optional(),
    ageAssurance: z.enum(['truemoi_verified', 'self_reported', 'unverified']).optional(),
    revenueMinor: z.number().int().min(0).max(100_000_000).optional(),
    currency: z.string().trim().max(6).optional(),
    occurredAt: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid ad event payload' });
    return;
  }

  const matchedUser = db.users.find(
    (u) =>
      u.organizationId === keyRec.organizationId &&
      ((parsed.data.userId && u.id === parsed.data.userId) ||
        (parsed.data.truemoiSub && u.truemoiSub === parsed.data.truemoiSub))
  );
  const mappedEventType =
    parsed.data.eventType === 'ad_impression'
      ? 'campaign_view'
      : parsed.data.eventType === 'watch_complete'
        ? 'session_active'
        : 'campaign_entry';

  const occurredAt = parsed.data.occurredAt || new Date().toISOString();
  const evt = {
    id: `evt_ad_${crypto.randomUUID().slice(0, 8)}`,
    organizationId: keyRec.organizationId,
    userId: matchedUser?.id || parsed.data.userId || 'network_anon',
    eventType: mappedEventType as 'campaign_view' | 'session_active' | 'campaign_entry',
    channel: 'partner' as const,
    geoId: matchedUser?.cityId || parsed.data.country || 'unknown',
    properties: {
      networkEventType: parsed.data.eventType,
      creativeId: parsed.data.creativeId,
      placementId: parsed.data.placementId || '',
      ageBracket: parsed.data.ageBracket || 'unknown',
      ageAssurance: parsed.data.ageAssurance || 'unverified',
      revenueMinor: parsed.data.revenueMinor ?? 0,
      currency: (parsed.data.currency || 'USD').toUpperCase(),
    },
    occurredAt,
  };
  db.events.push(evt);
  if (matchedUser) {
    matchedUser.lastActiveAt = occurredAt;
    if (parsed.data.eventType === 'watch_complete' || parsed.data.eventType === 'ad_click') {
      matchedUser.engagementScore = Math.min(100, (matchedUser.engagementScore || 0) + 1);
      matchedUser.engagementFrequency = (matchedUser.engagementFrequency || 0) + 1;
    }
  }
  saveDatabase(db);
  res.status(202).json({ accepted: true, eventId: evt.id, matchedMember: Boolean(matchedUser) });
});

// =========================================================================
// WHITELABEL BRANDING CONFIGURATION (Auto-Bootstrapped & Admin-Managed)
// =========================================================================
function isSafeBrandUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const whitelabelHex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a 6-digit hex color (e.g. #111827)');
const whitelabelUrl = z.string().max(300).refine(isSafeBrandUrl, 'URL must start with https://, http://, or /');

const whitelabelUpdateSchema = z.object({
  brandName: z.string().min(2).max(60),
  tagline: z.string().min(2).max(120),
  logoUrl: whitelabelUrl.default(''),
  faviconUrl: whitelabelUrl.default(''),
  supportEmail: z.string().email().or(z.literal('')).default(''),
  legalCompanyName: z.string().min(2).max(100),
  footerText: z.string().max(220).default(''),
  termsUrl: whitelabelUrl.default(''),
  privacyUrl: whitelabelUrl.default(''),
  themePreset: z.enum(['obsidian-gold', 'editorial-slate', 'emerald-vault', 'royal-cobalt']),
  fontFamily: z.enum(['lato', 'plus-jakarta', 'manrope']).default('lato'),
  primaryColor: whitelabelHex,
  accentColor: whitelabelHex,
  brandGradientFrom: whitelabelHex.default('#D97706'),
  brandGradientTo: whitelabelHex.default('#1E3A8A'),
  brandGradientDirection: z.enum(['diagonal', 'horizontal', 'radial']).default('diagonal'),
  brandShadowStrength: z.number().int().min(0).max(100).default(65),
  defaultTheme: z.enum(['light', 'dark']),
  currencyCode: z.enum(['USD', 'EUR', 'GBP', 'NGN', 'KES', 'GHS']),
  heroEyebrow: z.string().min(2).max(60),
  heroHeadline: z.string().min(4).max(140),
  heroSubheadline: z.string().max(260),
  heroCtaLabel: z.string().min(2).max(40),
  featuredBannerEnabled: z.boolean(),
  featuredBannerText: z.string().max(160),
  featuredBannerCta: z.string().max(40),
  showPrizePools: z.boolean(),
  showEntryCounts: z.boolean(),
  showTruemoiBadge: z.boolean(),
  enableReferrals: z.boolean(),
  requireOnboardingAfterOAuth: z.boolean(),
  showHowItWorks: z.boolean().default(true),
  showRecentWinners: z.boolean().default(true),
  showTrustSection: z.boolean().default(true),
  showFaqSection: z.boolean().default(true),
  showLocationDiscovery: z.boolean().default(true),
  showFeaturedCarousel: z.boolean().default(true),
  showHotPoolsCarousel: z.boolean().default(true),
  showWinnersCarousel: z.boolean().default(true),
  carouselAutoplaySeconds: z.number().int().min(0).max(12).default(6),
  featuredCampaignIds: z.array(z.string().min(1).max(80)).max(12).default([]),
  hotCampaignIds: z.array(z.string().min(1).max(80)).max(12).default([]),
  freeParticipationDisclosure: z.string().max(280).default(''),
  faqItems: z
    .array(
      z.object({
        id: z.string().min(1).max(60),
        question: z.string().min(3).max(160),
        answer: z.string().min(3).max(600),
      })
    )
    .max(12)
    .default([]),
  socialLinks: z.object({
    website: whitelabelUrl.default(''),
    twitter: whitelabelUrl.default(''),
    instagram: whitelabelUrl.default(''),
  }),
});

app.get('/api/public/branding', (_req, res) => {
  res.json({ whitelabel: db.whitelabel });
});

app.get('/api/admin/whitelabel', requireAuth, requirePermission('admin:read'), (_req, res) => {
  res.json({ whitelabel: db.whitelabel });
});

app.put('/api/admin/whitelabel', requireAuth, requirePermission('admin:write'), (req: AuthedRequest, res) => {
  const parsed = whitelabelUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid branding configuration' });
    return;
  }
  db.whitelabel = {
    ...parsed.data,
    brandName: parsed.data.brandName.trim(),
    tagline: parsed.data.tagline.trim(),
    legalCompanyName: parsed.data.legalCompanyName.trim(),
    updatedAt: new Date().toISOString(),
  };
  appendAudit(db, {
    organizationId: req.adminUser?.organizationId || null,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'WHITELABEL_UPDATED',
    entityType: 'whitelabel',
    entityId: 'global',
    detail: `Updated platform whitelabel branding to "${db.whitelabel.brandName}" (${db.whitelabel.themePreset}).`,
  });
  saveDatabase(db);
  res.json({ whitelabel: db.whitelabel });
});

app.post('/api/admin/whitelabel/reset', requireAuth, requirePermission('admin:write'), (req: AuthedRequest, res) => {
  db.whitelabel = buildDefaultWhitelabel();
  appendAudit(db, {
    organizationId: req.adminUser?.organizationId || null,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'WHITELABEL_RESET',
    entityType: 'whitelabel',
    entityId: 'global',
    detail: 'Reset whitelabel branding to startup defaults.',
  });
  saveDatabase(db);
  res.json({ whitelabel: db.whitelabel });
});

// =========================================================================
// PUBLIC GIVEAWAYS & OFFERS CATALOG (Zero PII exposed)
// =========================================================================
app.get('/api/public/campaigns', (_req, res) => {
  const nowMs = Date.now();
  const activeOrScheduled = db.campaigns.filter((c) => c.status === 'active' || c.status === 'scheduled');
  const entryCounts = new Map<string, number>();
  for (const c of activeOrScheduled) {
    entryCounts.set(c.id, db.entries.filter((e) => e.campaignId === c.id).length);
  }
  const sortedCounts = Array.from(entryCounts.values()).sort((a, b) => b - a);
  const trendingThreshold = sortedCounts.length >= 3 ? sortedCounts[Math.min(2, sortedCounts.length - 1)] : 1;

  const list = activeOrScheduled.map((c) => {
    const entryCount = entryCounts.get(c.id) || 0;
    const msLeft = new Date(c.endsAt).getTime() - nowMs;
    const msSinceStart = nowMs - new Date(c.startsAt).getTime();
    const rewardTypes = new Set(c.rewards.map((r) => String(r.rewardType || '').toLowerCase()));
    const allowedGeoIds = c.eligibility.allowedGeoIds || [];
    return {
      id: c.id,
      slug: c.slug,
      name: c.name,
      description: c.description,
      category: c.category,
      status: c.status,
      accentColor: c.accentColor,
      startsAt: c.startsAt,
      endsAt: c.endsAt,
      maxEntries: c.maxEntries,
      entryCount,
      spotsRemaining: Math.max(0, Math.max(1, c.maxEntries || 1) - entryCount),
      fillPct: Number(Math.min(100, (entryCount / Math.max(1, c.maxEntries || 1)) * 100).toFixed(1)),
      closeOnMaxEntries: c.closeOnMaxEntries !== false,
      closedReason: c.closedReason || null,
      drawPolicySummary: buildDrawPolicyPublicSummary(c),
      hasDrawProof: (db.drawRuns || []).some((d) => d.campaignId === c.id),
      isEndingSoon: c.status === 'active' && msLeft > 0 && msLeft <= 14 * 86_400_000,
      isNew: msSinceStart >= 0 && msSinceStart <= 21 * 86_400_000,
      isTrending: entryCount >= trendingThreshold && entryCount > 0,
      hasCashReward: rewardTypes.has('cash') || rewardTypes.has('voucher') || rewardTypes.has('airtime'),
      hasPhysicalReward: rewardTypes.has('gadget') || rewardTypes.has('merch') || rewardTypes.has('physical') || rewardTypes.has('hardware'),
      rewards: c.rewards.map((r) => ({
        tier: r.tier,
        rewardType: r.rewardType,
        title: r.title,
        unitValueUsd: r.unitValueUsd,
        quantity: r.quantity,
      })),
      totalPrizeValueUsd: c.rewards.reduce((s, r) => s + r.unitValueUsd * r.quantity, 0),
      payoutRail: c.payoutRail || 'none',
      payoutCurrency: c.payoutCurrency || null,
      payoutNetwork: c.payoutNetwork || null,
      poolFundingStatus: c.poolFundingStatus || (c.payoutRail && c.payoutRail !== 'none' ? 'unfunded' : 'not_required'),
      poolFundedAmount: c.poolFundedAmount ?? 0,
      poolRemainingAmount: c.poolRemainingAmount ?? 0,
      poolFundingCurrency: c.poolFundingCurrency || c.payoutCurrency || null,
      autoSettleOnEnd: Boolean(c.autoSettleOnEnd),
      sponsorName: c.sponsorName || null,
      eligibilitySummary: {
        minAge: c.eligibility.minAge,
        maxAge: c.eligibility.maxAge,
        requireVerification: c.eligibility.requireVerification,
        allowedGeoIds,
        allowedCountries: allowedGeoIds.map((id) => getGeoEntityById(id, db)?.name || id),
        isGlobal: allowedGeoIds.length === 0,
      },
    };
  });
  res.json({ campaigns: list });
});

app.get('/api/public/winners', (_req, res) => {
  if (db.whitelabel && db.whitelabel.showRecentWinners === false) {
    res.json({ winners: [] });
    return;
  }
  const verifiedWinners = db.winners
    .filter((w) => w.claimStatus === 'verified' || w.claimStatus === 'fulfilled')
    .sort((a, b) => new Date(b.selectedAt).getTime() - new Date(a.selectedAt).getTime())
    .slice(0, 24)
    .map((w) => {
      const user = db.users.find((u) => u.id === w.userId);
      const campaign = db.campaigns.find((c) => c.id === w.campaignId);
      const rewardDef = campaign?.rewards.find((r) => r.title === w.rewardTitle);
      // Privacy-safe public attribution: first name + last initial + broad region only (zero PII)
      const first = (user?.firstName || 'Member').trim();
      const lastInitial = user?.lastName?.trim() ? `${user.lastName.trim()[0].toUpperCase()}.` : '';
      const region =
        getGeoEntityById(user?.cityId || '', db)?.name ||
        getGeoEntityById(user?.countryId || '', db)?.name ||
        'Verified Region';
      return {
        id: w.id,
        displayName: lastInitial ? `${first} ${lastInitial}` : first,
        region,
        campaignTitle: campaign?.name || 'Completed Drop',
        campaignSlug: campaign?.slug || '',
        campaignCategory: campaign?.category || 'Giveaway',
        rewardTitle: w.rewardTitle,
        rewardType: rewardDef?.rewardType || 'Reward',
        rewardValueUsd: rewardDef?.unitValueUsd ?? null,
        claimStatus: w.claimStatus,
        selectedAt: w.selectedAt,
      };
    });
  res.json({ winners: verifiedWinners });
});

app.get('/api/public/onboarding-options', (_req, res) => {
  const all = getAllGeoEntities(db);
  res.json({
    countries: all.filter((g) => g.level === 'country').map((g) => ({ id: g.id, name: g.name, isoAlpha2: g.isoAlpha2 })),
    admin1: all.filter((g) => g.level === 'admin1').map((g) => ({ id: g.id, parentId: g.parentId, name: g.name, label: g.localLevelLabel })),
    cities: all.filter((g) => g.level === 'city').map((g) => ({ id: g.id, parentId: g.parentId, name: g.name, label: g.localLevelLabel })),
    localities: all.filter((g) => g.level === 'locality').map((g) => ({ id: g.id, parentId: g.parentId, name: g.name, label: g.localLevelLabel })),
    interests: INTEREST_TAXONOMY,
  });
});

// =========================================================================
// MEMBER ACCOUNT SUITE (Self-Service Onboarding, Profile, Consent, DSAR)
// =========================================================================
const memberRegisterSchema = z.object({
  fullName: z.string().min(2).max(100),
  displayName: z.string().max(60).optional(),
  email: z.string().email(),
  phone: z.string().min(6).max(30).optional().default(''),
  password: z.string().min(8).max(128),
  countryId: z.string().default('ctry_ng'),
  admin1Id: z.string().optional().default(''),
  cityId: z.string().optional().default(''),
  localityId: z.string().optional().default(''),
  age: z.number().int().min(13).max(110).default(25),
  genderVoluntary: z.enum(['Female', 'Male', 'Non-binary', 'Prefer not to say']).default('Prefer not to say'),
  bio: z.string().max(400).optional().default(''),
  occupation: z.string().max(80).optional().default(''),
  interests: z.array(z.string()).max(12).default([]),
  goals: z.array(z.string()).max(6).default([]),
  preferredChannel: z.enum(['email', 'sms', 'whatsapp', 'push']).default('email'),
  referralCode: z.string().max(40).optional().default(''),
  marketingConsent: z.boolean().default(false),
  analyticsConsent: z.boolean().default(true),
});

app.post('/api/member/register', (req, res) => {
  const ip = req.ip || 'local';
  if (!checkRateLimit(`member_reg:${ip}`, 20)) {
    res.status(429).json({ error: 'Too many account requests. Please try again shortly.' });
    return;
  }
  const parsed = memberRegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration details' });
    return;
  }
  const d = parsed.data;
  const email = d.email.trim().toLowerCase();
  if (db.users.some((u) => u.email.toLowerCase() === email && u.accountStatus !== 'deleted')) {
    res.status(409).json({ error: 'An account with this email already exists. Please sign in instead.' });
    return;
  }
  const org = db.organizations[0];
  const ws = db.workspaces.find((w) => w.organizationId === org.id) || db.workspaces[0];
  const parts = d.fullName.trim().split(/\s+/);
  const firstName = parts[0] || d.fullName.trim();
  const lastName = parts.slice(1).join(' ') || '';
  const { salt, hash } = hashPassword(d.password);
  const now = new Date().toISOString();
  const newUserId = `usr_${crypto.randomUUID().slice(0, 8)}`;
  const ownedCode = `AXG-${firstName.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 4) || 'USER'}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  const lineage = resolveGeoLineage(
    {
      countryId: d.countryId,
      admin1Id: d.admin1Id || undefined,
      cityId: d.cityId || undefined,
      localityId: d.localityId || undefined,
    },
    db
  );
  if (!lineage.ok) {
    res.status(400).json({ error: lineage.error });
    return;
  }

  const user: AudienceUser = {
    id: newUserId,
    organizationId: org.id,
    workspaceId: ws.id,
    firstName,
    lastName,
    displayName: d.displayName?.trim() || firstName,
    email,
    phone: d.phone.trim(),
    verificationStatus: 'unverified',
    accountStatus: 'active',
    registeredAt: now,
    lastActiveAt: now,
    countryId: lineage.countryId,
    admin1Id: lineage.admin1Id,
    cityId: lineage.cityId,
    localityId: lineage.localityId,
    locationVerification: 'self_reported',
    locationConfidence: 0.65,
    age: d.age,
    ageBracket: ageToBracket(d.age),
    genderVoluntary: d.genderVoluntary,
    registrationSource: d.referralCode ? 'referral' : 'organic',
    referralCodeUsed: d.referralCode.trim() || null,
    referralCodeOwned: ownedCode,
    preferredChannel: d.preferredChannel,
    interests: d.interests,
    goals: d.goals,
    bio: d.bio.trim(),
    occupation: d.occupation.trim(),
    engagementFrequency: 1,
    acquisitionCostUsd: 0,
    verificationScore: 15,
    engagementScore: 40,
    referralContribution: 0,
    riskScore: 0,
    marketingConsent: d.marketingConsent,
    analyticsConsent: d.analyticsConsent,
    previousCampaignIds: [],
    provenanceSource: 'Self-Service Member Portal',
    passwordSalt: salt,
    passwordHash: hash,
    onboardingCompletedAt: now,
    profileHistory: [{ at: now, field: 'account', note: 'Created account via member onboarding wizard' }],
  };

  // Evaluate fraud signals transparently (never silently locks out legitimate users)
  const fraud = evaluateFraudForUser(db, user, db.fraudRules);
  user.riskScore = fraud.riskScore;
  if (fraud.signals.length > 0) {
    for (const s of fraud.signals) {
      db.fraudSignals.push({
        id: `sig_${crypto.randomUUID().slice(0, 8)}`,
        organizationId: org.id,
        userId: user.id,
        signalType: s.signalType,
        severity: s.severity,
        riskPoints: s.riskPoints,
        summary: s.summary,
        evidence: { source: 'member_portal_register' },
        detectedAt: now,
      });
    }
  }

  db.users.unshift(user);
  db.referralCodes.push({
    code: ownedCode,
    organizationId: org.id,
    userId: user.id,
    campaignId: null,
    createdAt: now,
  });

  if (d.referralCode.trim()) {
    const codeRec = db.referralCodes.find((rc) => rc.code.toUpperCase() === d.referralCode.trim().toUpperCase());
    if (codeRec) {
      db.referralEvents.push({
        id: `ref_evt_${crypto.randomUUID().slice(0, 8)}`,
        organizationId: org.id,
        referralCode: codeRec.code,
        referrerUserId: codeRec.userId,
        referredUserId: user.id,
        stage: 'completed',
        occurredAt: now,
      });
      const referrer = db.users.find((u) => u.id === codeRec.userId);
      if (referrer) referrer.referralContribution += 1;
    }
  }

  db.consents.push(
    {
      id: `con_${crypto.randomUUID().slice(0, 8)}`,
      organizationId: org.id,
      userId: user.id,
      purpose: 'marketing',
      granted: d.marketingConsent,
      legalBasis: 'Explicit consent (onboarding)',
      sourceChannel: 'member_portal',
      recordedAt: now,
    },
    {
      id: `con_${crypto.randomUUID().slice(0, 8)}`,
      organizationId: org.id,
      userId: user.id,
      purpose: 'analytics',
      granted: d.analyticsConsent,
      legalBasis: 'Consent / preference toggle',
      sourceChannel: 'member_portal',
      recordedAt: now,
    }
  );
  db.events.push({
    id: `evt_${crypto.randomUUID().slice(0, 8)}`,
    organizationId: org.id,
    userId: user.id,
    eventType: 'registration',
    channel: user.registrationSource,
    geoId: user.cityId,
    properties: { method: 'self_service_wizard' },
    occurredAt: now,
  });
  saveDatabase(db);

  const token = signMemberToken(user);
  res.status(201).json({ token, ...getMemberBundle(user) });
});

app.post('/api/member/login', (req, res) => {
  const ip = req.ip || 'local';
  if (!checkRateLimit(`member_login:${ip}`, 30)) {
    res.status(429).json({ error: 'Too many sign-in attempts. Please retry shortly.' });
    return;
  }
  const parsed = z.object({ email: z.string().email(), password: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid email and password are required.' });
    return;
  }
  const email = parsed.data.email.trim().toLowerCase();
  const user = db.users.find((u) => u.email.toLowerCase() === email && u.accountStatus !== 'deleted');
  if (!user || !user.passwordHash || !user.passwordSalt || !verifyPassword(parsed.data.password, user.passwordSalt, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password. If you signed up with Truemoi Identity, use the Truemoi button.' });
    return;
  }
  if (user.accountStatus === 'suspended') {
    res.status(403).json({ error: 'This account is currently suspended pending trust review.' });
    return;
  }
  user.lastActiveAt = new Date().toISOString();
  saveDatabase(db);
  const token = signMemberToken(user);
  res.json({ token, ...getMemberBundle(user) });
});

app.get('/api/member/me', requireMemberAuth, (req: MemberAuthedRequest, res) => {
  const user = db.users.find((u) => u.id === req.memberId);
  if (!user) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }
  res.json(getMemberBundle(user));
});

app.patch('/api/member/profile', requireMemberAuth, (req: MemberAuthedRequest, res) => {
  const user = db.users.find((u) => u.id === req.memberId);
  if (!user) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }
  const schema = z.object({
    displayName: z.string().min(1).max(60).optional(),
    phone: z.string().max(30).optional(),
    bio: z.string().max(400).optional(),
    occupation: z.string().max(80).optional(),
    countryId: z.string().optional(),
    admin1Id: z.string().optional(),
    cityId: z.string().optional(),
    localityId: z.string().optional().nullable(),
    genderVoluntary: z.enum(['Female', 'Male', 'Non-binary', 'Prefer not to say']).optional(),
    preferredChannel: z.enum(['email', 'sms', 'whatsapp', 'push']).optional(),
    interests: z.array(z.string()).max(12).optional(),
    goals: z.array(z.string()).max(6).optional(),
    age: z.number().int().min(13).max(110).optional(),
    marketingConsent: z.boolean().optional(),
    analyticsConsent: z.boolean().optional(),
    referralCode: z.string().max(40).optional(),
    completeOnboarding: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile update' });
    return;
  }
  const d = parsed.data;
  const now = new Date().toISOString();
  if (d.displayName !== undefined) user.displayName = d.displayName.trim();
  if (d.phone !== undefined) user.phone = d.phone.trim();
  if (d.bio !== undefined) user.bio = d.bio.trim();
  if (d.occupation !== undefined) user.occupation = d.occupation.trim();
  if (d.countryId || d.admin1Id || d.cityId || d.localityId !== undefined) {
    const nextCountry = d.countryId || user.countryId;
    const lineage = resolveGeoLineage(
      {
        countryId: nextCountry,
        admin1Id: d.admin1Id || (nextCountry === user.countryId ? user.admin1Id : undefined),
        cityId: d.cityId || (d.admin1Id ? undefined : nextCountry === user.countryId ? user.cityId : undefined),
        localityId: d.localityId !== undefined ? d.localityId || undefined : d.cityId ? undefined : user.localityId,
      },
      db
    );
    if (!lineage.ok) {
      res.status(400).json({ error: lineage.error });
      return;
    }
    if (lineage.countryId !== user.countryId && user.locationVerification === 'carrier_verified') {
      user.locationVerification = 'self_reported';
      user.locationConfidence = 0.6;
      user.profileHistory.push({
        at: now,
        field: 'location',
        note: 'Country changed from Truemoi-verified region; downgraded to self-reported',
      });
    }
    user.countryId = lineage.countryId;
    user.admin1Id = lineage.admin1Id;
    user.cityId = lineage.cityId;
    user.localityId = lineage.localityId;
  }
  if (d.age !== undefined) {
    user.age = d.age;
    user.ageBracket = ageToBracket(d.age);
  }
  if (d.genderVoluntary) user.genderVoluntary = d.genderVoluntary;
  if (d.preferredChannel) user.preferredChannel = d.preferredChannel;
  if (d.interests) user.interests = d.interests;
  if (d.goals) user.goals = d.goals;
  if (typeof d.marketingConsent === 'boolean') {
    user.marketingConsent = d.marketingConsent;
    db.consents.push({
      id: `con_${crypto.randomUUID().slice(0, 8)}`,
      organizationId: user.organizationId,
      userId: user.id,
      purpose: 'marketing',
      granted: d.marketingConsent,
      legalBasis: 'Explicit consent (onboarding)',
      sourceChannel: 'member_portal',
      recordedAt: now,
      withdrawnAt: d.marketingConsent ? null : now,
    });
  }
  if (typeof d.analyticsConsent === 'boolean') {
    user.analyticsConsent = d.analyticsConsent;
  }
  if (d.referralCode?.trim() && !user.referralCodeUsed) {
    const codeRec = db.referralCodes.find((rc) => rc.code.toUpperCase() === d.referralCode!.trim().toUpperCase());
    if (codeRec && codeRec.userId !== user.id) {
      user.referralCodeUsed = codeRec.code;
      db.referralEvents.push({
        id: `ref_evt_${crypto.randomUUID().slice(0, 8)}`,
        organizationId: user.organizationId,
        referralCode: codeRec.code,
        referrerUserId: codeRec.userId,
        referredUserId: user.id,
        stage: 'completed',
        occurredAt: now,
      });
      const referrer = db.users.find((u) => u.id === codeRec.userId);
      if (referrer) referrer.referralContribution += 1;
    }
  }
  if (d.completeOnboarding && !user.onboardingCompletedAt) {
    user.onboardingCompletedAt = now;
    user.profileHistory.push({ at: now, field: 'onboarding', note: 'Completed full member onboarding profile' });
  } else {
    user.profileHistory.push({ at: now, field: 'profile', note: 'Updated personal profile preferences' });
  }
  user.lastActiveAt = now;
  saveDatabase(db);
  res.json(getMemberBundle(user));
});

app.post('/api/member/password', requireMemberAuth, (req: MemberAuthedRequest, res) => {
  const user = db.users.find((u) => u.id === req.memberId);
  if (!user) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }
  const schema = z.object({ currentPassword: z.string().optional(), newPassword: z.string().min(8).max(128) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'New password must be at least 8 characters.' });
    return;
  }
  if (user.passwordHash && user.passwordSalt) {
    if (!parsed.data.currentPassword || !verifyPassword(parsed.data.currentPassword, user.passwordSalt, user.passwordHash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
  }
  const { salt, hash } = hashPassword(parsed.data.newPassword);
  user.passwordSalt = salt;
  user.passwordHash = hash;
  user.profileHistory.push({ at: new Date().toISOString(), field: 'security', note: 'Updated account password' });
  saveDatabase(db);
  res.json({ ok: true });
});

app.patch('/api/member/consent', requireMemberAuth, (req: MemberAuthedRequest, res) => {
  const user = db.users.find((u) => u.id === req.memberId);
  if (!user) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }
  const parsed = z.object({
    marketingConsent: z.boolean().optional(),
    analyticsConsent: z.boolean().optional(),
  }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid consent update' });
    return;
  }
  const now = new Date().toISOString();
  if (typeof parsed.data.marketingConsent === 'boolean') {
    user.marketingConsent = parsed.data.marketingConsent;
    db.consents.push({
      id: `con_${crypto.randomUUID().slice(0, 8)}`,
      organizationId: user.organizationId,
      userId: user.id,
      purpose: 'marketing',
      granted: parsed.data.marketingConsent,
      legalBasis: 'Self-service preference',
      sourceChannel: 'member_portal',
      recordedAt: now,
      withdrawnAt: parsed.data.marketingConsent ? null : now,
    });
  }
  if (typeof parsed.data.analyticsConsent === 'boolean') {
    user.analyticsConsent = parsed.data.analyticsConsent;
    db.consents.push({
      id: `con_${crypto.randomUUID().slice(0, 8)}`,
      organizationId: user.organizationId,
      userId: user.id,
      purpose: 'analytics',
      granted: parsed.data.analyticsConsent,
      legalBasis: 'Self-service preference',
      sourceChannel: 'member_portal',
      recordedAt: now,
      withdrawnAt: parsed.data.analyticsConsent ? null : now,
    });
  }
  saveDatabase(db);
  res.json(getMemberBundle(user));
});

app.get('/api/member/export', requireMemberAuth, (req: MemberAuthedRequest, res) => {
  const user = db.users.find((u) => u.id === req.memberId);
  if (!user) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }
  res.setHeader('Content-Disposition', `attachment; filename="argxi-my-data-${user.id}.json"`);
  res.json({
    exportedAt: new Date().toISOString(),
    ...getMemberBundle(user),
  });
});

app.delete('/api/member/account', requireMemberAuth, (req: MemberAuthedRequest, res) => {
  const user = db.users.find((u) => u.id === req.memberId);
  if (!user) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }
  user.accountStatus = 'deleted';
  user.firstName = 'Deleted';
  user.lastName = 'Member';
  user.displayName = 'Deleted Member';
  user.email = `deleted+${user.id}@redacted.local`;
  user.phone = '';
  user.bio = '';
  user.marketingConsent = false;
  user.analyticsConsent = false;
  delete user.passwordHash;
  delete user.passwordSalt;
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) revokeToken(header.slice(7).trim());
  const sid = req.cookies?.[TRUEMOI_SESSION_COOKIE] as string | undefined;
  deleteTruemoiSession(sid);
  res.clearCookie(TRUEMOI_SESSION_COOKIE, BASE_OAUTH_COOKIE);
  saveDatabase(db);
  res.json({ ok: true });
});

app.post('/api/member/campaigns/:slug/enter', requireMemberAuth, (req: MemberAuthedRequest, res) => {
  const user = db.users.find((u) => u.id === req.memberId);
  const campaign = db.campaigns.find((c) => c.slug === req.params.slug);
  if (!user || !campaign) {
    res.status(404).json({ error: 'Campaign or account not found' });
    return;
  }
  if (campaign.status !== 'active') {
    res.status(400).json({ error: 'This giveaway is not currently accepting entries.' });
    return;
  }
  const existingEntryCount = db.entries.filter((e) => e.campaignId === campaign.id).length;
  if (campaign.closeOnMaxEntries !== false && campaign.maxEntries > 0 && existingEntryCount >= campaign.maxEntries) {
    campaign.status = 'ended';
    campaign.closedReason = 'capacity_reached';
    saveDatabase(db);
    res.status(409).json({
      error: `This pool has reached its ${campaign.maxEntries}-participant capacity and is now closed.`,
      code: 'POOL_CAPACITY_REACHED',
    });
    return;
  }
  if (
    (campaign.payoutRail === 'fiat' || campaign.payoutRail === 'crypto') &&
    campaign.poolFundingStatus &&
    campaign.poolFundingStatus !== 'funded' &&
    campaign.poolFundingStatus !== 'not_required'
  ) {
    res.status(409).json({
      error: 'This prize pool is awaiting funding before entries open.',
      code: 'POOL_NOT_FUNDED',
    });
    return;
  }
  if (db.entries.some((e) => e.campaignId === campaign.id && e.userId === user.id)) {
    res.status(409).json({ error: 'You have already entered this campaign.' });
    return;
  }
  // Enforce pre-entry payout destination (bank account or crypto wallet) BEFORE joining
  if (campaign.payoutRail === 'fiat' || campaign.payoutRail === 'crypto') {
    const payoutCheck = hasMatchingPayoutAccount(user.payoutAccount, campaign.payoutRail, campaign.payoutNetwork);
    if (!payoutCheck.ok) {
      res.status(400).json({
        error: payoutCheck.reason,
        code: 'PAYOUT_DESTINATION_REQUIRED',
        requiredRail: campaign.payoutRail,
        requiredCurrency: campaign.payoutCurrency || (campaign.payoutRail === 'crypto' ? 'USDT' : 'USD'),
        requiredNetwork: campaign.payoutNetwork || undefined,
      });
      return;
    }
  }
  const check = checkCampaignEligibility(campaign, {
    age: user.age,
    countryId: user.countryId,
    admin1Id: user.admin1Id,
    cityId: user.cityId,
    localityId: user.localityId,
    verificationStatus: user.verificationStatus,
    truemoiVerificationStatus: user.truemoiVerificationStatus,
    marketingConsent: user.marketingConsent,
    guardianConsent: user.guardianConsent,
    previousCampaignIds: user.previousCampaignIds,
  });
  if (!check.eligible) {
    const needsVerify =
      campaign.eligibility.requireVerification &&
      (user.verificationStatus === 'unverified' || user.truemoiVerificationStatus === 'failed');
    res.status(403).json({
      error: check.reasons.join(' '),
      code: needsVerify ? 'VERIFICATION_REQUIRED' : 'INELIGIBLE',
      reasons: check.reasons,
    });
    return;
  }
  const isHighRisk = user.riskScore >= db.fraudRules.autoFlagRiskScore || user.accountStatus === 'review';
  const entry = {
    id: `ent_${crypto.randomUUID().slice(0, 8)}`,
    campaignId: campaign.id,
    organizationId: campaign.organizationId,
    userId: user.id,
    status: (isHighRisk ? 'review' : 'qualified') as 'qualified' | 'review',
    entryPoints: 20,
    validatedActions: user.verificationStatus === 'fully_verified' ? ['registration', 'kyc_verified'] : ['registration'],
    referralCodeUsed: typeof req.body?.referralCode === 'string' ? req.body.referralCode : null,
    enteredAt: new Date().toISOString(),
  };
  db.entries.unshift(entry);
  if (!user.previousCampaignIds.includes(campaign.id)) user.previousCampaignIds.push(campaign.id);
  user.engagementScore = Math.min(100, user.engagementScore + 4);
  user.lastActiveAt = entry.enteredAt;
  db.events.push({
    id: `evt_${crypto.randomUUID().slice(0, 8)}`,
    organizationId: campaign.organizationId,
    userId: user.id,
    eventType: 'campaign_entry',
    channel: 'campaign',
    campaignId: campaign.id,
    geoId: user.cityId,
    properties: { status: entry.status, source: 'member_portal' },
    occurredAt: entry.enteredAt,
  });
  const poolClosed = handlePostEntryCapacityCheck(campaign, 'system:member_entry_cap');
  saveDatabase(db);
  res.status(201).json({
    entry,
    eligible: check.eligible,
    reasons: check.reasons,
    poolClosedByCapacity: poolClosed,
    bundle: getMemberBundle(user),
  });
});

// =========================================================================
// TRUEMOI IDENTITY (@truemoi/sdk 0.0.26) OAUTH 2.1 + PKCE, VERIFICATION & WEBHOOKS
// =========================================================================
app.get('/api/truemoi/status', (_req, res) => {
  const cfg = getTruemoiConfig();
  res.json({
    sdkVersion: TRUEMOI_SDK_VERSION,
    configured: cfg.configured,
    hasVerifyApiKey: cfg.hasVerifyApiKey,
    hasWebhookSecret: cfg.hasWebhookSecret,
    hasWidgetUrl: cfg.hasWidgetUrl,
    authDomain: cfg.authDomain,
    redirectUri: cfg.redirectUri,
    supportedWebhookEvents: WEBHOOK_EVENT_TYPES,
  });
});

// Public custom onboarding schema & verification gating policy proxy (safe metadata only)
app.get('/api/truemoi/onboarding-form', async (_req, res) => {
  const cfg = getTruemoiConfig();
  if (!cfg.configured) {
    res.json({
      configured: false,
      sdkVersion: TRUEMOI_SDK_VERSION,
      onboardingForm: null,
      verificationPolicy: null,
    });
    return;
  }
  try {
    const oauth = createTruemoiOAuthClient();
    const [formRes, policyRes] = await Promise.allSettled([
      oauth.getOnboardingForm(),
      oauth.getPublicVerificationPolicy(),
    ]);
    res.json({
      configured: true,
      sdkVersion: TRUEMOI_SDK_VERSION,
      onboardingForm: formRes.status === 'fulfilled' ? formRes.value : null,
      verificationPolicy: policyRes.status === 'fulfilled' ? policyRes.value : null,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'Failed to load Truemoi onboarding form' });
  }
});

app.get('/api/truemoi/auth/url', async (req, res) => {
  const cfg = getTruemoiConfig();
  if (!cfg.configured) {
    res.status(400).json({
      error: 'Truemoi Identity sign-in is not configured on this server yet.',
    });
    return;
  }
  try {
    const mode: 'login' | 'register' = req.query.mode === 'register' ? 'register' : 'login';
    const oauth = createTruemoiOAuthClient();
    const pkce = await createPkcePair();
    const { state, nonce } = storePendingOAuthState({
      codeVerifier: pkce.codeVerifier,
      redirectUri: cfg.redirectUri,
      mode,
    });

    // Bind transaction on Truemoi when reachable (required for confidential/browser sessions)
    try {
      await oauth.registerState({
        state,
        redirectUri: cfg.redirectUri,
        codeVerifier: pkce.codeVerifier,
        nonce,
      });
    } catch {
      // Allow graceful fallback if provider realm handles state directly on authorize endpoint
    }

    res.cookie(TRUEMOI_STATE_COOKIE, nonce, { ...STATE_OAUTH_COOKIE, maxAge: 10 * 60 * 1000 });
    const url =
      mode === 'register'
        ? oauth.getRegistrationUrl({
            redirectUri: cfg.redirectUri,
            scope: 'openid email profile offline_access',
            state,
            codeChallenge: pkce.codeChallenge,
            codeChallengeMethod: pkce.codeChallengeMethod,
          })
        : oauth.getAuthorizationUrl({
            redirectUri: cfg.redirectUri,
            scope: 'openid email profile offline_access',
            state,
            nonce,
            codeChallenge: pkce.codeChallenge,
            codeChallengeMethod: pkce.codeChallengeMethod,
          });
    res.json({ url });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'Failed to build Truemoi OAuth URL' });
  }
});

// Register BOTH with and without trailing slash (mandatory AI Studio proxy rule)
app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
  const error = typeof req.query.error === 'string' ? req.query.error : undefined;
  const code = typeof req.query.code === 'string' ? req.query.code : undefined;
  const state = typeof req.query.state === 'string' ? req.query.state : undefined;
  const stateNonce = req.cookies?.[TRUEMOI_STATE_COOKIE] as string | undefined;

  res.clearCookie(TRUEMOI_STATE_COOKIE, STATE_OAUTH_COOKIE);

  if (error || !code) {
    res.status(400).type('html').send(renderOAuthCallbackHtml(false, error || 'Missing authorization code'));
    return;
  }
  const pending = consumePendingOAuthState(state, stateNonce);
  if (!pending) {
    res.status(400).type('html').send(renderOAuthCallbackHtml(false, 'Invalid or expired OAuth state'));
    return;
  }

  try {
    const cfg = getTruemoiConfig();
    const oauth = createTruemoiOAuthClient();
    const tokenResp = await oauth.exchangeCode(
      code,
      pending.redirectUri,
      pending.codeVerifier,
      state,
      cfg.clientSecret || undefined
    );
    if (!tokenResp.access_token) {
      throw new Error('Truemoi token response did not include an access token');
    }

    const identity = createTruemoiIdentityClient();
    const check = await identity.checkUser(tokenResp.access_token);
    if (!check.authenticated || !check.user?.sub) {
      throw new Error('Unable to verify Truemoi user session');
    }

    const tUser = check.user;
    const email = (tUser.email || `${tUser.sub}@truemoi.local`).trim().toLowerCase();
    const snapshot = extractTruemoiVerificationSnapshot(check);
    const verifiedStatus = snapshot.status;
    const mappedVerif: AudienceUser['verificationStatus'] =
      verifiedStatus === 'verified'
        ? 'fully_verified'
        : tUser.email_verified
          ? 'email_verified'
          : 'unverified';
    const verifiedIsoCountry = snapshot.verifiedCountry || getVerifiedCountry(check);
    const matchedCountry = verifiedIsoCountry
      ? GEO_ENTITIES.find((g) => g.level === 'country' && g.isoAlpha2 === verifiedIsoCountry)?.id
      : undefined;

    // If linking an existing member account from onboarding/security, bind strictly to that member
    let user = pending.linkMemberId
      ? db.users.find((u) => u.id === pending.linkMemberId && u.accountStatus !== 'deleted')
      : db.users.find(
          (u) => (u.truemoiSub === tUser.sub || u.email.toLowerCase() === email) && u.accountStatus !== 'deleted'
        );
    const now = new Date().toISOString();
    if (!user) {
      const org = db.organizations[0];
      const ws = db.workspaces.find((w) => w.organizationId === org.id) || db.workspaces[0];
      const fullName = tUser.name || [snapshot.verifiedName.firstName || tUser.given_name, snapshot.verifiedName.lastName || tUser.family_name].filter(Boolean).join(' ') || email.split('@')[0];
      const parts = fullName.split(/\s+/);
      const countryId = matchedCountry || 'ctry_ng';
      const admin1Id = GEO_ENTITIES.find((g) => g.level === 'admin1' && g.parentId === countryId)?.id || countryId;
      const cityId = GEO_ENTITIES.find((g) => g.level === 'city' && g.parentId === admin1Id)?.id || admin1Id;
      const ownedCode = `AXG-${(parts[0] || 'TM').replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 4)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

      user = {
        id: `usr_${crypto.randomUUID().slice(0, 8)}`,
        organizationId: org.id,
        workspaceId: ws.id,
        firstName: snapshot.verifiedName.firstName || parts[0] || 'Member',
        lastName: snapshot.verifiedName.lastName || parts.slice(1).join(' '),
        displayName: snapshot.verifiedName.firstName || parts[0] || 'Member',
        email,
        phone: '',
        verificationStatus: mappedVerif,
        accountStatus: 'active',
        registeredAt: now,
        lastActiveAt: now,
        countryId,
        admin1Id,
        cityId,
        locationVerification: snapshot.countryVerified ? 'carrier_verified' : 'self_reported',
        locationConfidence: snapshot.countryVerified ? 0.98 : verifiedIsoCountry ? 0.96 : 0.6,
        age: 25,
        ageBracket: '25-34',
        genderVoluntary: 'Prefer not to say',
        registrationSource: 'organic',
        referralCodeOwned: ownedCode,
        preferredChannel: 'email',
        interests: [],
        goals: [],
        engagementFrequency: 1,
        acquisitionCostUsd: 0,
        verificationScore: mappedVerif === 'fully_verified' ? 95 : mappedVerif === 'email_verified' ? 55 : 20,
        engagementScore: 45,
        referralContribution: 0,
        riskScore: 0,
        marketingConsent: false,
        analyticsConsent: true,
        previousCampaignIds: [],
        provenanceSource: `Truemoi Identity OAuth 2.1 (@truemoi/sdk ${TRUEMOI_SDK_VERSION})`,
        truemoiSub: tUser.sub,
        truemoiVerifiedContacts: { email: Boolean(tUser.email_verified) },
        profileHistory: [{ at: now, field: 'oauth', note: `Connected account via Truemoi Identity (@truemoi/sdk ${TRUEMOI_SDK_VERSION})` }],
      };
      applyTruemoiSnapshotToUser(user, snapshot, now);
      db.users.unshift(user);
    } else {
      user.truemoiSub = tUser.sub;
      user.lastActiveAt = now;
      user.truemoiVerifiedContacts = {
        ...(user.truemoiVerifiedContacts || {}),
        email: Boolean(tUser.email_verified) || Boolean(user.truemoiVerifiedContacts?.email),
      };
      applyTruemoiSnapshotToUser(user, snapshot, now);
      if (mappedVerif === 'email_verified' && user.verificationStatus === 'unverified') {
        user.verificationStatus = 'email_verified';
        user.verificationScore = Math.max(user.verificationScore, 55);
      }
      if (matchedCountry) {
        user.countryId = matchedCountry;
        user.locationVerification = 'carrier_verified';
      }
    }
    saveDatabase(db);

    const sid = saveTruemoiSession({
      accessToken: tokenResp.access_token,
      refreshToken: tokenResp.refresh_token,
      memberUserId: user.id,
      truemoiSub: tUser.sub,
    });
    res.cookie(TRUEMOI_SESSION_COOKIE, sid, { ...BASE_OAUTH_COOKIE, maxAge: 7 * 24 * 60 * 60 * 1000 });
    res.type('html').send(renderOAuthCallbackHtml(true));
  } catch (err) {
    console.error('Truemoi OAuth callback error:', err);
    // Avoid 502/503/504 (intercepted by AI Studio Nginx warmup page)
    res.status(500).type('html').send(renderOAuthCallbackHtml(false, 'Token exchange or verification check failed'));
  }
});

// Exchanges HttpOnly Truemoi server session cookie into an in-memory Argxi Bearer member token (tokens never leak to JS)
app.post('/api/truemoi/exchange-session', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[TRUEMOI_SESSION_COOKIE] as string | undefined;
  const session = getTruemoiSession(sid);
  if (!session) {
    res.status(401).json({ error: 'No active Truemoi OAuth session' });
    return;
  }
  const user = db.users.find((u) => u.id === session.memberUserId && u.accountStatus !== 'deleted');
  if (!user) {
    res.status(401).json({ error: 'Linked member account not found' });
    return;
  }
  const token = signMemberToken(user);
  res.json({ token, ...getMemberBundle(user) });
});

app.post('/api/truemoi/logout', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[TRUEMOI_SESSION_COOKIE] as string | undefined;
  deleteTruemoiSession(sid);
  res.clearCookie(TRUEMOI_SESSION_COOKIE, BASE_OAUTH_COOKIE);
  res.json({ ok: true });
});

// Allows an already signed-in email member to connect & verify their existing account with Truemoi Identity
app.get('/api/member/truemoi/link-url', requireMemberAuth, async (req: MemberAuthedRequest, res) => {
  const cfg = getTruemoiConfig();
  if (!cfg.configured) {
    res.status(400).json({
      error: 'Truemoi Identity sign-in is not configured on this server yet.',
    });
    return;
  }
  try {
    const oauth = createTruemoiOAuthClient();
    const pkce = await createPkcePair();
    const { state, nonce } = storePendingOAuthState({
      codeVerifier: pkce.codeVerifier,
      redirectUri: cfg.redirectUri,
      mode: 'link',
      linkMemberId: req.memberId,
    });
    try {
      await oauth.registerState({
        state,
        redirectUri: cfg.redirectUri,
        codeVerifier: pkce.codeVerifier,
        nonce,
      });
    } catch {
      // Allow fallback if realm binds state on authorize directly
    }
    res.cookie(TRUEMOI_STATE_COOKIE, nonce, { ...STATE_OAUTH_COOKIE, maxAge: 10 * 60 * 1000 });
    const url = oauth.getAuthorizationUrl({
      redirectUri: cfg.redirectUri,
      scope: 'openid email profile offline_access',
      state,
      nonce,
      codeChallenge: pkce.codeChallenge,
      codeChallengeMethod: pkce.codeChallengeMethod,
    });
    res.json({ url });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'Failed to build Truemoi link URL' });
  }
});

app.get('/api/member/truemoi/verification', requireMemberAuth, (req: MemberAuthedRequest, res) => {
  const user = db.users.find((u) => u.id === req.memberId);
  if (!user) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }
  const cfg = getTruemoiConfig();
  let portalVerificationUrl: string | null = null;
  let verificationWidgetUrl: string | null = null;
  let returnInfo = null;
  if (cfg.configured) {
    try {
      const identity = createTruemoiIdentityClient();
      const returnUrl = `${process.env['APP_URL'] || 'http://localhost:3000'}/?verified=truemoi`;
      portalVerificationUrl = identity.getPortalVerificationUrl({
        returnUrl,
        state: user.id,
      });
      verificationWidgetUrl = identity.getVerificationWidgetUrl({
        parentOrigin: process.env['APP_URL'] || 'http://localhost:3000',
      });
      if (typeof req.query.returnUrl === 'string' && req.query.returnUrl.trim()) {
        returnInfo = parseTruemoiPortalReturn(req.query.returnUrl);
      }
    } catch {
      portalVerificationUrl = null;
      verificationWidgetUrl = null;
    }
  }
  res.json({
    sdkVersion: TRUEMOI_SDK_VERSION,
    configured: cfg.configured,
    linked: Boolean(user.truemoiSub),
    truemoiVerificationStatus: user.truemoiVerificationStatus || 'unverified',
    truemoiVerificationTier: user.truemoiVerificationTier ?? null,
    truemoiEffectiveTier: user.truemoiEffectiveTier ?? user.truemoiVerificationTier ?? null,
    requiresReverification: Boolean(user.truemoiRequiresReverification),
    inGracePeriod: Boolean(user.truemoiInGracePeriod),
    graceUntil: user.truemoiGraceUntil || null,
    countryVerified: Boolean(user.truemoiCountryVerified),
    verifiedCountry: user.truemoiVerifiedCountry || null,
    verifiedContacts: user.truemoiVerifiedContacts || null,
    lastWebhookEvent: user.truemoiLastWebhookEvent || null,
    lastSyncedAt: user.truemoiLastSyncedAt || null,
    portalVerificationUrl,
    verificationWidgetUrl,
    returnInfo,
  });
});

app.post('/api/member/truemoi/sync', requireMemberAuth, async (req: MemberAuthedRequest, res) => {
  const user = db.users.find((u) => u.id === req.memberId);
  if (!user) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }
  const cfg = getTruemoiConfig();
  if (!cfg.configured || !user.truemoiSub) {
    res.status(400).json({ error: 'Connect your account with Truemoi Identity first to sync KYC verification status.' });
    return;
  }
  try {
    const devApi = createTruemoiDeveloperClient();
    const tSession = getTruemoiSessionByMember(user.id);
    const now = new Date().toISOString();
    let snapshot = null;

    if (devApi) {
      // Request OIDC4IDA verified_claims + lifecycle state when appId is configured
      let lookup;
      try {
        lookup = await devApi.lookupVerification({
          userId: user.truemoiSub,
          appId: cfg.clientId,
          includeClaims: true,
        });
      } catch {
        lookup = await devApi.lookupVerification({ userId: user.truemoiSub });
      }
      snapshot = extractTruemoiVerificationSnapshot(lookup);

      // Enrich with verified-contact ledger & effective access tier (non-blocking)
      try {
        const contacts = await devApi.getAppUserVerifiedContacts(cfg.clientId, user.truemoiSub);
        user.truemoiVerifiedContacts = {
          email: Boolean(contacts.emailVerified || contacts.contacts?.some((c) => c.channel === 'email')),
          phone: Boolean(contacts.phoneVerified || contacts.contacts?.some((c) => c.channel === 'phone')),
        };
      } catch {
        // Consent/ledger endpoint optional
      }
      try {
        const access = await devApi.getAppUserAccess(cfg.clientId, user.truemoiSub);
        if (typeof access.effectiveTier === 'number') {
          snapshot.effectiveTier = access.effectiveTier;
        }
        if (access.verification?.requires_resubmission) {
          snapshot.requiresReverification = true;
        }
        if (access.verification?.country_verified && access.verification?.country) {
          snapshot.countryVerified = true;
          snapshot.verifiedCountry = access.verification.country;
        }
      } catch {
        // Access policy lookup optional
      }
    } else if (tSession) {
      const identity = createTruemoiIdentityClient();
      let check = await identity.checkUser(tSession.accessToken);
      if (!check.authenticated && tSession.refreshToken) {
        const refreshed = await refreshTruemoiSession(tSession);
        if (refreshed) {
          check = await identity.checkUser(refreshed.accessToken);
        }
      }
      if (!check.authenticated) {
        throw new Error('Your Truemoi session expired. Reconnect in Verification to refresh status.');
      }
      snapshot = extractTruemoiVerificationSnapshot(check);
    } else {
      throw new Error('Reconnect with Truemoi Identity or configure TRUEMOI_VERIFY_API_KEY to refresh verification.');
    }

    applyTruemoiSnapshotToUser(user, snapshot, now);
    if (snapshot.countryVerified && snapshot.verifiedCountry) {
      const matchedCountry = GEO_ENTITIES.find(
        (g) => g.level === 'country' && g.isoAlpha2 === snapshot.verifiedCountry
      )?.id;
      if (matchedCountry) user.countryId = matchedCountry;
    }
    user.profileHistory.push({
      at: now,
      field: 'verification',
      note: `Synced Truemoi (@truemoi/sdk ${TRUEMOI_SDK_VERSION}): ${user.truemoiVerificationStatus}${typeof user.truemoiEffectiveTier === 'number' ? ` (Tier ${user.truemoiEffectiveTier})` : ''}`,
    });
    saveDatabase(db);
    res.json({ ok: true, sdkVersion: TRUEMOI_SDK_VERSION, ...getMemberBundle(user) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message || 'Unable to sync Truemoi verification status' });
  }
});

// Evaluate member verification gate & optional numeric limit check via @truemoi/sdk 0.0.26
const truemoiAccessCheckSchema = z.object({
  feature: z.string().max(80).optional(),
  limitKey: z.string().max(80).optional(),
  amount: z.number().finite().nonnegative().optional(),
  audience: z.enum(['individual', 'organization']).optional(),
});

app.post('/api/member/truemoi/check-access', requireMemberAuth, async (req: MemberAuthedRequest, res) => {
  const parsed = truemoiAccessCheckSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid access check request' });
    return;
  }
  const user = db.users.find((u) => u.id === req.memberId);
  if (!user) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }
  const cfg = getTruemoiConfig();
  if (cfg.configured && user.truemoiSub) {
    try {
      const devApi = createTruemoiDeveloperClient();
      if (devApi) {
        const decision = await devApi.checkAppUserAccess(cfg.clientId, user.truemoiSub, parsed.data);
        res.json({ source: 'truemoi_developer_api', ...decision });
        return;
      }
      const tSession = getTruemoiSessionByMember(user.id);
      if (tSession) {
        const identity = createTruemoiIdentityClient();
        const decision = await identity.checkAccess(tSession.accessToken, parsed.data);
        res.json({ source: 'truemoi_identity', ...decision });
        return;
      }
    } catch {
      // Fall back to cached local verification status below
    }
  }
  const allowed = user.truemoiVerificationStatus === 'verified' || user.verificationStatus === 'fully_verified';
  res.json({
    source: 'local_cache',
    allowed,
    reason: allowed ? 'ok' : 'verification_required',
    effectiveTier: user.truemoiEffectiveTier ?? user.truemoiVerificationTier ?? 0,
    inGracePeriod: Boolean(user.truemoiInGracePeriod),
    requiresReverification: Boolean(user.truemoiRequiresReverification),
  });
});

// Admin read-only view of Truemoi SDK 0.0.26 verification gate & onboarding policy
app.get('/api/admin/truemoi/policy', requireAuth, requirePermission('admin:read'), async (_req: AuthedRequest, res) => {
  const cfg = getTruemoiConfig();
  if (!cfg.configured || !cfg.hasVerifyApiKey) {
    res.json({
      sdkVersion: TRUEMOI_SDK_VERSION,
      configured: cfg.configured,
      hasVerifyApiKey: cfg.hasVerifyApiKey,
      hasWebhookSecret: cfg.hasWebhookSecret,
      webhookEvents: WEBHOOK_EVENT_TYPES,
      verificationPolicy: null,
      onboardingConfig: null,
    });
    return;
  }
  try {
    const devApi = createTruemoiDeveloperClient();
    const [policyRes, onboardingRes] = await Promise.allSettled([
      devApi!.getVerificationPolicy(cfg.clientId),
      devApi!.getOnboardingConfig(cfg.clientId),
    ]);
    res.json({
      sdkVersion: TRUEMOI_SDK_VERSION,
      configured: cfg.configured,
      hasVerifyApiKey: cfg.hasVerifyApiKey,
      hasWebhookSecret: cfg.hasWebhookSecret,
      webhookEvents: WEBHOOK_EVENT_TYPES,
      verificationPolicy: policyRes.status === 'fulfilled' ? policyRes.value : null,
      onboardingConfig: onboardingRes.status === 'fulfilled' ? onboardingRes.value : null,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'Failed to read Truemoi policy' });
  }
});

// Signed Webhook Receiver for Truemoi Identity events (raw body HMAC check, @truemoi/sdk 0.0.26 catalog)
app.post('/api/webhooks/truemoi', async (req: Request & { rawBody?: string }, res: Response) => {
  const cfg = getTruemoiConfig();
  if (!cfg.webhookSecret) {
    res.status(503).json({ error: 'Truemoi webhook secret is not configured.' });
    return;
  }
  const signature = req.headers[TRUEMOI_WEBHOOK_SIGNATURE_HEADER.toLowerCase()] as string | undefined;
  const check = await verifyWebhookSignature({
    payload: req.rawBody || '',
    signature,
    secret: cfg.webhookSecret,
  });
  if (!check.valid) {
    res.status(400).json({ error: `Invalid webhook signature: ${check.reason}` });
    return;
  }
  try {
    const event = JSON.parse(req.rawBody || '{}') as WebhookEvent & { payload?: Record<string, any> };
    const now = new Date().toISOString();
    const truemoiUserId = typeof event.payload?.userId === 'string' ? event.payload.userId : undefined;

    if (event.type === 'verification_schema.published') {
      db.auditLogs.push({
        id: `aud_${crypto.randomUUID().slice(0, 8)}`,
        organizationId: db.organizations[0]?.id || null,
        actorId: 'truemoi_webhook',
        actorLabel: 'Truemoi Webhook',
        action: 'truemoi.schema_published',
        entityType: 'verification_schema',
        entityId: String(event.payload?.schemaKey || 'default'),
        detail: `Truemoi schema ${event.payload?.schemaKey || 'default'} v${event.payload?.version ?? '?'} published (${event.payload?.policy || 'policy'}; ${event.payload?.reverificationRequiredUsers ?? 0} re-verify).`,
        createdAt: now,
      });
      saveDatabase(db);
    } else if (truemoiUserId) {
      const user = db.users.find((u) => u.truemoiSub === truemoiUserId);
      if (user) {
        user.truemoiLastWebhookEvent = event.type;
        user.truemoiLastSyncedAt = now;
        if (event.type === 'verification.completed' || event.type === 'verification_submission.approved') {
          const decision = typeof event.payload?.decision === 'string'
            ? event.payload.decision.trim().toLowerCase()
            : '';
          const isRejected =
            event.type === 'verification.completed' &&
            (decision === 'rejected' || decision === 'failed' || decision === 'denied');
          if (isRejected) {
            user.truemoiVerificationStatus = 'failed';
            user.verificationStatus = 'unverified';
            user.verificationScore = Math.min(user.verificationScore, 20);
            user.truemoiRequiresReverification = true;
            user.truemoiInGracePeriod = false;
            user.truemoiGraceUntil = null;
          } else {
            user.truemoiVerificationStatus = 'verified';
            user.verificationStatus = 'fully_verified';
            user.verificationScore = Math.max(user.verificationScore, 95);
            user.truemoiRequiresReverification = false;
            user.truemoiInGracePeriod = false;
            user.truemoiGraceUntil = null;
            if (typeof event.payload?.achievedTier === 'number') {
              user.truemoiVerificationTier = event.payload.achievedTier;
              user.truemoiEffectiveTier = event.payload.achievedTier;
            }
            if (typeof event.payload?.country === 'string' && /^[A-Za-z]{2}$/.test(event.payload.country.trim())) {
              user.truemoiCountryVerified = true;
              user.truemoiVerifiedCountry = event.payload.country.trim().toUpperCase();
            }
            if (typeof event.payload?.age_over_18 === 'boolean') {
              user.truemoiAgeVerified = true;
              user.truemoiAgeOver18 = event.payload.age_over_18;
            }
            if (typeof event.payload?.age_over_21 === 'boolean') {
              user.truemoiAgeVerified = true;
              user.truemoiAgeOver21 = event.payload.age_over_21;
            }
          }
        } else if (event.type === 'verification.failed' || event.type === 'verification_submission.rejected') {
          user.truemoiVerificationStatus = 'failed';
          user.verificationStatus = 'unverified';
          user.verificationScore = Math.min(user.verificationScore, 20);
          user.truemoiRequiresReverification = true;
          user.truemoiInGracePeriod = false;
          user.truemoiGraceUntil = null;
        } else if (event.type === 'verification.in_review' || event.type === 'verification_submission.in_review') {
          user.truemoiVerificationStatus = 'in_review';
        } else if (event.type === 'verification.reverify_required') {
          user.truemoiVerificationStatus = 'resubmission_required';
          user.truemoiRequiresReverification = true;
          user.truemoiInGracePeriod = Boolean(event.payload?.graceUntil);
          user.truemoiGraceUntil = event.payload?.graceUntil ?? null;
          if (typeof event.payload?.currentTier === 'number') {
            user.truemoiEffectiveTier = event.payload.currentTier;
          }
        } else if (event.type === 'verification.grace_expired') {
          user.truemoiVerificationStatus = 'resubmission_required';
          user.truemoiRequiresReverification = true;
          user.truemoiInGracePeriod = false;
          user.truemoiGraceUntil = null;
          if (typeof event.payload?.expiredGraceTier === 'number') {
            user.truemoiEffectiveTier = event.payload.expiredGraceTier;
          }
          if ((event.payload?.expiredGraceTier ?? 0) === 0) {
            user.verificationStatus = 'unverified';
          }
        } else if (event.type === 'contact.verified') {
          const ch = event.payload?.channel;
          user.truemoiVerifiedContacts = {
            ...(user.truemoiVerifiedContacts || {}),
            ...(ch === 'phone' ? { phone: true } : ch === 'email' ? { email: true } : {}),
          };
          if (ch === 'phone' && user.verificationStatus === 'unverified') {
            user.verificationStatus = 'phone_verified';
          } else if (ch === 'email' && user.verificationStatus === 'unverified') {
            user.verificationStatus = 'email_verified';
          }
          user.verificationScore = Math.max(user.verificationScore, 60);
        } else if (event.type === 'onboarding.completed' || event.type === 'onboarding.login') {
          user.onboardingCompletedAt = user.onboardingCompletedAt || now;
          user.lastActiveAt = now;
        }
        saveDatabase(db);
      }
    }
    res.status(200).json({ received: true, eventType: event.type });
  } catch {
    res.status(400).json({ error: 'Malformed webhook JSON payload' });
  }
});

// =========================================================================
// OPENPAY (@fiatden/openpay) FIAT & CRYPTO PAYOUTS + INTELLIGENCE COMMAND
// =========================================================================
app.get('/api/intelligence/command-center', requireAuth, requirePermission('analytics:read'), (req: AuthedRequest, res) => {
  const orgId = resolveOrganizationId(req, req.query.orgId as string | undefined);
  res.json({
    recommendations: computeSmartCampaignRecommendations(db, orgId, 6),
    propensity: computeAudiencePropensityScores(db, orgId),
    payoutIntelligence: computePayoutIntelligence(db, orgId),
    equityIntelligence: computeEquityAndFairnessIntelligence(db, orgId),
  });
});

app.get('/api/public/payout-options', (_req, res) => {
  const s = db.payoutConfig || buildDefaultOpenPaySettings();
  res.json({
    enabledRails: s.enabledRails,
    defaultRail: s.defaultRail,
    fiatCurrencies: s.allowedFiatCurrencies,
    cryptoAssets: s.allowedCryptoAssets,
    cryptoNetworks: s.allowedCryptoNetworks,
  });
});

app.get('/api/admin/payouts/config', requireAuth, requirePermission('admin:read'), async (_req, res) => {
  const settings = db.payoutConfig || buildDefaultOpenPaySettings();
  const runtime = getOpenPayRuntimeConfig(settings);
  const { currencies, liveSynced } = await listAvailableCurrencies(settings);
  res.json({
    status: {
      configured: runtime.configured,
      hasApiKey: runtime.hasApiKey,
      hasWebhookSecret: runtime.hasWebhookSecret,
      hasMerchantId: runtime.hasMerchantId,
      baseUrlHost: runtime.baseUrlHost,
      liveCurrenciesSynced: liveSynced,
    },
    config: settings,
    currencies,
    cryptoNetworks: DEFAULT_CRYPTO_NETWORKS,
  });
});

app.patch('/api/admin/payouts/config', requireAuth, requirePermission('admin:write'), (req: AuthedRequest, res) => {
  const schema = z.object({
    enabledRails: z.array(z.enum(['fiat', 'crypto'])).min(1).optional(),
    defaultRail: z.enum(['fiat', 'crypto']).optional(),
    defaultFiatCurrency: z.string().min(3).max(8).optional(),
    defaultCryptoAsset: z.string().min(2).max(10).optional(),
    defaultCryptoNetwork: z.string().min(2).max(20).optional(),
    allowedFiatCurrencies: z.array(z.string().min(3).max(8)).min(1).optional(),
    allowedCryptoAssets: z.array(z.string().min(2).max(10)).min(1).optional(),
    allowedCryptoNetworks: z.array(z.string().min(2).max(20)).min(1).optional(),
    approvalThresholdUsd: z.number().min(0).max(1_000_000).optional(),
    requireTruemoiForPayout: z.boolean().optional(),
    autoScheduleHours: z.number().int().min(0).max(720).optional(),
    merchantId: z.string().max(120).optional(),
    appId: z.string().max(120).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid payout settings' });
    return;
  }
  const current = db.payoutConfig || buildDefaultOpenPaySettings();
  db.payoutConfig = {
    ...current,
    ...parsed.data,
    updatedAt: new Date().toISOString(),
  };
  appendAudit(db, {
    organizationId: null,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'PAYOUT_CONFIG_UPDATED',
    entityType: 'payout_config',
    detail: `Updated OpenPay payout settings (rails: ${db.payoutConfig.enabledRails.join(', ')}, threshold: $${db.payoutConfig.approvalThresholdUsd}).`,
  });
  saveDatabase(db);
  res.json({ config: db.payoutConfig });
});

app.get('/api/admin/payouts', requireAuth, requirePermission('admin:read'), (req: AuthedRequest, res) => {
  const orgId = resolveOrganizationId(req, req.query.orgId as string | undefined);
  const payouts = (db.payouts || [])
    .filter((p) => !orgId || p.organizationId === orgId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json({
    payouts,
    intelligence: computePayoutIntelligence(db, orgId),
  });
});

app.post('/api/admin/payouts/quote', requireAuth, requirePermission('admin:read'), async (req, res) => {
  const schema = z.object({
    amount: z.number().positive(),
    fromCurrency: z.string().min(2).max(10),
    toCurrency: z.string().min(2).max(10),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a valid amount and currency pair.' });
    return;
  }
  const settings = db.payoutConfig || buildDefaultOpenPaySettings();
  const quote = await quoteOpenPayFx(settings, parsed.data.amount, parsed.data.fromCurrency, parsed.data.toCurrency);
  res.json(quote);
});

app.post('/api/campaigns/:id/winners/:winnerId/payout', requireAuth, requirePermission('campaigns:write'), async (req: AuthedRequest, res) => {
  const campaign = db.campaigns.find((c) => c.id === req.params.id);
  if (!campaign || !canAccessOrg(req, campaign.organizationId)) {
    res.status(404).json({ error: 'Campaign not found' });
    return;
  }
  const winner = db.winners.find((w) => w.id === req.params.winnerId && w.campaignId === campaign.id);
  if (!winner) {
    res.status(404).json({ error: 'Winner not found' });
    return;
  }
  const user = db.users.find((u) => u.id === winner.userId);
  if (!user) {
    res.status(404).json({ error: 'Winner profile not found' });
    return;
  }
  const settings = db.payoutConfig || buildDefaultOpenPaySettings();
  if (settings.requireTruemoiForPayout && user.verificationStatus === 'unverified') {
    res.status(403).json({ error: 'Winner must complete identity verification before payout dispatch.' });
    return;
  }
  const reward = campaign.rewards.find((r) => r.id === winner.rewardId || r.title === winner.rewardTitle);
  const requestedRail = req.body?.rail as 'fiat' | 'crypto' | undefined;
  const rail = requestedRail || winner.payoutRail || reward?.payoutRail || campaign.payoutRail || 'fiat';
  if (rail === 'none') {
    res.status(400).json({ error: 'This reward is non-monetary and does not use OpenPay payouts.' });
    return;
  }
  if (!settings.enabledRails.includes(rail)) {
    res.status(400).json({ error: `${rail.toUpperCase()} payouts are disabled in Payouts & OpenPay settings.` });
    return;
  }
  const currency = String(
    req.body?.currency || winner.payoutCurrency || reward?.payoutCurrency || campaign.payoutCurrency ||
    (rail === 'crypto' ? settings.defaultCryptoAsset : settings.defaultFiatCurrency)
  ).toUpperCase();
  const network =
    rail === 'crypto'
      ? String(req.body?.network || winner.payoutNetwork || reward?.payoutNetwork || campaign.payoutNetwork || settings.defaultCryptoNetwork).toUpperCase()
      : undefined;
  const amount = Number(req.body?.amount ?? winner.payoutAmount ?? reward?.payoutAmount ?? reward?.unitValueUsd ?? 0);
  if (!Number.isFinite(amount) || amount <= 0) {
    res.status(400).json({ error: 'Payout amount must be greater than zero.' });
    return;
  }

  const dest = user.payoutAccount;
  const hasDest =
    dest &&
    (rail === 'crypto'
      ? Boolean(dest.walletAddress && dest.cryptoNetwork)
      : Boolean(dest.bankCode && dest.accountNumber));

  const idempotencyKey = winner.idempotencyKey || `winpay_${winner.id}_${rail}_${currency}`;
  const usdEstimate = approxUsdValue(amount, currency);
  const now = new Date().toISOString();

  if (!db.payouts) db.payouts = [];
  let ledger = db.payouts.find((p) => p.idempotencyKey === idempotencyKey);
  if (ledger && ledger.status === 'success') {
    res.json({ payout: ledger, winner, idempotent: true });
    return;
  }

  if (!hasDest) {
    winner.payoutRail = rail;
    winner.payoutAmount = amount;
    winner.payoutCurrency = currency;
    winner.payoutNetwork = network;
    winner.payoutStatus = 'awaiting_destination';
    winner.idempotencyKey = idempotencyKey;
    saveDatabase(db);
    res.status(409).json({
      error: `Winner has not saved a ${rail === 'crypto' ? 'crypto wallet' : 'bank account'} destination yet.`,
      winner,
    });
    return;
  }

  const requiresApproval = settings.approvalThresholdUsd > 0 && usdEstimate >= settings.approvalThresholdUsd && !req.body?.skipApproval;
  const destSummary = summarizeDestination(dest!, rail);
  const destHash = hashPayoutDestination(dest!, rail);

  if (!ledger) {
    ledger = {
      id: `pay_${crypto.randomUUID().slice(0, 8)}`,
      organizationId: campaign.organizationId,
      campaignId: campaign.id,
      campaignName: campaign.name,
      winnerId: winner.id,
      userId: user.id,
      recipientName: winner.winnerName,
      rail,
      currency,
      network,
      amount,
      amountMinor: toMinorUnits(amount, currency),
      amountUsdEstimate: usdEstimate,
      destinationSummary: destSummary,
      destinationKeyHash: destHash,
      status: requiresApproval ? 'awaiting_approval' : 'processing',
      openpayPayoutId: null,
      openpayProvider: null,
      idempotencyKey,
      createdAt: now,
      updatedAt: now,
    };
    db.payouts.unshift(ledger);
  } else {
    ledger.status = requiresApproval ? 'awaiting_approval' : 'processing';
    ledger.failureReason = null;
    ledger.updatedAt = now;
  }

  winner.payoutRail = rail;
  winner.payoutAmount = amount;
  winner.payoutCurrency = currency;
  winner.payoutNetwork = network;
  winner.idempotencyKey = idempotencyKey;
  winner.payoutInitiatedAt = now;

  if (requiresApproval) {
    winner.payoutStatus = 'awaiting_approval';
    appendAudit(db, {
      organizationId: campaign.organizationId,
      actorId: req.adminUser!.id,
      actorLabel: req.adminUser!.email,
      action: 'PAYOUT_AWAITING_APPROVAL',
      entityType: 'payout',
      entityId: ledger.id,
      detail: `Queued ${rail.toUpperCase()} payout (${amount} ${currency}) for ${winner.winnerName} pending approval (threshold $${settings.approvalThresholdUsd}).`,
    });
    saveDatabase(db);
    res.json({ payout: ledger, winner, requiresApproval: true });
    return;
  }

  const scheduledFor =
    settings.autoScheduleHours > 0
      ? new Date(Date.now() + settings.autoScheduleHours * 3_600_000).toISOString()
      : undefined;

  const dispatch = await dispatchOpenPayPayout({
    settings,
    amountMajor: amount,
    currency,
    rail,
    network,
    destination: dest!,
    narration: `${campaign.name} prize — ${winner.rewardTitle}`,
    idempotencyKey,
    scheduledFor,
  });

  if (!dispatch.ok) {
    ledger.status = 'failed';
    ledger.failureReason = dispatch.error;
    ledger.updatedAt = new Date().toISOString();
    winner.payoutStatus = 'failed';
    winner.payoutError = dispatch.error;
    saveDatabase(db);
    res.status(502).json({ error: dispatch.error, payout: ledger, winner });
    return;
  }

  const remote = dispatch.payout;
  ledger.openpayPayoutId = remote.id;
  ledger.openpayProvider = remote.provider || null;
  ledger.status = remote.status === 'pending' ? 'processing' : remote.status;
  ledger.updatedAt = new Date().toISOString();
  winner.openpayPayoutId = remote.id;
  winner.openpayProvider = remote.provider || null;
  winner.payoutStatus = ledger.status;
  winner.payoutError = null;
  if (remote.status === 'success') {
    winner.claimStatus = 'fulfilled';
    winner.payoutCompletedAt = new Date().toISOString();
  }

  appendAudit(db, {
    organizationId: campaign.organizationId,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'PAYOUT_DISPATCHED',
    entityType: 'payout',
    entityId: ledger.id,
    detail: `Dispatched ${rail.toUpperCase()} payout of ${amount} ${currency} for ${winner.winnerName} via OpenPay (${remote.id}).`,
  });
  saveDatabase(db);
  res.json({ payout: ledger, winner });
});

app.post('/api/campaigns/:id/payouts/bulk', requireAuth, requirePermission('campaigns:write'), async (req: AuthedRequest, res) => {
  const campaign = db.campaigns.find((c) => c.id === req.params.id);
  if (!campaign || !canAccessOrg(req, campaign.organizationId)) {
    res.status(404).json({ error: 'Campaign not found' });
    return;
  }
  const settings = db.payoutConfig || buildDefaultOpenPaySettings();
  const runtime = getOpenPayRuntimeConfig(settings);
  if (!runtime.configured || !runtime.merchantId) {
    res.status(503).json({ error: 'OpenPay API key and Merchant ID are required for bulk payouts.' });
    return;
  }
  const rail = campaign.payoutRail && campaign.payoutRail !== 'none' ? campaign.payoutRail : 'fiat';
  const eligibleWinners = db.winners.filter((w) => {
    if (w.campaignId !== campaign.id || w.payoutStatus === 'success' || w.payoutStatus === 'processing') return false;
    const u = db.users.find((x) => x.id === w.userId);
    if (!u?.payoutAccount) return false;
    if (settings.requireTruemoiForPayout && u.verificationStatus === 'unverified') return false;
    return rail === 'crypto'
      ? Boolean(u.payoutAccount.walletAddress && u.payoutAccount.cryptoNetwork)
      : Boolean(u.payoutAccount.bankCode && u.payoutAccount.accountNumber);
  });
  if (!eligibleWinners.length) {
    res.status(400).json({ error: 'No eligible winners with saved payout destinations ready for batch payout.' });
    return;
  }
  const rows = eligibleWinners.slice(0, 100).map((w) => {
    const u = db.users.find((x) => x.id === w.userId)!;
    const cur = w.payoutCurrency || campaign.payoutCurrency || settings.defaultFiatCurrency;
    const amt = w.payoutAmount || campaign.rewards[0]?.unitValueUsd || 0;
    return {
      merchant_id: runtime.merchantId,
      amount: toMinorUnits(amt, cur),
      currency: cur,
      narration: `${campaign.name} — ${w.rewardTitle}`,
      bank_code: rail === 'fiat' ? u.payoutAccount!.bankCode : `CRYPTO_${(w.payoutNetwork || campaign.payoutNetwork || 'TRC20').toUpperCase()}`,
      account_number: rail === 'fiat' ? u.payoutAccount!.accountNumber : u.payoutAccount!.walletAddress,
      account_name: u.payoutAccount!.accountName || w.winnerName,
    };
  });
  try {
    const result = await dispatchBulkOpenPayPayouts(settings, rows, `bulk_${campaign.id}_${Date.now()}`);
    appendAudit(db, {
      organizationId: campaign.organizationId,
      actorId: req.adminUser!.id,
      actorLabel: req.adminUser!.email,
      action: 'PAYOUT_BULK_DISPATCHED',
      entityType: 'campaign',
      entityId: campaign.id,
      detail: `Submitted ${result.summary.created} of ${result.summary.total} batch payouts via OpenPay.`,
    });
    saveDatabase(db);
    res.json(result);
  } catch (err) {
    res.status(502).json({ error: (err as Error).message || 'Bulk payout failed.' });
  }
});

app.post('/api/admin/payouts/:id/approve', requireAuth, requirePermission('admin:write'), async (req: AuthedRequest, res) => {
  const ledger = (db.payouts || []).find((p) => p.id === req.params.id);
  if (!ledger) {
    res.status(404).json({ error: 'Payout record not found' });
    return;
  }
  if (ledger.status !== 'awaiting_approval') {
    res.status(400).json({ error: 'Only payouts awaiting approval can be approved.' });
    return;
  }
  const settings = db.payoutConfig || buildDefaultOpenPaySettings();
  const user = db.users.find((u) => u.id === ledger.userId);
  const winner = db.winners.find((w) => w.id === ledger.winnerId);
  if (!user?.payoutAccount) {
    res.status(409).json({ error: 'Recipient no longer has a saved payout destination.' });
    return;
  }
  if (ledger.openpayPayoutId) {
    try {
      const remote = await approveOpenPayPayoutRemote(settings, ledger.openpayPayoutId);
      if (remote) {
        ledger.status = remote.status === 'pending' ? 'processing' : remote.status;
      }
    } catch (err) {
      res.status(502).json({ error: (err as Error).message });
      return;
    }
  } else {
    const dispatch = await dispatchOpenPayPayout({
      settings,
      amountMajor: ledger.amount,
      currency: ledger.currency,
      rail: ledger.rail,
      network: ledger.network,
      destination: user.payoutAccount,
      narration: `${ledger.campaignName} prize payout`,
      idempotencyKey: ledger.idempotencyKey,
    });
    if (!dispatch.ok) {
      ledger.status = 'failed';
      ledger.failureReason = dispatch.error;
      if (winner) {
        winner.payoutStatus = 'failed';
        winner.payoutError = dispatch.error;
      }
      saveDatabase(db);
      res.status(502).json({ error: dispatch.error, payout: ledger });
      return;
    }
    ledger.openpayPayoutId = dispatch.payout.id;
    ledger.openpayProvider = dispatch.payout.provider || null;
    ledger.status = dispatch.payout.status === 'pending' ? 'processing' : dispatch.payout.status;
  }
  ledger.approvedBy = req.adminUser!.email;
  ledger.approvedAt = new Date().toISOString();
  ledger.updatedAt = new Date().toISOString();
  if (winner) {
    winner.openpayPayoutId = ledger.openpayPayoutId;
    winner.openpayProvider = ledger.openpayProvider;
    winner.payoutStatus = ledger.status;
    if (ledger.status === 'success') {
      winner.claimStatus = 'fulfilled';
      winner.payoutCompletedAt = ledger.updatedAt;
    }
  }
  appendAudit(db, {
    organizationId: ledger.organizationId,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'PAYOUT_APPROVED',
    entityType: 'payout',
    entityId: ledger.id,
    detail: `Approved payout ${ledger.amount} ${ledger.currency} to ${ledger.recipientName}.`,
  });
  saveDatabase(db);
  res.json({ payout: ledger });
});

app.post('/api/admin/payouts/:id/reject', requireAuth, requirePermission('admin:write'), async (req: AuthedRequest, res) => {
  const ledger = (db.payouts || []).find((p) => p.id === req.params.id);
  if (!ledger) {
    res.status(404).json({ error: 'Payout record not found' });
    return;
  }
  const reason = String(req.body?.reason || 'Rejected by administrator').slice(0, 200);
  const settings = db.payoutConfig || buildDefaultOpenPaySettings();
  if (ledger.openpayPayoutId) {
    try {
      await rejectOpenPayPayoutRemote(settings, ledger.openpayPayoutId, reason);
    } catch {
      // still record local cancellation
    }
  }
  ledger.status = 'cancelled';
  ledger.failureReason = reason;
  ledger.updatedAt = new Date().toISOString();
  const winner = db.winners.find((w) => w.id === ledger.winnerId);
  if (winner) {
    winner.payoutStatus = 'cancelled';
    winner.payoutError = reason;
  }
  saveDatabase(db);
  res.json({ payout: ledger });
});

app.post('/api/admin/payouts/:id/cancel', requireAuth, requirePermission('admin:write'), async (req: AuthedRequest, res) => {
  const ledger = (db.payouts || []).find((p) => p.id === req.params.id);
  if (!ledger) {
    res.status(404).json({ error: 'Payout record not found' });
    return;
  }
  const reason = String(req.body?.reason || 'Cancelled by administrator').slice(0, 200);
  const settings = db.payoutConfig || buildDefaultOpenPaySettings();
  if (ledger.openpayPayoutId) {
    try {
      await cancelOpenPayPayoutRemote(settings, ledger.openpayPayoutId, reason);
    } catch {
      // keep local state synchronized
    }
  }
  ledger.status = 'cancelled';
  ledger.failureReason = reason;
  ledger.updatedAt = new Date().toISOString();
  const winner = db.winners.find((w) => w.id === ledger.winnerId);
  if (winner) winner.payoutStatus = 'cancelled';
  saveDatabase(db);
  res.json({ payout: ledger });
});

app.patch('/api/member/payout-account', requireMemberAuth, (req: MemberAuthedRequest, res) => {
  const user = db.users.find((u) => u.id === req.memberId);
  if (!user) {
    res.status(404).json({ error: 'Member not found' });
    return;
  }
  const schema = z.object({
    preferredRail: z.enum(['fiat', 'crypto']),
    fiatCurrency: z.string().max(8).optional(),
    bankCode: z.string().max(24).optional(),
    bankName: z.string().max(80).optional(),
    accountNumber: z.string().max(34).optional(),
    accountName: z.string().max(100).optional(),
    cryptoAsset: z.string().max(10).optional(),
    cryptoNetwork: z.string().max(20).optional(),
    walletAddress: z.string().max(128).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid payout destination details.' });
    return;
  }
  const d = parsed.data;
  if (d.preferredRail === 'fiat') {
    const acct = (d.accountNumber || '').replace(/\s+/g, '');
    if (!d.bankCode?.trim() || acct.length < 6) {
      res.status(400).json({ error: 'Provide a valid bank code and account number.' });
      return;
    }
  } else {
    const net = (d.cryptoNetwork || 'TRC20').toUpperCase();
    const addr = (d.walletAddress || '').trim();
    if (!validateCryptoAddress(addr, net)) {
      res.status(400).json({ error: `Enter a valid ${net} wallet address.` });
      return;
    }
  }
  const now = new Date().toISOString();
  user.payoutAccount = {
    ...(user.payoutAccount || {}),
    preferredRail: d.preferredRail,
    fiatCurrency: d.fiatCurrency?.toUpperCase() || user.payoutAccount?.fiatCurrency || 'USD',
    bankCode: d.bankCode?.trim() || user.payoutAccount?.bankCode,
    bankName: d.bankName?.trim() || user.payoutAccount?.bankName,
    accountNumber: d.accountNumber?.replace(/\s+/g, '') || user.payoutAccount?.accountNumber,
    accountName: d.accountName?.trim() || user.payoutAccount?.accountName || `${user.firstName} ${user.lastName}`,
    cryptoAsset: d.cryptoAsset?.toUpperCase() || user.payoutAccount?.cryptoAsset || 'USDT',
    cryptoNetwork: d.cryptoNetwork?.toUpperCase() || user.payoutAccount?.cryptoNetwork || 'TRC20',
    walletAddress: d.walletAddress?.trim() || user.payoutAccount?.walletAddress,
    updatedAt: now,
  };
  const fraud = evaluateFraudForUser(db, user, db.fraudRules);
  user.riskScore = Math.max(user.riskScore, fraud.riskScore);
  if (fraud.riskScore >= db.fraudRules.autoFlagRiskScore && !db.investigations.some((i) => i.userId === user.id && i.status === 'open')) {
    const sigIds: string[] = [];
    for (const s of fraud.signals) {
      const sid = `sig_${crypto.randomUUID().slice(0, 8)}`;
      sigIds.push(sid);
      db.fraudSignals.push({
        id: sid,
        organizationId: user.organizationId,
        userId: user.id,
        signalType: s.signalType,
        severity: s.severity,
        riskPoints: s.riskPoints,
        summary: s.summary,
        evidence: { source: 'member_payout_account' },
        detectedAt: now,
      });
    }
    db.investigations.unshift({
      id: `inv_${crypto.randomUUID().slice(0, 8)}`,
      organizationId: user.organizationId,
      userId: user.id,
      status: 'open',
      compositeRiskScore: user.riskScore,
      signalIds: sigIds,
      createdAt: now,
      updatedAt: now,
    });
  }
  saveDatabase(db);
  res.json({ payoutAccount: toSafePayoutAccount(user.payoutAccount) });
});

app.get('/api/member/payouts', requireMemberAuth, (req: MemberAuthedRequest, res) => {
  const list = (db.payouts || [])
    .filter((p) => p.userId === req.memberId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map((p) => ({
      id: p.id,
      campaignName: p.campaignName,
      rail: p.rail,
      currency: p.currency,
      network: p.network,
      amount: p.amount,
      destinationSummary: p.destinationSummary,
      status: p.status,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    }));
  res.json({ payouts: list });
});

// Signed Webhook Receiver for OpenPay (@fiatden/openpay) payout lifecycle events
app.post('/api/webhooks/openpay', (req: Request & { rawBody?: string }, res: Response) => {
  const settings = db.payoutConfig || buildDefaultOpenPaySettings();
  const runtime = getOpenPayRuntimeConfig(settings);
  if (!runtime.webhookSecret) {
    res.status(503).json({ error: 'OpenPay webhook secret is not configured.' });
    return;
  }
  const rawBody = req.rawBody || '';
  const sigV1 = req.headers[WEBHOOK_SIGNATURE_V1_HEADER.toLowerCase()] as string | undefined;
  const sigLegacy = req.headers[WEBHOOK_SIGNATURE_HEADER.toLowerCase()] as string | undefined;
  const ts = req.headers[WEBHOOK_TIMESTAMP_HEADER.toLowerCase()] as string | undefined;
  const sig = sigV1 || sigLegacy;

  const valid = verifyOpenPayWebhookSignature(rawBody, sig, runtime.webhookSecret, {
    timestamp: ts,
    toleranceSeconds: 300,
  });
  if (!valid) {
    res.status(400).json({ error: 'Invalid OpenPay webhook signature.' });
    return;
  }
  try {
    const evt = JSON.parse(rawBody || '{}') as { type?: string; data?: Record<string, any> };
    const remoteId = evt.data?.id as string | undefined;
    const reference = evt.data?.reference as string | undefined;
    const idempotencyKey = evt.data?.idempotency_key as string | undefined;
    const now = new Date().toISOString();

    // Handle pool funding charge settlement from OpenPay
    if (evt.type === 'charge.success' || evt.type === 'charge.succeeded') {
      const fundedCampaign = db.campaigns.find(
        (c) =>
          (reference && c.poolFundingReference === reference) ||
          (evt.data?.metadata?.campaign_id && c.id === evt.data.metadata.campaign_id)
      );
      if (fundedCampaign && fundedCampaign.poolFundingStatus !== 'funded') {
        const cur = fundedCampaign.poolFundingCurrency || fundedCampaign.payoutCurrency || 'USD';
        const decimals = getCurrencyMeta(cur).decimals;
        const rawAmt = Number(evt.data?.amount || 0);
        const majorAmt = rawAmt > 0 ? Number((rawAmt / Math.pow(10, decimals)).toFixed(Math.min(6, decimals))) : fundedCampaign.budgetUsd;
        fundedCampaign.poolFundingStatus = 'funded';
        fundedCampaign.poolFundedAmount = majorAmt;
        fundedCampaign.poolRemainingAmount = majorAmt;
        fundedCampaign.poolFundedAt = now;
        fundedCampaign.poolFundingProvider = String(evt.data?.provider || 'openpay');
        fundedCampaign.updatedAt = now;
        appendAudit(db, {
          organizationId: fundedCampaign.organizationId,
          actorId: 'webhook_openpay',
          actorLabel: 'openpay:webhook',
          action: 'POOL_FUNDED_CONFIRMED',
          entityType: 'campaign',
          entityId: fundedCampaign.id,
          detail: `OpenPay confirmed pool funding of ${majorAmt} ${cur} (ref: ${reference || 'n/a'}).`,
        });
        saveDatabase(db);
      }
    }

    const ledger = (db.payouts || []).find(
      (p) => (remoteId && p.openpayPayoutId === remoteId) || (idempotencyKey && p.idempotencyKey === idempotencyKey)
    );
    if (ledger) {
      const winner = db.winners.find((w) => w.id === ledger.winnerId);
      const campaign = db.campaigns.find((c) => c.id === ledger.campaignId);
      const wasSuccess = ledger.status === 'success';
      if (evt.type === 'payout.success' || evt.type === 'payout.succeeded') {
        ledger.status = 'success';
        ledger.failureReason = null;
        if (winner) {
          winner.payoutStatus = 'success';
          winner.claimStatus = 'fulfilled';
          winner.payoutCompletedAt = now;
        }
        if (campaign && !wasSuccess && typeof campaign.poolRemainingAmount === 'number') {
          campaign.poolRemainingAmount = Math.max(0, Number((campaign.poolRemainingAmount - ledger.amount).toFixed(6)));
          if (campaign.poolRemainingAmount <= 0) {
            campaign.poolFundingStatus = 'exhausted';
          }
          campaign.updatedAt = now;
        }
      } else if (evt.type === 'payout.failed') {
        ledger.status = 'failed';
        ledger.failureReason = String(evt.data?.reason || 'Transfer failed at provider');
        if (winner) {
          winner.payoutStatus = 'failed';
          winner.payoutError = ledger.failureReason;
        }
      } else if (evt.type === 'payout.processing') {
        ledger.status = 'processing';
        if (winner) winner.payoutStatus = 'processing';
      } else if (evt.type === 'payout.cancelled') {
        ledger.status = 'cancelled';
        if (winner) winner.payoutStatus = 'cancelled';
      }
      ledger.updatedAt = now;
      saveDatabase(db);
    }
    res.status(200).json({ received: true });
  } catch {
    res.status(400).json({ error: 'Malformed OpenPay webhook payload' });
  }
});

// =========================================================================
// CAMPAIGN POOL FUNDING & AUTOMATIC WINNER SETTLEMENT
// =========================================================================
const settlingCampaignIds = new Set<string>();

async function settleCampaignPool(
  campaign: Campaign,
  actorLabel: string,
  opts?: { forceDrawCount?: number }
): Promise<{
  settled: boolean;
  drawnCount: number;
  creditedCount: number;
  queuedCount: number;
  failedCount: number;
  results: { winnerId: string; winnerName: string; status: string; amount: number; currency: string; error?: string }[];
}> {
  if (settlingCampaignIds.has(campaign.id)) {
    return { settled: false, drawnCount: 0, creditedCount: 0, queuedCount: 0, failedCount: 0, results: [] };
  }
  settlingCampaignIds.add(campaign.id);
  try {
    const now = new Date().toISOString();
    const settings = db.payoutConfig || buildDefaultOpenPaySettings();
    const rail = campaign.payoutRail || 'none';
    const hasMonetaryRail = rail === 'fiat' || rail === 'crypto';
    const defaultCurrency =
      campaign.poolFundingCurrency ||
      campaign.payoutCurrency ||
      (rail === 'crypto' ? settings.defaultCryptoAsset : settings.defaultFiatCurrency);
    const defaultNetwork = rail === 'crypto' ? (campaign.payoutNetwork || settings.defaultCryptoNetwork) : undefined;

    campaign.status = 'ended';
    campaign.updatedAt = now;

    // 1. Fairly draw winners for unfilled reward slots using the pool's configured intelligence algorithm
    const existingWinnersForCamp = db.winners.filter((w) => w.campaignId === campaign.id);
    const policy = resolveDrawPolicy(campaign);
    const totalRewardSlots =
      opts?.forceDrawCount ??
      Math.max(
        policy.winnerCount,
        campaign.rewards.reduce((sum, r) => sum + Math.max(1, r.quantity || 1), 0)
      );
    const slotsToFill = Math.max(0, totalRewardSlots - existingWinnersForCamp.length);
    let drawnCount = 0;

    if (slotsToFill > 0) {
      const drawResult = selectFairWinners(db, campaign, {
        count: slotsToFill,
        policyOverride: { ...policy, winnerCount: slotsToFill },
        skipExistingRewardsOffset: existingWinnersForCamp.length,
      });
      if (drawResult.selected.length > 0) {
        const { pickedWinners, runRecord } = recordDrawRunAndWinners(campaign, actorLabel, drawResult);
        drawnCount = pickedWinners.length;
        appendAudit(db, {
          organizationId: campaign.organizationId,
          actorId: null,
          actorLabel,
          action: 'CAMPAIGN_FAIR_DRAW_SETTLED',
          entityType: 'campaign',
          entityId: campaign.id,
          detail: `Auto-drawn ${drawnCount} winner(s) via ${runRecord.algorithmMode} (batch ${runRecord.id}, ${runRecord.fairnessMetrics.distinctRegionsAwarded} regions, ${runRecord.fairnessMetrics.zeroWinRegionWinners} zero-win region).`,
        });
      }
    }

    // 2. Automatically credit every winner on funded fiat/crypto pools using their pre-submitted credentials
    let creditedCount = 0;
    let queuedCount = 0;
    let failedCount = 0;
    const results: { winnerId: string; winnerName: string; status: string; amount: number; currency: string; error?: string }[] = [];

    if (hasMonetaryRail) {
      const winners = db.winners.filter((w) => w.campaignId === campaign.id);
      if (!db.payouts) db.payouts = [];

      for (const winner of winners) {
        if (winner.payoutStatus === 'success' || winner.payoutStatus === 'processing') continue;
        const user = db.users.find((u) => u.id === winner.userId);
        const currency = (winner.payoutCurrency || defaultCurrency).toUpperCase();
        const network = rail === 'crypto' ? (winner.payoutNetwork || defaultNetwork) : undefined;
        const amount = Number(winner.payoutAmount ?? campaign.rewards[0]?.unitValueUsd ?? 0);

        if (!user || amount <= 0) {
          winner.payoutStatus = 'failed';
          winner.payoutError = !user ? 'Winner account not found.' : 'Prize amount is zero.';
          failedCount += 1;
          results.push({ winnerId: winner.id, winnerName: winner.winnerName, status: 'failed', amount, currency, error: winner.payoutError });
          continue;
        }

        const acctCheck = hasMatchingPayoutAccount(user.payoutAccount, rail, network);
        if (!acctCheck.ok) {
          winner.payoutStatus = 'awaiting_destination';
          winner.payoutError = acctCheck.reason;
          queuedCount += 1;
          results.push({ winnerId: winner.id, winnerName: winner.winnerName, status: 'awaiting_destination', amount, currency, error: acctCheck.reason });
          continue;
        }

        if (campaign.poolFundingStatus === 'funded' && typeof campaign.poolRemainingAmount === 'number' && amount > campaign.poolRemainingAmount) {
          winner.payoutStatus = 'failed';
          winner.payoutError = `Insufficient remaining pool balance (${campaign.poolRemainingAmount} ${currency}).`;
          failedCount += 1;
          results.push({ winnerId: winner.id, winnerName: winner.winnerName, status: 'failed', amount, currency, error: winner.payoutError });
          continue;
        }

        const idempotencyKey = `auto_${campaign.id}_${winner.id}`;
        let ledger = db.payouts.find((p) => p.idempotencyKey === idempotencyKey);
        const amountUsdEstimate = approxUsdValue(amount, currency);
        if (!ledger) {
          ledger = {
            id: `pay_${crypto.randomUUID().slice(0, 8)}`,
            organizationId: campaign.organizationId,
            campaignId: campaign.id,
            campaignName: campaign.name,
            winnerId: winner.id,
            userId: user.id,
            recipientName: winner.winnerName,
            rail,
            currency,
            network,
            amount,
            amountMinor: toMinorUnits(amount, currency),
            amountUsdEstimate,
            destinationSummary: summarizeDestination(user.payoutAccount!, rail),
            destinationKeyHash: hashPayoutDestination(user.payoutAccount!, rail),
            status: 'processing',
            openpayPayoutId: null,
            openpayProvider: null,
            idempotencyKey,
            fxRateApplied: null,
            failureReason: null,
            createdAt: now,
            updatedAt: now,
          };
          db.payouts.unshift(ledger);
        }

        if (campaign.poolFundingStatus !== 'funded') {
          ledger.status = 'awaiting_approval';
          ledger.failureReason = 'Campaign pool is not funded yet.';
          winner.payoutStatus = 'awaiting_approval';
          winner.payoutError = ledger.failureReason;
          queuedCount += 1;
          results.push({ winnerId: winner.id, winnerName: winner.winnerName, status: 'awaiting_approval', amount, currency, error: ledger.failureReason });
          continue;
        }

        if (settings.requireTruemoiForPayout && user.verificationStatus === 'unverified') {
          ledger.status = 'awaiting_approval';
          ledger.failureReason = 'Winner requires identity verification before payout.';
          winner.payoutStatus = 'awaiting_approval';
          winner.payoutError = ledger.failureReason;
          queuedCount += 1;
          results.push({ winnerId: winner.id, winnerName: winner.winnerName, status: 'awaiting_approval', amount, currency, error: ledger.failureReason });
          continue;
        }

        if (amountUsdEstimate > settings.approvalThresholdUsd) {
          ledger.status = 'awaiting_approval';
          ledger.failureReason = `Exceeds auto-payout threshold ($${settings.approvalThresholdUsd}).`;
          winner.payoutStatus = 'awaiting_approval';
          winner.payoutError = ledger.failureReason;
          queuedCount += 1;
          results.push({ winnerId: winner.id, winnerName: winner.winnerName, status: 'awaiting_approval', amount, currency, error: ledger.failureReason });
          continue;
        }

        const dispatch = await dispatchOpenPayPayout({
          settings,
          amountMajor: amount,
          currency,
          rail,
          network,
          destination: user.payoutAccount!,
          narration: `${campaign.name} — auto prize payout (${winner.rewardTitle})`,
          idempotencyKey,
        });

        if (!dispatch.ok) {
          ledger.status = 'failed';
          ledger.failureReason = dispatch.error;
          winner.payoutStatus = 'failed';
          winner.payoutError = dispatch.error;
          failedCount += 1;
          results.push({ winnerId: winner.id, winnerName: winner.winnerName, status: 'failed', amount, currency, error: dispatch.error });
          continue;
        }

        const remote = dispatch.payout;
        ledger.openpayPayoutId = remote.id;
        ledger.openpayProvider = remote.provider || null;
        ledger.status = remote.status === 'pending' ? 'processing' : remote.status;
        ledger.updatedAt = new Date().toISOString();
        winner.openpayPayoutId = remote.id;
        winner.openpayProvider = remote.provider || null;
        winner.payoutStatus = ledger.status;
        winner.payoutError = null;
        winner.payoutInitiatedAt = now;

        if (remote.status === 'success') {
          winner.claimStatus = 'fulfilled';
          winner.payoutCompletedAt = ledger.updatedAt;
          if (typeof campaign.poolRemainingAmount === 'number') {
            campaign.poolRemainingAmount = Math.max(0, Number((campaign.poolRemainingAmount - amount).toFixed(6)));
            if (campaign.poolRemainingAmount <= 0) campaign.poolFundingStatus = 'exhausted';
          }
          creditedCount += 1;
        } else {
          queuedCount += 1;
        }
        results.push({ winnerId: winner.id, winnerName: winner.winnerName, status: ledger.status, amount, currency });
      }
    }

    campaign.settledAt = now;
    appendAudit(db, {
      organizationId: campaign.organizationId,
      actorId: actorLabel,
      actorLabel,
      action: 'POOL_SETTLED',
      entityType: 'campaign',
      entityId: campaign.id,
      detail: `Closed and settled "${campaign.name}": ${drawnCount} winner(s) drawn, ${creditedCount} credited immediately, ${queuedCount} queued/processing, ${failedCount} failed.`,
    });
    saveDatabase(db);
    return { settled: true, drawnCount, creditedCount, queuedCount, failedCount, results };
  } finally {
    settlingCampaignIds.delete(campaign.id);
  }
}

app.post('/api/campaigns/:id/fund', requireAuth, requirePermission('campaigns:write'), async (req: AuthedRequest, res) => {
  const campaign = db.campaigns.find((c) => c.id === req.params.id);
  if (!campaign || !canAccessOrg(req, campaign.organizationId)) {
    res.status(404).json({ error: 'Campaign not found' });
    return;
  }
  const rail = campaign.payoutRail || 'none';
  if (rail === 'none') {
    res.status(400).json({ error: 'Non-monetary campaigns do not require pool funding.' });
    return;
  }
  const schema = z.object({
    mode: z.enum(['openpay', 'verify_charge', 'escrow_confirmed']),
    amount: z.number().positive().optional(),
    currency: z.string().max(12).optional(),
    fundingReference: z.string().max(120).optional(),
    activateAfterFunding: z.boolean().default(true),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid funding request.' });
    return;
  }
  const settings = db.payoutConfig || buildDefaultOpenPaySettings();
  const rewardTotal = campaign.rewards.reduce((s, r) => s + (r.payoutAmount ?? r.unitValueUsd) * r.quantity, 0);
  const amount = Number(parsed.data.amount || rewardTotal || campaign.budgetUsd || 0);
  const currency = (parsed.data.currency || campaign.payoutCurrency || (rail === 'crypto' ? 'USDT' : 'USD')).toUpperCase();
  const now = new Date().toISOString();

  if (parsed.data.mode === 'openpay') {
    if (amount <= 0) {
      res.status(400).json({ error: 'Enter a positive pool funding amount.' });
      return;
    }
    const baseOrigin = (process.env.APP_URL || '').trim().replace(/\/$/, '') || `${req.protocol}://${req.get('host')}`;
    const chargeRes = await createPoolFundingCharge({
      settings,
      amountMajor: amount,
      currency,
      email: req.adminUser!.email,
      customerName: req.adminUser!.fullName || req.adminUser!.email,
      campaignId: campaign.id,
      campaignName: campaign.name,
      callbackUrl: `${baseOrigin}/admin`,
      idempotencyKey: `fund_${campaign.id}_${Date.now()}`,
    });
    if (!chargeRes.ok) {
      res.status(503).json({ error: chargeRes.error });
      return;
    }
    campaign.poolFundingStatus = chargeRes.status === 'success' ? 'funded' : 'pending_funding';
    campaign.poolFundingRail = rail;
    campaign.poolFundingCurrency = currency;
    campaign.poolFundingReference = chargeRes.reference;
    campaign.poolFundingCheckoutUrl = chargeRes.checkoutUrl;
    campaign.poolFundingProvider = chargeRes.provider;
    if (chargeRes.status === 'success') {
      campaign.poolFundedAmount = amount;
      campaign.poolRemainingAmount = amount;
      campaign.poolFundedAt = now;
      if (parsed.data.activateAfterFunding) campaign.status = 'active';
    }
    campaign.updatedAt = now;
    saveDatabase(db);
    res.json({ campaign, checkoutUrl: chargeRes.checkoutUrl, reference: chargeRes.reference, status: chargeRes.status });
    return;
  }

  if (parsed.data.mode === 'verify_charge') {
    const ref = parsed.data.fundingReference || campaign.poolFundingReference;
    if (!ref) {
      res.status(400).json({ error: 'No OpenPay funding reference found for this campaign.' });
      return;
    }
    const check = await verifyPoolFundingCharge(settings, ref);
    if (!check.ok) {
      res.status(502).json({ error: check.error });
      return;
    }
    if (check.status === 'success') {
      const decimals = getCurrencyMeta(check.currency || currency).decimals;
      const majorAmt = Number((check.amount / Math.pow(10, decimals)).toFixed(Math.min(6, decimals)));
      campaign.poolFundingStatus = 'funded';
      campaign.poolFundedAmount = majorAmt;
      campaign.poolRemainingAmount = majorAmt;
      campaign.poolFundingCurrency = (check.currency || currency).toUpperCase();
      campaign.poolFundingProvider = check.provider;
      campaign.poolFundedAt = now;
      if (parsed.data.activateAfterFunding) campaign.status = 'active';
      campaign.updatedAt = now;
      appendAudit(db, {
        organizationId: campaign.organizationId,
        actorId: req.adminUser!.id,
        actorLabel: req.adminUser!.email,
        action: 'POOL_FUNDED_VERIFIED',
        entityType: 'campaign',
        entityId: campaign.id,
        detail: `Verified OpenPay pool funding of ${majorAmt} ${campaign.poolFundingCurrency} (ref: ${ref}).`,
      });
      saveDatabase(db);
    }
    res.json({ campaign, chargeStatus: check.status });
    return;
  }

  // escrow_confirmed: requires explicit external deposit/tx reference (admin:write)
  if (!req.adminUser || !ROLE_PERMISSIONS[req.adminUser.role]?.includes('admin:write')) {
    res.status(403).json({ error: 'Admin permission required to confirm manual escrow funding.' });
    return;
  }
  const ref = parsed.data.fundingReference?.trim();
  if (!ref || ref.length < 4 || amount <= 0) {
    res.status(400).json({ error: 'Provide a valid pool amount and bank/on-chain deposit reference.' });
    return;
  }
  campaign.poolFundingStatus = 'funded';
  campaign.poolFundingRail = rail;
  campaign.poolFundingCurrency = currency;
  campaign.poolFundedAmount = amount;
  campaign.poolRemainingAmount = amount;
  campaign.poolFundingReference = ref;
  campaign.poolFundingProvider = rail === 'crypto' ? 'onchain_escrow' : 'bank_escrow';
  campaign.poolFundedAt = now;
  if (parsed.data.activateAfterFunding) campaign.status = 'active';
  campaign.updatedAt = now;
  appendAudit(db, {
    organizationId: campaign.organizationId,
    actorId: req.adminUser.id,
    actorLabel: req.adminUser.email,
    action: 'POOL_FUNDED_ESCROW',
    entityType: 'campaign',
    entityId: campaign.id,
    detail: `Confirmed ${rail.toUpperCase()} escrow funding of ${amount} ${currency} (ref: ${ref}).`,
  });
  saveDatabase(db);
  res.json({ campaign });
});

app.post('/api/campaigns/:id/settle', requireAuth, requirePermission('campaigns:write'), async (req: AuthedRequest, res) => {
  const campaign = db.campaigns.find((c) => c.id === req.params.id);
  if (!campaign || !canAccessOrg(req, campaign.organizationId)) {
    res.status(404).json({ error: 'Campaign not found' });
    return;
  }
  const outcome = await settleCampaignPool(campaign, req.adminUser!.email, {
    forceDrawCount: typeof req.body?.drawCount === 'number' ? Math.max(1, Math.floor(req.body.drawCount)) : undefined,
  });
  res.json({ campaign, ...outcome });
});

// =========================================================================
// VITE DEV MIDDLEWARE / PRODUCTION STATIC FALLBACK
// =========================================================================
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve('./dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.use('/api', (_req, res) => {
        res.status(404).json({ error: 'API endpoint not found' });
      });
      app.get('/{*splat}', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }
  // Automatically draw & credit winners whenever a funded pool reaches its closing time or max entries
  const settlementTimer = setInterval(() => {
    const nowMs = Date.now();
    for (const c of db.campaigns) {
      if (c.status !== 'active' || c.settledAt || c.autoSettleOnEnd === false) continue;
      if (c.payoutRail !== 'fiat' && c.payoutRail !== 'crypto') continue;
      const endedByTime = new Date(c.endsAt).getTime() <= nowMs;
      const entryCount = db.entries.filter((e) => e.campaignId === c.id).length;
      const endedByCap = c.closeOnMaxEntries !== false && c.maxEntries > 0 && entryCount >= c.maxEntries;
      if (endedByTime || endedByCap) {
        c.closedReason = endedByCap ? 'capacity_reached' : 'time_ended';
        void settleCampaignPool(c, endedByCap ? 'system:capacity_reached' : 'system:time_ended');
      }
    }
  }, 30_000);
  settlementTimer.unref?.();

  if (isProd) {
    if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 16) {
      console.warn('[SECURITY] SESSION_SECRET is missing or short (<16 chars); using ephemeral key (sessions reset on restart).');
    }
    if (!process.env.AUDIENCE_CONTEXT_SECRET || process.env.AUDIENCE_CONTEXT_SECRET.length < 16) {
      console.warn('[CONFIG] AUDIENCE_CONTEXT_SECRET is missing or short (<16 chars); axc1 audience tokens use an ephemeral key.');
    }
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Argxi Audience server listening on http://localhost:${PORT}`);
  });

  const shutdown = (signal: string) => {
    console.info(`Received ${signal}; shutting down gracefully.`);
    clearInterval(settlementTimer);
    try {
      saveDatabase(db);
    } catch {
      // ignore flush error on shutdown
    }
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref?.();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer();
