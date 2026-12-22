import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, ShieldCheck, X } from 'lucide-react';
import { memberApiRequest } from '../utils/meridianApi';
import { useWhitelabel } from '../utils/whitelabel';
import { TruemoiButton } from './TruemoiUi';

export interface OnboardingOptions {
  countries: { id: string; name: string; isoAlpha2?: string }[];
  admin1: { id: string; parentId: string | null; name: string; label?: string }[];
  cities: { id: string; parentId: string | null; name: string; label?: string }[];
  localities?: { id: string; parentId: string | null; name: string; label?: string }[];
  interests: string[];
}

export interface TruemoiPublicStatus {
  sdkVersion?: string;
  configured: boolean;
  hasVerifyApiKey: boolean;
  hasWebhookSecret: boolean;
  hasWidgetUrl?: boolean;
  authDomain: string;
  supportedWebhookEvents?: readonly string[];
}

export const MEMBER_GOAL_OPTIONS = [
  'Win hardware & lifestyle drops',
  'Unlock exclusive partner offers',
  'Earn rewards via referrals',
  'Join verified member releases',
  'Early access to brand launches',
  'Private vouchers & experiences',
];

export type AuthModalMode = 'login' | 'register' | 'complete_profile' | 'verify_prompt';

interface UserAuthModalProps {
  open: boolean;
  initialMode?: AuthModalMode;
  existingMember?: any | null;
  options: OnboardingOptions;
  truemoiStatus: TruemoiPublicStatus | null;
  onClose: () => void;
  onAuthenticated: (bundle: any, opts?: { fromOAuth?: boolean; fromEmailRegister?: boolean; linked?: boolean }) => void;
}

