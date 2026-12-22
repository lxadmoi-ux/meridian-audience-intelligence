import crypto from 'node:crypto';
import type {
  AcquisitionChannel,
  AttributionModel,
  AudienceUser,
  Campaign,
  CampaignDrawPolicy,
  DrawAlgorithmMode,
  FraudRuleThresholds,
  GeographicEntity,
  OpportunityWeights,
  PlatformDatabase,
  SegmentRuleGroup,
  SegmentRuleLeaf,
} from './types.ts';
import {
  DISPOSABLE_EMAIL_DOMAINS,
  getAllGeoEntities,
  getDemographicEstimate,
  getGeoEntityById,
} from './geoData.ts';
import { hashPayoutDestination } from './openpay.ts';

const DAY_MS = 86_400_000;

export function daysSince(iso: string, nowMs = Date.now()): number {
  return Math.max(0, (nowMs - new Date(iso).getTime()) / DAY_MS);
}

/**
 * Recursive nested AND/OR segmentation evaluator.
 */
function evaluateLeaf(
  user: AudienceUser,
  leaf: SegmentRuleLeaf,
  nowMs: number,
  winStats?: Map<string, { totalWins: number; daysSinceLastWin: number }>
): boolean {
  let raw: unknown;
  switch (leaf.field) {
    case 'countryId': raw = user.countryId; break;
    case 'admin1Id': raw = user.admin1Id; break;
    case 'cityId': raw = user.cityId; break;
    case 'localityId': raw = user.localityId || ''; break;
    case 'age': raw = user.age; break;
    case 'genderVoluntary': raw = user.genderVoluntary; break;
    case 'interest': raw = user.interests; break;
    case 'verificationStatus': raw = user.verificationStatus; break;
    case 'truemoiVerificationStatus': raw = user.truemoiVerificationStatus || 'unverified'; break;
    case 'accountStatus': raw = user.accountStatus; break;
    case 'registrationSource': raw = user.registrationSource; break;
    case 'engagementScore': raw = user.engagementScore; break;
    case 'lastActiveDays': raw = daysSince(user.lastActiveAt, nowMs); break;
    case 'marketingConsent': raw = user.marketingConsent; break;
    case 'hasCampaignParticipation': raw = user.previousCampaignIds.length > 0; break;
    case 'referralContribution': raw = user.referralContribution; break;
    case 'riskScore': raw = user.riskScore; break;
    case 'totalWins': raw = winStats?.get(user.id)?.totalWins ?? 0; break;
    case 'daysSinceLastWin': raw = winStats?.get(user.id)?.daysSinceLastWin ?? 9999; break;
    case 'accountAgeDays': raw = Math.floor(daysSince(user.registeredAt, nowMs)); break;
    case 'hasPayoutAccount':
      raw = Boolean(
        user.payoutAccount &&
          ((user.payoutAccount.preferredRail === 'crypto' && user.payoutAccount.walletAddress) ||
            (user.payoutAccount.preferredRail === 'fiat' && user.payoutAccount.accountNumber && user.payoutAccount.bankCode))
      );
      break;
    default: return false;
  }

  let matched = false;
  const val = leaf.value;
  switch (leaf.operator) {
    case 'eq': matched = raw === val; break;
    case 'neq': matched = raw !== val; break;
    case 'in': matched = Array.isArray(val) && val.map(String).includes(String(raw)); break;
    case 'contains':
      if (Array.isArray(raw)) matched = raw.some((x) => String(x).toLowerCase() === String(val).toLowerCase());
      else matched = String(raw).toLowerCase().includes(String(val).toLowerCase());
      break;
    case 'gt': matched = Number(raw) > Number(val); break;
    case 'gte': matched = Number(raw) >= Number(val); break;
    case 'lt': matched = Number(raw) < Number(val); break;
    case 'lte': matched = Number(raw) <= Number(val); break;
    case 'between':
      if (Array.isArray(val) && val.length === 2) {
        matched = Number(raw) >= Number(val[0]) && Number(raw) <= Number(val[1]);
      }
      break;
    default: matched = false;
  }
  return leaf.negate ? !matched : matched;
}

export function evaluateSegmentNode(
  user: AudienceUser,
  node: SegmentRuleGroup | SegmentRuleLeaf,
  nowMs = Date.now(),
  winStats?: Map<string, { totalWins: number; daysSinceLastWin: number }>
): boolean {
  if (node.type === 'rule') return evaluateLeaf(user, node, nowMs, winStats);
  if (!node.children.length) return true;
  const result = node.combinator === 'AND'
    ? node.children.every((child) => evaluateSegmentNode(user, child, nowMs, winStats))
    : node.children.some((child) => evaluateSegmentNode(user, child, nowMs, winStats));
  return node.negate ? !result : result;
}

export interface SegmentPreviewResult {
  totalMatching: number;
  eligibleForActivation: number;
  excludedNoMarketingConsent: number;
  excludedFlaggedOrSuspended: number;
  suppressedByPrivacyThreshold: boolean;
  cohortMinSize: number;
  verifiedPct: number;
  avgEngagement: number;
  avgAcquisitionCostUsd: number;
  topCountries: { geoId: string; name: string; count: number }[];
  matchingUsers: AudienceUser[];
}

export function previewSegment(
  users: AudienceUser[],
  tree: SegmentRuleGroup,
  cohortMinSize = 5,
  nowMs = Date.now(),
  db?: PlatformDatabase
): SegmentPreviewResult {
  const nonDeleted = users.filter((u) => u.accountStatus !== 'deleted');
  const winStats = new Map<string, { totalWins: number; daysSinceLastWin: number }>();
  if (db?.winners?.length) {
    for (const w of db.winners) {
      const days = Math.floor(daysSince(w.selectedAt, nowMs));
      const cur = winStats.get(w.userId);
      if (!cur) {
        winStats.set(w.userId, { totalWins: 1, daysSinceLastWin: days });
      } else {
        cur.totalWins += 1;
        if (days < cur.daysSinceLastWin) cur.daysSinceLastWin = days;
      }
    }
  }
  const matched = nonDeleted.filter((u) => evaluateSegmentNode(u, tree, nowMs, winStats));
  const excludedFlaggedOrSuspended = matched.filter(
    (u) => u.accountStatus === 'suspended' || u.accountStatus === 'review'
  ).length;
  const eligible = matched.filter(
    (u) => u.marketingConsent && u.accountStatus !== 'suspended' && u.accountStatus !== 'review'
  );
  const excludedNoMarketingConsent = matched.filter((u) => !u.marketingConsent).length;
  const suppressed = matched.length > 0 && matched.length < cohortMinSize;

  const countryCounts = new Map<string, number>();
  for (const u of matched) {
    countryCounts.set(u.countryId, (countryCounts.get(u.countryId) || 0) + 1);
  }
  const topCountries = Array.from(countryCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([geoId, count]) => ({
      geoId,
      name: getGeoEntityById(geoId, db)?.name || geoId,
      count: suppressed ? 0 : count,
    }));

  const verifiedCount = matched.filter((u) => u.verificationStatus !== 'unverified').length;
  const avgEng = matched.length ? matched.reduce((s, u) => s + u.engagementScore, 0) / matched.length : 0;
  const avgCost = matched.length ? matched.reduce((s, u) => s + u.acquisitionCostUsd, 0) / matched.length : 0;

  return {
    totalMatching: suppressed ? 0 : matched.length,
    eligibleForActivation: suppressed ? 0 : eligible.length,
    excludedNoMarketingConsent: suppressed ? 0 : excludedNoMarketingConsent,
    excludedFlaggedOrSuspended: suppressed ? 0 : excludedFlaggedOrSuspended,
    suppressedByPrivacyThreshold: suppressed,
    cohortMinSize,
    verifiedPct: suppressed || !matched.length ? 0 : Number(((verifiedCount / matched.length) * 100).toFixed(1)),
    avgEngagement: suppressed ? 0 : Number(avgEng.toFixed(1)),
    avgAcquisitionCostUsd: suppressed ? 0 : Number(avgCost.toFixed(2)),
    topCountries,
    matchingUsers: suppressed ? [] : matched,
  };
}

export interface GeoMetricRow {
  geoId: string;
  name: string;
  level: GeographicEntity['level'];
  localLevelLabel: string;
  parentId: string | null;
  isoAlpha2?: string;
  isoNumeric?: string;
  lon: number;
  lat: number;
  isCustom?: boolean;
  childCount: number;
  activeCampaignCount: number;
  // First-party platform data (strictly separated)
  firstParty: {
    registeredUsers: number;
    verifiedUsers: number;
    verificationRatePct: number;
    truemoiVerifiedUsers: number;
    activeUsers: number;
    newUsersInPeriod: number;
    growthRatePct: number;
    avgEngagement: number;
    campaignParticipants: number;
    entriesCount: number;
    winnersCount: number;
    conversionRatePct: number;
    avgAcquisitionCostUsd: number;
    avgRiskScore: number;
    riskFlaggedCount: number;
    penetrationPctOfAddressable: number | null;
    suppressed: boolean;
  };
  // External demographic reference estimates
  externalEstimate: {
    estimatedPopulation: number;
    addressableAdultPopulation: number;
    medianAge: number;
    urbanSharePct: number;
    internetPenetrationPct: number;
    sourceName: string;
    sourceVintage: string;
    confidenceLevel: 'high' | 'medium' | 'low';
    coverageNote: string;
  } | null;
  opportunityScore: number;
}

export interface GeoGapSignal {
  geoId: string;
  name: string;
  level: GeographicEntity['level'];
  localLevelLabel: string;
  parentName: string | null;
  reason: 'zero_active_campaigns' | 'high_headroom' | 'strong_conversion_low_reach';
  headline: string;
  detail: string;
  opportunityScore: number;
  addressablePopulation: number | null;
  registeredUsers: number;
  activeCampaignCount: number;
  penetrationPct: number | null;
}

export interface GeoTrendPoint {
  date: string;
  registrations: number;
  verified: number;
  entries: number;
}

export const DEFAULT_OPPORTUNITY_WEIGHTS: OpportunityWeights = {
  population: 20,
  untappedHeadroom: 20,
  growthRate: 20,
  engagement: 15,
  conversionRate: 15,
  costEfficiency: 10,
};

export function matchesUserGeo(user: AudienceUser, entity: GeographicEntity): boolean {
  if (entity.level === 'country') return user.countryId === entity.id;
  if (entity.level === 'admin1') return user.admin1Id === entity.id;
  if (entity.level === 'city') return user.cityId === entity.id;
  if (entity.level === 'locality') return user.localityId === entity.id;
  return false;
}

