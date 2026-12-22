import React, { useEffect, useState } from 'react';
import { Copy, Download, History, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { apiRequest, downloadAuthenticatedCsv } from '../../utils/meridianApi';
import type { SegmentRuleGroup, SegmentRuleLeaf } from '../../types/meridian';
import { fmtNum } from '../../types/meridian';

interface SegmentsViewProps {
  orgId: string;
  permissions: string[];
  prefillTerritory?: { countryIds: string[]; label: string } | null;
  onClearPrefill?: () => void;
}

const FIELD_OPTIONS = [
  { key: 'countryId', label: 'Country', type: 'select', options: ['ctry_ng', 'ctry_gh', 'ctry_ke', 'ctry_za', 'ctry_eg', 'ctry_gb', 'ctry_de', 'ctry_fr', 'ctry_us', 'ctry_ca', 'ctry_br', 'ctry_in'] },
  { key: 'age', label: 'Age', type: 'number' },
  { key: 'interest', label: 'Interest', type: 'select', options: ['Technology', 'Fintech', 'Fashion', 'Entertainment', 'Sports', 'Travel', 'Education', 'Health & Wellness', 'Food & Dining', 'Entrepreneurship', 'Music', 'Gaming'] },
  { key: 'verificationStatus', label: 'Verification Status', type: 'select', options: ['fully_verified', 'phone_verified', 'email_verified', 'unverified'] },
  { key: 'engagementScore', label: 'Engagement Score', type: 'number' },
  { key: 'lastActiveDays', label: 'Days Since Active', type: 'number' },
  { key: 'riskScore', label: 'Risk Score', type: 'number' },
  { key: 'totalWins', label: 'Lifetime Wins', type: 'number' },
  { key: 'daysSinceLastWin', label: 'Days Since Last Win', type: 'number' },
  { key: 'accountAgeDays', label: 'Account Age (Days)', type: 'number' },
  { key: 'hasPayoutAccount', label: 'Payout Account Ready', type: 'boolean' },
  { key: 'marketingConsent', label: 'Marketing Consent', type: 'boolean' },
  { key: 'registrationSource', label: 'Acquisition Source', type: 'select', options: ['organic', 'campaign', 'referral', 'paid', 'partner', 'direct'] },
];

const OPERATORS = [
  { key: 'eq', label: '=' },
  { key: 'neq', label: '≠' },
  { key: 'contains', label: 'contains' },
  { key: 'gte', label: '≥' },
  { key: 'lte', label: '≤' },
  { key: 'lt', label: '<' },
  { key: 'gt', label: '>' },
  { key: 'between', label: 'between' },
];

function makeLeaf(field = 'countryId', operator = 'eq', value: SegmentRuleLeaf['value'] = 'ctry_ng'): SegmentRuleLeaf {
  return { id: `r_${Math.random().toString(36).slice(2, 8)}`, type: 'rule', field, operator, value };
}

export const SegmentsView: React.FC<SegmentsViewProps> = ({
  orgId,
  permissions,
  prefillTerritory,
  onClearPrefill,
}) => {
  const [segments, setSegments] = useState<any[]>([]);
  const [cohortMinSize, setCohortMinSize] = useState(5);
  const [name, setName] = useState('New Custom Audience Segment');
  const [description, setDescription] = useState('');
  const [tree, setTree] = useState<SegmentRuleGroup>({
    id: 'root',
    type: 'group',
    combinator: 'AND',
    children: [
      { id: 'r1', type: 'rule', field: 'countryId', operator: 'eq', value: 'ctry_ng' },
      { id: 'r2', type: 'rule', field: 'age', operator: 'gte', value: 18 },
      { id: 'r3', type: 'rule', field: 'marketingConsent', operator: 'eq', value: true },
    ],
  });
  const [preview, setPreview] = useState<any | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [historySeg, setHistorySeg] = useState<any | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const canWrite = permissions.includes('segments:write');

  const loadSegments = async () => {
    const res = await apiRequest(`/api/segments?orgId=${encodeURIComponent(orgId)}`);
    setSegments(res.segments || []);
    setCohortMinSize(res.cohortMinSize || 5);
  };

  useEffect(() => {
    loadSegments().catch(() => {});
  }, [orgId]);

  useEffect(() => {
    if (!prefillTerritory?.countryIds?.length) return;
    setEditingId(null);
    setName(`${prefillTerritory.label} Territory Audience`);
    setDescription(`Auto-seeded from Geographic Territory Planning (${prefillTerritory.countryIds.length} countries).`);
    const geoNode: SegmentRuleLeaf | SegmentRuleGroup =
      prefillTerritory.countryIds.length === 1
        ? makeLeaf('countryId', 'eq', prefillTerritory.countryIds[0])
        : {
            id: `grp_${Math.random().toString(36).slice(2, 7)}`,
            type: 'group',
            combinator: 'OR',
            children: prefillTerritory.countryIds.map((cid) => makeLeaf('countryId', 'eq', cid)),
          };
    setTree({
      id: 'root',
      type: 'group',
      combinator: 'AND',
      children: [geoNode, makeLeaf('marketingConsent', 'eq', true)],
    });
    setMessage(`Loaded ${prefillTerritory.label} territory rules into the segment builder.`);
    onClearPrefill?.();
  }, [prefillTerritory]);

  useEffect(() => {
    let active = true;
    apiRequest('/api/segments/preview', {
      method: 'POST',
      body: JSON.stringify({ orgId, conditionTree: tree }),
    })
      .then((res) => active && setPreview(res))
      .catch(() => active && setPreview(null));
    return () => {
      active = false;
    };
  }, [tree, orgId]);

  const updateChild = (idx: number, next: SegmentRuleLeaf | SegmentRuleGroup) => {
    setTree((prev) => ({
      ...prev,
      children: prev.children.map((c, i) => (i === idx ? next : c)),
    }));
  };

  const removeChild = (idx: number) => {
    setTree((prev) => ({
      ...prev,
      children: prev.children.filter((_, i) => i !== idx),
    }));
  };

  const saveSegment = async () => {
    try {
      if (editingId) {
        await apiRequest(`/api/segments/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify({ name, description, conditionTree: tree }),
        });
        setMessage('Segment updated with a new version snapshot.');
      } else {
        await apiRequest('/api/segments', {
          method: 'POST',
          body: JSON.stringify({ name, description, conditionTree: tree, organizationId: orgId === 'all' ? undefined : orgId }),
        });
        setMessage('New segment saved and ready for campaign targeting.');
      }
      setEditingId(null);
      await loadSegments();
    } catch (err) {
      setMessage((err as Error).message);
    }
  };

  const duplicateSeg = async (id: string) => {
    await apiRequest(`/api/segments/${id}/duplicate`, { method: 'POST' });
    await loadSegments();
  };

  const loadIntoBuilder = (seg: any) => {
    setEditingId(seg.id);
    setName(seg.name);
    setDescription(seg.description);
    setTree(JSON.parse(JSON.stringify(seg.conditionTree)));
  };

  const restoreVersion = async (seg: any, snapshot: any) => {
    if (!canWrite) return;
    await apiRequest(`/api/segments/${seg.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        name: seg.name,
        description: seg.description,
        conditionTree: snapshot.conditionTree,
      }),
    });
    setHistorySeg(null);
    setMessage(`Restored "${seg.name}" from version v${snapshot.version}.`);
    await loadSegments();
  };

  const renderRuleRow = (
    node: SegmentRuleLeaf,
    onChange: (next: SegmentRuleLeaf) => void,
    onRemove: () => void
  ) => {
    const fieldDef = FIELD_OPTIONS.find((f) => f.key === node.field) || FIELD_OPTIONS[0];
    const isBetween = node.operator === 'between' && fieldDef.type === 'number';
    const pair: [number, number] = Array.isArray(node.value) && node.value.length === 2
      ? [Number(node.value[0]) || 0, Number(node.value[1]) || 0]
      : [18, 35];

    return (
      <div
        key={node.id}
        className="flex flex-wrap items-center gap-2 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg p-2"
      >
        <button
          type="button"
          onClick={() => onChange({ ...node, negate: !node.negate })}
          title="Toggle EXCLUDE (NOT) logic"
          className={`h-8 px-2 rounded text-[11px] font-semibold border transition-colors ${
            node.negate
              ? 'bg-red-50 dark:bg-red-950/30 border-red-300 dark:border-red-800 text-red-700 dark:text-red-300'
              : 'border-slate-200 dark:border-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
          }`}
        >
          {node.negate ? 'NOT' : 'IF'}
        </button>

        <select
          value={node.field}
          onChange={(e) => {
            const f = FIELD_OPTIONS.find((x) => x.key === e.target.value)!;
            const defVal = f.type === 'boolean' ? true : f.type === 'number' ? 18 : f.options?.[0] || '';
            onChange({ ...node, field: f.key, operator: f.type === 'number' ? 'gte' : 'eq', value: defVal });
          }}
          className="h-8 px-2 rounded text-xs bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700"
        >
          {FIELD_OPTIONS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
        </select>

        <select
          value={node.operator}
          onChange={(e) => {
            const nextOp = e.target.value;
            const nextVal = nextOp === 'between' ? [18, 35] as [number, number] : (Array.isArray(node.value) ? Number(node.value[0]) || 18 : node.value);
            onChange({ ...node, operator: nextOp, value: nextVal });
          }}
          className="h-8 px-2 rounded text-xs bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700"
        >
          {OPERATORS.filter((op) => op.key !== 'between' || fieldDef.type === 'number').map((op) => (
            <option key={op.key} value={op.key}>{op.label}</option>
          ))}
        </select>

        {fieldDef.type === 'boolean' ? (
          <select
            value={String(node.value)}
            onChange={(e) => onChange({ ...node, value: e.target.value === 'true' })}
            className="h-8 px-2 rounded text-xs bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700"
          >
            <option value="true">True (Opted In)</option>
            <option value="false">False (Opted Out)</option>
          </select>
        ) : fieldDef.type === 'select' ? (
          <select
            value={Array.isArray(node.value) ? String(node.value[0]) : String(node.value)}
            onChange={(e) => onChange({ ...node, value: e.target.value })}
            className="h-8 px-2 rounded text-xs bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700"
          >
            {(fieldDef.options || []).map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        ) : isBetween ? (
          <div className="flex items-center gap-1.5 text-xs">
            <input
              type="number"
              value={pair[0]}
              onChange={(e) => onChange({ ...node, value: [Number(e.target.value), pair[1]] })}
              className="h-8 w-20 px-2 rounded text-xs bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 tabular-nums"
            />
            <span className="text-slate-400">to</span>
            <input
              type="number"
              value={pair[1]}
              onChange={(e) => onChange({ ...node, value: [pair[0], Number(e.target.value)] })}
              className="h-8 w-20 px-2 rounded text-xs bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 tabular-nums"
            />
          </div>
        ) : (
          <input
            type="number"
            value={Number(node.value) || 0}
            onChange={(e) => onChange({ ...node, value: Number(e.target.value) })}
            className="h-8 w-24 px-2 rounded text-xs bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 tabular-nums"
          />
        )}

        <button type="button" onClick={onRemove} className="ml-auto p-1 text-slate-400 hover:text-red-600">
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Audience Segmentation Builder</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Build targeted audience rules with AND/OR/NOT groups, numeric ranges, and saved version history.
        </p>
      </div>

      {message && (
        <div className="px-4 py-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 text-xs text-blue-800 dark:text-blue-300 flex items-center justify-between gap-2">
          <span>{message}</span>
          <button type="button" onClick={() => setMessage(null)}><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Rule Builder */}
        <div className="xl:col-span-8 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Segment name"
              className="h-9 px-3 rounded-lg text-sm font-medium bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700"
            />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description / campaign use case"
              className="h-9 px-3 rounded-lg text-xs bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700"
            />
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500">Match</span>
                <select
                  value={tree.combinator}
                  onChange={(e) => setTree({ ...tree, combinator: e.target.value as 'AND' | 'OR' })}
                  className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] font-semibold"
                >
                  <option value="AND">ALL (AND)</option>
                  <option value="OR">ANY (OR)</option>
                </select>
                <span className="text-slate-500">conditions below</span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setTree((p) => ({ ...p, children: [...p.children, makeLeaf()] }))}
                  className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 text-xs flex items-center gap-1 hover:bg-white dark:hover:bg-slate-800"
                >
                  <Plus className="w-3 h-3" /> Rule
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setTree((p) => ({
                      ...p,
                      children: [
                        ...p.children,
                        { id: `grp_${Math.random().toString(36).slice(2, 7)}`, type: 'group', combinator: 'OR', children: [makeLeaf()] },
                      ],
                    }))
                  }
                  className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 text-xs hover:bg-white dark:hover:bg-slate-800"
                >
                  + Nested Group
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {tree.children.map((node, idx) => {
                if (node.type === 'group') {
                  return (
                    <div
                      key={node.id}
                      className="p-3 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-[#111827]/60 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => updateChild(idx, { ...node, negate: !node.negate })}
                            className={`h-6 px-2 rounded text-[10px] font-semibold border ${
                              node.negate
                                ? 'bg-red-50 dark:bg-red-950/30 border-red-300 dark:border-red-800 text-red-700 dark:text-red-300'
                                : 'border-slate-200 dark:border-slate-700 text-slate-400'
                            }`}
                          >
                            {node.negate ? 'EXCLUDE GROUP' : 'INCLUDE GROUP'}
                          </button>
                          <select
                            value={node.combinator}
                            onChange={(e) => updateChild(idx, { ...node, combinator: e.target.value as 'AND' | 'OR' })}
                            className="h-6 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1120] font-semibold text-[11px]"
                          >
                            <option value="OR">ANY (OR)</option>
                            <option value="AND">ALL (AND)</option>
                          </select>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              updateChild(idx, { ...node, children: [...node.children, makeLeaf('interest', 'contains', 'Technology')] })
                            }
                            className="h-6 px-2 rounded border border-slate-300 dark:border-slate-700 text-[11px] hover:bg-white dark:hover:bg-slate-800"
                          >
                            + Sub-rule
                          </button>
                          <button type="button" onClick={() => removeChild(idx)} className="text-slate-400 hover:text-red-600">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5 pl-2">
                        {node.children.map((ch, cIdx) => {
                          if (ch.type === 'group') {
                            return (
                              <div key={ch.id} className="text-[11px] text-slate-500 p-2 rounded border border-slate-200 dark:border-slate-800">
                                Deep nested {ch.combinator} ({ch.children.length} items)
                              </div>
                            );
                          }
                          return renderRuleRow(
                            ch,
                            (nextLeaf) =>
                              updateChild(idx, {
                                ...node,
                                children: node.children.map((item, i) => (i === cIdx ? nextLeaf : item)),
                              }),
                            () =>
                              updateChild(idx, {
                                ...node,
                                children: node.children.filter((_, i) => i !== cIdx),
                              })
                          );
                        })}
                      </div>
                    </div>
                  );
                }
                return renderRuleRow(
                  node,
                  (nextLeaf) => updateChild(idx, nextLeaf),
                  () => removeChild(idx)
                );
              })}
            </div>
          </div>

          {canWrite && (
            <div className="flex justify-end gap-2">
              {editingId && (
                <button type="button" onClick={() => setEditingId(null)} className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">
                  Cancel Edit
                </button>
              )}
              <button
                type="button"
                onClick={saveSegment}
                className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium"
              >
                {editingId ? 'Save New Version' : 'Save Segment'}
              </button>
            </div>
          )}
        </div>

        {/* Live Estimator Card */}
        <div className="xl:col-span-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold">Live Audience Estimate</h2>
          {preview ? (
            preview.suppressedByPrivacyThreshold ? (
              <div className="p-4 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300">
                Cohort privacy suppression triggered. Fewer than {preview.cohortMinSize} users match these rules — broaden criteria to view metrics.
              </div>
            ) : (
              <div className="space-y-4 text-xs tabular-nums">
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0F172A]">
                    <span className="text-slate-500 block">Total Matching</span>
                    <span className="text-xl font-semibold">{fmtNum(preview.totalMatching)}</span>
                  </div>
                  <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/25">
                    <span className="text-emerald-700 dark:text-emerald-400 block">Eligible (Opt-In)</span>
                    <span className="text-xl font-semibold text-emerald-700 dark:text-emerald-300">{fmtNum(preview.eligibleForActivation)}</span>
                  </div>
                </div>
                <div className="space-y-1.5 text-slate-600 dark:text-slate-400">
                  <div className="flex justify-between"><span>Excluded (no marketing consent)</span><span className="font-medium">{fmtNum(preview.excludedNoMarketingConsent)}</span></div>
                  <div className="flex justify-between"><span>Excluded (review / suspended)</span><span className="font-medium">{fmtNum(preview.excludedFlaggedOrSuspended)}</span></div>
                  <div className="flex justify-between"><span>Verified share</span><span className="font-medium">{preview.verifiedPct}%</span></div>
                  <div className="flex justify-between"><span>Avg engagement score</span><span className="font-medium">{preview.avgEngagement}/100</span></div>
                </div>
                {preview.topCountries?.length > 0 && (
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="font-medium text-slate-700 dark:text-slate-300 mb-1">Top Locations</div>
                    {preview.topCountries.map((c: any) => (
                      <div key={c.geoId} className="flex justify-between"><span>{c.name}</span><span>{fmtNum(c.count)}</span></div>
                    ))}
                  </div>
                )}
              </div>
            )
          ) : (
            <div className="text-xs text-slate-500">Calculating segment size…</div>
          )}
        </div>
      </div>

      {/* Saved Segments Library */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold">Saved Segments</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-4 font-medium">Segment</th>
                <th className="py-2.5 px-3 font-medium text-right">Version</th>
                <th className="py-2.5 px-3 font-medium text-right">Matching</th>
                <th className="py-2.5 px-3 font-medium text-right">Eligible</th>
                <th className="py-2.5 px-3 font-medium text-right">Verified %</th>
                <th className="py-2.5 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 tabular-nums">
              {segments.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 px-4">
                    <button type="button" onClick={() => loadIntoBuilder(s)} className="font-medium text-left hover:text-[#2563EB] dark:hover:text-blue-400">
                      {s.name}
                    </button>
                    <div className="text-[11px] text-slate-500">{s.description}</div>
                  </td>
                  <td className="py-2.5 px-3 text-right">v{s.version}</td>
                  <td className="py-2.5 px-3 text-right font-medium">{fmtNum(s.liveEstimate?.totalMatching)}</td>
                  <td className="py-2.5 px-3 text-right text-emerald-700 dark:text-emerald-400 font-medium">{fmtNum(s.liveEstimate?.eligibleForActivation)}</td>
                  <td className="py-2.5 px-3 text-right">{s.liveEstimate?.verifiedPct ?? 0}%</td>
                  <td className="py-2.5 px-4 text-right">
                    <div className="inline-flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setHistorySeg(s)}
                        title="Version history"
                        className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                      >
                        <History className="w-3.5 h-3.5" />
                      </button>
                      {canWrite && (
                        <button type="button" onClick={() => duplicateSeg(s.id)} title="Duplicate" className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => downloadAuthenticatedCsv(`/api/segments/${s.id}/export`, `argxi-${s.id}.csv`).catch((e) => setMessage(e.message))}
                        title="Export opted-in CSV"
                        className="text-slate-500 hover:text-[#2563EB]"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Version History Modal */}
      {historySeg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" onClick={() => setHistorySeg(null)}>
          <div className="w-full max-w-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold">Version History — {historySeg.name}</h2>
                <p className="text-xs text-slate-500">Current version: v{historySeg.version}</p>
              </div>
              <button type="button" onClick={() => setHistorySeg(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            {(!historySeg.history || historySeg.history.length === 0) ? (
              <div className="text-xs text-slate-500 py-4">No previous snapshots recorded yet. Updating this segment creates a new snapshot automatically.</div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
                {[...historySeg.history].reverse().map((snap: any, i: number) => (
                  <div key={i} className="p-3 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold">Version v{snap.version}</div>
                      <div className="text-[11px] text-slate-500">{snap.updatedAt ? new Date(snap.updatedAt).toLocaleString() : 'Previous snapshot'}</div>
                    </div>
                    {canWrite && (
                      <button
                        type="button"
                        onClick={() => restoreVersion(historySeg, snap)}
                        className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1 hover:bg-white dark:hover:bg-slate-800"
                      >
                        <RotateCcw className="w-3 h-3" /> Restore
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
