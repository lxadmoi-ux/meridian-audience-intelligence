import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Download,
  KeyRound,
  Lock,
  LogOut,
  Palette,
  RotateCcw,
  Save,
  Shield,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { CURATED_FONTS, LOGO_SYMBOLS } from '../data/brandCatalog';
import type { BrandCompany, LogoSymbolId } from '../types/brand';
import type {
  AdminAuthStatus,
  AiByokPolicy,
  PlatformWhiteLabelConfig,
} from '../types/platform';
import {
  bootstrapAdminApi,
  loginAdminApi,
  resetPlatformConfigApi,
  updatePlatformConfigApi,
} from '../utils/api';
import { downloadTextFile } from '../utils/logoSvg';

interface AdminPortalProps {
  config: PlatformWhiteLabelConfig;
  adminStatus: AdminAuthStatus;
  adminToken: string | null;
  serverAiAvailable: boolean;
  onAuthenticated: (token: string, status: AdminAuthStatus) => void;
  onLogout: () => void;
  onConfigUpdated: (config: PlatformWhiteLabelConfig, status: AdminAuthStatus) => void;
  onExitAdmin?: () => void;
}

const WHITE_LABEL_THEME_PRESETS = [
  {
    name: 'Forma Studio (Default)',
    primaryColor: '#111827',
    accentColor: '#059669',
    surfaceColor: '#F8F9FA',
  },
  {
    name: 'Architectural Brass',
    primaryColor: '#18181B',
    accentColor: '#B45309',
    surfaceColor: '#F7F5F0',
  },
  {
    name: 'Agency Cobalt',
    primaryColor: '#0F172A',
    accentColor: '#2563EB',
    surfaceColor: '#F8FAFC',
  },
  {
    name: 'Editorial Plum',
    primaryColor: '#1E1B4B',
    accentColor: '#7C3AED',
    surfaceColor: '#FAF9FC',
  },
];

