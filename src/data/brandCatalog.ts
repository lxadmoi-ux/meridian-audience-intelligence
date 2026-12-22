import {
  ApprovalPillar,
  BrandCompany,
  BrandRelationship,
  CompanyEntity,
  LogoSymbolId,
  LogoType,
  SectionId,
  SectionProgress,
} from '../types/brand';

export interface SectionMeta {
  id: SectionId;
  number: string;
  title: string;
  subtitle: string;
  guide: string;
  nextHint: string;
}

export const COMMAND_SECTION: SectionMeta = {
  id: '00-command',
  number: '00',
  title: 'Brand command center',
  subtitle: 'Condition, approvals, change-impact alerts, and next actions at a glance.',
  guide:
    'See where this brand stands without digging across modules. Track pillar completion, formally approve Strategy, Voice, Logo, and Visual System decisions, save milestone snapshots, and spot which touchpoints need updating whenever approved brand tokens change.',
  nextHint: 'Jump straight into any incomplete chapter or export ready-to-use collateral.',
};

export const EXTRA_SECTIONS: SectionMeta[] = [
  {
    id: '12-collateral',
    number: '12',
    title: 'Collateral & digital presence',
    subtitle: 'Turn your approved identity into ready-to-use signatures, cards, and social kits.',
    guide:
      'Your brand guidelines should immediately produce usable assets. Customize contact details below to generate copy-ready HTML email signatures, printable business card front/back SVGs, and social profile banners using your live logo, palette, and typography.',
    nextHint: 'Need critique, fresh taglines, or a copy consistency check? Open 13. AI Brand Advisor.',
  },
  {
    id: '13-advisor',
    number: '13',
    title: 'AI brand advisor',
    subtitle: 'Specialist critique, copy proposals, and consistency checks anchored to your brand.',
    guide:
      'The Brand Advisor reads your foundation, audience, competitors, personality, and voice as shared context. Every output remains a proposal—review it, test clarity, and apply only what earns your approval.',
    nextHint: 'Review your updated Brand Snapshot or save a new milestone in the Command Center.',
  },
];

export const WORKBOOK_SECTIONS: SectionMeta[] = [
  {
    id: '01-foundation',
    number: '01',
    title: 'Brand foundation',
    subtitle: 'Start with why. Everything visual grows from this.',
    guide:
      'Your brand is what people think, feel and expect when they meet you. Your visual identity is how you express it. Strong identities work from the inside out: purpose first, then audience, personality and voice, and only then logos, colors and fonts. Purpose is why you exist. Mission is what you do and for whom. Vision is the future you want to help create.',
    nextHint: 'Once your purpose and values are clear, define who you serve and how you stand apart.',
  },
  {
    id: '02-audience',
    number: '02',
    title: 'Audience & positioning',
    subtitle: 'Who you serve and why they should choose you.',
    guide:
      'You cannot speak to everyone. The clearer you are about who your brand is for, the easier every design and writing decision becomes. Positioning is the specific place you want to own in your customer’s mind, compared with the alternatives they could choose.',
    nextHint: 'With your audience anchored, shape your brand into a recognizable character.',
  },
  {
    id: '03-personality',
    number: '03',
    title: 'Brand personality',
    subtitle: 'If your brand were a person, who would they be?',
    guide:
      'Personality gives your brand a consistent character, which makes it recognizable and trustworthy. Archetypes are a shortcut: familiar character types that people instantly understand. Most brands lean on one main archetype and one supporting one.',
    nextHint: 'Next, translate that character into how your brand speaks and writes.',
  },
  {
    id: '04-voice',
    number: '04',
    title: 'Voice & messaging',
    subtitle: 'How your brand sounds when it speaks.',
    guide:
      'Voice is your brand’s personality in words. It stays the same everywhere. Tone is how that voice adjusts to the moment: relaxed on social media, reassuring in a support email, confident on a sales page. A clear voice makes your copy faster to write and your brand easier to recognize.',
    nextHint: 'Now turn your verbal foundation into your primary visual mark in Logo Direction & Studio.',
  },
  {
    id: '05-logo',
    number: '05',
    title: 'Logo direction & studio',
    subtitle: 'Choose the type of mark that suits your brand and build it live.',
    guide:
      'A logo is the shortest expression of your identity. There is no single right type: the best one depends on your name, your audience and where it will be used. Tick the styles you are drawn to, configure your live vector mark, and test where the logo has to work, since a design that looks great large can fail as a tiny social avatar.',
    nextHint: 'Pair your mark with an intentional 60/30/10 color system.',
  },
  {
    id: '06-color',
    number: '06',
    title: 'Color',
    subtitle: 'Choose a palette that feels like your brand.',
    guide:
      'Color is often the fastest way people recognize a brand. Colors carry meaning, but culture and context change it, so use the meanings below as starting points, not rules. A reliable palette has one dominant color, one supporting color, one accent and neutrals for space and text.',
    nextHint: 'Select typography that carries your voice cleanly across screen and print.',
  },
  {
    id: '07-typography',
    number: '07',
    title: 'Typography',
    subtitle: 'The voice of your brand, made visible.',
    guide:
      'Fonts communicate before anyone reads a word. Most brands need only two: one for headings and one for body text, sometimes with a third for accents. Choose fonts that are easy to read at small sizes and available in the places you will use them. Display and script fonts are expressive, so reserve them for short, large text.',
    nextHint: 'Expand your system beyond type and color into photography, illustration, and mood.',
  },
  {
    id: '08-imagery',
    number: '08',
    title: 'Imagery & graphics',
    subtitle: 'The visual language beyond logo, color and type.',
    guide:
      'Photography, illustration and graphic elements are what make a brand feel like a world instead of a set of rules. Consistency matters more than perfection: pick a clear style, apply it every time, and your content will look like it belongs together.',
    nextHint: 'Prioritize where this identity lives first so your team rolls it out without stalling.',
  },
  {
    id: '09-touchpoints',
    number: '09',
    title: 'Touchpoints & consistency',
    subtitle: 'Where your identity shows up, and how to keep it consistent.',
    guide:
      'A touchpoint is anywhere someone meets your brand. Trying to redesign everything at once is a recipe for stalling. Mark what you need now and what can wait, then give your team simple rules so the brand looks and sounds the same everywhere.',
    nextHint: 'Review your full Brand Snapshot bundle — everything in one glance.',
  },
  {
    id: '10-snapshot',
    number: '10',
    title: 'Brand snapshot',
    subtitle: 'Your entire brand bundled on one page you can use every day.',
    guide:
      'This one-page summary automatically pulls your core answers, live vector logos, color specifications (HEX, RGB, CMYK), typography specimen, and moodboard into a single shareable brand book. Print it, export the logo kit, or hand it directly to a designer or agency.',
    nextHint: 'Put your brand into motion with the four-week rollout and quarterly health check.',
  },
  {
    id: '11-rollout',
    number: '11',
    title: 'Put it to work',
    subtitle: 'A simple four-week rollout, then a regular check-up.',
    guide:
      'A brand identity is never really finished. Your first version only needs to be clear and consistent. Work through the four-week rollout plan and revisit the quarterly health check as your business grows.',
    nextHint: 'Export ready-to-use assets in 12. Collateral Studio or test copy in 13. AI Brand Advisor.',
  },
];

