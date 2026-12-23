import crypto from 'node:crypto';
import type { AudienceUser, AudienceSegment, GeographicEntity } from './types.ts';
import { computeAgeYearsFromBirthdate } from './truemoi.ts';

export const AD_CONTEXT_SCHEMA_VERSION = '1.0.0';
export const AD_CONTEXT_TOKEN_PREFIX = 'axc1';
export const AD_CONTEXT_ISSUER = 'argxi-reserve-audience-intelligence';
export const DEFAULT_AD_CONTEXT_TTL_SECONDS = 900; // 15 minutes

export const AD_CONTEXT_AGE_BRACKETS = [
  '13-17',
  '18-24',
  '25-34',
  '35-44',
  '45-54',
  '55+',
  'unknown',
] as const;

export type AdContextAgeBracket = (typeof AD_CONTEXT_AGE_BRACKETS)[number];
export type AgeAssuranceLevel = 'truemoi_verified' | 'self_reported' | 'unverified';
export type ConsentMode = 'personalized' | 'age_geo_only' | 'contextual_only';
export type RiskBucket = 'low' | 'medium' | 'high';
export type EngagementTier = 'low' | 'medium' | 'high';

export interface AudienceContextClaims {
  readonly ver: string;
  readonly iss: string;
  /** Opaque salted SHA-256 user hash — never raw email, phone, or name. */
  readonly sub: string;
  /** Optional opaque SHA-256 hash of Truemoi sub for cross-platform linkage. */
  readonly truemoiSubHash: string | null;
  readonly orgId: string;
  // Age & verification signals (zero exact DOB exposed)
  readonly ageBracket: AdContextAgeBracket;
  readonly ageRangeMin: number | null;
  readonly ageRangeMax: number | null;
  readonly isAdult18: boolean | null;
  readonly isAdult21: boolean | null;
  readonly ageAssurance: AgeAssuranceLevel;
  // Geography (verified country code takes precedence)
  readonly country: string | null;
  readonly countryVerified: boolean;
  readonly regionId: string | null;
  readonly cityId: string | null;
  // Trust & Identity Tier
  readonly verificationTier: number;
  readonly effectiveTier: number;
  readonly truemoiStatus: string;
  readonly riskBucket: RiskBucket;
  readonly engagementTier: EngagementTier;
  // Consent-governed targeting signals (stripped when marketingConsent is false)
  readonly consentMode: ConsentMode;
  readonly marketingConsent: boolean;
  readonly analyticsConsent: boolean;
  readonly guardianConsent: boolean;
  readonly interests: readonly string[];
  readonly segmentIds: readonly string[];
  // Token metadata
  readonly iat: number;
  readonly exp: number;
  readonly jti: string;
}

export interface AdEligibilityCriteria {
  readonly id?: string;
  readonly minAge?: number | null;
  readonly maxAge?: number | null;
  readonly ageBrackets?: readonly AdContextAgeBracket[] | null;
  readonly requireAgeVerified?: boolean;
  readonly allowedCountries?: readonly string[] | null;
  readonly excludedCountries?: readonly string[] | null;
  readonly requiredInterests?: readonly string[] | null;
  readonly requiredSegmentIds?: readonly string[] | null;
  readonly minVerificationTier?: number | null;
  readonly requireMarketingConsent?: boolean;
  readonly maxRiskBucket?: RiskBucket | null;
}

export type AdEligibilityReason =
  | 'AGE_UNKNOWN'
  | 'AGE_VERIFICATION_REQUIRED'
  | 'AGE_BELOW_MIN'
  | 'AGE_ABOVE_MAX'
  | 'AGE_BRACKET_MISMATCH'
  | 'COUNTRY_UNKNOWN'
  | 'COUNTRY_MISMATCH'
  | 'COUNTRY_EXCLUDED'
  | 'CONSENT_REQUIRED'
  | 'TIER_BELOW_MIN'
  | 'RISK_TOO_HIGH'
  | 'INTEREST_MISMATCH'
  | 'SEGMENT_MISMATCH';