export function computeGeoAggregations(
  db: PlatformDatabase,
  orgId: string | null,
  level: 'country' | 'admin1' | 'city' | 'locality',
  parentId?: string | null,
  rangeDays = 30,
  weights: OpportunityWeights = DEFAULT_OPPORTUNITY_WEIGHTS,
  cohortMinSize = 5
): GeoMetricRow[] {
  const nowMs = Date.now();
  const users = db.users.filter(
    (u) => (!orgId || u.organizationId === orgId) && u.accountStatus !== 'deleted'
  );
  const orgEntries = db.entries.filter((e) => !orgId || e.organizationId === orgId);
  const entryCountByUser = new Map<string, number>();
  for (const e of orgEntries) {
    entryCountByUser.set(e.userId, (entryCountByUser.get(e.userId) || 0) + 1);
  }
  const userIds = new Set(users.map((u) => u.id));
  const winnersByUser = new Map<string, number>();
  for (const w of db.winners || []) {
    if (userIds.has(w.userId)) {
      winnersByUser.set(w.userId, (winnersByUser.get(w.userId) || 0) + 1);
    }
  }
  const activeCampaigns = db.campaigns.filter(
    (c) => (!orgId || c.organizationId === orgId) && c.status === 'active'
  );

  const allGeo = getAllGeoEntities(db);
  const entities = allGeo.filter(
    (g) => g.level === level && (!parentId || g.parentId === parentId)
  );

  const rawRows = entities.map((entity) => {
    const bucket = users.filter((u) => matchesUserGeo(u, entity));
    const total = bucket.length;
    const verified = bucket.filter((u) => u.verificationStatus !== 'unverified').length;
    const truemoiVerified = bucket.filter((u) => u.truemoiVerificationStatus === 'verified').length;
    const active = bucket.filter((u) => daysSince(u.lastActiveAt, nowMs) <= 30).length;
    const newInPeriod = bucket.filter((u) => daysSince(u.registeredAt, nowMs) <= rangeDays).length;
    const prevInPeriod = bucket.filter((u) => {
      const d = daysSince(u.registeredAt, nowMs);
      return d > rangeDays && d <= rangeDays * 2;
    }).length;
    const growthPct = prevInPeriod > 0
      ? Number((((newInPeriod - prevInPeriod) / prevInPeriod) * 100).toFixed(1))
      : newInPeriod > 0 ? 100 : 0;
    const avgEng = total ? Number((bucket.reduce((s, u) => s + u.engagementScore, 0) / total).toFixed(1)) : 0;
    const participants = bucket.filter((u) => entryCountByUser.has(u.id)).length;
    const entriesCount = bucket.reduce((s, u) => s + (entryCountByUser.get(u.id) || 0), 0);
    const winnersCount = bucket.reduce((s, u) => s + (winnersByUser.get(u.id) || 0), 0);
    const convPct = total ? Number(((participants / total) * 100).toFixed(1)) : 0;
    const verPct = total ? Number(((verified / total) * 100).toFixed(1)) : 0;
    const avgCpa = total ? Number((bucket.reduce((s, u) => s + u.acquisitionCostUsd, 0) / total).toFixed(2)) : 0;
    const avgRisk = total ? Number((bucket.reduce((s, u) => s + u.riskScore, 0) / total).toFixed(1)) : 0;
    const riskFlagged = bucket.filter((u) => u.riskScore >= 55 || u.accountStatus === 'review').length;
    const suppressed = total > 0 && total < cohortMinSize && (level === 'city' || level === 'locality');
    const ext = getDemographicEstimate(entity.id, db);
    const childCount = allGeo.filter((g) => g.parentId === entity.id).length;
    const activeCampaignCount = activeCampaigns.filter(
      (c) =>
        c.targetGeoIds.length === 0 ||
        c.targetGeoIds.includes(entity.id) ||
        (entity.parentId ? c.targetGeoIds.includes(entity.parentId) : false)
    ).length;

    const penPct = ext && ext.addressableAdultPopulation > 0 && total > 0
      ? Number(((total / ext.addressableAdultPopulation) * 100).toFixed(4))
      : total === 0 && ext ? 0 : null;

    return {
      geoId: entity.id,
      name: entity.name,
      level: entity.level,
      localLevelLabel: entity.localLevelLabel,
      parentId: entity.parentId,
      isoAlpha2: entity.isoAlpha2,
      isoNumeric: entity.isoNumeric,
      lon: entity.lon,
      lat: entity.lat,
      isCustom: entity.isCustom,
      childCount,
      activeCampaignCount,
      firstParty: {
        registeredUsers: suppressed ? 0 : total,
        verifiedUsers: suppressed ? 0 : verified,
        verificationRatePct: suppressed ? 0 : verPct,
        truemoiVerifiedUsers: suppressed ? 0 : truemoiVerified,
        activeUsers: suppressed ? 0 : active,
        newUsersInPeriod: suppressed ? 0 : newInPeriod,
        growthRatePct: suppressed ? 0 : growthPct,
        avgEngagement: suppressed ? 0 : avgEng,
        campaignParticipants: suppressed ? 0 : participants,
        entriesCount: suppressed ? 0 : entriesCount,
        winnersCount: suppressed ? 0 : winnersCount,
        conversionRatePct: suppressed ? 0 : convPct,
        avgAcquisitionCostUsd: suppressed ? 0 : avgCpa,
        avgRiskScore: suppressed ? 0 : avgRisk,
        riskFlaggedCount: suppressed ? 0 : riskFlagged,
        penetrationPctOfAddressable: suppressed ? null : penPct,
        suppressed,
      },
      externalEstimate: ext
        ? {
            estimatedPopulation: ext.estimatedPopulation,
            addressableAdultPopulation: ext.addressableAdultPopulation,
            medianAge: ext.medianAge,
            urbanSharePct: ext.urbanSharePct,
            internetPenetrationPct: ext.internetPenetrationPct,
            sourceName: ext.sourceName,
            sourceVintage: ext.sourceVintage,
            confidenceLevel: ext.confidenceLevel,
            coverageNote: ext.coverageNote,
          }
        : null,
      opportunityScore: 0,
    };
  });

  // Transparent normalized 0–100 Opportunity Score
  const maxPop = Math.max(1, ...rawRows.map((r) => r.externalEstimate?.addressableAdultPopulation || 0));
  const maxGrowth = Math.max(1, ...rawRows.map((r) => Math.max(0, r.firstParty.growthRatePct)));
  const maxCpa = Math.max(1, ...rawRows.map((r) => r.firstParty.avgAcquisitionCostUsd || 0));
  const weightSum = Math.max(
    1,
    weights.population +
      weights.untappedHeadroom +
      weights.growthRate +
      weights.engagement +
      weights.conversionRate +
      weights.costEfficiency
  );

  for (const r of rawRows) {
    const popNorm = r.externalEstimate ? r.externalEstimate.addressableAdultPopulation / maxPop : 0;
    const pen = r.firstParty.penetrationPctOfAddressable ?? 0;
    const headroomNorm = r.externalEstimate ? Math.max(0, 1 - Math.min(1, pen / 10)) : 0.4;
    const growthNorm = Math.max(0, r.firstParty.growthRatePct) / maxGrowth;
    const engNorm = r.firstParty.avgEngagement / 100;
    const convNorm = r.firstParty.conversionRatePct / 100;
    const costEffNorm = r.firstParty.avgAcquisitionCostUsd > 0 ? Math.max(0, 1 - r.firstParty.avgAcquisitionCostUsd / (maxCpa * 1.15)) : 0.5;

    const score =
      ((popNorm * weights.population) +
        (headroomNorm * weights.untappedHeadroom) +
        (growthNorm * weights.growthRate) +
        (engNorm * weights.engagement) +
        (convNorm * weights.conversionRate) +
        (costEffNorm * weights.costEfficiency)) /
      weightSum * 100;

    r.opportunityScore = Number(score.toFixed(1));
  }

  return rawRows.sort((a, b) => b.firstParty.registeredUsers - a.firstParty.registeredUsers || b.opportunityScore - a.opportunityScore);
}

/**
 * Surfaces ranked underserved regions / LGAs / communities for expansion planning.
 */
export function computeGeoGapSignals(
  db: PlatformDatabase,
  orgId: string | null,
  rows: GeoMetricRow[],
  limit = 6
): GeoGapSignal[] {
  const signals: GeoGapSignal[] = [];
  const exactCampaignTargets = new Set<string>();
  for (const c of db.campaigns) {
    if ((!orgId || c.organizationId === orgId) && c.status === 'active') {
      for (const id of c.targetGeoIds) exactCampaignTargets.add(id);
    }
  }

  for (const r of rows) {
    const parentName = r.parentId ? getGeoEntityById(r.parentId, db)?.name || null : null;
    const addr = r.externalEstimate?.addressableAdultPopulation ?? null;
    const pen = r.firstParty.penetrationPctOfAddressable;
    const hasExactCampaign = exactCampaignTargets.has(r.geoId);

    if (!hasExactCampaign && addr && addr >= 100_000 && r.firstParty.registeredUsers < 15) {
      signals.push({
        geoId: r.geoId,
        name: r.name,
        level: r.level,
        localLevelLabel: r.localLevelLabel,
        parentName,
        reason: 'zero_active_campaigns',
        headline: 'Underserved high-population area',
        detail: `${new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(addr)} est. adults · no dedicated drop targeting this ${r.localLevelLabel.toLowerCase()}.`,
        opportunityScore: r.opportunityScore,
        addressablePopulation: addr,
        registeredUsers: r.firstParty.registeredUsers,
        activeCampaignCount: r.activeCampaignCount,
        penetrationPct: pen,
      });
    } else if (r.firstParty.conversionRatePct >= 45 && r.firstParty.registeredUsers >= 5 && r.firstParty.registeredUsers < 40) {
      signals.push({
        geoId: r.geoId,
        name: r.name,
        level: r.level,
        localLevelLabel: r.localLevelLabel,
        parentName,
        reason: 'strong_conversion_low_reach',
        headline: 'High conversion, small reach',
        detail: `${r.firstParty.conversionRatePct}% entry conversion on ${r.firstParty.registeredUsers} registered members — strong scale-up candidate.`,
        opportunityScore: r.opportunityScore,
        addressablePopulation: addr,
        registeredUsers: r.firstParty.registeredUsers,
        activeCampaignCount: r.activeCampaignCount,
        penetrationPct: pen,
      });
    } else if (addr && addr >= 120_000 && (pen === null || pen < 0.05) && r.opportunityScore >= 35) {
      signals.push({
        geoId: r.geoId,
        name: r.name,
        level: r.level,
        localLevelLabel: r.localLevelLabel,
        parentName,
        reason: 'high_headroom',
        headline: 'Strong untapped headroom',
        detail: `${r.firstParty.registeredUsers} members vs ${new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(addr)} est. addressable adults.`,
        opportunityScore: r.opportunityScore,
        addressablePopulation: addr,
        registeredUsers: r.firstParty.registeredUsers,
        activeCampaignCount: r.activeCampaignCount,
        penetrationPct: pen,
      });
    }
  }

  return signals
    .sort((a, b) => b.opportunityScore - a.opportunityScore || (b.addressablePopulation || 0) - (a.addressablePopulation || 0))
    .slice(0, limit);
}

