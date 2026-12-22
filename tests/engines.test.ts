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

describe('Argxi Audience Core Analytical Engines', () => {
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

  it('neutralizes CSV formula injection payloads and enforces tenant org isolation', async () => {
    const { canAccessOrg, sanitizeCsvCell } = await import('../server/auth.ts');
    expect(sanitizeCsvCell('=CMD|"/C calc"!A0')).toBe(`"'=CMD|""/C calc""!A0"`);
    expect(sanitizeCsvCell('+1+2').startsWith("'+")).toBe(true);
    expect(sanitizeCsvCell('-5').startsWith("'-")).toBe(true);
    expect(sanitizeCsvCell('@SUM(A1:A2)').startsWith("'@")).toBe(true);
    expect(sanitizeCsvCell('Lagos')).toBe('Lagos');

    const superReq: any = { adminUser: { role: 'super_admin', organizationId: 'org_a' } };
    const orgAReq: any = { adminUser: { role: 'campaign_manager', organizationId: 'org_a' } };
    expect(canAccessOrg(superReq, 'org_b')).toBe(true);
    expect(canAccessOrg(orgAReq, 'org_a')).toBe(true);
    expect(canAccessOrg(orgAReq, 'org_b')).toBe(false);
    expect(canAccessOrg(orgAReq, null)).toBe(false);
  });

  it('blocks member session tokens from accessing admin middleware routes', async () => {
    const { createAuthMiddleware, signMemberToken } = await import('../server/auth.ts');
    const memberToken = signMemberToken(db.users[0]);
    const mw = createAuthMiddleware(() => db.adminUsers[0]);

    let statusCode = 0;
    let body: any = null;
    let nextCalled = false;
    const req: any = { headers: { authorization: `Bearer ${memberToken}` } };
    const res: any = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: any) {
        body = payload;
        return this;
      },
    };
    mw(req, res, () => {
      nextCalled = true;
    });
    expect(nextCalled).toBe(false);
    expect(statusCode).toBe(403);
    expect(body?.error).toMatch(/Administrator privileges required/i);
  });

  it('auto-bootstraps valid whitelabel defaults with safe hex colors', async () => {
    const { buildDefaultWhitelabel } = await import('../server/store.ts');
    const wl = buildDefaultWhitelabel();
    expect(wl.brandName.length).toBeGreaterThanOrEqual(2);
    expect(wl.primaryColor).toMatch(/^#[0-9a-fA-F]{6}$/);
    expect(wl.accentColor).toMatch(/^#[0-9a-fA-F]{6}$/);
    expect(db.whitelabel.brandName).toBeDefined();
    expect(typeof db.whitelabel.requireOnboardingAfterOAuth).toBe('boolean');
  });

  it('validates 4-level geographic hierarchy lineage, LGA/community aggregations, gap signals, and trends', async () => {
    const { resolveGeoLineage, getChildGeoEntities } = await import('../server/geoData.ts');
    const { computeGeoAggregations, computeGeoGapSignals, computeGeoTrends } = await import('../server/engines.ts');

    // Valid 4-level lineage: Nigeria -> Lagos -> Ikeja -> Ikeja GRA
    const valid = resolveGeoLineage(
      {
        countryId: 'ctry_ng',
        admin1Id: 'ng_la',
        cityId: 'city_lagos_ikeja',
        localityId: 'loc_ikeja_gra',
      },
      db
    );
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.localityId).toBe('loc_ikeja_gra');
    }

    // Mismatched state/country must fail
    const badState = resolveGeoLineage(
      {
        countryId: 'ctry_ng',
        admin1Id: 'gh_aa',
      },
      db
    );
    expect(badState.ok).toBe(false);

    // Mismatched ward/LGA must fail
    const badLoc = resolveGeoLineage(
      {
        countryId: 'ctry_ng',
        admin1Id: 'ng_la',
        cityId: 'city_lagos_ikeja',
        localityId: 'loc_lekki_p1',
      },
      db
    );
    expect(badLoc.ok).toBe(false);

    // Lagos should have LGAs and Ikeja should have communities
    const lagosLgas = getChildGeoEntities('ng_la', db).filter((g) => g.level === 'city');
    expect(lagosLgas.length).toBeGreaterThanOrEqual(5);

    const lgaRows = computeGeoAggregations(db, 'org_meridian_global', 'city', 'ng_la', 30);
    expect(lgaRows.length).toBeGreaterThanOrEqual(5);

    const locRows = computeGeoAggregations(db, 'org_meridian_global', 'locality', 'city_lagos_ikeja', 30);
    expect(locRows.length).toBeGreaterThanOrEqual(3);

    const gaps = computeGeoGapSignals(db, 'org_meridian_global', lgaRows, 4);
    expect(gaps.length).toBeGreaterThan(0);

    const trends = computeGeoTrends(db, 'org_meridian_global', 'ng_la', 14);
    expect(trends.length).toBe(14);
  });

  it('enforces verification requirements including failed Truemoi status', () => {
    const campaign = {
      ...db.campaigns[0],
      eligibility: {
        ...db.campaigns[0].eligibility,
        minAge: 18,
        maxAge: 99,
        allowedGeoIds: [],
        requireVerification: true,
        requireMarketingConsent: false,
        allowPreviousParticipants: true,
      },
    };
    const baseUser = {
      age: 26,
      countryId: 'ctry_ng',
      admin1Id: 'ng_la',
      cityId: 'city_lagos',
      marketingConsent: false,
      previousCampaignIds: [] as string[],
    };

    const unverifiedRes = checkCampaignEligibility(campaign, {
      ...baseUser,
      verificationStatus: 'unverified',
    });
    expect(unverifiedRes.eligible).toBe(false);
    expect(unverifiedRes.reasons.join(' ')).toMatch(/Truemoi/i);

    const failedTruemoiRes = checkCampaignEligibility(campaign, {
      ...baseUser,
      verificationStatus: 'email_verified',
      truemoiVerificationStatus: 'failed',
    });
    expect(failedTruemoiRes.eligible).toBe(false);
    expect(failedTruemoiRes.reasons.join(' ')).toMatch(/did not pass/i);

    const verifiedRes = checkCampaignEligibility(campaign, {
      ...baseUser,
      verificationStatus: 'fully_verified',
      truemoiVerificationStatus: 'verified',
    });
    expect(verifiedRes.eligible).toBe(true);
  });

  it('computes smart launch recommendations, propensity tiers, payout intelligence, and validates crypto addresses', async () => {
    const {
      computeSmartCampaignRecommendations,
      computeAudiencePropensityScores,
      computePayoutIntelligence,
    } = await import('../server/engines.ts');
    const { validateCryptoAddress } = await import('../server/openpay.ts');

    const cryptoSim = simulateCampaign(db, 'org_meridian_global', {
      name: 'Crypto Rail Sim',
      targetGeoIds: ['ctry_ng'],
      budgetUsd: 5000,
      durationDays: 30,
      expectedEntryIncentiveUsd: 250,
      channelMix: 'referral',
      payoutRail: 'crypto',
    });
    const fiatSim = simulateCampaign(db, 'org_meridian_global', {
      name: 'Fiat Rail Sim',
      targetGeoIds: ['ctry_ng'],
      budgetUsd: 5000,
      durationDays: 30,
      expectedEntryIncentiveUsd: 250,
      channelMix: 'referral',
      payoutRail: 'fiat',
    });
    expect((cryptoSim.estimates as any).estimatedPayoutFeesUsd).toBeLessThan(
      (fiatSim.estimates as any).estimatedPayoutFeesUsd
    );

    const recs = computeSmartCampaignRecommendations(db, 'org_meridian_global', 4);
    expect(recs.length).toBeGreaterThan(0);
    expect(['fiat', 'crypto']).toContain(recs[0].recommendedRail);

    const propensity = computeAudiencePropensityScores(db, 'org_meridian_global');
    expect(propensity.totalMembers).toBeGreaterThan(0);
    expect(propensity.tierBreakdown.length).toBe(5);

    const payoutIntel = computePayoutIntelligence(db, 'org_meridian_global');
    expect(payoutIntel.fiat.rail).toBe('fiat');
    expect(payoutIntel.crypto.rail).toBe('crypto');

    expect(validateCryptoAddress('TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE', 'TRC20')).toBe(true);
    expect(validateCryptoAddress('0x742d35Cc6634C0532925a3b844Bc454e4438f44e', 'ERC20')).toBe(true);
    expect(validateCryptoAddress('not-a-wallet', 'TRC20')).toBe(false);
    expect(validateCryptoAddress('0x742d35Cc6634C0532925a3b844Bc454e4438f44e', 'TRC20')).toBe(false);

    const { hasMatchingPayoutAccount } = await import('../server/openpay.ts');
    expect(hasMatchingPayoutAccount(undefined, 'none').ok).toBe(true);
    expect(hasMatchingPayoutAccount(undefined, 'fiat').ok).toBe(false);
    expect(
      hasMatchingPayoutAccount(
        { preferredRail: 'fiat', bankCode: '058', accountNumber: '0123456789', updatedAt: new Date().toISOString() },
        'fiat'
      ).ok
    ).toBe(true);
    expect(
      hasMatchingPayoutAccount(
        {
          preferredRail: 'crypto',
          cryptoAsset: 'USDT',
          cryptoNetwork: 'ERC20',
          walletAddress: '0x742d35Cc6634C0532925a3b844Bc454e4438f44e',
          updatedAt: new Date().toISOString(),
        },
        'crypto',
        'TRC20'
      ).ok
    ).toBe(false);
    expect(
      hasMatchingPayoutAccount(
        {
          preferredRail: 'crypto',
          cryptoAsset: 'USDT',
          cryptoNetwork: 'TRC20',
          walletAddress: 'TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE',
          updatedAt: new Date().toISOString(),
        },
        'crypto',
        'TRC20'
      ).ok
    ).toBe(true);
  });

  it('drafts multi-winner fair pools deterministically with zero-win region guarantee, new-user priority, and anti-fatigue cooldown', async () => {
    const {
      selectFairWinners,
      simulateFairDraw,
      computeEquityAndFairnessIntelligence,
    } = await import('../server/engines.ts');

    const localDb = buildSeedDatabase();
    const campaign = localDb.campaigns.find((c) => c.id === 'cmp_delta_tech') || localDb.campaigns[0];
    const qualifiedEntries = localDb.entries.filter(
      (e) => e.campaignId === campaign.id && e.status === 'qualified'
    );
    expect(qualifiedEntries.length).toBeGreaterThanOrEqual(5);

    const seed = 'a'.repeat(64);
    const fixedTime = '2026-12-22T00:00:00.000Z';
    const run1 = selectFairWinners(localDb, campaign, {
      count: 5,
      serverSeedOverride: seed,
      executedAtOverride: fixedTime,
      policyOverride: {
        mode: 'balanced_equity',
        winnerCount: 5,
        guaranteeZeroWinRegions: true,
        winnerCooldownDays: 14,
      },
    });
    const run2 = selectFairWinners(localDb, campaign, {
      count: 5,
      serverSeedOverride: seed,
      executedAtOverride: fixedTime,
      policyOverride: {
        mode: 'balanced_equity',
        winnerCount: 5,
        guaranteeZeroWinRegions: true,
        winnerCooldownDays: 14,
      },
    });

    // Deterministic HMAC-SHA256 reproducibility and zero duplicate winners
    expect(run1.selected.length).toBeGreaterThanOrEqual(3);
    expect(run1.seedCommitment).toBe(run2.seedCommitment);
    expect(run1.selected.map((s) => s.user.id)).toEqual(run2.selected.map((s) => s.user.id));
    expect(new Set(run1.selected.map((s) => s.user.id)).size).toBe(run1.selected.length);
    // Multi-tier reward slots assigned sequentially
    expect(run1.selected[0].drawOrder).toBe(1);
    expect(run1.selected[0].reward).toBeDefined();

    // Mark the first selected user as having won 2 days ago -> cooldown must exclude them
    const recentWinner = run1.selected[0];
    localDb.winners.push({
      id: 'win_test_cooldown',
      campaignId: campaign.id,
      entryId: recentWinner.entryId,
      userId: recentWinner.user.id,
      winnerName: `${recentWinner.user.firstName} ${recentWinner.user.lastName}`,
      rewardId: campaign.rewards[0].id,
      rewardTitle: campaign.rewards[0].title,
      countryId: recentWinner.user.countryId,
      selectedAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
      claimStatus: 'pending',
    });

    const afterCooldown = selectFairWinners(localDb, campaign, {
      count: 5,
      serverSeedOverride: seed,
      policyOverride: {
        mode: 'win_drought',
        winnerCount: 5,
        winnerCooldownDays: 14,
      },
    });
    expect(afterCooldown.selected.some((s) => s.user.id === recentWinner.user.id)).toBe(false);

    // Zero-win region mode should guarantee at least one zero-win region when available
    const zeroWinDraw = selectFairWinners(localDb, campaign, {
      count: 4,
      serverSeedOverride: 'b'.repeat(64),
      policyOverride: {
        mode: 'zero_win_region',
        winnerCount: 4,
        regionGranularity: 'admin1',
        guaranteeZeroWinRegions: true,
        winnerCooldownDays: 0,
      },
    });
    expect(zeroWinDraw.selected.length).toBeGreaterThanOrEqual(2);
    expect(zeroWinDraw.fairnessMetrics.distinctRegionsAwarded).toBeGreaterThanOrEqual(1);

    // New-user priority mode runs cleanly
    const newUserDraw = selectFairWinners(localDb, campaign, {
      count: 3,
      serverSeedOverride: 'c'.repeat(64),
      policyOverride: {
        mode: 'new_user_priority',
        winnerCount: 3,
        newUserWindowDays: 30,
        newUserBoost: 3,
      },
    });
    expect(newUserDraw.selected.length).toBeGreaterThanOrEqual(1);
    expect(newUserDraw.selected.every((s) => s.selectionWeight >= 1)).toBe(true);

    // Monte Carlo fairness simulator
    const sim = simulateFairDraw(localDb, campaign, {
      count: 3,
      iterations: 25,
      policyOverride: { mode: 'balanced_equity', winnerCount: 3 },
    });
    expect(sim.iterations).toBe(25);
    expect(sim.expectedZeroWinRegionPct).toBeGreaterThanOrEqual(0);
    expect(sim.expectedZeroWinRegionPct).toBeLessThanOrEqual(100);
    expect(sim.projectedRegionalGini).toBeGreaterThanOrEqual(0);
    expect(sim.projectedRegionalGini).toBeLessThanOrEqual(1);
    expect(sim.expectedDistinctRegions).toBeGreaterThanOrEqual(1);

    // Equity & fairness intelligence
    const equity = computeEquityAndFairnessIntelligence(localDb, 'org_meridian_global');
    expect(equity.equityScore).toBeGreaterThanOrEqual(0);
    expect(equity.equityScore).toBeLessThanOrEqual(100);
    expect(Array.isArray(equity.zeroWinRegions)).toBe(true);
    expect(equity.memberEquityBreakdown.length).toBe(5);
    expect(equity.viralMetrics.kFactor).toBeGreaterThanOrEqual(0);
    expect(Array.isArray(equity.poolVelocity)).toBe(true);
  });

  it('evaluates extended segment rule fields (win history, account age, payout readiness)', () => {
    const localDb = buildSeedDatabase();
    const tree: SegmentRuleGroup = {
      id: 'root_ext',
      type: 'group',
      combinator: 'AND',
      children: [
        { id: 'r1', type: 'rule', field: 'totalWins', operator: 'eq', value: 0 },
        { id: 'r2', type: 'rule', field: 'daysSinceLastWin', operator: 'gte', value: 30 },
        { id: 'r3', type: 'rule', field: 'accountAgeDays', operator: 'gte', value: 0 },
        { id: 'r4', type: 'rule', field: 'hasPayoutAccount', operator: 'eq', value: false },
      ],
    };
    const res = previewSegment(localDb.users, tree, 5, Date.now(), localDb);
    expect(res.totalMatching).toBeGreaterThan(0);
  });
});