export interface AdEligibilityDecision {
  readonly id?: string;
  readonly eligible: boolean;
  readonly reasons: readonly AdEligibilityReason[];
  readonly relevanceScore: number; // 0..100
  readonly matchSummary: string;
  readonly consentMode: ConsentMode;
  readonly ageBracket: AdContextAgeBracket;
  readonly ageAssurance: AgeAssuranceLevel;
}

export interface AudienceContextSigningStatus {
  readonly configured: boolean;
  readonly algorithm: 'HMAC-SHA256';
  readonly prefix: typeof AD_CONTEXT_TOKEN_PREFIX;
  readonly ttlSeconds: number;
}

const g = globalThis as typeof globalThis & {
  __argxiEphemeralAdContextSecret?: string;
};

function getSigningSecret(overrideSecret?: string): { secret: string; configured: boolean } {
  if (overrideSecret && overrideSecret.trim().length > 0) {
    return { secret: overrideSecret.trim(), configured: true };
  }
  const envSecret = (process.env['AUDIENCE_CONTEXT_SECRET'] || '').trim();
  if (envSecret.length > 0) {
    return { secret: envSecret, configured: true };
  }
  if (!g.__argxiEphemeralAdContextSecret) {
    g.__argxiEphemeralAdContextSecret = crypto.randomBytes(32).toString('hex');
  }
  return { secret: g.__argxiEphemeralAdContextSecret, configured: false };
}

export function getAdContextSigningStatus(): AudienceContextSigningStatus {
  const envSecret = (process.env['AUDIENCE_CONTEXT_SECRET'] || '').trim();
  const rawTtl = Number(process.env['AUDIENCE_CONTEXT_TTL_SECONDS'] || DEFAULT_AD_CONTEXT_TTL_SECONDS);
  const ttlSeconds = Number.isFinite(rawTtl) && rawTtl >= 60 && rawTtl <= 86400
    ? Math.floor(rawTtl)
    : DEFAULT_AD_CONTEXT_TTL_SECONDS;
  return {
    configured: envSecret.length >= 16,
    algorithm: 'HMAC-SHA256',
    prefix: AD_CONTEXT_TOKEN_PREFIX,
    ttlSeconds,
  };
}

function hashOpaque(value: string, domain: string): string {
  const salt = (process.env['AUDIENCE_CONTEXT_SALT'] || process.env['SESSION_SECRET'] || 'argxi-ctx-v1').trim();
  return crypto
    .createHash('sha256')
    .update(`${domain}:${salt}:${value}`, 'utf8')
    .digest('hex');
}

export function ageYearsToContextBracket(age: number | null | undefined): {
  bracket: AdContextAgeBracket;
  min: number | null;
  max: number | null;
} {
  if (typeof age !== 'number' || !Number.isFinite(age) || age < 13) {
    return { bracket: 'unknown', min: null, max: null };
  }
  if (age <= 17) return { bracket: '13-17', min: 13, max: 17 };
  if (age <= 24) return { bracket: '18-24', min: 18, max: 24 };
  if (age <= 34) return { bracket: '25-34', min: 25, max: 34 };
  if (age <= 44) return { bracket: '35-44', min: 35, max: 44 };
  if (age <= 54) return { bracket: '45-54', min: 45, max: 54 };
  return { bracket: '55+', min: 55, max: 120 };
}

function bracketBounds(bracket: AdContextAgeBracket): { min: number | null; max: number | null } {
  switch (bracket) {
    case '13-17': return { min: 13, max: 17 };
    case '18-24': return { min: 18, max: 24 };
    case '25-34': return { min: 25, max: 34 };
    case '35-44': return { min: 35, max: 44 };
    case '45-54': return { min: 45, max: 54 };
    case '55+': return { min: 55, max: 120 };
    default: return { min: null, max: null };
  }
}

export function riskScoreToBucket(score: number): RiskBucket {
  if (score >= 60) return 'high';
  if (score >= 30) return 'medium';
  return 'low';
}

