import React, { useMemo, useState } from 'react';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import worldAtlas from 'world-atlas/countries-110m.json';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import type { GeoMetricRow, MapMetricKey } from '../types/meridian';
import { fmtCompact, fmtNum } from '../types/meridian';

interface GeoWorldMapProps {
  rows: GeoMetricRow[];
  cityBubbles?: GeoMetricRow[];
  selectedGeoId: string | null;
  metric: MapMetricKey;
  onMetricChange: (metric: MapMetricKey) => void;
  onSelectGeo: (row: GeoMetricRow) => void;
  darkMode: boolean;
  height?: number;
}

const METRIC_OPTIONS: { key: MapMetricKey; label: string; isExternal?: boolean }[] = [
  { key: 'registeredUsers', label: 'Registered' },
  { key: 'verifiedUsers', label: 'Verified' },
  { key: 'growthRatePct', label: 'Growth %' },
  { key: 'avgEngagement', label: 'Engagement' },
  { key: 'campaignParticipants', label: 'Campaigns' },
  { key: 'conversionRatePct', label: 'Conversion %' },
  { key: 'opportunityScore', label: 'Opportunity' },
  { key: 'externalPopulation', label: 'Est. Population (Ref)', isExternal: true },
];

function getMetricValue(row: GeoMetricRow, key: MapMetricKey): number {
  switch (key) {
    case 'registeredUsers': return row.firstParty.registeredUsers;
    case 'verifiedUsers': return row.firstParty.verifiedUsers;
    case 'growthRatePct': return row.firstParty.growthRatePct;
    case 'avgEngagement': return row.firstParty.avgEngagement;
    case 'campaignParticipants': return row.firstParty.campaignParticipants;
    case 'conversionRatePct': return row.firstParty.conversionRatePct;
    case 'opportunityScore': return row.opportunityScore;
    case 'externalPopulation': return row.externalEstimate?.estimatedPopulation ?? 0;
  }
}

function interpolateFill(ratio: number, isExternal: boolean, darkMode: boolean): string {
  if (ratio <= 0) return darkMode ? '#1E293B' : '#E2E8F0';
  const clamped = Math.min(1, Math.max(0.08, ratio));
  if (isExternal) {
    // Slate-Teal palette strictly distinguishes External Reference from Cobalt First-Party
    const stops = darkMode
      ? ['#134E4A', '#115E59', '#0F766E', '#0D9488', '#14B8A6']
      : ['#CCFBF1', '#99F6E4', '#5EEAD4', '#14B8A6', '#0F766E'];
    return stops[Math.min(stops.length - 1, Math.floor(clamped * stops.length))];
  }
  const stops = darkMode
    ? ['#1E3A8A', '#1D4ED8', '#2563EB', '#3B82F6', '#60A5FA']
    : ['#DBEAFE', '#93C5FD', '#60A5FA', '#2563EB', '#1D4ED8'];
  return stops[Math.min(stops.length - 1, Math.floor(clamped * stops.length))];
}

