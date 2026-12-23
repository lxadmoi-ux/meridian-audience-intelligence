import React, { useEffect, useState } from 'react';
import { KeyRound, Plus, Send, Trash2, Webhook } from 'lucide-react';
import { apiRequest } from '../../utils/meridianApi';
import { statusColorClass } from '../../types/meridian';
import { WhitelabelStudioPanel } from './WhitelabelStudioPanel';
import { GeoDirectoryPanel } from './GeoDirectoryPanel';
import { PayoutsSettingsPanel } from './PayoutsSettingsPanel';
import { BackupRestorePanel } from './BackupRestorePanel';

interface AdminViewProps {
  orgId: string;
  permissions: string[];
}

export const AdminView: React.FC<AdminViewProps> = ({ orgId, permissions }) => {
  const [data, setData] = useState<any | null>(null);
  const [tab, setTab] = useState<'whitelabel' | 'payouts' | 'geo' | 'orgs' | 'team' | 'integrations' | 'api' | 'retention' | 'backup' | 'audit'>('whitelabel');
  const [newKeyName, setNewKeyName] = useState('');
  const [revealedKeyOnce, setRevealedKeyOnce] = useState<string | null>(null);
  const [newOrgName, setNewOrgName] = useState('');
  const [newOrgRegion, setNewOrgRegion] = useState('Global');
  const [teamForm, setTeamForm] = useState({ fullName: '', email: '', password: '', role: 'campaign_manager' });
  const [webhookForm, setWebhookForm] = useState({ name: '', url: '', events: 'campaign.entry,user.verified' });
  const [eventTest, setEventTest] = useState({ apiKey: '', userId: 'usr_test_01', eventType: 'session_active', channel: 'organic', geoId: 'city_lagos_ikeja' });
  const [retentionDrafts, setRetentionDrafts] = useState<Record<string, { retentionDays: number; disposalAction: string }>>({});
  const [notice, setNotice] = useState<string | null>(null);

  const canWrite = permissions.includes('admin:write');

  const load = async () => {
    const res = await apiRequest(`/api/admin/overview?orgId=${encodeURIComponent(orgId)}`);
    setData(res);
    const map: Record<string, { retentionDays: number; disposalAction: string }> = {};
    for (const r of res.retentionPolicies || []) {
      map[r.id] = { retentionDays: r.retentionDays, disposalAction: r.disposalAction };
    }
    setRetentionDrafts(map);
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
        scopes: ['events:write', 'audience:read', 'ad_context:read'],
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

  const createWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const events = webhookForm.events.split(',').map((s) => s.trim()).filter(Boolean);
      await apiRequest('/api/admin/webhooks', {
        method: 'POST',
        body: JSON.stringify({ name: webhookForm.name.trim(), url: webhookForm.url.trim(), events }),
      });
      setWebhookForm({ name: '', url: '', events: 'campaign.entry,user.verified' });
      setNotice('HTTPS webhook registered.');
      await load();
    } catch (err) {
      setNotice((err as Error).message);
    }
  };

  const toggleWebhook = async (id: string, active: boolean) => {
    await apiRequest(`/api/admin/webhooks/${id}`, { method: 'PATCH', body: JSON.stringify({ active }) });
    await load();
  };

  const deleteWebhook = async (id: string) => {
    await apiRequest(`/api/admin/webhooks/${id}`, { method: 'DELETE' });
    setNotice('Webhook removed.');
    await load();
  };

  const saveRetention = async (id: string) => {
    const draft = retentionDrafts[id];
    if (!draft) return;
    try {
      await apiRequest(`/api/admin/retention/${id}`, {
        method: 'PUT',
        body: JSON.stringify(draft),
      });
      setNotice('Retention policy updated and recorded in audit log.');
      await load();
    } catch (err) {
      setNotice((err as Error).message);
    }
  };

  const sendTestEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventTest.apiKey.trim()) {
      setNotice('Paste a valid X-API-Key (axg_…) to send a live test event.');
      return;
    }
    try {
      const res = await fetch('/api/v1/events', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': eventTest.apiKey.trim(),
        },
        body: JSON.stringify({
          userId: eventTest.userId,
          eventType: eventTest.eventType,
          channel: eventTest.channel,
          geoId: eventTest.geoId,
          properties: { source: 'admin_test_sender' },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || `Ingestion failed (${res.status})`);
      setNotice(`Event accepted (${json.eventId}).`);
      await load();
    } catch (err) {
      setNotice((err as Error).message);
    }
  };

  if (!data) return <div className="h-64 rounded-xl bg-slate-200/60 dark:bg-slate-800/50 animate-pulse" />;

  const tabs: { key: typeof tab; label: string }[] = [
    { key: 'whitelabel', label: 'Whitelabel & Brand' },
    { key: 'payouts', label: 'Payouts & OpenPay' },
    { key: 'geo', label: 'Geo Directory' },
    { key: 'integrations', label: 'Integrations & Webhooks' },
    { key: 'api', label: 'API Keys & Ingestion' },
    { key: 'orgs', label: 'Organizations' },
    { key: 'team', label: 'Team & Roles' },
    { key: 'retention', label: 'Data Retention' },
    ...(canWrite ? [{ key: 'backup' as const, label: 'Backup & Restore' }] : []),
    { key: 'audit', label: 'Audit Log' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Governance & Administration</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Organizations, team permissions, integrations, webhooks, API keys, retention policies, and activity history.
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

      {tab === 'whitelabel' && (
        <WhitelabelStudioPanel canWrite={canWrite} onNotice={setNotice} />
      )}

      {tab === 'payouts' && (
        <PayoutsSettingsPanel orgId={orgId} canWrite={canWrite} onNotice={setNotice} />
      )}

      {tab === 'geo' && (
        <GeoDirectoryPanel canWrite={canWrite} onNotice={setNotice} />
      )}

      {tab === 'backup' && (
        <BackupRestorePanel onNotice={setNotice} onRestored={() => { load().catch(() => {}); }} />
      )}

      {tab === 'integrations' && (
        <div className="space-y-5">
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

          {/* HTTPS Webhooks CRUD */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Webhook className="w-4 h-4 text-[#2563EB] dark:text-blue-400" />
              <h2 className="text-sm font-semibold">Outbound HTTPS Webhooks</h2>
            </div>

            {canWrite && (
              <form onSubmit={createWebhook} className="grid grid-cols-1 md:grid-cols-4 gap-2 text-xs">
                <input required placeholder="Webhook name" value={webhookForm.name} onChange={(e) => setWebhookForm({ ...webhookForm, name: e.target.value })} className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120]" />
                <input required type="url" placeholder="https://example.com/hook" value={webhookForm.url} onChange={(e) => setWebhookForm({ ...webhookForm, url: e.target.value })} className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120]" />
                <input required placeholder="Events (comma separated)" value={webhookForm.events} onChange={(e) => setWebhookForm({ ...webhookForm, events: e.target.value })} className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120]" />
                <button type="submit" className="h-9 rounded-lg bg-[#2563EB] text-white font-medium">Register Webhook</button>
              </form>
            )}

            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-2 px-3 font-medium">Name</th>
                    <th className="py-2 px-3 font-medium">Endpoint</th>
                    <th className="py-2 px-3 font-medium">Events</th>
                    <th className="py-2 px-3 font-medium text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {(data.webhooks || []).length === 0 ? (
                    <tr><td colSpan={4} className="p-4 text-slate-500">No webhooks configured yet.</td></tr>
                  ) : (
                    data.webhooks.map((wh: any) => (
                      <tr key={wh.id}>
                        <td className="py-2 px-3 font-medium">{wh.name}</td>
                        <td className="py-2 px-3 font-mono text-[11px] text-slate-500 truncate max-w-[220px]">{wh.url}</td>
                        <td className="py-2 px-3 text-slate-500">{(wh.events || []).join(', ')}</td>
                        <td className="py-2 px-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            {canWrite && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => toggleWebhook(wh.id, !wh.active)}
                                  className={`px-2 py-0.5 rounded border text-[11px] ${
                                    wh.active
                                      ? 'border-emerald-300 text-emerald-700 dark:border-emerald-800 dark:text-emerald-400'
                                      : 'border-slate-300 text-slate-500 dark:border-slate-700'
                                  }`}
                                >
                                  {wh.active ? 'Active' : 'Paused'}
                                </button>
                                <button type="button" onClick={() => deleteWebhook(wh.id)} className="text-slate-400 hover:text-red-600" title="Delete webhook">
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'api' && (
        <div className="space-y-4">
          {revealedKeyOnce && (
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 text-xs space-y-1">
              <div className="font-semibold text-amber-800 dark:text-amber-300">Copy this API key now — it will not be shown again:</div>
              <code className="block p-2 rounded bg-white dark:bg-[#0B1120] border border-amber-200 dark:border-amber-900 font-mono select-all">{revealedKeyOnce}</code>
            </div>
          )}

          {canWrite && (
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap gap-2 items-center">
              <KeyRound className="w-4 h-4 text-slate-400" />
              <input
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                placeholder="API key name (e.g. Argxi Core Ad Network Bridge)"
                className="flex-1 min-w-[200px] h-9 px-3 rounded-lg text-xs border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120]"
              />
              <button type="button" onClick={mintKey} className="h-9 px-4 rounded-lg bg-[#2563EB] text-white text-xs font-medium">Generate Key</button>
            </div>
          )}

          <div className="bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-4 text-xs space-y-1.5">
            <div className="font-semibold text-slate-800 dark:text-slate-100">Ad &amp; Watch Network Bridge (Zero-PII Age &amp; Consent Targeting)</div>
            <p className="text-slate-600 dark:text-slate-400">
              API keys created above include <code className="font-mono">ad_context:read</code> for signed, zero-PII audience context tokens (<code className="font-mono">axc1.*</code>). External ad servers never receive emails, names, or exact birthdates.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-1 font-mono text-[11px] text-slate-600 dark:text-slate-300 pt-1">
              <span>GET /api/v1/audience/schema</span>
              <span>GET /api/member/ad-context-token</span>
              <span>POST /api/v1/audience/context</span>
              <span>POST /api/v1/audience/context/verify</span>
              <span>POST /api/v1/audience/evaluate-ad</span>
              <span>POST /api/v1/audience/age-reach</span>
              <span>POST /api/v1/ad-events/ingest</span>
            </div>
          </div>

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
                  <tr><td colSpan={5} className="p-4 text-slate-500">No API keys created yet.</td></tr>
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

          {/* Live /api/v1/events Ingestion Test Sender */}
          <form onSubmit={sendTestEvent} className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <Send className="w-4 h-4 text-[#2563EB] dark:text-blue-400" />
              <span>Live Event Ingestion Tester (<code className="font-mono text-xs">/api/v1/events</code>)</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
              <input
                type="password"
                placeholder="Paste X-API-Key (axg_…)"
                value={eventTest.apiKey}
                onChange={(e) => setEventTest({ ...eventTest, apiKey: e.target.value })}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] md:col-span-2"
              />
              <input
                placeholder="User ID"
                value={eventTest.userId}
                onChange={(e) => setEventTest({ ...eventTest, userId: e.target.value })}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120]"
              />
              <select
                value={eventTest.eventType}
                onChange={(e) => setEventTest({ ...eventTest, eventType: e.target.value })}
                className="h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120]"
              >
                <option value="session_active">session_active</option>
                <option value="campaign_view">campaign_view</option>
                <option value="campaign_entry">campaign_entry</option>
                <option value="referral_click">referral_click</option>
                <option value="survey_completed">survey_completed</option>
              </select>
              <button type="submit" className="h-9 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium">
                Send Test Event
              </button>
            </div>
          </form>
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
                <div className="text-slate-500">Region: {org.primaryRegion}</div>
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
                <th className="py-2.5 px-3 font-medium text-right">Retention Days</th>
                <th className="py-2.5 px-3 font-medium">Disposal Action</th>
                <th className="py-2.5 px-3 font-medium">Policy Reference</th>
                {canWrite && <th className="py-2.5 px-4 font-medium text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 tabular-nums">
              {data.retentionPolicies.map((r: any) => {
                const draft = retentionDrafts[r.id] || { retentionDays: r.retentionDays, disposalAction: r.disposalAction };
                return (
                  <tr key={r.id}>
                    <td className="py-2.5 px-4 font-medium">{r.dataCategory}</td>
                    <td className="py-2.5 px-3 text-right">
                      {canWrite ? (
                        <input
                          type="number"
                          min={7}
                          max={3650}
                          value={draft.retentionDays}
                          onChange={(e) => setRetentionDrafts((p) => ({ ...p, [r.id]: { ...draft, retentionDays: Number(e.target.value) } }))}
                          className="h-7 w-20 px-2 rounded border border-slate-300 dark:border-slate-700 bg-transparent text-right tabular-nums"
                        />
                      ) : (
                        `${r.retentionDays} days`
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      {canWrite ? (
                        <select
                          value={draft.disposalAction}
                          onChange={(e) => setRetentionDrafts((p) => ({ ...p, [r.id]: { ...draft, disposalAction: e.target.value } }))}
                          className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1120] capitalize"
                        >
                          <option value="anonymize">Anonymize</option>
                          <option value="delete">Delete</option>
                          <option value="archive">Archive</option>
                        </select>
                      ) : (
                        <span className="capitalize">{r.disposalAction}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-500">{r.legalReference}</td>
                    {canWrite && (
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => saveRetention(r.id)}
                          className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium"
                        >
                          Save
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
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
