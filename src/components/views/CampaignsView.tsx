import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, Coins, Copy, ExternalLink, Landmark, ListChecks, Plus, RefreshCw, Scale, Send, ShieldCheck, SlidersHorizontal, Trash2, Wallet, X } from 'lucide-react';
import { apiRequest } from '../../utils/meridianApi';
import { fmtNum, fmtUsd, statusColorClass } from '../../types/meridian';

interface CampaignsViewProps {
  orgId: string;
  permissions: string[];
  prefillDraft?: {
    name: string;
    budgetUsd: number;
    durationDays: number;
    targetGeoIds: string[];
    payoutRail?: 'fiat' | 'crypto' | 'none';
    payoutCurrency?: string;
    payoutNetwork?: string;
  } | null;
  onClearPrefill?: () => void;
}

const CATEGORIES = ['Giveaway', 'Sweepstakes', 'Referral', 'Reward', 'Registration', 'Waitlist', 'Ambassador', 'Community', 'Location Promotion', 'Survey', 'Quiz', 'Engagement'];

const GEO_CHOICES = [
  { id: 'ctry_ng', label: 'Nigeria' },
  { id: 'ctry_gh', label: 'Ghana' },
  { id: 'ctry_ke', label: 'Kenya' },
  { id: 'ctry_za', label: 'South Africa' },
  { id: 'ctry_eg', label: 'Egypt' },
  { id: 'ctry_gb', label: 'United Kingdom' },
  { id: 'ctry_de', label: 'Germany' },
  { id: 'ctry_fr', label: 'France' },
  { id: 'ctry_us', label: 'United States' },
  { id: 'ctry_ca', label: 'Canada' },
  { id: 'ctry_br', label: 'Brazil' },
  { id: 'ctry_in', label: 'India' },
];

const ACTION_CHOICES = [
  { key: 'registration', label: 'Registration' },
  { key: 'email_verify', label: 'Email Verify' },
  { key: 'phone_verify', label: 'Phone Verify' },
  { key: 'referral_share', label: 'Referral Share' },
  { key: 'survey_answer', label: 'Survey Response' },
];

interface RewardTierDraft {
  tier: string;
  rewardType: string;
  title: string;
  unitValueUsd: number;
  quantity: number;
}

const DEFAULT_FIAT_CURRENCIES = ['USD', 'NGN', 'GBP', 'EUR', 'GHS', 'KES', 'ZAR', 'CAD'];
const DEFAULT_CRYPTO_ASSETS = ['USDT', 'USDC', 'BTC', 'ETH', 'SOL'];
const DEFAULT_CRYPTO_NETWORKS = ['TRC20', 'ERC20', 'BEP20', 'SOL', 'BASE', 'POLYGON', 'BTC'];

type DrawMode = 'balanced_equity' | 'zero_win_region' | 'new_user_priority' | 'win_drought' | 'uniform';

const DRAW_MODE_OPTIONS: { value: DrawMode; label: string; desc: string }[] = [
  { value: 'balanced_equity', label: 'Balanced Equity (Recommended)', desc: 'Combines zero-win region boost, newcomer boost & win-drought anti-fatigue.' },
  { value: 'zero_win_region', label: 'Location Growth (Zero-Win Regions)', desc: 'Heavily prioritizes states/cities/countries with 0 prior wins to spark regional growth.' },
  { value: 'new_user_priority', label: 'New Member Priority', desc: 'Favors recently joined participants inside the newcomer window.' },
  { value: 'win_drought', label: 'Anti-Fatigue (Win Drought)', desc: 'Favors members who have never won or waited the longest since their last win.' },
  { value: 'uniform', label: 'Uniform Random (CSPRNG)', desc: 'Equal chance for every qualified entrant using cryptographic randomness.' },
];

interface DrawPolicyDraft {
  mode: DrawMode;
  winnerCount: number;
  regionGranularity: 'country' | 'admin1' | 'city';
  zeroWinRegionBoost: number;
  newUserBoost: number;
  newUserWindowDays: number;
  droughtBoost: number;
  droughtWindowDays: number;
  winnerCooldownDays: number;
  maxWinsPerRegion: number | null;
  guaranteeZeroWinRegions: boolean;
}

const DEFAULT_DRAW_DRAFT: DrawPolicyDraft = {
  mode: 'balanced_equity',
  winnerCount: 3,
  regionGranularity: 'admin1',
  zeroWinRegionBoost: 2.5,
  newUserBoost: 1.8,
  newUserWindowDays: 30,
  droughtBoost: 2.2,
  droughtWindowDays: 60,
  winnerCooldownDays: 14,
  maxWinsPerRegion: null,
  guaranteeZeroWinRegions: true,
};