export const UserAuthModal: React.FC<UserAuthModalProps> = ({
  open,
  initialMode = 'login',
  existingMember = null,
  options,
  truemoiStatus,
  onClose,
  onAuthenticated,
}) => {
  const { branding } = useWhitelabel();
  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [busy, setBusy] = useState(false);
  const [oauthBusy, setOauthBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const popupRef = useRef<Window | null>(null);
  const pollRef = useRef<number | null>(null);
  const pendingIntentRef = useRef<'oauth' | 'link'>('oauth');

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [reg, setReg] = useState({
    fullName: '',
    displayName: '',
    email: '',
    phone: '',
    password: '',
    countryId: options.countries[0]?.id || 'ctry_ng',
    admin1Id: '',
    cityId: '',
    localityId: '',
    age: 25,
    genderVoluntary: 'Prefer not to say' as 'Female' | 'Male' | 'Non-binary' | 'Prefer not to say',
    occupation: '',
    bio: '',
    preferredChannel: 'email' as 'email' | 'sms' | 'whatsapp' | 'push',
    interests: [] as string[],
    goals: [] as string[],
    referralCode: '',
    marketingConsent: false,
    analyticsConsent: true,
  });

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setError(null);
    if (initialMode === 'complete_profile' && existingMember) {
      setStep(2);
      setReg((p) => ({
        ...p,
        fullName: [existingMember.firstName, existingMember.lastName].filter(Boolean).join(' ') || p.fullName,
        displayName: existingMember.displayName || existingMember.firstName || '',
        email: existingMember.email || '',
        phone: existingMember.phone || '',
        countryId: existingMember.countryId || options.countries[0]?.id || 'ctry_ng',
        admin1Id: existingMember.admin1Id || '',
        cityId: existingMember.cityId || '',
        localityId: existingMember.localityId || '',
        age: existingMember.age || 25,
        genderVoluntary: existingMember.genderVoluntary || 'Prefer not to say',
        occupation: existingMember.occupation || '',
        bio: existingMember.bio || '',
        preferredChannel: existingMember.preferredChannel || 'email',
        interests: Array.isArray(existingMember.interests) ? existingMember.interests : [],
        goals: Array.isArray(existingMember.goals) ? existingMember.goals : [],
        marketingConsent: Boolean(existingMember.marketingConsent),
        analyticsConsent: existingMember.analyticsConsent !== false,
      }));
    } else {
      setStep(1);
    }
    const refFromUrl = new URLSearchParams(window.location.search).get('ref') || '';
    if (refFromUrl) {
      setReg((p) => ({ ...p, referralCode: p.referralCode || refFromUrl }));
    }
  }, [open, initialMode, existingMember, options.countries]);

  const filteredAdmin1 = useMemo(
    () => options.admin1.filter((a) => a.parentId === reg.countryId),
    [options.admin1, reg.countryId]
  );

  const effectiveAdmin1Id =
    reg.admin1Id && filteredAdmin1.some((a) => a.id === reg.admin1Id)
      ? reg.admin1Id
      : filteredAdmin1[0]?.id || '';

  const filteredCities = useMemo(
    () => options.cities.filter((c) => c.parentId === effectiveAdmin1Id),
    [options.cities, effectiveAdmin1Id]
  );

  const effectiveCityId =
    reg.cityId && filteredCities.some((c) => c.id === reg.cityId)
      ? reg.cityId
      : filteredCities[0]?.id || '';

  const filteredLocalities = useMemo(
    () => (options.localities || []).filter((l) => l.parentId === effectiveCityId),
    [options.localities, effectiveCityId]
  );

  const effectiveLocalityId =
    reg.localityId && filteredLocalities.some((l) => l.id === reg.localityId)
      ? reg.localityId
      : '';

  // Single OAuth popup listener handling login, register, AND existing-member account linking
  useEffect(() => {
    const clearPoll = () => {
      if (pollRef.current !== null) {
        window.clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };

    const handleMessage = async (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (popupRef.current && event.source !== popupRef.current) return;
      const type = event.data?.type;
      if (type === 'OAUTH_AUTH_SUCCESS') {
        clearPoll();
        popupRef.current = null;
        try {
          const bundle = await memberApiRequest('/api/truemoi/exchange-session', {
            method: 'POST',
            credentials: 'include',
          });
          setOauthBusy(false);
          const wasLink = pendingIntentRef.current === 'link';
          onAuthenticated(bundle, { fromOAuth: !wasLink, linked: wasLink });
          if (wasLink) {
            onClose();
          }
        } catch (err) {
          setOauthBusy(false);
          setError((err as Error).message || 'Could not complete Truemoi connection.');
        }
      } else if (type === 'OAUTH_AUTH_ERROR') {
        clearPoll();
        popupRef.current = null;
        setOauthBusy(false);
        setError(event.data?.error || 'Truemoi sign-in was cancelled or failed.');
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      clearPoll();
    };
  }, [onAuthenticated, onClose]);

  if (!open) return null;

  const launchPopup = (url: string) => {
    const popup = window.open(url, 'oauth_popup', 'width=600,height=700');
    if (!popup) {
      setOauthBusy(false);
      setError('Please allow popups for this site to connect Truemoi Identity.');
      return;
    }
    popupRef.current = popup;
    if (pollRef.current !== null) window.clearInterval(pollRef.current);
    pollRef.current = window.setInterval(() => {
      if (!popupRef.current || popupRef.current.closed) {
        if (pollRef.current !== null) {
          window.clearInterval(pollRef.current);
          pollRef.current = null;
        }
        popupRef.current = null;
        setOauthBusy(false);
      }
    }, 600);
  };

  const startTruemoiOAuth = async (authMode: 'login' | 'register') => {
    setError(null);
    if (!truemoiStatus?.configured) {
      setError('Truemoi verification is temporarily unavailable. You can continue with email.');
      return;
    }
    pendingIntentRef.current = 'oauth';
    setOauthBusy(true);
    try {
      const resp = await fetch(`/api/truemoi/auth/url?mode=${authMode}`, { credentials: 'include' });
      const json = await resp.json();
      if (!resp.ok || !json.url) throw new Error(json.error || 'Unable to start Truemoi sign-in.');
      launchPopup(json.url);
    } catch (err) {
      setOauthBusy(false);
      setError((err as Error).message);
    }
  };

  const startTruemoiLink = async () => {
    setError(null);
    if (!truemoiStatus?.configured) {
      setError('Truemoi verification is temporarily unavailable. You can continue with email.');
      return;
    }
    pendingIntentRef.current = 'link';
    setOauthBusy(true);
    try {
      const res = await memberApiRequest<{ url: string }>('/api/member/truemoi/link-url');
      if (!res.url) throw new Error('Unable to generate Truemoi verification link.');
      launchPopup(res.url);
    } catch (err) {
      setOauthBusy(false);
      setError((err as Error).message);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const bundle = await memberApiRequest('/api/member/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      onAuthenticated(bundle);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const validateStep1 = () => {
    if (reg.fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return false;
    }
    if (!reg.email.includes('@')) {
      setError('Please enter a valid email address.');
      return false;
    }
    if (reg.password.length < 8) {
      setError('Create a password with at least 8 characters.');
      return false;
    }
    setError(null);
    return true;
  };

  const handleSubmitOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'complete_profile') {
        const bundle = await memberApiRequest('/api/member/profile', {
          method: 'PATCH',
          body: JSON.stringify({
            displayName: reg.displayName.trim() || undefined,
            phone: reg.phone.trim(),
            countryId: reg.countryId,
            admin1Id: effectiveAdmin1Id,
            cityId: effectiveCityId,
            localityId: effectiveLocalityId || null,
            age: Number(reg.age) || 25,
            genderVoluntary: reg.genderVoluntary,
            occupation: reg.occupation.trim(),
            bio: reg.bio.trim(),
            preferredChannel: reg.preferredChannel,
            interests: reg.interests,
            goals: reg.goals,
            referralCode: reg.referralCode.trim() || undefined,
            marketingConsent: reg.marketingConsent,
            analyticsConsent: reg.analyticsConsent,
            completeOnboarding: true,
          }),
        });
        onAuthenticated(bundle);
        onClose();
      } else {
        const bundle = await memberApiRequest('/api/member/register', {
          method: 'POST',
          body: JSON.stringify({
            ...reg,
            displayName: reg.displayName.trim() || undefined,
            admin1Id: effectiveAdmin1Id,
            cityId: effectiveCityId,
            localityId: effectiveLocalityId || '',
            age: Number(reg.age) || 25,
          }),
        });
        onAuthenticated(bundle, { fromEmailRegister: true });
        if (truemoiStatus?.configured) {
          setMode('verify_prompt');
        } else {
          onClose();
        }
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const toggleChip = (field: 'interests' | 'goals', value: string, max: number) => {
    setReg((p) => {
      const current = p[field];
      if (current.includes(value)) return { ...p, [field]: current.filter((x) => x !== value) };
      if (current.length >= max) return p;
      return { ...p, [field]: [...current, value] };
    });
  };

  const isCompletingOAuth = mode === 'complete_profile';
  const showWizard = mode === 'register' || isCompletingOAuth;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={`Account access — ${branding.brandName}`}
    >
      <div className="w-full sm:max-w-xl max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-xl bg-white dark:bg-[#111216] border border-stone-200 dark:border-stone-800 shadow-2xl animate-sheet-up pb-safe">
        {/* Mobile Sheet Handle */}
        <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
          <div className="w-10 h-1 rounded-full bg-stone-300 dark:bg-stone-700" />
        </div>
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-start justify-between px-5 sm:px-6 py-4 sm:py-5 border-b border-stone-200 dark:border-stone-800 bg-white/95 dark:bg-[#111216]/95 backdrop-blur-xs">
          <div>
            <div className="text-[11px] font-medium mb-1" style={{ color: branding.accentColor }}>
              {branding.brandName}
            </div>
            <h2 className="font-editorial text-xl font-semibold tracking-tight text-stone-900 dark:text-stone-50">
              {mode === 'login' && 'Sign in to your access'}
              {mode === 'register' && 'Create your member profile'}
              {mode === 'complete_profile' && 'Complete your verified profile'}
              {mode === 'verify_prompt' && 'Verify your identity with Truemoi'}
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              {mode === 'login' && 'Access live drops, claims, and saved preferences.'}
              {mode === 'register' && `Step ${step} of 3 — Tell us about yourself so we tailor offers to you.`}
              {mode === 'complete_profile' && `Step ${step - 1} of 2 to finish setup.`}
              {mode === 'verify_prompt' && 'Your profile is saved. Link Truemoi now to unlock verified-only drops.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-stone-400 hover:text-stone-800 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {mode === 'verify_prompt' ? (
            <div className="space-y-5">
              <div className="flex items-start gap-3 pb-4 border-b border-stone-200 dark:border-stone-800">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="text-sm text-stone-700 dark:text-stone-300 leading-relaxed">
                  Your account is active and ready for open giveaways. Linking your profile with <strong>Truemoi Identity</strong> upgrades you for high-value releases and instant prize eligibility.
                </div>
              </div>
              {error && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-400">
                  {error}
                </div>
              )}
              <div className="space-y-2.5">
                <TruemoiButton
                  variant="verify"
                  theme="brand"
                  size="md"
                  fullWidth
                  borderRadius={8}
                  loading={oauthBusy}
                  loadingLabel="Connecting Truemoi…"
                  label="Connect & Verify with Truemoi"
                  onClick={startTruemoiLink}
                />
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full h-11 rounded-lg border border-stone-300 dark:border-stone-700 text-sm font-medium text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-900"
                >
                  Continue to Drops (Verify Later)
                </button>
              </div>
            </div>
          ) : (
            <>
              {(mode === 'login' || mode === 'register') && (
                <>
                  {/* Mode Switch */}
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-stone-100 dark:bg-stone-900 text-xs font-medium">
                    <button
                      type="button"
                      onClick={() => { setMode('login'); setError(null); }}
                      className={`h-9 rounded-md transition-colors ${
                        mode === 'login'
                          ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-white shadow-xs'
                          : 'text-stone-500 hover:text-stone-900 dark:hover:text-white'
                      }`}
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={() => { setMode('register'); setStep(1); setError(null); }}
                      className={`h-9 rounded-md transition-colors ${
                        mode === 'register'
                          ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-white shadow-xs'
                          : 'text-stone-500 hover:text-stone-900 dark:hover:text-white'
                      }`}
                    >
                      Create Account
                    </button>
                  </div>

                  {/* Truemoi Identity OAuth 2.1 + PKCE (@truemoi/sdk/ui) */}
                  <div className="space-y-2">
                    <TruemoiButton
                      variant={mode === 'login' ? 'continue' : 'signup'}
                      theme="dark"
                      size="md"
                      fullWidth
                      borderRadius={8}
                      loading={oauthBusy}
                      loadingLabel="Connecting to Truemoi Identity…"
                      label={
                        mode === 'login'
                          ? 'Continue with Truemoi Identity'
                          : 'Verify & Onboard with Truemoi'
                      }
                      onClick={() => startTruemoiOAuth(mode)}
                    />
                  </div>

                  <div className="relative flex items-center">
                    <div className="flex-1 border-t border-stone-200 dark:border-stone-800" />
                    <span className="px-3 text-[11px] text-stone-400">or with email</span>
                    <div className="flex-1 border-t border-stone-200 dark:border-stone-800" />
                  </div>
                </>
              )}

              {isCompletingOAuth && existingMember && (
                <div className="flex items-center gap-2.5 pb-3 border-b border-stone-200 dark:border-stone-800 text-xs text-stone-600 dark:text-stone-300">
                  <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: branding.accentColor }} />
                  <span>
                    Signed in as <strong className="text-stone-900 dark:text-white">{existingMember.email}</strong>
                    {existingMember.countryName ? ` · Verified region: ${existingMember.countryName}` : ''}
                  </span>
                </div>
              )}

              {error && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-400">
                  {error}
                </div>
              )}

              {mode === 'login' ? (
                <form onSubmit={handleLogin} className="space-y-4">
                  <label className="space-y-1.5 block">
                    <span className="text-xs font-medium text-stone-700 dark:text-stone-300">Email address</span>
                    <input
                      type="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full h-11 px-3.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-sm focus:outline-none focus:border-stone-600"
                    />
                  </label>
                  <label className="space-y-1.5 block">
                    <span className="text-xs font-medium text-stone-700 dark:text-stone-300">Password</span>
                    <input
                      type="password"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full h-11 px-3.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-sm focus:outline-none focus:border-stone-600"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full h-11 rounded-lg text-white text-sm font-medium transition-opacity hover:opacity-90 disabled:opacity-50"
                    style={{ backgroundColor: branding.primaryColor }}
                  >
                    {busy ? 'Signing in…' : 'Sign In'}
                  </button>
                </form>
              ) : showWizard ? (
                <form onSubmit={handleSubmitOnboarding} className="space-y-5">
                  {/* Step progress bar */}
                  <div className="flex items-center gap-2">
                    {(isCompletingOAuth ? ([2, 3] as const) : ([1, 2, 3] as const)).map((idx) => (
                      <div
                        key={idx}
                        className="h-1 flex-1 rounded-full transition-colors"
                        style={{
                          backgroundColor: step >= idx ? branding.accentColor : 'rgba(120,113,108,0.22)',
                        }}
                      />
                    ))}
                  </div>

                  {step === 1 && !isCompletingOAuth && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="space-y-1.5 block">
                          <span className="text-xs font-medium text-stone-700 dark:text-stone-300">Full name</span>
                          <input
                            required
                            value={reg.fullName}
                            onChange={(e) => setReg({ ...reg, fullName: e.target.value })}
                            placeholder="Ada Okafor"
                            className="w-full h-10 px-3 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-sm"
                          />
                        </label>
                        <label className="space-y-1.5 block">
                          <span className="text-xs font-medium text-stone-700 dark:text-stone-300">Display name</span>
                          <input
                            value={reg.displayName}
                            onChange={(e) => setReg({ ...reg, displayName: e.target.value })}
                            placeholder="How should we greet you?"
                            className="w-full h-10 px-3 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-sm"
                          />
                        </label>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="space-y-1.5 block">
                          <span className="text-xs font-medium text-stone-700 dark:text-stone-300">Email address</span>
                          <input
                            type="email"
                            required
                            value={reg.email}
                            onChange={(e) => setReg({ ...reg, email: e.target.value })}
                            placeholder="ada@example.com"
                            className="w-full h-10 px-3 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-sm"
                          />
                        </label>
                        <label className="space-y-1.5 block">
                          <span className="text-xs font-medium text-stone-700 dark:text-stone-300">Phone number</span>
                          <input
                            value={reg.phone}
                            onChange={(e) => setReg({ ...reg, phone: e.target.value })}
                            placeholder="+234 800 000 0000"
                            className="w-full h-10 px-3 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-sm"
                          />
                        </label>
                      </div>
                      <label className="space-y-1.5 block">
                        <span className="text-xs font-medium text-stone-700 dark:text-stone-300">Password (8+ characters)</span>
                        <input
                          type="password"
                          required
                          minLength={8}
                          value={reg.password}
                          onChange={(e) => setReg({ ...reg, password: e.target.value })}
                          placeholder="Create a strong password"
                          className="w-full h-10 px-3 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-sm"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => validateStep1() && setStep(2)}
                        className="w-full h-11 rounded-lg text-white text-sm font-medium inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
                        style={{ backgroundColor: branding.primaryColor }}
                      >
                        <span>Continue</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  {step === 2 && (
                    <div className="space-y-4">
                      {isCompletingOAuth && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <label className="space-y-1.5 block">
                            <span className="text-xs font-medium text-stone-700 dark:text-stone-300">Display name</span>
                            <input
                              value={reg.displayName}
                              onChange={(e) => setReg({ ...reg, displayName: e.target.value })}
                              className="w-full h-10 px-3 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-sm"
                            />
                          </label>
                          <label className="space-y-1.5 block">
                            <span className="text-xs font-medium text-stone-700 dark:text-stone-300">Phone number</span>
                            <input
                              value={reg.phone}
                              onChange={(e) => setReg({ ...reg, phone: e.target.value })}
                              placeholder="+234 800 000 0000"
                              className="w-full h-10 px-3 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-sm"
                            />
                          </label>
                        </div>
                      )}
                      <div className={`grid grid-cols-1 gap-3 ${filteredLocalities.length > 0 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
                        <label className="space-y-1.5 block">
                          <span className="text-xs font-medium text-stone-700 dark:text-stone-300">Country</span>
                          <select
                            value={reg.countryId}
                            onChange={(e) => setReg({ ...reg, countryId: e.target.value, admin1Id: '', cityId: '', localityId: '' })}
                            className="w-full h-10 px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm"
                          >
                            {options.countries.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                          </select>
                        </label>
                        <label className="space-y-1.5 block">
                          <span className="text-xs font-medium text-stone-700 dark:text-stone-300">State / Region</span>
                          <select
                            value={effectiveAdmin1Id}
                            onChange={(e) => setReg({ ...reg, admin1Id: e.target.value, cityId: '', localityId: '' })}
                            className="w-full h-10 px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm"
                          >
                            {filteredAdmin1.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                          </select>
                        </label>
                        <label className="space-y-1.5 block">
                          <span className="text-xs font-medium text-stone-700 dark:text-stone-300">LGA / City</span>
                          <select
                            value={effectiveCityId}
                            onChange={(e) => setReg({ ...reg, cityId: e.target.value, localityId: '' })}
                            className="w-full h-10 px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm"
                          >
                            {filteredCities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                          </select>
                        </label>
                        {filteredLocalities.length > 0 && (
                          <label className="space-y-1.5 block">
                            <span className="text-xs font-medium text-stone-700 dark:text-stone-300">Ward / Community (optional)</span>
                            <select
                              value={effectiveLocalityId}
                              onChange={(e) => setReg({ ...reg, localityId: e.target.value })}
                              className="w-full h-10 px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm"
                            >
                              <option value="">Select community…</option>
                              {filteredLocalities.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                            </select>
                          </label>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <label className="space-y-1.5 block">
                          <span className="text-xs font-medium text-stone-700 dark:text-stone-300">Age</span>
                          <input
                            type="number"
                            min={13}
                            max={110}
                            value={reg.age}
                            onChange={(e) => setReg({ ...reg, age: Number(e.target.value) })}
                            className="w-full h-10 px-3 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-sm tabular-nums"
                          />
                        </label>
                        <label className="space-y-1.5 block">
                          <span className="text-xs font-medium text-stone-700 dark:text-stone-300">Identity</span>
                          <select
                            value={reg.genderVoluntary}
                            onChange={(e) => setReg({ ...reg, genderVoluntary: e.target.value as any })}
                            className="w-full h-10 px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm"
                          >
                            <option value="Prefer not to say">Prefer not to say</option>
                            <option value="Female">Female</option>
                            <option value="Male">Male</option>
                            <option value="Non-binary">Non-binary</option>
                          </select>
                        </label>
                        <label className="space-y-1.5 block">
                          <span className="text-xs font-medium text-stone-700 dark:text-stone-300">Updates</span>
                          <select
                            value={reg.preferredChannel}
                            onChange={(e) => setReg({ ...reg, preferredChannel: e.target.value as any })}
                            className="w-full h-10 px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm"
                          >
                            <option value="email">Email</option>
                            <option value="whatsapp">WhatsApp</option>
                            <option value="sms">SMS</option>
                            <option value="push">Push</option>
                          </select>
                        </label>
                      </div>

                      <label className="space-y-1.5 block">
                        <span className="text-xs font-medium text-stone-700 dark:text-stone-300">What do you do?</span>
                        <input
                          value={reg.occupation}
                          onChange={(e) => setReg({ ...reg, occupation: e.target.value })}
                          placeholder="e.g., Creative director, Founder, Student"
                          className="w-full h-10 px-3 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-sm"
                        />
                      </label>

                      <label className="space-y-1.5 block">
                        <span className="text-xs font-medium text-stone-700 dark:text-stone-300">Tell us about yourself</span>
                        <textarea
                          rows={3}
                          maxLength={400}
                          value={reg.bio}
                          onChange={(e) => setReg({ ...reg, bio: e.target.value })}
                          placeholder="Share the kinds of drops, brands, or experiences you care about most…"
                          className="w-full p-3 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-sm resize-none"
                        />
                      </label>

                      <div className="flex items-center gap-3">
                        {!isCompletingOAuth && (
                          <button
                            type="button"
                            onClick={() => setStep(1)}
                            className="h-11 px-4 rounded-lg border border-stone-300 dark:border-stone-700 text-sm font-medium inline-flex items-center gap-1.5"
                          >
                            <ArrowLeft className="w-4 h-4" />
                            Back
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setStep(3)}
                          className="flex-1 h-11 rounded-lg text-white text-sm font-medium inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
                          style={{ backgroundColor: branding.primaryColor }}
                        >
                          <span>Interests & Preferences</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}

                  {step === 3 && (
                    <div className="space-y-5">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-stone-700 dark:text-stone-300">Your interests</span>
                          <span className="text-stone-400 tabular-nums">{reg.interests.length}/12</span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {options.interests.map((item) => {
                            const active = reg.interests.includes(item);
                            return (
                              <button
                                key={item}
                                type="button"
                                onClick={() => toggleChip('interests', item, 12)}
                                className="px-3 py-1.5 rounded-md border text-xs transition-colors inline-flex items-center gap-1"
                                style={
                                  active
                                    ? {
                                        backgroundColor: branding.primaryColor,
                                        borderColor: branding.primaryColor,
                                        color: '#ffffff',
                                      }
                                    : undefined
                                }
                              >
                                {active && <Check className="w-3 h-3" />}
                                {item}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-stone-700 dark:text-stone-300">What brings you here?</span>
                          <span className="text-stone-400 tabular-nums">{reg.goals.length}/6</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {MEMBER_GOAL_OPTIONS.map((goal) => {
                            const active = reg.goals.includes(goal);
                            return (
                              <button
                                key={goal}
                                type="button"
                                onClick={() => toggleChip('goals', goal, 6)}
                                className="px-3 py-2 rounded-lg border text-left text-xs transition-colors"
                                style={
                                  active
                                    ? {
                                        borderColor: branding.accentColor,
                                        backgroundColor: 'rgba(180,83,9,0.08)',
                                        fontWeight: 500,
                                      }
                                    : undefined
                                }
                              >
                                {goal}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {branding.enableReferrals && (
                        <label className="space-y-1.5 block">
                          <span className="text-xs font-medium text-stone-700 dark:text-stone-300">Referral code (optional)</span>
                          <input
                            value={reg.referralCode}
                            onChange={(e) => setReg({ ...reg, referralCode: e.target.value.toUpperCase() })}
                            placeholder="AXG-XXXX-0000"
                            className="w-full h-10 px-3 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-sm font-mono"
                          />
                        </label>
                      )}

                      <div className="space-y-2.5 pt-2 border-t border-stone-200 dark:border-stone-800 text-xs">
                        <label className="flex items-start gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={reg.marketingConsent}
                            onChange={(e) => setReg({ ...reg, marketingConsent: e.target.checked })}
                            className="mt-0.5 accent-stone-900 dark:accent-stone-100"
                          />
                          <span className="text-stone-600 dark:text-stone-400">
                            Send me curated drops, private partner offers, and winner announcements.
                          </span>
                        </label>
                        <label className="flex items-start gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={reg.analyticsConsent}
                            onChange={(e) => setReg({ ...reg, analyticsConsent: e.target.checked })}
                            className="mt-0.5 accent-stone-900 dark:accent-stone-100"
                          />
                          <span className="text-stone-600 dark:text-stone-400">
                            Allow anonymized personalization based on my location and interests.
                          </span>
                        </label>
                      </div>

                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setStep(2)}
                          className="h-11 px-4 rounded-lg border border-stone-300 dark:border-stone-700 text-sm font-medium inline-flex items-center gap-1.5"
                        >
                          <ArrowLeft className="w-4 h-4" />
                          Back
                        </button>
                        <button
                          type="submit"
                          disabled={busy}
                          className="flex-1 h-11 rounded-lg text-white text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
                          style={{ backgroundColor: branding.primaryColor }}
                        >
                          {busy
                            ? 'Saving profile…'
                            : isCompletingOAuth
                              ? 'Finish Profile Setup'
                              : 'Create My Account'}
                        </button>
                      </div>
                    </div>
                  )}
                </form>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
