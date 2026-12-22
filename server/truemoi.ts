import crypto from 'node:crypto';
import {
  TruemoiDeveloperApi,
  TruemoiIdentity,
  TruemoiOAuth,
  TruemoiVerify,
  TRUEMOI_WEBHOOK_SIGNATURE_HEADER,
  TRUEMOI_WEBHOOK_ID_HEADER,
  WEBHOOK_EVENT_TYPES,
  getVerifiedAddress,
  getVerifiedAddressCoordinates,
  getVerifiedClaim,
  getVerifiedClaims,
  getVerifiedCountry,
  getVerifiedCountryDetails,
  getVerifiedNameParts,
  hasVerifiedCountry,
  verifyWebhookSignature,
  type IdentityVerification,
  type PortalVerificationReturnResult,
  type VerificationLookup,
  type VerifiedClaimsBlock,
  type WebhookDeliveryEventType,
  type WebhookEvent,
} from '@truemoi/sdk';
import { createPkcePair } from '@truemoi/sdk/oauth';
import type { AudienceUser } from './types.ts';

export const TRUEMOI_SDK_VERSION = '0.0.27';
const STATE_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING_STATES = 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_SESSIONS = 5000;

export const TRUEMOI_STATE_COOKIE = 'oauth_state_nonce';
export const TRUEMOI_SESSION_COOKIE = 'truemoi_oauth_session';
export {
  TRUEMOI_WEBHOOK_SIGNATURE_HEADER,
  TRUEMOI_WEBHOOK_ID_HEADER,
  WEBHOOK_EVENT_TYPES,
  getVerifiedAddress,
  getVerifiedAddressCoordinates,
  getVerifiedClaim,
  getVerifiedClaims,
  getVerifiedCountry,
  getVerifiedCountryDetails,
  getVerifiedNameParts,
  hasVerifiedCountry,
  verifyWebhookSignature,
  createPkcePair,
};
export type { WebhookDeliveryEventType, WebhookEvent, PortalVerificationReturnResult, VerifiedClaimsBlock };

interface PendingOAuthState {
  nonceHash: string;
  codeVerifier: string;
  redirectUri: string;
  mode: 'login' | 'register' | 'link';
  linkMemberId?: string;
  expiresAt: number;
}

export interface TruemoiServerSession {
  accessToken: string;
  refreshToken?: string;
  memberUserId: string;
  truemoiSub: string;
  expiresAt: number;
}

const g = globalThis as typeof globalThis & {
  __argxiTruemoiStates?: Map<string, PendingOAuthState>;
  __argxiTruemoiSessions?: Map<string, TruemoiServerSession>;
};

const pendingStates = (g.__argxiTruemoiStates ??= new Map());
const truemoiSessions = (g.__argxiTruemoiSessions ??= new Map());

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  try {
    return new URL(getAppUrl()).origin;
  } catch {
    return 'http://localhost:3000';
  }
}

export function isAllowedRequestOrigin(originHeader: string | undefined): boolean {
  if (!originHeader) return false;
  return originHeader === getExpectedOrigin();
}

export function getTruemoiRedirectUri(): string {
  return `${getAppUrl()}/auth/callback`;
}

export function getTruemoiConfig() {
  const clientId = (process.env['TRUEMOI_CLIENT_ID'] || '').trim();
  const clientSecret = (process.env['TRUEMOI_CLIENT_SECRET'] || '').trim();
  const authDomain = (process.env['TRUEMOI_AUTH_DOMAIN'] || 'auth.truemoi.com').trim();
  const authRealm = (process.env['TRUEMOI_AUTH_REALM'] || 'truemoi').trim();
  const apiUrl = (process.env['TRUEMOI_API_URL'] || 'https://api.truemoi.com').trim();
  const widgetUrl = (process.env['TRUEMOI_WIDGET_URL'] || apiUrl).trim();
  const verifyApiKey = (process.env['TRUEMOI_VERIFY_API_KEY'] || '').trim();
  const webhookSecret = (process.env['TRUEMOI_WEBHOOK_SECRET'] || '').trim();

  return {
    sdkVersion: TRUEMOI_SDK_VERSION,
    configured: Boolean(clientId),
    hasClientSecret: Boolean(clientSecret),
    hasVerifyApiKey: Boolean(verifyApiKey),
    hasWebhookSecret: Boolean(webhookSecret),
    hasWidgetUrl: Boolean((process.env['TRUEMOI_WIDGET_URL'] || '').trim()),
    clientId,
    clientSecret,
    authDomain,
    authRealm,
    apiUrl,
    widgetUrl,
    verifyApiKey,
    webhookSecret,
    redirectUri: getTruemoiRedirectUri(),
  };
}

export function createTruemoiOAuthClient(): TruemoiOAuth {
  const cfg = getTruemoiConfig();
  return new TruemoiOAuth({
    clientId: cfg.clientId,
    authDomain: cfg.authDomain,
    authRealm: cfg.authRealm,
    apiUrl: cfg.apiUrl,
  });
}