function isSafeHttpUrl(raw?: string | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export const CampaignsView: React.FC<CampaignsViewProps> = ({
  orgId,
  permissions,
  prefillDraft,
  onClearPrefill,
}) => {
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [segments, setSegments] = useState<any[]>([]);
  const [geoChoices, setGeoChoices] = useState<{ id: string; label: string }[]>(GEO_CHOICES);
  const [payoutOpts, setPayoutOpts] = useState<{
    enabledRails: ('fiat' | 'crypto')[];
    defaultRail: 'fiat' | 'crypto';
    fiatCurrencies: string[];
    cryptoAssets: string[];
    cryptoNetworks: string[];
  }>({
    enabledRails: ['fiat', 'crypto'],
    defaultRail: 'fiat',
    fiatCurrencies: DEFAULT_FIAT_CURRENCIES,
    cryptoAssets: DEFAULT_CRYPTO_ASSETS,
    cryptoNetworks: DEFAULT_CRYPTO_NETWORKS,
  });
  const [showWizard, setShowWizard] = useState(false);
  const [step, setStep] = useState(1);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeDrawerCamp, setActiveDrawerCamp] = useState<any | null>(null);
  const [drawerData, setDrawerData] = useState<{ entries: any[]; winners: any[] } | null>(null);
  const [entryFilter, setEntryFilter] = useState('');
  const [payoutBusyId, setPayoutBusyId] = useState<string | null>(null);
  const [fundCamp, setFundCamp] = useState<any | null>(null);
  const [fundForm, setFundForm] = useState<{
    mode: 'openpay' | 'escrow_confirmed';
    amount: number;
    currency: string;
    fundingReference: string;
    activateAfterFunding: boolean;
  }>({
    mode: 'openpay',
    amount: 1500,
    currency: 'USD',
    fundingReference: '',
    activateAfterFunding: true,
  });
  const [fundingBusy, setFundingBusy] = useState(false);
  const [settlingId, setSettlingId] = useState<string | null>(null);
  const [drawModalCamp, setDrawModalCamp] = useState<any | null>(null);
  const [drawDraft, setDrawDraft] = useState<DrawPolicyDraft>(DEFAULT_DRAW_DRAFT);
  const [drawAutoClose, setDrawAutoClose] = useState(true);
  const [drawSim, setDrawSim] = useState<any | null>(null);
  const [drawBusy, setDrawBusy] = useState(false);
  const [drawerRuns, setDrawerRuns] = useState<any[]>([]);

  const [wizard, setWizard] = useState({
    name: '',
    sponsorName: '',
    description: '',
    category: 'Giveaway',
    segmentId: '',
    budgetUsd: 5000,
    payoutRail: 'fiat' as 'fiat' | 'crypto' | 'none',
    payoutCurrency: 'USD',
    payoutNetwork: 'TRC20',
    autoSettleOnEnd: true,
    closeOnMaxEntries: true,
    drawPolicy: { ...DEFAULT_DRAW_DRAFT } as DrawPolicyDraft,
    durationDays: 30,
    maxEntries: 5000,
    minAge: 18,
    maxAge: 60,
    guardianConsentUnder18: false,
    requireVerification: true,
    requireMarketingConsent: true,
    allowedGeoIds: ['ctry_ng'] as string[],
    requiredActions: ['registration', 'email_verify'] as string[],
    rewards: [
      { tier: 'Grand Prize', rewardType: 'Cash', title: 'Grand Prize Pool', unitValueUsd: 500, quantity: 3 },
    ] as RewardTierDraft[],
    status: 'active',
  });

  const canWrite = permissions.includes('campaigns:write');

  const load = async () => {
    const res = await apiRequest(`/api/campaigns?orgId=${encodeURIComponent(orgId)}`);
    setCampaigns(res.campaigns || []);
  };

  useEffect(() => {
    load().catch(() => {});
    apiRequest(`/api/segments?orgId=${encodeURIComponent(orgId)}`)
      .then((res) => setSegments(res.segments || []))
      .catch(() => {});
    fetch('/api/public/onboarding-options')
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (Array.isArray(res?.countries) && res.countries.length > 0) {
          setGeoChoices(res.countries.map((c: any) => ({ id: c.id, label: c.name })));
        }
      })
      .catch(() => {});
    fetch('/api/public/payout-options')
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (Array.isArray(res?.enabledRails)) {
          setPayoutOpts({
            enabledRails: res.enabledRails,
            defaultRail: res.defaultRail === 'crypto' ? 'crypto' : 'fiat',
            fiatCurrencies: res.fiatCurrencies?.length ? res.fiatCurrencies : DEFAULT_FIAT_CURRENCIES,
            cryptoAssets: res.cryptoAssets?.length ? res.cryptoAssets : DEFAULT_CRYPTO_ASSETS,
            cryptoNetworks: res.cryptoNetworks?.length ? res.cryptoNetworks : DEFAULT_CRYPTO_NETWORKS,
          });
        }
      })
      .catch(() => {});
  }, [orgId]);

  useEffect(() => {
    if (prefillDraft) {
      const nextRail = prefillDraft.payoutRail || 'fiat';
      setWizard((prev) => ({
        ...prev,
        name: prefillDraft.name,
        budgetUsd: prefillDraft.budgetUsd,
        durationDays: prefillDraft.durationDays,
        payoutRail: nextRail,
        payoutCurrency: prefillDraft.payoutCurrency || (nextRail === 'crypto' ? 'USDT' : 'USD'),
        payoutNetwork: prefillDraft.payoutNetwork || 'TRC20',
        allowedGeoIds: prefillDraft.targetGeoIds.length ? prefillDraft.targetGeoIds : prev.allowedGeoIds,
      }));
      setStep(1);
      setShowWizard(true);
      onClearPrefill?.();
    }
  }, [prefillDraft]);

  const loadDrawer = async (camp: any, status = entryFilter) => {
    const [res, runsRes] = await Promise.all([
      apiRequest(`/api/campaigns/${camp.id}/entries${status ? `?status=${encodeURIComponent(status)}` : ''}`),
      apiRequest(`/api/campaigns/${camp.id}/draw-runs`).catch(() => ({ drawRuns: [] })),
    ]);
    setDrawerData(res);
    setDrawerRuns(runsRes.drawRuns || []);
  };

  const openDrawer = async (camp: any) => {
    setActiveDrawerCamp(camp);
    setEntryFilter('');
    setDrawerData(null);
    setDrawerRuns([]);
    await loadDrawer(camp, '');
  };

  const copyPoolLink = async (camp: any) => {
    const url = `${window.location.origin}/c/${encodeURIComponent(camp.slug)}`;
    try {
      await navigator.clipboard.writeText(url);
      setNotice(`Copied shareable pool link: ${url}`);
    } catch {
      setNotice(`Share link: ${url}`);
    }
  };

  const openDrawModal = (camp: any) => {
    setDrawModalCamp(camp);
    setDrawAutoClose(camp.closeOnMaxEntries !== false);
    setDrawSim(null);
    setDrawDraft({
      ...DEFAULT_DRAW_DRAFT,
      ...(camp.drawPolicy || {}),
    });
  };

  const runDrawSimulation = async () => {
    if (!drawModalCamp) return;
    setDrawBusy(true);
    try {
      const res = await apiRequest(`/api/campaigns/${drawModalCamp.id}/simulate-draw`, {
        method: 'POST',
        body: JSON.stringify({ ...drawDraft, iterations: 80 }),
      });
      setDrawSim(res.simulation);
    } catch (err) {
      setNotice((err as Error).message);
    } finally {
      setDrawBusy(false);
    }
  };

  const saveDrawPolicy = async () => {
    if (!drawModalCamp) return;
    setDrawBusy(true);
    try {
      await apiRequest(`/api/campaigns/${drawModalCamp.id}/draw-policy`, {
        method: 'PATCH',
        body: JSON.stringify({ ...drawDraft, closeOnMaxEntries: drawAutoClose }),
      });
      setNotice(`Saved draw policy (${drawDraft.mode.replace(/_/g, ' ')}, ${drawDraft.winnerCount} winners) for "${drawModalCamp.name}".`);
      await load();
    } catch (err) {
      setNotice((err as Error).message);
    } finally {
      setDrawBusy(false);
    }
  };

  const executeFairDraw = async () => {
    if (!drawModalCamp) return;
    setDrawBusy(true);
    try {
      const res = await apiRequest(`/api/campaigns/${drawModalCamp.id}/select-winners`, {
        method: 'POST',
        body: JSON.stringify({ count: drawDraft.winnerCount, policyOverride: drawDraft }),
      });
      const m = res.drawRun?.fairnessMetrics;
      setNotice(
        `Drafted ${res.winners?.length || 0} winner(s) via ${drawDraft.mode.replace(/_/g, ' ')}` +
          (m ? ` · ${m.distinctRegionsAwarded} region(s), ${m.zeroWinRegionWinners} zero-win region, ${m.newUserWinners} newcomer(s).` : '.')
      );
      setDrawModalCamp(null);
      await load();
      if (activeDrawerCamp?.id === drawModalCamp.id) {
        await loadDrawer(drawModalCamp, entryFilter);
      }
    } catch (err) {
      setNotice((err as Error).message);
    } finally {
      setDrawBusy(false);
    }
  };

  const updateWinnerStatus = async (winnerId: string, claimStatus: 'pending' | 'verified' | 'fulfilled') => {
    if (!activeDrawerCamp) return;
    await apiRequest(`/api/campaigns/${activeDrawerCamp.id}/winners/${winnerId}`, {
      method: 'PATCH',
      body: JSON.stringify({ claimStatus }),
    });
    await loadDrawer(activeDrawerCamp, entryFilter);
    await load();
  };

  const sendWinnerPayout = async (winnerId: string) => {
    if (!activeDrawerCamp) return;
    setPayoutBusyId(winnerId);
    try {
      const res = await apiRequest(`/api/campaigns/${activeDrawerCamp.id}/winners/${winnerId}/payout`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setNotice(
        res.requiresApproval
          ? 'Payout queued for approval in Payouts & OpenPay.'
          : res.idempotent
            ? 'Payout was already completed.'
            : `Payout submitted (${res.payout?.amount} ${res.payout?.currency}).`
      );
      await loadDrawer(activeDrawerCamp, entryFilter);
      await load();
    } catch (err) {
      setNotice((err as Error).message);
      await loadDrawer(activeDrawerCamp, entryFilter);
    } finally {
      setPayoutBusyId(null);
    }
  };

  const sendBulkPayouts = async () => {
    if (!activeDrawerCamp) return;
    setPayoutBusyId('bulk');
    try {
      const res = await apiRequest(`/api/campaigns/${activeDrawerCamp.id}/payouts/bulk`, { method: 'POST' });
      setNotice(`Batch payout submitted: ${res.summary?.created || 0} created, ${res.summary?.skipped || 0} skipped.`);
      await loadDrawer(activeDrawerCamp, entryFilter);
      await load();
    } catch (err) {
      setNotice((err as Error).message);
    } finally {
      setPayoutBusyId(null);
    }
  };

  const toggleGeo = (id: string) => {
    setWizard((prev) => ({
      ...prev,
      allowedGeoIds: prev.allowedGeoIds.includes(id)
        ? prev.allowedGeoIds.filter((x) => x !== id)
        : [...prev.allowedGeoIds, id],
    }));
  };

  const toggleAction = (key: string) => {
    setWizard((prev) => ({
      ...prev,
      requiredActions: prev.requiredActions.includes(key)
        ? prev.requiredActions.filter((x) => x !== key)
        : [...prev.requiredActions, key],
    }));
  };

  const openFundModal = (camp: any, suggestedAmount?: number) => {
    const rewardTotal = (camp.rewards || []).reduce(
      (sum: number, r: any) => sum + Number(r.payoutAmount ?? r.unitValueUsd ?? 0) * Number(r.quantity || 1),
      0
    );
    setFundCamp(camp);
    setFundForm({
      mode: 'openpay',
      amount: suggestedAmount || rewardTotal || camp.budgetUsd || 1000,
      currency: camp.poolFundingCurrency || camp.payoutCurrency || (camp.payoutRail === 'crypto' ? 'USDT' : 'USD'),
      fundingReference: '',
      activateAfterFunding: true,
    });
  };

  const submitFunding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fundCamp) return;
    setFundingBusy(true);
    try {
      const res = await apiRequest(`/api/campaigns/${fundCamp.id}/fund`, {
        method: 'POST',
        body: JSON.stringify(fundForm),
      });
      if (res.checkoutUrl && isSafeHttpUrl(res.checkoutUrl)) {
        setNotice(`OpenPay checkout opened for ${fundCamp.name} (ref: ${res.reference}). Verify once payment completes.`);
        window.open(res.checkoutUrl, '_blank', 'noopener,noreferrer');
      } else if (res.checkoutUrl) {
        setNotice(`Pool funding session created (ref: ${res.reference}). Verify once payment completes.`);
      } else {
        setNotice(`Pool funded (${fundForm.amount} ${fundForm.currency}). Campaign is ready for participants.`);
      }
      setFundCamp(null);
      await load();
    } catch (err) {
      setNotice((err as Error).message);
    } finally {
      setFundingBusy(false);
    }
  };

  const verifyFundingCharge = async (camp: any) => {
    setFundingBusy(true);
    try {
      const res = await apiRequest(`/api/campaigns/${camp.id}/fund`, {
        method: 'POST',
        body: JSON.stringify({ mode: 'verify_charge', activateAfterFunding: true }),
      });
      setNotice(
        res.chargeStatus === 'success'
          ? `Pool funding confirmed for "${camp.name}". Pool is now live.`
          : `Charge status is currently: ${res.chargeStatus}.`
      );
      await load();
    } catch (err) {
      setNotice((err as Error).message);
    } finally {
      setFundingBusy(false);
    }
  };

  const settleCampaignNow = async (camp: any) => {
    setSettlingId(camp.id);
    try {
      const res = await apiRequest(`/api/campaigns/${camp.id}/settle`, { method: 'POST', body: JSON.stringify({}) });
      setNotice(
        `Pool settled: ${res.drawnCount} winner(s) drawn · ${res.creditedCount} credited · ${res.queuedCount} processing/queued · ${res.failedCount} failed.`
      );
      await load();
      if (activeDrawerCamp?.id === camp.id) {
        await loadDrawer(camp, entryFilter);
      }
    } catch (err) {
      setNotice((err as Error).message);
    } finally {
      setSettlingId(null);
    }
  };

  const submitCampaign = async () => {
    try {
      const res = await apiRequest('/api/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          organizationId: orgId === 'all' ? undefined : orgId,
          name: wizard.name,
          sponsorName: wizard.sponsorName.trim() || undefined,
          description: wizard.description,
          category: wizard.category,
          status: wizard.status,
          segmentId: wizard.segmentId || null,
          targetGeoIds: wizard.allowedGeoIds,
          budgetUsd: wizard.budgetUsd,
          payoutRail: wizard.payoutRail,
          payoutCurrency: wizard.payoutRail !== 'none' ? wizard.payoutCurrency : undefined,
          payoutNetwork: wizard.payoutRail === 'crypto' ? wizard.payoutNetwork : undefined,
          autoSettleOnEnd: wizard.payoutRail !== 'none' ? wizard.autoSettleOnEnd : false,
          closeOnMaxEntries: wizard.closeOnMaxEntries,
          drawPolicy: wizard.drawPolicy,
          durationDays: wizard.durationDays,
          maxEntries: wizard.maxEntries,
          eligibility: {
            minAge: wizard.minAge,
            maxAge: wizard.maxAge,
            guardianConsentUnder18: wizard.guardianConsentUnder18,
            allowedGeoIds: wizard.allowedGeoIds,
            requireVerification: wizard.requireVerification,
            requireMarketingConsent: wizard.requireMarketingConsent,
            allowPreviousParticipants: true,
            dailyEntryLimit: 1,
            requiredActions: wizard.requiredActions.length ? wizard.requiredActions : ['registration'],
          },
          rewards: wizard.rewards.filter((r) => r.title.trim()).map((r) => ({
            ...r,
            payoutRail: wizard.payoutRail,
            payoutCurrency: wizard.payoutRail !== 'none' ? wizard.payoutCurrency : undefined,
            payoutNetwork: wizard.payoutRail === 'crypto' ? wizard.payoutNetwork : undefined,
            payoutAmount: r.unitValueUsd,
          })),
        }),
      });
      setShowWizard(false);
      await load();
      if (res.requiresFunding && res.campaign) {
        setNotice(`"${wizard.name}" saved as Draft. Fund the ${wizard.payoutRail.toUpperCase()} prize pool to launch.`);
        openFundModal(res.campaign, res.suggestedPoolAmount);
      } else {
        setNotice(`Campaign "${wizard.name}" created with live public entry page.`);
      }
    } catch (err) {
      setNotice((err as Error).message);
    }
  };

  const changeStatus = async (id: string, status: string) => {
    try {
      await apiRequest(`/api/campaigns/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
      await load();
    } catch (err) {
      setNotice((err as Error).message);
    }
  };

  const drawWinner = (camp: any) => {
    openDrawModal(camp);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Campaigns & Giveaways</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Targeted giveaways, regional eligibility, multi-tier rewards, verified winner draws, and claim fulfillment.
          </p>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={() => { setStep(1); setShowWizard(true); }}
            className="h-9 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Campaign</span>
          </button>
        )}
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300 flex justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)}><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {campaigns.map((c) => (
          <div key={c.id} className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className={`text-xs font-semibold capitalize ${statusColorClass(c.status)}`}>
                    {c.status} · <span className="text-slate-500 dark:text-slate-400 font-normal">{c.category}</span>
                    {c.sponsorName && (
                      <span className="ml-2 text-[10px] font-medium px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300">
                        Sponsor: {c.sponsorName}
                      </span>
                    )}
                    {c.payoutRail && c.payoutRail !== 'none' && (
                      <span className="ml-2 inline-flex items-center gap-1 uppercase text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                        {c.payoutRail === 'crypto' ? <Coins className="w-2.5 h-2.5" /> : <Landmark className="w-2.5 h-2.5" />}
                        {c.payoutRail} · {c.payoutCurrency || 'USD'}{c.payoutNetwork ? ` (${c.payoutNetwork})` : ''}
                      </span>
                    )}
                  </div>
                  <h2 className="text-base font-semibold mt-0.5">{c.name}</h2>
                </div>
                <a
                  href={`/c/${c.slug}`}
                  className="text-xs text-[#2563EB] dark:text-blue-400 hover:underline flex items-center gap-1 shrink-0"
                >
                  <span>Live Page</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">{c.description}</p>
            </div>

            <div className="grid grid-cols-4 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs tabular-nums">
              <div><span className="text-slate-500 block text-[11px]">Entries</span><span className="font-semibold">{fmtNum(c.stats.totalEntries)} / {fmtNum(c.maxEntries)}</span></div>
              <div><span className="text-slate-500 block text-[11px]">Qualified</span><span className="font-semibold text-emerald-700 dark:text-emerald-400">{fmtNum(c.stats.qualifiedEntries)}</span></div>
              <div><span className="text-slate-500 block text-[11px]">Winners</span><span className="font-semibold text-amber-600 dark:text-amber-400">{fmtNum(c.stats.winnersCount)} / {c.drawPolicy?.winnerCount || 1}</span></div>
              <div><span className="text-slate-500 block text-[11px]">Budget</span><span className="font-semibold">{fmtUsd(c.budgetUsd)}</span></div>
            </div>

            <div className="space-y-1.5 text-[11px] tabular-nums">
              <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500">
                <span>
                  Algorithm: <strong className="text-slate-700 dark:text-slate-200 capitalize">{String(c.drawPolicy?.mode || 'balanced_equity').replace(/_/g, ' ')}</strong>
                </span>
                <span>
                  {c.closedReason === 'capacity_reached'
                    ? 'Closed at capacity'
                    : c.closeOnMaxEntries !== false
                      ? `Auto-closes at ${fmtNum(c.maxEntries)} (${c.stats.fillPct ?? 0}%)`
                      : 'Time-based close'}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#2563EB] transition-all duration-300"
                  style={{ width: `${Math.min(100, c.stats.fillPct ?? 0)}%` }}
                />
              </div>
            </div>

            {c.payoutRail && c.payoutRail !== 'none' && (
              <div className={`px-3 py-2 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 tabular-nums ${
                c.poolFundingStatus === 'funded'
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300'
                  : c.poolFundingStatus === 'exhausted'
                    ? 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                    : c.poolFundingStatus === 'pending_funding'
                      ? 'bg-sky-50/70 dark:bg-sky-950/20 border-sky-200 dark:border-sky-900/60 text-sky-800 dark:text-sky-300'
                      : 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-300'
              }`}>
                <div className="flex items-center gap-1.5 font-medium">
                  {c.poolFundingStatus === 'funded' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Wallet className="w-3.5 h-3.5" />}
                  <span>
                    {c.poolFundingStatus === 'funded'
                      ? `Pool funded: ${fmtNum(c.poolRemainingAmount ?? c.poolFundedAmount ?? 0)} / ${fmtNum(c.poolFundedAmount ?? 0)} ${c.poolFundingCurrency || c.payoutCurrency || 'USD'}`
                      : c.poolFundingStatus === 'exhausted'
                        ? 'Pool exhausted (all funds credited)'
                        : c.poolFundingStatus === 'pending_funding'
                          ? `Awaiting OpenPay settlement (${c.poolFundingReference || 'pending'})`
                          : 'Pool unfunded — fund to go live'}
                  </span>
                </div>
                {c.autoSettleOnEnd && (
                  <span className="text-[10px] font-semibold uppercase tracking-wider opacity-80">Auto-credit on close</span>
                )}
              </div>
            )}

            {c.winners?.length > 0 && (
              <div className="text-xs text-slate-600 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                Winners: {c.winners.map((w: any) => `${w.winnerName} (${w.claimStatus})`).join(', ')}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                {canWrite && (
                  <select
                    value={c.status}
                    onChange={(e) => changeStatus(c.id, e.target.value)}
                    className="h-8 px-2 rounded-lg text-xs border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120]"
                  >
                    <option value="draft">Draft</option>
                    <option value="scheduled">Scheduled</option>
                    <option value="active">Active</option>
                    <option value="paused">Paused</option>
                    <option value="ended">Ended</option>
                  </select>
                )}
                <button
                  type="button"
                  onClick={() => openDrawer(c)}
                  className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <ListChecks className="w-3.5 h-3.5 text-slate-500" />
                  <span>Entries & Claims</span>
                </button>
              </div>
              {canWrite && (
                <div className="flex flex-wrap items-center gap-2">
                  {c.payoutRail && c.payoutRail !== 'none' && c.poolFundingStatus === 'pending_funding' && (
                    <button
                      type="button"
                      disabled={fundingBusy}
                      onClick={() => verifyFundingCharge(c)}
                      className="h-8 px-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Verify Funding</span>
                    </button>
                  )}
                  {c.payoutRail && c.payoutRail !== 'none' && (!c.poolFundingStatus || c.poolFundingStatus === 'unfunded' || c.poolFundingStatus === 'exhausted') && (
                    <button
                      type="button"
                      onClick={() => openFundModal(c)}
                      className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium flex items-center gap-1.5"
                    >
                      <Wallet className="w-3.5 h-3.5" />
                      <span>{c.poolFundingStatus === 'exhausted' ? 'Top Up Pool' : 'Fund Pool'}</span>
                    </button>
                  )}
                  {c.status === 'active' && c.payoutRail && c.payoutRail !== 'none' && (
                    <button
                      type="button"
                      disabled={settlingId === c.id}
                      onClick={() => settleCampaignNow(c)}
                      className="h-8 px-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>{settlingId === c.id ? 'Settling…' : 'Close & Settle'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void copyPoolLink(c)}
                    className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Copy className="w-3.5 h-3.5 text-slate-500" />
                    <span>Copy Link</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => drawWinner(c)}
                    className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Award className="w-3.5 h-3.5 text-amber-500" />
                    <span>Draft Winners</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Campaign Entries & Winner Fulfillment Drawer */}
      {activeDrawerCamp && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50" onClick={() => setActiveDrawerCamp(null)}>
          <div
            className="w-full max-w-2xl bg-white dark:bg-[#111827] border-l border-slate-200 dark:border-slate-800 h-full overflow-y-auto p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-500">Campaign Management</div>
                <h2 className="text-lg font-semibold">{activeDrawerCamp.name}</h2>
              </div>
              <button type="button" onClick={() => setActiveDrawerCamp(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>

            {!drawerData ? (
              <div className="h-48 rounded-lg bg-slate-100 dark:bg-slate-800/50 animate-pulse" />
            ) : (
              <>
                <section className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Winners &amp; Payouts ({drawerData.winners.length})
                    </h3>
                    {canWrite && drawerData.winners.length > 0 && activeDrawerCamp.payoutRail && activeDrawerCamp.payoutRail !== 'none' && (
                      <button
                        type="button"
                        disabled={payoutBusyId === 'bulk'}
                        onClick={sendBulkPayouts}
                        className="h-7 px-2.5 rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-medium inline-flex items-center gap-1 disabled:opacity-50"
                      >
                        <Send className="w-3 h-3" />
                        <span>{payoutBusyId === 'bulk' ? 'Sending…' : 'Bulk Payout'}</span>
                      </button>
                    )}
                  </div>
                  {drawerData.winners.length === 0 ? (
                    <div className="text-xs text-slate-500 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                      No winners drawn yet.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {drawerData.winners.map((w: any) => {
                        const hasRail = (w.payoutRail || activeDrawerCamp.payoutRail || 'none') !== 'none';
                        return (
                          <div key={w.id} className="p-3 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div>
                              <div className="font-semibold">{w.winnerName}</div>
                              <div className="text-[11px] text-slate-500">
                                {w.rewardTitle || 'Prize'} · Drawn {new Date(w.selectedAt).toLocaleDateString()}
                                {hasRail && (
                                  <span className="ml-1.5 font-medium uppercase text-slate-700 dark:text-slate-300">
                                    · {w.payoutAmount ?? ''} {w.payoutCurrency || activeDrawerCamp.payoutCurrency || 'USD'} ({w.payoutRail || activeDrawerCamp.payoutRail})
                                  </span>
                                )}
                              </div>
                              {hasRail && w.payoutStatus && (
                                <div className={`text-[11px] mt-0.5 capitalize font-medium ${statusColorClass(w.payoutStatus === 'success' ? 'fulfilled' : w.payoutStatus)}`}>
                                  Payout: {String(w.payoutStatus).replace(/_/g, ' ')}
                                  {w.payoutError ? ` — ${w.payoutError}` : ''}
                                </div>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              {canWrite && hasRail && w.payoutStatus !== 'success' && w.payoutStatus !== 'processing' && (
                                <button
                                  type="button"
                                  disabled={payoutBusyId === w.id}
                                  onClick={() => sendWinnerPayout(w.id)}
                                  className="h-7 px-2.5 rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-medium inline-flex items-center gap-1 disabled:opacity-50"
                                >
                                  <Send className="w-3 h-3" />
                                  <span>{payoutBusyId === w.id ? 'Sending…' : 'Send Payout'}</span>
                                </button>
                              )}
                              {canWrite ? (
                                <select
                                  value={w.claimStatus}
                                  onChange={(e) => updateWinnerStatus(w.id, e.target.value as any)}
                                  className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs capitalize"
                                >
                                  <option value="pending">Pending</option>
                                  <option value="verified">Verified</option>
                                  <option value="fulfilled">Fulfilled</option>
                                </select>
                              ) : (
                                <span className={`capitalize font-medium ${statusColorClass(w.claimStatus)}`}>{w.claimStatus}</span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                <section className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Entries ({drawerData.entries.length})
                    </h3>
                    <select
                      value={entryFilter}
                      onChange={(e) => {
                        setEntryFilter(e.target.value);
                        loadDrawer(activeDrawerCamp, e.target.value);
                      }}
                      className="h-7 px-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] text-xs"
                    >
                      <option value="">All statuses</option>
                      <option value="qualified">Qualified</option>
                      <option value="review">In Review</option>
                      <option value="disqualified">Disqualified</option>
                    </select>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="py-2 px-3 font-medium">Participant</th>
                          <th className="py-2 px-3 font-medium">Country</th>
                          <th className="py-2 px-3 font-medium">Status</th>
                          <th className="py-2 px-3 font-medium text-right">Risk</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 tabular-nums">
                        {drawerData.entries.length === 0 ? (
                          <tr><td colSpan={4} className="p-4 text-slate-500 text-center">No entries match this filter.</td></tr>
                        ) : (
                          drawerData.entries.map((e: any) => (
                            <tr key={e.id}>
                              <td className="py-2 px-3">
                                <div className="font-medium">{e.participantName}</div>
                                <div className="text-[11px] text-slate-500">{e.participantEmail}</div>
                              </td>
                              <td className="py-2 px-3">{e.country}</td>
                              <td className={`py-2 px-3 capitalize font-medium ${statusColorClass(e.status)}`}>{e.status}</td>
                              <td className="py-2 px-3 text-right">{e.riskScore}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
                {drawerRuns.length > 0 && (
                  <section className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <Scale className="w-3.5 h-3.5" />
                      Provably Fair Draw Audit ({drawerRuns.length})
                    </h3>
                    <div className="space-y-2 text-xs">
                      {drawerRuns.map((run: any) => (
                        <div key={run.id} className="p-3 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold capitalize">{String(run.algorithmMode).replace(/_/g, ' ')} · {run.winnerCountSelected} winner(s)</span>
                            <span className="font-mono text-[10px] text-slate-500">{run.id}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            Pool {run.eligiblePoolSize} · Cooldown excluded {run.excludedCooldownCount} · {run.fairnessMetrics?.distinctRegionsAwarded ?? 0} region(s) · {run.fairnessMetrics?.zeroWinRegionWinners ?? 0} zero-win region · {run.fairnessMetrics?.newUserWinners ?? 0} newcomer
                          </div>
                          <div className="font-mono text-[10px] text-slate-500 break-all">
                            SHA-256 Commit: {run.seedCommitment}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Upgraded 4-Step Creation Wizard Modal */}
      {showWizard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" onClick={() => setShowWizard(false)}>
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold">Campaign Creation Wizard</h2>
                <p className="text-xs text-slate-500">Step {step} of 4</p>
              </div>
              <button type="button" onClick={() => setShowWizard(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>

            {step === 1 && (
              <div className="space-y-3 text-xs">
                <label className="block space-y-1">
                  <span className="font-medium">Campaign Name</span>
                  <input value={wizard.name} onChange={(e) => setWizard({ ...wizard, name: e.target.value })} placeholder="e.g. Lagos Fintech Launch Giveaway" className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" />
                </label>
                <label className="block space-y-1">
                  <span className="font-medium">Sponsor / Third-Party Name (Optional)</span>
                  <input value={wizard.sponsorName} onChange={(e) => setWizard({ ...wizard, sponsorName: e.target.value })} placeholder="e.g. Kuda, Flutterwave, or Leave blank for house drop" className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" />
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="font-medium">Category</span>
                    <select value={wizard.category} onChange={(e) => setWizard({ ...wizard, category: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1120]">
                      {CATEGORIES.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="font-medium">Linked Saved Segment (Optional)</span>
                    <select value={wizard.segmentId} onChange={(e) => setWizard({ ...wizard, segmentId: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1120]">
                      <option value="">All eligible users in target geos</option>
                      {segments.map((s) => (
                        <option key={s.id} value={s.id}>{s.name} ({fmtNum(s.liveEstimate?.eligibleForActivation)} eligible)</option>
                      ))}
                    </select>
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="font-medium">Public Description</span>
                  <textarea rows={3} value={wizard.description} onChange={(e) => setWizard({ ...wizard, description: e.target.value })} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" />
                </label>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1"><span className="font-medium">Min Age (18+ default)</span><input type="number" min={13} max={90} value={wizard.minAge} onChange={(e) => setWizard({ ...wizard, minAge: Number(e.target.value) })} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" /></label>
                  <label className="space-y-1"><span className="font-medium">Max Age</span><input type="number" min={18} max={110} value={wizard.maxAge} onChange={(e) => setWizard({ ...wizard, maxAge: Number(e.target.value) })} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" /></label>
                </div>

                <div className="space-y-1.5">
                  <span className="font-medium block">Target Geography Allowlist ({wizard.allowedGeoIds.length} selected)</span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-40 overflow-y-auto p-3 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800">
                    {geoChoices.map((g) => (
                      <label key={g.id} className="flex items-center gap-1.5 cursor-pointer">
                        <input type="checkbox" checked={wizard.allowedGeoIds.includes(g.id)} onChange={() => toggleGeo(g.id)} className="accent-[#2563EB]" />
                        <span className="truncate">{g.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="font-medium block">Required Qualification Actions</span>
                  <div className="flex flex-wrap gap-3">
                    {ACTION_CHOICES.map((a) => (
                      <label key={a.key} className="flex items-center gap-1.5 cursor-pointer">
                        <input type="checkbox" checked={wizard.requiredActions.includes(a.key)} onChange={() => toggleAction(a.key)} className="accent-[#2563EB]" />
                        <span>{a.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <label className="flex items-center gap-2"><input type="checkbox" checked={wizard.requireVerification} onChange={(e) => setWizard({ ...wizard, requireVerification: e.target.checked })} className="accent-[#2563EB]" /> Require identity/email verification before qualification</label>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={wizard.requireMarketingConsent} onChange={(e) => setWizard({ ...wizard, requireMarketingConsent: e.target.checked })} className="accent-[#2563EB]" /> Require explicit marketing consent</label>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={wizard.guardianConsentUnder18} onChange={(e) => setWizard({ ...wizard, guardianConsentUnder18: e.target.checked })} className="accent-[#2563EB]" /> Allow under-18 with verifiable guardian consent</label>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-3 gap-3">
                  <label className="space-y-1"><span className="font-medium">Total Budget (USD)</span><input type="number" min={100} value={wizard.budgetUsd} onChange={(e) => setWizard({ ...wizard, budgetUsd: Number(e.target.value) })} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" /></label>
                  <label className="space-y-1"><span className="font-medium">Duration (Days)</span><input type="number" min={1} max={365} value={wizard.durationDays} onChange={(e) => setWizard({ ...wizard, durationDays: Number(e.target.value) })} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" /></label>
                  <label className="space-y-1"><span className="font-medium">Required Participants</span><input type="number" min={1} value={wizard.maxEntries} onChange={(e) => setWizard({ ...wizard, maxEntries: Number(e.target.value) })} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" /></label>
                </div>

                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <SlidersHorizontal className="w-3.5 h-3.5 text-[#2563EB]" />
                      Fairness Algorithm &amp; Multi-Winner Rules
                    </div>
                    <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-medium text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={wizard.closeOnMaxEntries}
                        onChange={(e) => setWizard({ ...wizard, closeOnMaxEntries: e.target.checked })}
                        className="accent-[#2563EB]"
                      />
                      Auto-close immediately when full
                    </label>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <label className="sm:col-span-2 space-y-1">
                      <span className="text-slate-500">Winner Selection Algorithm</span>
                      <select
                        value={wizard.drawPolicy.mode}
                        onChange={(e) => setWizard((p) => ({ ...p, drawPolicy: { ...p.drawPolicy, mode: e.target.value as DrawMode } }))}
                        className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827]"
                      >
                        {DRAW_MODE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-500">Winners to Draft</span>
                      <input
                        type="number"
                        min={1}
                        max={500}
                        value={wizard.drawPolicy.winnerCount}
                        onChange={(e) => setWizard((p) => ({ ...p, drawPolicy: { ...p.drawPolicy, winnerCount: Math.max(1, Number(e.target.value) || 1) } }))}
                        className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-transparent tabular-nums"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[1, 3, 5, 10].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setWizard((p) => ({ ...p, drawPolicy: { ...p.drawPolicy, winnerCount: n } }))}
                        className={`h-7 rounded border text-[11px] font-medium ${
                          wizard.drawPolicy.winnerCount === n
                            ? 'bg-[#2563EB] text-white border-[#2563EB]'
                            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827]'
                        }`}
                      >
                        {n} Winner{n === 1 ? '' : 's'}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-[11px]">
                    <label className="space-y-1">
                      <span className="text-slate-500">Region Level</span>
                      <select
                        value={wizard.drawPolicy.regionGranularity}
                        onChange={(e) => setWizard((p) => ({ ...p, drawPolicy: { ...p.drawPolicy, regionGranularity: e.target.value as any } }))}
                        className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827]"
                      >
                        <option value="admin1">State / Province</option>
                        <option value="city">City / LGA</option>
                        <option value="country">Country</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-500">Repeat-Win Cooldown (d)</span>
                      <input
                        type="number"
                        min={0}
                        max={365}
                        value={wizard.drawPolicy.winnerCooldownDays}
                        onChange={(e) => setWizard((p) => ({ ...p, drawPolicy: { ...p.drawPolicy, winnerCooldownDays: Math.max(0, Number(e.target.value) || 0) } }))}
                        className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-transparent tabular-nums"
                      />
                    </label>
                    <label className="flex items-center gap-1.5 pt-4 cursor-pointer col-span-2 sm:col-span-1">
                      <input
                        type="checkbox"
                        checked={wizard.drawPolicy.guaranteeZeroWinRegions}
                        onChange={(e) => setWizard((p) => ({ ...p, drawPolicy: { ...p.drawPolicy, guaranteeZeroWinRegions: e.target.checked } }))}
                        className="accent-[#2563EB]"
                      />
                      <span>Guarantee 0-win regions</span>
                    </label>
                  </div>
                </div>

                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="font-medium text-slate-700 dark:text-slate-200">Winner Payout Rail (OpenPay)</div>
                  <div className="grid grid-cols-3 gap-2">
                    {([
                      ['fiat', 'Fiat · Bank'],
                      ['crypto', 'Crypto · Wallet'],
                      ['none', 'Non-Monetary'],
                    ] as const)
                      .filter(([railKey]) => railKey === 'none' || payoutOpts.enabledRails.includes(railKey))
                      .map(([railKey, railLabel]) => (
                      <button
                        key={railKey}
                        type="button"
                        onClick={() =>
                          setWizard((p) => ({
                            ...p,
                            payoutRail: railKey,
                            payoutCurrency:
                              railKey === 'crypto'
                                ? payoutOpts.cryptoAssets[0] || 'USDT'
                                : railKey === 'fiat'
                                  ? payoutOpts.fiatCurrencies[0] || 'USD'
                                  : p.payoutCurrency,
                          }))
                        }
                        className={`h-8 px-2 rounded border font-medium ${
                          wizard.payoutRail === railKey
                            ? 'bg-[#2563EB] text-white border-[#2563EB]'
                            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827]'
                        }`}
                      >
                        {railLabel}
                      </button>
                    ))}
                  </div>
                  {wizard.payoutRail !== 'none' && (
                    <>
                      <div className={`grid gap-2.5 ${wizard.payoutRail === 'crypto' ? 'grid-cols-2' : 'grid-cols-1'}`}>
                        <label className="space-y-1">
                          <span className="text-slate-500">{wizard.payoutRail === 'crypto' ? 'Crypto Asset' : 'Fiat Currency'}</span>
                          <select
                            value={wizard.payoutCurrency}
                            onChange={(e) => setWizard({ ...wizard, payoutCurrency: e.target.value })}
                            className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827]"
                          >
                            {(wizard.payoutRail === 'crypto' ? payoutOpts.cryptoAssets : payoutOpts.fiatCurrencies).map((cur) => (
                              <option key={cur} value={cur}>{cur}</option>
                            ))}
                          </select>
                        </label>
                        {wizard.payoutRail === 'crypto' && (
                          <label className="space-y-1">
                            <span className="text-slate-500">Network</span>
                            <select
                              value={wizard.payoutNetwork}
                              onChange={(e) => setWizard({ ...wizard, payoutNetwork: e.target.value })}
                              className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827]"
                            >
                              {payoutOpts.cryptoNetworks.map((net) => (
                                <option key={net} value={net}>{net}</option>
                              ))}
                            </select>
                          </label>
                        )}
                      </div>
                      <label className="flex items-start gap-2 pt-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={wizard.autoSettleOnEnd}
                          onChange={(e) => setWizard({ ...wizard, autoSettleOnEnd: e.target.checked })}
                          className="mt-0.5 accent-[#2563EB]"
                        />
                        <span className="text-slate-600 dark:text-slate-300">
                          Automatically draw &amp; credit winners from the funded pool when this poll ends (participants must submit {wizard.payoutRail === 'crypto' ? 'wallet' : 'bank'} details before joining).
                        </span>
                      </label>
                    </>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">Reward Tiers ({wizard.rewards.length})</span>
                    <button
                      type="button"
                      onClick={() =>
                        setWizard((p) => ({
                          ...p,
                          rewards: [...p.rewards, { tier: 'Secondary', rewardType: 'Voucher', title: 'Runner-Up Credit', unitValueUsd: 50, quantity: 10 }],
                        }))
                      }
                      className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 text-[11px] flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" /> Add Tier
                    </button>
                  </div>

                  {wizard.rewards.map((rw, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 items-center">
                      <select
                        value={rw.tier}
                        onChange={(e) => setWizard((p) => ({ ...p, rewards: p.rewards.map((x, i) => (i === idx ? { ...x, tier: e.target.value } : x)) }))}
                        className="col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-[11px]"
                      >
                        <option value="Grand Prize">Grand Prize</option>
                        <option value="Secondary">Secondary</option>
                        <option value="Instant Reward">Instant</option>
                      </select>
                      <input
                        value={rw.title}
                        placeholder="Title"
                        onChange={(e) => setWizard((p) => ({ ...p, rewards: p.rewards.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x)) }))}
                        className="col-span-4 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-transparent text-[11px]"
                      />
                      <input
                        type="number"
                        min={0}
                        value={rw.unitValueUsd}
                        onChange={(e) => setWizard((p) => ({ ...p, rewards: p.rewards.map((x, i) => (i === idx ? { ...x, unitValueUsd: Number(e.target.value) } : x)) }))}
                        className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-transparent text-[11px]"
                      />
                      <input
                        type="number"
                        min={1}
                        value={rw.quantity}
                        onChange={(e) => setWizard((p) => ({ ...p, rewards: p.rewards.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) } : x)) }))}
                        className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-transparent text-[11px]"
                      />
                      <button
                        type="button"
                        disabled={wizard.rewards.length === 1}
                        onClick={() => setWizard((p) => ({ ...p, rewards: p.rewards.filter((_, i) => i !== idx) }))}
                        className="col-span-1 flex justify-center text-slate-400 hover:text-red-600 disabled:opacity-30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="space-y-3 text-xs">
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 space-y-1.5 tabular-nums">
                  <div className="font-semibold text-sm">{wizard.name || 'Untitled Campaign'}</div>
                  <div>{wizard.category} · {wizard.durationDays} days · Budget {fmtUsd(wizard.budgetUsd)} · Max {fmtNum(wizard.maxEntries)} entries</div>
                  <div>Ages {wizard.minAge}–{wizard.maxAge} · {wizard.allowedGeoIds.length} geos · Actions: {wizard.requiredActions.join(', ')}</div>
                  <div>Payout Rail: {wizard.payoutRail === 'none' ? 'Non-Monetary' : `${wizard.payoutRail.toUpperCase()} · ${wizard.payoutCurrency}${wizard.payoutRail === 'crypto' ? ` (${wizard.payoutNetwork})` : ''}`}</div>
                  <div>Rewards: {wizard.rewards.map((r) => `${r.quantity}× ${r.title} (${fmtUsd(r.unitValueUsd)})`).join(' · ')}</div>
                </div>
                <label className="block space-y-1">
                  <span className="font-medium">Launch Status</span>
                  <select value={wizard.status} onChange={(e) => setWizard({ ...wizard, status: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1120]">
                    <option value="active">Launch Immediately (Public page live)</option>
                    <option value="scheduled">Schedule</option>
                    <option value="draft">Save as Draft</option>
                  </select>
                </label>
              </div>
            )}

            <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
              <button type="button" disabled={step <= 1} onClick={() => setStep((s) => s - 1)} className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs disabled:opacity-40">Back</button>
              {step < 4 ? (
                <button type="button" onClick={() => setStep((s) => s + 1)} className="h-9 px-4 rounded-lg bg-[#2563EB] text-white text-xs font-medium">Next</button>
              ) : (
                <button type="button" disabled={!wizard.name.trim()} onClick={submitCampaign} className="h-9 px-4 rounded-lg bg-[#2563EB] text-white text-xs font-medium disabled:opacity-40">Create Campaign</button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Fund Campaign Pool Modal */}
      {fundCamp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" onClick={() => setFundCamp(null)}>
          <form
            onSubmit={submitFunding}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 text-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold">Fund Prize Pool</h2>
                <p className="text-slate-500 mt-0.5">{fundCamp.name} · {String(fundCamp.payoutRail || '').toUpperCase()}</p>
              </div>
              <button type="button" onClick={() => setFundCamp(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFundForm((p) => ({ ...p, mode: 'openpay' }))}
                className={`h-9 rounded-lg border font-medium ${
                  fundForm.mode === 'openpay'
                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                OpenPay Checkout
              </button>
              <button
                type="button"
                onClick={() => setFundForm((p) => ({ ...p, mode: 'escrow_confirmed' }))}
                className={`h-9 rounded-lg border font-medium ${
                  fundForm.mode === 'escrow_confirmed'
                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                Escrow Reference
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <label className="col-span-2 space-y-1">
                <span className="font-medium">Pool Amount</span>
                <input
                  type="number"
                  required
                  min={1}
                  step="any"
                  value={fundForm.amount}
                  onChange={(e) => setFundForm((p) => ({ ...p, amount: Number(e.target.value) }))}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Currency</span>
                <input
                  required
                  value={fundForm.currency}
                  onChange={(e) => setFundForm((p) => ({ ...p, currency: e.target.value.toUpperCase() }))}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent uppercase"
                />
              </label>
            </div>

            {fundForm.mode === 'escrow_confirmed' && (
              <label className="block space-y-1">
                <span className="font-medium">Verified Bank / On-Chain Deposit Reference</span>
                <input
                  required
                  value={fundForm.fundingReference}
                  onChange={(e) => setFundForm((p) => ({ ...p, fundingReference: e.target.value }))}
                  placeholder={fundCamp.payoutRail === 'crypto' ? 'Tx hash / custody ref' : 'Wire / bank transfer ref'}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent font-mono"
                />
              </label>
            )}

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={fundForm.activateAfterFunding}
                onChange={(e) => setFundForm((p) => ({ ...p, activateAfterFunding: e.target.checked }))}
                className="accent-[#2563EB]"
              />
              <span>Activate campaign immediately once funded</span>
            </label>

            <button
              type="submit"
              disabled={fundingBusy}
              className="w-full h-10 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-medium disabled:opacity-50"
            >
              {fundingBusy
                ? 'Processing…'
                : fundForm.mode === 'openpay'
                  ? `Open OpenPay Checkout (${fmtNum(fundForm.amount)} ${fundForm.currency})`
                  : `Confirm Escrow Funding (${fmtNum(fundForm.amount)} ${fundForm.currency})`}
            </button>
          </form>
        </div>
      )}

      {/* Multi-Winner Draft & Fairness Simulator Modal */}
      {drawModalCamp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" onClick={() => setDrawModalCamp(null)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5 text-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <Scale className="w-4 h-4 text-[#2563EB]" />
                  Multi-Winner Fair Draw &amp; Simulator
                </h2>
                <p className="text-slate-500 mt-0.5">
                  {drawModalCamp.name} · {fmtNum(drawModalCamp.stats?.qualifiedEntries || 0)} qualified entrants
                </p>
              </div>
              <button type="button" onClick={() => setDrawModalCamp(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="sm:col-span-2 space-y-1">
                  <span className="font-medium">Selection Algorithm</span>
                  <select
                    value={drawDraft.mode}
                    onChange={(e) => setDrawDraft((p) => ({ ...p, mode: e.target.value as DrawMode }))}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1120]"
                  >
                    {DRAW_MODE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-medium">Winners to Draft</span>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={drawDraft.winnerCount}
                    onChange={(e) => setDrawDraft((p) => ({ ...p, winnerCount: Math.max(1, Number(e.target.value) || 1) }))}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent tabular-nums"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {[1, 3, 5, 10, 25].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setDrawDraft((p) => ({ ...p, winnerCount: n }))}
                    className={`h-7 px-3 rounded-lg border font-medium ${
                      drawDraft.winnerCount === n
                        ? 'bg-[#2563EB] text-white border-[#2563EB]'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    Draft {n}
                  </button>
                ))}
              </div>

              <p className="text-[11px] text-slate-500">
                {DRAW_MODE_OPTIONS.find((o) => o.value === drawDraft.mode)?.desc}
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <label className="space-y-1">
                  <span className="text-slate-500">0-Win Region Boost (×)</span>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    step={0.1}
                    value={drawDraft.zeroWinRegionBoost}
                    onChange={(e) => setDrawDraft((p) => ({ ...p, zeroWinRegionBoost: Number(e.target.value) || 1 }))}
                    className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-transparent tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">New Member Boost (×)</span>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    step={0.1}
                    value={drawDraft.newUserBoost}
                    onChange={(e) => setDrawDraft((p) => ({ ...p, newUserBoost: Number(e.target.value) || 1 }))}
                    className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-transparent tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Win-Drought Boost (×)</span>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    step={0.1}
                    value={drawDraft.droughtBoost}
                    onChange={(e) => setDrawDraft((p) => ({ ...p, droughtBoost: Number(e.target.value) || 1 }))}
                    className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-transparent tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Cooldown (Days)</span>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    value={drawDraft.winnerCooldownDays}
                    onChange={(e) => setDrawDraft((p) => ({ ...p, winnerCooldownDays: Math.max(0, Number(e.target.value) || 0) }))}
                    className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-transparent tabular-nums"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="text-slate-500">Region Granularity</span>
                  <select
                    value={drawDraft.regionGranularity}
                    onChange={(e) => setDrawDraft((p) => ({ ...p, regionGranularity: e.target.value as any }))}
                    className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1120]"
                  >
                    <option value="admin1">State / Province</option>
                    <option value="city">City / LGA</option>
                    <option value="country">Country</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Max Wins / Region (optional)</span>
                  <input
                    type="number"
                    min={1}
                    placeholder="No cap"
                    value={drawDraft.maxWinsPerRegion ?? ''}
                    onChange={(e) => setDrawDraft((p) => ({ ...p, maxWinsPerRegion: e.target.value ? Number(e.target.value) : null }))}
                    className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-transparent tabular-nums"
                  />
                </label>
                <div className="flex flex-col justify-end gap-1.5 pb-1">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={drawDraft.guaranteeZeroWinRegions}
                      onChange={(e) => setDrawDraft((p) => ({ ...p, guaranteeZeroWinRegions: e.target.checked }))}
                      className="accent-[#2563EB]"
                    />
                    <span>Guarantee 0-win regions</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={drawAutoClose}
                      onChange={(e) => setDrawAutoClose(e.target.checked)}
                      className="accent-[#2563EB]"
                    />
                    <span>Auto-close pool at capacity</span>
                  </label>
                </div>
              </div>
            </div>

            {drawSim && (
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 space-y-3 tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Monte Carlo Fairness Preview ({drawSim.iterations} simulated draws)</span>
                  <span className="text-slate-500">Eligible: {drawSim.eligiblePoolSize} · Cooldown excluded: {drawSim.excludedCooldownCount}</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                  <div className="p-2 rounded bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800">
                    <div className="text-[10px] text-slate-500">0-Win Region Share</div>
                    <div className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">{drawSim.expectedZeroWinRegionPct}%</div>
                  </div>
                  <div className="p-2 rounded bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800">
                    <div className="text-[10px] text-slate-500">New Member Share</div>
                    <div className="text-sm font-semibold">{drawSim.expectedNewUserPct}%</div>
                  </div>
                  <div className="p-2 rounded bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800">
                    <div className="text-[10px] text-slate-500">Win-Drought Share</div>
                    <div className="text-sm font-semibold">{drawSim.expectedDroughtPct}%</div>
                  </div>
                  <div className="p-2 rounded bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800">
                    <div className="text-[10px] text-slate-500">Regional Gini</div>
                    <div className="text-sm font-semibold">{drawSim.projectedRegionalGini}</div>
                  </div>
                </div>
                {drawSim.topRegions?.length > 0 && (
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                    {drawSim.topRegions.map((r: any) => (
                      <span key={r.regionId}>
                        {r.regionName}: <strong>{r.expectedWinSharePct}%</strong>{r.isZeroWinRegion ? ' (0-win)' : ''}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={drawBusy}
                  onClick={() => void runDrawSimulation()}
                  className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  {drawBusy ? 'Running…' : 'Simulate Fairness'}
                </button>
                <button
                  type="button"
                  disabled={drawBusy}
                  onClick={() => void saveDrawPolicy()}
                  className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  Save Policy
                </button>
              </div>
              <button
                type="button"
                disabled={drawBusy}
                onClick={() => void executeFairDraw()}
                className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium disabled:opacity-50 flex items-center gap-1.5"
              >
                <Award className="w-3.5 h-3.5" />
                <span>Draft {drawDraft.winnerCount} Winner{drawDraft.winnerCount === 1 ? '' : 's'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
