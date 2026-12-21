import { describe, expect, it } from 'vitest';
import { buildSeedDatabase } from '../server/seed.ts';
import {
  checkCampaignEligibility,
  computeAttribution,
  computeGeoAggregations,
  detectAnomalies,
  evaluateFraudForUser,
  previewSegment,
  simulateCampaign,
} from '../server/engines.ts';
import type { SegmentRuleGroup } from '../server/types.ts';

describe('Meridian Core Analytical Engines', () => {
  const db = buildSeedDatabase();

  it('evaluates nested AND/OR segmentation rules and separates opted-in eligible counts', () => {
    const tree: SegmentRuleGroup = {
      id: 'root',
      type: 'group',
      combinator: 'AND',
      children: [
        { id: 'c1', type: 'rule', field: 'countryId', operator: 'in', value: ['ctry_ng', 'ctry_gh'] },
        {
          id: 'g1',
          type: 'group',
          combinator: 'OR',
          children: [
            { id: 'i1', type: 'rule', field: 'interest', operator: 'contains', value: 'Technology' },
            { id: 'i2', type: 'rule', field: 'interest', operator: 'contains', value: 'Fintech' },
          ],
        },
      ],
    };
    const res = previewSegment(db.users, tree, 5);
    expect(res.suppressedByPrivacyThreshold).toBe(false);
    expect(res.totalMatching).toBeGreaterThan(20);
    expect(res.eligibleForActivation).toBeLessThanOrEqual(res.totalMatching);
    expect(res.eligibleForActivation + res.excludedNoMarketingConsent).toBeLessThanOrEqual(res.totalMatching + res.excludedFlaggedOrSuspended);
  });

  it('enforces k-anonymity cohort suppression when matching users are below threshold', () => {
    const tree: SegmentRuleGroup = {
      id: 'root',
      type: 'group',
      combinator: 'AND',
      children: [
        { id: 'c1', type: 'rule', field: 'countryId', operator: 'eq', value: 'ctry_ng' },
        { id: 'a1', type: 'rule', field: 'age', operator: 'eq', value: 61 },
      ],
    };
    const res = previewSegment(db.users, tree, 100);
    if (res.matchingUsers.length === 0) {
      expect(res.totalMatching).toBe(0);
    }
    const strict = previewSegment(db.users.slice(0, 3), { id: 'r', type: 'group', combinator: 'AND', children: [] }, 5);
    expect(strict.suppressedByPrivacyThreshold).toBe(true);
    expect(strict.totalMatching).toBe(0);
  });

  it('strictly separates first-party geo aggregates from external population estimates', () => {
    const rows = computeGeoAggregations(db, 'org_meridian_global', 'country', null, 30);
    const ng = rows.find((r) => r.geoId === 'ctry_ng');
    expect(ng).toBeDefined();
    expect(ng!.firstParty.registeredUsers).toBeGreaterThan(0);
    expect(ng!.externalEstimate?.estimatedPopulation).toBeGreaterThan(200_000_000);
    expect(ng!.firstParty.registeredUsers).toBeLessThan(ng!.externalEstimate!.estimatedPopulation);
    expect(ng!.opportunityScore).toBeGreaterThan(0);
    expect(ng!.opportunityScore).toBeLessThanOrEqual(100);
  });

  it('recalculates attribution differently across first_touch, last_touch, and linear_multi_touch', () => {
    const first = computeAttribution(db, 'org_meridian_global', 'first_touch');
    const last = computeAttribution(db, 'org_meridian_global', 'last_touch');
    const linear = computeAttribution(db, 'org_meridian_global', 'linear_multi_touch');
    expect(first.length).toBeGreaterThan(0);
    expect(last.length).toBeGreaterThan(0);
    expect(linear.length).toBeGreaterThan(0);
    const sumFirst = first.reduce((s, x) => s + x.attributedUsers, 0);
    const sumLinear = Math.round(linear.reduce((s, x) => s + x.attributedUsers, 0));
    expect(sumLinear).toBeCloseTo(sumFirst, -1);
  });

  it('runs multi-scenario campaign simulation with transparent assumptions', () => {
    const sim = simulateCampaign(db, 'org_meridian_global', {
      name: 'Referral Test',
      targetGeoIds: ['ctry_ng'],
      budgetUsd: 5000,
      durationDays: 30,
      expectedEntryIncentiveUsd: 200,
      channelMix: 'referral',
    });
    expect(sim.estimates.expectedRegistrations).toBeGreaterThan(0);
    expect(sim.estimates.rangeLowVerified).toBeLessThan(sim.estimates.rangeHighVerified);
    expect(sim.assumptions.length).toBeGreaterThanOrEqual(3);
  });

  it('enforces campaign eligibility rules for age, geography, verification, and consent', () => {
    const campaign = db.campaigns.find((c) => c.id === 'cmp_delta_tech')!;
    const ok = checkCampaignEligibility(campaign, {
      age: 24,
      countryId: 'ctry_ng',
      admin1Id: 'ng_la',
      cityId: 'city_lagos_ikeja',
      verificationStatus: 'email_verified',
      marketingConsent: true,
      previousCampaignIds: [],
    });
    expect(ok.eligible).toBe(true);

    const minor = checkCampaignEligibility(campaign, {
      age: 16,
      countryId: 'ctry_ng',
      admin1Id: 'ng_la',
      cityId: 'city_lagos_ikeja',
      verificationStatus: 'email_verified',
      marketingConsent: true,
      previousCampaignIds: [],
    });
    expect(minor.eligible).toBe(false);
    expect(minor.reasons.length).toBeGreaterThan(0);
  });

  it('flags disposable email domains and detects z-score anomalies', () => {
    const flagged = { ...db.users[0], email: 'spammer@mailinator.com' };
    const fraud = evaluateFraudForUser(db, flagged, db.fraudRules);
    expect(fraud.riskScore).toBeGreaterThanOrEqual(45);
    expect(fraud.signals.some((s) => s.signalType === 'disposable_email')).toBe(true);

    const series = [
      { date: '12-01', count: 5 },
      { date: '12-02', count: 6 },
      { date: '12-03', count: 5 },
      { date: '12-04', count: 4 },
      { date: '12-05', count: 5 },
      { date: '12-06', count: 6 },
      { date: '12-07', count: 28 },
    ];
    const anomalies = detectAnomalies(series);
    expect(anomalies.some((a) => a.direction === 'spike')).toBe(true);
  });
});