export function createTruemoiIdentityClient(): TruemoiIdentity {
  const cfg = getTruemoiConfig();
  return new TruemoiIdentity({
    clientId: cfg.clientId,
    apiKey: cfg.verifyApiKey || undefined,
    authDomain: cfg.authDomain,
    apiUrl: cfg.apiUrl,
    widgetUrl: cfg.widgetUrl,
  });
}

export function createTruemoiVerifyClient(bearerToken?: string): TruemoiVerify {
  const cfg = getTruemoiConfig();
  return new TruemoiVerify({
    apiKey: cfg.verifyApiKey || undefined,
    bearerToken,
    serverUrl: cfg.apiUrl,
  });
}

export function createTruemoiDeveloperClient(): TruemoiDeveloperApi | null {
  const cfg = getTruemoiConfig();
  if (!cfg.verifyApiKey) return null;
  return new TruemoiDeveloperApi({
    apiKey: cfg.verifyApiKey,
    serverUrl: cfg.apiUrl,
  });
}

export interface TruemoiVerificationSnapshot {
  status: NonNullable<AudienceUser['truemoiVerificationStatus']>;
  tier?: number;
  effectiveTier?: number;
  requiresReverification: boolean;
  inGracePeriod: boolean;
  graceUntil: string | null;
  countryVerified: boolean;
  verifiedCountry: string | null;
  verifiedCoords: { latitude: number; longitude: number } | null;
  verifiedName: { firstName: string | null; lastName: string | null };
  verifiedAddressLocality: string | null;
  verifiedAddressRegion: string | null;
}

const VALID_VERIFICATION_STATUSES = new Set<NonNullable<AudienceUser['truemoiVerificationStatus']>>([
  'unverified',
  'in_progress',
  'in_review',
  'verified',
  'failed',
  'resubmission_required',
  'unavailable',
]);

export function normalizeTruemoiStatus(
  raw: string | undefined | null
): NonNullable<AudienceUser['truemoiVerificationStatus']> {
  if (!raw) return 'unverified';
  if (raw === 'rejected') return 'failed';
  if (VALID_VERIFICATION_STATUSES.has(raw as NonNullable<AudienceUser['truemoiVerificationStatus']>)) {
    return raw as NonNullable<AudienceUser['truemoiVerificationStatus']>;
  }
  return 'unverified';
}

/**
 * Normalizes verified identity claims & lifecycle state from either
 * `TruemoiIdentity.checkUser()` or `TruemoiDeveloperApi.lookupVerification()`.
 */
export function extractTruemoiVerificationSnapshot(
  source: IdentityVerification | VerificationLookup
): TruemoiVerificationSnapshot {
  const claim = source.verification;
  const userObj = 'user' in source ? source.user : null;
  const verifiedClaims =
    (userObj && 'verified_claims' in userObj ? userObj.verified_claims : null) ||
    ('verified_claims' in source ? source.verified_claims : null) ||
    null;

  const carrier = {
    country: claim?.country ?? (userObj && 'country' in userObj ? userObj.country : null),
    country_verified: claim?.country_verified,
    verified_claims: verifiedClaims,
    verification:
      claim && 'id' in claim
        ? claim
        : null,
  };

  const countryCode = getVerifiedCountry(carrier);
  const countryVerified = hasVerifiedCountry(carrier) && Boolean(countryCode);
  const nameParts = getVerifiedNameParts({ verified_claims: verifiedClaims });
  const coords = getVerifiedAddressCoordinates({ verified_claims: verifiedClaims });
  const addr = getVerifiedAddress({ verified_claims: verifiedClaims });

  return {
    status: normalizeTruemoiStatus(claim?.status),
    tier: typeof claim?.tier === 'number' ? claim.tier : undefined,
    effectiveTier:
      typeof claim?.effective_tier === 'number'
        ? claim.effective_tier
        : typeof claim?.tier === 'number'
          ? claim.tier
          : undefined,
    requiresReverification: Boolean(claim?.requires_resubmission || claim?.verification_issue === 'reverify_required'),
    inGracePeriod: Boolean(claim?.in_grace_period),
    graceUntil: claim?.grace_until ?? null,
    countryVerified,
    verifiedCountry: countryCode,
    verifiedCoords: coords ? { latitude: coords.latitude, longitude: coords.longitude } : null,
    verifiedName: {
      firstName: nameParts.givenName,
      lastName: nameParts.familyName,
    },
    verifiedAddressLocality: addr?.locality ?? null,
    verifiedAddressRegion: addr?.region ?? null,
  };
}

