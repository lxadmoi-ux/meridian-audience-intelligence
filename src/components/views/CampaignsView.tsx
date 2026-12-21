import React, { useEffect, useState } from 'react';
import { Award, ExternalLink, Plus, X } from 'lucide-react';
import { apiRequest } from '../../utils/meridianApi';
import { fmtNum, fmtUsd, statusColorClass } from '../../types/meridian';

interface CampaignsViewProps {
  orgId: string;
  permissions: string[];
  prefillDraft?: { name: string; budgetUsd: number; durationDays: number; targetGeoIds: string[] } | null;
  onClearPrefill?: () => void;
}

const CATEGORIES = ['Giveaway', 'Sweepstakes', 'Referral', 'Reward', 'Registration', 'Waitlist', 'Ambassador', 'Community', 'Location Promotion', 'Survey', 'Quiz', 'Engagement'];

export const CampaignsView: React.FC<CampaignsViewProps> = ({
  orgId,
  permissions,
  prefillDraft,
  onClearPrefill,
}) => {
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [showWizard, setShowWizard] = useState(false);
  const [step, setStep] = useState(1);
  const [notice, setNotice] = useState<string | null>(null);
  const [wizard, setWizard] = useState({
    name: '',
    description: '',
    category: 'Giveaway',
    budgetUsd: 5000,
    durationDays: 30,
    maxEntries: 5000,
    minAge: 18,
    maxAge: 60,
    guardianConsentUnder18: false,
    requireVerification: true,
    requireMarketingConsent: true,
    allowedGeoIds: ['ctry_ng'] as string[],
    rewardTitle: 'Grand Prize Bundle',
    rewardValueUsd: 500,
    rewardQty: 3,
    status: 'active',
  });

  const canWrite = permissions.includes('campaigns:write');

  const load = async () => {
    const res = await apiRequest(`/api/campaigns?orgId=${encodeURIComponent(orgId)}`);
    setCampaigns(res.campaigns || []);
  };

  useEffect(() => {
    load().catch(() => {});
  }, [orgId]);

  useEffect(() => {
    if (prefillDraft) {
      setWizard((prev) => ({
        ...prev,
        name: prefillDraft.name,
        budgetUsd: prefillDraft.budgetUsd,
        durationDays: prefillDraft.durationDays,
        allowedGeoIds: prefillDraft.targetGeoIds.length ? prefillDraft.targetGeoIds : prev.allowedGeoIds,
      }));
      setStep(1);
      setShowWizard(true);
      onClearPrefill?.();
    }
  }, [prefillDraft]);

  const submitCampaign = async () => {
    try {
      await apiRequest('/api/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          organizationId: orgId === 'all' ? undefined : orgId,
          name: wizard.name,
          description: wizard.description,
          category: wizard.category,
          status: wizard.status,
          targetGeoIds: wizard.allowedGeoIds,
          budgetUsd: wizard.budgetUsd,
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
            requiredActions: ['registration', 'email_verify'],
          },
          rewards: [
            { tier: 'Grand Prize', rewardType: 'Physical Prize', title: wizard.rewardTitle, unitValueUsd: wizard.rewardValueUsd, quantity: wizard.rewardQty },
          ],
        }),
      });
      setShowWizard(false);
      setNotice(`Campaign "${wizard.name}" created with live public entry page.`);
      await load();
    } catch (err) {
      setNotice((err as Error).message);
    }
  };

  const changeStatus = async (id: string, status: string) => {
    await apiRequest(`/api/campaigns/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
    await load();
  };

  const drawWinner = async (id: string) => {
    try {
      const res = await apiRequest(`/api/campaigns/${id}/select-winners`, { method: 'POST', body: JSON.stringify({ count: 1 }) });
      setNotice(`Selected winner: ${res.winners[0]?.winnerName}`);
      await load();
    } catch (err) {
      setNotice((err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Campaigns & Giveaways</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Backend-enforced age, geo, verification, and consent eligibility with CSPRNG winner selection and live public landing pages.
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
              <div><span className="text-slate-500 block text-[11px]">Entries</span><span className="font-semibold">{fmtNum(c.stats.totalEntries)}</span></div>
              <div><span className="text-slate-500 block text-[11px]">Qualified</span><span className="font-semibold text-emerald-700 dark:text-emerald-400">{fmtNum(c.stats.qualifiedEntries)}</span></div>
              <div><span className="text-slate-500 block text-[11px]">Review</span><span className="font-semibold text-amber-600 dark:text-amber-400">{fmtNum(c.stats.reviewEntries)}</span></div>
              <div><span className="text-slate-500 block text-[11px]">Budget</span><span className="font-semibold">{fmtUsd(c.budgetUsd)}</span></div>
            </div>

            {c.winners?.length > 0 && (
              <div className="text-xs text-slate-600 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                Winners: {c.winners.map((w: any) => w.winnerName).join(', ')}
              </div>
            )}

            {canWrite && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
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
                <button
                  type="button"
                  onClick={() => drawWinner(c.id)}
                  className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Award className="w-3.5 h-3.5 text-amber-500" />
                  <span>Draw Verified Winner</span>
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* 8-Step Creation Wizard Modal */}
      {showWizard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" onClick={() => setShowWizard(false)}>
          <div className="w-full max-w-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5" onClick={(e) => e.stopPropagation()}>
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
                  <span className="font-medium">Category</span>
                  <select value={wizard.category} onChange={(e) => setWizard({ ...wizard, category: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1120]">
                    {CATEGORIES.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="font-medium">Public Description</span>
                  <textarea rows={3} value={wizard.description} onChange={(e) => setWizard({ ...wizard, description: e.target.value })} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" />
                </label>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1"><span className="font-medium">Min Age (18+ default)</span><input type="number" min={13} max={90} value={wizard.minAge} onChange={(e) => setWizard({ ...wizard, minAge: Number(e.target.value) })} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" /></label>
                  <label className="space-y-1"><span className="font-medium">Max Age</span><input type="number" min={18} max={110} value={wizard.maxAge} onChange={(e) => setWizard({ ...wizard, maxAge: Number(e.target.value) })} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" /></label>
                </div>
                <label className="flex items-center gap-2"><input type="checkbox" checked={wizard.requireVerification} onChange={(e) => setWizard({ ...wizard, requireVerification: e.target.checked })} className="accent-[#2563EB]" /> Require identity/email verification before qualification</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={wizard.requireMarketingConsent} onChange={(e) => setWizard({ ...wizard, requireMarketingConsent: e.target.checked })} className="accent-[#2563EB]" /> Require explicit marketing consent</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={wizard.guardianConsentUnder18} onChange={(e) => setWizard({ ...wizard, guardianConsentUnder18: e.target.checked })} className="accent-[#2563EB]" /> Allow under-18 with verifiable guardian consent</label>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1"><span className="font-medium">Total Budget (USD)</span><input type="number" min={100} value={wizard.budgetUsd} onChange={(e) => setWizard({ ...wizard, budgetUsd: Number(e.target.value) })} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" /></label>
                  <label className="space-y-1"><span className="font-medium">Duration (Days)</span><input type="number" min={1} max={365} value={wizard.durationDays} onChange={(e) => setWizard({ ...wizard, durationDays: Number(e.target.value) })} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" /></label>
                </div>
                <label className="block space-y-1"><span className="font-medium">Primary Reward Title</span><input value={wizard.rewardTitle} onChange={(e) => setWizard({ ...wizard, rewardTitle: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" /></label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1"><span className="font-medium">Unit Value (USD)</span><input type="number" min={0} value={wizard.rewardValueUsd} onChange={(e) => setWizard({ ...wizard, rewardValueUsd: Number(e.target.value) })} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" /></label>
                  <label className="space-y-1"><span className="font-medium">Quantity</span><input type="number" min={1} value={wizard.rewardQty} onChange={(e) => setWizard({ ...wizard, rewardQty: Number(e.target.value) })} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" /></label>
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="space-y-3 text-xs">
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 space-y-1.5 tabular-nums">
                  <div className="font-semibold text-sm">{wizard.name || 'Untitled Campaign'}</div>
                  <div>{wizard.category} · {wizard.durationDays} days · Budget {fmtUsd(wizard.budgetUsd)}</div>
                  <div>Ages {wizard.minAge}–{wizard.maxAge} · Reward: {wizard.rewardQty}× {wizard.rewardTitle} ({fmtUsd(wizard.rewardValueUsd)})</div>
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
    </div>
  );
};
