import React, { useEffect, useState } from 'react';
import { Palette, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { apiRequest } from '../../utils/meridianApi';
import {
  DEFAULT_WHITELABEL,
  FONT_FAMILY_OPTIONS,
  THEME_PRESETS,
  formatDealValue,
  useWhitelabel,
  type WhitelabelConfig,
} from '../../utils/whitelabel';
import { BrandMark } from '../BrandMark';

interface WhitelabelStudioPanelProps {
  canWrite: boolean;
  onNotice: (msg: string) => void;
}

export const WhitelabelStudioPanel: React.FC<WhitelabelStudioPanelProps> = ({ canWrite, onNotice }) => {
  const { setBranding } = useWhitelabel();
  const [draft, setDraft] = useState<WhitelabelConfig>(DEFAULT_WHITELABEL);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [availableCampaigns, setAvailableCampaigns] = useState<
    { id: string; name: string; status: string; totalPrizeValueUsd: number; entryCount: number }[]
  >([]);

  useEffect(() => {
    Promise.all([
      apiRequest<{ whitelabel: WhitelabelConfig }>('/api/admin/whitelabel'),
      fetch('/api/public/campaigns').then((r) => r.json()).catch(() => ({ campaigns: [] })),
    ])
      .then(([res, cRes]) => {
        if (res.whitelabel) setDraft(res.whitelabel);
        if (Array.isArray(cRes?.campaigns)) setAvailableCampaigns(cRes.campaigns);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const togglePoolId = (field: 'featuredCampaignIds' | 'hotCampaignIds', id: string) => {
    setDraft((prev) => {
      const current = Array.isArray(prev[field]) ? prev[field] : [];
      const exists = current.includes(id);
      const next = exists ? current.filter((x) => x !== id) : [...current, id].slice(0, 12);
      return { ...prev, [field]: next };
    });
  };

  const applyPreset = (preset: WhitelabelConfig['themePreset']) => {
    const p = THEME_PRESETS[preset];
    setDraft((prev) => ({
      ...prev,
      themePreset: preset,
      primaryColor: p.primaryColor,
      accentColor: p.accentColor,
      brandGradientFrom: p.brandGradientFrom,
      brandGradientTo: p.brandGradientTo,
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{ whitelabel: WhitelabelConfig }>('/api/admin/whitelabel', {
        method: 'PUT',
        body: JSON.stringify(draft),
      });
      setDraft(res.whitelabel);
      setBranding(res.whitelabel);
      onNotice(`Whitelabel branding saved — "${res.whitelabel.brandName}" is now live across the platform.`);
    } catch (err) {
      onNotice((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    try {
      const res = await apiRequest<{ whitelabel: WhitelabelConfig }>('/api/admin/whitelabel/reset', {
        method: 'POST',
      });
      setDraft(res.whitelabel);
      setBranding(res.whitelabel);
      onNotice('Whitelabel branding restored to startup defaults.');
    } catch (err) {
      onNotice((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="h-64 rounded-xl bg-slate-200/60 dark:bg-slate-800/50 animate-pulse" />;
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
      {/* Editor Form */}
      <form onSubmit={handleSave} className="xl:col-span-7 space-y-8 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4 text-slate-500" />
            <div>
              <h2 className="text-sm font-semibold">Brand & Storefront Customization</h2>
              <p className="text-xs text-slate-500">Changes reflect live across the member portal and campaign pages.</p>
            </div>
          </div>
          {canWrite && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={handleReset}
                className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 font-medium"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white inline-flex items-center gap-1.5 font-medium disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving…' : 'Save & Publish'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Identity */}
        <section className="space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Brand Identity</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5 block">
              <span className="font-medium text-slate-600 dark:text-slate-300">Platform Brand Name</span>
              <input
                required
                disabled={!canWrite}
                value={draft.brandName}
                onChange={(e) => setDraft({ ...draft, brandName: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-sm"
              />
            </label>
            <label className="space-y-1.5 block">
              <span className="font-medium text-slate-600 dark:text-slate-300">Legal Company Name</span>
              <input
                required
                disabled={!canWrite}
                value={draft.legalCompanyName}
                onChange={(e) => setDraft({ ...draft, legalCompanyName: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-sm"
              />
            </label>
          </div>
          <label className="space-y-1.5 block">
            <span className="font-medium text-slate-600 dark:text-slate-300">Tagline</span>
            <input
              required
              disabled={!canWrite}
              value={draft.tagline}
              onChange={(e) => setDraft({ ...draft, tagline: e.target.value })}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-sm"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5 block">
              <span className="font-medium text-slate-600 dark:text-slate-300">Custom Logo URL (https:// or /)</span>
              <input
                disabled={!canWrite}
                placeholder="https://example.com/logo.svg"
                value={draft.logoUrl}
                onChange={(e) => setDraft({ ...draft, logoUrl: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-sm"
              />
            </label>
            <label className="space-y-1.5 block">
              <span className="font-medium text-slate-600 dark:text-slate-300">Support Email</span>
              <input
                type="email"
                disabled={!canWrite}
                value={draft.supportEmail}
                onChange={(e) => setDraft({ ...draft, supportEmail: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-sm"
              />
            </label>
          </div>
        </section>

        {/* Theme & Palette */}
        <section className="space-y-4 pt-6 border-t border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Visual Palette & Currency</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(Object.keys(THEME_PRESETS) as WhitelabelConfig['themePreset'][]).map((key) => {
              const p = THEME_PRESETS[key];
              const active = draft.themePreset === key;
              return (
                <button
                  key={key}
                  type="button"
                  disabled={!canWrite}
                  onClick={() => applyPreset(key)}
                  className={`p-3.5 rounded-xl border text-left transition-colors ${
                    active
                      ? 'border-slate-900 dark:border-white bg-slate-50 dark:bg-slate-800/60'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-400'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-xs text-slate-900 dark:text-white">{p.label}</span>
                    <span className="flex items-center gap-1">
                      <span className="w-3.5 h-3.5 rounded-sm border border-black/10" style={{ backgroundColor: p.primaryColor }} />
                      <span className="w-3.5 h-3.5 rounded-sm border border-black/10" style={{ backgroundColor: p.accentColor }} />
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">{p.description}</p>
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <label className="space-y-1.5 block">
              <span className="font-medium text-slate-600 dark:text-slate-300">Primary</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  disabled={!canWrite}
                  value={draft.primaryColor}
                  onChange={(e) => setDraft({ ...draft, primaryColor: e.target.value })}
                  className="h-9 w-10 rounded border border-slate-200 dark:border-slate-700 cursor-pointer bg-transparent"
                />
                <input
                  disabled={!canWrite}
                  value={draft.primaryColor}
                  onChange={(e) => setDraft({ ...draft, primaryColor: e.target.value })}
                  className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] font-mono text-[11px]"
                />
              </div>
            </label>
            <label className="space-y-1.5 block">
              <span className="font-medium text-slate-600 dark:text-slate-300">Accent</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  disabled={!canWrite}
                  value={draft.accentColor}
                  onChange={(e) => setDraft({ ...draft, accentColor: e.target.value })}
                  className="h-9 w-10 rounded border border-slate-200 dark:border-slate-700 cursor-pointer bg-transparent"
                />
                <input
                  disabled={!canWrite}
                  value={draft.accentColor}
                  onChange={(e) => setDraft({ ...draft, accentColor: e.target.value })}
                  className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] font-mono text-[11px]"
                />
              </div>
            </label>
            <label className="space-y-1.5 block">
              <span className="font-medium text-slate-600 dark:text-slate-300">Default Theme</span>
              <select
                disabled={!canWrite}
                value={draft.defaultTheme}
                onChange={(e) => setDraft({ ...draft, defaultTheme: e.target.value as 'light' | 'dark' })}
                className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120]"
              >
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </label>
            <label className="space-y-1.5 block">
              <span className="font-medium text-slate-600 dark:text-slate-300">Display Currency</span>
              <select
                disabled={!canWrite}
                value={draft.currencyCode}
                onChange={(e) => setDraft({ ...draft, currencyCode: e.target.value as WhitelabelConfig['currencyCode'] })}
                className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120]"
              >
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
                <option value="NGN">NGN (₦)</option>
                <option value="KES">KES</option>
                <option value="GHS">GHS</option>
              </select>
            </label>
          </div>

          {/* Platform Typography & Brand Gradient Shadow */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1120]/70 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white">Typography &amp; Logo Gradient Shadow</div>
                <p className="text-[11px] text-slate-500">Controls platform-wide font pairing and the theme-adjustable aura behind your site name.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(Object.keys(FONT_FAMILY_OPTIONS) as NonNullable<WhitelabelConfig['fontFamily']>[]).map((fk) => {
                const fo = FONT_FAMILY_OPTIONS[fk];
                const active = (draft.fontFamily || 'lato') === fk;
                return (
                  <button
                    key={fk}
                    type="button"
                    disabled={!canWrite}
                    onClick={() => setDraft({ ...draft, fontFamily: fk })}
                    className={`p-3 rounded-lg border text-left transition-colors ${
                      active
                        ? 'border-slate-900 dark:border-white bg-white dark:bg-slate-800'
                        : 'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/40 hover:border-slate-400'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900 dark:text-white" style={{ fontFamily: fo.stack }}>
                      {fo.label}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{fo.description}</div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1">
              <label className="space-y-1.5 block">
                <span className="font-medium text-slate-600 dark:text-slate-300">Gradient Start</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    disabled={!canWrite}
                    value={draft.brandGradientFrom || '#D97706'}
                    onChange={(e) => setDraft({ ...draft, brandGradientFrom: e.target.value })}
                    className="h-9 w-10 rounded border border-slate-200 dark:border-slate-700 cursor-pointer bg-transparent"
                  />
                  <input
                    disabled={!canWrite}
                    value={draft.brandGradientFrom || '#D97706'}
                    onChange={(e) => setDraft({ ...draft, brandGradientFrom: e.target.value })}
                    className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] font-mono text-[11px]"
                  />
                </div>
              </label>
              <label className="space-y-1.5 block">
                <span className="font-medium text-slate-600 dark:text-slate-300">Gradient End</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    disabled={!canWrite}
                    value={draft.brandGradientTo || '#1E3A8A'}
                    onChange={(e) => setDraft({ ...draft, brandGradientTo: e.target.value })}
                    className="h-9 w-10 rounded border border-slate-200 dark:border-slate-700 cursor-pointer bg-transparent"
                  />
                  <input
                    disabled={!canWrite}
                    value={draft.brandGradientTo || '#1E3A8A'}
                    onChange={(e) => setDraft({ ...draft, brandGradientTo: e.target.value })}
                    className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] font-mono text-[11px]"
                  />
                </div>
              </label>
              <label className="space-y-1.5 block">
                <span className="font-medium text-slate-600 dark:text-slate-300">Gradient Flow</span>
                <select
                  disabled={!canWrite}
                  value={draft.brandGradientDirection || 'diagonal'}
                  onChange={(e) => setDraft({ ...draft, brandGradientDirection: e.target.value as 'diagonal' | 'horizontal' | 'radial' })}
                  className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120]"
                >
                  <option value="diagonal">Diagonal Sweep</option>
                  <option value="horizontal">Horizontal</option>
                  <option value="radial">Radial Glow</option>
                </select>
              </label>
              <label className="space-y-1.5 block">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  Shadow Intensity ({draft.brandShadowStrength ?? 65}%)
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  disabled={!canWrite}
                  value={draft.brandShadowStrength ?? 65}
                  onChange={(e) => setDraft({ ...draft, brandShadowStrength: Number(e.target.value) })}
                  className="w-full h-9 accent-[#2563EB]"
                />
              </label>
            </div>
          </div>
        </section>

        {/* Storefront Copy */}
        <section className="space-y-4 pt-6 border-t border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Storefront Hero & Announcement Bar</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5 block">
              <span className="font-medium text-slate-600 dark:text-slate-300">Hero Eyebrow</span>
              <input
                disabled={!canWrite}
                value={draft.heroEyebrow}
                onChange={(e) => setDraft({ ...draft, heroEyebrow: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-sm"
              />
            </label>
            <label className="space-y-1.5 block">
              <span className="font-medium text-slate-600 dark:text-slate-300">Primary CTA Label</span>
              <input
                disabled={!canWrite}
                value={draft.heroCtaLabel}
                onChange={(e) => setDraft({ ...draft, heroCtaLabel: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-sm"
              />
            </label>
          </div>
          <label className="space-y-1.5 block">
            <span className="font-medium text-slate-600 dark:text-slate-300">Hero Headline</span>
            <input
              disabled={!canWrite}
              value={draft.heroHeadline}
              onChange={(e) => setDraft({ ...draft, heroHeadline: e.target.value })}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-sm"
            />
          </label>
          <label className="space-y-1.5 block">
            <span className="font-medium text-slate-600 dark:text-slate-300">Hero Subheadline</span>
            <textarea
              rows={2}
              disabled={!canWrite}
              value={draft.heroSubheadline}
              onChange={(e) => setDraft({ ...draft, heroSubheadline: e.target.value })}
              className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-sm resize-none"
            />
          </label>
          <div className="space-y-3 pt-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                disabled={!canWrite}
                checked={draft.featuredBannerEnabled}
                onChange={(e) => setDraft({ ...draft, featuredBannerEnabled: e.target.checked })}
                className="accent-[#2563EB]"
              />
              <span className="font-medium text-slate-700 dark:text-slate-300">Show slim top announcement strip</span>
            </label>
            {draft.featuredBannerEnabled && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  disabled={!canWrite}
                  value={draft.featuredBannerText}
                  onChange={(e) => setDraft({ ...draft, featuredBannerText: e.target.value })}
                  placeholder="Announcement text"
                  className="sm:col-span-2 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120]"
                />
                <input
                  disabled={!canWrite}
                  value={draft.featuredBannerCta}
                  onChange={(e) => setDraft({ ...draft, featuredBannerCta: e.target.value })}
                  placeholder="Link label"
                  className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120]"
                />
              </div>
            )}
          </div>
        </section>

        {/* Feature & Truemoi Onboarding Toggles */}
        <section className="space-y-3 pt-6 border-t border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Experience & Onboarding Controls</h3>
          {([
            ['showPrizePools', 'Display prize pool values on offer cards'],
            ['showEntryCounts', 'Display live member entry counts'],
            ['showTruemoiBadge', 'Show verification badge (optional)'],
            ['enableReferrals', 'Enable member referral codes & invite links'],
            ['requireOnboardingAfterOAuth', 'Guide new Truemoi sign-ups through full onboarding profile'],
          ] as [keyof WhitelabelConfig, string][]).map(([key, label]) => (
            <label key={key} className="flex items-center justify-between gap-4 py-1.5 cursor-pointer">
              <span className="text-slate-700 dark:text-slate-300">{label}</span>
              <input
                type="checkbox"
                disabled={!canWrite}
                checked={Boolean(draft[key])}
                onChange={(e) => setDraft({ ...draft, [key]: e.target.checked })}
                className="w-4 h-4 accent-[#2563EB]"
              />
            </label>
          ))}
        </section>

        {/* Footer & Links */}
        <section className="space-y-4 pt-6 border-t border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Footer, Legal & Social Links</h3>
          <input
            disabled={!canWrite}
            value={draft.footerText}
            onChange={(e) => setDraft({ ...draft, footerText: e.target.value })}
            placeholder="Short footer statement"
            className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120]"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              disabled={!canWrite}
              value={draft.termsUrl}
              onChange={(e) => setDraft({ ...draft, termsUrl: e.target.value })}
              placeholder="Terms URL (https://…)"
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120]"
            />
            <input
              disabled={!canWrite}
              value={draft.privacyUrl}
              onChange={(e) => setDraft({ ...draft, privacyUrl: e.target.value })}
              placeholder="Privacy URL (https://…)"
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120]"
            />
            <input
              disabled={!canWrite}
              value={draft.socialLinks.website}
              onChange={(e) => setDraft({ ...draft, socialLinks: { ...draft.socialLinks, website: e.target.value } })}
              placeholder="Website URL"
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120]"
            />
            <input
              disabled={!canWrite}
              value={draft.socialLinks.instagram}
              onChange={(e) => setDraft({ ...draft, socialLinks: { ...draft.socialLinks, instagram: e.target.value } })}
              placeholder="Instagram URL"
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120]"
            />
          </div>
        </section>

        {/* Portal Sections & Trust Disclosure */}
        <section className="space-y-4 pt-6 border-t border-slate-200 dark:border-slate-800">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Deal Portal Sections &amp; Trust Transparency
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {([
              ['showLocationDiscovery', 'Location-Based Discovery'],
              ['showFeaturedCarousel', 'Featured Pools Carousel'],
              ['showHotPoolsCarousel', 'Hot Pools Carousel'],
              ['showWinnersCarousel', 'Winners Showcase Carousel'],
              ['showHowItWorks', 'How It Works Sequence'],
              ['showRecentWinners', 'Winners Gallery & Ledger'],
              ['showTrustSection', 'Trust Highlights Block'],
              ['showFaqSection', 'FAQ Accordion Section'],
            ] as const).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1120] cursor-pointer"
              >
                <span className="font-medium text-slate-700 dark:text-slate-300">{label}</span>
                <input
                  type="checkbox"
                  disabled={!canWrite}
                  checked={Boolean(draft[key])}
                  onChange={(e) => setDraft({ ...draft, [key]: e.target.checked })}
                  className="w-4 h-4 accent-slate-900 dark:accent-blue-500"
                />
              </label>
            ))}
          </div>
          <label className="space-y-1.5 block max-w-xs">
            <span className="font-medium text-slate-600 dark:text-slate-300">
              Carousel Autoplay Interval ({draft.carouselAutoplaySeconds === 0 ? 'Manual' : `${draft.carouselAutoplaySeconds}s`})
            </span>
            <input
              type="range"
              min={0}
              max={12}
              step={1}
              disabled={!canWrite}
              value={draft.carouselAutoplaySeconds ?? 6}
              onChange={(e) => setDraft({ ...draft, carouselAutoplaySeconds: Number(e.target.value) })}
              className="w-full accent-[#2563EB]"
            />
          </label>
          {availableCampaigns.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="space-y-2">
                <div className="font-medium text-slate-700 dark:text-slate-300">
                  Pinned Featured Pools ({(draft.featuredCampaignIds || []).length || 'Auto'})
                </div>
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {availableCampaigns.map((c) => {
                    const checked = (draft.featuredCampaignIds || []).includes(c.id);
                    return (
                      <label
                        key={`feat_${c.id}`}
                        className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1120] cursor-pointer text-[11px]"
                      >
                        <span className="truncate font-medium">{c.name}</span>
                        <input
                          type="checkbox"
                          disabled={!canWrite}
                          checked={checked}
                          onChange={() => togglePoolId('featuredCampaignIds', c.id)}
                          className="accent-[#2563EB] shrink-0"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="space-y-2">
                <div className="font-medium text-slate-700 dark:text-slate-300">
                  Pinned Hot Pools ({(draft.hotCampaignIds || []).length || 'Auto'})
                </div>
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {availableCampaigns.map((c) => {
                    const checked = (draft.hotCampaignIds || []).includes(c.id);
                    return (
                      <label
                        key={`hot_${c.id}`}
                        className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1120] cursor-pointer text-[11px]"
                      >
                        <span className="truncate font-medium">{c.name}</span>
                        <input
                          type="checkbox"
                          disabled={!canWrite}
                          checked={checked}
                          onChange={() => togglePoolId('hotCampaignIds', c.id)}
                          className="accent-[#2563EB] shrink-0"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
          <label className="space-y-1.5 block">
            <span className="font-medium text-slate-600 dark:text-slate-300">Optional Footer Disclosure</span>
            <textarea
              rows={2}
              maxLength={280}
              disabled={!canWrite}
              value={draft.freeParticipationDisclosure || ''}
              onChange={(e) => setDraft({ ...draft, freeParticipationDisclosure: e.target.value })}
              className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] resize-none"
            />
          </label>
        </section>

        {/* Editable FAQ Manager */}
        <section className="space-y-3 pt-6 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Portal FAQ Items ({(draft.faqItems || []).length})
            </h3>
            {canWrite && (draft.faqItems || []).length < 12 && (
              <button
                type="button"
                onClick={() =>
                  setDraft({
                    ...draft,
                    faqItems: [
                      ...(draft.faqItems || []),
                      {
                        id: `faq_${Date.now()}`,
                        question: 'New question',
                        answer: 'Provide a clear, transparent answer.',
                      },
                    ],
                  })
                }
                className="h-7 px-2.5 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 text-[11px] font-medium"
              >
                <Plus className="w-3 h-3" /> Add FAQ
              </button>
            )}
          </div>
          <div className="space-y-2.5">
            {(draft.faqItems || []).map((item, idx) => (
              <div
                key={item.id}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1120] space-y-2"
              >
                <div className="flex items-center gap-2">
                  <input
                    disabled={!canWrite}
                    value={item.question}
                    onChange={(e) => {
                      const next = [...(draft.faqItems || [])];
                      next[idx] = { ...item, question: e.target.value };
                      setDraft({ ...draft, faqItems: next });
                    }}
                    placeholder="Question"
                    className="flex-1 h-8 px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-transparent font-medium"
                  />
                  {canWrite && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          faqItems: (draft.faqItems || []).filter((_, i) => i !== idx),
                        })
                      }
                      aria-label="Remove FAQ"
                      className="p-1.5 rounded hover:bg-red-50 dark:hover:bg-red-950/30 text-red-600 dark:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <textarea
                  rows={2}
                  disabled={!canWrite}
                  value={item.answer}
                  onChange={(e) => {
                    const next = [...(draft.faqItems || [])];
                    next[idx] = { ...item, answer: e.target.value };
                    setDraft({ ...draft, faqItems: next });
                  }}
                  placeholder="Answer"
                  className="w-full p-2 rounded border border-slate-200 dark:border-slate-700 bg-transparent resize-none"
                />
              </div>
            ))}
          </div>
        </section>
      </form>

      {/* Live Storefront Preview */}
      <aside className="xl:col-span-5 xl:sticky xl:top-20">
        <div className="text-[11px] font-medium text-slate-500 mb-2">Live Storefront Preview</div>
        <div
          className={`rounded-xl border overflow-hidden transition-colors ${
            draft.defaultTheme === 'dark'
              ? 'dark bg-[#0C0D10] text-stone-100 border-stone-800'
              : 'bg-[#FAF9F6] text-stone-900 border-stone-200'
          }`}
          style={{ fontFamily: (FONT_FAMILY_OPTIONS[draft.fontFamily || 'lato'] || FONT_FAMILY_OPTIONS.lato).stack }}
        >
          {draft.featuredBannerEnabled && (
            <div
              className="px-4 py-1.5 text-[11px] text-white flex items-center justify-center gap-2 text-center"
              style={{ backgroundColor: draft.primaryColor }}
            >
              <span className="truncate">{draft.featuredBannerText}</span>
              <span className="underline underline-offset-2 shrink-0">{draft.featuredBannerCta}</span>
            </div>
          )}
          {/* Floating Top Controls Preview (No Navbar, Borderless Brand Gradient Shadow) */}
          <div className="px-4 py-3 flex items-center justify-between">
            <BrandMark size="sm" brandingOverride={draft} />
            <div className="flex items-center gap-1.5">
              <span className="w-6 h-6 rounded-full border border-current/15 flex items-center justify-center text-[10px] opacity-70">⚙</span>
              <span className="w-6 h-6 rounded-full border border-current/15 flex items-center justify-center text-[10px] opacity-70">🔔</span>
              <span
                className="px-2.5 py-1 rounded-full text-[10px] font-medium text-white"
                style={{ backgroundColor: draft.primaryColor }}
              >
                Join
              </span>
            </div>
          </div>
          {/* Centered Hero & Carousels Preview */}
          <div className="px-6 pt-3 pb-6 text-center space-y-3">
            <div className="text-[10px] font-medium" style={{ color: draft.accentColor }}>
              {draft.heroEyebrow}
            </div>
            <h4 className="font-editorial text-xl leading-tight tracking-tight max-w-xs mx-auto" style={{ textWrap: 'balance' }}>
              {draft.heroHeadline}
            </h4>
            <p className="text-[11px] opacity-70 leading-relaxed max-w-xs mx-auto line-clamp-2">{draft.heroSubheadline}</p>
            {draft.showFeaturedCarousel && (
              <div className="mt-3 rounded-lg bg-stone-900 text-white p-4 text-left space-y-1">
                <div className="text-[9px] uppercase tracking-wider opacity-75">Featured Pool Carousel</div>
                <div className="font-editorial text-sm font-medium">Creator Hardware Drop</div>
                <div className="flex items-center justify-between text-[10px] pt-1">
                  <span className="opacity-70">{draft.showEntryCounts ? '1,248 entered' : 'Open'}</span>
                  {draft.showPrizePools && (
                    <span className="font-semibold" style={{ color: draft.accentColor }}>
                      {formatDealValue(12500, draft.currencyCode)}
                    </span>
                  )}
                </div>
              </div>
            )}
            <div className="pt-2 flex items-center justify-center gap-2 text-[9px] opacity-65">
              {draft.showHotPoolsCarousel && <span>Hot Pools</span>}
              {draft.showHotPoolsCarousel && draft.showWinnersCarousel && <span>·</span>}
              {draft.showWinnersCarousel && <span>Winners Carousel</span>}
              <span>·</span>
              <span>{draft.carouselAutoplaySeconds === 0 ? 'Manual' : `${draft.carouselAutoplaySeconds}s autoplay`}</span>
            </div>
          </div>
          <div className="px-5 py-3 border-t border-current/10 text-[10px] opacity-60 flex items-center justify-between">
            <span>{draft.legalCompanyName}</span>
            <span>{draft.supportEmail}</span>
          </div>
        </div>
      </aside>
    </div>
  );
};
