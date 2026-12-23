import { describe, expect, it } from 'vitest';
import {
  buildAudienceContext,
  estimateAgeCohortReach,
  evaluateAdEligibility,
  signAudienceContextToken,
  verifyAudienceContextToken,
} from '../server/adContext.ts';
import { computeAgeYearsFromBirthdate, extractTruemoiVerificationSnapshot } from '../server/truemoi.ts';
import type { AudienceUser } from '../server/types.ts';

function makeUser(overrides: Partial<AudienceUser> = {}): AudienceUser {
  return {
    id: 'usr_test_1',
    organizationId: 'org_1',
    workspaceId: 'ws_1',
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    phone: '+2348012345678',
    verificationStatus: 'fully_verified',
    accountStatus: 'active',
    registeredAt: '2026-01-01T00:00:00.000Z',
    lastActiveAt: '2026-12-01T00:00:00.000Z',
    countryId: 'ctry_ng',
    admin1Id: 'adm1_lagos',
    cityId: 'city_lagos_ikeja',
    locationVerification: 'carrier_verified',
    locationConfidence: 0.98,
    age: 28,
    ageBracket: '25-34',
    genderVoluntary: 'Female',
    registrationSource: 'organic',
    preferredChannel: 'email',
    interests: ['fintech', 'music', 'tech'],
    engagementFrequency: 12,
    acquisitionCostUsd: 1.5,
    verificationScore: 95,
    engagementScore: 78,
    referralContribution: 3,
    riskScore: 10,
    marketingConsent: true,
    analyticsConsent: true,
    previousCampaignIds: [],
    provenanceSource: 'unit_test',
    profileHistory: [],
    truemoiSub: 'tm_sub_abc',
    truemoiVerificationStatus: 'verified',
    truemoiVerificationTier: 2,
    truemoiEffectiveTier: 2,
    truemoiCountryVerified: true,
    truemoiVerifiedCountry: 'NG',
    truemoiAgeVerified: true,
    truemoiBirthdateVerified: '1998-05-10',
    truemoiAgeOver18: true,
    truemoiAgeOver21: true,
    ...overrides,
  };
}

