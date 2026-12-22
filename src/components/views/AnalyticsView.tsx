import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Banknote, Download, Scale, Send, Share2, Sparkles, Target, Trash2, Wallet } from 'lucide-react';
import { apiRequest, downloadRowsAsCsv } from '../../utils/meridianApi';
import { fmtNum, fmtUsd } from '../../types/meridian';

interface AnalyticsViewProps {
  orgId: string;
  rangeDays: number;
  darkMode: boolean;
}

interface AiHistoryItem {
  id: string;
  question: string;
  answer: string;
  keyMetricsCited: string[];
  recommendedAction: string;
  dataLimitations: string;
  dateRangeDays: number;
  askedAt: string;
}

const SAMPLE_QUESTIONS = [
  'Which country shows the strongest combination of growth and low acquisition cost?',
  'Which sub-national regions should we prioritize for our next creator campaign?',
  'Compare our acquisition channels and summarize key risks or anomalies.',
];

function heatCellClass(pct: number): string {
  if (pct >= 75) return 'bg-emerald-600/20 text-emerald-800 dark:bg-emerald-500/25 dark:text-emerald-200 font-semibold';
  if (pct >= 55) return 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 font-medium';
  if (pct >= 35) return 'bg-blue-500/12 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300';
  if (pct > 0) return 'bg-amber-500/12 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300';
  return 'text-slate-400';
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({ orgId, rangeDays, darkMode }) => {
  const [insights, setInsights] = useState<any | null>(null);
  const [commandCenter, setCommandCenter] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [question, setQuestion] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiHistory, setAiHistory] = useState<AiHistoryItem[]>([]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      apiRequest(`/api/analytics/insights?orgId=${encodeURIComponent(orgId)}&rangeDays=${rangeDays}`),
      apiRequest(`/api/intelligence/command-center?orgId=${encodeURIComponent(orgId)}`).catch(() => null),
    ])
      .then(([ins, cc]) => {
        if (!active) return;
        setInsights(ins);
        setCommandCenter(cc);
      })
      .catch(() => {
        if (!active) return;
        setInsights(null);
        setCommandCenter(null);
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [orgId, rangeDays]);

  const askAi = async (promptText?: string) => {
    const q = (promptText ?? question).trim();
    if (q.length < 4) return;
    setQuestion(q);
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await apiRequest('/api/ai/query', {
        method: 'POST',
        body: JSON.stringify({ question: q, orgId: orgId === 'all' ? undefined : orgId, rangeDays }),
      });
      setAiHistory((prev) => [
        {
          id: `qa_${Date.now()}`,
          question: q,
          answer: res.answer,
          keyMetricsCited: res.keyMetricsCited || [],
          recommendedAction: res.recommendedAction || '',
          dataLimitations: res.dataLimitations || '',
          dateRangeDays: res.dateRangeDays || rangeDays,
          askedAt: new Date().toLocaleTimeString(),
        },
        ...prev.slice(0, 9),
      ]);
      setQuestion('');
    } catch (err) {
      setAiError((err as Error).message);
    } finally {
      setAiLoading(false);
    }
  };

  const axisColor = darkMode ? '#94A3B8' : '#64748B';
  const gridColor = darkMode ? '#1E293B' : '#E2E8F0';
  const tooltipStyle = {
    backgroundColor: darkMode ? '#0F172A' : '#FFFFFF',
    borderColor: darkMode ? '#334155' : '#E2E8F0',
    fontSize: 12,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Predictive Analytics & AI Assistant</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Growth velocity, interest efficiency, country × channel mix, cohort retention heatmap, anomaly detection, and grounded AI queries ({rangeDays}d window).
          </p>
        </div>
        {insights && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadRowsAsCsv(
                  `argxi-audience-clusters-${rangeDays}d.csv`,
                  ['name', 'size', 'avgEngagement', 'avgCpaUsd', 'description'],
                  insights.clusters
                )
              }
              className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" /> Clusters CSV
            </button>
            <button
              type="button"
              onClick={() =>
                downloadRowsAsCsv(
                  `argxi-audience-interests-${rangeDays}d.csv`,
                  ['interest', 'users', 'verifiedPct', 'avgEngagement', 'avgCpaUsd'],
                  insights.interestPerformance || []
                )
              }
              className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" /> Interests CSV
            </button>
            <button
              type="button"
              onClick={() =>
                downloadRowsAsCsv(
                  `argxi-audience-cohorts-${rangeDays}d.csv`,
                  ['cohort', 'size', 'w1Pct', 'd30Pct', 'd60Pct'],
                  insights.cohorts
                )
              }
              className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" /> Cohorts CSV
            </button>
          </div>
        )}
      </div>

      {/* Natural-Language AI Analytics Query */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#2563EB] dark:text-blue-400" />
            <h2 className="text-sm font-semibold">Ask Argxi Audience</h2>
          </div>
          {aiHistory.length > 0 && (
            <button
              type="button"
              onClick={() => setAiHistory([])}
              className="text-xs text-slate-500 hover:text-red-600 flex items-center gap-1"
            >
              <Trash2 className="w-3 h-3" /> Clear session
            </button>
          )}
        </div>

        {insights && !insights.hasGeminiKey && (
          <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300">
            Live AI queries are currently unavailable. All charts, cohorts, and insights below remain fully available.
          </div>
        )}

        <div className="flex gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && askAi()}
            placeholder="Ask about market penetration, top regions, channel efficiency, or anomalies…"
            className="flex-1 h-10 px-3 rounded-lg text-sm bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700"
          />
          <button
            type="button"
            disabled={aiLoading || question.trim().length < 4}
            onClick={() => askAi()}
            className="h-10 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{aiLoading ? 'Analyzing…' : 'Query'}</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {SAMPLE_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => askAi(q)}
              className="text-xs text-slate-600 dark:text-slate-400 hover:text-[#2563EB] dark:hover:text-blue-400 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 transition-colors"
            >
              {q}
            </button>
          ))}
        </div>

        {aiError && (
          <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300">
            {aiError}
          </div>
        )}

        {aiHistory.length > 0 && (
          <div className="space-y-3 pt-1">
            {aiHistory.map((item) => (
              <div
                key={item.id}
                className="p-4 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2 text-slate-500">
                  <span className="font-semibold text-slate-800 dark:text-slate-100">{item.question}</span>
                  <span className="text-[11px] shrink-0 tabular-nums">{item.askedAt} · {item.dateRangeDays}d</span>
                </div>
                <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">{item.answer}</p>
                {item.keyMetricsCited.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                    <span className="font-semibold">Key Metrics Cited: </span>
                    <span className="text-slate-600 dark:text-slate-400">{item.keyMetricsCited.join(' · ')}</span>
                  </div>
                )}
                {item.recommendedAction && (
                  <div>
                    <span className="font-semibold">Recommended Action: </span>
                    <span className="text-slate-600 dark:text-slate-400">{item.recommendedAction}</span>
                  </div>
                )}
                {item.dataLimitations && (
                  <div className="text-[11px] text-slate-500">Limitations: {item.dataLimitations}</div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {commandCenter && (
        <div className="space-y-4">
          {/* Smart Launch Recommendations */}
          {Array.isArray(commandCenter.recommendations) && commandCenter.recommendations.length > 0 && (
            <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Target className="w-4 h-4 text-[#2563EB] dark:text-blue-400" />
                  <h2 className="text-sm font-semibold">Smart Campaign Launch Recommendations</h2>
                </div>
                <span className="text-xs text-slate-500">Ranked by opportunity score, Truemoi readiness &amp; payout rail fit</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs tabular-nums">
                {commandCenter.recommendations.map((rec: any) => (
                  <div
                    key={rec.geoId}
                    className="p-4 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 space-y-2.5 flex flex-col justify-between"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">{rec.name}</div>
                          <div className="text-[11px] text-slate-500">{rec.localLevelLabel || rec.level}</div>
                        </div>
                        <span className="text-xs font-semibold px-2 py-0.5 rounded bg-blue-500/10 text-blue-700 dark:text-blue-300">
                          {rec.opportunityScore}/100
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">{rec.rationale}</p>
                    </div>
                    <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 grid grid-cols-2 gap-1.5 text-[11px]">
                      <div className="flex items-center gap-1 font-medium">
                        {rec.recommendedRail === 'crypto' ? (
                          <Wallet className="w-3.5 h-3.5 text-indigo-500" />
                        ) : (
                          <Banknote className="w-3.5 h-3.5 text-emerald-600" />
                        )}
                        <span>
                          {rec.recommendedCurrency}
                          {rec.recommendedNetwork ? ` (${rec.recommendedNetwork})` : ''}
                        </span>
                      </div>
                      <div className="text-right text-slate-500">
                        Budget: <strong className="text-slate-900 dark:text-slate-200">{fmtUsd(rec.suggestedBudgetUsd)}</strong>
                      </div>
                      <div className="text-slate-500">
                        Truemoi Ready: <strong className="text-emerald-700 dark:text-emerald-400">{rec.truemoiReadyPct}%</strong>
                      </div>
                      <div className="text-right text-slate-500">
                        Est. Verified: <strong className="text-slate-900 dark:text-slate-200">{fmtNum(rec.expectedVerifiedUsers)}</strong>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Audience Propensity Tiers + Fiat vs Crypto Payout Economics */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {commandCenter.propensity && (
              <section className="lg:col-span-7 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold">Audience Propensity &amp; Retention Tiers</h2>
                    <p className="text-xs text-slate-500">
                      Composite score across recency, frequency, verification, referrals &amp; safety.
                    </p>
                  </div>
                  <span className="text-xs font-semibold tabular-nums text-[#2563EB] dark:text-blue-400">
                    Avg {commandCenter.propensity.avgPropensityScore}/100 ({fmtNum(commandCenter.propensity.totalMembers)} members)
                  </span>
                </div>
                <div className="h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={commandCenter.propensity.tierBreakdown || []} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                      <XAxis dataKey="tier" tick={{ fontSize: 10, fill: axisColor }} />
                      <YAxis tick={{ fontSize: 11, fill: axisColor }} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="count" name="Members" fill="#2563EB" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="verifiedPct" name="Verified %" fill="#10B981" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>
            )}

            {commandCenter.payoutIntelligence && (
              <section className="lg:col-span-5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs tabular-nums">
                <div>
                  <h2 className="text-sm font-semibold">Payout Rail Economics (Fiat vs Crypto)</h2>
                  <p className="text-xs text-slate-500">
                    {commandCenter.payoutIntelligence.totalDispatched} dispatched · {commandCenter.payoutIntelligence.awaitingApprovalCount} awaiting approval · {commandCenter.payoutIntelligence.awaitingDestinationCount} awaiting destination
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {(['fiat', 'crypto'] as const).map((railKey) => {
                    const stats = commandCenter.payoutIntelligence[railKey];
                    if (!stats) return null;
                    const isCrypto = railKey === 'crypto';
                    return (
                      <div
                        key={railKey}
                        className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 space-y-2"
                      >
                        <div className="flex items-center gap-1.5 font-semibold text-sm">
                          {isCrypto ? <Wallet className="w-4 h-4 text-indigo-500" /> : <Banknote className="w-4 h-4 text-emerald-600" />}
                          <span>{isCrypto ? 'Crypto' : 'Fiat'}</span>
                        </div>
                        <div className="space-y-1 text-[11px]">
                          <div className="flex justify-between">
                            <span className="text-slate-500">Campaigns</span>
                            <span className="font-medium">{fmtNum(stats.campaignsCount)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500">Entries</span>
                            <span className="font-medium">{fmtNum(stats.entriesCount)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500">Volume</span>
                            <span className="font-semibold">{fmtUsd(stats.totalVolumeUsd)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500">Pending</span>
                            <span className="text-amber-600 dark:text-amber-400 font-medium">{fmtUsd(stats.pendingLiabilityUsd)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500">Success rate</span>
                            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">{stats.successRatePct}%</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        </div>
      )}

      {insights?.equityIntelligence && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Scale className="w-4 h-4 text-[#2563EB] dark:text-blue-400" />
              <h2 className="text-sm font-semibold">Audience Win-Equity, Growth Fairness &amp; Viral Loop</h2>
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              {insights.equityIntelligence.totalDrawRuns || 0} audited draw batch(es) · {insights.equityIntelligence.payoutReadyPct}% payout-ready
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs tabular-nums">
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-slate-500">Fairness Equity Score</div>
              <div className="text-2xl font-semibold text-emerald-700 dark:text-emerald-400 mt-1">
                {insights.equityIntelligence.equityScore}/100
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Member Gini {insights.equityIntelligence.winnerGiniIndex} · Region Gini {insights.equityIntelligence.regionalGiniIndex}
              </div>
            </div>
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-slate-500">Zero-Win Active Regions</div>
              <div className="text-2xl font-semibold mt-1">
                {insights.equityIntelligence.zeroWinRegions?.length ?? 0}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Territories with 0 wins yet</div>
            </div>
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-slate-500">Newcomers (30d)</div>
              <div className="text-2xl font-semibold mt-1">
                {fmtNum(insights.equityIntelligence.newUsers30d)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Eligible for new-member boost</div>
            </div>
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-slate-500 flex items-center gap-1">
                <Share2 className="w-3 h-3" /> Viral K-Factor
              </div>
              <div className="text-2xl font-semibold mt-1">
                {insights.equityIntelligence.viralMetrics?.kFactor ?? 0}×
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {insights.equityIntelligence.viralMetrics?.completedReferrals ?? 0} conversions · {insights.equityIntelligence.viralMetrics?.verifiedReferralSharePct ?? 0}% verified
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-6 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div>
                <h3 className="text-sm font-semibold">Member Win-Drought Distribution</h3>
                <p className="text-xs text-slate-500">Powers anti-fatigue weighting so repeat winners don&apos;t crowd out active members.</p>
              </div>
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={insights.equityIntelligence.memberEquityBreakdown || []} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="bucket" tick={{ fontSize: 10, fill: axisColor }} />
                    <YAxis tick={{ fontSize: 11, fill: axisColor }} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="count" name="Members" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-6 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div>
                <h3 className="text-sm font-semibold">Pool Conversion Funnel (Share → Payout)</h3>
                <p className="text-xs text-slate-500">End-to-end efficiency across shared links, qualified entries, draws &amp; payouts.</p>
              </div>
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={insights.poolFunnel || []} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="stage" tick={{ fontSize: 10, fill: axisColor }} />
                    <YAxis tick={{ fontSize: 11, fill: axisColor }} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="count" name="Count" fill="#10B981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
            <div className="lg:col-span-6 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
                <h3 className="text-sm font-semibold">Zero-Win Active Regions (Growth Targets)</h3>
                <p className="text-xs text-slate-500">Regions prioritized by Location Growth &amp; Balanced Equity draws.</p>
              </div>
              {insights.equityIntelligence.zeroWinRegions?.length === 0 ? (
                <div className="p-5 text-slate-500">Every active region with 2+ members has already recorded at least one winner.</div>
              ) : (
                <table className="w-full text-left">
                  <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2 px-4 font-medium">Region</th>
                      <th className="py-2 px-3 font-medium text-right">Members</th>
                      <th className="py-2 px-3 font-medium text-right">Verified</th>
                      <th className="py-2 px-4 font-medium text-right">Wins</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 tabular-nums">
                    {insights.equityIntelligence.zeroWinRegions.slice(0, 8).map((r: any) => (
                      <tr key={r.geoId}>
                        <td className="py-2 px-4 font-medium">
                          {r.name}
                          {r.parentName && <span className="text-slate-400 font-normal"> · {r.parentName}</span>}
                        </td>
                        <td className="py-2 px-3 text-right">{fmtNum(r.registeredUsers)}</td>
                        <td className="py-2 px-3 text-right text-emerald-700 dark:text-emerald-400">{fmtNum(r.verifiedUsers)}</td>
                        <td className="py-2 px-4 text-right font-semibold text-amber-600 dark:text-amber-400">0</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="lg:col-span-6 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div>
                <h3 className="text-sm font-semibold">Active Pool Auto-Close Velocity</h3>
                <p className="text-xs text-slate-500">Live fill progress and projected close ETA based on entry pace.</p>
              </div>
              {insights.equityIntelligence.poolVelocity?.length === 0 ? (
                <div className="text-slate-500 py-4">No active pools currently tracking velocity.</div>
              ) : (
                <div className="space-y-3 tabular-nums">
                  {insights.equityIntelligence.poolVelocity.slice(0, 6).map((pv: any) => (
                    <div key={pv.campaignId} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium truncate">{pv.name}</span>
                        <span className="text-slate-500 shrink-0">
                          {fmtNum(pv.entryCount)}/{fmtNum(pv.maxEntries)} ({pv.fillPct}%) · {pv.winnerCount}w
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div className="h-full rounded-full bg-[#2563EB]" style={{ width: `${Math.min(100, pv.fillPct)}%` }} />
                      </div>
                      <div className="text-[11px] text-slate-500 flex justify-between">
                        <span>{pv.closeOnMaxEntries ? 'Auto-closes at cap' : 'Closes on date'} · {pv.drawMode.replace(/_/g, ' ')}</span>
                        <span>{pv.hourlyRate}/hr</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {loading && !insights ? (
        <div className="h-64 rounded-xl bg-slate-200/60 dark:bg-slate-800/50 animate-pulse" />
      ) : insights && (
        <>
          {/* Forecast & Velocity Summary Cards */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="text-xs text-slate-500">Projected New Users (Next 30d)</div>
              <div className="text-2xl font-semibold mt-1">{fmtNum(insights.forecastNext30Days.projectedNewUsers)}</div>
              <div className="text-xs text-slate-500 mt-1">Baseline: {fmtNum(insights.forecastNext30Days.baselineNewUsers30d)}</div>
            </div>
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="text-xs text-slate-500">Trend Assumption Applied</div>
              <div className="text-2xl font-semibold mt-1">{insights.forecastNext30Days.growthAssumptionPct >= 0 ? '+' : ''}{insights.forecastNext30Days.growthAssumptionPct}%</div>
              <div className="text-xs text-slate-500 mt-1">Bounded linear velocity</div>
            </div>
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="text-xs text-slate-500">Period Verification Rate</div>
              <div className="text-2xl font-semibold text-emerald-700 dark:text-emerald-400 mt-1">
                {insights.velocitySummary?.verificationRatePct ?? 0}%
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Avg {insights.velocitySummary?.avgDailyRegistrations ?? 0} signups / day
              </div>
            </div>
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="text-xs text-slate-500">Detected Anomalies</div>
              <div className="text-2xl font-semibold mt-1">{insights.anomalies.length}</div>
              <div className="text-xs text-slate-500 mt-1">Rolling z-score |z| ≥ 1.8</div>
            </div>
          </section>

          {/* Daily Velocity Chart + Anomaly Detail Panel */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <section className="lg:col-span-8 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold">Daily Registration & Verification Velocity</h2>
                  <p className="text-xs text-slate-500">{insights.forecastNext30Days.disclosure}</p>
                </div>
              </div>
              <div className="h-[250px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={insights.dailyVelocity || []} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: axisColor }} minTickGap={20} />
                    <YAxis tick={{ fontSize: 11, fill: axisColor }} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Area type="monotone" dataKey="registrations" name="Registrations" stroke="#2563EB" fill="#2563EB" fillOpacity={0.14} strokeWidth={2} />
                    <Area type="monotone" dataKey="verified" name="Verified" stroke="#10B981" fill="#10B981" fillOpacity={0.14} strokeWidth={2} />
                    <Area type="monotone" dataKey="entries" name="Campaign Entries" stroke="#F59E0B" fill="#F59E0B" fillOpacity={0.08} strokeWidth={1.5} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="lg:col-span-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                <h2 className="text-sm font-semibold">Spike & Drop Anomalies</h2>
              </div>
              {insights.anomalies.length === 0 ? (
                <div className="text-xs text-slate-500 py-8 text-center">
                  No statistically significant anomalies detected in the last {rangeDays} days.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[245px] overflow-y-auto pr-1 text-xs tabular-nums">
                  {insights.anomalies.map((a: any, idx: number) => (
                    <div
                      key={`${a.date}-${idx}`}
                      className="p-3 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">{a.date}</span>
                        <span className={`font-semibold uppercase text-[11px] ${a.direction === 'spike' ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                          {a.direction} (z={a.zScore})
                        </span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-400">
                        Observed <strong className="text-slate-900 dark:text-slate-200">{a.value}</strong> vs baseline {a.baselineMean ?? a.mean ?? '—'}
                      </div>
                      {a.summary && <div className="text-[11px] text-slate-500">{a.summary}</div>}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Interest Affinity vs Engagement & Avg CPA */}
          {insights.interestPerformance?.length > 0 && (
            <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div>
                <h2 className="text-sm font-semibold">Interest Affinity: Audience Size, Engagement & CPA Efficiency</h2>
                <p className="text-xs text-slate-500">Identify high-engagement, lower-cost interest segments for upcoming campaigns.</p>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                <div className="lg:col-span-6 h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={insights.interestPerformance.slice(0, 8)} margin={{ top: 8, right: 8, left: -12, bottom: 28 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                      <XAxis dataKey="interest" tick={{ fontSize: 10, fill: axisColor }} angle={-22} textAnchor="end" interval={0} />
                      <YAxis tick={{ fontSize: 11, fill: axisColor }} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend wrapperStyle={{ fontSize: 11, paddingTop: 10 }} />
                      <Bar dataKey="avgEngagement" name="Avg Engagement" fill="#2563EB" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="verifiedPct" name="Verified %" fill="#10B981" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="lg:col-span-6 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="py-2 px-3 font-medium">Interest</th>
                        <th className="py-2 px-3 font-medium text-right">Users</th>
                        <th className="py-2 px-3 font-medium text-right">Verified</th>
                        <th className="py-2 px-3 font-medium text-right">Eng.</th>
                        <th className="py-2 px-3 font-medium text-right">Avg CPA</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 tabular-nums">
                      {insights.interestPerformance.slice(0, 8).map((ip: any) => (
                        <tr key={ip.interest}>
                          <td className="py-2 px-3 font-medium">{ip.interest}</td>
                          <td className="py-2 px-3 text-right">{fmtNum(ip.users)}</td>
                          <td className="py-2 px-3 text-right text-emerald-700 dark:text-emerald-400">{ip.verifiedPct}%</td>
                          <td className="py-2 px-3 text-right">{ip.avgEngagement}</td>
                          <td className="py-2 px-3 text-right">{fmtUsd(ip.avgCpaUsd)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {/* Behavioral Clusters + Cohort Retention Heatmap */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-semibold">Behavioral Audience Clusters</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Cluster</th>
                      <th className="py-2.5 px-3 font-medium text-right">Users</th>
                      <th className="py-2.5 px-3 font-medium text-right">Avg Eng.</th>
                      <th className="py-2.5 px-4 font-medium text-right">Avg CPA</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 tabular-nums">
                    {insights.clusters.map((c: any) => (
                      <tr key={c.name}>
                        <td className="py-2.5 px-4">
                          <div className="font-medium">{c.name}</div>
                          <div className="text-[11px] text-slate-500">{c.description}</div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold">{fmtNum(c.size)}</td>
                        <td className="py-2.5 px-3 text-right">{c.avgEngagement}/100</td>
                        <td className="py-2.5 px-4 text-right">{fmtUsd(c.avgCpaUsd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-semibold">Cohort Retention Heatmap</h2>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Cohort</th>
                    <th className="py-2.5 px-2 font-medium text-right">Size</th>
                    <th className="py-2.5 px-2 font-medium text-center">W1</th>
                    <th className="py-2.5 px-2 font-medium text-center">D30</th>
                    <th className="py-2.5 px-4 font-medium text-center">D60</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 tabular-nums">
                  {insights.cohorts.map((ch: any) => (
                    <tr key={ch.cohort}>
                      <td className="py-2.5 px-4 font-medium">{ch.cohort}</td>
                      <td className="py-2.5 px-2 text-right">{fmtNum(ch.size)}</td>
                      <td className={`py-2.5 px-2 text-center ${heatCellClass(ch.w1Pct)}`}>{ch.w1Pct}%</td>
                      <td className={`py-2.5 px-2 text-center ${heatCellClass(ch.d30Pct)}`}>{ch.d30Pct}%</td>
                      <td className={`py-2.5 px-4 text-center ${heatCellClass(ch.d60Pct)}`}>{ch.d60Pct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Country x Channel Cross-Tab Matrix */}
          {insights.geoChannelMatrix?.length > 0 && (
            <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-semibold">Country × Acquisition Channel Matrix</h2>
                <p className="text-xs text-slate-500">Top 6 first-party markets cross-tabulated by registration source.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Country</th>
                      {(insights.channelKeys || []).map((ch: string) => (
                        <th key={ch} className="py-2.5 px-3 font-medium text-right capitalize">{ch}</th>
                      ))}
                      <th className="py-2.5 px-3 font-medium text-right">Total</th>
                      <th className="py-2.5 px-4 font-medium text-right">Avg CPA</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 tabular-nums">
                    {insights.geoChannelMatrix.map((row: any) => (
                      <tr key={row.geoId}>
                        <td className="py-2.5 px-4 font-medium">{row.country}</td>
                        {(insights.channelKeys || []).map((ch: string) => (
                          <td key={ch} className="py-2.5 px-3 text-right text-slate-600 dark:text-slate-400">
                            {row.channels[ch] || 0}
                          </td>
                        ))}
                        <td className="py-2.5 px-3 text-right font-semibold">{fmtNum(row.total)}</td>
                        <td className="py-2.5 px-4 text-right">{fmtUsd(row.avgCpaUsd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};