export function computeGeoTrends(
  db: PlatformDatabase,
  orgId: string | null,
  geoId: string | null,
  rangeDays = 30
): GeoTrendPoint[] {
  const days = Math.min(90, Math.max(7, rangeDays));
  const nowMs = Date.now();
  const entity = geoId ? getGeoEntityById(geoId, db) : undefined;
  const users = db.users.filter((u) => {
    if (orgId && u.organizationId !== orgId) return false;
    if (u.accountStatus === 'deleted') return false;
    if (!entity) return true;
    return matchesUserGeo(u, entity);
  });
  const userIds = new Set(users.map((u) => u.id));
  const entries = db.entries.filter((e) => {
    if (orgId && e.organizationId !== orgId) return false;
    return userIds.has(e.userId);
  });

  const bucketMap = new Map<string, { registrations: number; verified: number; entries: number }>();
  for (let i = days - 1; i >= 0; i--) {
    const label = new Date(nowMs - i * DAY_MS).toISOString().slice(5, 10);
    bucketMap.set(label, { registrations: 0, verified: 0, entries: 0 });
  }
  for (const u of users) {
    const d = daysSince(u.registeredAt, nowMs);
    if (d <= days) {
      const key = u.registeredAt.slice(5, 10);
      const b = bucketMap.get(key);
      if (b) {
        b.registrations += 1;
        if (u.verificationStatus !== 'unverified') b.verified += 1;
      }
    }
  }
  for (const e of entries) {
    const d = daysSince(e.enteredAt, nowMs);
    if (d <= days) {
      const key = e.enteredAt.slice(5, 10);
      const b = bucketMap.get(key);
      if (b) b.entries += 1;
    }
  }

  return Array.from(bucketMap.entries()).map(([date, val]) => ({
    date,
    ...val,
  }));
}

export function computeDashboardMetrics(
  db: PlatformDatabase,
  orgId: string | null,
  rangeDays = 30
) {
  const nowMs = Date.now();
  const users = db.users.filter(
    (u) => (!orgId || u.organizationId === orgId) && u.accountStatus !== 'deleted'
  );
  const events = db.events.filter((e) => !orgId || e.organizationId === orgId);
  const campaigns = db.campaigns.filter((c) => !orgId || c.organizationId === orgId);
  const entries = db.entries.filter((e) => !orgId || e.organizationId === orgId);
  const investigations = db.investigations.filter((i) => !orgId || i.organizationId === orgId);

  const totalRegistered = users.length;
  const verifiedUsers = users.filter((u) => u.verificationStatus !== 'unverified').length;
  const activeUsers = users.filter((u) => daysSince(u.lastActiveAt, nowMs) <= 30).length;
  const newUsers = users.filter((u) => daysSince(u.registeredAt, nowMs) <= rangeDays).length;
  const prevNewUsers = users.filter((u) => {
    const d = daysSince(u.registeredAt, nowMs);
    return d > rangeDays && d <= rangeDays * 2;
  }).length;
  const growthPct = prevNewUsers > 0
    ? Number((((newUsers - prevNewUsers) / prevNewUsers) * 100).toFixed(1))
    : newUsers > 0 ? 100 : 0;

  const dau = new Set(
    events.filter((e) => daysSince(e.occurredAt, nowMs) <= 1).map((e) => e.userId)
  ).size;
  const mau = new Set(
    events.filter((e) => daysSince(e.occurredAt, nowMs) <= 30).map((e) => e.userId)
  ).size;

  const totalAcqSpend = users.reduce((s, u) => s + u.acquisitionCostUsd, 0);
  const avgCpa = totalRegistered ? Number((totalAcqSpend / totalRegistered).toFixed(2)) : 0;
  const entryUsers = new Set(entries.map((e) => e.userId)).size;
  const avgConversionPct = totalRegistered ? Number(((entryUsers / totalRegistered) * 100).toFixed(1)) : 0;

  // Day-30 retention proxy: users registered 14–90 days ago who had an active session within last 30d
  const eligibleRetention = users.filter((u) => {
    const d = daysSince(u.registeredAt, nowMs);
    return d >= 14 && d <= 90;
  });
  const retainedCount = eligibleRetention.filter((u) => daysSince(u.lastActiveAt, nowMs) <= 30).length;
  const retentionRatePct = eligibleRetention.length
    ? Number(((retainedCount / eligibleRetention.length) * 100).toFixed(1))
    : 0;

  const suspiciousOpen = investigations.filter((i) => i.status === 'open' || i.status === 'reviewing').length;

  // Growth trend series over selected window (bucketed daily or 3-day steps for 90d+)
  const bucketStep = rangeDays > 60 ? 3 : 1;
  const growthSeries: { date: string; registrations: number; verified: number; entries: number }[] = [];
  for (let d = rangeDays; d >= 0; d -= bucketStep) {
    const startMs = nowMs - (d + bucketStep) * DAY_MS;
    const endMs = nowMs - d * DAY_MS;
    const label = new Date(endMs).toISOString().slice(5, 10);
    const regs = users.filter((u) => {
      const t = new Date(u.registeredAt).getTime();
      return t >= startMs && t < endMs;
    });
    const ents = entries.filter((e) => {
      const t = new Date(e.enteredAt).getTime();
      return t >= startMs && t < endMs;
    });
    growthSeries.push({
      date: label,
      registrations: regs.length,
      verified: regs.filter((u) => u.verificationStatus !== 'unverified').length,
      entries: ents.length,
    });
  }

  // Age brackets
  const ageBrackets = ['18-24', '25-34', '35-44', '45-54', '55+'] as const;
  const demographicsByAge = ageBrackets.map((bracket) => ({
    bracket,
    count: users.filter((u) => u.ageBracket === bracket).length,
  }));

  // Gender voluntary
  const genderBuckets = ['Female', 'Male', 'Non-binary', 'Prefer not to say'] as const;
  const demographicsByGender = genderBuckets.map((gender) => ({
    gender,
    count: users.filter((u) => u.genderVoluntary === gender).length,
  }));

  // Top interests
  const interestMap = new Map<string, number>();
  for (const u of users) {
    for (const i of u.interests) interestMap.set(i, (interestMap.get(i) || 0) + 1);
  }
  const topInterests = Array.from(interestMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([interest, count]) => ({ interest, count }));

  // Acquisition funnel
  const referralCount = users.filter((u) => u.registrationSource === 'referral').length;
  const referralEvents = db.referralEvents.filter((r) => !orgId || r.organizationId === orgId);
  const referralClicks = referralEvents.filter((r) => r.stage === 'click').length;
  const anomalies = detectAnomalies(growthSeries.map((g) => ({ date: g.date, count: g.registrations })));

  return {
    rangeDays,
    kpis: {
      totalRegistered,
      verifiedUsers,
      verifiedSharePct: totalRegistered ? Number(((verifiedUsers / totalRegistered) * 100).toFixed(1)) : 0,
      activeUsers,
      newUsers,
      growthPct,
      dau,
      mau,
      totalCampaigns: campaigns.length,
      activeCampaigns: campaigns.filter((c) => c.status === 'active').length,
      totalAcquisitionEvents: events.length,
      totalCampaignEntries: entries.length,
      avgCpa,
      avgConversionPct,
      retentionRatePct,
      suspiciousRegistrations: suspiciousOpen,
      referralUsers: referralCount,
      referralClicks,
    },
    growthSeries,
    demographicsByAge,
    demographicsByGender,
    topInterests,
    recentCampaigns: campaigns.slice(0, 5).map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      category: c.category,
      status: c.status,
      entries: entries.filter((e) => e.campaignId === c.id).length,
      qualified: entries.filter((e) => e.campaignId === c.id && e.status === 'qualified').length,
      budgetUsd: c.budgetUsd,
    })),
    anomalies,
    recentAudit: db.auditLogs
      .filter((a) => !orgId || !a.organizationId || a.organizationId === orgId)
      .slice(-6)
      .reverse(),
    dataProvenance: {
      datasetLabel: db.meta.datasetLabel,
      isDemonstrationData: db.meta.isDemonstrationData,
      updatedAt: db.meta.updatedAt,
    },
  };
}

export function detectAnomalies(series: { date: string; count: number }[]) {
  if (series.length < 7) return [];
  const counts = series.map((s) => s.count);
  const mean = counts.reduce((a, b) => a + b, 0) / counts.length;
  const variance = counts.reduce((s, c) => s + (c - mean) ** 2, 0) / counts.length;
  const std = Math.sqrt(variance) || 1;
  return series
    .map((point) => {
      const z = (point.count - mean) / std;
      return {
        date: point.date,
        value: point.count,
        baselineMean: Number(mean.toFixed(1)),
        zScore: Number(z.toFixed(2)),
        direction: z >= 1.8 ? 'spike' : z <= -1.8 ? 'drop' : 'normal',
      };
    })
    .filter((p) => p.direction !== 'normal')
    .slice(-5);
}