export const GeoWorldMap: React.FC<GeoWorldMapProps> = ({
  rows,
  cityBubbles = [],
  selectedGeoId,
  metric,
  onMetricChange,
  onSelectGeo,
  darkMode,
  height = 380,
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<[number, number]>([0, 0]);
  const [dragging, setDragging] = useState<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{ x: number; y: number; title: string; row?: GeoMetricRow } | null>(null);

  const width = 920;
  const svgHeight = 450;

  const isExternalMetric = metric === 'externalPopulation';

  const countriesGeo = useMemo(() => {
    const topo = worldAtlas as any;
    return feature(topo, topo.objects.countries) as any;
  }, []);

  const rowByIsoNum = useMemo(() => {
    const map = new Map<string, GeoMetricRow>();
    rows.forEach((r) => {
      if (r.isoNumeric) map.set(r.isoNumeric.padStart(3, '0'), r);
    });
    return map;
  }, [rows]);

  const maxValue = useMemo(() => {
    const vals = rows.map((r) => getMetricValue(r, metric));
    return Math.max(1, ...vals);
  }, [rows, metric]);

  const { pathGen, projection } = useMemo(() => {
    const proj = geoNaturalEarth1().fitSize([width, svgHeight], countriesGeo);
    return { pathGen: geoPath(proj), projection: proj };
  }, [countriesGeo]);

  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    setDragging({ x: e.clientX, y: e.clientY, ox: pan[0], oy: pan[1] });
  };
  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!dragging) return;
    setPan([dragging.ox + (e.clientX - dragging.x), dragging.oy + (e.clientY - dragging.y)]);
  };
  const handleMouseUp = () => setDragging(null);

  const resetView = () => {
    setZoom(1);
    setPan([0, 0]);
  };

  return (
    <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
      {/* Layer Switcher Toolbar */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {METRIC_OPTIONS.map((opt) => {
            const active = metric === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => onMetricChange(opt.key)}
                className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
                  active
                    ? opt.isExternal
                      ? 'bg-teal-600 text-white font-medium'
                      : 'bg-[#2563EB] text-white font-medium'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(4.5, Number((z + 0.4).toFixed(2))))}
            aria-label="Zoom in"
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, Number((z - 0.4).toFixed(2))))}
            aria-label="Zoom out"
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={resetView}
            aria-label="Reset map view"
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive Map Canvas */}
      <div
        className="relative bg-slate-50 dark:bg-[#0B1120] overflow-hidden select-none"
        style={{ height }}
      >
        <svg
          viewBox={`0 0 ${width} ${svgHeight}`}
          className="w-full h-full cursor-grab active:cursor-grabbing"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={() => {
            handleMouseUp();
            setHoverInfo(null);
          }}
        >
          <g transform={`translate(${pan[0]}, ${pan[1]}) scale(${zoom})`}>
            {countriesGeo.features.map((feat: any, idx: number) => {
              const isoNum = String(feat.id ?? '').padStart(3, '0');
              const row = rowByIsoNum.get(isoNum);
              const val = row ? getMetricValue(row, metric) : 0;
              const ratio = row ? val / maxValue : 0;
              const isSelected = Boolean(row && row.geoId === selectedGeoId);
              const fill = row
                ? interpolateFill(ratio, isExternalMetric, darkMode)
                : darkMode
                  ? '#151F30'
                  : '#EAEEF3';

              return (
                <path
                  key={`${isoNum}-${idx}`}
                  d={pathGen(feat) || ''}
                  fill={fill}
                  stroke={isSelected ? (darkMode ? '#F8FAFC' : '#0F172A') : darkMode ? '#0B1120' : '#FFFFFF'}
                  strokeWidth={isSelected ? 1.6 / zoom : 0.6 / zoom}
                  className={row ? 'cursor-pointer transition-opacity hover:opacity-85' : ''}
                  onMouseEnter={(e) => {
                    const rect = e.currentTarget.ownerSVGElement?.getBoundingClientRect();
                    if (!rect) return;
                    setHoverInfo({
                      x: e.clientX - rect.left,
                      y: e.clientY - rect.top,
                      title: row ? row.name : 'No registered audience (0)',
                      row,
                    });
                  }}
                  onMouseMove={(e) => {
                    const rect = e.currentTarget.ownerSVGElement?.getBoundingClientRect();
                    if (!rect) return;
                    setHoverInfo((prev) =>
                      prev ? { ...prev, x: e.clientX - rect.left, y: e.clientY - rect.top } : null
                    );
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (row) onSelectGeo(row);
                  }}
                />
              );
            })}

            {/* Optional Sub-National City Bubbles */}
            {cityBubbles.map((c) => {
              const pt = projection([c.lon, c.lat]);
              if (!pt) return null;
              const r = Math.max(3, Math.min(11, Math.sqrt(c.firstParty.registeredUsers) * 1.15)) / Math.sqrt(zoom);
              return (
                <circle
                  key={c.geoId}
                  cx={pt[0]}
                  cy={pt[1]}
                  r={r}
                  fill="#F59E0B"
                  fillOpacity={0.78}
                  stroke={darkMode ? '#0B1120' : '#FFFFFF'}
                  strokeWidth={0.8 / zoom}
                  className="cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectGeo(c);
                  }}
                  onMouseEnter={(e) => {
                    const rect = e.currentTarget.ownerSVGElement?.getBoundingClientRect();
                    if (!rect) return;
                    setHoverInfo({ x: e.clientX - rect.left, y: e.clientY - rect.top, title: `${c.name} (${c.localLevelLabel})`, row: c });
                  }}
                />
              );
            })}
          </g>
        </svg>

        {/* Hover Tooltip */}
        {hoverInfo && (
          <div
            className="pointer-events-none absolute z-20 px-3 py-2 rounded-lg bg-[#0F172A]/95 dark:bg-slate-900/95 text-white text-xs border border-slate-700 max-w-[240px]"
            style={{
              left: Math.min(hoverInfo.x + 14, 580),
              top: Math.max(8, hoverInfo.y - 12),
            }}
          >
            <div className="font-semibold mb-1">{hoverInfo.title}</div>
            {hoverInfo.row ? (
              <div className="space-y-0.5 tabular-nums text-slate-300">
                <div>First-party users: <span className="text-white font-medium">{fmtNum(hoverInfo.row.firstParty.registeredUsers)}</span></div>
                <div>Verified: <span className="text-white font-medium">{fmtNum(hoverInfo.row.firstParty.verifiedUsers)}</span></div>
                <div>Opportunity score: <span className="text-white font-medium">{hoverInfo.row.opportunityScore}</span></div>
                {hoverInfo.row.externalEstimate && (
                  <div className="pt-1 mt-1 border-t border-slate-700 text-teal-300">
                    Ext. est. pop: {fmtCompact(hoverInfo.row.externalEstimate.estimatedPopulation)}
                  </div>
                )}
              </div>
            ) : (
              <div className="text-slate-400">0 first-party users recorded</div>
            )}
          </div>
        )}

        {/* Compact Legend */}
        <div className="absolute bottom-3 left-3 px-2.5 py-1.5 rounded-md bg-white/90 dark:bg-[#111827]/90 border border-slate-200 dark:border-slate-700 flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
          <span>{isExternalMetric ? 'External Reference (Ref)' : 'First-Party Audience'}</span>
          <div className="flex items-center gap-0.5">
            {[0.1, 0.3, 0.55, 0.78, 0.98].map((r) => (
              <span
                key={r}
                className="w-3.5 h-2 rounded-[2px] inline-block"
                style={{ backgroundColor: interpolateFill(r, isExternalMetric, darkMode) }}
              />
            ))}
          </div>
          <span className="tabular-nums text-slate-500">0 – {isExternalMetric ? fmtCompact(maxValue) : fmtNum(maxValue)}</span>
        </div>
      </div>
    </div>
  );
};
