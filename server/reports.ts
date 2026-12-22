import type { PlatformDatabase } from './types.ts';
import {
  computeAttribution,
  computeDashboardMetrics,
  computeGeoAggregations,
  previewSegment,
} from './engines.ts';
import { GEO_BY_ID } from './geoData.ts';

export const REPORT_CATALOG = [
  { key: 'executive_summary', title: 'Executive Audience Summary', category: 'Executive' },
  { key: 'geographic_market', title: 'Geographic Market Penetration', category: 'Geospatial' },
  { key: 'state_region_comparison', title: 'State / Region / LGA Comparison', category: 'Geospatial' },
  { key: 'demographic_composition', title: 'Voluntary Demographic Composition', category: 'Audience' },
  { key: 'interest_profile', title: 'Interest & Preference Distribution', category: 'Audience' },
  { key: 'acquisition_performance', title: 'Acquisition Channel & CPA Performance', category: 'Growth' },
  { key: 'referral_leaderboard', title: 'Referral Program Leaderboard', category: 'Growth' },
  { key: 'campaign_performance', title: 'Campaign & Giveaway Performance', category: 'Campaigns' },
  { key: 'campaign_cost_roi', title: 'Campaign Cost & Reward Utilization', category: 'Campaigns' },
  { key: 'segment_performance', title: 'Saved Segment Reach & Consent', category: 'Segments' },
  { key: 'fraud_trust_summary', title: 'Fraud Signals & Investigation Summary', category: 'Trust' },
  { key: 'retention_engagement', title: 'Engagement & Cohort Activity Breakdown', category: 'Analytics' },
  { key: 'governance_audit', title: 'Governance, Consent & Audit Compliance', category: 'Compliance' },
] as const;

export type ReportKey = (typeof REPORT_CATALOG)[number]['key'];

export interface GeneratedReport {
  reportKey: string;
  title: string;
  category: string;
  generatedAt: string;
  dateRangeDays: number;
  cohortMinSize: number;
  suppressedNote: string;
  dataDisclosure: string;
  columns: string[];
  rows: Record<string, string | number>[];
}