export function applyTruemoiSnapshotToUser(
  user: AudienceUser,
  snapshot: TruemoiVerificationSnapshot,
  now: string
): void {
  user.truemoiVerificationStatus = snapshot.status;
  if (typeof snapshot.tier === 'number') user.truemoiVerificationTier = snapshot.tier;
  if (typeof snapshot.effectiveTier === 'number') user.truemoiEffectiveTier = snapshot.effectiveTier;
  user.truemoiRequiresReverification = snapshot.requiresReverification;
  user.truemoiInGracePeriod = snapshot.inGracePeriod;
  user.truemoiGraceUntil = snapshot.graceUntil;
  if (snapshot.countryVerified && snapshot.verifiedCountry) {
    user.truemoiCountryVerified = true;
    user.truemoiVerifiedCountry = snapshot.verifiedCountry;
    user.locationVerification = 'carrier_verified';
    user.locationConfidence = Math.max(user.locationConfidence, 0.98);
  }
  if (snapshot.verifiedCoords) {
    user.truemoiVerifiedCoords = snapshot.verifiedCoords;
  }
  user.truemoiLastSyncedAt = now;

  if (snapshot.status === 'verified') {
    user.verificationStatus = 'fully_verified';
    user.verificationScore = Math.max(user.verificationScore, 95);
  } else if (snapshot.status === 'failed') {
    user.verificationStatus = 'unverified';
    user.verificationScore = Math.min(user.verificationScore, 20);
  }
}

export function parseTruemoiPortalReturn(url: string): PortalVerificationReturnResult {
  const identity = createTruemoiIdentityClient();
  return identity.parsePortalVerificationReturn(url);
}

/**
 * Attempts to refresh a member's server-side Truemoi OAuth session using the
 * SDK 0.0.26 client-bound refresh grant (`client_id` + optional `clientSecret`).
 */
export async function refreshTruemoiSession(
  session: TruemoiServerSession
): Promise<TruemoiServerSession | null> {
  if (!session.refreshToken) return null;
  const cfg = getTruemoiConfig();
  if (!cfg.configured) return null;
  try {
    const oauth = createTruemoiOAuthClient();
    const refreshed = await oauth.refreshToken(session.refreshToken, {
      clientId: cfg.clientId,
      clientSecret: cfg.clientSecret || undefined,
    });
    if (!refreshed.access_token) return null;
    session.accessToken = refreshed.access_token;
    if (refreshed.refresh_token) session.refreshToken = refreshed.refresh_token;
    session.expiresAt = Date.now() + SESSION_TTL_MS;
    return session;
  } catch {
    return null;
  }
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function storePendingOAuthState(entry: Omit<PendingOAuthState, 'nonceHash' | 'expiresAt'>): {
  state: string;
  nonce: string;
} {
  const now = Date.now();
  for (const [k, v] of pendingStates.entries()) {
    if (v.expiresAt <= now) pendingStates.delete(k);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldest = pendingStates.keys().next().value;
    if (!oldest) break;
    pendingStates.delete(oldest);
  }
  const state = crypto.randomBytes(24).toString('hex');
  const nonce = crypto.randomBytes(24).toString('hex');
  pendingStates.set(state, {
    ...entry,
    nonceHash: sha256Hex(nonce),
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, nonce };
}

export function consumePendingOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined
): PendingOAuthState | null {
  if (!incomingState || !cookieNonce) return null;
  const entry = pendingStates.get(incomingState);
  if (!entry) return null;
  pendingStates.delete(incomingState); // single-use
  if (entry.expiresAt <= Date.now()) return null;

  const expected = Buffer.from(entry.nonceHash, 'utf8');
  const actual = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    return null;
  }
  return entry;
}

export function saveTruemoiSession(data: Omit<TruemoiServerSession, 'expiresAt'>): string {
  const now = Date.now();
  for (const [k, v] of truemoiSessions.entries()) {
    if (v.expiresAt <= now) truemoiSessions.delete(k);
  }
  while (truemoiSessions.size >= MAX_SESSIONS) {
    const oldest = truemoiSessions.keys().next().value;
    if (!oldest) break;
    truemoiSessions.delete(oldest);
  }
  const sid = crypto.randomBytes(32).toString('hex');
  truemoiSessions.set(sid, { ...data, expiresAt: now + SESSION_TTL_MS });
  return sid;
}

export function getTruemoiSession(sid: string | undefined): TruemoiServerSession | null {
  if (!sid) return null;
  const entry = truemoiSessions.get(sid);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    truemoiSessions.delete(sid);
    return null;
  }
  return entry;
}

export function getTruemoiSessionByMember(memberUserId: string): TruemoiServerSession | null {
  const now = Date.now();
  for (const entry of truemoiSessions.values()) {
    if (entry.memberUserId === memberUserId && entry.expiresAt > now) {
      return entry;
    }
  }
  return null;
}

export function deleteTruemoiSession(sid: string | undefined): void {
  if (sid) truemoiSessions.delete(sid);
}

export function renderOAuthCallbackHtml(success: boolean, errorMessage?: string): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS' }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Authentication failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Truemoi Identity connected. This window will close automatically.'
    : 'Authentication failed. You can close this window and try again.';

  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>Truemoi Identity Callback</title></head>
  <body style="font-family: system-ui, sans-serif; padding: 24px; color: #0f172a;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}
