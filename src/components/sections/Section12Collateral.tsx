import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, Mail, CreditCard, Share2, ArrowRight } from 'lucide-react';
import type { BrandCompany, CollateralContact } from '../../types/brand';
import { isLightColor, normalizeHex } from '../../utils/color';
import {
  downloadSvgAsPng,
  downloadTextFile,
  generateLogoSvgString,
  getSymbolInnerPaths,
} from '../../utils/logoSvg';

interface Props {
  brand: BrandCompany;
  onChange: (updated: BrandCompany) => void;
  onNextSection: () => void;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export const Section12Collateral: React.FC<Props> = ({
  brand,
  onChange,
  onNextSection,
}) => {
  const [cardTheme, setCardTheme] = useState<'light-front' | 'dark-front'>('light-front');
  const [copiedSig, setCopiedSig] = useState(false);

  const contact: CollateralContact = brand.collateral || {
    personName: '',
    roleTitle: '',
    email: '',
    phone: '',
    website: '',
    address: '',
  };

  const updateContact = (patch: Partial<CollateralContact>) => {
    onChange({
      ...brand,
      collateral: { ...contact, ...patch },
    });
  };

  const slug = brand.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'brand';
  const tagline = brand.voice.taglineIdeas[brand.voice.selectedTaglineIndex] || '';
  const primary = normalizeHex(brand.color.palette.primary.hex);
  const secondary = normalizeHex(brand.color.palette.secondary.hex);
  const accent = normalizeHex(brand.color.palette.accent.hex);
  const lightNeutral = normalizeHex(brand.color.palette.lightNeutral.hex);
  const darkNeutral = normalizeHex(brand.color.palette.darkNeutral.hex);
  const headingFont = brand.typography.headingFont || 'Plus Jakarta Sans';
  const bodyFont = brand.typography.bodyFont || 'DM Sans';
  const displayName = contact.personName.trim() || brand.touchpoints.brandOwner || 'Team Member';
  const displayRole = contact.roleTitle.trim() || 'Brand & Operations';
  const displayEmail = contact.email.trim() || `hello@${slug}.com`;
  const displayWebsite = contact.website.trim() || `https://${slug}.com`;

  // 1. Email Signature HTML
  const emailSignatureHtml = useMemo(() => {
    const cleanWeb = displayWebsite.replace(/^https?:\/\//, '');
    return `<table cellpadding="0" cellspacing="0" border="0" style="font-family:'${bodyFont}',Arial,sans-serif;color:${darkNeutral};line-height:1.45;border-collapse:collapse;">
  <tr>
    <td style="padding-right:16px;border-right:3px solid ${accent};vertical-align:top;">
      <div style="font-family:'${headingFont}',Arial,sans-serif;font-size:16px;font-weight:700;color:${primary};margin:0;">${escapeXml(brand.name)}</div>
      ${
        tagline
          ? `<div style="font-size:11px;color:${secondary};margin-top:3px;max-width:170px;">${escapeXml(tagline)}</div>`
          : ''
      }
    </td>
    <td style="padding-left:16px;vertical-align:top;">
      <div style="font-family:'${headingFont}',Arial,sans-serif;font-size:14px;font-weight:700;color:${darkNeutral};">${escapeXml(displayName)}</div>
      <div style="font-size:12px;color:${secondary};margin-bottom:6px;">${escapeXml(displayRole)}</div>
      <div style="font-size:12px;color:${darkNeutral};">
        <a href="mailto:${escapeXml(displayEmail)}" style="color:${primary};text-decoration:none;font-weight:600;">${escapeXml(displayEmail)}</a>${
      contact.phone.trim() ? ` &nbsp;·&nbsp; <span>${escapeXml(contact.phone.trim())}</span>` : ''
    }
      </div>
      <div style="font-size:12px;margin-top:2px;">
        <a href="${escapeXml(displayWebsite)}" style="color:${accent};text-decoration:none;font-weight:600;">${escapeXml(cleanWeb)}</a>${
      contact.address.trim()
        ? ` &nbsp;·&nbsp; <span style="color:${secondary};">${escapeXml(contact.address.trim())}</span>`
        : ''
    }
      </div>
    </td>
  </tr>
</table>`;
  }, [
    accent,
    bodyFont,
    brand.name,
    contact.address,
    contact.phone,
    darkNeutral,
    displayEmail,
    displayName,
    displayRole,
    displayWebsite,
    headingFont,
    primary,
    secondary,
    tagline,
  ]);

  // 2. Business Card Front & Back SVGs (350 x 200 standard 3.5:2 ratio)
  const cardFrontSvg = useMemo(() => {
    const isLight = cardTheme === 'light-front';
    const bg = isLight ? lightNeutral : darkNeutral;
    const fg = isLight ? darkNeutral : '#FFFFFF';
    const symFg = isLight ? primary : '#FFFFFF';
    const subFg = isLight ? secondary : '#CBD5E1';
    const inner = getSymbolInnerPaths(
      brand.logo.studio.symbolId,
      symFg,
      accent,
      brand.logo.studio.strokeWidth
    );

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 350 200" width="700" height="400" role="img" aria-label="${escapeXml(brand.name)} business card front">
  <rect width="350" height="200" fill="${bg}" />
  <rect x="0" y="192" width="350" height="8" fill="${accent}" />
  <g transform="translate(143, 44)">
    ${inner}
  </g>
  <text x="175" y="132" text-anchor="middle" font-family="${escapeXml(headingFont)}, sans-serif" font-size="18" font-weight="700" letter-spacing="${brand.logo.studio.letterSpacing}" fill="${fg}">${escapeXml(brand.logo.studio.customText || brand.name)}</text>
  ${
    tagline
      ? `<text x="175" y="152" text-anchor="middle" font-family="${escapeXml(bodyFont)}, sans-serif" font-size="9.5" fill="${subFg}">${escapeXml(tagline.slice(0, 46))}</text>`
      : ''
  }
</svg>`;
  }, [
    accent,
    bodyFont,
    brand.logo.studio.customText,
    brand.logo.studio.letterSpacing,
    brand.logo.studio.strokeWidth,
    brand.logo.studio.symbolId,
    brand.name,
    cardTheme,
    darkNeutral,
    headingFont,
    lightNeutral,
    primary,
    secondary,
    tagline,
  ]);

  const cardBackSvg = useMemo(() => {
    const isBackDark = cardTheme === 'light-front';
    const bg = isBackDark ? darkNeutral : lightNeutral;
    const fg = isBackDark ? '#FFFFFF' : darkNeutral;
    const muted = isBackDark ? '#94A3B8' : secondary;
    const cleanWeb = displayWebsite.replace(/^https?:\/\//, '');
    const inner = getSymbolInnerPaths(
      brand.logo.studio.symbolId,
      isBackDark ? '#FFFFFF' : primary,
      accent,
      brand.logo.studio.strokeWidth
    );

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 350 200" width="700" height="400" role="img" aria-label="${escapeXml(brand.name)} business card back">
  <rect width="350" height="200" fill="${bg}" />
  <rect x="28" y="28" width="28" height="3" rx="1.5" fill="${accent}" />
  <g transform="translate(290, 22) scale(0.5)">
    ${inner}
  </g>
  <text x="28" y="64" font-family="${escapeXml(headingFont)}, sans-serif" font-size="16" font-weight="700" fill="${fg}">${escapeXml(displayName)}</text>
  <text x="28" y="81" font-family="${escapeXml(bodyFont)}, sans-serif" font-size="10" fill="${muted}">${escapeXml(displayRole)}</text>
  <line x1="28" y1="100" x2="322" y2="100" stroke="${muted}" stroke-opacity="0.25" stroke-width="1" />
  <text x="28" y="124" font-family="${escapeXml(bodyFont)}, sans-serif" font-size="10" fill="${fg}">${escapeXml(displayEmail)}</text>
  ${
    contact.phone.trim()
      ? `<text x="28" y="141" font-family="${escapeXml(bodyFont)}, sans-serif" font-size="10" fill="${muted}">${escapeXml(contact.phone.trim())}</text>`
      : ''
  }
  <text x="28" y="158" font-family="${escapeXml(bodyFont)}, sans-serif" font-size="10" fill="${accent}">${escapeXml(cleanWeb)}</text>
  ${
    contact.address.trim()
      ? `<text x="28" y="175" font-family="${escapeXml(bodyFont)}, sans-serif" font-size="9" fill="${muted}">${escapeXml(contact.address.trim().slice(0, 52))}</text>`
      : ''
  }
</svg>`;
  }, [
    accent,
    bodyFont,
    brand.logo.studio.strokeWidth,
    brand.logo.studio.symbolId,
    brand.name,
    cardTheme,
    contact.address,
    contact.phone,
    darkNeutral,
    displayEmail,
    displayName,
    displayRole,
    displayWebsite,
    headingFont,
    lightNeutral,
    primary,
    secondary,
  ]);

  // 3. Social Banner SVG (1500 x 500 scaled preview 750 x 250)
  const socialBannerSvg = useMemo(() => {
    const bg = primary;
    const fg = isLightColor(bg) ? darkNeutral : '#FFFFFF';
    const sub = isLightColor(bg) ? secondary : '#CBD5E1';
    const inner = getSymbolInnerPaths(
      brand.logo.studio.symbolId,
      fg,
      accent,
      brand.logo.studio.strokeWidth
    );
    const headline = tagline || brand.foundation.purpose || brand.name;

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1500 500" width="1500" height="500" role="img" aria-label="${escapeXml(brand.name)} social banner">
  <rect width="1500" height="500" fill="${bg}" />
  <rect x="0" y="486" width="1500" height="14" fill="${accent}" />
  <g transform="translate(110, 140) scale(1.4)">
    ${inner}
  </g>
  <text x="240" y="205" font-family="${escapeXml(headingFont)}, sans-serif" font-size="56" font-weight="700" letter-spacing="${brand.logo.studio.letterSpacing}" fill="${fg}">${escapeXml(brand.name)}</text>
  <text x="240" y="268" font-family="${escapeXml(bodyFont)}, sans-serif" font-size="26" fill="${sub}">${escapeXml(headline.slice(0, 74))}</text>
  <text x="240" y="340" font-family="${escapeXml(bodyFont)}, sans-serif" font-size="18" fill="${accent}">${escapeXml(displayWebsite.replace(/^https?:\/\//, ''))}</text>
</svg>`;
  }, [
    accent,
    bodyFont,
    brand.foundation.purpose,
    brand.logo.studio.letterSpacing,
    brand.logo.studio.strokeWidth,
    brand.logo.studio.symbolId,
    brand.name,
    darkNeutral,
    displayWebsite,
    headingFont,
    primary,
    secondary,
    tagline,
  ]);

  const avatarSvg = useMemo(() => generateLogoSvgString(brand, 'icon'), [brand]);

  const handleCopySig = async () => {
    try {
      await navigator.clipboard.writeText(emailSignatureHtml);
      setCopiedSig(true);
      setTimeout(() => setCopiedSig(false), 1800);
    } catch {
      downloadTextFile(`${slug}-email-signature.html`, emailSignatureHtml, 'text/html');
    }
  };

  return (
    <div className="space-y-8">
      {/* Shared Contact Metadata Bar */}
      <section className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-7 space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-900">Contact &amp; presence details</h2>
          <p className="text-xs text-slate-500">
            Fill once — your email signature, business cards, and social kit update live.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Full name</label>
            <input
              type="text"
              value={contact.personName}
              onChange={(e) => updateContact({ personName: e.target.value })}
              placeholder="e.g. Maya Lin"
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-emerald-600"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Role / title</label>
            <input
              type="text"
              value={contact.roleTitle}
              onChange={(e) => updateContact({ roleTitle: e.target.value })}
              placeholder="e.g. Founder & Creative Director"
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-emerald-600"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Email</label>
            <input
              type="email"
              value={contact.email}
              onChange={(e) => updateContact({ email: e.target.value })}
              placeholder={`hello@${slug}.com`}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-emerald-600"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Phone</label>
            <input
              type="text"
              value={contact.phone}
              onChange={(e) => updateContact({ phone: e.target.value })}
              placeholder="+1 (555) 010-2400"
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-emerald-600"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Website</label>
            <input
              type="text"
              value={contact.website}
              onChange={(e) => updateContact({ website: e.target.value })}
              placeholder={`https://${slug}.com`}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-emerald-600"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Studio / office address</label>
            <input
              type="text"
              value={contact.address}
              onChange={(e) => updateContact({ address: e.target.value })}
              placeholder="City, State or Street Address"
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-emerald-600"
            />
          </div>
        </div>
      </section>

      {/* Asset 1: HTML Email Signature */}
      <section className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4 text-emerald-700" />
            <h3 className="text-base font-semibold text-slate-900">HTML email signature</h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopySig}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer min-h-[38px]"
            >
              {copiedSig ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedSig ? 'HTML copied' : 'Copy HTML'}
            </button>
            <button
              type="button"
              onClick={() =>
                downloadTextFile(`${slug}-email-signature.html`, emailSignatureHtml, 'text/html')
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#111827] hover:bg-slate-800 rounded-xl cursor-pointer min-h-[38px]"
            >
              <Download className="w-3.5 h-3.5" />
              Download .html
            </button>
          </div>
        </div>

        <div className="bg-slate-50/70 border border-slate-200/80 rounded-xl p-4 sm:p-6 overflow-x-auto">
          <div className="bg-white border border-slate-200/80 rounded-xl p-5 min-w-[300px]">
            <div className="text-xs text-slate-400 pb-3 mb-4 border-b border-slate-100">
              Preview in email composer
            </div>
            <table
              cellPadding={0}
              cellSpacing={0}
              className="border-collapse"
              style={{ fontFamily: `'${bodyFont}', sans-serif`, color: darkNeutral }}
            >
              <tbody>
                <tr>
                  <td
                    className="pr-4 align-top"
                    style={{ borderRight: `3px solid ${accent}` }}
                  >
                    <div
                      className="text-base font-bold"
                      style={{ fontFamily: `'${headingFont}', sans-serif`, color: primary }}
                    >
                      {brand.name}
                    </div>
                    {tagline && (
                      <div className="text-[11px] mt-1 max-w-[170px]" style={{ color: secondary }}>
                        {tagline}
                      </div>
                    )}
                  </td>
                  <td className="pl-4 align-top">
                    <div
                      className="text-sm font-bold"
                      style={{ fontFamily: `'${headingFont}', sans-serif` }}
                    >
                      {displayName}
                    </div>
                    <div className="text-xs mb-1.5" style={{ color: secondary }}>
                      {displayRole}
                    </div>
                    <div className="text-xs">
                      <span className="font-semibold" style={{ color: primary }}>
                        {displayEmail}
                      </span>
                      {contact.phone.trim() && <span> · {contact.phone.trim()}</span>}
                    </div>
                    <div className="text-xs mt-0.5">
                      <span className="font-semibold" style={{ color: accent }}>
                        {displayWebsite.replace(/^https?:\/\//, '')}
                      </span>
                      {contact.address.trim() && (
                        <span style={{ color: secondary }}> · {contact.address.trim()}</span>
                      )}
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Asset 2: Printable Business Cards (Front + Back) */}
      <section className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-7 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-emerald-700" />
            <h3 className="text-base font-semibold text-slate-900">
              Business cards (3.5&quot; × 2&quot;)
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setCardTheme('light-front')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  cardTheme === 'light-front'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                Light front
              </button>
              <button
                type="button"
                onClick={() => setCardTheme('dark-front')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  cardTheme === 'dark-front'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                Dark front
              </button>
            </div>
            <button
              type="button"
              onClick={() => downloadTextFile(`${slug}-card-front.svg`, cardFrontSvg, 'image/svg+xml')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl cursor-pointer min-h-[38px]"
            >
              <Download className="w-3.5 h-3.5" />
              Front SVG
            </button>
            <button
              type="button"
              onClick={() => downloadTextFile(`${slug}-card-back.svg`, cardBackSvg, 'image/svg+xml')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl cursor-pointer min-h-[38px]"
            >
              <Download className="w-3.5 h-3.5" />
              Back SVG
            </button>
            <button
              type="button"
              onClick={() => downloadSvgAsPng(`${slug}-card-front.png`, cardFrontSvg, 2)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#111827] hover:bg-slate-800 rounded-xl cursor-pointer min-h-[38px]"
            >
              <Download className="w-3.5 h-3.5" />
              Front PNG
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-500">Front</span>
            <div
              className="rounded-xl overflow-hidden border border-slate-200/80 aspect-[350/200] [&>svg]:w-full [&>svg]:h-auto"
              dangerouslySetInnerHTML={{ __html: cardFrontSvg }}
            />
          </div>
          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-500">Back</span>
            <div
              className="rounded-xl overflow-hidden border border-slate-200/80 aspect-[350/200] [&>svg]:w-full [&>svg]:h-auto"
              dangerouslySetInnerHTML={{ __html: cardBackSvg }}
            />
          </div>
        </div>
      </section>

      {/* Asset 3: Social Banner & Avatar */}
      <section className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-7 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Share2 className="w-4 h-4 text-emerald-700" />
            <h3 className="text-base font-semibold text-slate-900">
              Social cover banner &amp; profile avatar
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadTextFile(`${slug}-social-banner.svg`, socialBannerSvg, 'image/svg+xml')
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl cursor-pointer min-h-[38px]"
            >
              <Download className="w-3.5 h-3.5" />
              Banner SVG
            </button>
            <button
              type="button"
              onClick={() => downloadSvgAsPng(`${slug}-social-banner.png`, socialBannerSvg, 1)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl cursor-pointer min-h-[38px]"
            >
              <Download className="w-3.5 h-3.5" />
              Banner PNG
            </button>
            <button
              type="button"
              onClick={() => downloadSvgAsPng(`${slug}-social-avatar.png`, avatarSvg, 3)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#111827] hover:bg-slate-800 rounded-xl cursor-pointer min-h-[38px]"
            >
              <Download className="w-3.5 h-3.5" />
              Avatar PNG
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-9 space-y-1.5">
            <span className="text-xs font-medium text-slate-500">Cover header (1500 × 500)</span>
            <div
              className="rounded-xl overflow-hidden border border-slate-200/80 [&>svg]:w-full [&>svg]:h-auto"
              dangerouslySetInnerHTML={{ __html: socialBannerSvg }}
            />
          </div>
          <div className="lg:col-span-3 space-y-1.5">
            <span className="text-xs font-medium text-slate-500">Profile avatar</span>
            <div
              className="w-28 h-28 sm:w-32 sm:h-32 mx-auto rounded-2xl border border-slate-200/80 p-4 flex items-center justify-center [&>svg]:w-full [&>svg]:h-full"
              style={{ backgroundColor: lightNeutral }}
              dangerouslySetInnerHTML={{ __html: avatarSvg }}
            />
          </div>
        </div>
      </section>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={onNextSection}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-[#059669] hover:bg-[#047857] rounded-xl transition-colors cursor-pointer min-h-[44px]"
        >
          Continue to 13. AI brand advisor
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