describe('Zero-PII Audience Context Token & Age-Criteria Engine', () => {
  const fixedNow = Date.parse('2026-12-22T00:00:00.000Z');
  const testSecret = 'unit-test-shared-hmac-secret-32bytes-min';

  it('builds zero-PII claims without leaking name, email, phone, or birthdate', () => {
    const user = makeUser();
    const claims = buildAudienceContext(user, {
      matchedSegmentIds: ['seg_high_value'],
      nowMs: fixedNow,
    });
    const serialized = JSON.stringify(claims);
    expect(serialized).not.toContain('ada@example.com');
    expect(serialized).not.toContain('Lovelace');
    expect(serialized).not.toContain('+2348012345678');
    expect(serialized).not.toContain('1998-05-10');
    expect(serialized).not.toContain('tm_sub_abc');
    expect(claims.ageBracket).toBe('25-34');
    expect(claims.ageAssurance).toBe('truemoi_verified');
    expect(claims.isAdult18).toBe(true);
    expect(claims.isAdult21).toBe(true);
    expect(claims.country).toBe('NG');
    expect(claims.countryVerified).toBe(true);
    expect(claims.interests).toEqual(['fintech', 'music', 'tech']);
    expect(claims.segmentIds).toEqual(['seg_high_value']);
  });

  it('signs and verifies axc1 tokens and rejects tampering or expiry', () => {
    const claims = buildAudienceContext(makeUser(), { nowMs: fixedNow, ttlSeconds: 300 });
    const { token } = signAudienceContextToken(claims, testSecret);
    expect(token.startsWith('axc1.')).toBe(true);

    const ok = verifyAudienceContextToken(token, { secretOverride: testSecret, nowMs: fixedNow + 60_000 });
    expect(ok.valid).toBe(true);

    const tampered = token.slice(0, -2) + (token.endsWith('aa') ? 'bb' : 'aa');
    const badSig = verifyAudienceContextToken(tampered, { secretOverride: testSecret, nowMs: fixedNow });
    expect(badSig.valid).toBe(false);
    if (!badSig.valid) expect(badSig.reason).toBe('INVALID_SIGNATURE');

    const expired = verifyAudienceContextToken(token, { secretOverride: testSecret, nowMs: fixedNow + 400_000 });
    expect(expired.valid).toBe(false);
    if (!expired.valid) expect(expired.reason).toBe('TOKEN_EXPIRED');
  });

  it('strips interests and segments when marketingConsent is withdrawn while keeping legal age flags', () => {
    const claims = buildAudienceContext(
      makeUser({ marketingConsent: false, analyticsConsent: true }),
      { matchedSegmentIds: ['seg_1'], nowMs: fixedNow }
    );
    expect(claims.consentMode).toBe('age_geo_only');
    expect(claims.interests).toEqual([]);
    expect(claims.segmentIds).toEqual([]);
    expect(claims.isAdult18).toBe(true);
    expect(claims.ageBracket).toBe('25-34');
  });

  it('fails closed on age-restricted and verified-age ads', () => {
    // Unknown viewer (no token) blocked from 18+ ad
    const anonBlocked = evaluateAdEligibility(null, { id: 'ad_18', minAge: 18 });
    expect(anonBlocked.eligible).toBe(false);
    expect(anonBlocked.reasons).toContain('AGE_UNKNOWN');

    // Anonymous viewer allowed on unrestricted contextual ad
    const anonContextual = evaluateAdEligibility(null, { id: 'ad_all' });
    expect(anonContextual.eligible).toBe(true);

    // Self-reported adult rejected when advertiser requires Truemoi age verification
    const selfReported = buildAudienceContext(
      makeUser({ truemoiVerificationStatus: 'unverified', truemoiAgeVerified: false, age: 25 }),
      { nowMs: fixedNow }
    );
    const verifiedOnly = evaluateAdEligibility(selfReported, {
      id: 'ad_verified_21',
      minAge: 21,
      requireAgeVerified: true,
    });
    expect(verifiedOnly.eligible).toBe(false);
    expect(verifiedOnly.reasons).toContain('AGE_VERIFICATION_REQUIRED');

    // Verified 28yo passes 21+ verified NG fintech ad
    const verified = buildAudienceContext(makeUser(), { nowMs: fixedNow });
    const match = evaluateAdEligibility(verified, {
      id: 'ad_fintech_21',
      minAge: 21,
      maxAge: 34,
      ageBrackets: ['25-34'],
      requireAgeVerified: true,
      allowedCountries: ['NG'],
      requiredInterests: ['fintech'],
      minVerificationTier: 1,
      maxRiskBucket: 'low',
    });
    expect(match.eligible).toBe(true);
    expect(match.relevanceScore).toBeGreaterThanOrEqual(80);
  });

  it('extracts verified birthdate from Truemoi OIDC4IDA verified_claims', () => {
    expect(computeAgeYearsFromBirthdate('2000-12-23', fixedNow)).toBe(25);
    expect(computeAgeYearsFromBirthdate('2000-12-22', fixedNow)).toBe(26);

    const snapshot = extractTruemoiVerificationSnapshot({
      user: {
        sub: 'tm_1',
        email: 'a@b.com',
        verified_claims: {
          verification: { trust_framework: 'truemoi' },
          claims: {
            birthdate: '1995-03-15',
            country: 'NG',
          },
        },
      },
      verification: {
        status: 'verified',
        tier: 2,
        effective_tier: 2,
        country: 'NG',
        country_verified: true,
      },
    } as unknown as Parameters<typeof extractTruemoiVerificationSnapshot>[0]);

    expect(snapshot.verifiedBirthdate).toBe('1995-03-15');
    expect(snapshot.verifiedAgeOver18).toBe(true);
    expect(snapshot.verifiedAgeOver21).toBe(true);
  });

  it('suppresses age cohort reach below k-anonymity threshold', () => {
    const users = [1, 2, 3].map((i) => makeUser({ id: `u_${i}` }));
    const small = estimateAgeCohortReach(users, { minAge: 21 }, 5);
    expect(small.suppressed).toBe(true);
    expect(small.estimatedReach).toBeNull();

    const larger = [1, 2, 3, 4, 5, 6].map((i) => makeUser({ id: `u_${i}` }));
    const ok = estimateAgeCohortReach(larger, { minAge: 21 }, 5);
    expect(ok.suppressed).toBe(false);
    expect(ok.estimatedReach).toBe(6);
    expect(ok.truemoiAgeVerifiedReach).toBe(6);
  });
});