export const ALL_SECTIONS: SectionMeta[] = [
  COMMAND_SECTION,
  ...WORKBOOK_SECTIONS,
  ...EXTRA_SECTIONS,
];

export const ARCHETYPES = [
  { id: 'Creator', label: 'Creator', desc: 'Imagines, makes, innovates' },
  { id: 'Sage', label: 'Sage', desc: 'Informs, clarifies, advises' },
  { id: 'Hero', label: 'Hero', desc: 'Strives, achieves, inspires' },
  { id: 'Caregiver', label: 'Caregiver', desc: 'Protects, nurtures, serves' },
  { id: 'Explorer', label: 'Explorer', desc: 'Seeks freedom and discovery' },
  { id: 'Rebel', label: 'Rebel', desc: 'Challenges, disrupts' },
  { id: 'Magician', label: 'Magician', desc: 'Transforms, makes it happen' },
  { id: 'Jester', label: 'Jester', desc: 'Delights, plays, lightens up' },
  { id: 'Everyperson', label: 'Everyperson', desc: 'Belongs, down to earth' },
  { id: 'Lover', label: 'Lover', desc: 'Connects, passionate, sensory' },
  { id: 'Ruler', label: 'Ruler', desc: 'Leads, refined, premium' },
  { id: 'Innocent', label: 'Innocent', desc: 'Optimistic, simple, pure' },
];

export const PERSONALITY_SCALES = [
  { key: 'traditionalModern', left: 'Traditional', right: 'Modern' },
  { key: 'playfulSerious', left: 'Playful', right: 'Serious' },
  { key: 'luxuriousApproachable', left: 'Luxurious', right: 'Approachable' },
  { key: 'boldUnderstated', left: 'Bold', right: 'Understated' },
  { key: 'minimalExpressive', left: 'Minimal', right: 'Expressive' },
] as const;

export const TONE_WORDS = [
  'Friendly',
  'Professional',
  'Witty',
  'Authoritative',
  'Warm',
  'Direct',
  'Playful',
  'Inspiring',
  'Calm',
  'Bold',
  'Technical',
  'Conversational',
  'Premium',
  'Honest',
  'Optimistic',
  'Quirky',
];

export const PERSUASION_LEVERS = [
  {
    id: 'authority',
    label: 'Authority & proof',
    principle: 'Demonstrate verifiable craft, testing, or domain expertise before making a claim.',
    copyCue: 'Publish specs, measurements, certifications, or behind-the-scenes process.',
  },
  {
    id: 'social-proof',
    label: 'Social proof & peers',
    principle: 'People look to peers in their own role when evaluating unfamiliar choices.',
    copyCue: 'Quote named practitioners with before/after outcomes instead of anonymous praise.',
  },
  {
    id: 'unity',
    label: 'Shared identity (Unity)',
    principle: 'Customers bond deepest with brands that share their standards and worldview.',
    copyCue: 'Speak in shared craft language that signals “made for people like us.”',
  },
  {
    id: 'scarcity',
    label: 'Intentional scarcity',
    principle: 'Small batches, numbered runs, or limited intake signal care rather than mass commodity.',
    copyCue: 'Explain the real reason capacity is finite (craft time, materials, or 1-on-1 attention).',
  },
  {
    id: 'reciprocity',
    label: 'Generous utility (Reciprocity)',
    principle: 'Giving genuine clarity, tools, or knowledge upfront earns lasting goodwill.',
    copyCue: 'Offer open guides, transparent calculators, or zero-obligation samples first.',
  },
  {
    id: 'consistency',
    label: 'Small commitments',
    principle: 'Clear, low-friction first steps build trust toward bigger long-term commitments.',
    copyCue: 'Invite low-risk micro-actions (spec download, trial kit, 2-minute fit check).',
  },
];

export const LOGO_TYPES: { id: LogoType; label: string; desc: string }[] = [
  { id: 'wordmark', label: 'Wordmark', desc: 'Your name set in custom type. Clear and memorable.' },
  { id: 'lettermark', label: 'Lettermark', desc: 'Initials only. Great for long names.' },
  { id: 'symbol', label: 'Symbol', desc: 'An icon alone. Powerful once recognized.' },
  { id: 'combination', label: 'Combination', desc: 'Symbol plus wordmark. Flexible and common.' },
  { id: 'emblem', label: 'Emblem', desc: 'Text inside a badge or crest. Traditional feel.' },
  { id: 'mascot', label: 'Mascot', desc: 'A character. Friendly and ownable.' },
];

export const LOGO_SYMBOLS: { id: LogoSymbolId; label: string; hint: string }[] = [
  { id: 'prism', label: 'Prism', hint: 'Clarity, craft & facets' },
  { id: 'orbit', label: 'Orbit', hint: 'Systems, motion & connection' },
  { id: 'apex', label: 'Apex', hint: 'Growth, ambition & altitude' },
  { id: 'hexa', label: 'Hexa', hint: 'Structure, precision & engineering' },
  { id: 'leaf', label: 'Botanical', hint: 'Organic growth, nature & care' },
  { id: 'pillar', label: 'Pillars', hint: 'Stability, architecture & trust' },
  { id: 'wave', label: 'Wave', hint: 'Flow, momentum & adaptability' },
  { id: 'spark', label: 'Spark', hint: 'Energy, clarity & breakthrough' },
  { id: 'shield', label: 'Shield', hint: 'Protection, reliability & assurance' },
  { id: 'meridian', label: 'Meridian', hint: 'Global reach & perspective' },
  { id: 'frame', label: 'Frame', hint: 'Focus, curation & studio craft' },
  { id: 'companion', label: 'Companion', hint: 'Warmth, approachability & mascot' },
];

export const LOGO_CONTEXTS = [
  'Website header',
  'Favicon / app icon',
  'Social avatar',
  'Business cards',
  'Packaging',
  'Signage',
  'Embroidery / apparel',
  'Stamps & small print',
];

