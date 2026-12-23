export type AdminRole = 'super_admin' | 'org_admin' | 'campaign_manager' | 'data_analyst';

export type GeoLevel = 'continent' | 'country' | 'admin1' | 'admin2' | 'city' | 'locality';

export type VerificationStatus =
  | 'unverified'
  | 'email_verified'
  | 'phone_verified'
  | 'fully_verified';

export type AccountStatus = 'active' | 'inactive' | 'review' | 'suspended' | 'deleted';

export type CampaignStatus = 'draft' | 'scheduled' | 'active' | 'paused' | 'ended';

export type CampaignCategory =
  | 'Giveaway'
  | 'Sweepstakes'
  | 'Referral'
  | 'Reward'
  | 'Registration'
  | 'Waitlist'
  | 'Ambassador'
  | 'Community'
  | 'Location Promotion'
  | 'Survey'
  | 'Quiz'
  | 'Engagement';

export type AcquisitionChannel =
  | 'organic'
  | 'campaign'
  | 'referral'
  | 'paid'
  | 'partner'
  | 'direct';

export type AttributionModel = 'first_touch' | 'last_touch' | 'linear_multi_touch';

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

export interface AdminUser {
  id: string;
  organizationId: string | null; // null = global super admin access
  email: string;
  fullName: string;
  role: AdminRole;
  passwordSalt: string;
  passwordHash: string;
  mfaEnabled: boolean;
  status: 'active' | 'suspended';
  lastLoginAt: string | null;
  createdAt: string;
}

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

export interface GeographicEntity {
  id: string;
  parentId: string | null;
  level: GeoLevel;
  localLevelLabel: string; // Flexible national terminology: State, Province, LGA, District, City
  isoAlpha2?: string;
  isoNumeric?: string;
  name: string;
  lon: number;
  lat: number;
  isCustom?: boolean;
}

/**
 * STRICTLY SEPARATED from first-party registered users.
 * Always displays source, vintage, confidence, and coverage note.
 */
export interface ExternalDemographicEstimate {
  geoId: string;
  estimatedPopulation: number;
  addressableAdultPopulation: number;
  medianAge: number;
  urbanSharePct: number;
  internetPenetrationPct: number;
  sourceName: string;
  sourceVintage: string;
  confidenceLevel: 'high' | 'medium' | 'low';
  coverageNote: string;
  isReferenceEstimate: true;
}

export interface ConsentRecord {
  id: string;
  organizationId: string;
  userId: string;
  purpose:
    | 'marketing'
    | 'analytics'
    | 'campaign_participation'
    | 'guardian_consent'
    | 'cookies_functional';
  granted: boolean;
  legalBasis: string;
  sourceChannel: string;
  recordedAt: string;
  withdrawnAt?: string | null;
}

export interface IdentityRecord {
  id: string;
  organizationId: string;
  canonicalUserId: string;
  identifierType: 'email' | 'phone' | 'external_id';
  identifierHash: string;
  matchMethod: 'deterministic_verified' | 'deterministic_unverified' | 'probabilistic_reviewed';
  mergedFromUserId?: string;
  createdAt: string;
}

export interface AudienceUser {
  id: string;
  organizationId: string;
  workspaceId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  verificationStatus: VerificationStatus;
  accountStatus: AccountStatus;
  registeredAt: string;
  lastActiveAt: string;
  // Geography
  countryId: string;
  admin1Id: string;
  cityId: string;
  localityId?: string;
  postalCode?: string;
  locationVerification: 'self_reported' | 'postal_checked' | 'carrier_verified';
  locationConfidence: number; // 0..1
  // Demographics (voluntary)
  age: number;
  ageBracket: '18-24' | '25-34' | '35-44' | '45-54' | '55+';
  genderVoluntary: 'Female' | 'Male' | 'Non-binary' | 'Prefer not to say';
  // Behaviour
  registrationSource: AcquisitionChannel;
  referralCodeUsed?: string | null;
  preferredChannel: 'email' | 'sms' | 'whatsapp' | 'push';
  interests: string[];
  engagementFrequency: number; // sessions per 30d
  acquisitionCostUsd: number;
  // Account Intelligence
  verificationScore: number; // 0..100
  engagementScore: number; // 0..100
  referralContribution: number;
  riskScore: number; // 0..100
  marketingConsent: boolean;
  analyticsConsent: boolean;
  guardianConsent?: boolean;
  previousCampaignIds: string[];
  provenanceSource: string;
  deviceHashTruncated?: string;
  profileHistory: { at: string; field: string; note: string }[];
  // Self-service account & rich profile (optional for legacy/seed users)
  passwordSalt?: string;
  passwordHash?: string;
  displayName?: string;
  bio?: string;
  occupation?: string;
  goals?: string[];
  referralCodeOwned?: string;
  // Truemoi Identity OAuth & Verification link (@truemoi/sdk 0.0.26)
  truemoiSub?: string;
  truemoiVerificationStatus?:
    | 'unverified'
    | 'in_progress'
    | 'in_review'
    | 'verified'
    | 'failed'
    | 'resubmission_required'
    | 'unavailable';
  truemoiVerificationTier?: number;
  truemoiEffectiveTier?: number;
  truemoiRequiresReverification?: boolean;
  truemoiInGracePeriod?: boolean;
  truemoiGraceUntil?: string | null;
  truemoiCountryVerified?: boolean;
  truemoiVerifiedCountry?: string | null;
  truemoiVerifiedCoords?: { latitude: number; longitude: number } | null;
  truemoiVerifiedContacts?: { email?: boolean; phone?: boolean };
  truemoiAgeVerified?: boolean;
  truemoiBirthdateVerified?: string | null;
  truemoiAgeOver18?: boolean;
  truemoiAgeOver21?: boolean;
  truemoiLastWebhookEvent?: string | null;
  truemoiLastSyncedAt?: string;
  onboardingCompletedAt?: string;
  // Saved winner payout destination (fiat bank or crypto wallet)
  payoutAccount?: MemberPayoutAccount;
}

