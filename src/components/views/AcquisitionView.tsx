import React, { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiRequest } from '../../utils/meridianApi';
import { fmtNum, fmtUsd, statusColorClass } from '../../types/meridian';

interface AcquisitionViewProps {
  orgId: string;
  darkMode: boolean;
}

export const AcquisitionView: React.FC<AcquisitionViewProps> = ({ orgId, darkMode }) => {
  const [model, setModel] = useState<'first_touch' | 'last_touch' | 'linear_multi_touch'>('linear_multi_touch');
  const [data, setData] = useState<any | null>(null);

  useEffect(() => {
    apiRequest(`/api/acquisition?orgId=${encodeURIComponent(orgId)}&model=${model}`)
      .then(setData)
      .catch(() => setData(null));
  }, [orgId, model]);

  if (!data) return <div className="h-64 rounded-xl bg-slate-200/60 dark:bg-slate-800/50 animate-pulse" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Acquisition & Referral Engine</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Track channel quality, cost per verified user, multi-stage referral funnel, and recalculable attribution models.
          </p>
        </div>
        <select
          value={model}
          onChange={(e) => setModel(e.target.value as any)}
          aria-label="Attribution model"
          className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-medium"
        >
          <option value="linear_multi_touch">Linear Multi-Touch</option>
          <option value="first_touch">First Touch</option>
          <option value="last_touch">Last Touch</option>
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold mb-1">Channel Quality ({model.replace(/_/g, ' ')})</h2>
          <p className="text-xs text-slate-500 mb-4">Attributed users vs verified users by channel</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.attribution}>
                <CartesianGrid strokeDasharray="3 3" stroke={darkMode ? '#1E293B' : '#E2E8F0'} vertical={false} />
                <XAxis dataKey="channel" tick={{ fill: darkMode ? '#94A3B8' : '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: darkMode ? '#94A3B8' : '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: darkMode ? '#0F172A' : '#FFFFFF', borderColor: darkMode ? '#334155' : '#E2E8F0', fontSize: 12 }} />
                <Bar dataKey="attributedUsers" name="Attributed" fill="#2563EB" radius={[4, 4, 0, 0]} />
                <Bar dataKey="verifiedUsers" name="Verified" fill="#16A34A" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold">6-Stage Referral Funnel</h2>
          <div className="space-y-2.5 pt-1">
            {data.referralFunnel.map((stage: any, idx: number) => {
              const topCount = Math.max(1, data.referralFunnel[0]?.count || 1);
              const pct = Math.min(100, Math.round((stage.count / topCount) * 100));
              return (
                <div key={stage.stage} className="space-y-1 text-xs tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-600 dark:text-slate-300">{idx + 1}. {stage.label}</span>
                    <span className="font-semibold">{fmtNum(stage.count)} ({pct}%)</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div className="h-full bg-[#2563EB] rounded-full transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Attribution Cost Table */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold">Channel Efficiency Breakdown</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-4 font-medium">Channel</th>
                <th className="py-2.5 px-3 font-medium text-right">Attributed Users</th>
                <th className="py-2.5 px-3 font-medium text-right">Verified %</th>
                <th className="py-2.5 px-3 font-medium text-right">Total Spend</th>
                <th className="py-2.5 px-3 font-medium text-right">Cost / Verified</th>
                <th className="py-2.5 px-4 font-medium text-right">Avg Engagement</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 tabular-nums">
              {data.attribution.map((row: any) => (
                <tr key={row.channel}>
                  <td className="py-2.5 px-4 font-medium capitalize">{row.channel}</td>
                  <td className="py-2.5 px-3 text-right">{row.attributedUsers}</td>
                  <td className="py-2.5 px-3 text-right">{row.verificationRatePct}%</td>
                  <td className="py-2.5 px-3 text-right">{fmtUsd(row.spendUsd)}</td>
                  <td className="py-2.5 px-3 text-right font-semibold">{fmtUsd(row.costPerVerifiedUser)}</td>
                  <td className="py-2.5 px-4 text-right">{row.avgEngagementScore}/100</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Referral Leaderboard */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold">Top Referral Ambassadors</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-4 font-medium">Ambassador</th>
                <th className="py-2.5 px-3 font-medium">Code</th>
                <th className="py-2.5 px-3 font-medium">Country</th>
                <th className="py-2.5 px-3 font-medium">Verification</th>
                <th className="py-2.5 px-4 font-medium text-right">Verified Referrals</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 tabular-nums">
              {data.leaderboard.map((l: any) => (
                <tr key={l.userId}>
                  <td className="py-2.5 px-4 font-medium">{l.name}</td>
                  <td className="py-2.5 px-3 font-mono text-slate-500">{l.code}</td>
                  <td className="py-2.5 px-3">{l.country}</td>
                  <td className={`py-2.5 px-3 capitalize font-medium ${statusColorClass(l.verificationStatus)}`}>{l.verificationStatus.replace('_', ' ')}</td>
                  <td className="py-2.5 px-4 text-right font-semibold">{fmtNum(l.referrals)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