const RISK_ORDER: Record<RiskBucket, number> = {
  low: 0,
  medium: 1,
  high: 2,
};

export function engagementScoreToTier(score: number): EngagementTier {
  if (score >= 70) return 'high';
  if (score >= 35) return 'medium';
  return 'low';
}

function resolveCountryAlpha2(
  user: AudienceUser,
  geoById?: ReadonlyMap<string, GeographicEntity>
): { country: string | null; verified: boolean } {
  if (user.truemoiCountryVerified && user.truemoiVerifiedCountry) {
    return {
      country: user.truemoiVerifiedCountry.trim().toUpperCase().slice(0, 2),
      verified: true,
    };
  }
  const geo = geoById?.get(user.countryId);
  if (geo?.isoAlpha2) {
    return { country: geo.isoAlpha2.trim().toUpperCase().slice(0, 2), verified: false };
  }
  // Common internal ID fallback (e.g. "ctry_ng" -> "NG")
  const match = user.countryId?.match(/^ctry_([a-z]{2})$/i);
  if (match) {
    return { country: match[1].toUpperCase(), verified: false };
  }
  if (/^[A-Za-z]{2}$/.test(user.countryId || '')) {
    return { country: user.countryId.toUpperCase(), verified: false };
  }
  return { country: null, verified: false };
}

export function buildAudienceContext(
  user: AudienceUser,
  options?: {
    geoById?: ReadonlyMap<string, GeographicEntity>;
    matchedSegmentIds?: readonly string[];
    matchingSegments?: readonly AudienceSegment[];
    ttlSeconds?: number;
    nowMs?: number;
  }
): AudienceContextClaims {
  const nowMs = options?.nowMs ?? Date.now();
  const iat = Math.floor(nowMs / 1000);
  const ttl = options?.ttlSeconds ?? getAdContextSigningStatus().ttlSeconds;

  const isTruemoiActive = user.truemoiVerificationStatus === 'verified' && !user.truemoiRequiresReverification;
  const verifiedAgeYears =
    isTruemoiActive && user.truemoiAgeVerified
      ? computeAgeYearsFromBirthdate(user.truemoiBirthdateVerified, nowMs)
      : null;

  let ageBracket: AdContextAgeBracket = 'unknown';
  let ageRangeMin: number | null = null;
  let ageRangeMax: number | null = null;
  let isAdult18: boolean | null = null;
  let isAdult21: boolean | null = null;
  let ageAssurance: AgeAssuranceLevel = 'unverified';

  if (isTruemoiActive && user.truemoiAgeVerified) {
    ageAssurance = 'truemoi_verified';
    if (verifiedAgeYears !== null) {
      const b = ageYearsToContextBracket(verifiedAgeYears);
      ageBracket = b.bracket;
      ageRangeMin = b.min;
      ageRangeMax = b.max;
      isAdult18 = verifiedAgeYears >= 18;
      isAdult21 = verifiedAgeYears >= 21;
    } else {
      isAdult18 = typeof user.truemoiAgeOver18 === 'boolean' ? user.truemoiAgeOver18 : null;
      isAdult21 = typeof user.truemoiAgeOver21 === 'boolean' ? user.truemoiAgeOver21 : null;
      if (isAdult18 === true && user.ageBracket) {
        ageBracket = user.ageBracket;
        const b = bracketBounds(ageBracket);
        ageRangeMin = b.min;
        ageRangeMax = b.max;
      } else if (isAdult18 === false) {
        ageBracket = '13-17';
        ageRangeMin = 13;
        ageRangeMax = 17;
      }
    }
  } else if (typeof user.age === 'number' && Number.isFinite(user.age) && user.age >= 13) {
    ageAssurance = 'self_reported';
    const b = ageYearsToContextBracket(user.age);
    ageBracket = b.bracket;
    ageRangeMin = b.min;
    ageRangeMax = b.max;
    isAdult18 = user.age >= 18;
    isAdult21 = user.age >= 21;
  }

  const marketingConsent = Boolean(user.marketingConsent);
  const analyticsConsent = Boolean(user.analyticsConsent);
  const consentMode: ConsentMode = marketingConsent
    ? 'personalized'
    : analyticsConsent
      ? 'age_geo_only'
      : 'contextual_only';

  const geo = resolveCountryAlpha2(user, options?.geoById);
  const normalizedInterests = marketingConsent
    ? Array.from(new Set((user.interests || []).map((s) => s.trim().toLowerCase()).filter(Boolean))).slice(0, 25)
    : [];
  const segmentIds = marketingConsent
    ? Array.from(new Set(options?.matchedSegmentIds || [])).slice(0, 30)
    : [];

  const tier = isTruemoiActive ? (user.truemoiVerificationTier ?? 1) : 0;
  const effectiveTier = isTruemoiActive
    ? (user.truemoiEffectiveTier ?? tier)
    : user.truemoiInGracePeriod
      ? (user.truemoiEffectiveTier ?? 0)
      : 0;

  return {
    ver: AD_CONTEXT_SCHEMA_VERSION,
    iss: AD_CONTEXT_ISSUER,
    sub: hashOpaque(user.id, 'user'),
    truemoiSubHash: user.truemoiSub ? hashOpaque(user.truemoiSub, 'truemoi') : null,
    orgId: user.organizationId,
    ageBracket,
    ageRangeMin,
    ageRangeMax,
    isAdult18,
    isAdult21,
    ageAssurance,
    country: geo.country,
    countryVerified: geo.verified,
    regionId: user.admin1Id || null,
    cityId: user.cityId || null,
    verificationTier: tier,
    effectiveTier,
    truemoiStatus: user.truemoiVerificationStatus || 'unverified',
    riskBucket: riskScoreToBucket(user.riskScore || 0),
    engagementTier: engagementScoreToTier(user.engagementScore || 0),
    consentMode,
    marketingConsent,
    analyticsConsent,
    guardianConsent: Boolean(user.guardianConsent),
    interests: normalizedInterests,
    segmentIds,
    iat,
    exp: iat + ttl,
    jti: crypto.randomUUID(),
  };
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const mod = padded.length % 4;
  const full = mod === 0 ? padded : padded + '='.repeat(4 - mod);
  return Buffer.from(full, 'base64').toString('utf8');
}

