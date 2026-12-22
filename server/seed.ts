import type {
  AcquisitionAttribution,
  AcquisitionChannel,
  AudienceSegment,
  AudienceUser,
  AuditLogEntry,
  Campaign,
  CampaignEntry,
  CampaignWinner,
  ConsentRecord,
  DataRetentionPolicy,
  FraudSignal,
  IdentityRecord,
  IntegrationConnector,
  InvestigationCase,
  NotificationItem,
  Organization,
  PlatformDatabase,
  ReferralCode,
  ReferralEvent,
  ReportTemplate,
  UserEvent,
  WebhookEndpoint,
  Workspace,
} from './types.ts';
import { buildDefaultOpenPaySettings } from './openpay.ts';
import { GEO_ENTITIES, INTEREST_TAXONOMY, getChildGeoEntities } from './geoData.ts';
import { sha256Hex } from './auth.ts';

/**
 * Deterministic PRNG so synthetic seed metrics are reproducible and inspectable.
 */
function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function pick<T>(rng: () => number, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)];
}

function ageToBracket(age: number): AudienceUser['ageBracket'] {
  if (age <= 24) return '18-24';
  if (age <= 34) return '25-34';
  if (age <= 44) return '35-44';
  if (age <= 54) return '45-54';
  return '55+';
}

const FIRST_NAMES = [
  'Amara', 'Chidi', 'Tunde', 'Zainab', 'Kofi', 'Ama', 'Wanjiku', 'Brian',
  'Thabo', 'Naledi', 'Omar', 'Nadia', 'Oliver', 'Hannah', 'Lukas', 'Mia',
  'Camille', 'Noah', 'Sophia', 'Lucas', 'Priya', 'Arjun', 'Damilola', 'Efe',
  'Oghenekevwe', 'Seyi', 'Aisha', 'Kwame', 'Fatima', 'David', 'Elena', 'Mateo',
];

const LAST_NAMES = [
  'Okafor', 'Adeyemi', 'Eze', 'Bello', 'Mensah', 'Boateng', 'Kamau', 'Ochieng',
  'Dlamini', 'Mokoena', 'Hassan', 'El-Sayed', 'Smith', 'Patel', 'Weber', 'Schmidt',
  'Moreau', 'Johnson', 'Williams', 'Silva', 'Nair', 'Sharma', 'Okonkwo', 'Igbokwe',
  'Balogun', 'Musa', 'Owusu', 'Mwangi', 'Nkosi', 'Carter', 'Rivera', 'Kalu',
];

const CITY_WEIGHTS: { cityId: string; weight: number }[] = [
  { cityId: 'city_lagos_ikeja', weight: 14 },
  { cityId: 'city_lagos_lekki', weight: 12 },
  { cityId: 'city_lagos_yaba', weight: 11 },
  { cityId: 'city_lagos_surulere', weight: 6 },
  { cityId: 'city_lagos_kosofe', weight: 4 },
  { cityId: 'city_delta_warri', weight: 8 },
  { cityId: 'city_delta_asaba', weight: 6 },
  { cityId: 'city_delta_ughelli', weight: 4 },
  { cityId: 'city_abuja_wuse', weight: 10 },
  { cityId: 'city_rivers_ph', weight: 7 },
  { cityId: 'city_rivers_obio', weight: 3 },
  { cityId: 'city_kano_city', weight: 5 },
  { cityId: 'city_oyo_ibadan', weight: 5 },
  { cityId: 'city_ogun_abeokuta', weight: 4 },
  { cityId: 'city_accra', weight: 6 },
  { cityId: 'city_kumasi', weight: 3 },
  { cityId: 'city_nairobi', weight: 6 },
  { cityId: 'city_mombasa', weight: 2 },
  { cityId: 'city_jhb', weight: 5 },
  { cityId: 'city_cpt', weight: 4 },
  { cityId: 'city_cairo', weight: 3 },
  { cityId: 'city_london', weight: 6 },
  { cityId: 'city_manchester', weight: 3 },
  { cityId: 'city_berlin', weight: 3 },
  { cityId: 'city_munich', weight: 2 },
  { cityId: 'city_paris', weight: 3 },
  { cityId: 'city_nyc', weight: 5 },
  { cityId: 'city_la', weight: 4 },
  { cityId: 'city_austin', weight: 3 },
  { cityId: 'city_toronto', weight: 3 },
  { cityId: 'city_saopaulo', weight: 3 },
  { cityId: 'city_mumbai', weight: 4 },
  { cityId: 'city_bengaluru', weight: 4 },
];

