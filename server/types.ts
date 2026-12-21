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
  isoNumeric?: string; // Matches world-atlas countries-110m.json feature.id
  name: string;
  lon: number;
  lat: number;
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
  | 'age'
  | 'genderVoluntary'
  | 'interest'
  | 'verificationStatus'
  | 'accountStatus'
  | 'registrationSource'
  | 'engagementScore'
  | 'lastActiveDays'
  | 'marketingConsent'
  | 'hasCampaignParticipation'
  | 'referralContribution'
  | 'riskScore';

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
  scopes: ('events:write' | 'audience:read' | 'segments:read' | 'campaigns:read')[];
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

export interface PlatformDatabase {
  meta: {
    datasetLabel: string;
    isDemonstrationData: boolean;
    schemaVersion: string;
    bootstrappedAt: string;
    updatedAt: string;
  };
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