export function signAudienceContextToken(
  claims: AudienceContextClaims,
  secretOverride?: string
): { token: string; signingConfigured: boolean; expiresAt: string } {
  const { secret, configured } = getSigningSecret(secretOverride);
  const payload = base64UrlEncode(JSON.stringify(claims));
  const signingInput = `${AD_CONTEXT_TOKEN_PREFIX}.${payload}`;
  const sig = base64UrlEncode(
    crypto.createHmac('sha256', secret).update(signingInput, 'utf8').digest()
  );
  return {
    token: `${signingInput}.${sig}`,
    signingConfigured: configured,
    expiresAt: new Date(claims.exp * 1000).toISOString(),
  };
}

export function verifyAudienceContextToken(
  token: string,
  options?: { secretOverride?: string; nowMs?: number }
): { valid: true; claims: AudienceContextClaims } | { valid: false; reason: string } {
  if (!token || typeof token !== 'string') {
    return { valid: false, reason: 'TOKEN_MISSING' };
  }
  const parts = token.trim().split('.');
  if (parts.length !== 3 || parts[0] !== AD_CONTEXT_TOKEN_PREFIX) {
    return { valid: false, reason: 'TOKEN_MALFORMED' };
  }
  const [, payloadB64, sigB64] = parts;
  const { secret } = getSigningSecret(options?.secretOverride);
  const signingInput = `${AD_CONTEXT_TOKEN_PREFIX}.${payloadB64}`;
  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', secret).update(signingInput, 'utf8').digest()
  );
  const a = Buffer.from(expectedSig, 'utf8');
  const b = Buffer.from(sigB64, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: 'INVALID_SIGNATURE' };
  }
  let parsed: AudienceContextClaims;
  try {
    parsed = JSON.parse(base64UrlDecode(payloadB64)) as AudienceContextClaims;
  } catch {
    return { valid: false, reason: 'INVALID_PAYLOAD' };
  }
  const nowSec = Math.floor((options?.nowMs ?? Date.now()) / 1000);
  if (typeof parsed.exp !== 'number' || parsed.exp <= nowSec) {
    return { valid: false, reason: 'TOKEN_EXPIRED' };
  }
  if (parsed.iss !== AD_CONTEXT_ISSUER) {
    return { valid: false, reason: 'INVALID_ISSUER' };
  }
  return { valid: true, claims: parsed };
}

