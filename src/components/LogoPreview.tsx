import React, { useMemo } from 'react';
import type { BrandCompany } from '../types/brand';
import { generateLogoSvgString, type LogoExportVariant } from '../utils/logoSvg';

interface LogoPreviewProps {
  brand: BrandCompany;
  variant?: LogoExportVariant;
  className?: string;
}

export const LogoPreview: React.FC<LogoPreviewProps> = ({
  brand,
  variant = 'color',
  className = 'w-full h-full max-h-24',
}) => {
  const svgDataUri = useMemo(() => {
    const svg = generateLogoSvgString(brand, variant);
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }, [brand, variant]);

  return (
    <img
      src={svgDataUri}
      alt={`${brand.name} ${variant} logo preview`}
      className={`object-contain select-none ${className}`}
    />
  );
};
