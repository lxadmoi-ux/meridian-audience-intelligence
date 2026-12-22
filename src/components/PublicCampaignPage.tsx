import React, { useEffect, useState } from 'react';
import {
  Banknote,
  Bookmark,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Lock,
  Share2,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { fmtNum } from '../types/meridian';
import { getCampaignImage } from '../utils/dealImagery';
import { formatDealValue, useWhitelabel } from '../utils/whitelabel';
import { BrandMark } from './BrandMark';

interface PublicCampaignPageProps {
  slug: string;
}

const BOOKMARKS_KEY = 'argxi_saved_drops_v1';

interface GeoHierarchyOptions {
  countries: { id: string; name: string; isoAlpha2?: string }[];
  admin1: { id: string; parentId: string | null; name: string; label?: string }[];
  cities: { id: string; parentId: string | null; name: string; label?: string }[];
  localities: { id: string; parentId: string | null; name: string; label?: string }[];
}

const EMPTY_GEO_OPTIONS: GeoHierarchyOptions = {
  countries: [],
  admin1: [],
  cities: [],
  localities: [],
};

function safeLogoUrl(raw?: string | null): string | null {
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

export const PublicCampaignPage: React.FC<PublicCampaignPageProps> = ({ slug }) => {
  const { branding } = useWhitelabel();
  const [campaign, setCampaign] = useState<any | null>(null);
  const [cities, setCities] = useState<any[]>([]);
  const [geoOptions, setGeoOptions] = useState<GeoHierarchyOptions>(EMPTY_GEO_OPTIONS);
  const [interests, setInterests] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [submitResult, setSubmitResult] = useState<any | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<string | null>(null);
  const [drawProof, setDrawProof] = useState<any | null>(null);
  const [saved, setSaved] = useState<boolean>(() => {
    try {
      const raw = window.localStorage.getItem(BOOKMARKS_KEY);
      return raw ? JSON.parse(raw).includes(slug) : false;
    } catch {
      return false;
    }
  });

  const refCode = new URLSearchParams(window.location.search).get('ref') || '';

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '+234',
    countryId: 'ctry_ng',
    admin1Id: 'adm1_ng_lagos',
    cityId: 'city_lagos_ikeja',
    localityId: '',
    age: 24,
    interests: [] as string[],
    marketingConsent: false,
    guardianConsent: false,
    referralCode: refCode,
    bankName: '',
    bankCode: '',
    accountNumber: '',
    accountName: '',
    walletAddress: '',
  });

  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    fetch(`/api/public/campaigns/${encodeURIComponent(slug)}`)
      .then(async (r) => {
        if (!r.ok) throw new Error('Release not found');
        return r.json();
      })
      .then((res) => {
        setCampaign(res.campaign);
        setCities(res.geoCities || []);
        if (res.geoOptions) {
          setGeoOptions({
            countries: res.geoOptions.countries || [],
            admin1: res.geoOptions.admin1 || [],
            cities: res.geoOptions.cities || [],
            localities: res.geoOptions.localities || [],
          });
          const allowed = res.campaign?.eligibility?.allowedGeoIds || [];
          const countries = res.geoOptions.countries || [];
          const defaultCountry =
            countries.find((c: any) => allowed.includes(c.id))?.id ||
            countries[0]?.id ||
            'ctry_ng';
          const firstAdmin1 = (res.geoOptions.admin1 || []).find((a: any) => a.parentId === defaultCountry)?.id || '';
          const firstCity = (res.geoOptions.cities || []).find((ct: any) => ct.parentId === firstAdmin1)?.id || res.geoCities?.[0]?.id || '';
          setForm((prev) => ({
            ...prev,
            countryId: defaultCountry,
            admin1Id: firstAdmin1,
            cityId: firstCity,
            localityId: '',
          }));
        }
        setInterests(res.interests || []);
        if (res.campaign?.name) {
          document.title = `${res.campaign.name} — ${branding.brandName}`;
          const metaDesc = document.querySelector<HTMLMetaElement>("meta[name='description']");
          if (metaDesc && res.campaign.description) {
            metaDesc.content = res.campaign.description.slice(0, 155);
          }
        }
        if (res.campaign?.hasDrawProof) {
          fetch(`/api/public/campaigns/${encodeURIComponent(slug)}/draw-proof`)
            .then((r) => (r.ok ? r.json() : null))
            .then((proof) => proof && setDrawProof(proof))
            .catch(() => {});
        }
        if (refCode) {
          fetch(`/api/public/campaigns/${encodeURIComponent(slug)}/share-click`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ referralCode: refCode }),
          }).catch(() => {});
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [slug, branding.brandName]);

  const toggleSave = () => {
    try {
      const raw = window.localStorage.getItem(BOOKMARKS_KEY);
      const list: string[] = raw ? JSON.parse(raw) : [];
      const next = list.includes(slug) ? list.filter((x) => x !== slug) : [slug, ...list];
      window.localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(next));
      setSaved(next.includes(slug));
    } catch {
      setSaved((v) => !v);
    }
  };

  const handleShare = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: campaign?.name || branding.brandName, url });
        return;
      }
    } catch {
      // fall through
    }
    try {
      await navigator.clipboard.writeText(url);
      setShareMsg('Link copied');
      window.setTimeout(() => setShareMsg(null), 2200);
    } catch {
      setShareMsg('Copy unavailable');
    }
  };

  const toggleInterest = (item: string) => {
    setForm((p) => ({
      ...p,
      interests: p.interests.includes(item) ? p.interests.filter((x) => x !== item) : [...p.interests, item],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNeedsVerification(false);
    setSubmitting(true);
    try {
      const rail = campaign?.payoutRail;
      const bodyPayload: Record<string, any> = {
        firstName: form.firstName,
        lastName: form.lastName,
        email: form.email,
        phone: form.phone,
        countryId: form.countryId || undefined,
        admin1Id: form.admin1Id || undefined,
        cityId: form.cityId,
        localityId: form.localityId || undefined,
        age: form.age,
        interests: form.interests,
        marketingConsent: form.marketingConsent,
        guardianConsent: form.guardianConsent,
        referralCode: form.referralCode,
      };
      if (rail === 'fiat') {
        bodyPayload.payoutAccount = {
          preferredRail: 'fiat',
          fiatCurrency: campaign.payoutCurrency || 'USD',
          bankName: form.bankName.trim(),
          bankCode: form.bankCode.trim(),
          accountNumber: form.accountNumber.replace(/\s+/g, ''),
          accountName: form.accountName.trim() || `${form.firstName} ${form.lastName}`.trim(),
        };
      } else if (rail === 'crypto') {
        bodyPayload.payoutAccount = {
          preferredRail: 'crypto',
          cryptoAsset: campaign.payoutCurrency || 'USDT',
          cryptoNetwork: campaign.payoutNetwork || 'TRC20',
          walletAddress: form.walletAddress.trim(),
        };
      }
      const res = await fetch(`/api/public/campaigns/${encodeURIComponent(slug)}/enter`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });
      const json = await res.json();
      if (!res.ok) {
        if (json.code === 'VERIFICATION_REQUIRED') setNeedsVerification(true);
        throw new Error(json.error || 'Entry rejected by eligibility rules.');
      }
      setSubmitResult(json);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#0B0C0F] flex items-center justify-center text-sm text-stone-500">
        Loading release…
      </div>
    );
  }

  if (!campaign) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#0B0C0F] flex flex-col items-center justify-center p-6 text-center space-y-3">
        <h1 className="font-editorial text-2xl font-medium">Release Unavailable</h1>
        <p className="text-sm text-stone-500">{error || 'This release link is no longer active.'}</p>
        <a href="/" className="text-sm underline underline-offset-4">Return home</a>
      </div>
    );
  }

  const heroImage = getCampaignImage(campaign.slug || slug, campaign.category || '');
  const totalValueUsd = (campaign.rewards || []).reduce(
    (sum: number, r: any) => sum + Number(r.unitValueUsd || 0) * Number(r.quantity || 1),
    0
  );
  const endDate = campaign.endsAt ? new Date(campaign.endsAt) : null;
  const daysRemaining =
    endDate && !Number.isNaN(endDate.getTime())
      ? Math.max(0, Math.ceil((endDate.getTime() - Date.now()) / 86_400_000))
      : null;

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#0B0C0F] text-[#171717] dark:text-[#F5F5F4]">
      <header
        className={`sticky top-0 z-20 pt-safe border-b border-transparent glass-header-bar ${
          scrolled ? 'is-scrolled' : 'bg-transparent'
        }`}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <BrandMark as="a" href="/" size="sm" />
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleSave}
              className={`h-8 px-2.5 rounded-md border text-xs inline-flex items-center gap-1.5 transition-colors ${
                scrolled
                  ? 'border-stone-300/60 dark:border-white/15 bg-white/55 dark:bg-white/10 backdrop-blur-md hover:bg-white/80 dark:hover:bg-white/15'
                  : 'border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800'
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${saved ? 'fill-amber-500 text-amber-500' : ''}`} />
              <span className="hidden sm:inline">{saved ? 'Saved' : 'Save'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleShare()}
              className={`h-8 px-2.5 rounded-md border text-xs inline-flex items-center gap-1.5 transition-colors ${
                scrolled
                  ? 'border-stone-300/60 dark:border-white/15 bg-white/55 dark:bg-white/10 backdrop-blur-md hover:bg-white/80 dark:hover:bg-white/15'
                  : 'border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800'
              }`}
            >
              <Share2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{shareMsg || 'Share'}</span>
            </button>
            <a href="/" className="text-xs sm:text-sm text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white whitespace-nowrap">
              All Drops
            </a>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-8 py-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-7 space-y-8 animate-rise">
          <div className="aspect-4/3 rounded-xl overflow-hidden bg-stone-200 dark:bg-stone-900 shadow-sm">
            <img src={heroImage} alt={campaign.name} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500">
              <span className="capitalize">{campaign.category}</span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{campaign.status}</span>
              {branding.showEntryCounts && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{fmtNum(campaign.entryCount)} entered</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-medium">Free entry</span>
            </div>
            <h1 className="font-editorial text-3xl sm:text-4xl font-medium tracking-tight leading-tight">
              {campaign.name}
            </h1>
            <p className="text-sm sm:text-base text-stone-600 dark:text-stone-400 leading-relaxed">{campaign.description}</p>
          </div>

          {/* Eligibility & Schedule Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-5 border-y border-stone-200 dark:border-stone-800 text-xs tabular-nums">
            <div>
              <div className="text-stone-500">Reward Pool</div>
              <div className="font-semibold text-sm mt-1" style={{ color: branding.accentColor }}>
                {branding.showPrizePools ? formatDealValue(totalValueUsd, branding.currencyCode) : 'Verified gift'}
              </div>
            </div>
            <div>
              <div className="text-stone-500">Closing Date</div>
              <div className="font-semibold text-sm mt-1">
                {endDate ? endDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'Open'}
              </div>
              {daysRemaining !== null && (
                <div className="text-[11px] text-stone-500">{daysRemaining}d remaining</div>
              )}
            </div>
            <div>
              <div className="text-stone-500">Age Eligibility</div>
              <div className="font-semibold text-sm mt-1">
                Ages {campaign.eligibility.minAge}–{campaign.eligibility.maxAge}
              </div>
            </div>
            <div>
              <div className="text-stone-500">Organizer</div>
              <div className="font-semibold text-sm mt-1 truncate">{campaign.organizationName || branding.brandName}</div>
            </div>
          </div>

          {/* Capacity Auto-Close & Fairness Algorithm Summary */}
          <div className="space-y-3 text-xs">
            {campaign.closeOnMaxEntries && campaign.maxEntries > 0 && (
              <div className="p-4 rounded-xl bg-white dark:bg-[#111216] border border-stone-200 dark:border-stone-800 space-y-2 tabular-nums">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-stone-900 dark:text-stone-100">
                    Pool Capacity · {fmtNum(campaign.entryCount)} / {fmtNum(campaign.maxEntries)} joined
                  </span>
                  <span className="text-stone-500">
                    {campaign.spotsRemaining === 0 || campaign.status === 'ended'
                      ? 'Closed at capacity'
                      : `${fmtNum(campaign.spotsRemaining ?? Math.max(0, campaign.maxEntries - campaign.entryCount))} spots left · closes automatically when full`}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.min(100, campaign.fillPct ?? Math.round((campaign.entryCount / campaign.maxEntries) * 100))}%`,
                      backgroundColor: branding.accentColor,
                    }}
                  />
                </div>
              </div>
            )}

            {campaign.drawPolicySummary && (
              <div className="p-4 rounded-xl bg-white dark:bg-[#111216] border border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: branding.accentColor }} />
                  <div>
                    <div className="font-semibold text-stone-900 dark:text-stone-100">
                      Fair Draw Policy · {campaign.drawPolicySummary.winnerCount} Winner{campaign.drawPolicySummary.winnerCount === 1 ? '' : 's'}
                    </div>
                    <div className="text-stone-500 mt-0.5">
                      {campaign.drawPolicySummary.modeLabel}
                      {campaign.drawPolicySummary.guaranteeZeroWinRegions ? ' · Zero-win region guarantee' : ''}
                      {campaign.drawPolicySummary.winnerCooldownDays > 0
                        ? ` · ${campaign.drawPolicySummary.winnerCooldownDays}d repeat-win cooldown`
                        : ''}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleShare()}
                  className="h-8 px-3 rounded-lg border border-stone-300 dark:border-stone-700 font-medium inline-flex items-center gap-1.5 hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>{shareMsg || 'Share Pool'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Verified Provably Fair Draw Proof (public, anonymized, zero PII) */}
          {drawProof?.drawRuns?.length > 0 && (
            <section className="p-5 rounded-xl bg-white dark:bg-[#111216] border border-stone-200 dark:border-stone-800 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold">Verified Draw Proof</h2>
                  <p className="text-stone-500 mt-0.5">Cryptographically verifiable batch audit (participant PII withheld).</p>
                </div>
                <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                  {drawProof.drawRuns[0].id}
                </span>
              </div>
              {drawProof.drawRuns.slice(0, 2).map((run: any) => (
                <div key={run.id} className="space-y-2.5 pt-3 border-t border-stone-100 dark:border-stone-800">
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-stone-500 tabular-nums">
                    <span>Pool: <strong className="text-stone-900 dark:text-stone-100">{run.eligiblePoolSize}</strong></span>
                    <span>Winners: <strong className="text-stone-900 dark:text-stone-100">{run.winnerCountSelected}</strong></span>
                    <span>Regions: <strong className="text-stone-900 dark:text-stone-100">{run.fairnessMetrics?.distinctRegionsAwarded ?? 0}</strong></span>
                    <span>Zero-win regions: <strong className="text-emerald-700 dark:text-emerald-400">{run.fairnessMetrics?.zeroWinRegionWinners ?? 0}</strong></span>
                    <span>Newcomers: <strong className="text-stone-900 dark:text-stone-100">{run.fairnessMetrics?.newUserWinners ?? 0}</strong></span>
                  </div>
                  <div className="font-mono text-[10px] text-stone-500 break-all">
                    SHA-256 Seed Commitment: {run.seedCommitment}
                  </div>
                  <div className="divide-y divide-stone-100 dark:divide-stone-800/70">
                    {(run.winners || []).slice(0, 12).map((w: any) => (
                      <div key={`${run.id}-${w.drawOrder}`} className="py-1.5 flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium text-stone-800 dark:text-stone-200">
                          #{w.drawOrder} {w.winnerInitials} · {w.regionName}
                        </span>
                        <span className="text-stone-500">{w.rewardTitle}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </section>
          )}

          {(campaign.payoutRail === 'fiat' || campaign.payoutRail === 'crypto') && (
            <div className="p-4 rounded-xl bg-white dark:bg-[#111216] border border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                {campaign.payoutRail === 'crypto' ? (
                  <Wallet className="w-4 h-4 text-indigo-500 shrink-0" />
                ) : (
                  <Banknote className="w-4 h-4 text-emerald-600 shrink-0" />
                )}
                <div>
                  <div className="font-semibold text-stone-900 dark:text-stone-100">
                    {campaign.payoutRail === 'crypto'
                      ? `Crypto Pool · ${campaign.payoutCurrency || 'USDT'} (${campaign.payoutNetwork || 'TRC20'})`
                      : `Bank Payout Pool · ${campaign.payoutCurrency || 'USD'}`}
                  </div>
                  <div className="text-stone-500 mt-0.5">
                    {campaign.autoSettleOnEnd
                      ? 'Winners are automatically credited when this poll closes.'
                      : 'Submit your payout destination before entering.'}
                  </div>
                </div>
              </div>
              <span className={`font-semibold px-2.5 py-1 rounded-full text-[11px] ${
                campaign.poolFundingStatus === 'funded'
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
              }`}>
                {campaign.poolFundingStatus === 'funded'
                  ? `Pool Funded${campaign.poolFundedAmount ? ` · ${fmtNum(campaign.poolFundedAmount)} ${campaign.poolFundingCurrency || campaign.payoutCurrency}` : ''}`
                  : 'Awaiting Funding'}
              </span>
            </div>
          )}

          {/* Reward Tier Breakdown */}
          {campaign.rewards?.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold">Included Rewards</h2>
              <div className="divide-y divide-stone-200 dark:divide-stone-800 border-y border-stone-200 dark:border-stone-800">
                {campaign.rewards.map((r: any) => (
                  <div key={r.id} className="py-3.5 flex items-center justify-between text-sm">
                    <div>
                      <div className="font-medium">{r.title}</div>
                      <div className="text-xs text-stone-500 capitalize">
                        {r.tier} · {r.quantity} available · {String(r.rewardType || '').replace(/_/g, ' ')}
                      </div>
                    </div>
                    {branding.showPrizePools && (
                      <div className="font-semibold tabular-nums" style={{ color: branding.accentColor }}>
                        {formatDealValue(r.unitValueUsd, branding.currencyCode)}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Optional Disclosure / Support */}
          {(branding.freeParticipationDisclosure?.trim() || branding.supportEmail) && (
            <section className="p-5 rounded-xl bg-white dark:bg-[#111216] border border-stone-200 dark:border-stone-800 space-y-2.5 text-xs text-stone-600 dark:text-stone-400">
              {branding.freeParticipationDisclosure?.trim() && (
                <p className="leading-relaxed">{branding.freeParticipationDisclosure}</p>
              )}
              {branding.supportEmail && (
                <a href={`mailto:${branding.supportEmail}`} className="inline-block underline underline-offset-4 text-[11px]">
                  Support: {branding.supportEmail}
                </a>
              )}
            </section>
          )}

          {/* FAQ */}
          {(branding.faqItems || []).length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold">Questions &amp; Answers</h2>
              <div className="divide-y divide-stone-200 dark:divide-stone-800 border-y border-stone-200 dark:border-stone-800">
                {branding.faqItems.slice(0, 4).map((item) => {
                  const open = openFaq === item.id;
                  return (
                    <div key={item.id}>
                      <button
                        type="button"
                        onClick={() => setOpenFaq(open ? null : item.id)}
                        className="w-full py-3.5 flex items-center justify-between text-left text-xs font-medium"
                      >
                        <span>{item.question}</span>
                        <ChevronDown className={`w-4 h-4 text-stone-400 transition-transform ${open ? 'rotate-180' : ''}`} />
                      </button>
                      {open && <div className="pb-3.5 text-xs text-stone-500 leading-relaxed">{item.answer}</div>}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* Sticky Participation Panel */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 animate-rise stagger-2">
          {submitResult ? (
            <div className="p-8 rounded-xl bg-white dark:bg-[#111216] border border-stone-200 dark:border-stone-800 space-y-4">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-semibold">
                <CheckCircle2 className="w-5 h-5" />
                <span>Entry Recorded ({submitResult.status})</span>
              </div>
              <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                Reference ID{' '}
                <code className="font-mono font-semibold text-stone-900 dark:text-stone-100">{submitResult.entryId}</code>.
                We&apos;ll notify you with updates.
              </p>
              {submitResult.referralCode && branding.enableReferrals && (
                <div className="pt-4 border-t border-stone-200 dark:border-stone-800 space-y-1 text-xs">
                  <div className="font-semibold">Share your referral link</div>
                  <code className="block font-mono select-all break-all" style={{ color: branding.accentColor }}>
                    {window.location.origin}{submitResult.shareUrl}
                  </code>
                </div>
              )}
              <a
                href="/"
                className="inline-block text-xs underline underline-offset-4 text-stone-500 hover:text-stone-900 dark:hover:text-white pt-2"
              >
                Explore more drops
              </a>
            </div>
          ) : campaign.status === 'ended' ? (
            <div className="p-8 rounded-xl bg-white dark:bg-[#111216] border border-stone-200 dark:border-stone-800 space-y-4">
              <div className="flex items-center gap-2 font-semibold text-stone-900 dark:text-stone-100">
                <Lock className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                <span>
                  {campaign.closedReason === 'capacity_reached'
                    ? 'Pool Closed — Capacity Reached'
                    : 'Pool Closed'}
                </span>
              </div>
              <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                {campaign.closedReason === 'capacity_reached'
                  ? `All ${fmtNum(campaign.maxEntries)} participant spots have been filled and entries are now locked.`
                  : 'This release is no longer accepting new entries.'}
                {drawProof?.drawRuns?.length > 0
                  ? ' Scroll left to inspect the verified draw proof and anonymized winner spread.'
                  : ''}
              </p>
              <a
                href="/"
                className="inline-flex h-10 px-4 rounded-lg text-white text-xs font-medium items-center"
                style={{ backgroundColor: branding.primaryColor }}
              >
                Explore Open Drops
              </a>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="p-6 sm:p-7 rounded-xl bg-white dark:bg-[#111216] border border-stone-200 dark:border-stone-800 space-y-4 text-xs shadow-sm"
            >
              <div>
                <h2 className="font-editorial text-2xl font-medium">Enter Release</h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input required placeholder="First name" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} className="h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-transparent text-sm" />
                <input required placeholder="Last name" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} className="h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-transparent text-sm" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input required type="email" placeholder="Email address" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-transparent text-sm" />
                <input required placeholder="Phone number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-transparent text-sm" />
              </div>
              {geoOptions.countries.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <select
                      aria-label="Country"
                      value={form.countryId}
                      onChange={(e) => {
                        const cid = e.target.value;
                        const nextAdmin1 = geoOptions.admin1.find((a) => a.parentId === cid)?.id || '';
                        const nextCity = geoOptions.cities.find((ct) => ct.parentId === nextAdmin1)?.id || '';
                        setForm((p) => ({ ...p, countryId: cid, admin1Id: nextAdmin1, cityId: nextCity, localityId: '' }));
                      }}
                      className="h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm"
                    >
                      {geoOptions.countries.map((co) => (
                        <option key={co.id} value={co.id}>{co.name}</option>
                      ))}
                    </select>
                    <select
                      aria-label="State or region"
                      value={form.admin1Id}
                      onChange={(e) => {
                        const a1 = e.target.value;
                        const nextCity = geoOptions.cities.find((ct) => ct.parentId === a1)?.id || '';
                        setForm((p) => ({ ...p, admin1Id: a1, cityId: nextCity, localityId: '' }));
                      }}
                      className="h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm"
                    >
                      {geoOptions.admin1
                        .filter((a) => a.parentId === form.countryId)
                        .map((a) => (
                          <option key={a.id} value={a.id}>{a.name}</option>
                        ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <select
                      required
                      aria-label="LGA or city"
                      value={form.cityId}
                      onChange={(e) => setForm((p) => ({ ...p, cityId: e.target.value, localityId: '' }))}
                      className="sm:col-span-2 h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm"
                    >
                      {geoOptions.cities
                        .filter((ct) => ct.parentId === form.admin1Id)
                        .map((ct) => (
                          <option key={ct.id} value={ct.id}>{ct.name}</option>
                        ))}
                    </select>
                    <input
                      required
                      type="number"
                      min={13}
                      max={100}
                      value={form.age}
                      onChange={(e) => setForm({ ...form, age: Number(e.target.value) })}
                      placeholder="Age"
                      className="h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-transparent text-sm tabular-nums"
                    />
                  </div>
                  {geoOptions.localities.some((l) => l.parentId === form.cityId) && (
                    <select
                      aria-label="Ward or community"
                      value={form.localityId}
                      onChange={(e) => setForm((p) => ({ ...p, localityId: e.target.value }))}
                      className="w-full h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm"
                    >
                      <option value="">Ward / Community (optional)</option>
                      {geoOptions.localities
                        .filter((l) => l.parentId === form.cityId)
                        .map((l) => (
                          <option key={l.id} value={l.id}>{l.name}</option>
                        ))}
                    </select>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <select value={form.cityId} onChange={(e) => setForm({ ...form, cityId: e.target.value })} className="sm:col-span-2 h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm">
                    {cities.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </select>
                  <input required type="number" min={13} max={100} value={form.age} onChange={(e) => setForm({ ...form, age: Number(e.target.value) })} placeholder="Age" className="h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-transparent text-sm tabular-nums" />
                </div>
              )}
              <div className="space-y-1.5">
                <span className="font-medium text-stone-600 dark:text-stone-300">Interests (optional)</span>
                <div className="flex flex-wrap gap-1.5">
                  {interests.slice(0, 8).map((item) => {
                    const active = form.interests.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleInterest(item)}
                        className="px-2.5 py-1 rounded border transition-colors"
                        style={
                          active
                            ? { backgroundColor: branding.primaryColor, borderColor: branding.primaryColor, color: '#fff' }
                            : undefined
                        }
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
              </div>
              {campaign.payoutRail === 'fiat' && (
                <div className="p-3.5 rounded-lg bg-stone-50 dark:bg-[#0B0C0F] border border-stone-200 dark:border-stone-800 space-y-2.5">
                  <div className="flex items-center gap-1.5 font-semibold text-stone-800 dark:text-stone-200">
                    <Banknote className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Bank Details Required ({campaign.payoutCurrency || 'USD'})</span>
                  </div>
                  <p className="text-[11px] text-stone-500">Saved so you can be credited automatically if you win.</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input required placeholder="Bank name" value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} className="h-9 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-xs" />
                    <input required placeholder="Bank / routing code" value={form.bankCode} onChange={(e) => setForm({ ...form, bankCode: e.target.value })} className="h-9 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-xs" />
                    <input required placeholder="Account number" value={form.accountNumber} onChange={(e) => setForm({ ...form, accountNumber: e.target.value })} className="h-9 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-xs tabular-nums" />
                    <input placeholder="Account holder name" value={form.accountName} onChange={(e) => setForm({ ...form, accountName: e.target.value })} className="h-9 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-xs" />
                  </div>
                </div>
              )}
              {campaign.payoutRail === 'crypto' && (
                <div className="p-3.5 rounded-lg bg-stone-50 dark:bg-[#0B0C0F] border border-stone-200 dark:border-stone-800 space-y-2.5">
                  <div className="flex items-center gap-1.5 font-semibold text-stone-800 dark:text-stone-200">
                    <Wallet className="w-3.5 h-3.5 text-indigo-500" />
                    <span>{campaign.payoutCurrency || 'USDT'} Wallet Required ({campaign.payoutNetwork || 'TRC20'})</span>
                  </div>
                  <p className="text-[11px] text-stone-500">Provide your {campaign.payoutNetwork || 'TRC20'} address before joining for automatic payout.</p>
                  <input
                    required
                    placeholder={`Enter your ${campaign.payoutNetwork || 'TRC20'} wallet address`}
                    value={form.walletAddress}
                    onChange={(e) => setForm({ ...form, walletAddress: e.target.value })}
                    className="w-full h-9 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-xs font-mono"
                  />
                </div>
              )}
              {form.referralCode && (
                <div className="text-stone-500">Referral applied: <code className="font-mono font-medium">{form.referralCode}</code></div>
              )}
              <label className="flex items-start gap-2 pt-1 cursor-pointer">
                <input type="checkbox" checked={form.marketingConsent} onChange={(e) => setForm({ ...form, marketingConsent: e.target.checked })} className="mt-0.5 accent-stone-900" />
                <span className="text-stone-600 dark:text-stone-400">I opt in to release updates and partner offers (withdraw anytime).</span>
              </label>
              {error && (
                <div className="p-3 rounded-md bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 space-y-2">
                  <div>{error}</div>
                  {needsVerification && (
                    <a
                      href="/"
                      className="inline-block font-semibold underline underline-offset-4 hover:opacity-80"
                    >
                      Sign in &amp; verify on the portal
                    </a>
                  )}
                </div>
              )}
              <button
                type="submit"
                disabled={submitting || ((campaign.payoutRail === 'fiat' || campaign.payoutRail === 'crypto') && campaign.poolFundingStatus !== 'funded')}
                className="w-full h-11 rounded-md text-white text-sm font-medium hover:opacity-90 disabled:opacity-50 btn-press"
                style={{ backgroundColor: branding.primaryColor }}
              >
                {submitting
                  ? 'Submitting…'
                  : (campaign.payoutRail === 'fiat' || campaign.payoutRail === 'crypto') && campaign.poolFundingStatus !== 'funded'
                    ? 'Awaiting Pool Funding'
                    : 'Enter Now'}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
};
