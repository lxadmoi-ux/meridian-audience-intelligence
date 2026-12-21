import type {
  AcquisitionChannel,
  AttributionModel,
  AudienceUser,
  Campaign,
  FraudRuleThresholds,
  GeographicEntity,
  OpportunityWeights,
  PlatformDatabase,
  SegmentRuleGroup,
  SegmentRuleLeaf,
} from './types.ts';
import {
  COUNTRIES,
  DISPOSABLE_EMAIL_DOMAINS,
  EXTERNAL_DEMOGRAPHICS,
  GEO_BY_ID,
} from './geoData.ts';

const DAY_MS = 86_400_000;

export function daysSince(iso: string, nowMs = Date.now()): number {
  return Math.max(0, (nowMs - new Date(iso).getTime()) / DAY_MS);
}

/**
 * Recursive nested AND/OR segmentation evaluator.
 */
function evaluateLeaf(user: AudienceUser, leaf: SegmentRuleLeaf, nowMs: number): boolean {
  let raw: unknown;
  switch (leaf.field) {
    case 'countryId': raw = user.countryId; break;
    case 'admin1Id': raw = user.admin1Id; break;
    case 'cityId': raw = user.cityId; break;
    case 'age': raw = user.age; break;
    case 'genderVoluntary': raw = user.genderVoluntary; break;
    case 'interest': raw = user.interests; break;
    case 'verificationStatus': raw = user.verificationStatus; break;
    case 'accountStatus': raw = user.accountStatus; break;
    case 'registrationSource': raw = user.registrationSource; break;
    case 'engagementScore': raw = user.engagementScore; break;
    case 'lastActiveDays': raw = daysSince(user.lastActiveAt, nowMs); break;
    case 'marketingConsent': raw = user.marketingConsent; break;
    case 'hasCampaignParticipation': raw = user.previousCampaignIds.length > 0; break;
    case 'referralContribution': raw = user.referralContribution; break;
    case 'riskScore': raw = user.riskScore; break;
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
  nowMs = Date.now()
): boolean {
  if (node.type === 'rule') return evaluateLeaf(user, node, nowMs);
  if (!node.children.length) return true;
  const result = node.combinator === 'AND'
    ? node.children.every((child) => evaluateSegmentNode(user, child, nowMs))
    : node.children.some((child) => evaluateSegmentNode(user, child, nowMs));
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
  nowMs = Date.now()
): SegmentPreviewResult {
  const nonDeleted = users.filter((u) => u.accountStatus !== 'deleted');
  const matched = nonDeleted.filter((u) => evaluateSegmentNode(u, tree, nowMs));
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
      name: GEO_BY_ID.get(geoId)?.name || geoId,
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
  // First-party platform data (strictly separated)
  firstParty: {
    registeredUsers: number;
    verifiedUsers: number;
    activeUsers: number;
    newUsersInPeriod: number;
    growthRatePct: number;
    avgEngagement: number;
    campaignParticipants: number;
    conversionRatePct: number;
    avgAcquisitionCostUsd: number;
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

export const DEFAULT_OPPORTUNITY_WEIGHTS: OpportunityWeights = {
  population: 20,
  untappedHeadroom: 20,
  growthRate: 20,
  engagement: 15,
  conversionRate: 15,
  costEfficiency: 10,
};

export function computeGeoAggregations(
  db: PlatformDatabase,
  orgId: string | null,
  level: 'country' | 'admin1' | 'city',
  parentId?: string | null,
  rangeDays = 30,
  weights: OpportunityWeights = DEFAULT_OPPORTUNITY_WEIGHTS,
  cohortMinSize = 5
): GeoMetricRow[] {
  const nowMs = Date.now();
  const users = db.users.filter(
    (u) => (!orgId || u.organizationId === orgId) && u.accountStatus !== 'deleted'
  );
  const entryUserIds = new Set(
    db.entries.filter((e) => !orgId || e.organizationId === orgId).map((e) => e.userId)
  );

  const entities = level === 'country'
    ? COUNTRIES
    : level === 'admin1'
      ? Array.from(GEO_BY_ID.values()).filter((g) => g.level === 'admin1' && (!parentId || g.parentId === parentId))
      : Array.from(GEO_BY_ID.values()).filter((g) => g.level === 'city' && (!parentId || g.parentId === parentId));

  const rawRows = entities.map((entity) => {
    const bucket = users.filter((u) =>
      level === 'country'
        ? u.countryId === entity.id
        : level === 'admin1'
          ? u.admin1Id === entity.id
          : u.cityId === entity.id
    );
    const total = bucket.length;
    const verified = bucket.filter((u) => u.verificationStatus !== 'unverified').length;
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
    const participants = bucket.filter((u) => entryUserIds.has(u.id)).length;
    const convPct = total ? Number(((participants / total) * 100).toFixed(1)) : 0;
    const avgCpa = total ? Number((bucket.reduce((s, u) => s + u.acquisitionCostUsd, 0) / total).toFixed(2)) : 0;
    const suppressed = total > 0 && total < cohortMinSize && level === 'city';
    const ext = EXTERNAL_DEMOGRAPHICS[entity.id] || null;

    const penPct = ext && ext.addressableAdultPopulation > 0 && total > 0
      ? Number(((total / ext.addressableAdultPopulation) * 100).toFixed(6))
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
      firstParty: {
        registeredUsers: suppressed ? 0 : total,
        verifiedUsers: suppressed ? 0 : verified,
        activeUsers: suppressed ? 0 : active,
        newUsersInPeriod: suppressed ? 0 : newInPeriod,
        growthRatePct: suppressed ? 0 : growthPct,
        avgEngagement: suppressed ? 0 : avgEng,
        campaignParticipants: suppressed ? 0 : participants,
        conversionRatePct: suppressed ? 0 : convPct,
        avgAcquisitionCostUsd: suppressed ? 0 : avgCpa,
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
          input.targetGeoIds.includes(u.cityId)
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
  const effectiveCpa = Math.max(0.4, avgHistoricalCpa * channelMultiplier[input.channelMix]);
  const incentiveBoost = Math.min(1.45, 1 + Math.log1p(Math.max(0, input.expectedEntryIncentiveUsd)) * 0.08);
  const durationFactor = Math.min(1.25, 0.7 + input.durationDays / 45);
  const historicalVerifiedRate = fallbackPool.length
    ? fallbackPool.filter((u) => u.verificationStatus !== 'unverified').length / fallbackPool.length
    : 0.65;

  const baseProjectedReach = Math.round((input.budgetUsd / effectiveCpa) * 3.8 * durationFactor);
  const baseRegistrations = Math.round((input.budgetUsd / effectiveCpa) * incentiveBoost);
  const baseVerified = Math.round(baseRegistrations * historicalVerifiedRate);
  const baseReferralLift = Math.round(baseVerified * (input.channelMix === 'referral' ? 0.34 : 0.16));
  const totalExpectedUsers = baseRegistrations + baseReferralLift;
  const totalVerified = Math.round(totalExpectedUsers * historicalVerifiedRate);
  const riskFlagPct = input.expectedEntryIncentiveUsd >= 500 ? 7.8 : input.channelMix === 'referral' ? 4.9 : 2.8;
  const confidenceLevel = sampleSize >= 60 ? 'high' : sampleSize >= 20 ? 'medium' : 'low';

  return {
    name: input.name,
    channelMix: input.channelMix,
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
      estimatedFraudReviewRatePct: riskFlagPct,
      rangeLowVerified: Math.round(totalVerified * 0.78),
      rangeHighVerified: Math.round(totalVerified * 1.22),
    },
    formulaDisclosure:
      'Expected Registrations = (Budget ÷ Channel-Adjusted Historical CPA) × Incentive Elasticity × (1 + Referral Multiplier). Verified Users = Expected Registrations × Cohort Verification Rate.',
    assumptions: [
      `Historical baseline CPA: $${avgHistoricalCpa.toFixed(2)} (sample n=${fallbackPool.length}${sampleSize < 10 ? ', fell back to org-wide cohort' : ''})`,
      `Channel multiplier (${input.channelMix}): ${channelMultiplier[input.channelMix]}×`,
      `Incentive elasticity boost: ${incentiveBoost.toFixed(2)}× based on $${input.expectedEntryIncentiveUsd} reward tier`,
      'Projections are directional simulations, not guaranteed outcomes.',
    ],
  };
}

export function evaluateFraudForUser(
  db: PlatformDatabase,
  user: AudienceUser,
  rules: FraudRuleThresholds
): { riskScore: number; signals: { signalType: 'disposable_email' | 'velocity_burst' | 'shared_device_hash'; severity: 'low' | 'medium' | 'high'; riskPoints: number; summary: string }[] } {
  const signals: { signalType: 'disposable_email' | 'velocity_burst' | 'shared_device_hash'; severity: 'low' | 'medium' | 'high'; riskPoints: number; summary: string }[] = [];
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

  const oneHourAgo = Date.now() - 3_600_000;
  const recentSameGeo = db.users.filter(
    (u) => u.cityId === user.cityId && new Date(u.registeredAt).getTime() >= oneHourAgo
  ).length;
  if (recentSameGeo >= rules.velocityRegistrationsPerHour) {
    signals.push({
      signalType: 'velocity_burst',
      severity: 'high',
      riskPoints: 25,
      summary: `${recentSameGeo} registrations in same city within 1 hour (threshold ${rules.velocityRegistrationsPerHour}).`,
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
    verificationStatus: AudienceUser['verificationStatus'];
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
      e.allowedGeoIds.includes(user.cityId);
    if (!allowed) reasons.push('Your selected location is outside this campaign eligibility zone.');
  }

  if (e.requireVerification && user.verificationStatus === 'unverified') {
    reasons.push('Email or phone verification is required before qualifying.');
  }

  if (e.requireMarketingConsent && !user.marketingConsent) {
    reasons.push('Explicit marketing consent is required to enter this campaign.');
  }

  if (!e.allowPreviousParticipants && user.previousCampaignIds.includes(campaign.id)) {
    reasons.push('Previous participants are not eligible to re-enter.');
  }

  return { eligible: reasons.length === 0, reasons };
}
