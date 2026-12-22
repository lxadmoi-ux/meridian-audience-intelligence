import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, ShieldAlert, TrendingUp } from 'lucide-react';
import { apiRequest } from '../../utils/meridianApi';
import type { GeoMetricRow, NavSection } from '../../types/meridian';
import { fmtCompact, fmtNum, fmtUsd, statusColorClass } from '../../types/meridian';

interface DashboardViewProps {
  orgId: string;
  rangeDays: number;
  darkMode: boolean;
  onNavigate: (s: NavSection) => void;
  onNotificationsLoaded: (notes: any[]) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  orgId,
  rangeDays,
  darkMode,
  onNavigate,
  onNotificationsLoaded,
}) => {
  const [data, setData] = useState<any | null>(null);
  const [geoRows, setGeoRows] = useState<GeoMetricRow[]>([]);
  const [selectedGeo, setSelectedGeo] = useState<GeoMetricRow | null>(null);
  const [geoDetail, setGeoDetail] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([
      apiRequest(`/api/dashboard?orgId=${encodeURIComponent(orgId)}&rangeDays=${rangeDays}`),
      apiRequest(`/api/geo/world?orgId=${encodeURIComponent(orgId)}&rangeDays=${rangeDays}&level=country`),
    ])
      .then(([dash, geo]) => {
        if (!active) return;
        setData(dash);
        setGeoRows(geo.rows || []);
        if (dash.notifications) onNotificationsLoaded(dash.notifications);
        if (geo.rows?.length && !selectedGeo) {
          setSelectedGeo(geo.rows[0]);
        }
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [orgId, rangeDays]);

  useEffect(() => {
    if (!selectedGeo) return;
    let active = true;
    apiRequest(`/api/geo/entity/${selectedGeo.geoId}?orgId=${encodeURIComponent(orgId)}&rangeDays=${rangeDays}`)
      .then((res) => active && setGeoDetail(res))
      .catch(() => active && setGeoDetail(null));
    return () => {
      active = false;
    };
  }, [selectedGeo?.geoId, orgId, rangeDays]);

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
          ))}
        </div>
        <div className="h-96 rounded-xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-400">
        {error}
      </div>
    );
  }

  if (!data) return null;
  const k = data.kpis;

  const kpiCards = [
    { label: 'Total Registered', value: fmtNum(k.totalRegistered), sub: `${fmtNum(k.newUsers)} new (${rangeDays}d)` },
    { label: 'Verified Users', value: fmtNum(k.verifiedUsers), sub: `${k.verifiedSharePct}% verification rate` },
    { label: 'Active Users (30d)', value: fmtNum(k.activeUsers), sub: `DAU ${fmtNum(k.dau)} · MAU ${fmtNum(k.mau)}` },
    { label: 'Period Growth', value: `${k.growthPct >= 0 ? '+' : ''}${k.growthPct}%`, sub: `vs prior ${rangeDays}d window` },
    { label: 'Active Campaigns', value: `${fmtNum(k.activeCampaigns)} / ${fmtNum(k.totalCampaigns)}`, sub: `${fmtNum(k.totalCampaignEntries)} total entries` },
    { label: 'Average CPA', value: fmtUsd(k.avgCpa), sub: `${k.avgConversionPct}% campaign conversion` },
    { label: 'Retention Rate', value: `${k.retentionRatePct}%`, sub: 'Active cohort share' },
    { label: 'Trust Review Queue', value: fmtNum(k.suspiciousRegistrations), sub: 'Open fraud investigations', alert: k.suspiciousRegistrations > 0 },
  ];

  const axisColor = darkMode ? '#94A3B8' : '#64748B';
  const gridColor = darkMode ? '#1E293B' : '#E2E8F0';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Executive Overview</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            First-party audience intelligence, campaign conversion, and regional expansion signals.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('geo')}
            className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            Open Geo Intelligence
          </button>
          <button
            type="button"
            onClick={() => onNavigate('campaigns')}
            className="h-9 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium transition-colors"
          >
            New Campaign
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card) => (
          <div
            key={card.label}
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4"
          >
            <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">{card.label}</div>
            <div
              className={`text-2xl font-semibold tracking-tight tabular-nums mt-1.5 ${
                card.alert ? 'text-amber-600 dark:text-amber-400' : ''
              }`}
            >
              {card.value}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">{card.sub}</div>
          </div>
        ))}
      </section>

      {/* Regional Analytics Chart + Contextual Geo Intelligence Panel */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold">Regional Audience Reach &amp; Opportunity</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                First-party registered vs verified members by country. Select a market to inspect sub-national states and LGAs.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {geoRows.slice(0, 6).map((row) => (
                <button
                  key={row.geoId}
                  type="button"
                  onClick={() => setSelectedGeo(row)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    selectedGeo?.geoId === row.geoId
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  {row.isoAlpha2 || row.name.slice(0, 3)}
                </button>
              ))}
            </div>
          </div>
          <div className="h-[340px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={geoRows.slice(0, 10).map((r) => ({
                  name: r.name,
                  Registered: r.firstParty.registeredUsers,
                  Verified: r.firstParty.verifiedUsers,
                }))}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                <XAxis type="number" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="name" width={110} tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: darkMode ? '#0F172A' : '#FFFFFF',
                    borderColor: darkMode ? '#334155' : '#E2E8F0',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="Registered" fill="#2563EB" radius={[0, 4, 4, 0]} />
                <Bar dataKey="Verified" fill="#16A34A" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          {selectedGeo ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedGeo.localLevelLabel} Intelligence
                  </div>
                  <h2 className="text-lg font-semibold mt-0.5">{selectedGeo.name}</h2>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-slate-500">Opportunity</div>
                  <div className="text-xl font-semibold text-[#2563EB] dark:text-blue-400 tabular-nums">
                    {selectedGeo.opportunityScore}
                  </div>
                </div>
              </div>

              {/* Strictly Separated Block 1: First-Party Audience */}
              <div className="p-3.5 rounded-lg bg-blue-50/60 dark:bg-blue-950/25 border border-blue-200/70 dark:border-blue-900/50 space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                  First-Party Platform Audience
                </div>
                <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-xs tabular-nums">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">Registered</span>
                    <span className="font-semibold text-sm">{fmtNum(selectedGeo.firstParty.registeredUsers)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">Verified</span>
                    <span className="font-semibold text-sm">{fmtNum(selectedGeo.firstParty.verifiedUsers)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">Growth ({rangeDays}d)</span>
                    <span className="font-medium">{selectedGeo.firstParty.growthRatePct >= 0 ? '+' : ''}{selectedGeo.firstParty.growthRatePct}%</span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">Avg CPA</span>
                    <span className="font-medium">{fmtUsd(selectedGeo.firstParty.avgAcquisitionCostUsd)}</span>
                  </div>
                </div>
              </div>

              {/* Strictly Separated Block 2: External Reference Estimates */}
              {selectedGeo.externalEstimate && (
                <div className="p-3.5 rounded-lg bg-teal-50/60 dark:bg-teal-950/20 border border-teal-200/70 dark:border-teal-900/40 space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-300">
                    External Population Estimate (Ref)
                  </div>
                  <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-xs tabular-nums">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">Est. Total Pop</span>
                      <span className="font-semibold">{fmtCompact(selectedGeo.externalEstimate.estimatedPopulation)}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">Median Age</span>
                      <span className="font-semibold">{selectedGeo.externalEstimate.medianAge} yrs</span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">Internet Share</span>
                      <span className="font-medium">{selectedGeo.externalEstimate.internetPenetrationPct}%</span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">Penetration</span>
                      <span className="font-medium">
                        {selectedGeo.firstParty.penetrationPctOfAddressable !== null
                          ? `${selectedGeo.firstParty.penetrationPctOfAddressable}%`
                          : '—'}
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] text-teal-800/80 dark:text-teal-300/80 leading-snug pt-1 border-t border-teal-200/60 dark:border-teal-900/40">
                    {selectedGeo.externalEstimate.sourceName} · {selectedGeo.externalEstimate.sourceVintage} · Confidence: {selectedGeo.externalEstimate.confidenceLevel}
                  </p>
                </div>
              )}

              {geoDetail?.children?.length > 0 && (
                <div>
                  <div className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Top Sub-National Regions
                  </div>
                  <div className="space-y-1 text-xs tabular-nums">
                    {geoDetail.children.slice(0, 4).map((child: GeoMetricRow) => (
                      <div key={child.geoId} className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800/70 last:border-0">
                        <span className="truncate">{child.name}</span>
                        <span className="font-medium">{fmtNum(child.firstParty.registeredUsers)} users</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="text-sm text-slate-500">Select a country to inspect reach, verification, and sub-national performance.</div>
          )}

          <button
            type="button"
            onClick={() => onNavigate('geo')}
            className="mt-4 w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <span>Explore Full Sub-National Hierarchy</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* Growth Trend + Demographics */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold">Audience Registration & Verification Trend</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Daily first-party registrations vs campaign entries</p>
            </div>
            <TrendingUp className="w-4 h-4 text-[#2563EB] dark:text-blue-400" />
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.growthSeries}>
                <defs>
                  <linearGradient id="regGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="date" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: darkMode ? '#0F172A' : '#FFFFFF',
                    borderColor: darkMode ? '#334155' : '#E2E8F0',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Area type="monotone" dataKey="registrations" name="Registrations" stroke="#2563EB" strokeWidth={2} fill="url(#regGrad)" />
                <Area type="monotone" dataKey="verified" name="Verified" stroke="#16A34A" strokeWidth={1.8} fill="transparent" />
                <Area type="monotone" dataKey="entries" name="Campaign Entries" stroke="#D97706" strokeWidth={1.6} fill="transparent" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold mb-1">Age Distribution (Voluntary)</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">First-party registered audience cohorts</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.demographicsByAge}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="bracket" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: darkMode ? '#0F172A' : '#FFFFFF',
                    borderColor: darkMode ? '#334155' : '#E2E8F0',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="count" name="Users" fill="#2563EB" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Campaigns Summary + Anomalies & Audit */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 overflow-x-auto">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold">Recent Campaigns</h2>
            <button type="button" onClick={() => onNavigate('campaigns')} className="text-xs text-[#2563EB] dark:text-blue-400 hover:underline">
              View all
            </button>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2 font-medium">Campaign</th>
                <th className="py-2 font-medium">Status</th>
                <th className="py-2 font-medium text-right">Entries</th>
                <th className="py-2 font-medium text-right">Qualified</th>
                <th className="py-2 font-medium text-right">Budget</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 tabular-nums">
              {data.recentCampaigns.map((c: any) => (
                <tr key={c.id}>
                  <td className="py-2.5 pr-3">
                    <div className="font-medium text-slate-900 dark:text-slate-100">{c.name}</div>
                    <div className="text-[11px] text-slate-500">{c.category}</div>
                  </td>
                  <td className={`py-2.5 font-medium capitalize ${statusColorClass(c.status)}`}>{c.status}</td>
                  <td className="py-2.5 text-right">{fmtNum(c.entries)}</td>
                  <td className="py-2.5 text-right">{fmtNum(c.qualified)}</td>
                  <td className="py-2.5 text-right">{fmtUsd(c.budgetUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Anomaly Signals & Recent Activity</h2>
            <ShieldAlert className="w-4 h-4 text-amber-500" />
          </div>
          {data.anomalies.length > 0 && (
            <div className="space-y-2 pb-3 border-b border-slate-200 dark:border-slate-800">
              {data.anomalies.map((a: any, i: number) => (
                <div key={i} className="text-xs flex items-center justify-between gap-2">
                  <span className="text-amber-700 dark:text-amber-400 font-medium capitalize">
                    {a.date} · {a.direction}
                  </span>
                  <span className="tabular-nums text-slate-600 dark:text-slate-400">
                    {a.value} vs {a.baselineMean} avg (z={a.zScore})
                  </span>
                </div>
              ))}
            </div>
          )}
          <div className="space-y-2.5">
            {data.recentAudit.slice(0, 5).map((log: any) => (
              <div key={log.id} className="text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium truncate">{log.action.replace(/_/g, ' ')}</span>
                  <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                    {new Date(log.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{log.detail}</div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
