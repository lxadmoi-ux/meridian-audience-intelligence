import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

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

export const FONT_FAMILY_OPTIONS: Record<
  NonNullable<WhitelabelConfig['fontFamily']>,
  { label: string; description: string; stack: string }
> = {
  lato: {
    label: 'Lato (Default)',
    description: 'Clean humanist sans-serif with warm precision and high legibility',
    stack: "'Lato', system-ui, -apple-system, sans-serif",
  },
  'plus-jakarta': {
    label: 'Plus Jakarta Sans',
    description: 'Geometric modern display & interface type',
    stack: "'Plus Jakarta Sans', 'Lato', system-ui, sans-serif",
  },
  manrope: {
    label: 'Manrope',
    description: 'Contemporary fintech grotesque with crisp tabular numerals',
    stack: "'Manrope', 'Lato', system-ui, sans-serif",
  },
};

export const THEME_PRESETS: Record<
  WhitelabelConfig['themePreset'],
  {
    label: string;
    description: string;
    primaryColor: string;
    accentColor: string;
    brandGradientFrom: string;
    brandGradientTo: string;
  }
> = {
  'obsidian-gold': {
    label: 'Obsidian & Gold',
    description: 'High-contrast gallery luxury with warm champagne accents',
    primaryColor: '#111827',
    accentColor: '#B45309',
    brandGradientFrom: '#D97706',
    brandGradientTo: '#1E3A8A',
  },
  'editorial-slate': {
    label: 'Editorial Slate',
    description: 'Minimal monochrome slate with cool indigo depth',
    primaryColor: '#0F172A',
    accentColor: '#334155',
    brandGradientFrom: '#475569',
    brandGradientTo: '#0EA5E9',
  },
  'emerald-vault': {
    label: 'Emerald Vault',
    description: 'Private members club tone with deep forest green',
    primaryColor: '#064E3B',
    accentColor: '#059669',
    brandGradientFrom: '#10B981',
    brandGradientTo: '#0D9488',
  },
  'royal-cobalt': {
    label: 'Royal Cobalt',
    description: 'Sharp modern fintech blue with vibrant azure glow',
    primaryColor: '#1E3A8A',
    accentColor: '#2563EB',
    brandGradientFrom: '#2563EB',
    brandGradientTo: '#06B6D4',
  },
};

export const DEFAULT_WHITELABEL: WhitelabelConfig = {
  brandName: 'Argxi Reserve',
  tagline: 'Curated deals, verified drops & member rewards',
  logoUrl: '',
  faviconUrl: '',
  supportEmail: 'concierge@argxi.local',
  legalCompanyName: 'Argxi Consumer Group',
  footerText: 'Verified member drops, partner privileges, and transparent rewards.',
  termsUrl: '',
  privacyUrl: '',
  themePreset: 'obsidian-gold',
  fontFamily: 'lato',
  primaryColor: '#111827',
  accentColor: '#B45309',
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
  socialLinks: { website: '', twitter: '', instagram: '' },
  updatedAt: '',
};

const FX_FROM_USD: Record<WhitelabelConfig['currencyCode'], number> = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  NGN: 1550,
  KES: 129,
  GHS: 15.2,
};

export function formatDealValue(usdAmount: number, currency: WhitelabelConfig['currencyCode']): string {
  const rate = FX_FROM_USD[currency] ?? 1;
  const converted = Math.round(usdAmount * rate);
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(converted);
  } catch {
    return `$${converted.toLocaleString()}`;
  }
}

interface WhitelabelContextValue {
  branding: WhitelabelConfig;
  setBranding: (next: WhitelabelConfig) => void;
  refreshBranding: () => Promise<void>;
}

const WhitelabelContext = createContext<WhitelabelContextValue>({
  branding: DEFAULT_WHITELABEL,
  setBranding: () => {},
  refreshBranding: async () => {},
});

function applyBrandingToDom(cfg: WhitelabelConfig) {
  const root = document.documentElement;
  root.style.setProperty('--brand-primary', cfg.primaryColor);
  root.style.setProperty('--brand-accent', cfg.accentColor);
  const preset = THEME_PRESETS[cfg.themePreset] || THEME_PRESETS['obsidian-gold'];
  root.style.setProperty('--brand-gradient-from', cfg.brandGradientFrom || preset.brandGradientFrom);
  root.style.setProperty('--brand-gradient-to', cfg.brandGradientTo || preset.brandGradientTo);
  const strength = typeof cfg.brandShadowStrength === 'number' ? cfg.brandShadowStrength : 65;
  root.style.setProperty('--brand-shadow-strength', String(Math.max(0, Math.min(1, strength / 100))));

  const fontChoice = FONT_FAMILY_OPTIONS[cfg.fontFamily || 'lato'] || FONT_FAMILY_OPTIONS.lato;
  root.style.setProperty('--font-sans', fontChoice.stack);
  root.style.setProperty('--font-display', fontChoice.stack);
  root.style.setProperty('--font-editorial', fontChoice.stack);

  if (cfg.brandName) {
    document.title = `${cfg.brandName} — ${cfg.tagline || 'Curated Deals & Rewards'}`;
    const appTitleMeta = document.querySelector<HTMLMetaElement>("meta[name='apple-mobile-web-app-title']");
    if (appTitleMeta) appTitleMeta.content = cfg.brandName.slice(0, 12);
  }
  const themeMeta = document.querySelector<HTMLMetaElement>("meta[name='theme-color']");
  if (themeMeta && cfg.primaryColor) {
    themeMeta.content = cfg.primaryColor;
  }
  if (cfg.faviconUrl && (/^https?:\/\//.test(cfg.faviconUrl) || cfg.faviconUrl.startsWith('/'))) {
    let link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = cfg.faviconUrl;
  }
}

export const WhitelabelProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [branding, setBrandingState] = useState<WhitelabelConfig>(DEFAULT_WHITELABEL);

  const setBranding = useCallback((next: WhitelabelConfig) => {
    setBrandingState(next);
    applyBrandingToDom(next);
  }, []);

  const refreshBranding = useCallback(async () => {
    try {
      const res = await fetch('/api/public/branding');
      if (!res.ok) return;
      const json = await res.json();
      if (json.whitelabel) {
        setBranding(json.whitelabel as WhitelabelConfig);
      }
    } catch {
      // Keep default branding if offline
    }
  }, [setBranding]);

  useEffect(() => {
    applyBrandingToDom(DEFAULT_WHITELABEL);
    refreshBranding();
  }, [refreshBranding]);

  return (
    <WhitelabelContext.Provider value={{ branding, setBranding, refreshBranding }}>
      {children}
    </WhitelabelContext.Provider>
  );
};

export function useWhitelabel() {
  return useContext(WhitelabelContext);
}
