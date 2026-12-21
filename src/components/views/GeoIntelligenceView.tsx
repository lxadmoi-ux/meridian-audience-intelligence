import React, { useEffect, useState } from 'react';
import { ChevronRight, SlidersHorizontal } from 'lucide-react';
import { apiRequest } from '../../utils/meridianApi';
import { GeoWorldMap } from '../GeoWorldMap';
import type { GeoMetricRow, MapMetricKey, OpportunityWeights } from '../../types/meridian';
import { fmtCompact, fmtNum, fmtUsd } from '../../types/meridian';

interface GeoIntelligenceViewProps {
  orgId: string;
  rangeDays: number;
  darkMode: boolean;
}

const DEFAULT_WEIGHTS: OpportunityWeights = {
  population: 20,
  untappedHeadroom: 20,
  growthRate: 20,
  engagement: 15,
  conversionRate: 15,
  costEfficiency: 10,
};

export const GeoIntelligenceView: React.FC<GeoIntelligenceViewProps> = ({
  orgId,
  rangeDays,
  darkMode,
}) => {
  const [countries, setCountries] = useState<GeoMetricRow[]>([]);
  const [cities, setCities] = useState<GeoMetricRow[]>([]);
  const [activeParent, setActiveParent] = useState<{ id: string; name: string; level: 'country' | 'admin1' } | null>(null);
  const [drillRows, setDrillRows] = useState<GeoMetricRow[]>([]);
  const [mapMetric, setMapMetric] = useState<MapMetricKey>('opportunityScore');
  const [weights, setWeights] = useState<OpportunityWeights>(DEFAULT_WEIGHTS);
  const [showWeights, setShowWeights] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>(['ctry_ng', 'ctry_gh']);
  const [compared, setCompared] = useState<GeoMetricRow[]>([]);
  const [selectedGeo, setSelectedGeo] = useState<GeoMetricRow | null>(null);

  const loadCountries = async () => {
    const res = await apiRequest(`/api/geo/world?orgId=${encodeURIComponent(orgId)}&rangeDays=${rangeDays}&level=country`);
    setCountries(res.rows || []);
    if (!activeParent && res.rows?.length) setSelectedGeo(res.rows[0]);
  };

  useEffect(() => {
    loadCountries().catch(() => {});
    apiRequest(`/api/geo/world?orgId=${encodeURIComponent(orgId)}&rangeDays=${rangeDays}&level=city`)
      .then((res) => setCities(res.rows || []))
      .catch(() => {});
  }, [orgId, rangeDays]);

  useEffect(() => {
    if (!activeParent) {
      setDrillRows(countries);
      return;
    }
    const nextLevel = activeParent.level === 'country' ? 'admin1' : 'city';
    apiRequest(`/api/geo/world?orgId=${encodeURIComponent(orgId)}&rangeDays=${rangeDays}&level=${nextLevel}&parentId=${activeParent.id}`)
      .then((res) => setDrillRows(res.rows || []))
      .catch(() => {});
  }, [activeParent, countries, orgId, rangeDays]);

  useEffect(() => {
    if (!compareIds.length) {
      setCompared([]);
      return;
    }
    apiRequest(`/api/geo/compare?orgId=${encodeURIComponent(orgId)}&ids=${compareIds.join(',')}`)
      .then((res) => setCompared(res.locations || []))
      .catch(() => {});
  }, [compareIds, orgId]);

  const recalculateOpportunity = async () => {
    const res = await apiRequest('/api/geo/opportunity', {
      method: 'POST',
      body: JSON.stringify({
        orgId,
        level: activeParent ? (activeParent.level === 'country' ? 'admin1' : 'city') : 'country',
        parentId: activeParent?.id || null,
        weights,
      }),
    });
    if (!activeParent) setCountries(res.rows);
    else setDrillRows(res.rows);
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= 4 ? [...prev.slice(1), id] : [...prev, id]
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Geographic Market Intelligence</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Drill down from countries to states, regions, LGAs, and cities while separating first-party users from macro population estimates.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowWeights((s) => !s)}
          className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-medium flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Opportunity Weights</span>
        </button>
      </div>

      {/* Configurable Opportunity Score Panel */}
      {showWeights && (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">Transparent Opportunity Scoring Weights</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Normalized 0–100 score combining population scale, untapped headroom, growth velocity, engagement, conversion, and CPA efficiency.
              </p>
            </div>
            <button
              type="button"
              onClick={recalculateOpportunity}
              className="h-8 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium"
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

      {/* Full-Width World Map with City Bubble Overlay */}
      <GeoWorldMap
        rows={countries}
        cityBubbles={cities}
        selectedGeoId={selectedGeo?.geoId ?? null}
        metric={mapMetric}
        onMetricChange={setMapMetric}
        onSelectGeo={(row) => {
          setSelectedGeo(row);
          if (row.level === 'country') setActiveParent({ id: row.geoId, name: row.name, level: 'country' });
        }}
        darkMode={darkMode}
        height={420}
      />

      {/* Breadcrumb Drill-Down Table */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setActiveParent(null)}
              className={`hover:underline ${!activeParent ? 'font-semibold text-[#2563EB] dark:text-blue-400' : 'text-slate-500'}`}
            >
              Global Countries
            </button>
            {activeParent && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {activeParent.name} ({activeParent.level === 'country' ? 'States / Regions' : 'Cities / LGAs'})
                </span>
              </>
            )}
          </div>
          <span className="text-[11px] text-slate-500">Click a location row to drill down · Check up to 4 to compare</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-4 font-medium w-10">Cmp</th>
                <th className="py-2.5 px-3 font-medium">Location</th>
                <th className="py-2.5 px-3 font-medium text-right">1P Registered</th>
                <th className="py-2.5 px-3 font-medium text-right">1P Verified</th>
                <th className="py-2.5 px-3 font-medium text-right">Growth ({rangeDays}d)</th>
                <th className="py-2.5 px-3 font-medium text-right">Avg CPA</th>
                <th className="py-2.5 px-3 font-medium text-right text-teal-700 dark:text-teal-400">Ext. Est. Pop (Ref)</th>
                <th className="py-2.5 px-3 font-medium text-right">Opportunity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 tabular-nums">
              {drillRows.map((row) => (
                <tr key={row.geoId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 px-4">
                    <input
                      type="checkbox"
                      checked={compareIds.includes(row.geoId)}
                      onChange={() => toggleCompare(row.geoId)}
                      aria-label={`Compare ${row.name}`}
                      className="accent-[#2563EB]"
                    />
                  </td>
                  <td className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedGeo(row);
                        if (row.level === 'country') setActiveParent({ id: row.geoId, name: row.name, level: 'country' });
                        else if (row.level === 'admin1') setActiveParent({ id: row.geoId, name: row.name, level: 'admin1' });
                      }}
                      className="text-left hover:text-[#2563EB] dark:hover:text-blue-400 font-medium"
                    >
                      {row.name}
                      <span className="ml-1.5 text-[11px] font-normal text-slate-400">{row.localLevelLabel}</span>
                    </button>
                  </td>
                  <td className="py-2.5 px-3 text-right font-medium">{fmtNum(row.firstParty.registeredUsers)}</td>
                  <td className="py-2.5 px-3 text-right">{fmtNum(row.firstParty.verifiedUsers)}</td>
                  <td className="py-2.5 px-3 text-right">{row.firstParty.growthRatePct >= 0 ? '+' : ''}{row.firstParty.growthRatePct}%</td>
                  <td className="py-2.5 px-3 text-right">{fmtUsd(row.firstParty.avgAcquisitionCostUsd)}</td>
                  <td className="py-2.5 px-3 text-right text-teal-700 dark:text-teal-400">
                    {row.externalEstimate ? fmtCompact(row.externalEstimate.estimatedPopulation) : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-semibold text-[#2563EB] dark:text-blue-400">
                    {row.opportunityScore}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Side-by-Side Location Comparison */}
      {compared.length > 0 && (
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold mb-3">Side-by-Side Market Comparison</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {compared.map((loc) => (
              <div key={loc.geoId} className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0F172A] space-y-2 text-xs tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm">{loc.name}</span>
                  <span className="text-[#2563EB] dark:text-blue-400 font-semibold">{loc.opportunityScore}</span>
                </div>
                <div className="flex justify-between"><span className="text-slate-500">1P Registered</span><span>{fmtNum(loc.firstParty.registeredUsers)}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Engagement</span><span>{loc.firstParty.avgEngagement}/100</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Conversion</span><span>{loc.firstParty.conversionRatePct}%</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Avg CPA</span><span>{fmtUsd(loc.firstParty.avgAcquisitionCostUsd)}</span></div>
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-between text-teal-700 dark:text-teal-400">
                  <span>Ext. Est. Pop</span>
                  <span>{loc.externalEstimate ? fmtCompact(loc.externalEstimate.estimatedPopulation) : '—'}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
