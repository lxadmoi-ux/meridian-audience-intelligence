import React, { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { FlaskConical } from 'lucide-react';
import { apiRequest } from '../../utils/meridianApi';
import { fmtNum, fmtUsd } from '../../types/meridian';

interface SimulatorViewProps {
  orgId: string;
  darkMode: boolean;
  onCreateDraftFromScenario: (draft: {
    name: string;
    budgetUsd: number;
    durationDays: number;
    targetGeoIds: string[];
    payoutRail?: 'fiat' | 'crypto' | 'none';
    payoutCurrency?: string;
    payoutNetwork?: string;
  }) => void;
}

export const SimulatorView: React.FC<SimulatorViewProps> = ({
  orgId,
  darkMode,
  onCreateDraftFromScenario,
}) => {
  const [scenarios, setScenarios] = useState<Array<{
    name: string;
    targetGeoIds: string[];
    budgetUsd: number;
    durationDays: number;
    expectedEntryIncentiveUsd: number;
    channelMix: string;
    payoutRail: 'fiat' | 'crypto' | 'none';
  }>>([
    { name: 'Conservative (Nigeria Paid)', targetGeoIds: ['ctry_ng'], budgetUsd: 5000, durationDays: 30, expectedEntryIncentiveUsd: 100, channelMix: 'paid', payoutRail: 'fiat' },
    { name: 'Viral Referral (West Africa)', targetGeoIds: ['ctry_ng', 'ctry_gh'], budgetUsd: 5000, durationDays: 30, expectedEntryIncentiveUsd: 250, channelMix: 'referral', payoutRail: 'crypto' },
    { name: 'Balanced Multi-Market', targetGeoIds: ['ctry_ng', 'ctry_ke', 'ctry_gb'], budgetUsd: 10000, durationDays: 45, expectedEntryIncentiveUsd: 150, channelMix: 'campaign', payoutRail: 'crypto' },
  ]);
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const runSimulation = async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/api/campaigns/simulate', {
        method: 'POST',
        body: JSON.stringify({ orgId: orgId === 'all' ? undefined : orgId, scenarios }),
      });
      setResults(res.results || []);
    } finally {
      setLoading(false);
    }
  };

  const chartData = results.map((r) => ({
    name: r.name,
    registrations: r.estimates.expectedRegistrations,
    verified: r.estimates.expectedVerifiedUsers,
    viralLift: r.estimates.referralViralLiftUsers,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Campaign Scenario Simulator</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Compare directional acquisition projections side-by-side before committing campaign budget.
          </p>
        </div>
        <button
          type="button"
          onClick={runSimulation}
          disabled={loading}
          className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium flex items-center gap-1.5"
        >
          <FlaskConical className="w-3.5 h-3.5" />
          <span>{loading ? 'Running…' : 'Run Simulation'}</span>
        </button>
      </div>

      {/* Scenario Input Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {scenarios.map((sc, idx) => (
          <div key={idx} className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-xs">
            <input
              value={sc.name}
              onChange={(e) => setScenarios((p) => p.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))}
              className="w-full h-8 px-2.5 rounded-lg font-semibold bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-slate-500">Budget (USD)</span>
                <input type="number" min={100} value={sc.budgetUsd} onChange={(e) => setScenarios((p) => p.map((x, i) => (i === idx ? { ...x, budgetUsd: Number(e.target.value) } : x)))} className="w-full h-8 px-2 rounded border border-slate-200 dark:border-slate-700 bg-transparent tabular-nums" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Duration (days)</span>
                <input type="number" min={1} max={365} value={sc.durationDays} onChange={(e) => setScenarios((p) => p.map((x, i) => (i === idx ? { ...x, durationDays: Number(e.target.value) } : x)))} className="w-full h-8 px-2 rounded border border-slate-200 dark:border-slate-700 bg-transparent tabular-nums" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Incentive ($)</span>
                <input type="number" min={0} value={sc.expectedEntryIncentiveUsd} onChange={(e) => setScenarios((p) => p.map((x, i) => (i === idx ? { ...x, expectedEntryIncentiveUsd: Number(e.target.value) } : x)))} className="w-full h-8 px-2 rounded border border-slate-200 dark:border-slate-700 bg-transparent tabular-nums" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Channel Mix</span>
                <select value={sc.channelMix} onChange={(e) => setScenarios((p) => p.map((x, i) => (i === idx ? { ...x, channelMix: e.target.value } : x)))} className="w-full h-8 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120]">
                  <option value="referral">Referral</option>
                  <option value="campaign">Campaign</option>
                  <option value="paid">Paid Media</option>
                  <option value="partner">Partner</option>
                  <option value="organic">Organic</option>
                </select>
              </label>
              <label className="space-y-1 col-span-2">
                <span className="text-slate-500">Winner Payout Rail</span>
                <select
                  value={sc.payoutRail}
                  onChange={(e) =>
                    setScenarios((p) =>
                      p.map((x, i) =>
                        i === idx ? { ...x, payoutRail: e.target.value as 'fiat' | 'crypto' | 'none' } : x
                      )
                    )
                  }
                  className="w-full h-8 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120]"
                >
                  <option value="fiat">Fiat · Bank Transfer</option>
                  <option value="crypto">Crypto · Wallet (USDT/USDC)</option>
                  <option value="none">Non-Monetary Prize</option>
                </select>
              </label>
            </div>
          </div>
        ))}
      </div>

      {/* Results */}
      {results.length > 0 && (
        <>
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <h2 className="text-sm font-semibold mb-3">Projected Audience Outcome Comparison</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={darkMode ? '#1E293B' : '#E2E8F0'} vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: darkMode ? '#94A3B8' : '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: darkMode ? '#94A3B8' : '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ backgroundColor: darkMode ? '#0F172A' : '#FFFFFF', borderColor: darkMode ? '#334155' : '#E2E8F0', fontSize: 12 }} />
                  <Bar dataKey="registrations" name="Expected Registrations" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="verified" name="Verified Users" fill="#16A34A" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="viralLift" name="Referral Lift" fill="#D97706" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {results.map((r, idx) => (
              <div key={idx} className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs tabular-nums">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold text-sm">{r.name}</div>
                  <span className="text-[11px] uppercase tracking-wider text-slate-500">Conf: {r.confidenceLevel}</span>
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between"><span className="text-slate-500">Projected Reach</span><span className="font-medium">{fmtNum(r.estimates.projectedReach)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Expected Registrations</span><span className="font-semibold">{fmtNum(r.estimates.expectedRegistrations)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Verified (range)</span><span className="font-semibold text-emerald-700 dark:text-emerald-400">{fmtNum(r.estimates.expectedVerifiedUsers)} ({fmtNum(r.estimates.rangeLowVerified)}–{fmtNum(r.estimates.rangeHighVerified)})</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Cost / Verified User</span><span className="font-medium">{fmtUsd(r.estimates.expectedCostPerVerifiedUsd)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Truemoi Readiness</span><span className="font-medium text-emerald-700 dark:text-emerald-400">{r.estimates.truemoiReadinessPct ?? 0}%</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Est. Payout Fees</span><span className="font-medium">{fmtUsd(r.estimates.estimatedPayoutFeesUsd ?? 0)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Est. Fraud Review Rate</span><span className="text-amber-600 dark:text-amber-400">{r.estimates.estimatedFraudReviewRatePct}%</span></div>
                </div>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1 text-[11px] text-slate-500">
                  {r.assumptions.slice(0, 3).map((a: string, i: number) => <div key={i}>· {a}</div>)}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const rail = scenarios[idx].payoutRail;
                    onCreateDraftFromScenario({
                      name: r.name,
                      budgetUsd: r.budgetUsd,
                      durationDays: r.durationDays,
                      targetGeoIds: scenarios[idx].targetGeoIds,
                      payoutRail: rail,
                      payoutCurrency: rail === 'crypto' ? 'USDT' : rail === 'fiat' ? 'USD' : undefined,
                      payoutNetwork: rail === 'crypto' ? 'TRC20' : undefined,
                    });
                  }}
                  className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Create campaign draft
                </button>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Formula disclosure: {results[0].formulaDisclosure}
          </p>
        </>
      )}
    </div>
  );
};