export const AdminPortal: React.FC<AdminPortalProps> = ({
  config,
  adminStatus,
  adminToken,
  serverAiAvailable,
  onAuthenticated,
  onLogout,
  onConfigUpdated,
  onExitAdmin,
}) => {
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [tab, setTab] = useState<'identity' | 'theme' | 'governance' | 'defaults'>('identity');
  const [draft, setDraft] = useState<PlatformWhiteLabelConfig>(config);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(config);
  }, [config]);

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (passcode.trim().length < 6) {
      setAuthError('Passcode must be at least 6 characters.');
      return;
    }
    if (passcode !== confirmPasscode) {
      setAuthError('Passcodes do not match.');
      return;
    }
    setAuthLoading(true);
    try {
      const res = await bootstrapAdminApi(passcode.trim());
      setPasscode('');
      setConfirmPasscode('');
      onAuthenticated(res.token, res.admin);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to claim admin access.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!passcode.trim()) return;
    setAuthLoading(true);
    try {
      const res = await loginAdminApi(passcode.trim());
      setPasscode('');
      onAuthenticated(res.token, res.admin);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Invalid admin passcode.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!adminToken || saving) return;
    setSaving(true);
    setSaveError(null);
    setSaveMessage(null);
    try {
      const res = await updatePlatformConfigApi(draft, adminToken);
      onConfigUpdated(res.config, res.admin);
      setSaveMessage('White-label configuration saved and applied live across the platform.');
      setTimeout(() => setSaveMessage(null), 3500);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save configuration.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!adminToken || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const res = await resetPlatformConfigApi(adminToken);
      onConfigUpdated(res.config, res.admin);
      setSaveMessage('Reset to startup bootstrap defaults.');
      setTimeout(() => setSaveMessage(null), 3500);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to reset configuration.');
    } finally {
      setSaving(false);
    }
  };

  // Unauthenticated View: First-Run Claim OR Login
  if (!adminStatus.authenticated || !adminToken) {
    const isClaimMode = !adminStatus.configured;

    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-4">
        {onExitAdmin && (
          <button
            type="button"
            onClick={onExitAdmin}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Return to workspace
          </button>
        )}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700">
              <Shield className="w-4 h-4" />
              {isClaimMode ? 'First-run admin bootstrap' : 'Platform admin authentication'}
            </div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              {isClaimMode
                ? 'Claim platform admin access'
                : 'Sign in to White-Label & Platform Controls'}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isClaimMode
                ? 'The platform auto-bootstrapped its default white-label config on startup. Set your initial admin passcode once to unlock branding, BYOK policies, and workspace governance.'
                : adminStatus.envManaged
                ? 'Admin access is governed by the PLATFORM_ADMIN_PASSCODE secret configured on the server.'
                : 'Enter your claimed administrator passcode to customize white-label branding and platform rules.'}
            </p>
          </div>

          {authError && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          {isClaimMode ? (
            <form onSubmit={handleBootstrap} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Choose admin passcode (min 6 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  autoFocus
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter initial admin passcode"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Confirm passcode
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPasscode}
                  onChange={(e) => setConfirmPasscode(e.target.value)}
                  placeholder="Re-enter passcode"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                />
              </div>
              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-2.5 text-sm font-semibold text-white bg-[#111827] hover:bg-slate-800 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                {authLoading ? 'Bootstrapping admin...' : 'Claim admin & open controls'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">Admin passcode</label>
                <input
                  type="password"
                  required
                  autoFocus
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter admin passcode"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                />
              </div>
              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-2.5 text-sm font-semibold text-white bg-[#111827] hover:bg-slate-800 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                {authLoading ? 'Verifying...' : 'Unlock admin console'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1140px] mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-7">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-6 border-b border-slate-200/80">
        <div className="space-y-1.5">
          {onExitAdmin && (
            <button
              type="button"
              onClick={onExitAdmin}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Return to workspace
            </button>
          )}
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
            <Shield className="w-4 h-4 shrink-0" />
            <span>Platform administration · Auto-bootstrapped startup config</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            White-Label &amp; Platform Customizations
          </h1>
          <p className="text-sm text-slate-500">
            Customize workspace branding, theme colors, typography, BYOK AI policies, and default
            brand templates across every client instance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                'platform-whitelabel-preset.json',
                JSON.stringify(draft, null, 2),
                'application/json'
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl cursor-pointer min-h-[38px]"
          >
            <Download className="w-3.5 h-3.5" />
            Export preset
          </button>
          <button
            type="button"
            onClick={handleReset}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl cursor-pointer min-h-[38px]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset defaults
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer min-h-[38px]"
          >
            <LogOut className="w-3.5 h-3.5" />
            Lock admin
          </button>
        </div>
      </div>

      {/* Status Toast */}
      {saveMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{saveMessage}</span>
        </div>
      )}
      {saveError && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-900 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{saveError}</span>
        </div>
      )}

      {/* Segmented Section Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl self-start overflow-x-auto scrollbar-none max-w-full">
        {(
          [
            { id: 'identity', label: 'White-label identity', icon: Sparkles },
            { id: 'theme', label: 'Theme & typography', icon: Palette },
            { id: 'governance', label: 'BYOK & module governance', icon: KeyRound },
            { id: 'defaults', label: 'New brand defaults', icon: Sliders },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {tab === 'identity' && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Platform wordmark name</label>
                <input
                  type="text"
                  required
                  value={draft.platformName}
                  onChange={(e) => setDraft({ ...draft, platformName: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-emerald-600"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Platform subtitle / meta</label>
                <input
                  type="text"
                  value={draft.platformTagline}
                  onChange={(e) => setDraft({ ...draft, platformTagline: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-emerald-600"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Portfolio eyebrow label</label>
                <input
                  type="text"
                  value={draft.portalEyebrow}
                  onChange={(e) => setDraft({ ...draft, portalEyebrow: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-emerald-600"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Support / contact email</label>
                <input
                  type="email"
                  value={draft.supportEmail}
                  onChange={(e) => setDraft({ ...draft, supportEmail: e.target.value })}
                  placeholder="brand-ops@youragency.com"
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-emerald-600"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Portfolio hero headline</label>
              <input
                type="text"
                value={draft.portalHeadline}
                onChange={(e) => setDraft({ ...draft, portalHeadline: e.target.value })}
                className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-emerald-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Portfolio intro description</label>
              <textarea
                rows={3}
                value={draft.portalDescription}
                onChange={(e) => setDraft({ ...draft, portalDescription: e.target.value })}
                className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-emerald-600"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-slate-100">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Custom platform logo URL (https://...)
                </label>
                <input
                  type="url"
                  value={draft.customLogoUrl}
                  onChange={(e) => setDraft({ ...draft, customLogoUrl: e.target.value })}
                  placeholder="https://example.com/logo.png (leave blank to use wordmark)"
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-emerald-600"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Platform symbol mark</label>
                <select
                  value={draft.brandMarkSymbol}
                  onChange={(e) =>
                    setDraft({ ...draft, brandMarkSymbol: e.target.value as LogoSymbolId })
                  }
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-emerald-600"
                >
                  {LOGO_SYMBOLS.map((sym) => (
                    <option key={sym.id} value={sym.id}>
                      {sym.label} — {sym.hint}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-center pt-2 border-t border-slate-100">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Custom footer notice</label>
                <input
                  type="text"
                  value={draft.footerText}
                  onChange={(e) => setDraft({ ...draft, footerText: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-emerald-600"
                />
              </div>
              <label className="flex items-start gap-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer mt-4 md:mt-0">
                <input
                  type="checkbox"
                  checked={draft.hidePoweredBy}
                  onChange={(e) => setDraft({ ...draft, hidePoweredBy: e.target.checked })}
                  className="mt-0.5 rounded accent-emerald-600"
                />
                <div className="text-xs">
                  <div className="font-semibold text-slate-900">Strict white-label mode</div>
                  <p className="text-slate-500">
                    Hide default suite attribution in footer and exported headers.
                  </p>
                </div>
              </label>
            </div>
          </div>
        )}

        {tab === 'theme' && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-700">One-click white-label themes</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {WHITE_LABEL_THEME_PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        primaryColor: preset.primaryColor,
                        accentColor: preset.accentColor,
                        surfaceColor: preset.surfaceColor,
                      })
                    }
                    className="p-3 rounded-lg border border-slate-200 hover:border-slate-400 text-left space-y-2 cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-4 h-4 rounded-sm border border-slate-200"
                        style={{ backgroundColor: preset.primaryColor }}
                      />
                      <span
                        className="w-4 h-4 rounded-sm border border-slate-200"
                        style={{ backgroundColor: preset.accentColor }}
                      />
                      <span
                        className="w-4 h-4 rounded-sm border border-slate-200"
                        style={{ backgroundColor: preset.surfaceColor }}
                      />
                    </div>
                    <div className="text-xs font-semibold text-slate-900">{preset.name}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2 border-t border-slate-100">
              {(
                [
                  { key: 'primaryColor', label: 'Primary brand color' },
                  { key: 'accentColor', label: 'Highlight accent color' },
                  { key: 'surfaceColor', label: 'Workspace canvas surface' },
                ] as const
              ).map((c) => (
                <div key={c.key} className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">{c.label}</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={draft[c.key]}
                      onChange={(e) => setDraft({ ...draft, [c.key]: e.target.value })}
                      className="w-10 h-10 rounded-lg border border-slate-200 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={draft[c.key]}
                      onChange={(e) => setDraft({ ...draft, [c.key]: e.target.value })}
                      className="flex-1 px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2 border-t border-slate-100">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Platform heading font</label>
                <select
                  value={draft.headingFont}
                  onChange={(e) => setDraft({ ...draft, headingFont: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {CURATED_FONTS.map((f) => (
                    <option key={f.name} value={f.name}>
                      {f.name} ({f.category})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Platform body font</label>
                <select
                  value={draft.bodyFont}
                  onChange={(e) => setDraft({ ...draft, bodyFont: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {CURATED_FONTS.map((f) => (
                    <option key={f.name} value={f.name}>
                      {f.name} ({f.category})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">UI corner geometry</label>
                <select
                  value={draft.cornerRadius}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      cornerRadius: e.target.value as PlatformWhiteLabelConfig['cornerRadius'],
                    })
                  }
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                >
                  <option value="sharp">Architectural sharp (4px)</option>
                  <option value="balanced">Studio balanced (10px)</option>
                  <option value="soft">Soft modern (16px)</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {tab === 'governance' && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  User AI &amp; BYOK policy
                </label>
                <select
                  value={draft.aiPolicy}
                  onChange={(e) =>
                    setDraft({ ...draft, aiPolicy: e.target.value as AiByokPolicy })
                  }
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                >
                  <option value="byok-preferred">
                    BYOK optional (use user key if given, else server key)
                  </option>
                  <option value="byok-required">
                    BYOK required (every user brings their own Gemini key)
                  </option>
                  <option value="server-only">
                    Server key only (hide user BYOK input)
                  </option>
                  <option value="disabled">Disable AI Brand Advisor across platform</option>
                </select>
                <p className="text-xs text-slate-500">
                  Server environment key status:{' '}
                  {serverAiAvailable ? 'Configured via Secrets' : 'Not configured'}
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Advisor model</label>
                <select
                  value={draft.aiModel}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      aiModel: e.target.value as PlatformWhiteLabelConfig['aiModel'],
                    })
                  }
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                >
                  <option value="gemini-4-hydrogen">gemini-4-hydrogen (Balanced strategy &amp; speed)</option>
                  <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Ultra-fast lightweight)</option>
                </select>
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="text-xs font-semibold text-slate-700">
                Enabled platform modules &amp; workspace permissions
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <label className="flex items-start gap-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.allowUserCompanyCreation}
                    onChange={(e) =>
                      setDraft({ ...draft, allowUserCompanyCreation: e.target.checked })
                    }
                    className="mt-0.5 rounded accent-emerald-600"
                  />
                  <div className="text-xs">
                    <div className="font-semibold text-slate-900">
                      Allow users to create &amp; delete parent companies
                    </div>
                    <p className="text-slate-500">
                      Turn off for managed agency client portals where only Admin creates companies.
                    </p>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.requireApprovalBeforePrint}
                    onChange={(e) =>
                      setDraft({ ...draft, requireApprovalBeforePrint: e.target.checked })
                    }
                    className="mt-0.5 rounded accent-emerald-600"
                  />
                  <div className="text-xs">
                    <div className="font-semibold text-slate-900">
                      Enforce pillar approval banner on Snapshot export
                    </div>
                    <p className="text-slate-500">
                      Displays a governance warning before printing when any core pillar is still Draft.
                    </p>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.enabledModules.commandCenter}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        enabledModules: {
                          ...draft.enabledModules,
                          commandCenter: e.target.checked,
                        },
                      })
                    }
                    className="mt-0.5 rounded accent-emerald-600"
                  />
                  <div className="text-xs">
                    <div className="font-semibold text-slate-900">Enable 00. Brand Command Center</div>
                    <p className="text-slate-500">
                      Show approvals, change-impact alerts, and milestone version history.
                    </p>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.enabledModules.collateralStudio}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        enabledModules: {
                          ...draft.enabledModules,
                          collateralStudio: e.target.checked,
                        },
                      })
                    }
                    className="mt-0.5 rounded accent-emerald-600"
                  />
                  <div className="text-xs">
                    <div className="font-semibold text-slate-900">Enable 12. Collateral Studio</div>
                    <p className="text-slate-500">
                      Show email signature, business card, and social kit generators.
                    </p>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.enabledModules.aiAdvisor}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        enabledModules: {
                          ...draft.enabledModules,
                          aiAdvisor: e.target.checked,
                        },
                      })
                    }
                    className="mt-0.5 rounded accent-emerald-600"
                  />
                  <div className="text-xs">
                    <div className="font-semibold text-slate-900">Enable 13. AI Brand Advisor</div>
                    <p className="text-slate-500">
                      Show Gemini strategy critiques, copy proposals, and consistency audits.
                    </p>
                  </div>
                </label>
              </div>
            </div>
          </div>
        )}

        {tab === 'defaults' && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
            <p className="text-xs text-slate-600">
              Configure the starter palette, stage, and fonts automatically inherited whenever a
              new blank brand workspace is created.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Default brand stage</label>
                <select
                  value={draft.defaultBrandStage}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      defaultBrandStage: e.target.value as BrandCompany['stage'],
                    })
                  }
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                >
                  <option value="Concept">Concept</option>
                  <option value="Launch">Launch</option>
                  <option value="Growth">Growth</option>
                  <option value="Rebrand">Rebrand</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Default Primary HEX</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={draft.brandDefaults.primaryHex}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        brandDefaults: { ...draft.brandDefaults, primaryHex: e.target.value },
                      })
                    }
                    className="w-10 h-10 rounded-lg border border-slate-200 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={draft.brandDefaults.primaryHex}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        brandDefaults: { ...draft.brandDefaults, primaryHex: e.target.value },
                      })
                    }
                    className="flex-1 px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Default Accent HEX</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={draft.brandDefaults.accentHex}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        brandDefaults: { ...draft.brandDefaults, accentHex: e.target.value },
                      })
                    }
                    className="w-10 h-10 rounded-lg border border-slate-200 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={draft.brandDefaults.accentHex}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        brandDefaults: { ...draft.brandDefaults, accentHex: e.target.value },
                      })
                    }
                    className="flex-1 px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-slate-100">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Default heading font</label>
                <select
                  value={draft.brandDefaults.headingFont}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      brandDefaults: { ...draft.brandDefaults, headingFont: e.target.value },
                    })
                  }
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {CURATED_FONTS.map((f) => (
                    <option key={f.name} value={f.name}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Default body font</label>
                <select
                  value={draft.brandDefaults.bodyFont}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      brandDefaults: { ...draft.brandDefaults, bodyFont: e.target.value },
                    })
                  }
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {CURATED_FONTS.map((f) => (
                    <option key={f.name} value={f.name}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        {/* Save Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>Changes write to server configuration and update all users immediately.</span>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#111827] hover:bg-slate-800 disabled:opacity-50 rounded-xl cursor-pointer min-h-[42px]"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save white-label changes'}
          </button>
        </div>
      </form>
    </div>
  );
};
