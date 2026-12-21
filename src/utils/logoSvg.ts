import { BrandCompany, LogoSymbolId } from '../types/brand';
import { isLightColor, normalizeHex } from './color';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function getSymbolInnerPaths(
  symbolId: LogoSymbolId,
  fg: string,
  accent: string,
  strokeWidth: number
): string {
  const sw = strokeWidth.toFixed(1);
  switch (symbolId) {
    case 'prism':
      return `
        <polygon points="32,8 56,50 8,50" fill="none" stroke="${fg}" stroke-width="${sw}" stroke-linejoin="round" />
        <polygon points="32,19 44,42 20,42" fill="${accent}" />
      `;
    case 'orbit':
      return `
        <circle cx="32" cy="32" r="20" fill="none" stroke="${fg}" stroke-width="${sw}" />
        <ellipse cx="32" cy="32" rx="24" ry="9" transform="rotate(-28 32 32)" fill="none" stroke="${accent}" stroke-width="${sw}" />
        <circle cx="32" cy="32" r="5" fill="${fg}" />
      `;
    case 'apex':
      return `
        <path d="M10 50 L28 14 L38 34 L45 22 L54 50 Z" fill="none" stroke="${fg}" stroke-width="${sw}" stroke-linejoin="round" />
        <circle cx="45" cy="14" r="4" fill="${accent}" />
      `;
    case 'hexa':
      return `
        <polygon points="32,7 53,19 53,45 32,57 11,45 11,19" fill="none" stroke="${fg}" stroke-width="${sw}" stroke-linejoin="round" />
        <polygon points="32,19 43,25.5 43,38.5 32,45 21,38.5 21,25.5" fill="${accent}" />
      `;
    case 'leaf':
      return `
        <path d="M14 48 C14 24, 30 12, 52 12 C52 34, 40 50, 14 48 Z" fill="none" stroke="${fg}" stroke-width="${sw}" stroke-linejoin="round" />
        <path d="M14 48 C26 36, 36 26, 48 16" fill="none" stroke="${accent}" stroke-width="${sw}" stroke-linecap="round" />
      `;
    case 'pillar':
      return `
        <rect x="13" y="14" width="10" height="36" rx="2" fill="${fg}" />
        <rect x="27" y="22" width="10" height="28" rx="2" fill="${accent}" />
        <rect x="41" y="10" width="10" height="40" rx="2" fill="${fg}" />
      `;
    case 'wave':
      return `
        <path d="M8 26 Q20 12 32 26 T56 26" fill="none" stroke="${fg}" stroke-width="${sw}" stroke-linecap="round" />
        <path d="M8 38 Q20 24 32 38 T56 38" fill="none" stroke="${accent}" stroke-width="${sw}" stroke-linecap="round" />
      `;
    case 'spark':
      return `
        <path d="M32 8 L37 27 L56 32 L37 37 L32 56 L27 37 L8 32 L27 27 Z" fill="${accent}" stroke="${fg}" stroke-width="${sw}" stroke-linejoin="round" />
      `;
    case 'shield':
      return `
        <path d="M14 14 H50 V31 C50 43 32 54 32 54 C32 54 14 43 14 31 Z" fill="none" stroke="${fg}" stroke-width="${sw}" stroke-linejoin="round" />
        <path d="M24 31 L30 37 L41 25" fill="none" stroke="${accent}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" />
      `;
    case 'meridian':
      return `
        <circle cx="32" cy="32" r="21" fill="none" stroke="${fg}" stroke-width="${sw}" />
        <line x1="11" y1="32" x2="53" y2="32" stroke="${fg}" stroke-width="${sw}" />
        <ellipse cx="32" cy="32" rx="10" ry="21" fill="none" stroke="${accent}" stroke-width="${sw}" />
      `;
    case 'frame':
      return `
        <rect x="12" y="12" width="40" height="40" rx="6" fill="none" stroke="${fg}" stroke-width="${sw}" />
        <rect x="22" y="22" width="20" height="20" rx="3" fill="${accent}" />
      `;
    case 'companion':
      return `
        <circle cx="32" cy="32" r="21" fill="${accent}" />
        <circle cx="24" cy="27" r="3" fill="${fg}" />
        <circle cx="40" cy="27" r="3" fill="${fg}" />
        <path d="M22 38 Q32 46 42 38" fill="none" stroke="${fg}" stroke-width="${sw}" stroke-linecap="round" />
      `;
  }
}