export function computeAttribution(
  db: PlatformDatabase,
  orgId: string | null,
  model: AttributionModel
) {
  const rows = db.attributions.filter((a) => !orgId || a.organizationId === orgId);
  const usersById = new Map(db.users.map((u) => [u.id, u]));
  const byUser = new Map<string, typeof rows>();
  for (const r of rows) {
    const arr = byUser.get(r.userId) || [];
    arr.push(r);
    byUser.set(r.userId, arr);
  }

  const channelTotals = new Map<
    AcquisitionChannel,
    { attributedUsers: number; verifiedUsers: number; spendUsd: number; engagementSum: number }
  >();
  const ensure = (ch: AcquisitionChannel) => {
    if (!channelTotals.has(ch)) {
      channelTotals.set(ch, { attributedUsers: 0, verifiedUsers: 0, spendUsd: 0, engagementSum: 0 });
    }
    return channelTotals.get(ch)!;
  };

  for (const [userId, touches] of byUser.entries()) {
    const user = usersById.get(userId);
    if (!user || user.accountStatus === 'deleted') continue;
    const sorted = [...touches].sort((a, b) => a.touchpointOrder - b.touchpointOrder);
    const verified = user.verificationStatus !== 'unverified' ? 1 : 0;

    if (model === 'first_touch') {
      const t = sorted[0];
      const agg = ensure(t.channel);
      agg.attributedUsers += 1;
      agg.verifiedUsers += verified;
      agg.spendUsd += sorted.reduce((s, x) => s + x.costUsd, 0);
      agg.engagementSum += user.engagementScore;
    } else if (model === 'last_touch') {
      const t = sorted[sorted.length - 1];
      const agg = ensure(t.channel);
      agg.attributedUsers += 1;
      agg.verifiedUsers += verified;
      agg.spendUsd += sorted.reduce((s, x) => s + x.costUsd, 0);
      agg.engagementSum += user.engagementScore;
    } else {
      const weight = 1 / sorted.length;
      for (const t of sorted) {
        const agg = ensure(t.channel);
        agg.attributedUsers += weight;
        agg.verifiedUsers += verified * weight;
        agg.spendUsd += t.costUsd;
        agg.engagementSum += user.engagementScore * weight;
      }
    }
  }

  return Array.from(channelTotals.entries())
    .map(([channel, stats]) => ({
      channel,
      attributedUsers: Number(stats.attributedUsers.toFixed(1)),
      verifiedUsers: Number(stats.verifiedUsers.toFixed(1)),
      verificationRatePct: stats.attributedUsers
        ? Number(((stats.verifiedUsers / stats.attributedUsers) * 100).toFixed(1))
        : 0,
      spendUsd: Number(stats.spendUsd.toFixed(2)),
      costPerVerifiedUser: stats.verifiedUsers
        ? Number((stats.spendUsd / stats.verifiedUsers).toFixed(2))
        : 0,
      avgEngagementScore: stats.attributedUsers
        ? Number((stats.engagementSum / stats.attributedUsers).toFixed(1))
        : 0,
    }))
    .sort((a, b) => b.attributedUsers - a.attributedUsers);
}

export interface SimulationInput {
  name: string;
  targetGeoIds: string[];
  budgetUsd: number;
  durationDays: number;
  expectedEntryIncentiveUsd: number;
  channelMix: AcquisitionChannel;
  payoutRail?: 'fiat' | 'crypto' | 'none';
}

export function simulateCampaign(
  db: PlatformDatabase,
  orgId: string | null,
  input: SimulationInput
) {
  const users = db.users.filter((u) => !orgId || u.organizationId === orgId);
  const matchingGeo = input.targetGeoIds.length
    ? users.filter(
        (u) =>
          input.targetGeoIds.includes(u.countryId) ||
          input.targetGeoIds.includes(u.admin1Id) ||
          input.targetGeoIds.includes(u.cityId) ||
          (u.localityId ? input.targetGeoIds.includes(u.localityId) : false)
      )
    : users;
  const sampleSize = matchingGeo.length;
  const fallbackPool = sampleSize >= 10 ? matchingGeo : users;

  const avgHistoricalCpa = fallbackPool.length
    ? fallbackPool.reduce((s, u) => s + u.acquisitionCostUsd, 0) / fallbackPool.length
    : 2.0;

  const channelMultiplier: Record<AcquisitionChannel, number> = {
    referral: 0.58,
    organic: 0.35,
    campaign: 0.92,
    partner: 1.05,
    direct: 0.5,
    paid: 1.28,
  };
  const payoutRail = input.payoutRail || 'fiat';
  const railBoost = payoutRail === 'crypto' ? 1.14 : payoutRail === 'fiat' ? 1.08 : 0.94;
  const railFeePct = payoutRail === 'crypto' ? 0.008 : payoutRail === 'fiat' ? 0.018 : 0;

  const effectiveCpa = Math.max(0.4, avgHistoricalCpa * channelMultiplier[input.channelMix]);
  const incentiveBoost = Math.min(1.5, (1 + Math.log1p(Math.max(0, input.expectedEntryIncentiveUsd)) * 0.08) * railBoost);
  const durationFactor = Math.min(1.25, 0.7 + input.durationDays / 45);
  const historicalVerifiedRate = fallbackPool.length
    ? fallbackPool.filter((u) => u.verificationStatus !== 'unverified').length / fallbackPool.length
    : 0.65;
  const truemoiRate = fallbackPool.length
    ? fallbackPool.filter((u) => u.truemoiVerificationStatus === 'verified').length / fallbackPool.length
    : 0;

  const baseProjectedReach = Math.round((input.budgetUsd / effectiveCpa) * 3.8 * durationFactor);
  const baseRegistrations = Math.round((input.budgetUsd / effectiveCpa) * incentiveBoost);
  const baseReferralLift = Math.round(
    baseRegistrations * historicalVerifiedRate * (input.channelMix === 'referral' ? 0.34 : 0.16)
  );
  const totalExpectedUsers = baseRegistrations + baseReferralLift;
  const totalVerified = Math.round(totalExpectedUsers * historicalVerifiedRate);
  const estPayoutFeesUsd = Number((input.expectedEntryIncentiveUsd * Math.max(1, Math.min(10, Math.round(input.budgetUsd / Math.max(100, input.expectedEntryIncentiveUsd || 500)))) * railFeePct).toFixed(2));
  const riskBase = payoutRail === 'crypto' ? 1.4 : 0;
  const riskFlagPct = Number(
    ((input.expectedEntryIncentiveUsd >= 500 ? 7.8 : input.channelMix === 'referral' ? 4.9 : 2.8) + riskBase).toFixed(1)
  );
  const confidenceLevel = sampleSize >= 60 ? 'high' : sampleSize >= 20 ? 'medium' : 'low';

  return {
    name: input.name,
    channelMix: input.channelMix,
    payoutRail,
    budgetUsd: input.budgetUsd,
    durationDays: input.durationDays,
    sampleSizeUsed: sampleSize,
    confidenceLevel,
    estimates: {
      projectedReach: baseProjectedReach,
      expectedRegistrations: totalExpectedUsers,
      expectedVerifiedUsers: totalVerified,
      referralViralLiftUsers: baseReferralLift,
      expectedCostPerUserUsd: totalExpectedUsers ? Number((input.budgetUsd / totalExpectedUsers).toFixed(2)) : 0,
      expectedCostPerVerifiedUsd: totalVerified ? Number((input.budgetUsd / totalVerified).toFixed(2)) : 0,
      verificationRatePct: Number((historicalVerifiedRate * 100).toFixed(1)),
      truemoiReadinessPct: Number((truemoiRate * 100).toFixed(1)),
      estimatedPayoutFeesUsd: estPayoutFeesUsd,
      estimatedFraudReviewRatePct: riskFlagPct,
      rangeLowVerified: Math.round(totalVerified * 0.78),
      rangeHighVerified: Math.round(totalVerified * 1.22),
    },
    formulaDisclosure:
      'Expected Registrations = (Budget ÷ Channel-Adjusted CPA) × Incentive & Payout-Rail Elasticity × (1 + Referral Multiplier). Verified Users = Expected Registrations × Cohort Verification Rate.',
    assumptions: [
      `Historical baseline CPA: $${avgHistoricalCpa.toFixed(2)} (sample n=${fallbackPool.length}${sampleSize < 10 ? ', org-wide baseline' : ''})`,
      `Channel multiplier (${input.channelMix}): ${channelMultiplier[input.channelMix]}× · Rail (${payoutRail}): ${railBoost}×`,
      `Estimated OpenPay rail fee rate: ${(railFeePct * 100).toFixed(1)}% (~$${estPayoutFeesUsd.toFixed(2)})`,
      'Projections are directional simulations, not guaranteed outcomes.',
    ],
  };
}

export function evaluateFraudForUser(
  db: PlatformDatabase,
  user: AudienceUser,
  rules: FraudRuleThresholds
): {
  riskScore: number;
  signals: {
    signalType: 'disposable_email' | 'velocity_burst' | 'shared_device_hash' | 'geo_mismatch' | 'bot_pattern';
    severity: 'low' | 'medium' | 'high';
    riskPoints: number;
    summary: string;
  }[];
} {
  const signals: {
    signalType: 'disposable_email' | 'velocity_burst' | 'shared_device_hash' | 'geo_mismatch' | 'bot_pattern';
    severity: 'low' | 'medium' | 'high';
    riskPoints: number;
    summary: string;
  }[] = [];
  const emailDomain = user.email.split('@')[1]?.toLowerCase() || '';
  if (rules.blockDisposableDomains && DISPOSABLE_EMAIL_DOMAINS.has(emailDomain)) {
    signals.push({
      signalType: 'disposable_email',
      severity: 'high',
      riskPoints: 45,
      summary: `Disposable email domain detected (${emailDomain}).`,
    });
  }

  if (user.deviceHashTruncated) {
    const sharedCount = db.users.filter(
      (u) => u.id !== user.id && u.deviceHashTruncated === user.deviceHashTruncated
    ).length;
    if (sharedCount >= rules.sharedDeviceThreshold) {
      signals.push({
        signalType: 'shared_device_hash',
        severity: 'medium',
        riskPoints: 30,
        summary: `Device hash observed across ${sharedCount + 1} accounts (threshold ${rules.sharedDeviceThreshold}).`,
      });
    }
  }

  // Detect shared payout destination across distinct accounts (anti-sybil prize farming)
  if (user.payoutAccount) {
    const rail = user.payoutAccount.preferredRail;
    const hasDest =
      rail === 'crypto'
        ? Boolean(user.payoutAccount.walletAddress && user.payoutAccount.cryptoNetwork)
        : Boolean(user.payoutAccount.bankCode && user.payoutAccount.accountNumber);
    if (hasDest) {
      const destHash = hashPayoutDestination(user.payoutAccount, rail);
      const dupPayoutAccounts = db.users.filter((u) => {
        if (u.id === user.id || !u.payoutAccount) return false;
        const otherRail = u.payoutAccount.preferredRail;
        const otherHasDest =
          otherRail === 'crypto'
            ? Boolean(u.payoutAccount.walletAddress && u.payoutAccount.cryptoNetwork)
            : Boolean(u.payoutAccount.bankCode && u.payoutAccount.accountNumber);
        return otherHasDest && hashPayoutDestination(u.payoutAccount, otherRail) === destHash;
      }).length;
      if (dupPayoutAccounts > 0) {
        signals.push({
          signalType: 'bot_pattern',
          severity: 'high',
          riskPoints: 40,
          summary: `Payout destination (${rail}) matches ${dupPayoutAccounts} other account(s).`,
        });
      }
    }
  }

  // Low location confidence combined with unverified identity
  if (user.locationConfidence < 0.4 && user.verificationStatus === 'unverified') {
    signals.push({
      signalType: 'geo_mismatch',
      severity: 'low',
      riskPoints: 15,
      summary: 'Low geographic confidence on an unverified profile.',
    });
  }

  const oneHourAgo = Date.now() - 3_600_000;
  const recentSameLocality = user.localityId
    ? db.users.filter((u) => u.localityId === user.localityId && new Date(u.registeredAt).getTime() >= oneHourAgo).length
    : 0;
  const recentSameCity = db.users.filter(
    (u) => u.cityId === user.cityId && new Date(u.registeredAt).getTime() >= oneHourAgo
  ).length;
  if (recentSameLocality >= Math.max(3, Math.floor(rules.velocityRegistrationsPerHour * 0.6))) {
    signals.push({
      signalType: 'velocity_burst',
      severity: 'high',
      riskPoints: 30,
      summary: `${recentSameLocality} registrations in same community within 1 hour.`,
    });
  } else if (recentSameCity >= rules.velocityRegistrationsPerHour) {
    signals.push({
      signalType: 'velocity_burst',
      severity: 'high',
      riskPoints: 25,
      summary: `${recentSameCity} registrations in same city/LGA within 1 hour (threshold ${rules.velocityRegistrationsPerHour}).`,
    });
  }

  const score = Math.min(100, signals.reduce((s, sig) => s + sig.riskPoints, 0));
  return { riskScore: score, signals };
}

