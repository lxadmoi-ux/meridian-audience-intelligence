import type { BrandCompany, LogoSymbolId } from './brand';

export type AiByokPolicy = 'byok-preferred' | 'byok-required' | 'server-only' | 'disabled';

export interface PlatformWhiteLabelConfig {
  platformName: string;
  platformTagline: string;
  portalEyebrow: string;
  portalHeadline: string;
  portalDescription: string;
  footerText: string;
  supportEmail: string;
  hidePoweredBy: boolean;

  // Visual White-Label Tokens
  brandMarkSymbol: LogoSymbolId;
  customLogoUrl: string; // Validated http(s) URL or empty
  primaryColor: string; // Hex e.g. #111827
  accentColor: string; // Hex e.g. #059669
  surfaceColor: string; // Hex e.g. #F8F9FA
  headingFont: string;
  bodyFont: string;
  cornerRadius: 'sharp' | 'balanced' | 'soft';

  // Feature, AI & Governance Controls
  aiPolicy: AiByokPolicy;
  aiModel: 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';
  allowUserCompanyCreation: boolean;
  defaultBrandStage: BrandCompany['stage'];
  requireApprovalBeforePrint: boolean;
  enabledModules: {
    commandCenter: boolean;
    collateralStudio: boolean;
    aiAdvisor: boolean;
  };

  // White-label defaults inherited by new blank brands
  brandDefaults: {
    primaryHex: string;
    accentHex: string;
    headingFont: string;
    bodyFont: string;
  };

  updatedAt: string;
  bootstrappedAt: string;
}

export interface AdminAuthStatus {
  configured: boolean;
  envManaged: boolean;
  authenticated: boolean;
}

export interface PublicPlatformResponse {
  config: PlatformWhiteLabelConfig;
  admin: AdminAuthStatus;
  serverAiAvailable: boolean;
}
