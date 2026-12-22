import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../utils/usePWAInstall';
import { useWhitelabel } from '../utils/whitelabel';

interface PWAInstallButtonProps {
  variant?: 'header' | 'inline';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { branding } = useWhitelabel();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;
  if (!isInstallable && !isIOS) return null;

  const baseCls =
    variant === 'header'
      ? 'h-9 px-3 rounded-md border border-stone-300 dark:border-stone-700 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors btn-press'
      : 'h-10 px-4 rounded-md border border-stone-300 dark:border-stone-700 text-xs sm:text-sm font-medium inline-flex items-center gap-2 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors btn-press';

  if (isInstallable) {
    return (
      <button type="button" onClick={install} className={baseCls}>
        <Download className="w-3.5 h-3.5" />
        <span>Install App</span>
      </button>
    );
  }

  return (
    <>
      <button type="button" onClick={() => setShowIOSGuide(true)} className={baseCls}>
        <Download className="w-3.5 h-3.5" />
        <span>Add App</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4 animate-fade-in"
          onClick={() => setShowIOSGuide(false)}
          role="dialog"
          aria-modal="true"
          aria-label={`Install ${branding.brandName}`}
        >
          <div
            className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-xl bg-white dark:bg-[#111216] border border-stone-200 dark:border-stone-800 p-6 space-y-4 shadow-2xl animate-sheet-up pb-8 sm:pb-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-editorial text-xl font-medium">Install {branding.brandName}</h3>
                <p className="text-xs text-stone-500 mt-0.5">Add to your iPhone or iPad home screen</p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="p-1.5 rounded-md text-stone-400 hover:text-stone-900 dark:hover:text-white"
                aria-label="Close install guide"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="space-y-3 text-sm text-stone-700 dark:text-stone-300">
              <li className="flex items-start gap-2.5">
                <span className="font-mono text-xs pt-0.5" style={{ color: branding.accentColor }}>01.</span>
                <span>Tap the <Share className="inline w-3.5 h-3.5 mx-0.5 align-text-bottom" /> <strong>Share</strong> icon in Safari.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-mono text-xs pt-0.5" style={{ color: branding.accentColor }}>02.</span>
                <span>Scroll down and select <strong>Add to Home Screen</strong>.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-mono text-xs pt-0.5" style={{ color: branding.accentColor }}>03.</span>
                <span>Tap <strong>Add</strong> for instant full-screen access.</span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full h-11 rounded-md text-white text-sm font-medium btn-press"
              style={{ backgroundColor: branding.primaryColor }}
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