export function checkCampaignEligibility(
  campaign: Campaign,
  user: {
    age: number;
    countryId: string;
    admin1Id: string;
    cityId: string;
    localityId?: string;
    verificationStatus: AudienceUser['verificationStatus'];
    truemoiVerificationStatus?: AudienceUser['truemoiVerificationStatus'];
    marketingConsent: boolean;
    guardianConsent?: boolean;
    previousCampaignIds: string[];
  }
): { eligible: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const e = campaign.eligibility;
  if (user.age < 18 && !e.guardianConsentUnder18) {
    reasons.push('Participants must be 18 or older for this campaign.');
  } else if (user.age < 18 && e.guardianConsentUnder18 && !user.guardianConsent) {
    reasons.push('Verifiable guardian consent is required for participants under 18.');
  } else if (user.age < e.minAge || user.age > e.maxAge) {
    reasons.push(`Age must be between ${e.minAge} and ${e.maxAge}.`);
  }

  if (e.allowedGeoIds.length > 0) {
    const allowed =
      e.allowedGeoIds.includes(user.countryId) ||
      e.allowedGeoIds.includes(user.admin1Id) ||
      e.allowedGeoIds.includes(user.cityId) ||
      (user.localityId ? e.allowedGeoIds.includes(user.localityId) : false);
    if (!allowed) reasons.push('Your selected location is outside this campaign eligibility zone.');
  }

  if (
    e.requireVerification &&
    (user.verificationStatus === 'unverified' || user.truemoiVerificationStatus === 'failed')
  ) {
    reasons.push(
      user.truemoiVerificationStatus === 'failed'
        ? 'Your identity verification did not pass. Re-verify with Truemoi to qualify.'
        : 'Account verification via Truemoi is required before entering this drop.'
    );
  }

  if (e.requireMarketingConsent && !user.marketingConsent) {
    reasons.push('Explicit marketing consent is required to enter this campaign.');
  }

  if (!e.allowPreviousParticipants && user.previousCampaignIds.includes(campaign.id)) {
    reasons.push('Previous participants are not eligible to re-enter.');
  }

  return { eligible: reasons.length === 0, reasons };
}

/**
 * Computes actionable launch recommendations pairing underserved 4-level territories
 * with optimal OpenPay payout rail (Fiat vs Crypto) and suggested budget.
 */
export interface SmartLaunchRecommendation {
  geoId: string;
  name: string;
  level: GeographicEntity['level'];
  localLevelLabel: string;
  opportunityScore: number;
  registeredUsers: number;
  truemoiReadyPct: number;
  recommendedRail: 'fiat' | 'crypto';
  recommendedCurrency: string;
  recommendedNetwork?: string;
  suggestedBudgetUsd: number;
  expectedVerifiedUsers: number;
  rationale: string;
}

const LOCAL_FIAT_CURRENCY: Record<string, string> = {
  ctry_ng: 'NGN',
  ctry_gh: 'GHS',
  ctry_ke: 'KES',
  ctry_za: 'ZAR',
  ctry_gb: 'GBP',
  ctry_de: 'EUR',
  ctry_fr: 'EUR',
  ctry_us: 'USD',
  ctry_ca: 'CAD',
};

export function computeSmartCampaignRecommendations(
  db: PlatformDatabase,
  orgId: string | null,
  limit = 6
): SmartLaunchRecommendation[] {
  const cityRows = computeGeoAggregations(db, orgId, 'city', null, 30, DEFAULT_OPPORTUNITY_WEIGHTS, 1);
  const countryRows = computeGeoAggregations(db, orgId, 'country', null, 30, DEFAULT_OPPORTUNITY_WEIGHTS, 1);
  const allGeo = getAllGeoEntities(db);
  const byId = new Map(allGeo.map((g) => [g.id, g]));

  const resolveCountryId = (geoId: string): string => {
    let cur = byId.get(geoId);
    for (let i = 0; i < 5 && cur; i++) {
      if (cur.level === 'country') return cur.id;
      cur = cur.parentId ? byId.get(cur.parentId) : undefined;
    }
    return '';
  };

  const candidates = [...cityRows, ...countryRows]
    .filter((r) => r.activeCampaignCount === 0 || (r.firstParty.penetrationPctOfAddressable ?? 1) < 0.05)
    .sort((a, b) => b.opportunityScore - a.opportunityScore)
    .slice(0, limit);

  return candidates.map((row) => {
    const cId = resolveCountryId(row.geoId);
    const localFiat = LOCAL_FIAT_CURRENCY[cId];
    const truemoiReadyPct = row.firstParty.registeredUsers
      ? Number(((row.firstParty.truemoiVerifiedUsers / row.firstParty.registeredUsers) * 100).toFixed(1))
      : 0;
    const useCrypto = !localFiat || row.firstParty.avgAcquisitionCostUsd > 2.4 || row.level === 'country';
    const recommendedRail: 'fiat' | 'crypto' = useCrypto ? 'crypto' : 'fiat';
    const recommendedCurrency = useCrypto ? 'USDT' : localFiat;
    const recommendedNetwork = useCrypto ? 'TRC20' : undefined;
    const suggestedBudgetUsd = row.level === 'country' ? 6000 : row.opportunityScore >= 60 ? 3500 : 2000;
    const estCpa = Math.max(0.8, row.firstParty.avgAcquisitionCostUsd || 1.8);
    const expectedVerifiedUsers = Math.round((suggestedBudgetUsd / estCpa) * (truemoiReadyPct > 0 ? 0.72 : 0.62));
    const rationale =
      row.activeCampaignCount === 0
        ? `No active drops in ${row.name}. ${useCrypto ? 'USDT (TRC20) reduces cross-border payout friction.' : `${localFiat} bank payouts align with local members.`}`
        : `High untapped headroom in ${row.name} (score ${row.opportunityScore}). Pair ${recommendedCurrency} rewards with targeted acquisition.`;

    return {
      geoId: row.geoId,
      name: row.name,
      level: row.level,
      localLevelLabel: row.localLevelLabel,
      opportunityScore: row.opportunityScore,
      registeredUsers: row.firstParty.registeredUsers,
      truemoiReadyPct,
      recommendedRail,
      recommendedCurrency,
      recommendedNetwork,
      suggestedBudgetUsd,
      expectedVerifiedUsers,
      rationale,
    };
  });
}

/**
 * Composite 0-100 Audience Propensity & Retention Scoring across active members.
 */
export function computeAudiencePropensityScores(db: PlatformDatabase, orgId: string | null) {
  const nowMs = Date.now();
  const users = db.users.filter((u) => (!orgId || u.organizationId === orgId) && u.accountStatus !== 'deleted');
  const tiers: Record<string, { tier: string; count: number; avgScore: number; scoreSum: number; verifiedPct: number; verCount: number }> = {
    Champions: { tier: 'Champions', count: 0, avgScore: 0, scoreSum: 0, verifiedPct: 0, verCount: 0 },
    'Growth Ready': { tier: 'Growth Ready', count: 0, avgScore: 0, scoreSum: 0, verifiedPct: 0, verCount: 0 },
    'Needs Verification': { tier: 'Needs Verification', count: 0, avgScore: 0, scoreSum: 0, verifiedPct: 0, verCount: 0 },
    'Cooling Off': { tier: 'Cooling Off', count: 0, avgScore: 0, scoreSum: 0, verifiedPct: 0, verCount: 0 },
    'At Risk': { tier: 'At Risk', count: 0, avgScore: 0, scoreSum: 0, verifiedPct: 0, verCount: 0 },
  };

  let sumPropensity = 0;
  for (const u of users) {
    const recencyScore = Math.max(0, 100 - daysSince(u.lastActiveAt, nowMs) * 2.5);
    const freqScore = Math.min(100, u.engagementFrequency * 9);
    const verBonus = u.truemoiVerificationStatus === 'verified' ? 100 : u.verificationStatus !== 'unverified' ? 65 : 15;
    const refBonus = Math.min(100, u.referralContribution * 25);
    const safetyScore = Math.max(0, 100 - u.riskScore);
    const propensity = Math.round(
      recencyScore * 0.25 + freqScore * 0.2 + verBonus * 0.25 + refBonus * 0.1 + safetyScore * 0.2
    );
    sumPropensity += propensity;

    const bucket =
      u.riskScore >= 55
        ? 'At Risk'
        : u.verificationStatus === 'unverified' && propensity >= 42
          ? 'Needs Verification'
          : propensity >= 74
            ? 'Champions'
            : propensity >= 52
              ? 'Growth Ready'
              : 'Cooling Off';

    tiers[bucket].count += 1;
    tiers[bucket].scoreSum += propensity;
    if (u.verificationStatus !== 'unverified') tiers[bucket].verCount += 1;
  }

  const tierBreakdown = Object.values(tiers).map((t) => ({
    tier: t.tier,
    count: t.count,
    sharePct: users.length ? Number(((t.count / users.length) * 100).toFixed(1)) : 0,
    avgScore: t.count ? Math.round(t.scoreSum / t.count) : 0,
    verifiedPct: t.count ? Number(((t.verCount / t.count) * 100).toFixed(1)) : 0,
  }));

  return {
    totalMembers: users.length,
    avgPropensityScore: users.length ? Math.round(sumPropensity / users.length) : 0,
    tierBreakdown,
  };
}

