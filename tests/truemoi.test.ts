import { describe, expect, it } from 'vitest';
import { computeWebhookSignature, verifyWebhookSignature, WEBHOOK_EVENT_TYPES } from '@truemoi/sdk';
import { buildSeedDatabase } from '../server/seed.ts';
import {
  TRUEMOI_SDK_VERSION,
  applyTruemoiSnapshotToUser,
  extractTruemoiVerificationSnapshot,
  normalizeTruemoiStatus,
  parseTruemoiPortalReturn,
} from '../server/truemoi.ts';

describe('Truemoi SDK 0.0.27 Integration', () => {
  it('exposes SDK 0.0.27 version and full webhook event catalog', () => {
    expect(TRUEMOI_SDK_VERSION).toBe('0.0.27');
    expect(WEBHOOK_EVENT_TYPES).toContain('verification.completed');
    expect(WEBHOOK_EVENT_TYPES).toContain('verification.reverify_required');
    expect(WEBHOOK_EVENT_TYPES).toContain('verification.grace_expired');
    expect(WEBHOOK_EVENT_TYPES).toContain('verification_schema.published');
    expect(WEBHOOK_EVENT_TYPES).toContain('onboarding.completed');
    expect(WEBHOOK_EVENT_TYPES).toContain('contact.verified');
  });

  it('normalizes new public verification lifecycle statuses cleanly', () => {
    expect(normalizeTruemoiStatus('verified')).toBe('verified');
    expect(normalizeTruemoiStatus('in_progress')).toBe('in_progress');
    expect(normalizeTruemoiStatus('unavailable')).toBe('unavailable');
    expect(normalizeTruemoiStatus('rejected')).toBe('failed');
    expect(normalizeTruemoiStatus('unknown_future_state')).toBe('unverified');
  });

  it('extracts OIDC4IDA verified claims, grace-period state, and coordinates into AudienceUser', () => {
    const db = buildSeedDatabase();
    const user = { ...db.users[0] };
    const graceUntil = '2027-01-15T00:00:00.000Z';

    const snapshot = extractTruemoiVerificationSnapshot({
      authenticated: true,
      user: {
        sub: 'tm_user_123',
        email: 'ada@example.com',
        email_verified: true,
        country: 'NG',
        verified_claims: {
          verification: {
            trust_framework: 'truemoi',
            assurance_level: 'substantial',
            time: '2026-12-22T00:00:00.000Z',
            schema_key: 'individual_kyc',
            schema_version: 2,
            subject_type: 'individual',
            evidence_types: ['document'],
          },
          claims: {
            given_name: 'Ada',
            family_name: 'Lovelace',
            country: 'NG',
            address: {
              country: 'NG',
              locality: 'Ikeja',
              region: 'Lagos',
            },
            address_coordinates: {
              latitude: 6.6018,
              longitude: 3.3515,
            },
          },
        },
      },
      verification: {
        id: 'ver_01',
        status: 'verified',
        level: 'full',
        tier: 2,
        effective_tier: 2,
        country: 'NG',
        country_verified: true,
        in_grace_period: true,
        grace_until: graceUntil,
        requires_resubmission: true,
        completed_at: '2026-12-22T00:00:00.000Z',
      },
    });

    expect(snapshot.status).toBe('verified');
    expect(snapshot.tier).toBe(2);
    expect(snapshot.effectiveTier).toBe(2);
    expect(snapshot.countryVerified).toBe(true);
    expect(snapshot.verifiedCountry).toBe('NG');
    expect(snapshot.verifiedName.firstName).toBe('Ada');
    expect(snapshot.verifiedName.lastName).toBe('Lovelace');
    expect(snapshot.verifiedCoords).toEqual({ latitude: 6.6018, longitude: 3.3515 });
    expect(snapshot.inGracePeriod).toBe(true);
    expect(snapshot.graceUntil).toBe(graceUntil);
    expect(snapshot.requiresReverification).toBe(true);

    const now = '2026-12-22T00:30:00.000Z';
    applyTruemoiSnapshotToUser(user, snapshot, now);
    expect(user.verificationStatus).toBe('fully_verified');
    expect(user.truemoiCountryVerified).toBe(true);
    expect(user.truemoiVerifiedCountry).toBe('NG');
    expect(user.truemoiEffectiveTier).toBe(2);
    expect(user.truemoiInGracePeriod).toBe(true);
    expect(user.truemoiGraceUntil).toBe(graceUntil);
    expect(user.truemoiRequiresReverification).toBe(true);
    expect(user.locationVerification).toBe('carrier_verified');
    expect(user.locationConfidence).toBeGreaterThanOrEqual(0.98);
  });

  it('verifies signed webhooks with secret rotation (multiple v1 values) and fails closed on stale timestamps', async () => {
    const payload = JSON.stringify({
      id: 'evt_1',
      type: 'verification.reverify_required',
      timestamp: '2026-12-22T00:30:00.000Z',
      payload: {
        schemaKey: 'individual_kyc',
        schemaVersion: 3,
        previousVersion: 2,
        userId: 'tm_user_123',
        previousTier: 2,
        currentTier: 1,
        missingStepKeys: ['proof_of_address'],
        policy: 'degraded_only',
        graceUntil: '2027-01-15T00:00:00.000Z',
      },
    });
    const ts = Math.floor(Date.now() / 1000);
    const oldMac = await computeWebhookSignature('old_secret', ts, payload);
    const newMac = await computeWebhookSignature('active_secret', ts, payload);

    const rotatedOk = await verifyWebhookSignature({
      payload,
      signature: `t=${ts},v1=${oldMac},v1=${newMac}`,
      secret: 'active_secret',
    });
    expect(rotatedOk.valid).toBe(true);

    const stale = await verifyWebhookSignature({
      payload,
      signature: `t=${ts - 900},v1=${newMac}`,
      secret: 'active_secret',
    });
    expect(stale.valid).toBe(false);
    expect(stale.reason).toBe('clock-skew-too-large');

    const missingSecret = await verifyWebhookSignature({
      payload,
      signature: `t=${ts},v1=${newMac}`,
      secret: '',
    });
    expect(missingSecret.valid).toBe(false);
    expect(missingSecret.reason).toBe('secret-not-configured');
  });

  it('parses portal verification return parameters via TruemoiIdentity', () => {
    const res = parseTruemoiPortalReturn(
      'https://app.example.com/?truemoi_status=verified&truemoi_outcome=verified&truemoi_tier=2&truemoi_state=usr_123'
    );
    expect(typeof res.isReturn).toBe('boolean');
  });

  it('exports official @truemoi/sdk/ui brand icon and button helpers', async () => {
    const ui = await import('@truemoi/sdk/ui');
    expect(ui.TRUEMOI_BRAND_GREEN).toBe('#34D17B');
    expect(ui.TRUEMOI_BRAND_TILE).toBe('#0E1218');
    expect(ui.TRUEMOI_ICON_PATHS.length).toBeGreaterThan(5);
    const svg = ui.getTruemoiIconSvg({ size: 28, variant: 'tile', label: 'Truemoi' });
    expect(svg).toContain('<svg');
    expect(svg).toContain(ui.TRUEMOI_BRAND_GREEN);
    expect(ui.getContinueWithTruemoiButtonLabel({ variant: 'verify' })).toBe('Verify with Truemoi');
    const styles = ui.getContinueWithTruemoiButtonStyles({ theme: 'dark', fullWidth: true });
    expect(styles.width).toBe('100%');
    expect(styles.backgroundColor).toBe('#0E1218');
  });
});
