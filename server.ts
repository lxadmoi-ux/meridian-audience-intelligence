import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import express, { type Request, type Response } from 'express';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';
import { loadDatabase, saveDatabase, appendAudit } from './server/store.ts';
import {
  createAuthMiddleware,
  generateApiKey,
  hashPassword,
  requirePermission,
  resolveOrganizationId,
  revokeToken,
  ROLE_PERMISSIONS,
  sha256Hex,
  signSessionToken,
  toSafeAdmin,
  verifyPassword,
  type AuthedRequest,
} from './server/auth.ts';
import {
  checkCampaignEligibility,
  computeAttribution,
  computeDashboardMetrics,
  computeGeoAggregations,
  DEFAULT_OPPORTUNITY_WEIGHTS,
  evaluateFraudForUser,
  previewSegment,
  simulateCampaign,
} from './server/engines.ts';
import { GEO_BY_ID, GEO_ENTITIES, INTEREST_TAXONOMY, getGeoBreadcrumb } from './server/geoData.ts';
import { generateReport, REPORT_CATALOG, reportToCsv } from './server/reports.ts';
import type {
  AdminRole,
  AudienceSegment,
  AudienceUser,
  Campaign,
  OpportunityWeights,
  SegmentRuleGroup,
} from './server/types.ts';

const app = express();
const PORT = Number(process.env.PORT || 3000);
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

// Security headers suitable for preview iframe & enterprise deployment
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const db = loadDatabase();
const requireAuth = createAuthMiddleware((id) => db.adminUsers.find((a) => a.id === id));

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
  res.json({
    ok: true,
    service: 'meridian-audience-intelligence',
    isDemonstrationData: db.meta.isDemonstrationData,
    datasetLabel: db.meta.datasetLabel,
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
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
  if (note) {
    note.read = true;
    saveDatabase(db);
  }
  res.json({ ok: true });
});

// =========================================================================
// GEOSPATIAL INTELLIGENCE (strictly separates first-party vs external data)
// =========================================================================
app.get('/api/geo/world', requireAuth, requirePermission('geo:read'), (req: AuthedRequest, res) => {
  const orgId = resolveOrganizationId(req, req.query.orgId as string | undefined);
  const rangeDays = Math.min(365, Math.max(7, Number(req.query.rangeDays) || 30));
  const level = (req.query.level as 'country' | 'admin1' | 'city') || 'country';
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
  res.json({
    level,
    parentId,
    rangeDays,
    rows,
    separationNotice: 'First-party registered platform audience and external population reference estimates are strictly separated.',
  });
});

app.get('/api/geo/entity/:id', requireAuth, requirePermission('geo:read'), (req: AuthedRequest, res) => {
  const orgId = resolveOrganizationId(req, req.query.orgId as string | undefined);
  const rangeDays = Math.min(365, Math.max(7, Number(req.query.rangeDays) || 30));
  const entity = GEO_BY_ID.get(req.params.id);
  if (!entity) {
    res.status(404).json({ error: 'Geographic entity not found' });
    return;
  }
  const level: 'country' | 'admin1' | 'city' =
    entity.level === 'continent' || entity.level === 'country'
      ? 'country'
      : entity.level === 'admin1' || entity.level === 'admin2'
        ? 'admin1'
        : 'city';
  const allAtLevel = computeGeoAggregations(db, orgId, level, null, rangeDays, DEFAULT_OPPORTUNITY_WEIGHTS, getCohortMinSize(orgId));
  const summary = allAtLevel.find((r) => r.geoId === entity.id) || null;
  const childLevel = entity.level === 'country' ? 'admin1' : entity.level === 'admin1' ? 'city' : null;
  const children = childLevel
    ? computeGeoAggregations(db, orgId, childLevel, entity.id, rangeDays, DEFAULT_OPPORTUNITY_WEIGHTS, getCohortMinSize(orgId))
    : [];

  const users = db.users.filter((u) => {
    if (orgId && u.organizationId !== orgId) return false;
    if (u.accountStatus === 'deleted') return false;
    if (entity.level === 'country') return u.countryId === entity.id;
    if (entity.level === 'admin1') return u.admin1Id === entity.id;
    return u.cityId === entity.id;
  });
  const ageMap = new Map<string, number>();
  const interestMap = new Map<string, number>();
  const channelMap = new Map<string, number>();
  for (const u of users) {
    ageMap.set(u.ageBracket, (ageMap.get(u.ageBracket) || 0) + 1);
    channelMap.set(u.registrationSource, (channelMap.get(u.registrationSource) || 0) + 1);
    for (const i of u.interests) interestMap.set(i, (interestMap.get(i) || 0) + 1);
  }
  const minCohort = getCohortMinSize(orgId);
  const suppressed = users.length > 0 && users.length < minCohort;

  const activeCampaignsHere = db.campaigns.filter(
    (c) => (!orgId || c.organizationId === orgId) && (c.targetGeoIds.includes(entity.id) || c.targetGeoIds.length === 0)
  );

  res.json({
    entity,
    breadcrumb: getGeoBreadcrumb(entity.id),
    summary,
    children,
    suppressed,
    cohortMinSize: minCohort,
    firstPartyBreakdowns: {
      ageBrackets: suppressed ? [] : Array.from(ageMap.entries()).map(([label, count]) => ({ label, count })),
      topInterests: suppressed ? [] : Array.from(interestMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([label, count]) => ({ label, count })),
      acquisitionChannels: suppressed ? [] : Array.from(channelMap.entries()).sort((a, b) => b[1] - a[1]).map(([label, count]) => ({ label, count })),
    },
    campaigns: activeCampaignsHere.map((c) => ({ id: c.id, name: c.name, status: c.status, category: c.category })),
  });
});