/**
 * Payout economics across Fiat vs Crypto OpenPay rails.
 */
export function computePayoutIntelligence(db: PlatformDatabase, orgId: string | null) {
  const payouts = (db.payouts || []).filter((p) => !orgId || p.organizationId === orgId);
  const campaigns = db.campaigns.filter((c) => !orgId || c.organizationId === orgId);
  const entries = db.entries.filter((e) => !orgId || e.organizationId === orgId);

  const summarizeRail = (rail: 'fiat' | 'crypto') => {
    const railPayouts = payouts.filter((p) => p.rail === rail);
    const railCampaigns = campaigns.filter((c) => c.payoutRail === rail);
    const railCampIds = new Set(railCampaigns.map((c) => c.id));
    const railEntries = entries.filter((e) => railCampIds.has(e.campaignId));
    const successCount = railPayouts.filter((p) => p.status === 'success').length;
    const failedCount = railPayouts.filter((p) => p.status === 'failed').length;
    const totalUsd = railPayouts.reduce((s, p) => s + (p.amountUsdEstimate || 0), 0);
    const pendingUsd = railPayouts
      .filter((p) => ['awaiting_destination', 'awaiting_approval', 'processing', 'scheduled'].includes(p.status))
      .reduce((s, p) => s + (p.amountUsdEstimate || 0), 0);

    return {
      rail,
      campaignsCount: railCampaigns.length,
      entriesCount: railEntries.length,
      payoutsCount: railPayouts.length,
      successCount,
      failedCount,
      successRatePct: successCount + failedCount > 0 ? Number(((successCount / (successCount + failedCount)) * 100).toFixed(1)) : 0,
      totalVolumeUsd: Number(totalUsd.toFixed(2)),
      pendingLiabilityUsd: Number(pendingUsd.toFixed(2)),
    };
  };

  return {
    totalDispatched: payouts.length,
    awaitingApprovalCount: payouts.filter((p) => p.status === 'awaiting_approval').length,
    awaitingDestinationCount: payouts.filter((p) => p.status === 'awaiting_destination').length,
    fiat: summarizeRail('fiat'),
    crypto: summarizeRail('crypto'),
  };
}

// =========================================================================
// ENTERPRISE FAIRNESS DRAW ENGINE, ANTI-FATIGUE & WIN-EQUITY INTELLIGENCE
// =========================================================================

export const DEFAULT_DRAW_POLICY: CampaignDrawPolicy = {
  mode: 'balanced_equity',
  winnerCount: 3,
  regionGranularity: 'admin1',
  zeroWinRegionBoost: 2.5,
  newUserBoost: 1.8,
  newUserWindowDays: 30,
  droughtBoost: 2.2,
  droughtWindowDays: 60,
  winnerCooldownDays: 14,
  maxWinsPerRegion: null,
  guaranteeZeroWinRegions: true,
};

export function resolveDrawPolicy(
  campaign: Campaign,
  override?: Partial<CampaignDrawPolicy>
): CampaignDrawPolicy {
  const totalRewardQty = campaign.rewards.reduce((sum, r) => sum + Math.max(1, r.quantity || 1), 0);
  const base: CampaignDrawPolicy = {
    ...DEFAULT_DRAW_POLICY,
    winnerCount: Math.max(1, totalRewardQty || DEFAULT_DRAW_POLICY.winnerCount),
    ...(campaign.drawPolicy || {}),
  };
  const merged: CampaignDrawPolicy = {
    ...base,
    ...(override || {}),
  };
  return {
    mode: merged.mode,
    winnerCount: Math.max(1, Math.min(500, Math.floor(Number(merged.winnerCount) || 1))),
    regionGranularity: merged.regionGranularity || 'admin1',
    zeroWinRegionBoost: Math.max(1, Math.min(8, Number(merged.zeroWinRegionBoost) || 1)),
    newUserBoost: Math.max(1, Math.min(8, Number(merged.newUserBoost) || 1)),
    newUserWindowDays: Math.max(1, Math.min(365, Math.floor(Number(merged.newUserWindowDays) || 30))),
    droughtBoost: Math.max(1, Math.min(8, Number(merged.droughtBoost) || 1)),
    droughtWindowDays: Math.max(1, Math.min(730, Math.floor(Number(merged.droughtWindowDays) || 60))),
    winnerCooldownDays: Math.max(0, Math.min(365, Math.floor(Number(merged.winnerCooldownDays) || 0))),
    maxWinsPerRegion:
      typeof merged.maxWinsPerRegion === 'number' && merged.maxWinsPerRegion > 0
        ? Math.floor(merged.maxWinsPerRegion)
        : null,
    guaranteeZeroWinRegions: Boolean(merged.guaranteeZeroWinRegions),
  };
}

export interface UserWinHistorySummary {
  byUser: Map<string, { totalWins: number; lastWonAt: string; daysSinceLastWin: number }>;
  winsByCountry: Map<string, number>;
  winsByAdmin1: Map<string, number>;
  winsByCity: Map<string, number>;
}

export function computeUserWinHistory(
  db: PlatformDatabase,
  orgId: string | null,
  nowMs = Date.now()
): UserWinHistorySummary {
  const byUser = new Map<string, { totalWins: number; lastWonAt: string; daysSinceLastWin: number }>();
  const winsByCountry = new Map<string, number>();
  const winsByAdmin1 = new Map<string, number>();
  const winsByCity = new Map<string, number>();
  const orgCampIds = new Set(
    db.campaigns.filter((c) => !orgId || c.organizationId === orgId).map((c) => c.id)
  );
  const usersById = new Map(db.users.map((u) => [u.id, u]));

  for (const w of db.winners || []) {
    if (!orgCampIds.has(w.campaignId)) continue;
    const days = daysSince(w.selectedAt, nowMs);
    const cur = byUser.get(w.userId);
    if (!cur) {
      byUser.set(w.userId, { totalWins: 1, lastWonAt: w.selectedAt, daysSinceLastWin: days });
    } else {
      cur.totalWins += 1;
      if (new Date(w.selectedAt).getTime() > new Date(cur.lastWonAt).getTime()) {
        cur.lastWonAt = w.selectedAt;
        cur.daysSinceLastWin = days;
      }
    }
    const u = usersById.get(w.userId);
    const cId = u?.countryId || w.countryId;
    if (cId) winsByCountry.set(cId, (winsByCountry.get(cId) || 0) + 1);
    if (u?.admin1Id) winsByAdmin1.set(u.admin1Id, (winsByAdmin1.get(u.admin1Id) || 0) + 1);
    if (u?.cityId) winsByCity.set(u.cityId, (winsByCity.get(u.cityId) || 0) + 1);
  }
  return { byUser, winsByCountry, winsByAdmin1, winsByCity };
}

function getRegionIdForUser(user: AudienceUser, granularity: 'country' | 'admin1' | 'city'): string {
  if (granularity === 'country') return user.countryId;
  if (granularity === 'city') return user.cityId || user.admin1Id || user.countryId;
  return user.admin1Id || user.countryId;
}

function getRegionWinCount(
  history: UserWinHistorySummary,
  regionId: string,
  granularity: 'country' | 'admin1' | 'city'
): number {
  if (granularity === 'country') return history.winsByCountry.get(regionId) || 0;
  if (granularity === 'city') return history.winsByCity.get(regionId) || 0;
  return history.winsByAdmin1.get(regionId) || 0;
}

function deterministicFloat(serverSeed: string, tag: string): number {
  const digest = crypto.createHmac('sha256', serverSeed).update(tag).digest();
  // Read 48-bit unsigned integer -> uniform float strictly in (0, 1)
  const hi = digest.readUInt32BE(0);
  const lo = digest.readUInt16BE(4);
  const num = hi * 65536 + lo;
  return (num + 1) / (0x1000000000000 + 2);
}

interface ScoredCandidate {
  entryId: string;
  user: AudienceUser;
  regionId: string;
  regionName: string;
  weight: number;
  isZeroWinRegion: boolean;
  isNewUser: boolean;
  isDroughtUser: boolean;
  neverWonBefore: boolean;
  selectionReason: string;
}

