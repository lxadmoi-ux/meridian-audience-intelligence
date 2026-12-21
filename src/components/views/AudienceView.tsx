import React, { useEffect, useState } from 'react';
import { Download, GitMerge, Plus, Search, Trash2, X } from 'lucide-react';
import { apiRequest } from '../../utils/meridianApi';
import { fmtNum, statusColorClass } from '../../types/meridian';

interface AudienceViewProps {
  orgId: string;
  permissions: string[];
}

export const AudienceView: React.FC<AudienceViewProps> = ({ orgId, permissions }) => {
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [verification, setVerification] = useState('');
  const [consent, setConsent] = useState('');
  const [status, setStatus] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<any | null>(null);
  const [duplicates, setDuplicates] = useState<any[]>([]);
  const [showDupes, setShowDupes] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [cities, setCities] = useState<{ id: string; name: string }[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '+234',
    cityId: 'city_lagos_ikeja',
    age: 26,
    marketingConsent: true,
    analyticsConsent: true,
    interests: ['Technology'],
  });

  const canWrite = permissions.includes('audience:write');
  const canDsar = permissions.includes('audience:dsar');

  const loadList = async () => {
    const qs = new URLSearchParams({
      orgId,
      page: String(page),
      limit: '25',
      ...(search ? { search } : {}),
      ...(verification ? { verification } : {}),
      ...(consent ? { consent } : {}),
      ...(status ? { status } : {}),
    });
    const res = await apiRequest(`/api/audience?${qs.toString()}`);
    setItems(res.items || []);
    setTotal(res.total || 0);
  };

  useEffect(() => {
    loadList().catch(() => {});
  }, [orgId, page, verification, consent, status]);

  useEffect(() => {
    apiRequest('/api/meta/taxonomy')
      .then((t) => {
        setCities(
          (t.geoEntities || [])
            .filter((g: any) => g.level === 'city')
            .map((g: any) => ({ id: g.id, name: g.name }))
        );
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    apiRequest(`/api/audience/${selectedId}`)
      .then(setDetail)
      .catch(() => setDetail(null));
  }, [selectedId]);

  const loadDuplicates = async () => {
    const res = await apiRequest(`/api/audience/duplicates?orgId=${encodeURIComponent(orgId)}`);
    setDuplicates(res.clusters || []);
    setShowDupes(true);
  };

  const handleMerge = async (canonicalUserId: string, mergeUserId: string) => {
    await apiRequest('/api/audience/dedupe', {
      method: 'POST',
      body: JSON.stringify({ canonicalUserId, mergeUserId }),
    });
    setFeedback(`Merged duplicate ${mergeUserId} into canonical record ${canonicalUserId}.`);
    await loadDuplicates();
    await loadList();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/audience', {
        method: 'POST',
        body: JSON.stringify({ ...form, organizationId: orgId === 'all' ? undefined : orgId }),
      });
      setShowCreate(false);
      setForm({ firstName: '', lastName: '', email: '', phone: '+234', cityId: 'city_lagos_ikeja', age: 26, marketingConsent: true, analyticsConsent: true, interests: ['Technology'] });
      setFeedback('Audience profile registered with consent audit trail.');
      await loadList();
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const toggleConsent = async (field: 'marketingConsent' | 'analyticsConsent', val: boolean) => {
    if (!selectedId) return;
    await apiRequest(`/api/audience/${selectedId}/consent`, {
      method: 'PATCH',
      body: JSON.stringify({ [field]: val }),
    });
    const refreshed = await apiRequest(`/api/audience/${selectedId}`);
    setDetail(refreshed);
    loadList();
  };

  const runDsar = async (action: 'export' | 'delete') => {
    if (!selectedId) return;
    const res = await apiRequest(`/api/audience/${selectedId}/dsar`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
    if (action === 'export') {
      const blob = new Blob([JSON.stringify(res, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `dsar-${selectedId}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setFeedback(`DSAR data archive exported for ${selectedId}.`);
    } else {
      setSelectedId(null);
      setFeedback(`Profile ${selectedId} anonymized under right to erasure.`);
      loadList();
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Unified Audience CDP</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {fmtNum(total)} records · Deterministic identity resolution (never by IP alone) with consent & DSAR governance.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadDuplicates}
            className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-medium flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <GitMerge className="w-3.5 h-3.5" />
            <span>Dedupe Check</span>
          </button>
          {canWrite && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="h-9 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Register User</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div className="px-4 py-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 text-xs text-blue-800 dark:text-blue-300 flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-blue-600"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (setPage(1), loadList())}
            placeholder="Search name, email, or user ID (Enter)…"
            className="w-full h-9 pl-8 pr-3 rounded-lg text-xs bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700"
          />
        </div>
        <select value={verification} onChange={(e) => { setPage(1); setVerification(e.target.value); }} className="h-9 px-2.5 rounded-lg text-xs bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700">
          <option value="">All Verification</option>
          <option value="fully_verified">Fully Verified</option>
          <option value="phone_verified">Phone Verified</option>
          <option value="email_verified">Email Verified</option>
          <option value="unverified">Unverified</option>
        </select>
        <select value={consent} onChange={(e) => { setPage(1); setConsent(e.target.value); }} className="h-9 px-2.5 rounded-lg text-xs bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700">
          <option value="">All Consent</option>
          <option value="opted_in">Marketing Opt-In</option>
          <option value="opted_out">Opted Out</option>
        </select>
        <select value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }} className="h-9 px-2.5 rounded-lg text-xs bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700">
          <option value="">All Status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="review">In Review</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>

      {/* Profiles Table */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-4 font-medium">User</th>
                <th className="py-2.5 px-3 font-medium">Location</th>
                <th className="py-2.5 px-3 font-medium">Verification</th>
                <th className="py-2.5 px-3 font-medium">Status</th>
                <th className="py-2.5 px-3 font-medium">Consent</th>
                <th className="py-2.5 px-3 font-medium text-right">Engagement</th>
                <th className="py-2.5 px-3 font-medium text-right">Risk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 tabular-nums">
              {items.map((u) => (
                <tr
                  key={u.id}
                  onClick={() => setSelectedId(u.id)}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                >
                  <td className="py-2.5 px-4">
                    <div className="font-medium text-slate-900 dark:text-slate-100">{u.firstName} {u.lastName}</div>
                    <div className="text-[11px] text-slate-500">{u.email}</div>
                  </td>
                  <td className="py-2.5 px-3">
                    <div>{u.cityName}, {u.admin1Name}</div>
                    <div className="text-[11px] text-slate-500">{u.countryName}</div>
                  </td>
                  <td className={`py-2.5 px-3 capitalize font-medium ${statusColorClass(u.verificationStatus)}`}>
                    {u.verificationStatus.replace('_', ' ')}
                  </td>
                  <td className={`py-2.5 px-3 capitalize font-medium ${statusColorClass(u.accountStatus)}`}>
                    {u.accountStatus}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">
                    {u.marketingConsent ? 'Opt-in' : 'Opt-out'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-medium">{u.engagementScore}/100</td>
                  <td className={`py-2.5 px-3 text-right font-semibold ${u.riskScore >= 55 ? 'text-red-600 dark:text-red-400' : 'text-slate-600 dark:text-slate-400'}`}>
                    {u.riskScore}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <span className="tabular-nums">Page {page} · Showing {items.length} of {fmtNum(total)}</span>
          <div className="flex items-center gap-2">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40">Prev</button>
            <button type="button" disabled={page * 25 >= total} onClick={() => setPage((p) => p + 1)} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40">Next</button>
          </div>
        </div>
      </div>

      {/* 360° Profile Drawer */}
      {selectedId && detail && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40" onClick={() => setSelectedId(null)}>
          <div className="w-full max-w-md bg-white dark:bg-[#111827] h-full overflow-y-auto border-l border-slate-200 dark:border-slate-800 p-6 space-y-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-lg font-semibold">{detail.profile.firstName} {detail.profile.lastName}</h2>
                <p className="text-xs text-slate-500">{detail.profile.email} · {detail.profile.id}</p>
              </div>
              <button type="button" onClick={() => setSelectedId(null)} className="p-1 text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs p-3.5 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 tabular-nums">
              <div><span className="text-slate-500 block">Location</span><span className="font-medium">{detail.profile.cityName}, {detail.profile.countryName}</span></div>
              <div><span className="text-slate-500 block">Geo Confidence</span><span className="font-medium">{Math.round(detail.profile.locationConfidence * 100)}%</span></div>
              <div><span className="text-slate-500 block">Age / Bracket</span><span className="font-medium">{detail.profile.age} ({detail.profile.ageBracket})</span></div>
              <div><span className="text-slate-500 block">Referral Code</span><span className="font-mono font-medium">{detail.referralCode || '—'}</span></div>
              <div><span className="text-slate-500 block">Engagement</span><span className="font-medium">{detail.profile.engagementScore}/100</span></div>
              <div><span className="text-slate-500 block">Risk Score</span><span className="font-medium">{detail.profile.riskScore}/100</span></div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold">Interests</div>
              <div className="text-xs text-slate-600 dark:text-slate-400">{detail.profile.interests.join(' · ') || 'None specified'}</div>
            </div>

            <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="text-xs font-semibold">Privacy & Consent Preferences</div>
              <label className="flex items-center justify-between text-xs py-1">
                <span>Marketing Communications Opt-In</span>
                <input
                  type="checkbox"
                  disabled={!canWrite}
                  checked={detail.profile.marketingConsent}
                  onChange={(e) => toggleConsent('marketingConsent', e.target.checked)}
                  className="accent-[#2563EB]"
                />
              </label>
              <label className="flex items-center justify-between text-xs py-1">
                <span>Analytics Processing Consent</span>
                <input
                  type="checkbox"
                  disabled={!canWrite}
                  checked={detail.profile.analyticsConsent}
                  onChange={(e) => toggleConsent('analyticsConsent', e.target.checked)}
                  className="accent-[#2563EB]"
                />
              </label>
            </div>

            {canDsar && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex gap-2">
                <button
                  type="button"
                  onClick={() => runDsar('export')}
                  className="flex-1 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>DSAR Export</span>
                </button>
                <button
                  type="button"
                  onClick={() => runDsar('delete')}
                  className="flex-1 h-9 rounded-lg border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 text-xs font-medium flex items-center justify-center gap-1.5 hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Anonymize</span>
                </button>
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="text-xs font-semibold">Recent Activity Timeline</div>
              {detail.events.slice(0, 8).map((ev: any) => (
                <div key={ev.id} className="text-[11px] flex justify-between gap-2 text-slate-600 dark:text-slate-400">
                  <span className="capitalize">{ev.eventType.replace(/_/g, ' ')} ({ev.channel})</span>
                  <span className="tabular-nums shrink-0">{new Date(ev.occurredAt).toLocaleDateString()}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Deduplication Modal */}
      {showDupes && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" onClick={() => setShowDupes(false)}>
          <div className="w-full max-w-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Deterministic Identity Deduplication</h2>
              <button type="button" onClick={() => setShowDupes(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <p className="text-xs text-slate-500">Matches strictly on normalized email keys. IP addresses are never used to merge people.</p>
            {duplicates.length === 0 ? (
              <div className="text-xs text-emerald-700 dark:text-emerald-400 py-4">No duplicate email clusters found.</div>
            ) : (
              duplicates.map((cl) => (
                <div key={cl.matchKey} className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                  <div className="font-mono font-medium">{cl.matchKey}</div>
                  {cl.profiles.map((p: any) => (
                    <div key={p.id} className="flex justify-between text-slate-600 dark:text-slate-400">
                      <span>{p.fullName} ({p.id})</span>
                      <span className="capitalize">{p.verificationStatus}</span>
                    </div>
                  ))}
                  {canWrite && cl.profiles.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => handleMerge(cl.profiles[0].id, cl.profiles[1].id)}
                      className="mt-2 h-8 px-3 rounded-lg bg-[#2563EB] text-white text-xs font-medium"
                    >
                      Merge {cl.profiles[1].id} → {cl.profiles[0].id}
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Register User Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" onClick={() => setShowCreate(false)}>
          <form onSubmit={handleCreate} className="w-full max-w-md bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-base font-semibold">Register Audience Profile</h2>
            <div className="grid grid-cols-2 gap-3">
              <input required placeholder="First name" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} className="h-9 px-3 rounded-lg text-xs border border-slate-300 dark:border-slate-700 bg-transparent" />
              <input required placeholder="Last name" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} className="h-9 px-3 rounded-lg text-xs border border-slate-300 dark:border-slate-700 bg-transparent" />
            </div>
            <input required type="email" placeholder="Email address" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full h-9 px-3 rounded-lg text-xs border border-slate-300 dark:border-slate-700 bg-transparent" />
            <div className="grid grid-cols-2 gap-3">
              <input required placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="h-9 px-3 rounded-lg text-xs border border-slate-300 dark:border-slate-700 bg-transparent" />
              <input required type="number" min={13} max={100} value={form.age} onChange={(e) => setForm({ ...form, age: Number(e.target.value) })} className="h-9 px-3 rounded-lg text-xs border border-slate-300 dark:border-slate-700 bg-transparent" />
            </div>
            <select value={form.cityId} onChange={(e) => setForm({ ...form, cityId: e.target.value })} className="w-full h-9 px-3 rounded-lg text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1120]">
              {cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={form.marketingConsent} onChange={(e) => setForm({ ...form, marketingConsent: e.target.checked })} className="accent-[#2563EB]" />
              <span>Explicit marketing opt-in consent recorded</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">Cancel</button>
              <button type="submit" className="h-9 px-4 rounded-lg bg-[#2563EB] text-white text-xs font-medium">Create Profile</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