/**
 * Fail-closed ad eligibility evaluator.
 * Uses only zero-PII age-range/bracket & assurance claims so ad servers
 * strictly enforce advertiser age criteria without seeing exact DOB or PII.
 */
export function evaluateAdEligibility(
  claims: AudienceContextClaims | null,
  criteria: AdEligibilityCriteria
): AdEligibilityDecision {
  const reasons: AdEligibilityReason[] = [];
  const hasAgeConstraint =
    (typeof criteria.minAge === 'number' && criteria.minAge > 0) ||
    (typeof criteria.maxAge === 'number' && criteria.maxAge > 0) ||
    Boolean(criteria.ageBrackets && criteria.ageBrackets.length > 0) ||
    Boolean(criteria.requireAgeVerified);

  if (!claims) {
    if (hasAgeConstraint) reasons.push('AGE_UNKNOWN');
    if (criteria.allowedCountries && criteria.allowedCountries.length > 0) reasons.push('COUNTRY_UNKNOWN');
    if (criteria.requireMarketingConsent) reasons.push('CONSENT_REQUIRED');
    if (typeof criteria.minVerificationTier === 'number' && criteria.minVerificationTier > 0) {
      reasons.push('TIER_BELOW_MIN');
    }
    if (criteria.requiredInterests && criteria.requiredInterests.length > 0) reasons.push('INTEREST_MISMATCH');
    if (criteria.requiredSegmentIds && criteria.requiredSegmentIds.length > 0) reasons.push('SEGMENT_MISMATCH');
    return {
      id: criteria.id,
      eligible: reasons.length === 0,
      reasons,
      relevanceScore: reasons.length === 0 ? 50 : 0,
      matchSummary:
        reasons.length === 0
          ? 'Eligible for contextual fallback placement (no audience restrictions).'
          : `Blocked (fail-closed): ${reasons.join(', ')}`,
      consentMode: 'contextual_only',
      ageBracket: 'unknown',
      ageAssurance: 'unverified',
    };
  }

  let score = 50;

  // 1. Age assurance check (fail-closed)
  if (criteria.requireAgeVerified && claims.ageAssurance !== 'truemoi_verified') {
    reasons.push('AGE_VERIFICATION_REQUIRED');
  }

  // 2. Age range & bracket checks
  const hasNumericAgeBounds =
    (typeof criteria.minAge === 'number' && criteria.minAge > 0) ||
    (typeof criteria.maxAge === 'number' && criteria.maxAge > 0);
  const bracketList = (criteria.ageBrackets || []).filter(Boolean);

  if (hasNumericAgeBounds || bracketList.length > 0) {
    if (claims.ageBracket === 'unknown' && claims.isAdult18 === null && claims.isAdult21 === null) {
      reasons.push('AGE_UNKNOWN');
    } else {
      if (typeof criteria.minAge === 'number' && criteria.minAge > 0) {
        if (criteria.minAge === 18 && claims.isAdult18 === false) {
          reasons.push('AGE_BELOW_MIN');
        } else if (criteria.minAge === 21 && claims.isAdult21 === false) {
          reasons.push('AGE_BELOW_MIN');
        } else if (criteria.minAge === 18 && claims.isAdult18 === true) {
          score += 12;
        } else if (criteria.minAge === 21 && claims.isAdult21 === true) {
          score += 14;
        } else if (claims.ageRangeMin === null || claims.ageRangeMin < criteria.minAge) {
          // Fail closed when bracket spans below minAge (e.g., 18-24 for minAge=21)
          reasons.push('AGE_BELOW_MIN');
        } else {
          score += 12;
        }
      }
      if (typeof criteria.maxAge === 'number' && criteria.maxAge > 0) {
        if (claims.ageRangeMax === null || claims.ageRangeMax > criteria.maxAge) {
          // Fail closed if bracket upper bound exceeds advertiser maxAge
          reasons.push('AGE_ABOVE_MAX');
        } else {
          score += 10;
        }
      }
      if (bracketList.length > 0) {
        if (!bracketList.includes(claims.ageBracket)) {
          reasons.push('AGE_BRACKET_MISMATCH');
        } else {
          score += 15;
        }
      }
    }
  }

  // 3. Country allow/exclude checks
  const viewerCountry = claims.country?.trim().toUpperCase() || null;
  const allowedCountries = (criteria.allowedCountries || [])
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean);
  const excludedCountries = (criteria.excludedCountries || [])
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean);

  if (excludedCountries.length > 0 && viewerCountry && excludedCountries.includes(viewerCountry)) {
    reasons.push('COUNTRY_EXCLUDED');
  }
  if (allowedCountries.length > 0) {
    if (!viewerCountry) {
      reasons.push('COUNTRY_UNKNOWN');
    } else if (!allowedCountries.includes(viewerCountry)) {
      reasons.push('COUNTRY_MISMATCH');
    } else {
      score += claims.countryVerified ? 15 : 10;
    }
  }

  // 4. Consent enforcement
  if (criteria.requireMarketingConsent && !claims.marketingConsent) {
    reasons.push('CONSENT_REQUIRED');
  }

  // 5. Verification tier & risk floor
  if (typeof criteria.minVerificationTier === 'number' && criteria.minVerificationTier > 0) {
    if (claims.effectiveTier < criteria.minVerificationTier) {
      reasons.push('TIER_BELOW_MIN');
    } else {
      score += 8;
    }
  }
  if (criteria.maxRiskBucket && RISK_ORDER[claims.riskBucket] > RISK_ORDER[criteria.maxRiskBucket]) {
    reasons.push('RISK_TOO_HIGH');
  }

  // 6. Personalized interests & segment targeting (only when marketingConsent active)
  const reqInterests = (criteria.requiredInterests || [])
    .map((i) => i.trim().toLowerCase())
    .filter(Boolean);
  if (reqInterests.length > 0) {
    const matched = reqInterests.filter((i) => claims.interests.includes(i));
    if (matched.length === 0) {
      reasons.push('INTEREST_MISMATCH');
    } else {
      score += Math.min(15, matched.length * 5);
    }
  }

  const reqSegments = (criteria.requiredSegmentIds || []).filter(Boolean);
  if (reqSegments.length > 0) {
    const matchedSeg = reqSegments.filter((s) => claims.segmentIds.includes(s));
    if (matchedSeg.length === 0) {
      reasons.push('SEGMENT_MISMATCH');
    } else {
      score += 10;
    }
  }

  const uniqueReasons = Array.from(new Set(reasons));
  const eligible = uniqueReasons.length === 0;
  const finalScore = eligible ? Math.max(0, Math.min(100, score)) : 0;

  return {
    id: criteria.id,
    eligible,
    reasons: uniqueReasons,
    relevanceScore: finalScore,
    matchSummary: eligible
      ? `Matched audience criteria (${claims.ageBracket}, ${claims.ageAssurance}, ${claims.consentMode}).`
      : `Blocked: ${uniqueReasons.join(', ')}`,
    consentMode: claims.consentMode,
    ageBracket: claims.ageBracket,
    ageAssurance: claims.ageAssurance,
  };
}

