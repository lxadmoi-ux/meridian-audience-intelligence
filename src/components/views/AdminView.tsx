import React, { useEffect, useState } from 'react';
import { KeyRound, Plus } from 'lucide-react';
import { apiRequest } from '../../utils/meridianApi';
import { statusColorClass } from '../../types/meridian';

interface AdminViewProps {
  orgId: string;
  permissions: string[];
}

export const AdminView: React.FC<AdminViewProps> = ({ orgId, permissions }) => {
  const [data, setData] = useState<any | null>(null);
  const [tab, setTab] = useState<'orgs' | 'team' | 'integrations' | 'api' | 'retention' | 'audit'>('integrations');
  const [newKeyName, setNewKeyName] = useState('');
  const [revealedKeyOnce, setRevealedKeyOnce] = useState<string | null>(null);
  const [newOrgName, setNewOrgName] = useState('');
  const [newOrgRegion, setNewOrgRegion] = useState('Global');
  const [teamForm, setTeamForm] = useState({ fullName: '', email: '', password: '', role: 'campaign_manager' });
  const [notice, setNotice] = useState<string | null>(null);

  const canWrite = permissions.includes('admin:write');

  const load = async () => {
    const res = await apiRequest(`/api/admin/overview?orgId=${encodeURIComponent(orgId)}`);
    setData(res);
  };

  useEffect(() => {
    load().catch(() => {});
  }, [orgId]);

  const mintKey = async () => {
    if (!newKeyName.trim()) return;
    const res = await apiRequest('/api/admin/api-keys', {
      method: 'POST',
      body: JSON.stringify({
        name: newKeyName.trim(),
        organizationId: orgId === 'all' ? undefined : orgId,
        scopes: ['events:write', 'audience:read'],
      }),
    });
    setRevealedKeyOnce(res.plaintextKeyOnce);
    setNewKeyName('');
    await load();
  };

  const revokeKey = async (id: string) => {
    await apiRequest(`/api/admin/api-keys/${id}/revoke`, { method: 'POST' });
    setNotice('API key revoked.');
    await load();
  };

  const createOrg = async () => {
    if (!newOrgName.trim()) return;
    await apiRequest('/api/admin/orgs', {
      method: 'POST',
      body: JSON.stringify({ name: newOrgName.trim(), primaryRegion: newOrgRegion }),
    });
    setNewOrgName('');
    setNotice('Organization created with default workspace.');
    await load();
  };

  const addTeamMember = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({ ...teamForm, organizationId: orgId === 'all' ? null : orgId }),
      });
      setTeamForm({ fullName: '', email: '', password: '', role: 'campaign_manager' });
      setNotice('Team administrator created.');
      await load();
    } catch (err) {
      setNotice((err as Error).message);
    }
  };

  if (!data) return <div className="h-64 rounded-xl bg-slate-200/60 dark:bg-slate-800/50 animate-pulse" />;

  const tabs: { key: typeof tab; label: string }[] = [
    { key: 'integrations', label: 'Integrations' },
    { key: 'api', label: 'API Keys & Ingestion' },
    { key: 'orgs', label: 'Organizations' },
    { key: 'team', label: 'Team & RBAC' },
    { key: 'retention', label: 'Data Retention' },
    { key: 'audit', label: 'Audit Log' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Governance & Administration</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Multi-organization isolation, role-based access control, connector health, SHA-256 hashed API keys, retention policies, and immutable audit logs.
        </p>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 text-xs text-blue-800 dark:text-blue-300">
          {notice}
        </div>
      )}

      <div className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`px-3.5 py-2 text-xs font-medium border-b-2 transition-colors ${
              tab === t.key
                ? 'border-[#2563EB] text-[#2563EB] dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'integrations' && (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-4 font-medium">Connector</th>
                <th className="py-2.5 px-3 font-medium">Category</th>
                <th className="py-2.5 px-3 font-medium">Status</th>
                <th className="py-2.5 px-4 font-medium">Configuration Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {data.integrations.map((intg: any) => (
                <tr key={intg.id}>
                  <td className="py-2.5 px-4 font-medium">{intg.displayName}</td>
                  <td className="py-2.5 px-3 text-slate-500">{intg.category}</td>
                  <td className={`py-2.5 px-3 capitalize font-medium ${statusColorClass(intg.status)}`}>{intg.status}</td>
                  <td className="py-2.5 px-4 text-slate-500">{intg.endpointHint}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'api' && (
        <div className="space-y-4">
          {revealedKeyOnce && (
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 text-xs space-y-1">
              <div className="font-semibold text-amber-800 dark:text-amber-300">Copy this API key now — it is stored only as a SHA-256 hash and will not be shown again:</div>
              <code className="block p-2 rounded bg-white dark:bg-[#0B1120] border border-amber-200 dark:border-amber-900 font-mono select-all">{revealedKeyOnce}</code>
            </div>
          )}

          {canWrite && (
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap gap-2 items-center">
              <KeyRound className="w-4 h-4 text-slate-400" />
              <input
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                placeholder="API key name (e.g. Mobile App Ingestion)"
                className="flex-1 min-w-[200px] h-9 px-3 rounded-lg text-xs border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120]"
              />
              <button type="button" onClick={mintKey} className="h-9 px-4 rounded-lg bg-[#2563EB] text-white text-xs font-medium">Generate Key</button>
            </div>
          )}

          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Name</th>
                  <th className="py-2.5 px-3 font-medium">Prefix</th>
                  <th className="py-2.5 px-3 font-medium">Scopes</th>
                  <th className="py-2.5 px-3 font-medium text-right">Uses</th>
                  <th className="py-2.5 px-4 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 tabular-nums">
                {data.apiKeys.length === 0 ? (
                  <tr><td colSpan={5} className="p-4 text-slate-500">No API keys minted yet. POST events to <code className="font-mono">/api/v1/events</code> with <code className="font-mono">X-API-Key</code>.</td></tr>
                ) : (
                  data.apiKeys.map((k: any) => (
                    <tr key={k.id}>
                      <td className="py-2.5 px-4 font-medium">{k.name}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-500">{k.keyPrefix}…</td>
                      <td className="py-2.5 px-3 text-slate-500">{k.scopes.join(', ')}</td>
                      <td className="py-2.5 px-3 text-right">{k.usageCount}</td>
                      <td className="py-2.5 px-4 text-right">
                        {k.revoked ? (
                          <span className="text-red-600">Revoked</span>
                        ) : canWrite ? (
                          <button type="button" onClick={() => revokeKey(k.id)} className="text-red-600 hover:underline">Revoke</button>
                        ) : (
                          <span className="text-emerald-600">Active</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'orgs' && (
        <div className="space-y-4">
          {canWrite && (
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap gap-2">
              <input value={newOrgName} onChange={(e) => setNewOrgName(e.target.value)} placeholder="Organization name" className="h-9 px-3 rounded-lg text-xs border border-slate-200 dark:border-slate-700 bg-transparent flex-1 min-w-[180px]" />
              <input value={newOrgRegion} onChange={(e) => setNewOrgRegion(e.target.value)} placeholder="Primary region" className="h-9 px-3 rounded-lg text-xs border border-slate-200 dark:border-slate-700 bg-transparent" />
              <button type="button" onClick={createOrg} className="h-9 px-3.5 rounded-lg bg-[#2563EB] text-white text-xs font-medium flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add Org</button>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.organizations.map((org: any) => (
              <div key={org.id} className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 text-xs space-y-1">
                <div className="text-sm font-semibold">{org.name}</div>
                <div className="text-slate-500">Region: {org.primaryRegion} · Cohort Privacy Threshold k={org.cohortMinSize}</div>
                <div className="text-[11px] font-mono text-slate-400">{org.id}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'team' && (
        <div className="space-y-4">
          {canWrite && (
            <form onSubmit={addTeamMember} className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-5 gap-2">
              <input required placeholder="Full name" value={teamForm.fullName} onChange={(e) => setTeamForm({ ...teamForm, fullName: e.target.value })} className="h-9 px-3 rounded-lg text-xs border border-slate-200 dark:border-slate-700 bg-transparent" />
              <input required type="email" placeholder="Email" value={teamForm.email} onChange={(e) => setTeamForm({ ...teamForm, email: e.target.value })} className="h-9 px-3 rounded-lg text-xs border border-slate-200 dark:border-slate-700 bg-transparent" />
              <input required type="password" minLength={8} placeholder="Password (8+)" value={teamForm.password} onChange={(e) => setTeamForm({ ...teamForm, password: e.target.value })} className="h-9 px-3 rounded-lg text-xs border border-slate-200 dark:border-slate-700 bg-transparent" />
              <select value={teamForm.role} onChange={(e) => setTeamForm({ ...teamForm, role: e.target.value })} className="h-9 px-2 rounded-lg text-xs border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120]">
                <option value="campaign_manager">Campaign Manager</option>
                <option value="data_analyst">Data Analyst</option>
                <option value="org_admin">Org Admin</option>
                <option value="super_admin">Super Admin</option>
              </select>
              <button type="submit" className="h-9 rounded-lg bg-[#2563EB] text-white text-xs font-medium">Add Admin</button>
            </form>
          )}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Name</th>
                  <th className="py-2.5 px-3 font-medium">Email</th>
                  <th className="py-2.5 px-3 font-medium">Role</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {data.adminUsers.map((a: any) => (
                  <tr key={a.id}>
                    <td className="py-2.5 px-4 font-medium">{a.fullName}</td>
                    <td className="py-2.5 px-3 text-slate-500">{a.email}</td>
                    <td className="py-2.5 px-3 capitalize">{a.role.replace('_', ' ')}</td>
                    <td className={`py-2.5 px-4 capitalize font-medium ${statusColorClass(a.status)}`}>{a.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'retention' && (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-4 font-medium">Data Category</th>
                <th className="py-2.5 px-3 font-medium text-right">Retention</th>
                <th className="py-2.5 px-3 font-medium">Disposal Action</th>
                <th className="py-2.5 px-4 font-medium">Policy Reference</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 tabular-nums">
              {data.retentionPolicies.map((r: any) => (
                <tr key={r.id}>
                  <td className="py-2.5 px-4 font-medium">{r.dataCategory}</td>
                  <td className="py-2.5 px-3 text-right">{r.retentionDays} days</td>
                  <td className="py-2.5 px-3 capitalize">{r.disposalAction}</td>
                  <td className="py-2.5 px-4 text-slate-500">{r.legalReference}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'audit' && (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-4 font-medium">Time</th>
                <th className="py-2.5 px-3 font-medium">Actor</th>
                <th className="py-2.5 px-3 font-medium">Action</th>
                <th className="py-2.5 px-4 font-medium">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 tabular-nums">
              {data.auditLogs.map((a: any) => (
                <tr key={a.id}>
                  <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">{new Date(a.createdAt).toLocaleString()}</td>
                  <td className="py-2.5 px-3">{a.actorLabel}</td>
                  <td className="py-2.5 px-3 font-mono text-[11px]">{a.action}</td>
                  <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">{a.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