export const COLOR_PSYCHOLOGY_SWATCHES = [
  { name: 'Black', hex: '#111827', meaning: 'Premium, authority' },
  { name: 'White', hex: '#FFFFFF', meaning: 'Clean, simple' },
  { name: 'Grey', hex: '#6B7280', meaning: 'Neutral, balanced' },
  { name: 'Red', hex: '#DC2626', meaning: 'Energy, urgency' },
  { name: 'Orange', hex: '#EA580C', meaning: 'Friendly, creative' },
  { name: 'Yellow', hex: '#EAB308', meaning: 'Optimistic, warm' },
  { name: 'Green', hex: '#16A34A', meaning: 'Growth, health' },
  { name: 'Blue', hex: '#2563EB', meaning: 'Trust, calm' },
  { name: 'Purple', hex: '#7C3AED', meaning: 'Luxury, imagination' },
  { name: 'Pink', hex: '#EC4899', meaning: 'Playful, caring' },
];

export const COLOR_MOODS = [
  'Warm',
  'Cool',
  'Earthy',
  'Vibrant',
  'Muted',
  'Pastel',
  'Monochrome',
  'High contrast',
];

export const TYPOGRAPHY_LEANINGS = [
  'Serif',
  'Sans-serif',
  'Monospace',
  'Script',
  'Display',
  'A mix',
];

export const CURATED_FONTS: { name: string; category: string; mood: string }[] = [
  { name: 'Plus Jakarta Sans', category: 'Sans-serif', mood: 'Modern, geometric, versatile' },
  { name: 'DM Sans', category: 'Sans-serif', mood: 'Clean, friendly, readable' },
  { name: 'Outfit', category: 'Sans-serif', mood: 'Crisp, contemporary, tech' },
  { name: 'Manrope', category: 'Sans-serif', mood: 'Refined, balanced, editorial' },
  { name: 'Bricolage Grotesque', category: 'Display', mood: 'Expressive, characterful, bold' },
  { name: 'Barlow Condensed', category: 'Display', mood: 'Athletic, architectural, tight' },
  { name: 'Playfair Display', category: 'Serif', mood: 'Luxury, editorial, classic' },
  { name: 'Fraunces', category: 'Serif', mood: 'Warm, soft-serif, crafted' },
  { name: 'Cormorant Garamond', category: 'Serif', mood: 'High-fashion, literary, refined' },
  { name: 'Lora', category: 'Serif', mood: 'Storytelling, calm, legible' },
  { name: 'Source Serif 4', category: 'Serif', mood: 'Authoritative, long-form' },
  { name: 'JetBrains Mono', category: 'Monospace', mood: 'Technical, precise, tabular' },
  { name: 'IBM Plex Mono', category: 'Monospace', mood: 'Industrial, structured, clean' },
  { name: 'Space Mono', category: 'Monospace', mood: 'Retro-technical, distinct' },
  { name: 'Caveat', category: 'Script', mood: 'Handwritten, human, informal' },
  { name: 'Syne', category: 'Display', mood: 'Artistic, gallery, avant-garde' },
];

export const TEXT_APPEARANCES = [
  'Website',
  'Print',
  'Packaging',
  'Signage',
  'Presentations',
  'Social graphics',
  'Product / app',
  'Email',
];

export const PHOTOGRAPHY_STYLES = [
  'Candid',
  'Studio',
  'Lifestyle',
  'Documentary',
  'Product close-up',
  'Aerial',
  'Black & white',
  'Flat lay',
];

export const ILLUSTRATION_STYLES = [
  'None',
  'Line art',
  'Flat vector',
  'Hand-drawn',
  '3D',
  'Collage',
];

export const GRAPHIC_ELEMENTS = [
  'Geometric shapes',
  'Organic shapes',
  'Patterns',
  'Gradients',
  'Textures',
  'Icons',
  'Grids & lines',
  'Photo cutouts',
];

export const TOUCHPOINT_LIST = [
  'Website',
  'Social profiles',
  'Business cards',
  'Email signature',
  'Presentations',
  'Packaging',
  'Signage / storefront',
  'Invoices & documents',
  'Merchandise',
  'Ads & campaigns',
  'Uniforms',
  'Product / app UI',
];

export const TOOLKIT_CHECKLIST = [
  'Logo files (light, dark, icon)',
  'Color codes (HEX, RGB, CMYK)',
  'Font files and usage notes',
  'Logo spacing and minimum size',
  'Slide and document templates',
  'Photo or illustration library',
  'Voice and tone cheat sheet',
  'A short brand guidelines doc',
];

export const ROLLOUT_WEEKS = [
  {
    week: 'Week 1: Foundation',
    tasks: [
      { id: 'w1-1', label: 'Finalize purpose and values' },
      { id: 'w1-2', label: 'Choose a positioning statement' },
      { id: 'w1-3', label: 'Pick 3 personality words' },
      { id: 'w1-4', label: 'Draft your tone of voice' },
    ],
  },
  {
    week: 'Week 2: Core assets',
    tasks: [
      { id: 'w2-1', label: 'Lock in a logo direction' },
      { id: 'w2-2', label: 'Choose primary and accent colors' },
      { id: 'w2-3', label: 'Select heading and body fonts' },
      { id: 'w2-4', label: 'Define an imagery style' },
    ],
  },
  {
    week: 'Week 3: Toolkit',
    tasks: [
      { id: 'w3-1', label: 'Create social profile graphics' },
      { id: 'w3-2', label: 'Set up an email signature' },
      { id: 'w3-3', label: 'Build slide and doc templates' },
      { id: 'w3-4', label: 'Update website basics' },
    ],
  },
  {
    week: 'Week 4: Launch',
    tasks: [
      { id: 'w4-1', label: 'Write simple brand guidelines' },
      { id: 'w4-2', label: 'Share with team and partners' },
      { id: 'w4-3', label: 'Audit every public touchpoint' },
      { id: 'w4-4', label: 'Set a quarterly review date' },
    ],
  },
];

export const HEALTH_CHECKS = [
  { id: 'hc-1', label: 'Customers describe us the way we intend.', priority: 'Revisit Section 02 (Positioning) & Section 04 (Key Messages).' },
  { id: 'hc-2', label: 'Our logo is used consistently everywhere.', priority: 'Share your SVG/PNG Logo Kit from Section 05 & rules in Section 09.' },
  { id: 'hc-3', label: 'All materials use the same colors and fonts.', priority: 'Distribute your HEX/RGB/CMYK codes (Section 06) and font list (Section 07).' },
  { id: 'hc-4', label: 'Our voice sounds the same across every channel.', priority: 'Review Words We Use/Avoid & Tone cheat sheet in Section 04.' },
  { id: 'hc-5', label: 'A new teammate can explain what we stand for.', priority: 'Pin the One-Page Brand Snapshot (Section 10) in team onboarding.' },
  { id: 'hc-6', label: 'Our visuals still fit our audience.', priority: 'Refresh your Moodboard (Section 08) against Primary Audience needs (Section 02).' },
];

