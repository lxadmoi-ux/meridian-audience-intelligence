import React, { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { apiRequest } from '../../utils/meridianApi';
import { fmtNum, statusColorClass } from '../../types/meridian';

interface TrustViewProps {
  orgId: string;
  permissions: string[];
}

export const TrustView: React.FC<TrustViewProps> = ({ orgId, permissions }) => {
  const [data, setData] = useState<any | null>(null);
  const [noteByCase, setNoteByCase] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const canReview = permissions.includes('trust:review');

  const load = async () => {
    const res = await apiRequest(`/api/trust?orgId=${encodeURIComponent(orgId)}`);
    setData(res);
  };

  useEffect(() => {
    load().catch(() => {});
  }, [orgId]);

  const decide = async (caseId: string, decision: 'cleared' | 'suspended' | 'reviewing' | 'appealed') => {
    const note = noteByCase[caseId]?.trim() || `Human trust review decision: ${decision}`;
    await apiRequest(`/api/trust/cases/${caseId}/decision`, {
      method: 'POST',
      body: JSON.stringify({ decision, note, falsePositive: decision === 'cleared' }),
    });
    setMessage(`Case ${caseId} updated to ${decision}.`);
    await load();
  };

  if (!data) return <div className="h-64 rounded-xl bg-slate-200/60 dark:bg-slate-800/50 animate-pulse" />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Fraud Detection & Trust Queue</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Automated risk signals never permanently terminate accounts on a single score — every punitive decision requires human review and supports appeals.
        </p>
      </div>

      {message && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300">
          {message}
        </div>
      )}

      <section className="grid grid-cols-2 lg:grid-cols-5 gap-4 tabular-nums">
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Open Queue</div>
          <div className="text-2xl font-semibold text-red-600 dark:text-red-400 mt-1">{fmtNum(data.stats.open)}</div>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Reviewing</div>
          <div className="text-2xl font-semibold text-amber-600 dark:text-amber-400 mt-1">{fmtNum(data.stats.reviewing)}</div>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Cleared</div>
          <div className="text-2xl font-semibold text-emerald-600 dark:text-emerald-400 mt-1">{fmtNum(data.stats.cleared)}</div>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Suspended</div>
          <div className="text-2xl font-semibold mt-1">{fmtNum(data.stats.suspended)}</div>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">False Positive Rate</div>
          <div className="text-2xl font-semibold mt-1">{data.stats.falsePositiveRatePct}%</div>
        </div>
      </section>

      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Human Investigation Queue</h2>
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>Auto-flag score ≥ {data.rules.autoFlagRiskScore}</span>
          </div>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {data.cases.slice(0, 20).map((c: any) => (
            <div key={c.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs">
              <div className="space-y-1 flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-sm">{c.userName}</span>
                  <span className="text-slate-500">{c.userEmail}</span>
                  <span className="text-slate-400">· {c.country}</span>
                  <span className={`font-semibold capitalize ${statusColorClass(c.status)}`}>{c.status}</span>
                </div>
                <div className="text-slate-600 dark:text-slate-400">
                  Risk Score <span className="font-semibold tabular-nums">{c.compositeRiskScore}/100</span> ·{' '}
                  {c.signals.map((s: any) => s.summary).join(' | ')}
                </div>
                {c.resolutionNote && (
                  <div className="text-[11px] text-slate-500">Resolution: {c.resolutionNote}</div>
                )}
              </div>

              {canReview && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <input
                    type="text"
                    placeholder="Reviewer note…"
                    value={noteByCase[c.id] || ''}
                    onChange={(e) => setNoteByCase((p) => ({ ...p, [c.id]: e.target.value }))}
                    className="h-8 w-44 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] text-xs"
                  />
                  <button type="button" onClick={() => decide(c.id, 'cleared')} className="h-8 px-2.5 rounded-lg border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 font-medium">Clear</button>
                  <button type="button" onClick={() => decide(c.id, 'suspended')} className="h-8 px-2.5 rounded-lg border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 font-medium">Suspend</button>
                  <button type="button" onClick={() => decide(c.id, 'appealed')} className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">Appeal</button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