export type LogoExportVariant = 'color' | 'dark' | 'light' | 'icon';

export function generateLogoSvgString(
  brand: BrandCompany,
  variant: LogoExportVariant = 'color'
): string {
  const studio = brand.logo.studio;
  const brandName = (studio.customText || brand.name || 'Brand').trim();
  const initials = (
    studio.initials ||
    brandName
      .split(/\s+/)
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
  ).toUpperCase();
  const tagline = brand.voice.taglineIdeas[brand.voice.selectedTaglineIndex] || '';

  const primary = normalizeHex(brand.color.palette.primary.hex);
  const accent = normalizeHex(brand.color.palette.accent.hex);
  const lightNeutral = normalizeHex(brand.color.palette.lightNeutral.hex);
  const darkNeutral = normalizeHex(brand.color.palette.darkNeutral.hex);

  let bg = 'transparent';
  let fg = darkNeutral;
  let accentFill = accent;
  let badgeBg = primary;
  let badgeFg = isLightColor(primary) ? darkNeutral : '#FFFFFF';

  if (variant === 'dark') {
    bg = darkNeutral;
    fg = '#FFFFFF';
    accentFill = accent;
    badgeBg = accent;
    badgeFg = isLightColor(accent) ? darkNeutral : '#FFFFFF';
  } else if (variant === 'light') {
    bg = lightNeutral;
    fg = darkNeutral;
    accentFill = primary;
    badgeBg = darkNeutral;
    badgeFg = '#FFFFFF';
  }

  const fontFamily = `${brand.typography.headingFont || 'Plus Jakarta Sans'}, system-ui, sans-serif`;
  const r = Math.min(24, Math.max(0, studio.cornerRadius));
  const ls = studio.letterSpacing;
  const fw = studio.fontWeight;
  const type = variant === 'icon' ? 'symbol' : studio.primaryType;

  // Icon-only or Symbol / Mascot
  if (type === 'symbol' || type === 'mascot') {
    const inner = getSymbolInnerPaths(
      type === 'mascot' ? 'companion' : studio.symbolId,
      variant === 'dark' ? '#FFFFFF' : primary,
      accentFill,
      studio.strokeWidth
    );
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="240" height="240" role="img" aria-label="${escapeXml(brandName)} logo">
  ${bg !== 'transparent' ? `<rect width="120" height="120" rx="${r}" fill="${bg}" />` : ''}
  <g transform="translate(28, 28)">
    ${inner}
  </g>
</svg>`;
  }

  // Lettermark
  if (type === 'lettermark') {
    const isCircle = studio.badgeShape === 'circle';
    const rx = isCircle ? 48 : r;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" width="240" height="240" role="img" aria-label="${escapeXml(brandName)} lettermark">
  ${bg !== 'transparent' ? `<rect width="160" height="160" rx="${r}" fill="${bg}" />` : ''}
  <rect x="32" y="32" width="96" height="96" rx="${rx}" fill="${badgeBg}" />
  <text x="80" y="94" text-anchor="middle" font-family="${escapeXml(fontFamily)}" font-size="42" font-weight="${fw}" letter-spacing="${ls}" fill="${badgeFg}">${escapeXml(initials)}</text>
</svg>`;
  }

  // Emblem
  if (type === 'emblem') {
    const strokeCol = variant === 'dark' ? '#FFFFFF' : primary;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="280" height="280" role="img" aria-label="${escapeXml(brandName)} emblem">
  ${bg !== 'transparent' ? `<rect width="200" height="200" rx="${r}" fill="${bg}" />` : ''}
  <circle cx="100" cy="100" r="82" fill="none" stroke="${strokeCol}" stroke-width="${(studio.strokeWidth * 1.4).toFixed(1)}" />
  <circle cx="100" cy="100" r="72" fill="none" stroke="${accentFill}" stroke-width="1.5" stroke-dasharray="4 3" />
  <g transform="translate(68, 42)">
    ${getSymbolInnerPaths(studio.symbolId, strokeCol, accentFill, studio.strokeWidth)}
  </g>
  <text x="100" y="130" text-anchor="middle" font-family="${escapeXml(fontFamily)}" font-size="22" font-weight="${fw}" letter-spacing="${ls + 1}" fill="${fg}">${escapeXml(brandName.toUpperCase().slice(0, 16))}</text>
  ${
    tagline && studio.showTaglineInLockup
      ? `<text x="100" y="150" text-anchor="middle" font-family="${escapeXml(fontFamily)}" font-size="9" font-weight="500" letter-spacing="1.5" fill="${accentFill}">${escapeXml(tagline.slice(0, 24))}</text>`
      : ''
  }
</svg>`;
  }

  // Wordmark
  if (type === 'wordmark') {
    const width = Math.max(260, brandName.length * 22 + 80);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 100" width="${width}" height="100" role="img" aria-label="${escapeXml(brandName)} wordmark">
  ${bg !== 'transparent' ? `<rect width="${width}" height="100" rx="${r}" fill="${bg}" />` : ''}
  <text x="${width / 2}" y="${tagline && studio.showTaglineInLockup ? 50 : 58}" text-anchor="middle" font-family="${escapeXml(fontFamily)}" font-size="34" font-weight="${fw}" letter-spacing="${ls}" fill="${fg}">${escapeXml(brandName)}</text>
  <rect x="${width / 2 - 18}" y="${tagline && studio.showTaglineInLockup ? 58 : 68}" width="36" height="3" rx="1.5" fill="${accentFill}" />
  ${
    tagline && studio.showTaglineInLockup
      ? `<text x="${width / 2}" y="78" text-anchor="middle" font-family="${escapeXml(fontFamily)}" font-size="11" font-weight="500" letter-spacing="0.5" fill="${fg}" opacity="0.72">${escapeXml(tagline.slice(0, 40))}</text>`
      : ''
  }
</svg>`;
  }

  // Combination (default)
  const symbolSvg = getSymbolInnerPaths(
    studio.symbolId,
    variant === 'dark' ? '#FFFFFF' : primary,
    accentFill,
    studio.strokeWidth
  );

  if (studio.layout === 'stacked') {
    const width = Math.max(260, brandName.length * 18 + 80);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 160" width="${width}" height="160" role="img" aria-label="${escapeXml(brandName)} stacked logo">
  ${bg !== 'transparent' ? `<rect width="${width}" height="160" rx="${r}" fill="${bg}" />` : ''}
  <g transform="translate(${width / 2 - 32}, 18)">
    ${symbolSvg}
  </g>
  <text x="${width / 2}" y="114" text-anchor="middle" font-family="${escapeXml(fontFamily)}" font-size="28" font-weight="${fw}" letter-spacing="${ls}" fill="${fg}">${escapeXml(brandName)}</text>
  ${
    tagline && studio.showTaglineInLockup
      ? `<text x="${width / 2}" y="136" text-anchor="middle" font-family="${escapeXml(fontFamily)}" font-size="11" font-weight="500" fill="${fg}" opacity="0.7">${escapeXml(tagline.slice(0, 40))}</text>`
      : ''
  }
</svg>`;
  }

  const width = Math.max(320, brandName.length * 19 + 140);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 100" width="${width}" height="100" role="img" aria-label="${escapeXml(brandName)} logo">
  ${bg !== 'transparent' ? `<rect width="${width}" height="100" rx="${r}" fill="${bg}" />` : ''}
  <g transform="translate(24, 18)">
    ${symbolSvg}
  </g>
  <text x="102" y="${tagline && studio.showTaglineInLockup ? 50 : 60}" font-family="${escapeXml(fontFamily)}" font-size="30" font-weight="${fw}" letter-spacing="${ls}" fill="${fg}">${escapeXml(brandName)}</text>
  ${
    tagline && studio.showTaglineInLockup
      ? `<text x="102" y="72" font-family="${escapeXml(fontFamily)}" font-size="11" font-weight="500" fill="${fg}" opacity="0.7">${escapeXml(tagline.slice(0, 42))}</text>`
      : ''
  }
</svg>`;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadSvgAsPng(filename: string, svgString: string, scale = 3): void {
  const img = new Image();
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  img.onload = () => {
    const w = (img.width || 320) * scale;
    const h = (img.height || 160) * scale;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob((blob) => {
        if (blob) {
          const pngUrl = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = pngUrl;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(pngUrl);
        }
      }, 'image/png');
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}