export function getSectionProgress(brand: BrandCompany, sectionId: SectionId): SectionProgress {
  let completed = 0;
  let total = 1;

  switch (sectionId) {
    case '01-foundation': {
      total = 4;
      if (brand.foundation.purpose.trim()) completed++;
      if (brand.foundation.mission.trim()) completed++;
      if (brand.foundation.vision.trim()) completed++;
      if (brand.foundation.coreValues.filter((v) => v.value.trim()).length >= 3) completed++;
      break;
    }
    case '02-audience': {
      total = 4;
      if (brand.audience.primaryAudience.trim()) completed++;
      if (brand.audience.needsOrWants.trim() && brand.audience.frustrations.trim()) completed++;
      if (brand.audience.competitors.some((c) => c.name.trim())) completed++;
      if (
        brand.audience.positioning.targetAudience.trim() &&
        brand.audience.positioning.keyBenefit.trim()
      ) {
        completed++;
      }
      break;
    }
    case '03-personality': {
      total = 3;
      if (brand.personality.archetypes.length >= 1) completed++;
      if (brand.personality.words.filter((w) => w.trim()).length >= 3) completed++;
      if (brand.personality.contrasts.some((c) => c.weAre.trim() && c.weAreNot.trim())) completed++;
      break;
    }
    case '04-voice': {
      total = 4;
      if (brand.voice.toneWords.length >= 2) completed++;
      if (brand.voice.brandSentence.trim()) completed++;
      if (brand.voice.taglineIdeas.some((t) => t.trim())) completed++;
      if (brand.voice.thirtySecondPitch.trim()) completed++;
      break;
    }
    case '00-command': {
      total = 4;
      const approvals = brand.governance?.approvals;
      if (approvals) {
        if (approvals.strategy?.status === 'approved') completed++;
        if (approvals.voice?.status === 'approved') completed++;
        if (approvals.logo?.status === 'approved') completed++;
        if (approvals.visualSystem?.status === 'approved') completed++;
      }
      break;
    }
    case '05-logo': {
      total = 3;
      if (brand.logo.selectedStyles.length >= 1) completed++;
      if (brand.logo.usageContexts.length >= 1) completed++;
      if (brand.logo.hintAt.trim() || brand.logo.mustHaves.trim()) completed++;
      break;
    }
    case '06-color': {
      total = 3;
      if (brand.color.moods.length >= 1) completed++;
      if (brand.color.palette.primary.hex.trim() && brand.color.palette.accent.hex.trim()) completed++;
      if (brand.color.palette.primary.colorName.trim() && brand.color.palette.accent.colorName.trim()) {
        completed++;
      }
      break;
    }
    case '07-typography': {
      total = 3;
      if (brand.typography.leanings.length >= 1) completed++;
      if (brand.typography.headingFont.trim() && brand.typography.bodyFont.trim()) completed++;
      if (brand.typography.textAppearances.length >= 1) completed++;
      break;
    }
    case '08-imagery': {
      total = 3;
      if (brand.imagery.photographyStyles.length >= 1 || brand.imagery.illustrationStyles.length >= 1) {
        completed++;
      }
      if (brand.imagery.subjectsWeShow.trim()) completed++;
      if (brand.imagery.moodboard.filter((m) => m.note.trim() || m.imageUrl || m.swatchHex).length >= 3) {
        completed++;
      }
      break;
    }
    case '09-touchpoints': {
      total = 3;
      if (Object.values(brand.touchpoints.items).some((v) => v !== 'none')) completed++;
      if (brand.touchpoints.brandOwner.trim()) completed++;
      if (brand.touchpoints.simpleRules.trim()) completed++;
      break;
    }
    case '10-snapshot': {
      total = 1;
      if (brand.foundation.purpose.trim() && brand.voice.taglineIdeas.some((t) => t.trim())) {
        completed = 1;
      }
      break;
    }
    case '11-rollout': {
      total = 2;
      if (brand.rollout.completedTasks.length >= 4) completed++;
      if (brand.rollout.healthChecks.length >= 1 || brand.rollout.nextQuarterlyReview.trim()) {
        completed++;
      }
      break;
    }
    case '12-collateral': {
      total = 2;
      if (brand.collateral?.personName?.trim()) completed++;
      if (brand.collateral?.email?.trim() || brand.collateral?.website?.trim()) completed++;
      break;
    }
    case '13-advisor': {
      total = 1;
      if (brand.voice.thirtySecondPitch.trim()) completed++;
      break;
    }
  }

  return {
    completed,
    total,
    percent: Math.round((completed / total) * 100),
  };
}

export function getOverallBrandProgress(brand: BrandCompany): SectionProgress {
  const coreSections = WORKBOOK_SECTIONS.slice(0, 9);
  let completed = 0;
  let total = 0;
  for (const s of coreSections) {
    const p = getSectionProgress(brand, s.id);
    completed += p.completed;
    total += p.total;
  }
  return {
    completed,
    total,
    percent: total === 0 ? 0 : Math.round((completed / total) * 100),
  };
}

export function computePillarFingerprint(brand: BrandCompany, pillar: ApprovalPillar): string {
  switch (pillar) {
    case 'strategy':
      return JSON.stringify({
        p: brand.foundation.purpose,
        m: brand.foundation.mission,
        a: brand.audience.primaryAudience,
        pos: brand.audience.positioning,
      });
    case 'voice':
      return JSON.stringify({
        t: brand.voice.toneWords,
        tag: brand.voice.taglineIdeas[brand.voice.selectedTaglineIndex],
        pitch: brand.voice.thirtySecondPitch,
        avoid: brand.voice.wordsToAvoid,
      });
    case 'logo':
      return JSON.stringify({
        type: brand.logo.studio.primaryType,
        sym: brand.logo.studio.symbolId,
        text: brand.logo.studio.customText,
        init: brand.logo.studio.initials,
        lay: brand.logo.studio.layout,
        sw: brand.logo.studio.strokeWidth,
      });
    case 'visualSystem':
      return JSON.stringify({
        pri: brand.color.palette.primary.hex,
        acc: brand.color.palette.accent.hex,
        hf: brand.typography.headingFont,
        bf: brand.typography.bodyFont,
        img: brand.imagery.photographyStyles,
      });
  }
}

export interface ChangeImpactAlert {
  pillar: ApprovalPillar;
  pillarLabel: string;
  affectedTouchpoints: string[];
  reason: string;
}