function buildScoredCandidates(
  db: PlatformDatabase,
  campaign: Campaign,
  policy: CampaignDrawPolicy,
  history: UserWinHistorySummary,
  nowMs: number
): {
  candidates: ScoredCandidate[];
  excludedCooldownCount: number;
} {
  const existingWinnersForCamp = new Set(
    (db.winners || []).filter((w) => w.campaignId === campaign.id).map((w) => w.userId)
  );
  const usersById = new Map(db.users.map((u) => [u.id, u]));
  const eligibleEntries = db.entries.filter(
    (e) => e.campaignId === campaign.id && e.status === 'qualified' && !existingWinnersForCamp.has(e.userId)
  );

  const candidates: ScoredCandidate[] = [];
  let excludedCooldownCount = 0;
  const seenUsers = new Set<string>();

  for (const entry of eligibleEntries) {
    if (seenUsers.has(entry.userId)) continue;
    const user = usersById.get(entry.userId);
    if (!user || user.accountStatus === 'suspended' || user.accountStatus === 'deleted') continue;
    seenUsers.add(user.id);

    const winInfo = history.byUser.get(user.id);
    if (
      policy.winnerCooldownDays > 0 &&
      winInfo &&
      winInfo.daysSinceLastWin < policy.winnerCooldownDays
    ) {
      excludedCooldownCount += 1;
      continue;
    }

    const regionId = getRegionIdForUser(user, policy.regionGranularity);
    const regionWins = getRegionWinCount(history, regionId, policy.regionGranularity);
    const regionName = getGeoEntityById(regionId, db)?.name || regionId;
    const isZeroWinRegion = regionWins === 0;
    const accountAgeDays = daysSince(user.registeredAt, nowMs);
    const isNewUser = accountAgeDays <= policy.newUserWindowDays;
    const neverWonBefore = !winInfo || winInfo.totalWins === 0;
    const isDroughtUser = neverWonBefore || (winInfo.daysSinceLastWin >= policy.droughtWindowDays);

    let weight = 1;
    const reasons: string[] = [];

    if (policy.mode === 'zero_win_region' || policy.mode === 'balanced_equity') {
      if (isZeroWinRegion) {
        const mult = policy.mode === 'zero_win_region' ? policy.zeroWinRegionBoost * 1.4 : policy.zeroWinRegionBoost;
        weight *= mult;
        reasons.push('Zero-win region boost');
      }
    }
    if (policy.mode === 'new_user_priority' || policy.mode === 'balanced_equity') {
      if (isNewUser) {
        const mult = policy.mode === 'new_user_priority' ? policy.newUserBoost * 1.5 : policy.newUserBoost;
        weight *= mult;
        reasons.push('New member priority');
      }
    }
    if (policy.mode === 'win_drought' || policy.mode === 'balanced_equity') {
      if (isDroughtUser) {
        const droughtDepth = neverWonBefore
          ? 1.25
          : Math.min(1.5, 1 + Math.max(0, (winInfo!.daysSinceLastWin - policy.droughtWindowDays) / 180));
        const mult =
          policy.mode === 'win_drought'
            ? policy.droughtBoost * 1.4 * droughtDepth
            : policy.droughtBoost * (neverWonBefore ? 1.1 : 1);
        weight *= mult;
        reasons.push(neverWonBefore ? 'First-time winner priority' : 'Anti-fatigue win drought');
      }
    }

    if (policy.mode === 'uniform' || reasons.length === 0) {
      reasons.push(policy.mode === 'uniform' ? 'Uniform CSPRNG draw' : 'Standard weighted entry');
    }

    candidates.push({
      entryId: entry.id,
      user,
      regionId,
      regionName,
      weight: Number(weight.toFixed(3)),
      isZeroWinRegion,
      isNewUser,
      isDroughtUser,
      neverWonBefore,
      selectionReason: reasons.join(' · '),
    });
  }

  return { candidates, excludedCooldownCount };
}

export function expandRewardSlots(campaign: Campaign, requestedCount: number) {
  const tierRank = (tier?: string) =>
    tier === 'Grand Prize' ? 0 : tier === 'Secondary' ? 1 : 2;
  const sortedRewards = [...campaign.rewards].sort((a, b) => tierRank(a.tier) - tierRank(b.tier));
  const slots: (typeof campaign.rewards)[number][] = [];
  for (const r of sortedRewards) {
    const qty = Math.max(1, r.quantity || 1);
    for (let i = 0; i < qty; i++) slots.push(r);
  }
  const existingWinnersCount = 0;
  void existingWinnersCount;
  const fallback = sortedRewards[0];
  while (slots.length < requestedCount && fallback) {
    slots.push(fallback);
  }
  return slots.slice(0, requestedCount);
}

export interface FairDrawResult {
  batchId: string;
  executedAt: string;
  policy: CampaignDrawPolicy;
  serverSeed: string;
  seedCommitment: string;
  publicEntropy: string;
  eligiblePoolSize: number;
  excludedCooldownCount: number;
  excludedRegionCapCount: number;
  fairnessMetrics: {
    zeroWinRegionWinners: number;
    newUserWinners: number;
    droughtWinners: number;
    neverWonBeforeWinners: number;
    distinctRegionsAwarded: number;
  };
  selected: {
    entryId: string;
    user: AudienceUser;
    regionId: string;
    regionName: string;
    reward: Campaign['rewards'][number] | undefined;
    drawOrder: number;
    selectionWeight: number;
    selectionReason: string;
    isZeroWinRegion: boolean;
    isNewUser: boolean;
    isDroughtUser: boolean;
    neverWonBefore: boolean;
  }[];
}

export function selectFairWinners(
  db: PlatformDatabase,
  campaign: Campaign,
  opts?: {
    count?: number;
    policyOverride?: Partial<CampaignDrawPolicy>;
    serverSeedOverride?: string;
    executedAtOverride?: string;
    skipExistingRewardsOffset?: number;
  }
): FairDrawResult {
  const nowMs = Date.now();
  const executedAt = opts?.executedAtOverride || new Date(nowMs).toISOString();
  const policy = resolveDrawPolicy(campaign, opts?.policyOverride);
  const requestedCount = Math.max(1, Math.floor(opts?.count ?? policy.winnerCount));
  const history = computeUserWinHistory(db, campaign.organizationId, nowMs);
  const { candidates, excludedCooldownCount } = buildScoredCandidates(db, campaign, policy, history, nowMs);

  const serverSeed = opts?.serverSeedOverride || crypto.randomBytes(32).toString('hex');
  const seedCommitment = crypto.createHash('sha256').update(serverSeed).digest('hex');
  const entropyInput = `${campaign.id}|${executedAt}|${candidates.map((c) => c.entryId).sort().join(',')}`;
  const publicEntropy = crypto.createHash('sha256').update(entropyInput).digest('hex');

  const remaining = [...candidates];
  const picked: ScoredCandidate[] = [];
  const regionAwardCounts = new Map<string, number>();
  let excludedRegionCapCount = 0;

  const pickWithEfraimidis = (pool: ScoredCandidate[], saltPrefix: string): ScoredCandidate | null => {
    if (!pool.length) return null;
    let bestIdx = 0;
    let bestKey = -1;
    for (let i = 0; i < pool.length; i++) {
      const c = pool[i];
      const u = deterministicFloat(serverSeed, `${saltPrefix}:${publicEntropy}:${c.entryId}`);
      const key = Math.pow(u, 1 / Math.max(0.05, c.weight));
      if (key > bestKey) {
        bestKey = key;
        bestIdx = i;
      }
    }
    return pool[bestIdx];
  };

  // Phase 1: Optional stratified guarantee for zero-win regions (1 seat per distinct zero-win region)
  if (
    policy.guaranteeZeroWinRegions &&
    (policy.mode === 'zero_win_region' || policy.mode === 'balanced_equity')
  ) {
    const zeroWinRegionIds = Array.from(
      new Set(remaining.filter((c) => c.isZeroWinRegion).map((c) => c.regionId))
    );
    // Shuffle zero-win regions deterministically via HMAC-SHA256
    zeroWinRegionIds.sort((a, b) => {
      const fa = deterministicFloat(serverSeed, `reg:${publicEntropy}:${a}`);
      const fb = deterministicFloat(serverSeed, `reg:${publicEntropy}:${b}`);
      return fb - fa;
    });
    for (const rId of zeroWinRegionIds) {
      if (picked.length >= requestedCount) break;
      const regionalPool = remaining.filter((c) => c.regionId === rId);
      const chosen = pickWithEfraimidis(regionalPool, `strat:${rId}`);
      if (!chosen) continue;
      const rmIdx = remaining.findIndex((c) => c.entryId === chosen.entryId);
      if (rmIdx >= 0) remaining.splice(rmIdx, 1);
      picked.push({
        ...chosen,
        selectionReason: `Stratified zero-win region guarantee · ${chosen.selectionReason}`,
      });
      regionAwardCounts.set(rId, (regionAwardCounts.get(rId) || 0) + 1);
    }
  }

  // Phase 2: Weighted without-replacement draw (Efraimidis-Spirakis via HMAC-SHA256)
  while (picked.length < requestedCount && remaining.length > 0) {
    const eligibleNow = policy.maxWinsPerRegion
      ? remaining.filter((c) => (regionAwardCounts.get(c.regionId) || 0) < policy.maxWinsPerRegion!)
      : remaining;
    if (!eligibleNow.length) {
      excludedRegionCapCount = remaining.length;
      break;
    }
    const chosen = pickWithEfraimidis(eligibleNow, `draw:${picked.length}`);
    if (!chosen) break;
    const rmIdx = remaining.findIndex((c) => c.entryId === chosen.entryId);
    if (rmIdx >= 0) remaining.splice(rmIdx, 1);
    picked.push(chosen);
    regionAwardCounts.set(chosen.regionId, (regionAwardCounts.get(chosen.regionId) || 0) + 1);
  }

  const offset = opts?.skipExistingRewardsOffset || 0;
  const allSlots = expandRewardSlots(campaign, offset + picked.length);
  const rewardSlots = allSlots.slice(offset);

  const selected = picked.map((p, idx) => ({
    entryId: p.entryId,
    user: p.user,
    regionId: p.regionId,
    regionName: p.regionName,
    reward: rewardSlots[idx] || campaign.rewards[0],
    drawOrder: idx + 1,
    selectionWeight: p.weight,
    selectionReason: p.selectionReason,
    isZeroWinRegion: p.isZeroWinRegion,
    isNewUser: p.isNewUser,
    isDroughtUser: p.isDroughtUser,
    neverWonBefore: p.neverWonBefore,
  }));

  const distinctRegions = new Set(selected.map((s) => s.regionId));

  return {
    batchId: `drw_${crypto.randomUUID().slice(0, 8)}`,
    executedAt,
    policy: { ...policy, winnerCount: requestedCount },
    serverSeed,
    seedCommitment,
    publicEntropy,
    eligiblePoolSize: candidates.length,
    excludedCooldownCount,
    excludedRegionCapCount,
    fairnessMetrics: {
      zeroWinRegionWinners: selected.filter((s) => s.isZeroWinRegion).length,
      newUserWinners: selected.filter((s) => s.isNewUser).length,
      droughtWinners: selected.filter((s) => s.isDroughtUser).length,
      neverWonBeforeWinners: selected.filter((s) => s.neverWonBefore).length,
      distinctRegionsAwarded: distinctRegions.size,
    },
    selected,
  };
}

function computeGini(values: number[]): number {
  const nonNeg = values.filter((v) => v >= 0).sort((a, b) => a - b);
  const n = nonNeg.length;
  if (n === 0) return 0;
  const sum = nonNeg.reduce((a, b) => a + b, 0);
  if (sum === 0) return 0;
  let weightedSum = 0;
  for (let i = 0; i < n; i++) {
    weightedSum += (2 * (i + 1) - n - 1) * nonNeg[i];
  }
  return Number(Math.max(0, Math.min(1, weightedSum / (n * sum))).toFixed(3));
}