export function estimateAgeCohortReach(
  users: readonly AudienceUser[],
  filter: AdEligibilityCriteria,
  cohortMinSize: number,
  options?: {
    geoById?: ReadonlyMap<string, GeographicEntity>;
    segmentMatcher?: (user: AudienceUser) => string[];
  }
) {
  const minCohort = Math.max(1, cohortMinSize);
  let matchedCount = 0;
  let truemoiAgeVerifiedCount = 0;
  let personalizedConsentCount = 0;
  const byBracket: Record<AdContextAgeBracket, number> = {
    '13-17': 0,
    '18-24': 0,
    '25-34': 0,
    '35-44': 0,
    '45-54': 0,
    '55+': 0,
    unknown: 0,
  };

  for (const user of users) {
    if (user.accountStatus !== 'active') continue;
    const matchedSegmentIds = options?.segmentMatcher ? options.segmentMatcher(user) : [];
    const claims = buildAudienceContext(user, {
      geoById: options?.geoById,
      matchedSegmentIds,
    });
    const decision = evaluateAdEligibility(claims, filter);
    if (!decision.eligible) continue;
    matchedCount += 1;
    if (claims.ageAssurance === 'truemoi_verified') truemoiAgeVerifiedCount += 1;
    if (claims.consentMode === 'personalized') personalizedConsentCount += 1;
    byBracket[claims.ageBracket] += 1;
  }

  const suppressed = matchedCount > 0 && matchedCount < minCohort;
  return {
    suppressed,
    cohortMinSize: minCohort,
    estimatedReach: suppressed ? null : matchedCount,
    truemoiAgeVerifiedReach: suppressed ? null : truemoiAgeVerifiedCount,
    personalizedConsentReach: suppressed ? null : personalizedConsentCount,
    brackets: suppressed
      ? []
      : (Object.entries(byBracket) as [AdContextAgeBracket, number][])
          .filter(([, count]) => count >= minCohort)
          .map(([bracket, count]) => ({ bracket, count })),
  };
}