const opportunitySchema = z.object({
  orgId: z.string().optional(),
  level: z.enum(['country', 'admin1', 'city']).default('country'),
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
    .slice(0, 4);
  const countries = computeGeoAggregations(db, orgId, 'country', null, 30, DEFAULT_OPPORTUNITY_WEIGHTS, getCohortMinSize(orgId));
  const admin1 = computeGeoAggregations(db, orgId, 'admin1', null, 30, DEFAULT_OPPORTUNITY_WEIGHTS, getCohortMinSize(orgId));
  const cities = computeGeoAggregations(db, orgId, 'city', null, 30, DEFAULT_OPPORTUNITY_WEIGHTS, getCohortMinSize(orgId));
  const lookup = new Map([...countries, ...admin1, ...cities].map((r) => [r.geoId, r]));
  res.json({ locations: ids.map((id) => lookup.get(id)).filter(Boolean) });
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
    countryName: GEO_BY_ID.get(u.countryId)?.name || u.countryId,
    admin1Name: GEO_BY_ID.get(u.admin1Id)?.name || u.admin1Id,
    cityName: GEO_BY_ID.get(u.cityId)?.name || u.cityId,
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
      countryName: GEO_BY_ID.get(user.countryId)?.name || user.countryId,
      admin1Name: GEO_BY_ID.get(user.admin1Id)?.name || user.admin1Id,
      cityName: GEO_BY_ID.get(user.cityId)?.name || user.cityId,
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

function createAudienceProfile(input: z.infer<typeof createAudienceSchema>, orgId: string, provenance: string) {
  const city = GEO_BY_ID.get(input.cityId);
  if (!city || !city.parentId) throw new Error('Invalid city selection');
  const admin1 = GEO_BY_ID.get(city.parentId);
  const country = admin1?.parentId ? GEO_BY_ID.get(admin1.parentId) : undefined;
  if (!admin1 || !country) throw new Error('Incomplete geographic hierarchy');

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
    countryId: country.id,
    admin1Id: admin1.id,
    cityId: city.id,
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
  if (!parsed.success || !user) {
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
  if (!parsed.success || !user) {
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
      country: GEO_BY_ID.get(u.countryId)?.name || u.countryId,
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
  if (!seg) {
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
  if (!orig) {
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
  if (!seg) {
    res.status(404).json({ error: 'Segment not found' });
    return;
  }
  const preview = previewSegment(
    db.users.filter((u) => u.organizationId === seg.organizationId),
    seg.conditionTree,
    getCohortMinSize(seg.organizationId)
  );
  if (preview.suppressedByPrivacyThreshold) {
    res.status(403).json({ error: `Export blocked by k-anonymity cohort privacy threshold (min ${preview.cohortMinSize}).` });
    return;
  }
  const header = 'id,first_name,last_name,country,age_bracket,verification_status,marketing_consent,engagement_score';
  const rows = preview.matchingUsers
    .filter((u) => u.marketingConsent)
    .map((u) => `${u.id},${u.firstName},${u.lastName},${GEO_BY_ID.get(u.countryId)?.name || u.countryId},${u.ageBracket},${u.verificationStatus},${u.marketingConsent},${u.engagementScore}`);
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${seg.id}.csv"`);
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
      return {
        ...c,
        stats: {
          totalEntries: ce.length,
          verifiedEntries: ce.filter((e) => e.status === 'verified' || e.status === 'qualified').length,
          qualifiedEntries: ce.filter((e) => e.status === 'qualified').length,
          reviewEntries: ce.filter((e) => e.status === 'review').length,
          winnersCount: db.winners.filter((w) => w.campaignId === c.id).length,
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
    durationDays: z.number().int().min(1).max(365).default(30),
    maxEntries: z.number().int().min(10).default(5000),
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
      })
    ).default([]),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid campaign payload' });
    return;
  }
  const orgId = resolveOrganizationId(req, parsed.data.organizationId) || db.organizations[0].id;
  const now = new Date();
  const slugBase = parsed.data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
  const slug = `${slugBase}-${crypto.randomUUID().slice(0, 4)}`;
  const campaign: Campaign = {
    id: `cmp_${crypto.randomUUID().slice(0, 8)}`,
    organizationId: orgId,
    workspaceId: db.workspaces.find((w) => w.organizationId === orgId)?.id || db.workspaces[0].id,
    slug,
    name: parsed.data.name.trim(),
    description: parsed.data.description,
    category: parsed.data.category,
    status: parsed.data.status,
    segmentId: parsed.data.segmentId || null,
    targetGeoIds: parsed.data.targetGeoIds,
    accentColor: parsed.data.accentColor,
    eligibility: parsed.data.eligibility,
    rewards: parsed.data.rewards.map((r) => ({ ...r, id: `rwd_${crypto.randomUUID().slice(0, 6)}` })),
    budgetUsd: parsed.data.budgetUsd,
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
    detail: `Created ${campaign.category} campaign "${campaign.name}" (/c/${campaign.slug}).`,
  });
  saveDatabase(db);
  res.status(201).json({ campaign });
});

app.patch('/api/campaigns/:id/status', requireAuth, requirePermission('campaigns:write'), (req: AuthedRequest, res) => {
  const schema = z.object({ status: z.enum(['draft', 'scheduled', 'active', 'paused', 'ended']) });
  const parsed = schema.safeParse(req.body);
  const campaign = db.campaigns.find((c) => c.id === req.params.id);
  if (!parsed.success || !campaign) {
    res.status(404).json({ error: 'Campaign not found or invalid status' });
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

app.post('/api/campaigns/:id/select-winners', requireAuth, requirePermission('campaigns:write'), (req: AuthedRequest, res) => {
  const campaign = db.campaigns.find((c) => c.id === req.params.id);
  if (!campaign) {
    res.status(404).json({ error: 'Campaign not found' });
    return;
  }
  const existingWinners = new Set(db.winners.filter((w) => w.campaignId === campaign.id).map((w) => w.userId));
  const eligible = db.entries.filter(
    (e) => e.campaignId === campaign.id && e.status === 'qualified' && !existingWinners.has(e.userId)
  );
  if (!eligible.length) {
    res.status(400).json({ error: 'No additional verified & qualified entries available for winner selection.' });
    return;
  }
  const count = Math.min(eligible.length, Number(req.body?.count) || 1);
  const reward = campaign.rewards[0] || { id: 'rwd_default', title: 'Campaign Prize' };
  const picked = [];
  const pool = [...eligible];
  for (let i = 0; i < count; i++) {
    const idx = crypto.randomInt(0, pool.length);
    const entry = pool.splice(idx, 1)[0];
    const user = db.users.find((u) => u.id === entry.userId);
    if (!user) continue;
    const w = {
      id: `win_${crypto.randomUUID().slice(0, 8)}`,
      campaignId: campaign.id,
      rewardId: reward.id,
      rewardTitle: reward.title,
      entryId: entry.id,
      userId: user.id,
      winnerName: `${user.firstName} ${user.lastName}`,
      countryId: user.countryId,
      selectedAt: new Date().toISOString(),
      claimStatus: 'pending' as const,
    };
    db.winners.push(w);
    picked.push(w);
  }
  appendAudit(db, {
    organizationId: campaign.organizationId,
    actorId: req.adminUser!.id,
    actorLabel: req.adminUser!.email,
    action: 'CAMPAIGN_WINNERS_DRAWN',
    entityType: 'campaign',
    entityId: campaign.id,
    detail: `Selected ${picked.length} verified winner(s) via CSPRNG draw.`,
  });
  saveDatabase(db);
  res.json({ winners: picked });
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
      organizationName: org?.name || 'Meridian Partner',
    },
    geoCities: GEO_ENTITIES.filter((g) => g.level === 'city').map((c) => {
      const a1 = GEO_BY_ID.get(c.parentId || '');
      const co = GEO_BY_ID.get(a1?.parentId || '');
      return { id: c.id, label: `${c.name}, ${a1?.name || ''} (${co?.name || ''})`, countryId: co?.id, admin1Id: a1?.id };
    }),
    interests: INTEREST_TAXONOMY,
  });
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
  const schema = z.object({
    firstName: z.string().min(1).max(60),
    lastName: z.string().min(1).max(60),
    email: z.string().email(),
    phone: z.string().min(5).max(30),
    cityId: z.string(),
    age: z.number().int().min(13).max(110),
    interests: z.array(z.string()).default([]),
    marketingConsent: z.boolean(),
    guardianConsent: z.boolean().optional(),
    referralCode: z.string().optional().nullable(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Please complete all required fields.' });
    return;
  }
  const city = GEO_BY_ID.get(parsed.data.cityId);
  const admin1 = city?.parentId ? GEO_BY_ID.get(city.parentId) : undefined;
  const country = admin1?.parentId ? GEO_BY_ID.get(admin1.parentId) : undefined;
  if (!city || !admin1 || !country) {
    res.status(400).json({ error: 'Please select a valid location.' });
    return;
  }

  const eligibility = checkCampaignEligibility(campaign, {
    age: parsed.data.age,
    countryId: country.id,
    admin1Id: admin1.id,
    cityId: city.id,
    verificationStatus: 'email_verified',
    marketingConsent: parsed.data.marketingConsent,
    guardianConsent: parsed.data.guardianConsent,
    previousCampaignIds: [],
  });
  if (!eligibility.eligible) {
    res.status(400).json({ error: eligibility.reasons.join(' '), reasons: eligibility.reasons });
    return;
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();
  let user = db.users.find((u) => u.organizationId === campaign.organizationId && u.email === normalizedEmail && u.accountStatus !== 'deleted');
  let personalRefCode = '';
  if (!user) {
    const created = createAudienceProfile(
      {
        firstName: parsed.data.firstName,
        lastName: parsed.data.lastName,
        email: normalizedEmail,
        phone: parsed.data.phone,
        cityId: city.id,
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
    geoId: city.id,
    properties: { entryStatus: entry.status },
    occurredAt: entry.enteredAt,
  });
  saveDatabase(db);
  res.status(201).json({
    ok: true,
    entryId: entry.id,
    status: entry.status,
    referralCode: personalRefCode,
    shareUrl: `/c/${campaign.slug}?ref=${personalRefCode}`,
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
      country: GEO_BY_ID.get(u.countryId)?.name || u.countryId,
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

  // Monthly registration cohort retention matrix
  const cohorts = ['Month -3', 'Month -2', 'Month -1', 'Current'].map((label, idx) => {
    const startDays = (3 - idx) * 30;
    const endDays = startDays + 30;
    const grp = users.filter((u) => {
      const d = (Date.now() - new Date(u.registeredAt).getTime()) / 86_400_000;
      return d >= startDays && d < endDays;
    });
    const d7 = grp.filter((u) => (new Date(u.lastActiveAt).getTime() - new Date(u.registeredAt).getTime()) >= 0 && u.engagementScore >= 25).length;
    const d30 = grp.filter((u) => u.engagementScore >= 45).length;
    const d60 = grp.filter((u) => u.engagementScore >= 65).length;
    return {
      cohort: label,
      size: grp.length,
      w1Pct: grp.length ? Number(((d7 / grp.length) * 100).toFixed(0)) : 0,
      d30Pct: grp.length ? Number(((d30 / grp.length) * 100).toFixed(0)) : 0,
      d60Pct: grp.length ? Number(((d60 / grp.length) * 100).toFixed(0)) : 0,
    };
  });

  const dashboard = computeDashboardMetrics(db, orgId, 30);
  res.json({
    clusters,
    cohorts,
    anomalies: dashboard.anomalies,
    forecastNext30Days: {
      projectedNewUsers: Math.round(dashboard.kpis.newUsers * (1 + Math.max(-0.2, Math.min(0.45, dashboard.kpis.growthPct / 100)))),
      baselineNewUsers30d: dashboard.kpis.newUsers,
      growthAssumptionPct: Number(Math.max(-20, Math.min(45, dashboard.kpis.growthPct)).toFixed(1)),
      disclosure: 'Simple linear trend projection anchored to the trailing 30-day cohort velocity.',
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
        'You are Meridian Analytics Assistant. Answer strictly using the provided aggregated JSON metrics. Never fabricate user counts or claim live external census figures are platform users. Always cite specific numbers, date ranges, and data limitations.',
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
        country: u ? GEO_BY_ID.get(u.countryId)?.name || u.countryId : '—',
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
  if (!parsed.success || !c) {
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
    res.setHeader('Content-Disposition', `attachment; filename="meridian-${report.reportKey}.csv"`);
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
    scopes: z.array(z.enum(['events:write', 'audience:read', 'segments:read', 'campaigns:read'])).min(1),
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
  if (!k) {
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

app.post('/api/admin/webhooks', requireAuth, requirePermission('admin:write'), (req: AuthedRequest, res) => {
  const schema = z.object({ name: z.string().min(2), url: z.string().url(), events: z.array(z.string()).min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid webhook name, URL, and event subscriptions are required.' });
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
  saveDatabase(db);
  res.status(201).json({ webhook: wh });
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
      app.get('/{*splat}', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Meridian server listening on http://localhost:${PORT}`);
  });
}

startServer();
