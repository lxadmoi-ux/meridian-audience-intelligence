import React from 'react';
import { THEME_PRESETS, useWhitelabel, type WhitelabelConfig } from '../utils/whitelabel';

interface BrandMarkProps {
  as?: 'button' | 'a' | 'div';
  href?: string;
  onClick?: () => void;
  size?: 'sm' | 'md';
  brandingOverride?: WhitelabelConfig;
  className?: string;
}

function safeBrandLogoUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const u = new URL(trimmed);
    return u.protocol === 'https:' || u.protocol === 'http:' ? trimmed : null;
  } catch {
    return null;
  }
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return `rgba(180, 83, 9, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export const BrandMark: React.FC<BrandMarkProps> = ({
  as = 'div',
  href = '/',
  onClick,
  size = 'md',
  brandingOverride,
  className = '',
}) => {
  const { branding: contextBranding } = useWhitelabel();
  const cfg = brandingOverride || contextBranding;
  const preset = THEME_PRESETS[cfg.themePreset] || THEME_PRESETS['obsidian-gold'];

  const fromHex = cfg.brandGradientFrom || cfg.accentColor || preset.brandGradientFrom;
  const toHex = cfg.brandGradientTo || cfg.primaryColor || preset.brandGradientTo;
  const direction = cfg.brandGradientDirection || 'diagonal';
  const strength = Math.max(0, Math.min(100, cfg.brandShadowStrength ?? 65)) / 100;

  const angle =
    direction === 'horizontal' ? '90deg' : direction === 'diagonal' ? '125deg' : '135deg';

  const ambientBackdrop =
    direction === 'radial'
      ? `radial-gradient(ellipse at 32% 55%, ${hexToRgba(fromHex, 0.38 * strength)}, ${hexToRgba(toHex, 0.24 * strength)} 55%, transparent 82%)`
      : `linear-gradient(${angle}, ${hexToRgba(fromHex, 0.34 * strength)} 0%, ${hexToRgba(toHex, 0.26 * strength)} 60%, transparent 100%)`;

  const logoSrc = safeBrandLogoUrl(cfg.logoUrl);

  const inner = (
    <span className="relative inline-flex items-center gap-2.5 px-3 py-1.5 select-none">
      {/* Feathered theme-adjustable color gradient shadow aura — zero card or border */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-3 -inset-y-1.5 rounded-full blur-md transition-all duration-300"
        style={{
          background: ambientBackdrop,
          boxShadow: `0 10px 28px -6px ${hexToRgba(fromHex, 0.42 * strength)}, 0 4px 16px -4px ${hexToRgba(toHex, 0.32 * strength)}`,
        }}
      />
      {/* Crisp subtle gradient sweep beneath wordmark */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-1 bottom-0.5 h-[2px] rounded-full opacity-80 transition-all duration-300"
        style={{
          background: `linear-gradient(90deg, ${fromHex}, ${toHex}, transparent)`,
          opacity: Math.max(0.15, strength * 0.85),
        }}
      />
      {logoSrc && (
        <img
          src={logoSrc}
          alt={cfg.brandName}
          referrerPolicy="no-referrer"
          className={`relative z-10 w-auto object-contain ${size === 'sm' ? 'h-5' : 'h-6'}`}
          style={{
            filter: `drop-shadow(0 4px 12px ${hexToRgba(fromHex, 0.45 * strength)})`,
          }}
        />
      )}
      <span
        className={`relative z-10 font-bold tracking-tight whitespace-nowrap shrink-0 text-stone-900 dark:text-stone-50 ${
          size === 'sm' ? 'text-base sm:text-lg' : 'text-lg sm:text-xl'
        }`}
        style={{
          fontFamily: 'var(--font-display)',
          textShadow: `0 4px 18px ${hexToRgba(fromHex, 0.36 * strength)}, 0 1px 10px ${hexToRgba(toHex, 0.24 * strength)}`,
        }}
      >
        {cfg.brandName}
      </span>
    </span>
  );

  if (as === 'button') {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`relative inline-flex items-center whitespace-nowrap shrink-0 cursor-pointer transition-transform hover:scale-[1.015] btn-press focus-visible:rounded-lg ${className}`}
      >
        {inner}
      </button>
    );
  }

  if (as === 'a') {
    return (
      <a
        href={href}
        className={`relative inline-flex items-center whitespace-nowrap shrink-0 transition-transform hover:scale-[1.015] focus-visible:rounded-lg ${className}`}
      >
        {inner}
      </a>
    );
  }

  return (
    <div className={`relative inline-flex items-center whitespace-nowrap shrink-0 ${className}`}>
      {inner}
    </div>
  );
};