export function getChangeImpactAlerts(brand: BrandCompany): ChangeImpactAlert[] {
  const approvals = brand.governance?.approvals;
  if (!approvals) return [];

  const nowTouchpoints = TOUCHPOINT_LIST.filter((t) => brand.touchpoints.items[t] === 'now');
  const alerts: ChangeImpactAlert[] = [];

  const map: { pillar: ApprovalPillar; label: string; touchpoints: string[]; reason: string }[] = [
    {
      pillar: 'strategy',
      label: 'Strategy & positioning',
      touchpoints: ['Website', 'Presentations', 'Ads & campaigns'],
      reason: 'Approved purpose, audience, or positioning changed — copy across key channels should be reviewed.',
    },
    {
      pillar: 'voice',
      label: 'Voice & messaging',
      touchpoints: ['Website', 'Social profiles', 'Email signature', 'Ads & campaigns'],
      reason: 'Approved tagline, tone, or pitch changed — update active messaging assets.',
    },
    {
      pillar: 'logo',
      label: 'Logo & mark',
      touchpoints: ['Website', 'Social profiles', 'Business cards', 'Email signature', 'Packaging'],
      reason: 'Approved logo configuration changed — re-export SVG/PNG kits and collateral.',
    },
    {
      pillar: 'visualSystem',
      label: 'Color & typography',
      touchpoints: ['Website', 'Business cards', 'Presentations', 'Invoices & documents', 'Packaging'],
      reason: 'Approved colors or fonts changed — refresh design tokens and printed templates.',
    },
  ];

  for (const item of map) {
    const rec = approvals[item.pillar];
    if (rec?.status === 'approved' && rec.fingerprint) {
      const currentFp = computePillarFingerprint(brand, item.pillar);
      if (currentFp !== rec.fingerprint) {
        const affected = item.touchpoints.filter((t) => nowTouchpoints.includes(t));
        alerts.push({
          pillar: item.pillar,
          pillarLabel: item.label,
          affectedTouchpoints: affected.length > 0 ? affected : ['Brand Snapshot', 'Brand Book PDF'],
          reason: item.reason,
        });
      }
    }
  }

  return alerts;
}

export interface RecommendedAction {
  title: string;
  detail: string;
  targetSection: SectionId;
}

export function getRecommendedActions(brand: BrandCompany): RecommendedAction[] {
  const actions: RecommendedAction[] = [];

  if (!brand.foundation.purpose.trim() || brand.foundation.coreValues.filter((v) => v.value.trim()).length < 3) {
    actions.push({
      title: 'Complete brand foundation & 3+ core values',
      detail: 'Anchor why the brand exists before locking visual assets.',
      targetSection: '01-foundation',
    });
  }
  if (!brand.audience.positioning.targetAudience.trim() || !brand.audience.positioning.keyBenefit.trim()) {
    actions.push({
      title: 'Lock in your positioning statement',
      detail: 'Define target audience, category, and key differentiation.',
      targetSection: '02-audience',
    });
  }
  if (brand.personality.archetypes.length === 0 || brand.personality.words.filter(Boolean).length < 3) {
    actions.push({
      title: 'Select personality archetypes & 3 core words',
      detail: 'Give designers and writers a shared character anchor.',
      targetSection: '03-personality',
    });
  }
  if (!brand.voice.taglineIdeas.some((t) => t.trim()) || !brand.voice.thirtySecondPitch.trim()) {
    actions.push({
      title: 'Draft primary tagline & 30-second pitch',
      detail: 'Required for your Brand Snapshot and Collateral Studio.',
      targetSection: '04-voice',
    });
  }
  if (!brand.touchpoints.brandOwner.trim()) {
    actions.push({
      title: 'Assign a brand owner & golden rules',
      detail: 'Clarify who approves materials and prioritize Now vs Later touchpoints.',
      targetSection: '09-touchpoints',
    });
  }

  const approvals = brand.governance?.approvals;
  if (approvals) {
    const unapproved = (['strategy', 'voice', 'logo', 'visualSystem'] as ApprovalPillar[]).filter(
      (p) => approvals[p]?.status !== 'approved'
    );
    if (unapproved.length > 0 && actions.length < 4) {
      actions.push({
        title: `Review & approve ${unapproved.length} pending brand pillar${unapproved.length > 1 ? 's' : ''}`,
        detail: 'Formally mark Strategy, Voice, Logo, or Visual System as Approved.',
        targetSection: '00-command',
      });
    }
  }

  if (actions.length === 0) {
    actions.push({
      title: 'Generate collateral & export Brand Snapshot',
      detail: 'All core chapters are filled — download your Email Signature, Cards, and Brand Book.',
      targetSection: '12-collateral',
    });
  }

  return actions.slice(0, 4);
}

