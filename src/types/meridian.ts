export type AdminRole = 'super_admin' | 'org_admin' | 'campaign_manager' | 'data_analyst';

export type NavSection =
  | 'dashboard'
  | 'geo'
  | 'audience'
  | 'segments'
  | 'campaigns'
  | 'simulator'
  | 'acquisition'
  | 'analytics'
  | 'trust'
  | 'reports'
  | 'admin';

export interface SafeAdminUser {
  id: string;
  organizationId: string | null;
  email: string;
  fullName: string;
  role: AdminRole;
  mfaEnabled: boolean;
  status: 'active' | 'suspended';
  lastLoginAt: string | null;
  createdAt: string;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  primaryRegion: string;
  cohortMinSize: number;
  createdAt: string;
}

export interface Workspace {
  id: string;
  organizationId: string;
  name: string;
  regionFocus: string;
  defaultCurrency: string;
  createdAt: string;
}

export interface GeoEntity {
  id: string;
  parentId: string | null;
  level: 'continent' | 'country' | 'admin1' | 'admin2' | 'city' | 'locality';
  localLevelLabel: string;
  isoAlpha2?: string;
  isoNumeric?: string;
  name: string;
  lon: number;
  lat: number;
}

export interface GeoMetricRow {
  geoId: string;
  name: string;
  level: string;
  localLevelLabel: string;
  parentId: string | null;
  isoAlpha2?: string;
  isoNumeric?: string;
  lon: number;
  lat: number;
  isCustom?: boolean;
  childCount?: number;
  activeCampaignCount?: number;
  firstParty: {
    registeredUsers: number;
    verifiedUsers: number;
    verificationRatePct?: number;
    truemoiVerifiedUsers?: number;
    activeUsers: number;
    newUsersInPeriod: number;
    growthRatePct: number;
    avgEngagement: number;
    campaignParticipants: number;
    entriesCount?: number;
    winnersCount?: number;
    conversionRatePct: number;
    avgAcquisitionCostUsd: number;
    avgRiskScore?: number;
    riskFlaggedCount?: number;
    penetrationPctOfAddressable: number | null;
    suppressed: boolean;
  };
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
  level: string;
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

export interface OpportunityWeights {
  population: number;
  untappedHeadroom: number;
  growthRate: number;
  engagement: number;
  conversionRate: number;
  costEfficiency: number;
}

export interface SegmentRuleLeaf {
  id: string;
  type: 'rule';
  negate?: boolean;
  field: string;
  operator: string;
  value: string | number | boolean | string[] | [number, number];
}

export interface SegmentRuleGroup {
  id: string;
  type: 'group';
  combinator: 'AND' | 'OR';
  negate?: boolean;
  children: (SegmentRuleLeaf | SegmentRuleGroup)[];
}

export interface SessionBundle {
  token: string;
  user: SafeAdminUser;
  permissions: string[];
  organizations: Organization[];
  workspaces: Workspace[];
}

export function fmtNum(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return new Intl.NumberFormat('en-US').format(n);
}

export function fmtCompact(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
}

export function fmtUsd(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(n);
}

export function statusColorClass(status: string): string {
  const s = status.toLowerCase();
  if (['active', 'verified', 'fully_verified', 'qualified', 'connected', 'cleared', 'fulfilled'].includes(s)) {
    return 'text-emerald-700 dark:text-emerald-400';
  }
  if (['review', 'reviewing', 'paused', 'scheduled', 'unconfigured', 'pending', 'appealed', 'email_verified', 'phone_verified', 'medium'].includes(s)) {
    return 'text-amber-700 dark:text-amber-400';
  }
  if (['suspended', 'open', 'high', 'disqualified', 'degraded', 'revoked', 'failed'].includes(s)) {
    return 'text-red-700 dark:text-red-400';
  }
  return 'text-slate-600 dark:text-slate-400';
}

export function statusDotClass(status: string): string {
  const s = status.toLowerCase();
  if (['active', 'verified', 'fully_verified', 'qualified', 'connected', 'cleared', 'fulfilled'].includes(s)) {
    return 'bg-emerald-500';
  }
  if (['review', 'reviewing', 'paused', 'scheduled', 'unconfigured', 'pending', 'appealed', 'email_verified', 'phone_verified', 'medium'].includes(s)) {
    return 'bg-amber-500';
  }
  if (['suspended', 'open', 'high', 'disqualified', 'degraded', 'revoked', 'failed'].includes(s)) {
    return 'bg-red-500';
  }
  return 'bg-slate-400';
}
