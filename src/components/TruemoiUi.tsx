import React from 'react';
import {
  TRUEMOI_BRAND_GREEN,
  TRUEMOI_BRAND_TILE,
  TRUEMOI_ICON_PATHS,
  TRUEMOI_ICON_VIEWBOX,
  getContinueWithTruemoiButtonLabel,
  getContinueWithTruemoiButtonStyles,
  type TruemoiButtonSize,
  type TruemoiButtonTheme,
  type TruemoiButtonVariant,
  type TruemoiIconVariant,
} from '@truemoi/sdk/ui';

interface TruemoiIconProps {
  size?: number;
  variant?: TruemoiIconVariant;
  color?: string;
  tileColor?: string;
  strokeWidth?: number;
  label?: string;
  className?: string;
}

/**
 * Renders the official Truemoi fingerprint-T mark using exact path geometry
 * exported by `@truemoi/sdk/ui`.
 */
export function TruemoiIcon({
  size = 24,
  variant = 'tile',
  color = TRUEMOI_BRAND_GREEN,
  tileColor = TRUEMOI_BRAND_TILE,
  strokeWidth = 1.8,
  label,
  className,
}: TruemoiIconProps) {
  const tiled = variant === 'tile';
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={TRUEMOI_ICON_VIEWBOX}
      width={size}
      height={size}
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      className={className}
      role={label ? 'img' : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
      style={{ flexShrink: 0, display: 'block' }}
    >
      {tiled && (
        <>
          <rect x="0" y="0" width="64" height="64" rx="14" fill={tileColor} />
          <rect
            x="0.75"
            y="0.75"
            width="62.5"
            height="62.5"
            rx="13.25"
            fill="none"
            stroke={color}
            strokeOpacity={0.22}
            strokeWidth={1.5}
          />
        </>
      )}
      {TRUEMOI_ICON_PATHS.map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}

interface TruemoiButtonProps {
  variant?: TruemoiButtonVariant;
  theme?: TruemoiButtonTheme;
  size?: TruemoiButtonSize;
  label?: string;
  loadingLabel?: string;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  borderRadius?: number | string;
  className?: string;
  onClick?: () => void;
}

const ICON_SIZE_BY_BUTTON: Record<TruemoiButtonSize, number> = {
  sm: 20,
  md: 24,
  lg: 28,
};

/**
 * React wrapper around the official `@truemoi/sdk/ui` "Continue with Truemoi" button.
 */
export function TruemoiButton({
  variant = 'continue',
  theme = 'dark',
  size = 'md',
  label,
  loadingLabel = 'Connecting…',
  loading = false,
  disabled = false,
  fullWidth = false,
  borderRadius = 10,
  className,
  onClick,
}: TruemoiButtonProps) {
  const sdkStyles = getContinueWithTruemoiButtonStyles({
    theme,
    size,
    fullWidth,
    disabled,
    loading,
    borderRadius,
  });
  const text = loading ? loadingLabel : getContinueWithTruemoiButtonLabel({ variant, label });
  const iconVariant: TruemoiIconVariant =
    theme === 'light' || theme === 'outline' ? 'tile' : 'plain';
  const iconColor = theme === 'brand' ? '#FFFFFF' : TRUEMOI_BRAND_GREEN;

  return (
    <button
      type="button"
      data-truemoi-button="true"
      data-truemoi-theme={theme}
      data-truemoi-size={size}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      onClick={onClick}
      className={className}
      style={{
        ...(sdkStyles as React.CSSProperties),
        fontFamily: 'inherit',
      }}
    >
      <TruemoiIcon
        size={ICON_SIZE_BY_BUTTON[size]}
        variant={iconVariant}
        color={iconColor}
      />
      <span>{text}</span>
    </button>
  );
}