export function createEmptyCompany(
  name: string,
  industry = 'General',
  businessModel = 'Direct-to-Consumer & B2B',
  location = ''
): CompanyEntity {
  const now = new Date().toISOString();
  return {
    id: `company_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: name.trim() || 'Untitled Company',
    industry: industry.trim() || 'General',
    businessModel: businessModel.trim(),
    location: location.trim(),
    offerings: '',
    objectives: '',
    createdAt: now,
    updatedAt: now,
  };
}

export function createSampleCompany(): CompanyEntity {
  const now = new Date().toISOString();
  return {
    id: 'company_northstar_group',
    name: 'Northstar Objects Group',
    industry: 'Architectural Goods & Workspaces',
    businessModel: 'Direct Studio Retail + Trade Specification',
    location: 'Portland, OR',
    offerings: 'Modular task lighting, solid machined desk hardware, and studio acoustic panels.',
    objectives: 'Build durable workspace instruments with transparent repairability and calm industrial design.',
    createdAt: now,
    updatedAt: now,
  };
}

export function createEmptyBrand(
  name: string,
  industry = 'Technology',
  stage: BrandCompany['stage'] = 'Concept',
  companyId = 'company_default',
  relationship: BrandRelationship = 'Primary brand'
): BrandCompany {
  const now = new Date().toISOString();
  const initials = name
    .trim()
    .split(/\s+/)
    .map((w) => w[0] || '')
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'BR';

  const defaultTouchpoints: Record<string, 'now' | 'later' | 'none'> = {};
  TOUCHPOINT_LIST.forEach((t) => {
    defaultTouchpoints[t] = 'none';
  });

  const cleanDomain = (name.trim() || 'brand').toLowerCase().replace(/[^a-z0-9]/g, '') || 'brand';

  return {
    id: `brand_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    companyId,
    relationship,
    name: name.trim() || 'Untitled Brand',
    industry,
    stage,
    createdAt: now,
    updatedAt: now,
    foundation: {
      purpose: '',
      mission: '',
      vision: '',
      coreValues: [
        { id: 'v1', value: '', behavior: '' },
        { id: 'v2', value: '', behavior: '' },
        { id: 'v3', value: '', behavior: '' },
        { id: 'v4', value: '', behavior: '' },
      ],
    },
    audience: {
      primaryAudience: '',
      needsOrWants: '',
      frustrations: '',
      afterThink: '',
      afterFeel: '',
      afterDo: '',
      jobsToBeDone: {
        functional: '',
        emotional: '',
        social: '',
      },
      competitors: [
        { id: 'c1', name: '', whatTheyDoWell: '', howWeAreDifferent: '' },
        { id: 'c2', name: '', whatTheyDoWell: '', howWeAreDifferent: '' },
        { id: 'c3', name: '', whatTheyDoWell: '', howWeAreDifferent: '' },
      ],
      positioning: {
        targetAudience: '',
        problem: '',
        category: '',
        keyBenefit: '',
        reasonToBelieve: '',
      },
    },
    personality: {
      archetypes: [],
      scales: {
        traditionalModern: 3,
        playfulSerious: 3,
        luxuriousApproachable: 3,
        boldUnderstated: 3,
        minimalExpressive: 3,
      },
      words: ['', '', ''],
      contrasts: [
        { id: 'ct1', weAre: '', weAreNot: '' },
        { id: 'ct2', weAre: '', weAreNot: '' },
        { id: 'ct3', weAre: '', weAreNot: '' },
      ],
    },
    voice: {
      toneWords: [],
      persuasionLevers: [],
      wordsToUse: '',
      wordsToAvoid: '',
      brandSentence: '',
      taglineIdeas: ['', '', ''],
      selectedTaglineIndex: 0,
      keyMessages: [
        { id: 'km1', message: '', proof: '' },
        { id: 'km2', message: '', proof: '' },
        { id: 'km3', message: '', proof: '' },
      ],
      thirtySecondPitch: '',
    },
    logo: {
      selectedStyles: ['combination'],
      usageContexts: ['Website header', 'Favicon / app icon', 'Social avatar'],
      mustHaves: '',
      avoid: '',
      hintAt: '',
      studio: {
        primaryType: 'combination',
        symbolId: 'prism',
        customText: name.trim() || 'Untitled',
        initials,
        showTaglineInLockup: false,
        layout: 'horizontal',
        cornerRadius: 10,
        letterSpacing: -0.5,
        fontWeight: 700,
        strokeWidth: 2.2,
        badgeShape: 'rounded',
      },
    },
    color: {
      moods: [],
      palette: {
        primary: {
          role: 'primary',
          label: 'Primary',
          colorName: 'Obsidian Ink',
          hex: '#111827',
          usedFor: 'Headings, primary buttons, brand lockup',
        },
        secondary: {
          role: 'secondary',
          label: 'Secondary',
          colorName: 'Slate Steel',
          hex: '#475569',
          usedFor: 'Subheadings, secondary UI surfaces',
        },
        accent: {
          role: 'accent',
          label: 'Accent',
          colorName: 'Studio Emerald',
          hex: '#10B981',
          usedFor: 'Calls to action, active highlights (10%)',
        },
        lightNeutral: {
          role: 'lightNeutral',
          label: 'Light neutral',
          colorName: 'Porcelain White',
          hex: '#F8FAFC',
          usedFor: 'Page backgrounds, generous whitespace (60%)',
        },
        darkNeutral: {
          role: 'darkNeutral',
          label: 'Dark neutral',
          colorName: 'Carbon',
          hex: '#0B0F17',
          usedFor: 'Body copy, dark header sections',
        },
      },
      colorsToAvoid: '',
    },
    typography: {
      leanings: ['Sans-serif'],
      headingFont: 'Plus Jakarta Sans',
      bodyFont: 'DM Sans',
      accentFont: 'JetBrains Mono',
      fontsOwned: '',
      fontsDisliked: '',
      textAppearances: ['Website', 'Product / app'],
    },
    imagery: {
      photographyStyles: [],
      illustrationStyles: [],
      graphicElements: [],
      subjectsWeShow: '',
      whatWeNeverShow: '',
      referenceLinks: [],
      moodboard: [
        { id: 'mb1', title: 'Primary visual mood', note: '' },
        { id: 'mb2', title: 'Texture & surface', note: '' },
        { id: 'mb3', title: 'People / product in use', note: '' },
        { id: 'mb4', title: 'Color atmosphere', note: '' },
        { id: 'mb5', title: 'Typography in context', note: '' },
        { id: 'mb6', title: 'Packaging / digital touchpoint', note: '' },
      ],
    },
    touchpoints: {
      items: defaultTouchpoints,
      brandOwner: '',
      filesLocation: '',
      simpleRules: '',
      peakMoment: '',
      endMoment: '',
      toolkitChecklist: [],
    },
    snapshot: {
      oneSentenceSummary: '',
      brandRulesSentence: '',
      logoDirectionSummary: '',
      imageryDirectionSummary: '',
    },
    rollout: {
      completedTasks: [],
      healthChecks: [],
      nextQuarterlyReview: '',
      implementationIntention: '',
    },
    collateral: {
      personName: '',
      roleTitle: '',
      email: `hello@${cleanDomain}.com`,
      phone: '',
      website: `https://${cleanDomain}.com`,
      address: '',
    },
    governance: {
      approvals: {
        strategy: { status: 'draft' },
        voice: { status: 'draft' },
        logo: { status: 'draft' },
        visualSystem: { status: 'draft' },
      },
      milestones: [],
      auditLog: [
        {
          id: `evt_${Date.now()}`,
          timestamp: now,
          action: 'Brand created',
          detail: `Initialized ${name.trim() || 'Untitled Brand'} workspace`,
        },
      ],
    },
  };
}