export function getAudienceContextSchemaContract(baseUrl: string) {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  return {
    schemaVersion: AD_CONTEXT_SCHEMA_VERSION,
    issuer: AD_CONTEXT_ISSUER,
    tokenFormat: `${AD_CONTEXT_TOKEN_PREFIX}.<base64url-json-payload>.<base64url-hmac-sha256>`,
    signing: getAdContextSigningStatus(),
    ageBrackets: AD_CONTEXT_AGE_BRACKETS,
    ageAssuranceLevels: ['truemoi_verified', 'self_reported', 'unverified'],
    consentModes: ['personalized', 'age_geo_only', 'contextual_only'],
    riskBuckets: ['low', 'medium', 'high'],
    zeroPiiGuarantee: [
      'Never contains email, phone number, legal name, street address, or exact birthdate.',
      'User identity is represented solely via salted SHA-256 hashes (sub, truemoiSubHash).',
      'Interests and segmentIds are stripped automatically whenever marketingConsent is false.',
      'Age-gating booleans (isAdult18, isAdult21) and ageBracket remain available for legal compliance only.',
    ],
    endpoints: {
      memberToken: `${cleanBase}/api/member/ad-context-token`,
      resolveContext: `${cleanBase}/api/v1/audience/context`,
      verifyToken: `${cleanBase}/api/v1/audience/context/verify`,
      evaluateAd: `${cleanBase}/api/v1/audience/evaluate-ad`,
      ageReach: `${cleanBase}/api/v1/audience/age-reach`,
      adEventIngest: `${cleanBase}/api/v1/ad-events/ingest`,
      schema: `${cleanBase}/api/v1/audience/schema`,
    },
    headers: {
      apiKey: 'X-API-Key',
      audienceToken: 'X-Audience-Token',
    },
    recommendedWebhookEvents: [
      'audience.context_updated',
      'audience.consent_changed',
      'audience.age_verified',
    ],
  };
}