export function generateReport(
  db: PlatformDatabase,
  orgId: string | null,
  reportKey: string,
  rangeDays = 30,
  cohortMinSize = 5
): GeneratedReport {
  const def = REPORT_CATALOG.find((r) => r.key === reportKey) || REPORT_CATALOG[0];
  const users = db.users.filter((u) => (!orgId || u.organizationId === orgId) && u.accountStatus !== 'deleted');
  const entries = db.entries.filter((e) => !orgId || e.organizationId === orgId);
  const campaigns = db.campaigns.filter((c) => !orgId || c.organizationId === orgId);
  const base: Omit<GeneratedReport, 'columns' | 'rows'> = {
    reportKey: def.key,
    title: def.title,
    category: def.category,
    generatedAt: new Date().toISOString(),
    dateRangeDays: rangeDays,
    cohortMinSize,
    suppressedNote: `Cohorts smaller than ${cohortMinSize} users are privacy-suppressed (displayed as 0 or omitted).`,
    dataDisclosure: `${db.meta.datasetLabel}. First-party platform metrics are separated from UN WPP / World Bank macro reference estimates.`,
  };

  switch (def.key) {
    case 'executive_summary': {
      const m = computeDashboardMetrics(db, orgId, rangeDays);
      return {
        ...base,
        columns: ['Metric', 'Value', 'Unit'],
        rows: [
          { Metric: 'Total Registered Users', Value: m.kpis.totalRegistered, Unit: 'users' },
          { Metric: 'Verified Users', Value: m.kpis.verifiedUsers, Unit: 'users' },
          { Metric: 'Verification Rate', Value: m.kpis.verifiedSharePct, Unit: '%' },
          { Metric: 'Active Users (30d)', Value: m.kpis.activeUsers, Unit: 'users' },
          { Metric: `New Users (${rangeDays}d)`, Value: m.kpis.newUsers, Unit: 'users' },
          { Metric: 'Period Growth Rate', Value: m.kpis.growthPct, Unit: '%' },
          { Metric: 'Daily Active Users (DAU)', Value: m.kpis.dau, Unit: 'users' },
          { Metric: 'Monthly Active Users (MAU)', Value: m.kpis.mau, Unit: 'users' },
          { Metric: 'Average Acquisition Cost (CPA)', Value: m.kpis.avgCpa, Unit: 'USD' },
          { Metric: 'Campaign Conversion Rate', Value: m.kpis.avgConversionPct, Unit: '%' },
          { Metric: 'Retention Rate', Value: m.kpis.retentionRatePct, Unit: '%' },
          { Metric: 'Open Fraud Investigations', Value: m.kpis.suspiciousRegistrations, Unit: 'cases' },
        ],
      };
    }
    case 'geographic_market': {
      const geos = computeGeoAggregations(db, orgId, 'country', null, rangeDays, undefined, cohortMinSize);
      return {
        ...base,
        columns: ['Country', 'FirstParty_Registered', 'Verified', 'Growth_Pct', 'External_Est_Pop', 'Penetration_Pct', 'Opportunity_Score', 'External_Source'],
        rows: geos.map((g) => ({
          Country: g.name,
          FirstParty_Registered: g.firstParty.registeredUsers,
          Verified: g.firstParty.verifiedUsers,
          Growth_Pct: g.firstParty.growthRatePct,
          External_Est_Pop: g.externalEstimate?.estimatedPopulation ?? 0,
          Penetration_Pct: g.firstParty.penetrationPctOfAddressable ?? 0,
          Opportunity_Score: g.opportunityScore,
          External_Source: g.externalEstimate?.sourceName ?? 'None',
        })),
      };
    }
    case 'state_region_comparison': {
      const geos = computeGeoAggregations(db, orgId, 'admin1', null, rangeDays, undefined, cohortMinSize);
      return {
        ...base,
        columns: ['Region', 'Level_Label', 'Registered', 'Verified', 'Active', 'Avg_Engagement', 'CPA_USD', 'Opportunity_Score'],
        rows: geos.map((g) => ({
          Region: g.name,
          Level_Label: g.localLevelLabel,
          Registered: g.firstParty.registeredUsers,
          Verified: g.firstParty.verifiedUsers,
          Active: g.firstParty.activeUsers,
          Avg_Engagement: g.firstParty.avgEngagement,
          CPA_USD: g.firstParty.avgAcquisitionCostUsd,
          Opportunity_Score: g.opportunityScore,
        })),
      };
    }
    case 'demographic_composition': {
      const brackets = ['18-24', '25-34', '35-44', '45-54', '55+'] as const;
      return {
        ...base,
        columns: ['Age_Bracket', 'Users', 'Share_Pct', 'Verified_Users'],
        rows: brackets.map((b) => {
          const grp = users.filter((u) => u.ageBracket === b);
          const count = grp.length < cohortMinSize ? 0 : grp.length;
          return {
            Age_Bracket: b,
            Users: count,
            Share_Pct: users.length && count ? Number(((count / users.length) * 100).toFixed(1)) : 0,
            Verified_Users: count ? grp.filter((u) => u.verificationStatus !== 'unverified').length : 0,
          };
        }),
      };
    }
    case 'interest_profile': {
      const map = new Map<string, number>();
      for (const u of users) for (const i of u.interests) map.set(i, (map.get(i) || 0) + 1);
      return {
        ...base,
        columns: ['Interest', 'Users', 'Share_Pct'],
        rows: Array.from(map.entries())
          .sort((a, b) => b[1] - a[1])
          .map(([interest, c]) => ({
            Interest: interest,
            Users: c < cohortMinSize ? 0 : c,
            Share_Pct: users.length && c >= cohortMinSize ? Number(((c / users.length) * 100).toFixed(1)) : 0,
          })),
      };
    }
    case 'acquisition_performance': {
      const attr = computeAttribution(db, orgId, 'linear_multi_touch');
      return {
        ...base,
        columns: ['Channel', 'Attributed_Users', 'Verified_Users', 'Verification_Pct', 'Spend_USD', 'Cost_Per_Verified_USD', 'Avg_Engagement'],
        rows: attr.map((a) => ({
          Channel: a.channel,
          Attributed_Users: a.attributedUsers,
          Verified_Users: a.verifiedUsers,
          Verification_Pct: a.verificationRatePct,
          Spend_USD: a.spendUsd,
          Cost_Per_Verified_USD: a.costPerVerifiedUser,
          Avg_Engagement: a.avgEngagementScore,
        })),
      };
    }
    case 'referral_leaderboard': {
      const refs = users
        .filter((u) => u.referralContribution > 0)
        .sort((a, b) => b.referralContribution - a.referralContribution)
        .slice(0, 25);
      return {
        ...base,
        columns: ['User', 'Country', 'Referrals', 'Verification', 'Risk_Score'],
        rows: refs.map((u) => ({
          User: `${u.firstName} ${u.lastName}`,
          Country: GEO_BY_ID.get(u.countryId)?.name || u.countryId,
          Referrals: u.referralContribution,
          Verification: u.verificationStatus,
          Risk_Score: u.riskScore,
        })),
      };
    }
    case 'campaign_performance': {
      return {
        ...base,
        columns: ['Campaign', 'Category', 'Status', 'Total_Entries', 'Qualified', 'Review_Queue', 'Budget_USD'],
        rows: campaigns.map((c) => {
          const ce = entries.filter((e) => e.campaignId === c.id);
          return {
            Campaign: c.name,
            Category: c.category,
            Status: c.status,
            Total_Entries: ce.length,
            Qualified: ce.filter((e) => e.status === 'qualified').length,
            Review_Queue: ce.filter((e) => e.status === 'review').length,
            Budget_USD: c.budgetUsd,
          };
        }),
      };
    }
    case 'campaign_cost_roi': {
      return {
        ...base,
        columns: ['Campaign', 'Budget_USD', 'Reward_Liability_USD', 'Qualified_Entries', 'Cost_Per_Qualified_USD'],
        rows: campaigns.map((c) => {
          const rewardPool = c.rewards.reduce((s, r) => s + r.unitValueUsd * r.quantity, 0);
          const qualified = entries.filter((e) => e.campaignId === c.id && e.status === 'qualified').length;
          return {
            Campaign: c.name,
            Budget_USD: c.budgetUsd,
            Reward_Liability_USD: rewardPool,
            Qualified_Entries: qualified,
            Cost_Per_Qualified_USD: qualified ? Number((c.budgetUsd / qualified).toFixed(2)) : 0,
          };
        }),
      };
    }
    case 'segment_performance': {
      const segs = db.segments.filter((s) => !orgId || s.organizationId === orgId);
      return {
        ...base,
        columns: ['Segment', 'Version', 'Total_Matching', 'Eligible_Marketing', 'Excluded_No_Consent', 'Avg_Engagement', 'Suppressed'],
        rows: segs.map((s) => {
          const p = previewSegment(users, s.conditionTree, cohortMinSize);
          return {
            Segment: s.name,
            Version: s.version,
            Total_Matching: p.totalMatching,
            Eligible_Marketing: p.eligibleForActivation,
            Excluded_No_Consent: p.excludedNoMarketingConsent,
            Avg_Engagement: p.avgEngagement,
            Suppressed: p.suppressedByPrivacyThreshold ? 'Yes' : 'No',
          };
        }),
      };
    }
    case 'fraud_trust_summary': {
      const cases = db.investigations.filter((i) => !orgId || i.organizationId === orgId);
      const signals = db.fraudSignals.filter((s) => !orgId || s.organizationId === orgId);
      const types = Array.from(new Set(signals.map((s) => s.signalType)));
      return {
        ...base,
        columns: ['Metric_Or_Signal', 'Count', 'Severity_Note'],
        rows: [
          { Metric_Or_Signal: 'Open Investigation Cases', Count: cases.filter((c) => c.status === 'open').length, Severity_Note: 'Awaiting human review' },
          { Metric_Or_Signal: 'Cleared / False Positives', Count: cases.filter((c) => c.status === 'cleared').length, Severity_Note: 'No punitive action taken' },
          { Metric_Or_Signal: 'Suspended Accounts', Count: cases.filter((c) => c.status === 'suspended').length, Severity_Note: 'Manual human decision' },
          ...types.map((t) => ({
            Metric_Or_Signal: `Signal: ${t}`,
            Count: signals.filter((s) => s.signalType === t).length,
            Severity_Note: 'Automated risk indicator',
          })),
        ],
      };
    }
    case 'retention_engagement': {
      const tiers = [
        { label: 'High (70–100)', min: 70, max: 100 },
        { label: 'Moderate (40–69)', min: 40, max: 69 },
        { label: 'Low (0–39)', min: 0, max: 39 },
      ];
      return {
        ...base,
        columns: ['Engagement_Tier', 'Users', 'Marketing_OptIn_Pct', 'Avg_Sessions_30d'],
        rows: tiers.map((t) => {
          const grp = users.filter((u) => u.engagementScore >= t.min && u.engagementScore <= t.max);
          return {
            Engagement_Tier: t.label,
            Users: grp.length,
            Marketing_OptIn_Pct: grp.length ? Number(((grp.filter((u) => u.marketingConsent).length / grp.length) * 100).toFixed(1)) : 0,
            Avg_Sessions_30d: grp.length ? Number((grp.reduce((s, u) => s + u.engagementFrequency, 0) / grp.length).toFixed(1)) : 0,
          };
        }),
      };
    }
    case 'governance_audit':
    default: {
      const audits = db.auditLogs.filter((a) => !orgId || !a.organizationId || a.organizationId === orgId).slice(-50).reverse();
      return {
        ...base,
        columns: ['Timestamp', 'Actor', 'Action', 'Entity_Type', 'Detail'],
        rows: audits.map((a) => ({
          Timestamp: a.createdAt,
          Actor: a.actorLabel,
          Action: a.action,
          Entity_Type: a.entityType,
          Detail: a.detail,
        })),
      };
    }
  }
}

export function reportToCsv(report: GeneratedReport): string {
  const esc = (v: unknown) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) {
      s = `'${s}`;
    }
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const headerComment = [
    `# ${report.title}`,
    `# Generated: ${report.generatedAt}`,
    `# Range: Last ${report.dateRangeDays} days`,
    `# Disclosure: ${report.dataDisclosure}`,
    `# Privacy: ${report.suppressedNote}`,
  ].join('\n');
  const head = report.columns.map(esc).join(',');
  const body = report.rows.map((r) => report.columns.map((c) => esc(r[c])).join(',')).join('\n');
  return `${headerComment}\n${head}\n${body}\n`;
}