export function createSampleBrand(): BrandCompany {
  const base = createEmptyBrand(
    'Kestrel Atelier',
    'Architectural Lighting & Objects',
    'Launch',
    'company_northstar_group',
    'Primary brand'
  );
  base.id = 'brand_kestrel_sample';
  base.foundation = {
    purpose: 'Bring calm, architectural daylight precision into everyday workspaces and homes.',
    mission: 'We craft modular brass and anodized aluminum desk lamps for architects, writers, and independent studios.',
    vision: 'Spaces free of harsh glare and disposable plastic, lit by objects repaired and kept for decades.',
    coreValues: [
      { id: 'v1', value: 'Measured precision', behavior: 'Every dimension, Kelvin curve, and hinge tolerance is documented openly.' },
      { id: 'v2', value: 'Repairable longevity', behavior: 'Zero glued enclosures; standard fasteners and replaceable LED modules.' },
      { id: 'v3', value: 'Quiet confidence', behavior: 'Never chase seasonal trends or loud promotional hype.' },
      { id: 'v4', value: 'Tactile honesty', behavior: 'Show brushed aluminum, raw brass, and real studio photography without artificial gloss.' },
    ],
  };
  base.audience = {
    primaryAudience: 'Independent architects, product designers, and remote executives (ages 28–52) investing in a thoughtful desk setup.',
    needsOrWants: 'High-CRI glare-free task lighting that looks sculptural turned off and feels timeless.',
    frustrations: 'Flimsy plastic desk lamps with cold flickering LEDs or overpriced museum pieces with 16-week waitlists.',
    afterThink: 'This feels engineered to outlast my desk.',
    afterFeel: 'Focused, unhurried, confident in their taste.',
    afterDo: 'Measure their desk, pick a finish, and bookmark the spec sheet.',
    jobsToBeDone: {
      functional: 'Eliminate screen glare and eye fatigue during 8-hour CAD and writing sessions.',
      emotional: 'Feel calm, unhurried, and grounded in an intentional studio space.',
      social: 'Signal discerning architectural taste to visiting clients and video-call peers.',
    },
    competitors: [
      { id: 'c1', name: 'Anglepoise', whatTheyDoWell: 'Iconic heritage springs and broad recognition', howWeAreDifferent: 'Cleaner solid-state silhouette with USB-C architectural dimming' },
      { id: 'c2', name: 'Dyson Lightcycle', whatTheyDoWell: 'Tech-forward sensor engineering', howWeAreDifferent: 'Warm tactile metals instead of clinical plastic housings' },
      { id: 'c3', name: 'Budget Desk Lamps', whatTheyDoWell: 'Low price and instant shipping', howWeAreDifferent: '10-year serviceable warranty and museum-grade 97+ CRI optics' },
    ],
    positioning: {
      targetAudience: 'design-conscious studio professionals',
      problem: 'glare-free task lighting built to last decades',
      category: 'architectural lighting studio',
      keyBenefit: 'pairs solid machined aluminum with 97+ CRI optics',
      reasonToBelieve: 'every lamp is individually serialized, calibrated, and backed by modular repair parts',
    },
  };
  base.personality = {
    archetypes: ['Creator', 'Sage'],
    scales: {
      traditionalModern: 4,
      playfulSerious: 4,
      luxuriousApproachable: 2,
      boldUnderstated: 4,
      minimalExpressive: 2,
    },
    words: ['Measured', 'Tactile', 'Unflappable'],
    contrasts: [
      { id: 'ct1', weAre: 'Confident in our craft', weAreNot: 'Pretentious or exclusive' },
      { id: 'ct2', weAre: 'Minimal and intentional', weAreNot: 'Cold or sterile' },
      { id: 'ct3', weAre: 'Technical when helpful', weAreNot: 'Jargon-heavy' },
    ],
  };
  base.voice = {
    toneWords: ['Calm', 'Direct', 'Premium', 'Honest'],
    persuasionLevers: ['authority', 'scarcity', 'unity'],
    wordsToUse: 'Machined, calibrated, warm, daylight, modular, built for decades',
    wordsToAvoid: 'Revolutionary, game-changing, ultra-sleek, disrupt, luxury lifestyle',
    brandSentence: 'Good light disappears into your work — you only notice how clear the page feels.',
    taglineIdeas: [
      'Precision light for quiet work.',
      'Machined to light decades.',
      'Daylight, calibrated.',
    ],
    selectedTaglineIndex: 0,
    keyMessages: [
      { id: 'km1', message: '97+ CRI true-color optics', proof: 'Independently lab-tested spectrum graphs published on every product page.' },
      { id: 'km2', message: 'Zero-glue modular build', proof: 'Every driver, hinge, and diffuser unbolts with a single 3mm hex key.' },
      { id: 'km3', message: 'Machined in small numbered runs', proof: 'Each base is engraved with its batch year and serial number.' },
    ],
    thirtySecondPitch: 'Kestrel Atelier makes architectural desk lighting for people who spend eight hours a day thinking at a desk. Instead of disposable plastic lamps, we machine modular aluminum and brass luminaires with 97+ CRI optics that are calibrated for true color and built to be repaired for decades.',
  };
  base.logo = {
    selectedStyles: ['combination', 'symbol'],
    usageContexts: ['Website header', 'Favicon / app icon', 'Packaging', 'Stamps & small print'],
    mustHaves: 'Clean geometric silhouette that can be laser-etched onto anodized aluminum bases.',
    avoid: 'Lightbulb clichés, swooshes, gradients, or thin hairlines that disappear when stamped.',
    hintAt: 'Precision geometry, focused beam of light, architectural balance.',
    studio: {
      primaryType: 'combination',
      symbolId: 'prism',
      customText: 'Kestrel',
      initials: 'KA',
      showTaglineInLockup: false,
      layout: 'horizontal',
      cornerRadius: 8,
      letterSpacing: -0.5,
      fontWeight: 700,
      strokeWidth: 2.4,
      badgeShape: 'rounded',
    },
  };
  base.color = {
    moods: ['Cool', 'Muted', 'High contrast'],
    palette: {
      primary: {
        role: 'primary',
        label: 'Primary',
        colorName: 'Anodized Charcoal',
        hex: '#14171C',
        usedFor: 'Primary mark, headlines, primary buttons',
      },
      secondary: {
        role: 'secondary',
        label: 'Secondary',
        colorName: 'Brushed Nickel',
        hex: '#525B66',
        usedFor: 'Technical specs, captions, secondary borders',
      },
      accent: {
        role: 'accent',
        label: 'Accent',
        colorName: 'Warm Brass',
        hex: '#C68B2C',
        usedFor: 'Active states, hardware highlights, CTAs (10%)',
      },
      lightNeutral: {
        role: 'lightNeutral',
        label: 'Light neutral',
        colorName: 'Drafting Paper',
        hex: '#F6F5F1',
        usedFor: 'Canvas backgrounds, packaging inserts (60%)',
      },
      darkNeutral: {
        role: 'darkNeutral',
        label: 'Dark neutral',
        colorName: 'Deep Obsidian',
        hex: '#0D0F12',
        usedFor: 'Body copy, dark specification sheets',
      },
    },
    colorsToAvoid: 'Neon blue, clinical hospital white, saturated primary red.',
  };
  base.typography = {
    leanings: ['Sans-serif', 'Monospace'],
    headingFont: 'Plus Jakarta Sans',
    bodyFont: 'DM Sans',
    accentFont: 'JetBrains Mono',
    fontsOwned: 'Plus Jakarta Sans (OFL), JetBrains Mono (OFL)',
    fontsDisliked: 'Overly decorative scripts, condensed futuristic sci-fi fonts',
    textAppearances: ['Website', 'Packaging', 'Product / app', 'Print'],
  };
  base.imagery = {
    photographyStyles: ['Studio', 'Product close-up', 'Documentary'],
    illustrationStyles: ['Line art'],
    graphicElements: ['Grids & lines', 'Icons'],
    subjectsWeShow: 'Close-ups of machined metal joints, warm pools of desk light on oak and paper, real architects working.',
    whatWeNeverShow: 'Empty sterile white-void renders, stock smiling office crowds, harsh blue LED glow.',
    referenceLinks: ['https://dieter-rams-archive.example', 'https://architectural-lighting.example'],
    moodboard: [
      { id: 'mb1', title: 'Warm brass accent', note: 'Machined dial & hinge detail', swatchHex: '#C68B2C', pattern: 'solid' },
      { id: 'mb2', title: 'Anodized charcoal', note: 'Bead-blasted matte housing', swatchHex: '#14171C', pattern: 'grid' },
      { id: 'mb3', title: 'Drafting paper ground', note: 'Packaging & spec card stock', swatchHex: '#F6F5F1', pattern: 'dots' },
      { id: 'mb4', title: 'Optical beam lines', note: 'Technical spec diagram style', swatchHex: '#525B66', pattern: 'stripes' },
      { id: 'mb5', title: 'Morning studio contrast', note: 'Directional window shadow photography', swatchHex: '#2C313A', pattern: 'waves' },
      { id: 'mb6', title: 'Engraved serial plate', note: 'JetBrains Mono tabular stamp', swatchHex: '#0D0F12', pattern: 'grid' },
    ],
  };
  base.touchpoints = {
    items: {
      Website: 'now',
      'Social profiles': 'now',
      Packaging: 'now',
      'Email signature': 'now',
      Presentations: 'later',
      'Business cards': 'now',
      'Signage / storefront': 'later',
      'Invoices & documents': 'now',
      Merchandise: 'none',
      'Ads & campaigns': 'later',
      Uniforms: 'none',
      'Product / app UI': 'later',
    },
    brandOwner: 'Maya Lin — Creative Director',
    filesLocation: 'Shared Studio Drive / Brand / Kestrel-Master-Kit',
    simpleRules: 'Keep generous whitespace around the mark. Pair Plus Jakarta Sans headings with JetBrains Mono specs. Never use gradients on the prism mark.',
    peakMoment: 'First unboxing: molded pulp tray opens to reveal the numbered brass calibration card and 3mm hex key.',
    endMoment: '30-day check-in email asking how the lamp feels at dusk — with a direct link to replacement optics.',
    toolkitChecklist: [
      'Logo files (light, dark, icon)',
      'Color codes (HEX, RGB, CMYK)',
      'Font files and usage notes',
      'Voice and tone cheat sheet',
    ],
  };
  base.rollout = {
    completedTasks: ['w1-1', 'w1-2', 'w1-3', 'w1-4', 'w2-1', 'w2-2'],
    healthChecks: ['hc-1', 'hc-2', 'hc-5'],
    nextQuarterlyReview: '2027-03-15',
    implementationIntention: 'Every Tuesday at 10:00 AM, Maya & product lead review one live touchpoint against the Snapshot before publishing.',
  };
  base.collateral = {
    personName: 'Maya Lin',
    roleTitle: 'Creative Director',
    email: 'maya@kestrelatelier.com',
    phone: '+1 (503) 555-0148',
    website: 'https://kestrelatelier.com',
    address: '412 NW Flanders St, Portland, OR',
  };
  base.governance = {
    approvals: {
      strategy: {
        status: 'approved',
        approvedAt: base.createdAt,
        fingerprint: computePillarFingerprint(base, 'strategy'),
      },
      voice: {
        status: 'approved',
        approvedAt: base.createdAt,
        fingerprint: computePillarFingerprint(base, 'voice'),
      },
      logo: {
        status: 'approved',
        approvedAt: base.createdAt,
        fingerprint: computePillarFingerprint(base, 'logo'),
      },
      visualSystem: {
        status: 'draft',
      },
    },
    milestones: [
      {
        id: 'ms_launch_preview',
        label: 'v1.0 Studio Launch Baseline',
        createdAt: base.createdAt,
        summary: 'Core foundation, 97+ CRI positioning, Prism lockup, and Charcoal/Brass system.',
        tagline: 'Precision light for quiet work.',
        primaryHex: '#14171C',
        accentHex: '#C68B2C',
        headingFont: 'Plus Jakarta Sans',
        bodyFont: 'DM Sans',
        logoType: 'combination',
      },
    ],
    auditLog: [
      {
        id: 'evt_seed_1',
        timestamp: base.createdAt,
        action: 'Strategy, Voice & Logo approved',
        detail: 'Baseline launch identity locked under Northstar Objects Group.',
      },
    ],
  };
  return base;
}

