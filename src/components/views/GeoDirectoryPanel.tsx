import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Trash2, Upload } from 'lucide-react';
import { apiRequest } from '../../utils/meridianApi';
import { fmtCompact } from '../../types/meridian';

interface GeoDirectoryPanelProps {
  canWrite: boolean;
  onNotice: (msg: string) => void;
}

interface DirectoryEntity {
  id: string;
  parentId: string | null;
  parentName: string | null;
  level: 'country' | 'admin1' | 'city' | 'locality';
  localLevelLabel: string;
  name: string;
  isCustom?: boolean;
  estimatedPopulation?: number | null;
}

const DEFAULT_LABEL: Record<'admin1' | 'city' | 'locality', string> = {
  admin1: 'State',
  city: 'LGA',
  locality: 'Community',
};

export const GeoDirectoryPanel: React.FC<GeoDirectoryPanelProps> = ({ canWrite, onNotice }) => {
  const [counts, setCounts] = useState({ countries: 0, admin1: 0, cities: 0, localities: 0, custom: 0 });
  const [entities, setEntities] = useState<DirectoryEntity[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterLevel, setFilterLevel] = useState<'all' | 'country' | 'admin1' | 'city' | 'locality' | 'custom'>('all');
  const [search, setSearch] = useState('');

  const [newLevel, setNewLevel] = useState<'admin1' | 'city' | 'locality'>('locality');
  const [parentId, setParentId] = useState('city_lagos_ikeja');
  const [label, setLabel] = useState('Community');
  const [name, setName] = useState('');
  const [estPop, setEstPop] = useState('');
  const [sourceName, setSourceName] = useState('');

  const [bulkText, setBulkText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/api/admin/geo');
      setCounts(res.counts || { countries: 0, admin1: 0, cities: 0, localities: 0, custom: 0 });
      setEntities(res.entities || []);
    } catch (err) {
      onNotice((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const parentLevel = newLevel === 'admin1' ? 'country' : newLevel === 'city' ? 'admin1' : 'city';
  const parentOptions = useMemo(
    () => entities.filter((e) => e.level === parentLevel).sort((a, b) => a.name.localeCompare(b.name)),
    [entities, parentLevel]
  );

  useEffect(() => {
    if (parentOptions.length > 0 && !parentOptions.some((p) => p.id === parentId)) {
      setParentId(parentOptions[0].id);
    }
    setLabel(DEFAULT_LABEL[newLevel]);
  }, [newLevel, parentOptions.length]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !parentId) return;
    setSubmitting(true);
    try {
      await apiRequest('/api/admin/geo', {
        method: 'POST',
        body: JSON.stringify({
          parentId,
          level: newLevel,
          localLevelLabel: label.trim() || DEFAULT_LABEL[newLevel],
          name: name.trim(),
          estimatedPopulation: estPop ? Number(estPop) : undefined,
          sourceName: sourceName.trim() || undefined,
        }),
      });
      setName('');
      setEstPop('');
      setSourceName('');
      onNotice(`Added ${label} "${name.trim()}" to the geographic directory.`);
      await load();
    } catch (err) {
      onNotice((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleBulkImport = async (e: React.FormEvent) => {
    e.preventDefault();
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length || !parentId) return;
    const items = lines.map((line) => {
      const [n, popRaw] = line.split(',').map((s) => s.trim());
      const pop = popRaw ? Number(popRaw.replace(/[^0-9]/g, '')) : undefined;
      return { name: n, estimatedPopulation: pop && pop > 0 ? pop : undefined };
    });
    setSubmitting(true);
    try {
      const res = await apiRequest('/api/admin/geo/import', {
        method: 'POST',
        body: JSON.stringify({
          parentId,
          level: newLevel,
          localLevelLabel: label.trim() || DEFAULT_LABEL[newLevel],
          items,
        }),
      });
      setBulkText('');
      onNotice(`Imported ${res.createdCount} entries (${res.skipped} duplicate/skipped).`);
      await load();
    } catch (err) {
      onNotice((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string, entityName: string) => {
    try {
      await apiRequest(`/api/admin/geo/${encodeURIComponent(id)}`, { method: 'DELETE' });
      onNotice(`Removed custom entry "${entityName}".`);
      await load();
    } catch (err) {
      onNotice((err as Error).message);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entities.filter((e) => {
      if (filterLevel === 'custom' && !e.isCustom) return false;
      if (filterLevel !== 'all' && filterLevel !== 'custom' && e.level !== filterLevel) return false;
      if (q && !e.name.toLowerCase().includes(q) && !(e.parentName || '').toLowerCase().includes(q) && !e.localLevelLabel.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [entities, filterLevel, search]);

  return (
    <div className="space-y-5">
      {/* Hierarchy Coverage Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 tabular-nums">
        {[
          ['Countries', counts.countries],
          ['States / Regions', counts.admin1],
          ['LGAs / Cities', counts.cities],
          ['Wards / Communities', counts.localities],
          ['Admin-Added', counts.custom],
        ].map(([k, v]) => (
          <div key={String(k)} className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-500">{k}</div>
            <div className="text-xl font-semibold mt-0.5">{v}</div>
          </div>
        ))}
      </div>

      {/* Add Single Locality + Bulk Import */}
      {canWrite && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <form onSubmit={handleAdd} className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <Plus className="w-4 h-4 text-[#2563EB]" />
              <span>Add State, LGA, or Community</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-slate-500">Level</span>
                <select
                  value={newLevel}
                  onChange={(e) => setNewLevel(e.target.value as 'admin1' | 'city' | 'locality')}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120]"
                >
                  <option value="admin1">State / Region / County</option>
                  <option value="city">LGA / City / District</option>
                  <option value="locality">Ward / Community</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Parent {parentLevel === 'country' ? 'Country' : parentLevel === 'admin1' ? 'State' : 'LGA / City'}</span>
                <select
                  value={parentId}
                  onChange={(e) => setParentId(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120]"
                >
                  {parentOptions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-slate-500">Locality Name</span>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Victoria Island Annex"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Local Terminology</span>
                <input
                  required
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="LGA, Ward, Community…"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120]"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-slate-500">Est. Population (optional)</span>
                <input
                  type="number"
                  min={0}
                  value={estPop}
                  onChange={(e) => setEstPop(e.target.value)}
                  placeholder="e.g. 140000"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Reference Source (optional)</span>
                <input
                  value={sourceName}
                  onChange={(e) => setSourceName(e.target.value)}
                  placeholder="e.g. Local Census 2024"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120]"
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium disabled:opacity-60"
            >
              Add to Directory
            </button>
          </form>

          <form onSubmit={handleBulkImport} className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <Upload className="w-4 h-4 text-[#2563EB]" />
              <span>Bulk Import Under Selected Parent</span>
            </div>
            <p className="text-slate-500">
              One entry per line using <code className="font-mono">Name, EstPopulation</code> (population optional). Imports under the currently selected level &amp; parent on the left.
            </p>
            <textarea
              rows={5}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={'Ogba / Ojodu, 195000\nMaryland, 110000\nAnthony Village, 82000'}
              className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] font-mono text-[11px]"
            />
            <button
              type="submit"
              disabled={submitting || !bulkText.trim()}
              className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium disabled:opacity-50"
            >
              Import Entries
            </button>
          </form>
        </div>
      )}

      {/* Searchable Directory Table */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-[#0F172A] rounded-lg">
            {([
              ['all', 'All'],
              ['country', 'Countries'],
              ['admin1', 'States'],
              ['city', 'LGAs'],
              ['locality', 'Communities'],
              ['custom', 'Custom'],
            ] as const).map(([key, lbl]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilterLevel(key)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  filterLevel === key
                    ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search directory…"
              className="h-8 pl-8 pr-2.5 rounded-lg text-xs border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] w-48"
            />
          </div>
        </div>
        <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 border-b border-slate-200 dark:border-slate-800 sticky top-0">
              <tr>
                <th className="py-2.5 px-4 font-medium">Name</th>
                <th className="py-2.5 px-3 font-medium">Type</th>
                <th className="py-2.5 px-3 font-medium">Parent</th>
                <th className="py-2.5 px-3 font-medium text-right">Custom Est. Pop</th>
                <th className="py-2.5 px-4 font-medium text-right">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 tabular-nums">
              {loading ? (
                <tr><td colSpan={5} className="py-6 text-center text-slate-500">Loading directory…</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={5} className="py-6 text-center text-slate-500">No entries match this filter.</td></tr>
              ) : (
                filtered.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2 px-4 font-medium">{e.name}</td>
                    <td className="py-2 px-3 text-slate-500">{e.localLevelLabel}</td>
                    <td className="py-2 px-3 text-slate-500">{e.parentName || '—'}</td>
                    <td className="py-2 px-3 text-right">{e.estimatedPopulation ? fmtCompact(e.estimatedPopulation) : '—'}</td>
                    <td className="py-2 px-4 text-right">
                      {e.isCustom && canWrite ? (
                        <button
                          type="button"
                          onClick={() => handleDelete(e.id, e.name)}
                          className="inline-flex items-center gap-1 text-red-600 hover:underline"
                        >
                          <Trash2 className="w-3 h-3" /> Delete
                        </button>
                      ) : (
                        <span className="text-slate-400">{e.isCustom ? 'Custom' : 'Built-in'}</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
