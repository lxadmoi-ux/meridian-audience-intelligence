import React, { useEffect } from 'react';

interface GoogleFontSyncProps {
  fonts: string[];
}

const SYSTEM_BASE = new Set(['Plus Jakarta Sans', 'DM Sans', 'JetBrains Mono']);

export const GoogleFontSync: React.FC<GoogleFontSyncProps> = ({ fonts }) => {
  useEffect(() => {
    const unique = Array.from(
      new Set(fonts.map((f) => f.trim()).filter((f) => f.length > 0 && !SYSTEM_BASE.has(f)))
    );
    if (unique.length === 0) return;

    const id = 'forma-dynamic-google-fonts';
    const families = unique
      .map((f) => `family=${encodeURIComponent(f)}:wght@400;500;600;700;800`)
      .join('&');
    const href = `https://fonts.googleapis.com/css2?${families}&display=swap`;

    let link = document.getElementById(id) as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.id = id;
      link.rel = 'stylesheet';
      document.head.appendChild(link);
    }
    if (link.href !== href) {
      link.href = href;
    }
  }, [fonts]);

  return null;
};
