export type SectionId =
  | '00-command'
  | '01-foundation'
  | '02-audience'
  | '03-personality'
  | '04-voice'
  | '05-logo'
  | '06-color'
  | '07-typography'
  | '08-imagery'
  | '09-touchpoints'
  | '10-snapshot'
  | '11-rollout'
  | '12-collateral'
  | '13-advisor';

export type BrandRelationship = 'Primary brand' | 'Sub-brand' | 'Product line' | 'Venture';

export type ApprovalPillar = 'strategy' | 'voice' | 'logo' | 'visualSystem';

export type ApprovalStatus = 'draft' | 'approved';

export interface CompanyEntity {
  id: string;
  name: string;
  industry: string;
  businessModel: string;
  location: string;
  offerings: string;
  objectives: string;
  createdAt: string;
  updatedAt: string;
}

export interface BrandMilestone {
  id: string;
  label: string;
  createdAt: string;
  summary: string;
  tagline: string;
  primaryHex: string;
  accentHex: string;
  headingFont: string;
  bodyFont: string;
  logoType: LogoType;
}

export interface BrandAuditEvent {
  id: string;
  timestamp: string;
  action: string;
  detail: string;
}

export interface PillarApproval {
  status: ApprovalStatus;
  approvedAt?: string;
  fingerprint?: string;
}

export type LogoType =
  | 'wordmark'
  | 'lettermark'
  | 'symbol'
  | 'combination'
  | 'emblem'
  | 'mascot';

export type LogoSymbolId =
  | 'prism'
  | 'orbit'
  | 'apex'
  | 'hexa'
  | 'leaf'
  | 'pillar'
  | 'wave'
  | 'spark'
  | 'shield'
  | 'meridian'
  | 'frame'
  | 'companion';

export type TouchpointPriority = 'now' | 'later' | 'none';

export interface CoreValue {
  id: string;
  value: string;
  behavior: string;
}

export interface CompetitorEntry {
  id: string;
  name: string;
  whatTheyDoWell: string;
  howWeAreDifferent: string;
}

export interface ContrastPair {
  id: string;
  weAre: string;
  weAreNot: string;
}

export interface KeyMessage {
  id: string;
  message: string;
  proof: string;
}

export interface ColorRoleEntry {
  role: 'primary' | 'secondary' | 'accent' | 'lightNeutral' | 'darkNeutral';
  label: string;
  colorName: string;
  hex: string;
  usedFor: string;
}

export interface MoodboardSlot {
  id: string;
  title: string;
  note: string;
  imageUrl?: string;
  swatchHex?: string;
  pattern?: 'grid' | 'stripes' | 'dots' | 'waves' | 'solid';
}

export interface LogoStudioConfig {
  primaryType: LogoType;
  symbolId: LogoSymbolId;
  customText: string;
  initials: string;
  showTaglineInLockup: boolean;
  layout: 'horizontal' | 'stacked';
  cornerRadius: number; // 0 to 24
  letterSpacing: number; // -2 to 8
  fontWeight: 500 | 600 | 700 | 800;
  strokeWidth: number; // 1.5 to 3.5
  badgeShape: 'circle' | 'rounded' | 'square' | 'shield';
  customSvgCode?: string;
}

export interface CollateralContact {
  personName: string;
  roleTitle: string;
  email: string;
  phone: string;
  website: string;
  address: string;
}

export interface BrandCompany {
  id: string;
  companyId: string;
  relationship: BrandRelationship;
  name: string;
  industry: string;
  stage: 'Concept' | 'Launch' | 'Growth' | 'Rebrand';
  createdAt: string;
  updatedAt: string;

  // 01 Brand Foundation
  foundation: {
    purpose: string;
    mission: string;
    vision: string;
    coreValues: CoreValue[];
  };

  // 02 Audience & Positioning
  audience: {
    primaryAudience: string;
    needsOrWants: string;
    frustrations: string;
    afterThink: string;
    afterFeel: string;
    afterDo: string;
    jobsToBeDone?: {
      functional: string;
      emotional: string;
      social: string;
    };
    competitors: CompetitorEntry[];
    positioning: {
      targetAudience: string;
      problem: string;
      category: string;
      keyBenefit: string;
      reasonToBelieve: string;
    };
  };

  // 03 Brand Personality
  personality: {
    archetypes: string[]; // max 2: [main, supporting]
    scales: {
      traditionalModern: number; // 1-5
      playfulSerious: number; // 1-5
      luxuriousApproachable: number; // 1-5
      boldUnderstated: number; // 1-5
      minimalExpressive: number; // 1-5
    };
    words: [string, string, string];
    contrasts: ContrastPair[];
  };

  // 04 Voice & Messaging
  voice: {
    toneWords: string[];
    persuasionLevers?: string[];
    wordsToUse: string;
    wordsToAvoid: string;
    brandSentence: string;
    taglineIdeas: [string, string, string];
    selectedTaglineIndex: number;
    keyMessages: KeyMessage[];
    thirtySecondPitch: string;
  };

  // 05 Logo Direction & Studio
  logo: {
    selectedStyles: LogoType[];
    usageContexts: string[];
    mustHaves: string;
    avoid: string;
    hintAt: string;
    studio: LogoStudioConfig;
  };

  // 06 Color
  color: {
    moods: string[];
    palette: {
      primary: ColorRoleEntry;
      secondary: ColorRoleEntry;
      accent: ColorRoleEntry;
      lightNeutral: ColorRoleEntry;
      darkNeutral: ColorRoleEntry;
    };
    colorsToAvoid: string;
  };

  // 07 Typography
  typography: {
    leanings: string[];
    headingFont: string;
    bodyFont: string;
    accentFont: string;
    fontsOwned: string;
    fontsDisliked: string;
    textAppearances: string[];
  };

  // 08 Imagery & Graphics
  imagery: {
    photographyStyles: string[];
    illustrationStyles: string[];
    graphicElements: string[];
    subjectsWeShow: string;
    whatWeNeverShow: string;
    referenceLinks: string[];
    moodboard: MoodboardSlot[];
  };

  // 09 Touchpoints & Consistency
  touchpoints: {
    items: Record<string, TouchpointPriority>;
    brandOwner: string;
    filesLocation: string;
    simpleRules: string;
    peakMoment?: string;
    endMoment?: string;
    toolkitChecklist: string[];
  };

  // 10 Snapshot overrides / notes
  snapshot: {
    oneSentenceSummary: string;
    brandRulesSentence: string;
    logoDirectionSummary: string;
    imageryDirectionSummary: string;
  };

  // 11 Put It To Work
  rollout: {
    completedTasks: string[];
    healthChecks: string[];
    nextQuarterlyReview: string;
    implementationIntention?: string;
  };

  // 12 Collateral Contact Details
  collateral?: CollateralContact;

  // Command Center Governance: Approvals, Milestones & Audit History
  governance?: {
    approvals: Record<ApprovalPillar, PillarApproval>;
    milestones: BrandMilestone[];
    auditLog: BrandAuditEvent[];
  };
}

export interface WorkspacePayload {
  companies: CompanyEntity[];
  brands: BrandCompany[];
}

export interface SectionProgress {
  completed: number;
  total: number;
  percent: number;
}

export interface HintMetadata {
  necessity: 'Essential' | 'Recommended' | 'Optional';
  whyItMatters: string;
  example: string;
  tip?: string;
}
