import React, { useEffect, useMemo, useState } from 'react';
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
import {
  ArrowUpDown,
  ChevronRight,
  Download,
  Layers,
  Megaphone,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { apiRequest } from '../../utils/meridianApi';
import type { GeoGapSignal, GeoMetricRow, GeoTrendPoint, OpportunityWeights } from '../../types/meridian';
import { fmtCompact, fmtNum, fmtUsd, statusColorClass } from '../../types/meridian';

interface GeoIntelligenceViewProps {
  orgId: string;
  rangeDays: number;
  darkMode: boolean;
  onLaunchCampaignForTerritory?: (geoIds: string[], label: string) => void;
  onCreateSegmentForTerritory?: (countryIds: string[], label: string) => void;
}

interface BreadcrumbNode {
  id: string;
  name: string;
  level: 'country' | 'admin1' | 'city' | 'locality';
  localLevelLabel: string;
}

type ChartMode = 'reach' | 'trend' | 'health';
type SortKey = 'opportunityScore' | 'registeredUsers' | 'growthRatePct' | 'conversionRatePct' | 'verificationRatePct' | 'avgAcquisitionCostUsd' | 'riskFlaggedCount';

const DEFAULT_WEIGHTS: OpportunityWeights = {
  population: 20,
  untappedHeadroom: 20,
  growthRate: 20,
  engagement: 15,
  conversionRate: 15,
  costEfficiency: 10,
};

function nextChildLevel(level: BreadcrumbNode['level']): 'admin1' | 'city' | 'locality' | null {
  if (level === 'country') return 'admin1';
  if (level === 'admin1') return 'city';
  if (level === 'city') return 'locality';
  return null;
}

function childLevelTitle(level?: BreadcrumbNode['level']): string {
  if (!level) return 'Countries';
  if (level === 'country') return 'States / Regions / Counties';
  if (level === 'admin1') return 'LGAs / Cities / Districts';
  if (level === 'city') return 'Wards / Communities / Boroughs';
  return 'Locality';
}

function csvCell(val: unknown): string {
  const s = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export const GeoIntelligenceView: React.FC<GeoIntelligenceViewProps> = ({
  orgId,
  rangeDays,
  darkMode,
  onLaunchCampaignForTerritory,
  onCreateSegmentForTerritory,
}) => {
  const [countries, setCountries] = useState<GeoMetricRow[]>([]);
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbNode[]>([]);
  const [drillRows, setDrillRows] = useState<GeoMetricRow[]>([]);
  const [gapSignals, setGapSignals] = useState<GeoGapSignal[]>([]);
  const [trendSeries, setTrendSeries] = useState<GeoTrendPoint[]>([]);
  const [chartMode, setChartMode] = useState<ChartMode>('reach');
  const [sortKey, setSortKey] = useState<SortKey>('registeredUsers');
  const [sortDesc, setSortDesc] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [globalQuery, setGlobalQuery] = useState('');
  const [globalResults, setGlobalResults] = useState<{ id: string; name: string; level: string; localLevelLabel: string; breadcrumb: string }[]>([]);
  const [showGlobalDrop, setShowGlobalDrop] = useState(false);
  const [weights, setWeights] = useState<OpportunityWeights>(DEFAULT_WEIGHTS);
  const [showWeights, setShowWeights] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>(['ctry_ng', 'ctry_gh']);
  const [compared, setCompared] = useState<GeoMetricRow[]>([]);
  const [selectedGeo, setSelectedGeo] = useState<GeoMetricRow | null>(null);
  const [entityDetail, setEntityDetail] = useState<any | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [listLoading, setListLoading] = useState(false);

  const activeParent = breadcrumbs.length ? breadcrumbs[breadcrumbs.length - 1] : null;
  const activeChildLevel = activeParent ? nextChildLevel(activeParent.level) : 'country';

  // Load top-level countries
  useEffect(() => {
    let active = true;
    setListLoading(true);
    apiRequest(`/api/geo/world?orgId=${encodeURIComponent(orgId)}&rangeDays=${rangeDays}&level=country`)
      .then((res) => {
        if (!active) return;
        const rows: GeoMetricRow[] = res.rows || [];
        setCountries(rows);
        if (!activeParent) {
          setDrillRows(rows);
          setGapSignals(res.gapSignals || []);
          setTrendSeries(res.trendSeries || []);
          if (rows.length && !selectedGeo) setSelectedGeo(rows[0]);
        }
      })
      .catch(() => {})
      .finally(() => active && setListLoading(false));
    return () => {
      active = false;
    };
  }, [orgId, rangeDays]);

  // Load active drill-down level rows, gaps, and trend series
  useEffect(() => {
    if (!activeParent) {
      setDrillRows(countries);
      return;
    }
    const targetLevel = nextChildLevel(activeParent.level);
    if (!targetLevel) {
      setDrillRows([]);
      return;
    }
    let active = true;
    setListLoading(true);
    apiRequest(
      `/api/geo/world?orgId=${encodeURIComponent(orgId)}&rangeDays=${rangeDays}&level=${targetLevel}&parentId=${encodeURIComponent(activeParent.id)}`
    )
      .then((res) => {
        if (!active) return;
        const rows: GeoMetricRow[] = res.rows || [];
        setDrillRows(rows);
        setGapSignals(res.gapSignals || []);
        setTrendSeries(res.trendSeries || []);
      })
      .catch(() => {})
      .finally(() => active && setListLoading(false));
    return () => {
      active = false;
    };
  }, [activeParent?.id, orgId, rangeDays]);

  // Global jump search across Countries, States, LGAs & Communities
  useEffect(() => {
    const q = globalQuery.trim();
    if (!q) {
      setGlobalResults([]);
      return;
    }
    let active = true;
    const t = setTimeout(() => {
      apiRequest(`/api/geo/search?q=${encodeURIComponent(q)}`)
        .then((res) => active && setGlobalResults(res.results || []))
        .catch(() => active && setGlobalResults([]));
    }, 180);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [globalQuery]);

  // Comparison bundle
  useEffect(() => {
    if (!compareIds.length) {
      setCompared([]);
      return;
    }
    apiRequest(`/api/geo/compare?orgId=${encodeURIComponent(orgId)}&ids=${compareIds.join(',')}`)
      .then((res) => setCompared(res.locations || []))
      .catch(() => {});
  }, [compareIds, orgId]);

  // Contextual intelligence drawer for focused area
  useEffect(() => {
    if (!selectedGeo) {
      setEntityDetail(null);
      return;
    }
    let active = true;
    setDetailLoading(true);
    apiRequest(`/api/geo/entity/${encodeURIComponent(selectedGeo.geoId)}?orgId=${encodeURIComponent(orgId)}&rangeDays=${rangeDays}`)
      .then((res) => active && setEntityDetail(res))
      .catch(() => active && setEntityDetail(null))
      .finally(() => active && setDetailLoading(false));
    return () => {
      active = false;
    };
  }, [selectedGeo?.geoId, orgId, rangeDays]);

  const jumpToGeoId = async (geoId: string) => {
    setShowGlobalDrop(false);
    setGlobalQuery('');
    try {
      const detail = await apiRequest(`/api/geo/entity/${encodeURIComponent(geoId)}?orgId=${encodeURIComponent(orgId)}&rangeDays=${rangeDays}`);
      const trail: BreadcrumbNode[] = (detail.breadcrumb || [])
        .filter((b: any) => b.level !== 'continent')
        .map((b: any) => ({ id: b.id, name: b.name, level: b.level, localLevelLabel: b.localLevelLabel }));
      if (detail.summary) setSelectedGeo(detail.summary);
      if (detail.entity?.level === 'locality') {
        setBreadcrumbs(trail.slice(0, -1));
      } else {
        setBreadcrumbs(trail);
      }
      setEntityDetail(detail);
    } catch {
      // ignore invalid jump
    }
  };

  const drillIntoRow = (row: GeoMetricRow) => {
    setSelectedGeo(row);
    const lvl = row.level as BreadcrumbNode['level'];
    if (lvl === 'country') {
      setBreadcrumbs([{ id: row.geoId, name: row.name, level: lvl, localLevelLabel: row.localLevelLabel }]);
    } else if (lvl === 'admin1') {
      setBreadcrumbs((prev) => {
        const base = prev.filter((b) => b.level === 'country');
        return [...base, { id: row.geoId, name: row.name, level: lvl, localLevelLabel: row.localLevelLabel }];
      });
    } else if (lvl === 'city' && (row.childCount ?? 0) > 0) {
      setBreadcrumbs((prev) => {
        const base = prev.filter((b) => b.level === 'country' || b.level === 'admin1');
        return [...base, { id: row.geoId, name: row.name, level: lvl, localLevelLabel: row.localLevelLabel }];
      });
    }
  };

  const recalculateOpportunity = async () => {
    const level = activeChildLevel || 'country';
    const res = await apiRequest('/api/geo/opportunity', {
      method: 'POST',
      body: JSON.stringify({
        orgId,
        level,
        parentId: activeParent?.id || null,
        weights,
      }),
    });
    if (!activeParent) setCountries(res.rows);
    setDrillRows(res.rows || []);
    setGapSignals(res.gapSignals || []);
  };

  const toggleTerritory = (id: string) => {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= 6 ? [...prev.slice(1), id] : [...prev, id]
    );
  };

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortDesc((d) => !d);
    else {
      setSortKey(key);
      setSortDesc(true);
    }
  };

  const filteredSortedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? drillRows.filter((r) => r.name.toLowerCase().includes(q) || r.localLevelLabel.toLowerCase().includes(q))
      : [...drillRows];
    list.sort((a, b) => {
      const av =
        sortKey === 'opportunityScore'
          ? a.opportunityScore
          : Number((a.firstParty as any)[sortKey] ?? 0);
      const bv =
        sortKey === 'opportunityScore'
          ? b.opportunityScore
          : Number((b.firstParty as any)[sortKey] ?? 0);
      return sortDesc ? bv - av : av - bv;
    });
    return list;
  }, [drillRows, searchQuery, sortKey, sortDesc]);

  // Scope summary KPI strip computed from current drill rows (1P vs External strictly separated)
  const scopeSummary = useMemo(() => {
    const reg = drillRows.reduce((s, r) => s + r.firstParty.registeredUsers, 0);
    const ver = drillRows.reduce((s, r) => s + r.firstParty.verifiedUsers, 0);
    const parts = drillRows.reduce((s, r) => s + r.firstParty.campaignParticipants, 0);
    const winners = drillRows.reduce((s, r) => s + (r.firstParty.winnersCount ?? 0), 0);
    const flagged = drillRows.reduce((s, r) => s + (r.firstParty.riskFlaggedCount ?? 0), 0);
    const extAddr = drillRows.reduce((s, r) => s + (r.externalEstimate?.addressableAdultPopulation ?? 0), 0);
    const avgCpa = drillRows.length
      ? drillRows.reduce((s, r) => s + r.firstParty.avgAcquisitionCostUsd, 0) / drillRows.length
      : 0;
    return {
      reg,
      ver,
      verPct: reg ? Number(((ver / reg) * 100).toFixed(1)) : 0,
      convPct: reg ? Number(((parts / reg) * 100).toFixed(1)) : 0,
      avgCpa,
      winners,
      flagged,
      extAddr,
      penPct: extAddr && reg ? Number(((reg / extAddr) * 100).toFixed(4)) : null,
    };
  }, [drillRows]);

  const reachChartData = useMemo(
    () =>
      filteredSortedRows.slice(0, 12).map((r) => ({
        name: r.name.length > 18 ? `${r.name.slice(0, 17)}…` : r.name,
        geoId: r.geoId,
        Registered: r.firstParty.registeredUsers,
        Verified: r.firstParty.verifiedUsers,
        Opportunity: r.opportunityScore,
      })),
    [filteredSortedRows]
  );

  const healthChartData = useMemo(
    () =>
      filteredSortedRows.slice(0, 12).map((r) => ({
        name: r.name.length > 18 ? `${r.name.slice(0, 17)}…` : r.name,
        VerificationPct: r.firstParty.verificationRatePct ?? 0,
        ConversionPct: r.firstParty.conversionRatePct,
        Engagement: r.firstParty.avgEngagement,
      })),
    [filteredSortedRows]
  );

  const territoryRollup = useMemo(() => {
    if (!compared.length) return null;
    const totalReg = compared.reduce((s, l) => s + l.firstParty.registeredUsers, 0);
    const totalVer = compared.reduce((s, l) => s + l.firstParty.verifiedUsers, 0);
    const weightedGrowth = totalReg
      ? compared.reduce((s, l) => s + l.firstParty.growthRatePct * l.firstParty.registeredUsers, 0) / totalReg
      : 0;
    const avgCpa = compared.length
      ? compared.reduce((s, l) => s + l.firstParty.avgAcquisitionCostUsd, 0) / compared.length
      : 0;
    const totalExtAddr = compared.reduce((s, l) => s + (l.externalEstimate?.addressableAdultPopulation ?? 0), 0);
    const penetrationPct = totalExtAddr ? (totalReg / totalExtAddr) * 100 : null;
    const countryIds = compared.filter((l) => l.level === 'country').map((l) => l.geoId);
    return {
      count: compared.length,
      totalReg,
      totalVer,
      weightedGrowth: Number(weightedGrowth.toFixed(1)),
      avgCpa: Number(avgCpa.toFixed(2)),
      totalExtAddr,
      penetrationPct: penetrationPct !== null ? Number(penetrationPct.toFixed(4)) : null,
      geoIds: compared.map((l) => l.geoId),
      countryIds,
      label: compared.map((l) => l.name).slice(0, 3).join(', ') + (compared.length > 3 ? ` +${compared.length - 3}` : ''),
    };
  }, [compared]);

  const compareChartData = useMemo(
    () =>
      compared.map((l) => ({
        name: l.name,
        Registered: l.firstParty.registeredUsers,
        Verified: l.firstParty.verifiedUsers,
        Entries: l.firstParty.entriesCount ?? l.firstParty.campaignParticipants,
      })),
    [compared]
  );

  const exportCsv = () => {
    const headers = [
      'Name',
      'Type',
      '1P Registered',
      '1P Verified',
      'Verification %',
      'Growth %',
      'Entries',
      'Conversion %',
      'Winners',
      'Avg CPA USD',
      'Risk Flagged',
      'Est Addressable Adults (Ref)',
      'Penetration %',
      'Opportunity Score',
    ];
    const lines = [
      headers.map(csvCell).join(','),
      ...filteredSortedRows.map((r) =>
        [
          r.name,
          r.localLevelLabel,
          r.firstParty.registeredUsers,
          r.firstParty.verifiedUsers,
          r.firstParty.verificationRatePct ?? 0,
          r.firstParty.growthRatePct,
          r.firstParty.entriesCount ?? 0,
          r.firstParty.conversionRatePct,
          r.firstParty.winnersCount ?? 0,
          r.firstParty.avgAcquisitionCostUsd,
          r.firstParty.riskFlaggedCount ?? 0,
          r.externalEstimate?.addressableAdultPopulation ?? '',
          r.firstParty.penetrationPctOfAddressable ?? '',
          r.opportunityScore,
        ]
          .map(csvCell)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `geo-intelligence-${activeParent?.id || 'global'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const axisColor = darkMode ? '#94A3B8' : '#64748B';
  const gridColor = darkMode ? '#1E293B' : '#E2E8F0';
  const tooltipStyle = {
    backgroundColor: darkMode ? '#0F172A' : '#FFFFFF',
    borderColor: darkMode ? '#334155' : '#E2E8F0',
    borderRadius: 8,
    fontSize: 12,
  };

  return (
    <div className="space-y-6">
      {/* Header + Jump Search */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Geographic Intelligence</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Drill from global markets down to states, local governments, and communities with live reach, verification, and gap analytics.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={globalQuery}
              onFocus={() => setShowGlobalDrop(true)}
              onBlur={() => setTimeout(() => setShowGlobalDrop(false), 180)}
              onChange={(e) => {
                setGlobalQuery(e.target.value);
                setShowGlobalDrop(true);
              }}
              placeholder="Jump to LGA, city, or community…"
              className="h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs w-56 sm:w-64"
            />
            {showGlobalDrop && globalResults.length > 0 && (
              <div className="absolute right-0 mt-1 w-80 max-h-64 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] shadow-lg z-30 py-1">
                {globalResults.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      jumpToGeoId(item.id);
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
                  >
                    <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                      {item.name}
                      <span className="ml-1.5 font-normal text-slate-400">· {item.localLevelLabel}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">{item.breadcrumb}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowWeights((s) => !s)}
            className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-medium flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Weights</span>
          </button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={filteredSortedRows.length === 0}
            className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-medium flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Breadcrumb Navigation */}
      <nav aria-label="Geographic drill-down" className="flex flex-wrap items-center gap-1.5 text-xs">
        <button
          type="button"
          onClick={() => setBreadcrumbs([])}
          className={`hover:underline whitespace-nowrap ${
            breadcrumbs.length === 0 ? 'font-semibold text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          Global Markets
        </button>
        {breadcrumbs.map((b, idx) => (
          <React.Fragment key={b.id}>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <button
              type="button"
              onClick={() => setBreadcrumbs(breadcrumbs.slice(0, idx + 1))}
              className={`hover:underline whitespace-nowrap ${
                idx === breadcrumbs.length - 1
                  ? 'font-semibold text-slate-900 dark:text-white'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {b.name} <span className="font-normal text-slate-400">({b.localLevelLabel})</span>
            </button>
          </React.Fragment>
        ))}
        <span className="ml-2 text-slate-400">· Viewing {childLevelTitle(activeParent?.level)}</span>
      </nav>

      {/* Opportunity Weight Tuner */}
      {showWeights && (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">Opportunity Scoring Weights</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Normalized 0–100 score combining population scale, untapped headroom, growth, engagement, conversion, and CPA efficiency.
              </p>
            </div>
            <button
              type="button"
              onClick={recalculateOpportunity}
              className="h-8 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium whitespace-nowrap"
            >
              Recalculate Ranking
            </button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 text-xs">
            {(Object.keys(weights) as (keyof OpportunityWeights)[]).map((k) => (
              <label key={k} className="space-y-1.5">
                <div className="flex justify-between">
                  <span className="capitalize text-slate-600 dark:text-slate-400">{k.replace(/([A-Z])/g, ' $1')}</span>
                  <span className="font-mono font-medium tabular-nums">{weights[k]}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={50}
                  value={weights[k]}
                  onChange={(e) => setWeights((prev) => ({ ...prev, [k]: Number(e.target.value) }))}
                  className="w-full accent-[#2563EB]"
                />
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Scope Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">1P Registered (in view)</div>
          <div className="text-2xl font-semibold tracking-tight mt-1">{fmtNum(scopeSummary.reg)}</div>
          <div className="text-xs text-slate-500 mt-1">{drillRows.length} localities · {fmtNum(scopeSummary.winners)} winners</div>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Verified Rate</div>
          <div className="text-2xl font-semibold tracking-tight mt-1">{scopeSummary.verPct}%</div>
          <div className="text-xs text-slate-500 mt-1">{fmtNum(scopeSummary.ver)} verified · {fmtNum(scopeSummary.flagged)} flagged</div>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Entry Conversion &amp; CPA</div>
          <div className="text-2xl font-semibold tracking-tight mt-1">{scopeSummary.convPct}%</div>
          <div className="text-xs text-slate-500 mt-1">Avg CPA {fmtUsd(scopeSummary.avgCpa)}</div>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-teal-700 dark:text-teal-400">Ext. Addressable Adults (Ref)</div>
          <div className="text-2xl font-semibold tracking-tight text-teal-800 dark:text-teal-300 mt-1">
            {scopeSummary.extAddr ? fmtCompact(scopeSummary.extAddr) : '—'}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {scopeSummary.penPct !== null ? `Penetration ${scopeSummary.penPct}%` : 'Reference estimate only'}
          </div>
        </div>
      </section>

      {/* Primary Charts + Focused Locality Drawer */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <section className="xl:col-span-8 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold">
                {activeParent ? `${activeParent.name} — ${childLevelTitle(activeParent.level)}` : 'Global Market Reach & Opportunity'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {chartMode === 'reach'
                  ? 'First-party registered vs verified members ranked across localities.'
                  : chartMode === 'trend'
                    ? `Daily registrations, verifications, and campaign entries (${rangeDays}d window).`
                    : 'Verification rate, campaign conversion, and average engagement score by locality.'}
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0F172A] rounded-lg">
              {([
                ['reach', 'Reach'],
                ['trend', 'Trend'],
                ['health', 'Health'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setChartMode(key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    chartMode === key
                      ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-[360px]">
            {listLoading ? (
              <div className="h-full rounded-lg bg-slate-100 dark:bg-slate-800/40 animate-pulse" />
            ) : chartMode === 'reach' ? (
              reachChartData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-500">
                  No child localities available at this depth. Add entries in Admin → Geo Directory.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={reachChartData}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 11, fill: axisColor }} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="name" width={132} tick={{ fontSize: 11, fill: axisColor }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="Registered" fill="#2563EB" radius={[0, 4, 4, 0]} />
                    <Bar dataKey="Verified" fill="#16A34A" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )
            ) : chartMode === 'trend' ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendSeries} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="geoRegGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563EB" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: axisColor }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: axisColor }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Area type="monotone" dataKey="registrations" name="Registrations" stroke="#2563EB" strokeWidth={2} fill="url(#geoRegGrad)" />
                  <Area type="monotone" dataKey="verified" name="Verified" stroke="#16A34A" strokeWidth={1.8} fill="transparent" />
                  <Area type="monotone" dataKey="entries" name="Entries" stroke="#D97706" strokeWidth={1.6} fill="transparent" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={healthChartData} margin={{ top: 8, right: 16, left: -12, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: axisColor }} angle={-18} textAnchor="end" interval={0} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: axisColor }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="VerificationPct" name="Verification %" fill="#16A34A" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="ConversionPct" name="Conversion %" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Engagement" name="Engagement" fill="#D97706" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* Focused Area Intelligence Drawer */}
        <aside className="xl:col-span-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          {!selectedGeo ? (
            <div className="text-xs text-slate-500 py-10 text-center">
              Select any country, state, LGA, or community to inspect audience cohorts, trust signals, and active drops.
            </div>
          ) : detailLoading ? (
            <div className="h-80 rounded-lg bg-slate-100 dark:bg-slate-800/50 animate-pulse" />
          ) : (
            <>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs text-slate-500 dark:text-slate-400">{selectedGeo.localLevelLabel}</div>
                  <h2 className="text-lg font-semibold leading-tight truncate">{selectedGeo.name}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => toggleTerritory(selectedGeo.geoId)}
                  className={`h-8 px-2.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                    compareIds.includes(selectedGeo.geoId)
                      ? 'bg-amber-600 border-amber-600 text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {compareIds.includes(selectedGeo.geoId) ? 'Selected' : 'Compare'}
                </button>
              </div>

              {/* Strictly Separated 1P vs External Metrics */}
              <div className="grid grid-cols-2 gap-3 pt-1 border-t border-slate-100 dark:border-slate-800 text-xs tabular-nums">
                <div>
                  <div className="text-slate-500">1P Registered</div>
                  <div className="text-lg font-semibold mt-0.5">{fmtNum(selectedGeo.firstParty.registeredUsers)}</div>
                  <div className="text-slate-500">
                    {fmtNum(selectedGeo.firstParty.verifiedUsers)} verified ({selectedGeo.firstParty.verificationRatePct ?? 0}%)
                  </div>
                </div>
                <div>
                  <div className="text-teal-700 dark:text-teal-400">Ext. Ref. Pop</div>
                  <div className="text-lg font-semibold text-teal-800 dark:text-teal-300 mt-0.5">
                    {selectedGeo.externalEstimate ? fmtCompact(selectedGeo.externalEstimate.estimatedPopulation) : '—'}
                  </div>
                  <div className="text-slate-500">
                    {selectedGeo.firstParty.penetrationPctOfAddressable !== null
                      ? `${selectedGeo.firstParty.penetrationPctOfAddressable}% reach`
                      : 'Ref. estimate only'}
                  </div>
                </div>
              </div>

              {entityDetail?.firstPartyBreakdowns?.truemoiBreakdown && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs tabular-nums space-y-1">
                  <div className="font-medium text-slate-700 dark:text-slate-300">Truemoi &amp; Trust Health</div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-slate-600 dark:text-slate-400">
                    <span>Verified: {entityDetail.firstPartyBreakdowns.truemoiBreakdown.verified}</span>
                    <span aria-hidden="true">·</span>
                    <span>Review: {entityDetail.firstPartyBreakdowns.truemoiBreakdown.in_review}</span>
                    <span aria-hidden="true">·</span>
                    <span>Failed: {entityDetail.firstPartyBreakdowns.truemoiBreakdown.failed}</span>
                  </div>
                  {entityDetail.firstPartyBreakdowns.riskBreakdown && (
                    <div className="text-slate-500">
                      Risk — Low {entityDetail.firstPartyBreakdowns.riskBreakdown.low} · Med {entityDetail.firstPartyBreakdowns.riskBreakdown.medium} · High {entityDetail.firstPartyBreakdowns.riskBreakdown.high}
                    </div>
                  )}
                </div>
              )}

              {entityDetail?.suppressed ? (
                <div className="p-3 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-300">
                  Demographic breakdown hidden (cohort below k={entityDetail.cohortMinSize} privacy threshold).
                </div>
              ) : (
                entityDetail?.firstPartyBreakdowns && (
                  <>
                    {entityDetail.firstPartyBreakdowns.ageBrackets.length > 0 && (
                      <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <div className="text-xs font-medium text-slate-700 dark:text-slate-300">Age Distribution (1P)</div>
                        <div className="h-[104px]">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={entityDetail.firstPartyBreakdowns.ageBrackets}>
                              <XAxis dataKey="label" tick={{ fontSize: 10, fill: axisColor }} axisLine={false} tickLine={false} />
                              <YAxis hide />
                              <Tooltip contentStyle={tooltipStyle} />
                              <Bar dataKey="count" fill="#2563EB" radius={[4, 4, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    )}

                    {entityDetail.firstPartyBreakdowns.topInterests.length > 0 && (
                      <div className="space-y-1 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                        <div className="font-medium text-slate-700 dark:text-slate-300">Top Interests</div>
                        <p className="text-slate-600 dark:text-slate-400 leading-relaxed tabular-nums">
                          {entityDetail.firstPartyBreakdowns.topInterests
                            .map((item: any) => `${item.label} (${item.count})`)
                            .join(' · ')}
                        </p>
                      </div>
                    )}
                  </>
                )
              )}

              {entityDetail?.campaigns && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
                  <div className="font-medium text-slate-700 dark:text-slate-300">
                    Active Campaigns ({entityDetail.campaigns.length}) · Winners ({entityDetail.winnersCount ?? 0})
                  </div>
                  {entityDetail.campaigns.length === 0 ? (
                    <div className="text-slate-500">No active drops targeting this locality yet.</div>
                  ) : (
                    <div className="space-y-1">
                      {entityDetail.campaigns.slice(0, 4).map((c: any) => (
                        <div key={c.id} className="flex items-center justify-between gap-2">
                          <span className="truncate">{c.name}</span>
                          <span className={`capitalize font-medium shrink-0 ${statusColorClass(c.status)}`}>{c.status}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-2 pt-2">
                {selectedGeo.level !== 'locality' && (selectedGeo.childCount ?? 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => drillIntoRow(selectedGeo)}
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    Drill into {childLevelTitle(selectedGeo.level as BreadcrumbNode['level'])} ({selectedGeo.childCount})
                  </button>
                )}
                {onLaunchCampaignForTerritory && (
                  <button
                    type="button"
                    onClick={() => onLaunchCampaignForTerritory([selectedGeo.geoId], selectedGeo.name)}
                    className="w-full h-9 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium flex items-center justify-center gap-1.5"
                  >
                    <Megaphone className="w-3.5 h-3.5" />
                    <span>Target {selectedGeo.name}</span>
                  </button>
                )}
              </div>
            </>
          )}
        </aside>
      </div>

      {/* Underserved Gap Signals */}
      {gapSignals.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">Expansion &amp; Gap Signals</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ranked localities with strong addressable headroom, zero dedicated campaigns, or high conversion on low reach.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {gapSignals.map((sig) => (
              <div
                key={sig.geoId}
                className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500 truncate">
                      {sig.localLevelLabel}
                      {sig.parentName ? ` · ${sig.parentName}` : ''}
                    </span>
                    <span className="font-semibold text-[#2563EB] dark:text-blue-400 tabular-nums shrink-0">
                      Score {sig.opportunityScore}
                    </span>
                  </div>
                  <div className="text-sm font-semibold">{sig.name}</div>
                  <div className="text-xs font-medium text-amber-700 dark:text-amber-400">{sig.headline}</div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{sig.detail}</p>
                </div>
                <div className="flex items-center gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <button
                    type="button"
                    onClick={() => jumpToGeoId(sig.geoId)}
                    className="font-medium text-slate-700 dark:text-slate-300 hover:text-[#2563EB] dark:hover:text-blue-400"
                  >
                    Inspect
                  </button>
                  {onLaunchCampaignForTerritory && (
                    <button
                      type="button"
                      onClick={() => onLaunchCampaignForTerritory([sig.geoId], sig.name)}
                      className="font-medium text-[#2563EB] dark:text-blue-400 hover:underline"
                    >
                      Launch Drop
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Territory Comparison Roll-Up Bar */}
      {territoryRollup && (
        <div className="bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <span>Selected Territory Bundle ({territoryRollup.count})</span>
              <span className="text-slate-500 font-normal truncate">· {territoryRollup.label}</span>
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs tabular-nums text-slate-600 dark:text-slate-300">
              <span>1P Registered: <strong className="text-slate-900 dark:text-white">{fmtNum(territoryRollup.totalReg)}</strong></span>
              <span>Verified: <strong className="text-slate-900 dark:text-white">{fmtNum(territoryRollup.totalVer)}</strong></span>
              <span>Growth: <strong className="text-slate-900 dark:text-white">{territoryRollup.weightedGrowth >= 0 ? '+' : ''}{territoryRollup.weightedGrowth}%</strong></span>
              <span>Avg CPA: <strong className="text-slate-900 dark:text-white">{fmtUsd(territoryRollup.avgCpa)}</strong></span>
              <span className="text-teal-700 dark:text-teal-400">
                Ext. Addressable: <strong>{territoryRollup.totalExtAddr ? fmtCompact(territoryRollup.totalExtAddr) : '—'}</strong>
                {territoryRollup.penetrationPct !== null && ` (${territoryRollup.penetrationPct}%)`}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onLaunchCampaignForTerritory && (
              <button
                type="button"
                onClick={() => onLaunchCampaignForTerritory(territoryRollup.geoIds, territoryRollup.label)}
                className="h-8 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
              >
                <Megaphone className="w-3.5 h-3.5" />
                <span>Launch Campaign</span>
              </button>
            )}
            {onCreateSegmentForTerritory && territoryRollup.countryIds.length > 0 && (
              <button
                type="button"
                onClick={() => onCreateSegmentForTerritory(territoryRollup.countryIds, territoryRollup.label)}
                className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Create Segment</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center gap-1 whitespace-nowrap"
            >
              <X className="w-3 h-3" /> Clear
            </button>
          </div>
        </div>
      )}

      {/* Sortable Drill-Down Table */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-semibold">
            {activeParent ? `${activeParent.name} · ${childLevelTitle(activeParent.level)}` : 'All Countries'} ({filteredSortedRows.length})
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter table…"
                className="h-8 pl-8 pr-2.5 rounded-lg text-xs border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] w-44"
              />
            </div>
            <span className="hidden sm:inline text-xs text-slate-500">Click row name to drill down</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-4 font-medium w-10">Sel</th>
                <th className="py-2.5 px-3 font-medium">Location</th>
                <th className="py-2.5 px-3 font-medium text-right">
                  <button type="button" onClick={() => handleSort('registeredUsers')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white">
                    Registered <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-medium text-right">
                  <button type="button" onClick={() => handleSort('verificationRatePct')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white">
                    Verified % <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-medium text-right">
                  <button type="button" onClick={() => handleSort('growthRatePct')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white">
                    Growth <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-medium text-right">
                  <button type="button" onClick={() => handleSort('conversionRatePct')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white">
                    Conv % <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-medium text-right">
                  <button type="button" onClick={() => handleSort('avgAcquisitionCostUsd')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white">
                    CPA <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-medium text-right">
                  <button type="button" onClick={() => handleSort('riskFlaggedCount')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white">
                    Flagged <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-medium text-right text-teal-700 dark:text-teal-400">Ext. Ref.</th>
                <th className="py-2.5 px-3 font-medium text-right">
                  <button type="button" onClick={() => handleSort('opportunityScore')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white">
                    Score <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 tabular-nums">
              {filteredSortedRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-slate-500">
                    No matching localities found.
                  </td>
                </tr>
              ) : (
                filteredSortedRows.map((row) => (
                  <tr
                    key={row.geoId}
                    className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                      selectedGeo?.geoId === row.geoId ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''
                    }`}
                  >
                    <td className="py-2.5 px-4">
                      <input
                        type="checkbox"
                        checked={compareIds.includes(row.geoId)}
                        onChange={() => toggleTerritory(row.geoId)}
                        aria-label={`Select ${row.name} in territory`}
                        className="accent-amber-600"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => drillIntoRow(row)}
                        className="text-left hover:text-[#2563EB] dark:hover:text-blue-400 font-medium"
                      >
                        {row.name}
                        <span className="ml-1.5 font-normal text-slate-400">
                          · {row.localLevelLabel}
                          {(row.childCount ?? 0) > 0 ? ` (${row.childCount})` : ''}
                        </span>
                      </button>
                    </td>
                    <td className="py-2.5 px-3 text-right font-medium">{fmtNum(row.firstParty.registeredUsers)}</td>
                    <td className="py-2.5 px-3 text-right">{row.firstParty.verificationRatePct ?? 0}%</td>
                    <td className="py-2.5 px-3 text-right">{row.firstParty.growthRatePct >= 0 ? '+' : ''}{row.firstParty.growthRatePct}%</td>
                    <td className="py-2.5 px-3 text-right">{row.firstParty.conversionRatePct}%</td>
                    <td className="py-2.5 px-3 text-right">{fmtUsd(row.firstParty.avgAcquisitionCostUsd)}</td>
                    <td className={`py-2.5 px-3 text-right ${(row.firstParty.riskFlaggedCount ?? 0) > 0 ? 'text-amber-600 dark:text-amber-400 font-medium' : 'text-slate-400'}`}>
                      {row.firstParty.riskFlaggedCount ?? 0}
                    </td>
                    <td className="py-2.5 px-3 text-right text-teal-700 dark:text-teal-400">
                      {row.externalEstimate ? fmtCompact(row.externalEstimate.addressableAdultPopulation) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-[#2563EB] dark:text-blue-400">
                      {row.opportunityScore}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Side-by-Side Comparison */}
      {compared.length > 0 && (
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold">Side-by-Side Territory Comparison</h2>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {compared.map((loc) => (
                <div key={loc.geoId} className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs tabular-nums">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm truncate">{loc.name}</span>
                    <span className="text-[#2563EB] dark:text-blue-400 font-semibold shrink-0">{loc.opportunityScore}</span>
                  </div>
                  <div className="text-slate-400">{loc.localLevelLabel}</div>
                  <div className="flex justify-between pt-1"><span className="text-slate-500">1P Registered</span><span>{fmtNum(loc.firstParty.registeredUsers)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Verified Rate</span><span>{loc.firstParty.verificationRatePct ?? 0}%</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Conversion</span><span>{loc.firstParty.conversionRatePct}%</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Avg CPA</span><span>{fmtUsd(loc.firstParty.avgAcquisitionCostUsd)}</span></div>
                  <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 flex justify-between text-teal-700 dark:text-teal-400">
                    <span>Ext. Addressable</span>
                    <span>{loc.externalEstimate ? fmtCompact(loc.externalEstimate.addressableAdultPopulation) : '—'}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="lg:col-span-5 h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={compareChartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: axisColor }} />
                  <YAxis tick={{ fontSize: 11, fill: axisColor }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="Registered" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Verified" fill="#16A34A" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Entries" fill="#D97706" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