export type PayoutRail = 'fiat' | 'crypto' | 'none';

export interface MemberPayoutAccount {
  preferredRail: 'fiat' | 'crypto';
  // Fiat bank destination
  fiatCurrency?: string;
  bankCode?: string;
  bankName?: string;
  accountNumber?: string;
  accountName?: string;
  // Crypto wallet destination
  cryptoAsset?: string;
  cryptoNetwork?: string;
  walletAddress?: string;
  updatedAt: string;
}

export interface OpenPaySettings {
  enabledRails: ('fiat' | 'crypto')[];
  defaultRail: 'fiat' | 'crypto';
  defaultFiatCurrency: string;
  defaultCryptoAsset: string;
  defaultCryptoNetwork: string;
  allowedFiatCurrencies: string[];
  allowedCryptoAssets: string[];
  allowedCryptoNetworks: string[];
  approvalThresholdUsd: number;
  requireTruemoiForPayout: boolean;
  autoScheduleHours: number;
  merchantId: string;
  appId: string;
  updatedAt: string;
}

export interface PayoutLedgerEntry {
  id: string;
  organizationId: string;
  campaignId: string;
  campaignName: string;
  winnerId: string;
  userId: string;
  recipientName: string;
  rail: 'fiat' | 'crypto';
  currency: string;
  network?: string;
  amount: number;
  amountMinor: number;
  amountUsdEstimate: number;
  destinationSummary: string;
  destinationKeyHash: string;
  status: 'awaiting_destination' | 'awaiting_approval' | 'processing' | 'scheduled' | 'success' | 'failed' | 'cancelled';
  openpayPayoutId: string | null;
  openpayProvider: string | null;
  idempotencyKey: string;
  fxRateApplied?: number | null;
  failureReason?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserEvent {
  id: string;
  organizationId: string;
  userId: string;
  eventType:
    | 'registration'
    | 'email_verified'
    | 'phone_verified'
    | 'session_active'
    | 'campaign_view'
    | 'campaign_entry'
    | 'referral_click'
    | 'referral_converted'
    | 'survey_completed'
    | 'profile_updated'
    | 'consent_updated';
  channel: AcquisitionChannel;
  campaignId?: string | null;
  geoId: string;
  properties: Record<string, string | number | boolean>;
  occurredAt: string;
}

export type SegmentFieldKey =
  | 'countryId'
  | 'admin1Id'
  | 'cityId'
  | 'localityId'
  | 'age'
  | 'genderVoluntary'
  | 'interest'
  | 'verificationStatus'
  | 'truemoiVerificationStatus'
  | 'accountStatus'
  | 'registrationSource'
  | 'engagementScore'
  | 'lastActiveDays'
  | 'marketingConsent'
  | 'hasCampaignParticipation'
  | 'referralContribution'
  | 'riskScore'
  | 'totalWins'
  | 'daysSinceLastWin'
  | 'accountAgeDays'
  | 'hasPayoutAccount';

export type SegmentOperator =
  | 'eq'
  | 'neq'
  | 'in'
  | 'contains'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'between';

export interface SegmentRuleLeaf {
  id: string;
  type: 'rule';
  negate?: boolean;
  field: SegmentFieldKey;
  operator: SegmentOperator;
  value: string | number | boolean | string[] | [number, number];
}

export interface SegmentRuleGroup {
  id: string;
  type: 'group';
  combinator: 'AND' | 'OR';
  negate?: boolean;
  children: (SegmentRuleLeaf | SegmentRuleGroup)[];
}

export interface SegmentVersionEntry {
  version: number;
  updatedAt: string;
  actorLabel: string;
  note: string;
  totalMatching: number;
  eligibleForActivation: number;
}

export interface AudienceSegment {
  id: string;
  organizationId: string;
  workspaceId: string;
  name: string;
  description: string;
  segmentType: 'dynamic' | 'static';
  version: number;
  conditionTree: SegmentRuleGroup;
  staticUserIds?: string[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  history: SegmentVersionEntry[];
}

export interface CampaignReward {
  id: string;
  tier: 'Grand Prize' | 'Secondary' | 'Instant Reward';
  rewardType: 'Cash' | 'Physical Prize' | 'Digital Reward' | 'Voucher' | 'Discount Code';
  title: string;
  unitValueUsd: number;
  quantity: number;
  payoutRail?: PayoutRail;
  payoutCurrency?: string;
  payoutNetwork?: string;
  payoutAmount?: number;
}

export interface CampaignEligibilityRules {
  minAge: number;
  maxAge: number;
  guardianConsentUnder18: boolean;
  allowedGeoIds: string[]; // empty = global
  requireVerification: boolean;
  requireMarketingConsent: boolean;
  allowPreviousParticipants: boolean;
  dailyEntryLimit: number;
  requiredActions: ('registration' | 'email_verify' | 'phone_verify' | 'referral' | 'survey' | 'profile_complete')[];
}

export type PoolFundingStatus = 'not_required' | 'unfunded' | 'pending_funding' | 'funded' | 'exhausted';

export type DrawAlgorithmMode =
  | 'balanced_equity'
  | 'zero_win_region'
  | 'new_user_priority'
  | 'win_drought'
  | 'uniform';

export interface CampaignDrawPolicy {
  mode: DrawAlgorithmMode;
  winnerCount: number;
  regionGranularity: 'country' | 'admin1' | 'city';
  zeroWinRegionBoost: number; // multiplier >= 1
  newUserBoost: number; // multiplier >= 1
  newUserWindowDays: number;
  droughtBoost: number; // multiplier >= 1
  droughtWindowDays: number;
  winnerCooldownDays: number; // hard-exclude winners from past N days (0 = off)
  maxWinsPerRegion?: number | null; // optional per-batch cap per region
  guaranteeZeroWinRegions: boolean; // stratified first pass for zero-win regions
}

export interface DrawRunWinnerRecord {
  winnerId: string;
  userId: string;
  winnerName: string;
  winnerInitials: string;
  regionId: string;
  regionName: string;
  rewardTitle: string;
  drawOrder: number;
  selectionWeight: number;
  selectionReason: string;
}

export interface DrawRunRecord {
  id: string;
  campaignId: string;
  organizationId: string;
  executedAt: string;
  actorLabel: string;
  algorithmMode: DrawAlgorithmMode;
  policySnapshot: CampaignDrawPolicy;
  seedCommitment: string; // SHA-256 of serverSeed
  serverSeed: string; // revealed post-draw for independent verification
  publicEntropy: string; // SHA-256 digest of eligible entry IDs + timestamp
  winnerCountRequested: number;
  winnerCountSelected: number;
  eligiblePoolSize: number;
  excludedCooldownCount: number;
  excludedRegionCapCount: number;
  fairnessMetrics: {
    zeroWinRegionWinners: number;
    newUserWinners: number;
    droughtWinners: number;
    neverWonBeforeWinners: number;
    distinctRegionsAwarded: number;
  };
  winners: DrawRunWinnerRecord[];
}

export interface Campaign {
  id: string;
  organizationId: string;
  workspaceId: string;
  slug: string;
  name: string;
  description: string;
  category: CampaignCategory;
  status: CampaignStatus;
  segmentId?: string | null;
  targetGeoIds: string[];
  accentColor: string;
  eligibility: CampaignEligibilityRules;
  rewards: CampaignReward[];
  budgetUsd: number;
  payoutRail?: PayoutRail;
  payoutCurrency?: string;
  payoutNetwork?: string;
  autoPayoutOnVerify?: boolean;
  // Pool funding & automatic settlement lifecycle
  sponsorName?: string | null;
  poolFundingStatus?: PoolFundingStatus;
  poolFundingRail?: PayoutRail;
  poolFundingCurrency?: string;
  poolFundedAmount?: number;
  poolRemainingAmount?: number;
  poolFundingReference?: string | null;
  poolFundingCheckoutUrl?: string | null;
  poolFundingProvider?: string | null;
  poolFundedAt?: string | null;
  autoSettleOnEnd?: boolean;
  settledAt?: string | null;
  closeOnMaxEntries?: boolean;
  closedReason?: 'manual' | 'time_ended' | 'capacity_reached' | 'settled' | null;
  drawPolicy?: CampaignDrawPolicy;
  startsAt: string;
  endsAt: string;
  timezone: string;
  maxEntries: number;
  createdAt: string;
  updatedAt: string;
}

export interface CampaignEntry {
  id: string;
  campaignId: string;
  organizationId: string;
  userId: string;
  status: 'entered' | 'verified' | 'qualified' | 'review' | 'disqualified';
  entryPoints: number;
  validatedActions: string[];
  referralCodeUsed?: string | null;
  enteredAt: string;
}

export interface CampaignWinner {
  id: string;
  campaignId: string;
  rewardId: string;
  rewardTitle: string;
  entryId: string;
  userId: string;
  winnerName: string;
  countryId: string;
  selectedAt: string;
  claimStatus: 'pending' | 'verified' | 'fulfilled';
  payoutRail?: PayoutRail;
  payoutAmount?: number;
  payoutCurrency?: string;
  payoutNetwork?: string;
  payoutStatus?: 'not_required' | 'awaiting_destination' | 'awaiting_approval' | 'processing' | 'scheduled' | 'success' | 'failed' | 'cancelled';
  openpayPayoutId?: string | null;
  openpayProvider?: string | null;
  payoutError?: string | null;
  payoutInitiatedAt?: string | null;
  payoutCompletedAt?: string | null;
  idempotencyKey?: string | null;
  drawBatchId?: string | null;
  drawOrder?: number | null;
  selectionWeight?: number | null;
  selectionReason?: string | null;
  regionName?: string | null;
}

export interface ReferralCode {
  code: string;
  organizationId: string;
  userId: string;
  campaignId?: string | null;
  createdAt: string;
}

export interface ReferralEvent {
  id: string;
  organizationId: string;
  referralCode: string;
  referrerUserId: string;
  referredUserId?: string | null;
  campaignId?: string | null;
  stage: 'click' | 'registration_start' | 'completed' | 'verified' | 'qualified' | 'retained';
  occurredAt: string;
}

export interface AcquisitionAttribution {
  id: string;
  organizationId: string;
  userId: string;
  channel: AcquisitionChannel;
  campaignId?: string | null;
  touchpointOrder: number;
  costUsd: number;
  occurredAt: string;
}

export interface FraudSignal {
  id: string;
  organizationId: string;
  userId: string;
  signalType:
    | 'disposable_email'
    | 'velocity_burst'
    | 'shared_device_hash'
    | 'geo_mismatch'
    | 'referral_loop'
    | 'bot_pattern';
  severity: 'low' | 'medium' | 'high';
  riskPoints: number;
  summary: string;
  evidence: Record<string, string | number | boolean>;
  deviceHashTruncated?: string;
  detectedAt: string;
}

export interface InvestigationCase {
  id: string;
  organizationId: string;
  userId: string;
  status: 'open' | 'reviewing' | 'cleared' | 'suspended' | 'appealed';
  compositeRiskScore: number;
  signalIds: string[];
  assignedTo?: string | null;
  resolutionNote?: string;
  falsePositive?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationItem {
  id: string;
  organizationId: string;
  category: 'anomaly' | 'fraud' | 'campaign' | 'privacy' | 'system';
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface IntegrationConnector {
  id: string;
  organizationId: string;
  providerKey: string;
  category:
    | 'Email'
    | 'SMS'
    | 'WhatsApp'
    | 'CRM'
    | 'Ads'
    | 'Analytics'
    | 'Payments'
    | 'Identity Verification'
    | 'Data Warehouse'
    | 'Geospatial Data';
  displayName: string;
  status: 'connected' | 'unconfigured' | 'degraded' | 'disabled';
  endpointHint: string;
  requiredEnvVar?: string;
  lastSyncAt: string | null;
}

export interface ApiKeyRecord {
  id: string;
  organizationId: string;
  name: string;
  keyPrefix: string;
  keyHashSha256: string;
  scopes: ('events:write' | 'audience:read' | 'segments:read' | 'campaigns:read' | 'ad_context:read')[];
  rateLimitPerMin: number;
  revoked: boolean;
  usageCount: number;
  lastUsedAt: string | null;
  createdAt: string;
}

export interface WebhookEndpoint {
  id: string;
  organizationId: string;
  name: string;
  url: string;
  events: string[];
  active: boolean;
  lastDeliveryStatus: 'idle' | 'ok' | 'failed';
  createdAt: string;
}

export interface DataRetentionPolicy {
  id: string;
  organizationId: string;
  dataCategory: string;
  retentionDays: number;
  disposalAction: 'anonymize' | 'delete' | 'archive';
  legalReference: string;
  updatedAt: string;
}

export interface ReportTemplate {
  id: string;
  organizationId: string;
  reportType: string;
  title: string;
  dateRangeDays: number;
  createdBy: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  organizationId: string | null;
  actorId: string | null;
  actorLabel: string;
  action: string;
  entityType: string;
  entityId?: string;
  detail: string;
  createdAt: string;
}

export interface OpportunityWeights {
  population: number;
  untappedHeadroom: number;
  growthRate: number;
  engagement: number;
  conversionRate: number;
  costEfficiency: number;
}

export interface FraudRuleThresholds {
  autoFlagRiskScore: number;
  velocityRegistrationsPerHour: number;
  sharedDeviceThreshold: number;
  blockDisposableDomains: boolean;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface WhitelabelConfig {
  brandName: string;
  tagline: string;
  logoUrl: string;
  faviconUrl: string;
  supportEmail: string;
  legalCompanyName: string;
  footerText: string;
  termsUrl: string;
  privacyUrl: string;
  themePreset: 'obsidian-gold' | 'editorial-slate' | 'emerald-vault' | 'royal-cobalt';
  fontFamily?: 'lato' | 'plus-jakarta' | 'manrope';
  primaryColor: string;
  accentColor: string;
  brandGradientFrom?: string;
  brandGradientTo?: string;
  brandGradientDirection?: 'diagonal' | 'horizontal' | 'radial';
  brandShadowStrength?: number;
  defaultTheme: 'light' | 'dark';
  currencyCode: 'USD' | 'EUR' | 'GBP' | 'NGN' | 'KES' | 'GHS';
  heroEyebrow: string;
  heroHeadline: string;
  heroSubheadline: string;
  heroCtaLabel: string;
  featuredBannerEnabled: boolean;
  featuredBannerText: string;
  featuredBannerCta: string;
  showPrizePools: boolean;
  showEntryCounts: boolean;
  showTruemoiBadge: boolean;
  enableReferrals: boolean;
  requireOnboardingAfterOAuth: boolean;
  showHowItWorks: boolean;
  showRecentWinners: boolean;
  showTrustSection: boolean;
  showFaqSection: boolean;
  showLocationDiscovery: boolean;
  showFeaturedCarousel: boolean;
  showHotPoolsCarousel: boolean;
  showWinnersCarousel: boolean;
  carouselAutoplaySeconds: number;
  featuredCampaignIds: string[];
  hotCampaignIds: string[];
  freeParticipationDisclosure: string;
  faqItems: FaqItem[];
  socialLinks: {
    website: string;
    twitter: string;
    instagram: string;
  };
  updatedAt: string;
}

export interface PlatformDatabase {
  meta: {
    datasetLabel: string;
    isDemonstrationData: boolean;
    schemaVersion: string;
    bootstrappedAt: string;
    updatedAt: string;
  };
  whitelabel: WhitelabelConfig;
  customGeoEntities?: GeographicEntity[];
  customDemographics?: Record<string, ExternalDemographicEstimate>;
  payoutConfig?: OpenPaySettings;
  payouts?: PayoutLedgerEntry[];
  organizations: Organization[];
  workspaces: Workspace[];
  adminUsers: AdminUser[];
  users: AudienceUser[];
  identityRecords: IdentityRecord[];
  consents: ConsentRecord[];
  events: UserEvent[];
  segments: AudienceSegment[];
  campaigns: Campaign[];
  entries: CampaignEntry[];
  winners: CampaignWinner[];
  drawRuns?: DrawRunRecord[];
  referralCodes: ReferralCode[];
  referralEvents: ReferralEvent[];
  attributions: AcquisitionAttribution[];
  fraudSignals: FraudSignal[];
  investigations: InvestigationCase[];
  notifications: NotificationItem[];
  integrations: IntegrationConnector[];
  apiKeys: ApiKeyRecord[];
  webhooks: WebhookEndpoint[];
  retentionPolicies: DataRetentionPolicy[];
  reportTemplates: ReportTemplate[];
  auditLogs: AuditLogEntry[];
  fraudRules: FraudRuleThresholds;
}