export function normalizeBrand(raw: BrandCompany): BrandCompany {
  const empty = createEmptyBrand(
    raw.name || 'Brand',
    raw.industry || 'General',
    raw.stage || 'Concept',
    raw.companyId || 'company_northstar_group',
    raw.relationship || 'Primary brand'
  );
  return {
    ...empty,
    ...raw,
    companyId: raw.companyId || empty.companyId,
    relationship: raw.relationship || 'Primary brand',
    foundation: { ...empty.foundation, ...raw.foundation },
    audience: {
      ...empty.audience,
      ...raw.audience,
      jobsToBeDone: {
        functional: raw.audience?.jobsToBeDone?.functional ?? '',
        emotional: raw.audience?.jobsToBeDone?.emotional ?? '',
        social: raw.audience?.jobsToBeDone?.social ?? '',
      },
      positioning: { ...empty.audience.positioning, ...raw.audience?.positioning },
    },
    personality: {
      ...empty.personality,
      ...raw.personality,
      scales: { ...empty.personality.scales, ...raw.personality?.scales },
    },
    voice: {
      ...empty.voice,
      ...raw.voice,
      persuasionLevers: raw.voice?.persuasionLevers ?? [],
    },
    logo: {
      ...empty.logo,
      ...raw.logo,
      studio: { ...empty.logo.studio, ...raw.logo?.studio },
    },
    color: {
      ...empty.color,
      ...raw.color,
      palette: { ...empty.color.palette, ...raw.color?.palette },
    },
    typography: { ...empty.typography, ...raw.typography },
    imagery: { ...empty.imagery, ...raw.imagery },
    touchpoints: {
      ...empty.touchpoints,
      ...raw.touchpoints,
      peakMoment: raw.touchpoints?.peakMoment ?? '',
      endMoment: raw.touchpoints?.endMoment ?? '',
    },
    snapshot: { ...empty.snapshot, ...raw.snapshot },
    rollout: {
      ...empty.rollout,
      ...raw.rollout,
      implementationIntention: raw.rollout?.implementationIntention ?? '',
    },
    collateral: {
      ...empty.collateral!,
      ...raw.collateral,
    },
    governance: {
      approvals: {
        strategy: raw.governance?.approvals?.strategy ?? { status: 'draft' },
        voice: raw.governance?.approvals?.voice ?? { status: 'draft' },
        logo: raw.governance?.approvals?.logo ?? { status: 'draft' },
        visualSystem: raw.governance?.approvals?.visualSystem ?? { status: 'draft' },
      },
      milestones: raw.governance?.milestones ?? [],
      auditLog: raw.governance?.auditLog ?? [],
    },
  };
}