export function simulateFairDraw(
  db: PlatformDatabase,
  campaign: Campaign,
  opts?: { count?: number; policyOverride?: Partial<CampaignDrawPolicy>; iterations?: number }
) {
  const policy = resolveDrawPolicy(campaign, opts?.policyOverride);
  const count = Math.max(1, Math.min(100, Math.floor(opts?.count ?? policy.winnerCount)));
  const iterations = Math.max(20, Math.min(250, Math.floor(opts?.iterations || 80)));

  let zeroWinSum = 0;
  let newUserSum = 0;
  let droughtSum = 0;
  let neverWonSum = 0;
  let distinctRegionsSum = 0;
  let totalWinnersDrawn = 0;
  let eligiblePoolSize = 0;
  let excludedCooldownCount = 0;
  const regionWinFreq = new Map<string, { regionId: string; regionName: string; wins: number; isZeroWinRegion: boolean }>();

  for (let i = 0; i < iterations; i++) {
    const seed = crypto.createHash('sha256').update(`sim:${campaign.id}:${i}:${policy.mode}`).digest('hex');
    const run = selectFairWinners(db, campaign, {
      count,
      policyOverride: { ...policy, winnerCount: count },
      serverSeedOverride: seed,
    });
    eligiblePoolSize = run.eligiblePoolSize;
    excludedCooldownCount = run.excludedCooldownCount;
    zeroWinSum += run.fairnessMetrics.zeroWinRegionWinners;
    newUserSum += run.fairnessMetrics.newUserWinners;
    droughtSum += run.fairnessMetrics.droughtWinners;
    neverWonSum += run.fairnessMetrics.neverWonBeforeWinners;
    distinctRegionsSum += run.fairnessMetrics.distinctRegionsAwarded;
    totalWinnersDrawn += run.selected.length;

    for (const s of run.selected) {
      const cur = regionWinFreq.get(s.regionId) || {
        regionId: s.regionId,
        regionName: s.regionName,
        wins: 0,
        isZeroWinRegion: s.isZeroWinRegion,
      };
      cur.wins += 1;
      regionWinFreq.set(s.regionId, cur);
    }
  }

  const topRegions = Array.from(regionWinFreq.values())
    .sort((a, b) => b.wins - a.wins)
    .slice(0, 8)
    .map((r) => ({
      ...r,
      expectedWinSharePct: totalWinnersDrawn ? Number(((r.wins / totalWinnersDrawn) * 100).toFixed(1)) : 0,
    }));

  const gini = computeGini(Array.from(regionWinFreq.values()).map((r) => r.wins));

  return {
    iterations,
    policy: { ...policy, winnerCount: count },
    eligiblePoolSize,
    excludedCooldownCount,
    avgWinnersPerDraw: iterations ? Number((totalWinnersDrawn / iterations).toFixed(1)) : 0,
    expectedZeroWinRegionPct: totalWinnersDrawn ? Number(((zeroWinSum / totalWinnersDrawn) * 100).toFixed(1)) : 0,
    expectedNewUserPct: totalWinnersDrawn ? Number(((newUserSum / totalWinnersDrawn) * 100).toFixed(1)) : 0,
    expectedDroughtPct: totalWinnersDrawn ? Number(((droughtSum / totalWinnersDrawn) * 100).toFixed(1)) : 0,
    expectedNeverWonPct: totalWinnersDrawn ? Number(((neverWonSum / totalWinnersDrawn) * 100).toFixed(1)) : 0,
    expectedDistinctRegions: iterations ? Number((distinctRegionsSum / iterations).toFixed(1)) : 0,
    projectedRegionalGini: gini,
    topRegions,
  };
}

export function computeEquityAndFairnessIntelligence(
  db: PlatformDatabase,
  orgId: string | null
) {
  const nowMs = Date.now();
  const users = db.users.filter(
    (u) => (!orgId || u.organizationId === orgId) && u.accountStatus !== 'deleted'
  );
  const history = computeUserWinHistory(db, orgId, nowMs);
  const orgCampIds = new Set(
    db.campaigns.filter((c) => !orgId || c.organizationId === orgId).map((c) => c.id)
  );
  const totalWins = (db.winners || []).filter((w) => orgCampIds.has(w.campaignId)).length;

  let neverWonCount = 0;
  let drought60Count = 0;
  let drought30To59Count = 0;
  let recentWinnerCount = 0;
  let repeatWinnerCount = 0;
  const memberWinCounts: number[] = [];

  for (const u of users) {
    const info = history.byUser.get(u.id);
    if (!info || info.totalWins === 0) {
      neverWonCount += 1;
      memberWinCounts.push(0);
    } else {
      memberWinCounts.push(info.totalWins);
      if (info.totalWins >= 2) repeatWinnerCount += 1;
      if (info.daysSinceLastWin >= 60) drought60Count += 1;
      else if (info.daysSinceLastWin >= 30) drought30To59Count += 1;
      else recentWinnerCount += 1;
    }
  }

  // Zero-win regions with active registered audience (states/admin1 first, then countries)
  const membersByAdmin1 = new Map<string, number>();
  const verifiedByAdmin1 = new Map<string, number>();
  for (const u of users) {
    if (!u.admin1Id) continue;
    membersByAdmin1.set(u.admin1Id, (membersByAdmin1.get(u.admin1Id) || 0) + 1);
    if (u.verificationStatus !== 'unverified') {
      verifiedByAdmin1.set(u.admin1Id, (verifiedByAdmin1.get(u.admin1Id) || 0) + 1);
    }
  }

  const zeroWinRegions = Array.from(membersByAdmin1.entries())
    .filter(([admin1Id, count]) => count >= 2 && (history.winsByAdmin1.get(admin1Id) || 0) === 0)
    .map(([admin1Id, count]) => {
      const entity = getGeoEntityById(admin1Id, db);
      const country = entity?.parentId ? getGeoEntityById(entity.parentId, db) : undefined;
      return {
        geoId: admin1Id,
        name: entity?.name || admin1Id,
        parentName: country?.name || null,
        level: entity?.level || 'admin1',
        registeredUsers: count,
        verifiedUsers: verifiedByAdmin1.get(admin1Id) || 0,
        winsCount: 0,
      };
    })
    .sort((a, b) => b.registeredUsers - a.registeredUsers)
    .slice(0, 10);

  // Viral K-Factor across referral funnel
  const refEvents = db.referralEvents.filter((r) => !orgId || r.organizationId === orgId);
  const refClicks = refEvents.filter((r) => r.stage === 'click').length;
  const refCompleted = refEvents.filter((r) => r.stage === 'completed').length;
  const refVerified = refEvents.filter((r) => r.stage === 'verified').length;
  const activeReferrers = new Set(refEvents.map((r) => r.referrerUserId)).size || 1;
  const invitesPerReferrer = refClicks / activeReferrers;
  const inviteConversionRate = refClicks > 0 ? refCompleted / refClicks : 0;
  const viralKFactor = Number((invitesPerReferrer * inviteConversionRate).toFixed(2));
  const verifiedReferralSharePct = refCompleted > 0 ? Number(((refVerified / refCompleted) * 100).toFixed(1)) : 0;

  // Active Pool Capacity & Auto-Close Velocity Tracker
  const activeCampaigns = db.campaigns.filter((c) => (!orgId || c.organizationId === orgId) && c.status === 'active');
  const poolVelocity = activeCampaigns.map((c) => {
    const campEntries = db.entries.filter((e) => e.campaignId === c.id);
    const entryCount = campEntries.length;
    const maxEntries = Math.max(1, c.maxEntries || 1);
    const fillPct = Number(Math.min(100, (entryCount / maxEntries) * 100).toFixed(1));
    const spotsRemaining = Math.max(0, maxEntries - entryCount);
    const recent24h = campEntries.filter((e) => daysSince(e.enteredAt, nowMs) <= 1).length;
    const ageHours = Math.max(1, daysSince(c.startsAt, nowMs) * 24);
    const hourlyRate = recent24h > 0 ? recent24h / 24 : entryCount / ageHours;
    const etaHours = hourlyRate > 0 && spotsRemaining > 0 ? spotsRemaining / hourlyRate : null;
    const estimatedCloseAt =
      etaHours !== null && etaHours < 24 * 365
        ? new Date(nowMs + etaHours * 3_600_000).toISOString()
        : c.endsAt;
    const policy = resolveDrawPolicy(c);
    return {
      campaignId: c.id,
      slug: c.slug,
      name: c.name,
      entryCount,
      maxEntries,
      spotsRemaining,
      fillPct,
      closeOnMaxEntries: c.closeOnMaxEntries !== false,
      winnerCount: policy.winnerCount,
      drawMode: policy.mode,
      entriesLast24h: recent24h,
      hourlyRate: Number(hourlyRate.toFixed(2)),
      estimatedCloseAt,
      endsAt: c.endsAt,
    };
  });

  // Member equity distribution for bar chart
  const winnerGini = computeGini(memberWinCounts);
  const regionalWinValues = Array.from(membersByAdmin1.keys()).map((id) => history.winsByAdmin1.get(id) || 0);
  const regionalGini = computeGini(regionalWinValues);

  const memberEquityBreakdown = [
    { bucket: 'Never Won', count: neverWonCount },
    { bucket: 'Drought 60d+', count: drought60Count },
    { bucket: 'Drought 30–59d', count: drought30To59Count },
    { bucket: 'Won <30d', count: recentWinnerCount },
    { bucket: 'Repeat (2+)', count: repeatWinnerCount },
  ];

  // Newcomer readiness (joined within 30d)
  const newUsers30d = users.filter((u) => daysSince(u.registeredAt, nowMs) <= 30).length;
  const payoutReadyUsers = users.filter(
    (u) =>
      u.payoutAccount &&
      ((u.payoutAccount.preferredRail === 'crypto' && u.payoutAccount.walletAddress) ||
        (u.payoutAccount.preferredRail === 'fiat' && u.payoutAccount.accountNumber))
  ).length;

  return {
    totalMembers: users.length,
    totalWins,
    totalDrawRuns: (db.drawRuns || []).filter((d) => orgCampIds.has(d.campaignId)).length,
    winnerGiniIndex: winnerGini,
    regionalGiniIndex: regionalGini,
    equityScore: Math.round((1 - Math.min(1, regionalGini * 0.5 + winnerGini * 0.5)) * 100),
    newUsers30d,
    payoutReadyPct: users.length ? Number(((payoutReadyUsers / users.length) * 100).toFixed(1)) : 0,
    memberEquityBreakdown,
    zeroWinRegions,
    viralMetrics: {
      kFactor: viralKFactor,
      referralClicks: refClicks,
      completedReferrals: refCompleted,
      verifiedReferralSharePct,
    },
    poolVelocity,
  };
}

