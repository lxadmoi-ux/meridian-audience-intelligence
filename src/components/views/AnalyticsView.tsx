import React, { useEffect, useState } from 'react';
import { Send, Sparkles } from 'lucide-react';
import { apiRequest } from '../../utils/meridianApi';
import { fmtNum, fmtUsd } from '../../types/meridian';

interface AnalyticsViewProps {
  orgId: string;
  rangeDays: number;
}

const SAMPLE_QUESTIONS = [
  'Which country shows the strongest combination of growth and low acquisition cost?',
  'Which sub-national regions should we prioritize for our next creator campaign?',
  'Compare our acquisition channels and summarize key risks or anomalies.',
];

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({ orgId, rangeDays }) => {
  const [insights, setInsights] = useState<any | null>(null);
  const [question, setQuestion] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<any | null>(null);

  useEffect(() => {
    apiRequest(`/api/analytics/insights?orgId=${encodeURIComponent(orgId)}`)
      .then(setInsights)
      .catch(() => setInsights(null));
  }, [orgId]);

  const askAi = async (promptText?: string) => {
    const q = (promptText ?? question).trim();
    if (q.length < 4) return;
    setQuestion(q);
    setAiLoading(true);
    setAiError(null);
    setAiResult(null);
    try {
      const res = await apiRequest('/api/ai/query', {
        method: 'POST',
        body: JSON.stringify({ question: q, orgId: orgId === 'all' ? undefined : orgId, rangeDays }),
      });
      setAiResult(res);
    } catch (err) {
      setAiError((err as Error).message);
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Predictive Analytics & AI Assistant</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Behavioral audience clusters, cohort retention, linear growth forecasting, and server-side AI insights grounded strictly in your live metrics.
        </p>
      </div>

      {/* Natural-Language AI Analytics Query */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#2563EB] dark:text-blue-400" />
          <h2 className="text-sm font-semibold">Ask Meridian Analytics</h2>
          <span className="text-xs text-slate-500">· Server-side aggregated query (no raw PII leaves the server)</span>
        </div>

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

        {aiResult && (
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
            <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">{aiResult.answer}</p>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="font-semibold mb-1">Key Metrics Cited</div>
              <div className="text-slate-600 dark:text-slate-400">{(aiResult.keyMetricsCited || []).join(' · ')}</div>
            </div>
            <div>
              <div className="font-semibold mb-0.5">Recommended Action</div>
              <div className="text-slate-600 dark:text-slate-400">{aiResult.recommendedAction}</div>
            </div>
            <div className="text-[11px] text-slate-500">
              Limitations: {aiResult.dataLimitations} · Window: Last {aiResult.dateRangeDays} days
            </div>
          </div>
        )}
      </section>

      {insights && (
        <>
          {/* Forecast Card */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-4 tabular-nums">
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="text-xs text-slate-500">Projected New Users (Next 30d)</div>
              <div className="text-2xl font-semibold mt-1">{fmtNum(insights.forecastNext30Days.projectedNewUsers)}</div>
              <div className="text-xs text-slate-500 mt-1">Trailing 30d baseline: {fmtNum(insights.forecastNext30Days.baselineNewUsers30d)}</div>
            </div>
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="text-xs text-slate-500">Trend Assumption Applied</div>
              <div className="text-2xl font-semibold mt-1">{insights.forecastNext30Days.growthAssumptionPct >= 0 ? '+' : ''}{insights.forecastNext30Days.growthAssumptionPct}%</div>
              <div className="text-xs text-slate-500 mt-1">Bounded linear velocity</div>
            </div>
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="text-xs text-slate-500">Detected Anomalies</div>
              <div className="text-2xl font-semibold mt-1">{insights.anomalies.length}</div>
              <div className="text-xs text-slate-500 mt-1">Rolling z-score threshold |z| ≥ 1.8</div>
            </div>
          </section>

          {/* Behavioral Clusters + Cohort Matrix */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-semibold">Behavioral Audience Clusters</h2>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Cluster</th>
                    <th className="py-2.5 px-3 font-medium text-right">Users</th>
                    <th className="py-2.5 px-3 font-medium text-right">Avg Engagement</th>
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

            <div className="lg:col-span-5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-semibold">Cohort Retention Matrix</h2>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Cohort</th>
                    <th className="py-2.5 px-2 font-medium text-right">Size</th>
                    <th className="py-2.5 px-2 font-medium text-right">W1</th>
                    <th className="py-2.5 px-2 font-medium text-right">D30</th>
                    <th className="py-2.5 px-4 font-medium text-right">D60</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 tabular-nums">
                  {insights.cohorts.map((ch: any) => (
                    <tr key={ch.cohort}>
                      <td className="py-2.5 px-4 font-medium">{ch.cohort}</td>
                      <td className="py-2.5 px-2 text-right">{fmtNum(ch.size)}</td>
                      <td className="py-2.5 px-2 text-right font-medium text-emerald-700 dark:text-emerald-400">{ch.w1Pct}%</td>
                      <td className="py-2.5 px-2 text-right">{ch.d30Pct}%</td>
                      <td className="py-2.5 px-4 text-right">{ch.d60Pct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