export function buildSeedDatabase(): PlatformDatabase {
  const rng = createRng(20261221);
  const nowMs = Date.now();
  const dayMs = 86_400_000;
  const isoAgo = (days: number, jitterHours = 0) =>
    new Date(nowMs - days * dayMs - jitterHours * 3_600_000).toISOString();

  const geoMap = new Map(GEO_ENTITIES.map((g) => [g.id, g]));

  const organizations: Organization[] = [
    {
      id: 'org_meridian_global',
      name: 'Argxi Consumer Group',
      slug: 'argxi-consumer',
      primaryRegion: 'Global (EMEA & Americas)',
      cohortMinSize: 5,
      createdAt: isoAgo(180),
    },
    {
      id: 'org_solaris_retail',
      name: 'Solaris Commerce Ltd',
      slug: 'solaris-commerce',
      primaryRegion: 'West Africa',
      cohortMinSize: 5,
      createdAt: isoAgo(120),
    },
  ];

  const workspaces: Workspace[] = [
    {
      id: 'ws_global_growth',
      organizationId: 'org_meridian_global',
      name: 'Global Growth & Acquisition',
      regionFocus: 'Global',
      defaultCurrency: 'USD',
      createdAt: isoAgo(180),
    },
    {
      id: 'ws_west_africa',
      organizationId: 'org_meridian_global',
      name: 'West Africa Regional Ops',
      regionFocus: 'Nigeria & Ghana',
      defaultCurrency: 'USD',
      createdAt: isoAgo(150),
    },
    {
      id: 'ws_solaris_launch',
      organizationId: 'org_solaris_retail',
      name: 'Retail Loyalty & Campaigns',
      regionFocus: 'Nigeria',
      defaultCurrency: 'USD',
      createdAt: isoAgo(115),
    },
  ];

  const weightedCities: string[] = [];
  for (const entry of CITY_WEIGHTS) {
    for (let i = 0; i < entry.weight; i++) weightedCities.push(entry.cityId);
  }

  const users: AudienceUser[] = [];
  const identityRecords: IdentityRecord[] = [];
  const consents: ConsentRecord[] = [];
  const events: UserEvent[] = [];
  const referralCodes: ReferralCode[] = [];
  const attributions: AcquisitionAttribution[] = [];
  const fraudSignals: FraudSignal[] = [];
  const investigations: InvestigationCase[] = [];

  const channels: AcquisitionChannel[] = ['organic', 'campaign', 'referral', 'paid', 'partner', 'direct'];
  const totalUsers = 640;
  const suspiciousDevices = ['dev_a8f91c22', 'dev_b7d30e11', 'dev_f21c8a99'];

  for (let i = 0; i < totalUsers; i++) {
    const isSecondOrg = i >= 510;
    const orgId = isSecondOrg ? 'org_solaris_retail' : 'org_meridian_global';
    const cityId = isSecondOrg
      ? pick(rng, ['city_lagos_ikeja', 'city_lagos_lekki', 'city_delta_warri', 'city_delta_asaba', 'city_abuja_wuse', 'city_rivers_ph'])
      : pick(rng, weightedCities);
    const city = geoMap.get(cityId)!;
    const admin1 = geoMap.get(city.parentId!)!;
    const country = geoMap.get(admin1.parentId!)!;
    const childLocalities = getChildGeoEntities(city.id).filter((g) => g.level === 'locality');
    const pickedLocality = childLocalities.length ? pick(rng, childLocalities) : undefined;
    const workspaceId = isSecondOrg
      ? 'ws_solaris_launch'
      : country.id === 'ctry_ng' || country.id === 'ctry_gh'
        ? 'ws_west_africa'
        : 'ws_global_growth';

    const firstName = pick(rng, FIRST_NAMES);
    const lastName = pick(rng, LAST_NAMES);
    const userId = `usr_${String(i + 1).padStart(4, '0')}`;
    const isFraudCohort = i >= 492 && i < 510;
    const domain = isFraudCohort && i % 2 === 0 ? 'mailinator.com' : pick(rng, ['gmail.com', 'outlook.com', 'icloud.com', 'proton.me', 'yahoo.com']);
    const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}${i + 1}@${domain}`;

    // Skew registrations toward recent days so growth trend shows clear momentum
    const regRoll = rng();
    const regDaysAgo = isFraudCohort
      ? Math.floor(rng() * 3)
      : regRoll < 0.34
        ? Math.floor(rng() * 21)
        : regRoll < 0.68
          ? 21 + Math.floor(rng() * 35)
          : 56 + Math.floor(rng() * 64);

    const lastActiveDaysAgo = isFraudCohort
      ? Math.floor(rng() * 2)
      : Math.min(regDaysAgo, Math.floor(rng() * 38));

    const vRoll = rng();
    const verificationStatus: AudienceUser['verificationStatus'] = isFraudCohort
      ? 'unverified'
      : vRoll < 0.38
        ? 'fully_verified'
        : vRoll < 0.68
          ? 'email_verified'
          : vRoll < 0.84
            ? 'phone_verified'
            : 'unverified';

    const channel = isFraudCohort ? 'referral' : pick(rng, channels);
    const age = 18 + Math.floor(rng() * 44);
    const gender: AudienceUser['genderVoluntary'] =
      rng() < 0.45 ? 'Female' : rng() < 0.87 ? 'Male' : rng() < 0.92 ? 'Non-binary' : 'Prefer not to say';

    const interestCount = 1 + Math.floor(rng() * 3);
    const interestsSet = new Set<string>();
    while (interestsSet.size < interestCount) {
      interestsSet.add(pick(rng, INTEREST_TAXONOMY));
    }
    // Slight regional boost to Fintech & Entrepreneurship in West Africa
    if ((country.id === 'ctry_ng' || country.id === 'ctry_gh') && rng() < 0.38) {
      interestsSet.add(rng() < 0.5 ? 'Fintech' : 'Entrepreneurship');
    }

    const marketingConsent = isFraudCohort ? rng() < 0.3 : rng() < 0.78;
    const analyticsConsent = rng() < 0.91;
    const engagementScore = isFraudCohort
      ? 12 + Math.floor(rng() * 20)
      : lastActiveDaysAgo <= 7
        ? 62 + Math.floor(rng() * 36)
        : lastActiveDaysAgo <= 20
          ? 38 + Math.floor(rng() * 35)
          : 10 + Math.floor(rng() * 28);

    const verificationScore =
      verificationStatus === 'fully_verified'
        ? 95
        : verificationStatus === 'phone_verified'
          ? 78
          : verificationStatus === 'email_verified'
            ? 64
            : 25;

    const acqCost =
      channel === 'paid'
        ? Number((2.2 + rng() * 3.4).toFixed(2))
        : channel === 'campaign'
          ? Number((1.1 + rng() * 1.9).toFixed(2))
          : channel === 'partner'
            ? Number((1.5 + rng() * 2.1).toFixed(2))
            : channel === 'referral'
              ? Number((0.45 + rng() * 0.9).toFixed(2))
              : Number((0.15 + rng() * 0.45).toFixed(2));

    const deviceHash = isFraudCohort
      ? suspiciousDevices[i % suspiciousDevices.length]
      : `dev_${sha256Hex(`${userId}_salt`).slice(0, 8)}`;

    const riskScore = isFraudCohort ? 68 + Math.floor(rng() * 29) : Math.floor(rng() * 28);
    const accountStatus: AudienceUser['accountStatus'] = isFraudCohort
      ? 'review'
      : lastActiveDaysAgo <= 30
        ? 'active'
        : 'inactive';

    const user: AudienceUser = {
      id: userId,
      organizationId: orgId,
      workspaceId,
      firstName,
      lastName,
      email,
      phone: `+${country.isoAlpha2 === 'NG' ? '234' : country.isoAlpha2 === 'US' ? '1' : country.isoAlpha2 === 'GB' ? '44' : '233'}${Math.floor(700000000 + rng() * 299999999)}`,
      verificationStatus,
      accountStatus,
      registeredAt: isoAgo(regDaysAgo, rng() * 20),
      lastActiveAt: isoAgo(lastActiveDaysAgo, rng() * 12),
      countryId: country.id,
      admin1Id: admin1.id,
      cityId: city.id,
      localityId: pickedLocality?.id,
      locationVerification:
        verificationStatus === 'fully_verified'
          ? 'carrier_verified'
          : rng() < 0.55
            ? 'postal_checked'
            : 'self_reported',
      locationConfidence: verificationStatus === 'fully_verified' ? 0.94 : rng() < 0.55 ? 0.78 : 0.55,
      age,
      ageBracket: ageToBracket(age),
      genderVoluntary: gender,
      registrationSource: channel,
      preferredChannel: pick(rng, ['email', 'sms', 'whatsapp', 'push']),
      interests: Array.from(interestsSet),
      engagementFrequency: Math.max(1, Math.round(engagementScore / 6)),
      acquisitionCostUsd: acqCost,
      verificationScore,
      engagementScore,
      referralContribution: rng() < 0.28 ? 1 + Math.floor(rng() * 7) : 0,
      riskScore,
      marketingConsent,
      analyticsConsent,
      previousCampaignIds: [],
      provenanceSource: 'Demo Seed Dataset — Synthetic Cohort',
      deviceHashTruncated: deviceHash,
      profileHistory: [
        { at: isoAgo(regDaysAgo), field: 'account', note: `Registered via ${channel}` },
      ],
    };
    users.push(user);

    identityRecords.push({
      id: `idn_${userId}`,
      organizationId: orgId,
      canonicalUserId: userId,
      identifierType: 'email',
      identifierHash: sha256Hex(email.toLowerCase()),
      matchMethod: verificationStatus === 'unverified' ? 'deterministic_unverified' : 'deterministic_verified',
      createdAt: user.registeredAt,
    });

    consents.push(
      {
        id: `cns_m_${userId}`,
        organizationId: orgId,
        userId,
        purpose: 'marketing',
        granted: marketingConsent,
        legalBasis: 'Explicit Opt-in',
        sourceChannel: channel,
        recordedAt: user.registeredAt,
      },
      {
        id: `cns_a_${userId}`,
        organizationId: orgId,
        userId,
        purpose: 'analytics',
        granted: analyticsConsent,
        legalBasis: 'Legitimate Interest / Opt-in',
        sourceChannel: channel,
        recordedAt: user.registeredAt,
      }
    );

    referralCodes.push({
      code: `${firstName.slice(0, 3).toUpperCase()}${String(i + 101)}`,
      organizationId: orgId,
      userId,
      createdAt: user.registeredAt,
    });

    // Registration event
    events.push({
      id: `evt_reg_${userId}`,
      organizationId: orgId,
      userId,
      eventType: 'registration',
      channel,
      geoId: city.id,
      properties: { verificationStatus },
      occurredAt: user.registeredAt,
    });

    if (verificationStatus !== 'unverified') {
      events.push({
        id: `evt_ver_${userId}`,
        organizationId: orgId,
        userId,
        eventType: verificationStatus === 'phone_verified' ? 'phone_verified' : 'email_verified',
        channel,
        geoId: city.id,
        properties: { status: verificationStatus },
        occurredAt: isoAgo(Math.max(0, regDaysAgo - 1)),
      });
    }

    // 1–3 activity events per user so DAU/MAU & retention cohorts are real
    const activityCount = 1 + Math.floor(rng() * 3);
    for (let a = 0; a < activityCount; a++) {
      const actDay = Math.max(0, lastActiveDaysAgo + Math.floor(rng() * Math.max(1, regDaysAgo - lastActiveDaysAgo + 1)));
      events.push({
        id: `evt_act_${userId}_${a}`,
        organizationId: orgId,
        userId,
        eventType: 'session_active',
        channel,
        geoId: city.id,
        properties: { durationSec: 45 + Math.floor(rng() * 340) },
        occurredAt: isoAgo(actDay, rng() * 18),
      });
    }

    // Multi-touch attribution touchpoints
    if (rng() < 0.55) {
      const firstChannel = pick(rng, channels);
      attributions.push({
        id: `attr_1_${userId}`,
        organizationId: orgId,
        userId,
        channel: firstChannel,
        touchpointOrder: 1,
        costUsd: Number((acqCost * 0.45).toFixed(2)),
        occurredAt: isoAgo(regDaysAgo + 2),
      });
      attributions.push({
        id: `attr_2_${userId}`,
        organizationId: orgId,
        userId,
        channel,
        touchpointOrder: 2,
        costUsd: Number((acqCost * 0.55).toFixed(2)),
        occurredAt: user.registeredAt,
      });
    } else {
      attributions.push({
        id: `attr_1_${userId}`,
        organizationId: orgId,
        userId,
        channel,
        touchpointOrder: 1,
        costUsd: acqCost,
        occurredAt: user.registeredAt,
      });
    }
  }

  // Create deterministic duplicate check candidates for Dedupe demo (exact email alias in separate record)
  const sampleDup = users[5];
  users.push({
    ...sampleDup,
    id: 'usr_0641',
    email: sampleDup.email,
    firstName: sampleDup.firstName,
    lastName: sampleDup.lastName,
    verificationStatus: 'unverified',
    accountStatus: 'active',
    registeredAt: isoAgo(4),
    lastActiveAt: isoAgo(2),
    profileHistory: [{ at: isoAgo(4), field: 'account', note: 'Duplicate registration candidate (demo seed)' }],
  });

  // Campaigns (6 diverse lifecycles)
  const campaigns: Campaign[] = [
    {
      id: 'cmp_delta_tech',
      organizationId: 'org_meridian_global',
      workspaceId: 'ws_west_africa',
      slug: 'delta-lagos-creator-giveaway',
      name: 'West Africa Tech & Creator Giveaway',
      description: 'Targeted acquisition giveaway for young adults interested in technology, fintech, and entrepreneurship across Lagos and Delta State.',
      category: 'Giveaway',
      status: 'active',
      segmentId: 'seg_wa_tech_youth',
      targetGeoIds: ['ng_la', 'ng_de', 'ng_fc'],
      accentColor: '#2563EB',
      eligibility: {
        minAge: 18,
        maxAge: 35,
        guardianConsentUnder18: false,
        allowedGeoIds: ['ctry_ng', 'ng_la', 'ng_de', 'ng_fc', 'ng_ri'],
        requireVerification: true,
        requireMarketingConsent: true,
        allowPreviousParticipants: true,
        dailyEntryLimit: 1,
        requiredActions: ['registration', 'email_verify', 'profile_complete'],
      },
      rewards: [
        { id: 'rwd_1', tier: 'Grand Prize', rewardType: 'Physical Prize', title: 'Creator Workstation Kit', unitValueUsd: 1200, quantity: 3 },
        { id: 'rwd_2', tier: 'Secondary', rewardType: 'Voucher', title: 'Digital Learning Stipend', unitValueUsd: 150, quantity: 20 },
        { id: 'rwd_3', tier: 'Instant Reward', rewardType: 'Discount Code', title: 'Partner Store Credit 20%', unitValueUsd: 25, quantity: 100 },
      ],
      budgetUsd: 14500,
      startsAt: isoAgo(24),
      endsAt: isoAgo(-18),
      timezone: 'Africa/Lagos',
      maxEntries: 5000,
      createdAt: isoAgo(28),
      updatedAt: isoAgo(2),
    },
    {
      id: 'cmp_global_referral',
      organizationId: 'org_meridian_global',
      workspaceId: 'ws_global_growth',
      slug: 'global-ambassador-referral-sprint',
      name: 'Global Ambassador Referral Sprint',
      description: 'Multi-market verified referral program rewarding ambassadors whose invitees complete identity verification.',
      category: 'Referral',
      status: 'active',
      segmentId: 'seg_high_engagement',
      targetGeoIds: ['ctry_ng', 'ctry_gh', 'ctry_ke', 'ctry_gb', 'ctry_us'],
      accentColor: '#16A34A',
      eligibility: {
        minAge: 18,
        maxAge: 65,
        guardianConsentUnder18: false,
        allowedGeoIds: [],
        requireVerification: true,
        requireMarketingConsent: true,
        allowPreviousParticipants: true,
        dailyEntryLimit: 1,
        requiredActions: ['registration', 'email_verify', 'referral'],
      },
      rewards: [
        { id: 'rwd_4', tier: 'Grand Prize', rewardType: 'Cash', title: 'Top Ambassador Bonus', unitValueUsd: 750, quantity: 5, payoutRail: 'fiat', payoutCurrency: 'USD', payoutAmount: 750 },
        { id: 'rwd_5', tier: 'Instant Reward', rewardType: 'Digital Reward', title: 'Verified Referral Credit', unitValueUsd: 10, quantity: 250, payoutRail: 'fiat', payoutCurrency: 'USD', payoutAmount: 10 },
      ],
      budgetUsd: 9200,
      payoutRail: 'fiat',
      payoutCurrency: 'USD',
      autoPayoutOnVerify: true,
      autoSettleOnEnd: true,
      poolFundingStatus: 'funded',
      poolFundingRail: 'fiat',
      poolFundingCurrency: 'USD',
      poolFundedAmount: 6250,
      poolRemainingAmount: 6250,
      poolFundingProvider: 'escrow_seed',
      poolFundedAt: isoAgo(30),
      startsAt: isoAgo(30),
      endsAt: isoAgo(-30),
      timezone: 'UTC',
      maxEntries: 10000,
      createdAt: isoAgo(34),
      updatedAt: isoAgo(1),
    },
    {
      id: 'cmp_eu_waitlist',
      organizationId: 'org_meridian_global',
      workspaceId: 'ws_global_growth',
      slug: 'europe-fintech-early-access',
      name: 'Europe Fintech Early Access Waitlist',
      description: 'Pre-launch demand validation campaign for UK, Germany, and France audiences.',
      category: 'Waitlist',
      status: 'scheduled',
      segmentId: 'seg_emea_verified',
      targetGeoIds: ['ctry_gb', 'ctry_de', 'ctry_fr'],
      accentColor: '#0EA5E9',
      eligibility: {
        minAge: 18,
        maxAge: 60,
        guardianConsentUnder18: false,
        allowedGeoIds: ['ctry_gb', 'ctry_de', 'ctry_fr'],
        requireVerification: true,
        requireMarketingConsent: true,
        allowPreviousParticipants: false,
        dailyEntryLimit: 1,
        requiredActions: ['registration', 'email_verify'],
      },
      rewards: [
        { id: 'rwd_6', tier: 'Secondary', rewardType: 'Digital Reward', title: 'Founding Member Fee Waiver', unitValueUsd: 60, quantity: 200 },
      ],
      budgetUsd: 11000,
      startsAt: isoAgo(-5),
      endsAt: isoAgo(-35),
      timezone: 'Europe/London',
      maxEntries: 4000,
      createdAt: isoAgo(8),
      updatedAt: isoAgo(1),
    },
    {
      id: 'cmp_pulse_survey',
      organizationId: 'org_meridian_global',
      workspaceId: 'ws_global_growth',
      slug: 'consumer-pulse-research-2026',
      name: 'Q4 Consumer Pulse Survey',
      description: 'Voluntary preference and interest survey to sharpen segmentation intelligence.',
      category: 'Survey',
      status: 'ended',
      segmentId: null,
      targetGeoIds: ['ctry_ng', 'ctry_ke', 'ctry_za', 'ctry_us'],
      accentColor: '#6366F1',
      eligibility: {
        minAge: 18,
        maxAge: 70,
        guardianConsentUnder18: false,
        allowedGeoIds: [],
        requireVerification: false,
        requireMarketingConsent: false,
        allowPreviousParticipants: true,
        dailyEntryLimit: 1,
        requiredActions: ['registration', 'survey'],
      },
      rewards: [
        { id: 'rwd_7', tier: 'Secondary', rewardType: 'Voucher', title: 'Research Participant Gift Card', unitValueUsd: 25, quantity: 40 },
      ],
      budgetUsd: 3500,
      startsAt: isoAgo(75),
      endsAt: isoAgo(15),
      timezone: 'UTC',
      maxEntries: 1500,
      createdAt: isoAgo(80),
      updatedAt: isoAgo(15),
    },
    {
      id: 'cmp_latam_promo',
      organizationId: 'org_meridian_global',
      workspaceId: 'ws_global_growth',
      slug: 'sao-paulo-community-pop-up',
      name: 'São Paulo Community Pop-Up Promo',
      description: 'Paused regional promotion awaiting venue verification.',
      category: 'Location Promotion',
      status: 'paused',
      segmentId: null,
      targetGeoIds: ['ctry_br'],
      accentColor: '#D97706',
      eligibility: {
        minAge: 18,
        maxAge: 50,
        guardianConsentUnder18: false,
        allowedGeoIds: ['ctry_br'],
        requireVerification: true,
        requireMarketingConsent: true,
        allowPreviousParticipants: true,
        dailyEntryLimit: 1,
        requiredActions: ['registration', 'email_verify'],
      },
      rewards: [
        { id: 'rwd_8', tier: 'Instant Reward', rewardType: 'Voucher', title: 'Event Pass', unitValueUsd: 40, quantity: 50 },
      ],
      budgetUsd: 4200,
      startsAt: isoAgo(14),
      endsAt: isoAgo(-14),
      timezone: 'America/Sao_Paulo',
      maxEntries: 1000,
      createdAt: isoAgo(20),
      updatedAt: isoAgo(3),
    },
    {
      id: 'cmp_solaris_vip',
      organizationId: 'org_solaris_retail',
      workspaceId: 'ws_solaris_launch',
      slug: 'solaris-lagos-vip-rewards',
      name: 'Solaris Lagos VIP Rewards',
      description: 'Exclusive launch giveaway for Solaris Commerce retail shoppers.',
      category: 'Reward',
      status: 'active',
      segmentId: null,
      targetGeoIds: ['ng_la', 'ng_de'],
      accentColor: '#2563EB',
      eligibility: {
        minAge: 18,
        maxAge: 65,
        guardianConsentUnder18: false,
        allowedGeoIds: ['ctry_ng'],
        requireVerification: true,
        requireMarketingConsent: true,
        allowPreviousParticipants: true,
        dailyEntryLimit: 1,
        requiredActions: ['registration', 'email_verify'],
      },
      rewards: [
        { id: 'rwd_9', tier: 'Grand Prize', rewardType: 'Voucher', title: 'Shopping Credit $500', unitValueUsd: 500, quantity: 4 },
      ],
      budgetUsd: 5200,
      startsAt: isoAgo(18),
      endsAt: isoAgo(-20),
      timezone: 'Africa/Lagos',
      maxEntries: 2000,
      createdAt: isoAgo(22),
      updatedAt: isoAgo(1),
    },
  ];

  const entries: CampaignEntry[] = [];
  const winners: CampaignWinner[] = [];
  const referralEvents: ReferralEvent[] = [];

  for (const user of users) {
    if (user.organizationId === 'org_meridian_global') {
      if (['ng_la', 'ng_de', 'ng_fc'].includes(user.admin1Id) && user.age <= 36 && rng() < 0.56) {
        const entry: CampaignEntry = {
          id: `ent_dt_${user.id}`,
          campaignId: 'cmp_delta_tech',
          organizationId: user.organizationId,
          userId: user.id,
          status: user.riskScore >= 60 ? 'review' : user.verificationStatus === 'unverified' ? 'entered' : user.marketingConsent ? 'qualified' : 'verified',
          entryPoints: user.referralContribution > 0 ? 3 : 1,
          validatedActions: user.verificationStatus === 'unverified' ? ['registration'] : ['registration', 'email_verify', 'profile_complete'],
          enteredAt: isoAgo(Math.floor(rng() * 20)),
        };
        entries.push(entry);
        user.previousCampaignIds.push('cmp_delta_tech');
        events.push({
          id: `evt_ce_dt_${user.id}`,
          organizationId: user.organizationId,
          userId: user.id,
          eventType: 'campaign_entry',
          channel: 'campaign',
          campaignId: 'cmp_delta_tech',
          geoId: user.cityId,
          properties: { status: entry.status },
          occurredAt: entry.enteredAt,
        });
      }

      if (rng() < 0.34) {
        const entry: CampaignEntry = {
          id: `ent_gr_${user.id}`,
          campaignId: 'cmp_global_referral',
          organizationId: user.organizationId,
          userId: user.id,
          status: user.riskScore >= 60 ? 'review' : user.verificationStatus !== 'unverified' ? 'qualified' : 'entered',
          entryPoints: 1 + Math.min(5, user.referralContribution),
          validatedActions: user.verificationStatus !== 'unverified' ? ['registration', 'email_verify', 'referral'] : ['registration'],
          enteredAt: isoAgo(Math.floor(rng() * 25)),
        };
        entries.push(entry);
        user.previousCampaignIds.push('cmp_global_referral');
      }

      if (rng() < 0.28) {
        entries.push({
          id: `ent_ps_${user.id}`,
          campaignId: 'cmp_pulse_survey',
          organizationId: user.organizationId,
          userId: user.id,
          status: 'qualified',
          entryPoints: 1,
          validatedActions: ['registration', 'survey'],
          enteredAt: isoAgo(18 + Math.floor(rng() * 45)),
        });
        user.previousCampaignIds.push('cmp_pulse_survey');
      }
    } else if (rng() < 0.5) {
      entries.push({
        id: `ent_sv_${user.id}`,
        campaignId: 'cmp_solaris_vip',
        organizationId: user.organizationId,
        userId: user.id,
        status: user.verificationStatus !== 'unverified' ? 'qualified' : 'entered',
        entryPoints: 1,
        validatedActions: ['registration', 'email_verify'],
        enteredAt: isoAgo(Math.floor(rng() * 16)),
      });
    }
  }

  // Pick 2 historical winners on ended survey campaign
  const surveyEntries = entries.filter((e) => e.campaignId === 'cmp_pulse_survey' && e.status === 'qualified').slice(0, 2);
  surveyEntries.forEach((ent, idx) => {
    const u = users.find((x) => x.id === ent.userId)!;
    winners.push({
      id: `win_seed_${idx + 1}`,
      campaignId: 'cmp_pulse_survey',
      rewardId: 'rwd_7',
      rewardTitle: 'Research Participant Gift Card',
      entryId: ent.id,
      userId: u.id,
      winnerName: `${u.firstName} ${u.lastName}`,
      countryId: u.countryId,
      selectedAt: isoAgo(14),
      claimStatus: idx === 0 ? 'fulfilled' : 'verified',
    });
  });

  // Referral funnel events across the 6 lifecycle stages
  const activeReferrers = users.filter((u) => u.organizationId === 'org_meridian_global' && u.referralContribution > 0).slice(0, 65);
  for (const refUser of activeReferrers) {
    const codeRec = referralCodes.find((c) => c.userId === refUser.id);
    if (!codeRec) continue;
    const clicks = 4 + Math.floor(rng() * 9);
    const starts = Math.max(2, Math.floor(clicks * (0.58 + rng() * 0.2)));
    const completed = Math.max(1, Math.floor(starts * (0.65 + rng() * 0.2)));
    const verified = Math.max(1, Math.floor(completed * (0.7 + rng() * 0.18)));
    const qualified = Math.max(0, Math.floor(verified * (0.74 + rng() * 0.18)));
    const retained = Math.max(0, Math.floor(qualified * (0.6 + rng() * 0.2)));

    const stageCounts: [ReferralEvent['stage'], number][] = [
      ['click', clicks],
      ['registration_start', starts],
      ['completed', completed],
      ['verified', verified],
      ['qualified', qualified],
      ['retained', retained],
    ];
    for (const [stage, count] of stageCounts) {
      for (let k = 0; k < count; k++) {
        referralEvents.push({
          id: `rev_${refUser.id}_${stage}_${k}`,
          organizationId: refUser.organizationId,
          referralCode: codeRec.code,
          referrerUserId: refUser.id,
          campaignId: 'cmp_global_referral',
          stage,
          occurredAt: isoAgo(Math.floor(rng() * 26)),
        });
      }
    }
  }

  // Fraud signals & human investigation queue for the flagged synthetic cohort
  const flaggedUsers = users.filter((u) => u.riskScore >= 60);
  flaggedUsers.forEach((u, idx) => {
    const sigIds: string[] = [];
    if (u.email.endsWith('@mailinator.com')) {
      const id = `sig_disp_${u.id}`;
      sigIds.push(id);
      fraudSignals.push({
        id,
        organizationId: u.organizationId,
        userId: u.id,
        signalType: 'disposable_email',
        severity: 'high',
        riskPoints: 40,
        summary: 'Account registered with known disposable email provider.',
        evidence: { domain: 'mailinator.com' },
        deviceHashTruncated: u.deviceHashTruncated,
        detectedAt: isoAgo(1),
      });
    }
    const idDev = `sig_dev_${u.id}`;
    sigIds.push(idDev);
    fraudSignals.push({
      id: idDev,
      organizationId: u.organizationId,
      userId: u.id,
      signalType: 'shared_device_hash',
      severity: 'medium',
      riskPoints: 28,
      summary: 'Device hash shared across 6 recent registrations within 24 hours.',
      evidence: { sharedAccounts: 6, windowHours: 24 },
      deviceHashTruncated: u.deviceHashTruncated,
      detectedAt: isoAgo(1),
    });
    if (idx % 3 === 0) {
      const idVel = `sig_vel_${u.id}`;
      sigIds.push(idVel);
      fraudSignals.push({
        id: idVel,
        organizationId: u.organizationId,
        userId: u.id,
        signalType: 'velocity_burst',
        severity: 'high',
        riskPoints: 25,
        summary: 'Burst registration velocity exceeded configured threshold (8/hr).',
        evidence: { observedPerHour: 11, threshold: 8 },
        deviceHashTruncated: u.deviceHashTruncated,
        detectedAt: isoAgo(0.5),
      });
    }

    investigations.push({
      id: `inv_${u.id}`,
      organizationId: u.organizationId,
      userId: u.id,
      status: idx < 4 ? 'open' : idx < 7 ? 'reviewing' : idx === 7 ? 'cleared' : 'open',
      compositeRiskScore: u.riskScore,
      signalIds: sigIds,
      falsePositive: idx === 7 ? true : undefined,
      resolutionNote: idx === 7 ? 'Verified corporate NAT office device after manual review.' : undefined,
      createdAt: isoAgo(1),
      updatedAt: isoAgo(0.2),
    });
  });

  // Saved Segments (with nested AND/OR logic)
  const segments: AudienceSegment[] = [
    {
      id: 'seg_wa_tech_youth',
      organizationId: 'org_meridian_global',
      workspaceId: 'ws_west_africa',
      name: 'West Africa Tech-Interested Young Adults',
      description: 'Adults 18–34 in Nigeria or Ghana interested in Technology or Fintech with verified accounts.',
      segmentType: 'dynamic',
      version: 2,
      conditionTree: {
        id: 'grp_root_1',
        type: 'group',
        combinator: 'AND',
        children: [
          { id: 'r_1', type: 'rule', field: 'countryId', operator: 'in', value: ['ctry_ng', 'ctry_gh'] },
          { id: 'r_2', type: 'rule', field: 'age', operator: 'between', value: [18, 34] },
          {
            id: 'grp_int_1',
            type: 'group',
            combinator: 'OR',
            children: [
              { id: 'r_3', type: 'rule', field: 'interest', operator: 'contains', value: 'Technology' },
              { id: 'r_4', type: 'rule', field: 'interest', operator: 'contains', value: 'Fintech' },
            ],
          },
          { id: 'r_5', type: 'rule', field: 'verificationStatus', operator: 'neq', value: 'unverified' },
        ],
      },
      createdBy: 'System Seed',
      createdAt: isoAgo(42),
      updatedAt: isoAgo(6),
      history: [
        { version: 1, updatedAt: isoAgo(42), actorLabel: 'System Seed', note: 'Initial draft targeting Nigeria tech audience', totalMatching: 92, eligibleForActivation: 74 },
        { version: 2, updatedAt: isoAgo(6), actorLabel: 'System Seed', note: 'Expanded to include Ghana & Fintech interest OR branch', totalMatching: 138, eligibleForActivation: 112 },
      ],
    },
    {
      id: 'seg_high_engagement',
      organizationId: 'org_meridian_global',
      workspaceId: 'ws_global_growth',
      name: 'High-Engagement Ambassadors',
      description: 'Active users with engagement score ≥ 65 and low fraud risk (< 35).',
      segmentType: 'dynamic',
      version: 1,
      conditionTree: {
        id: 'grp_root_2',
        type: 'group',
        combinator: 'AND',
        children: [
          { id: 'r_21', type: 'rule', field: 'engagementScore', operator: 'gte', value: 65 },
          { id: 'r_22', type: 'rule', field: 'riskScore', operator: 'lt', value: 35 },
          { id: 'r_23', type: 'rule', field: 'marketingConsent', operator: 'eq', value: true },
        ],
      },
      createdBy: 'System Seed',
      createdAt: isoAgo(30),
      updatedAt: isoAgo(30),
      history: [
        { version: 1, updatedAt: isoAgo(30), actorLabel: 'System Seed', note: 'Created for Global Ambassador Referral Sprint', totalMatching: 176, eligibleForActivation: 176 },
      ],
    },
    {
      id: 'seg_emea_verified',
      organizationId: 'org_meridian_global',
      workspaceId: 'ws_global_growth',
      name: 'EMEA Verified Waitlist Prospects',
      description: 'Verified users across UK, Germany, France, Kenya, and South Africa.',
      segmentType: 'dynamic',
      version: 1,
      conditionTree: {
        id: 'grp_root_3',
        type: 'group',
        combinator: 'AND',
        children: [
          { id: 'r_31', type: 'rule', field: 'countryId', operator: 'in', value: ['ctry_gb', 'ctry_de', 'ctry_fr', 'ctry_ke', 'ctry_za'] },
          { id: 'r_32', type: 'rule', field: 'verificationStatus', operator: 'neq', value: 'unverified' },
        ],
      },
      createdBy: 'System Seed',
      createdAt: isoAgo(18),
      updatedAt: isoAgo(18),
      history: [
        { version: 1, updatedAt: isoAgo(18), actorLabel: 'System Seed', note: 'Pre-launch market segment', totalMatching: 86, eligibleForActivation: 68 },
      ],
    },
    {
      id: 'seg_reengage_dormant',
      organizationId: 'org_meridian_global',
      workspaceId: 'ws_global_growth',
      name: 'Re-engagement Pool (Inactive 14+ Days)',
      description: 'Opted-in accounts inactive for more than 14 days excluding flagged users.',
      segmentType: 'dynamic',
      version: 1,
      conditionTree: {
        id: 'grp_root_4',
        type: 'group',
        combinator: 'AND',
        children: [
          { id: 'r_41', type: 'rule', field: 'lastActiveDays', operator: 'gte', value: 14 },
          { id: 'r_42', type: 'rule', field: 'marketingConsent', operator: 'eq', value: true },
          { id: 'r_43', type: 'rule', field: 'riskScore', operator: 'lt', value: 50 },
        ],
      },
      createdBy: 'System Seed',
      createdAt: isoAgo(12),
      updatedAt: isoAgo(12),
      history: [
        { version: 1, updatedAt: isoAgo(12), actorLabel: 'System Seed', note: 'Win-back automation audience', totalMatching: 155, eligibleForActivation: 155 },
      ],
    },
  ];

  const notifications: NotificationItem[] = [
    {
      id: 'ntf_1',
      organizationId: 'org_meridian_global',
      category: 'fraud',
      title: '18 accounts queued for human trust review',
      message: 'Disposable email domains and shared device hash bursts were flagged in the last 48 hours.',
      read: false,
      createdAt: isoAgo(0.3),
    },
    {
      id: 'ntf_2',
      organizationId: 'org_meridian_global',
      category: 'anomaly',
      title: 'Registration spike detected (+62% vs 14-day baseline)',
      message: 'Referral activity pushed West Africa registrations significantly above the rolling average.',
      read: false,
      createdAt: isoAgo(0.8),
    },
    {
      id: 'ntf_3',
      organizationId: 'org_meridian_global',
      category: 'campaign',
      title: 'West Africa Tech Giveaway crossed 150 verified entries',
      message: 'Public landing page is active and enforcing age 18–35 and geo rules automatically.',
      read: true,
      createdAt: isoAgo(2),
    },
  ];

  const integrations: IntegrationConnector[] = [
    { id: 'int_gemini', organizationId: 'org_meridian_global', providerKey: 'gemini', category: 'Analytics', displayName: 'Gemini Analytics Assistant', status: process.env.GEMINI_API_KEY ? 'connected' : 'unconfigured', endpointHint: 'Server-side @google/genai Interactions API', requiredEnvVar: 'GEMINI_API_KEY', lastSyncAt: process.env.GEMINI_API_KEY ? isoAgo(0.1) : null },
    { id: 'int_worldatlas', organizationId: 'org_meridian_global', providerKey: 'geo_directory', category: 'Geospatial Data', displayName: 'Geographic Directory + UN WPP Reference', status: 'connected', endpointHint: 'Built-in 4-level hierarchy & 2024 macro estimates', lastSyncAt: isoAgo(0) },
    { id: 'int_resend', organizationId: 'org_meridian_global', providerKey: 'smtp_resend', category: 'Email', displayName: 'Transactional Email Provider (SMTP / Resend)', status: 'unconfigured', endpointHint: 'Requires server-side API key configuration', requiredEnvVar: 'EMAIL_API_KEY', lastSyncAt: null },
    { id: 'int_twilio', organizationId: 'org_meridian_global', providerKey: 'twilio_sms', category: 'SMS', displayName: 'SMS & OTP Verification (Twilio)', status: 'unconfigured', endpointHint: 'Requires SMS gateway credentials', requiredEnvVar: 'TWILIO_AUTH_TOKEN', lastSyncAt: null },
    { id: 'int_whatsapp', organizationId: 'org_meridian_global', providerKey: 'meta_wa', category: 'WhatsApp', displayName: 'WhatsApp Business Cloud API', status: 'unconfigured', endpointHint: 'Requires Meta Business token', requiredEnvVar: 'WHATSAPP_TOKEN', lastSyncAt: null },
    { id: 'int_hubspot', organizationId: 'org_meridian_global', providerKey: 'hubspot', category: 'CRM', displayName: 'CRM Sync Connector (HubSpot / Salesforce)', status: 'unconfigured', endpointHint: 'OAuth or API connector not configured', requiredEnvVar: 'CRM_API_KEY', lastSyncAt: null },
    { id: 'int_ads', organizationId: 'org_meridian_global', providerKey: 'meta_google_ads', category: 'Ads', displayName: 'Paid Media Audience Sync (Meta / Google Ads)', status: 'unconfigured', endpointHint: 'Requires hashed audience sync approval', requiredEnvVar: 'ADS_SYNC_TOKEN', lastSyncAt: null },
    { id: 'int_stripe', organizationId: 'org_meridian_global', providerKey: 'stripe_paystack', category: 'Payments', displayName: 'Reward Payout Rail (Paystack / Stripe)', status: 'unconfigured', endpointHint: 'Optional cash reward fulfillment connector', requiredEnvVar: 'PAYOUT_SECRET_KEY', lastSyncAt: null },
    { id: 'int_kyc', organizationId: 'org_meridian_global', providerKey: 'identity_kyc', category: 'Identity Verification', displayName: 'ID / Document Verification Provider', status: 'unconfigured', endpointHint: 'High-value prize claim verification', requiredEnvVar: 'KYC_API_KEY', lastSyncAt: null },
    { id: 'int_bq', organizationId: 'org_meridian_global', providerKey: 'warehouse_bq', category: 'Data Warehouse', displayName: 'Warehouse Export (BigQuery / Snowflake)', status: 'unconfigured', endpointHint: 'Scheduled Parquet/SQL mirror', requiredEnvVar: 'WAREHOUSE_URL', lastSyncAt: null },
  ];

  const webhooks: WebhookEndpoint[] = [
    {
      id: 'wh_1',
      organizationId: 'org_meridian_global',
      name: 'Campaign Entry Audit Sink',
      url: 'https://hooks.internal.example/argxi-audience/events',
      events: ['campaign.entry_created', 'trust.case_opened', 'audience.dsar_requested'],
      active: false,
      lastDeliveryStatus: 'idle',
      createdAt: isoAgo(20),
    },
  ];

  const retentionPolicies: DataRetentionPolicy[] = [
    { id: 'ret_1', organizationId: 'org_meridian_global', dataCategory: 'Raw behavioral events', retentionDays: 365, disposalAction: 'archive', legalReference: 'Analytics minimization schedule', updatedAt: isoAgo(40) },
    { id: 'ret_2', organizationId: 'org_meridian_global', dataCategory: 'Unverified campaign drafts / abandoned signups', retentionDays: 90, disposalAction: 'delete', legalReference: 'Storage limitation principle', updatedAt: isoAgo(40) },
    { id: 'ret_3', organizationId: 'org_meridian_global', dataCategory: 'Withdrawn marketing consent profiles', retentionDays: 30, disposalAction: 'anonymize', legalReference: 'GDPR Art. 17 / NDPA compliance', updatedAt: isoAgo(40) },
    { id: 'ret_4', organizationId: 'org_meridian_global', dataCategory: 'Security & immutable audit logs', retentionDays: 1095, disposalAction: 'archive', legalReference: 'Governance & non-repudiation policy', updatedAt: isoAgo(40) },
  ];

  const reportTemplates: ReportTemplate[] = [
    { id: 'rpt_tpl_1', organizationId: 'org_meridian_global', reportType: 'executive_summary', title: 'Weekly Executive Board Brief', dateRangeDays: 30, createdBy: 'System Seed', createdAt: isoAgo(14) },
    { id: 'rpt_tpl_2', organizationId: 'org_meridian_global', reportType: 'geographic_market', title: 'West Africa Market Penetration', dateRangeDays: 90, createdBy: 'System Seed', createdAt: isoAgo(10) },
  ];

  const auditLogs: AuditLogEntry[] = [
    { id: 'aud_1', organizationId: null, actorId: null, actorLabel: 'Platform Bootstrap', action: 'SYSTEM_SEEDED', entityType: 'database', detail: 'Initialized synthetic demonstration cohort (641 profiles, 6 campaigns, 2 organizations).', createdAt: isoAgo(2) },
    { id: 'aud_2', organizationId: 'org_meridian_global', actorId: null, actorLabel: 'Trust Engine', action: 'INVESTIGATIONS_OPENED', entityType: 'investigation', detail: 'Flagged 18 synthetic high-risk accounts for human investigation review.', createdAt: isoAgo(1) },
    { id: 'aud_3', organizationId: 'org_meridian_global', actorId: null, actorLabel: 'Campaign Scheduler', action: 'CAMPAIGN_ACTIVE', entityType: 'campaign', entityId: 'cmp_delta_tech', detail: 'West Africa Tech & Creator Giveaway active on /c/delta-lagos-creator-giveaway.', createdAt: isoAgo(0.6) },
  ];

  return {
    meta: {
      datasetLabel: 'Demo Seed Dataset — Synthetic Cohort',
      isDemonstrationData: true,
      schemaVersion: '1.0.0',
      bootstrappedAt: new Date(nowMs).toISOString(),
      updatedAt: new Date(nowMs).toISOString(),
    },
    whitelabel: {
      brandName: (process.env.PLATFORM_BRAND_NAME || 'Argxi Reserve').trim(),
      tagline: 'Curated deals, verified drops & member rewards',
      logoUrl: (process.env.PLATFORM_LOGO_URL || '').trim(),
      faviconUrl: '',
      supportEmail: (process.env.PLATFORM_SUPPORT_EMAIL || 'concierge@argxi.local').trim(),
      legalCompanyName: 'Argxi Consumer Group',
      footerText: 'Verified member drops, partner privileges, and transparent rewards.',
      termsUrl: '',
      privacyUrl: '',
      themePreset: 'obsidian-gold',
      fontFamily: 'lato',
      primaryColor: (process.env.PLATFORM_PRIMARY_COLOR || '#111827').trim(),
      accentColor: (process.env.PLATFORM_ACCENT_COLOR || '#B45309').trim(),
      brandGradientFrom: '#D97706',
      brandGradientTo: '#1E3A8A',
      brandGradientDirection: 'diagonal',
      brandShadowStrength: 65,
      defaultTheme: 'light',
      currencyCode: 'USD',
      heroEyebrow: 'Private Member Releases',
      heroHeadline: 'Curated deals and verified giveaways, reserved for members.',
      heroSubheadline:
        'Access limited hardware drops, partner privileges, and cash-value offers with one verified identity profile.',
      heroCtaLabel: 'Claim Member Access',
      featuredBannerEnabled: true,
      featuredBannerText: 'New seasonal collection is open for verified members.',
      featuredBannerCta: 'Explore Drops',
      showPrizePools: true,
      showEntryCounts: true,
      showTruemoiBadge: false,
      enableReferrals: true,
      requireOnboardingAfterOAuth: true,
      showHowItWorks: true,
      showRecentWinners: true,
      showTrustSection: true,
      showFaqSection: true,
      showLocationDiscovery: true,
      showFeaturedCarousel: true,
      showHotPoolsCarousel: true,
      showWinnersCarousel: true,
      carouselAutoplaySeconds: 6,
      featuredCampaignIds: [],
      hotCampaignIds: [],
      freeParticipationDisclosure: '',
      faqItems: [
        {
          id: 'faq_free',
          question: 'How do I join a drop?',
          answer: 'Open any live release, confirm you meet the eligibility criteria, and submit your entry with your member profile.',
        },
        {
          id: 'faq_selection',
          question: 'How are winners selected?',
          answer: 'Eligible entries are evaluated against the published age, location, and account requirements for that release.',
        },
        {
          id: 'faq_verification',
          question: 'Why verify my account?',
          answer: 'Verification unlocks higher-tier releases and streamlines prize fulfillment.',
        },
        {
          id: 'faq_location',
          question: 'How is my location used?',
          answer: 'Your selected country, state, and city determine which regional offers are shown to you.',
        },
        {
          id: 'faq_claim',
          question: 'How do I claim a reward?',
          answer: 'Selected members receive claim instructions inside their account dashboard and notifications.',
        },
      ],
      socialLinks: {
        website: '',
        twitter: '',
        instagram: '',
      },
      updatedAt: new Date(nowMs).toISOString(),
    },
    customGeoEntities: [],
    customDemographics: {},
    organizations,
    workspaces,
    adminUsers: [], // First-run claim or PLATFORM_ADMIN_PASSCODE creates the first Super Admin
    users,
    identityRecords,
    consents,
    events,
    segments,
    campaigns,
    entries,
    winners,
    referralCodes,
    referralEvents,
    attributions,
    fraudSignals,
    investigations,
    notifications,
    integrations,
    apiKeys: [],
    webhooks,
    retentionPolicies,
    reportTemplates,
    auditLogs,
    payoutConfig: buildDefaultOpenPaySettings(),
    payouts: [],
    fraudRules: {
      autoFlagRiskScore: 55,
      velocityRegistrationsPerHour: 8,
      sharedDeviceThreshold: 4,
      blockDisposableDomains: true,
    },
  };
}
