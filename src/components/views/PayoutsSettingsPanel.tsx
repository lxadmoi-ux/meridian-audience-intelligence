import React, { useEffect, useState } from 'react';
import { ArrowRightLeft, CheckCircle2, Coins, Landmark, RefreshCw, XCircle } from 'lucide-react';
import { apiRequest } from '../../utils/meridianApi';
import { fmtUsd, statusColorClass } from '../../types/meridian';

interface PayoutsSettingsPanelProps {
  orgId: string;
  canWrite: boolean;
  onNotice: (msg: string) => void;
}

const FIAT_OPTIONS = ['USD', 'NGN', 'GBP', 'EUR', 'GHS', 'KES', 'ZAR', 'CAD'];
const CRYPTO_OPTIONS = ['USDT', 'USDC', 'BTC', 'ETH', 'SOL'];
const NETWORK_OPTIONS = ['TRC20', 'ERC20', 'BEP20', 'SOL', 'BASE', 'POLYGON', 'BTC'];

export const PayoutsSettingsPanel: React.FC<PayoutsSettingsPanelProps> = ({
  orgId,
  canWrite,
  onNotice,
}) => {
  const [status, setStatus] = useState<any | null>(null);
  const [config, setConfig] = useState<any | null>(null);
  const [payouts, setPayouts] = useState<any[]>([]);
  const [intel, setIntel] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [quoteForm, setQuoteForm] = useState({ amount: 500, fromCurrency: 'USD', toCurrency: 'NGN' });
  const [quoteResult, setQuoteResult] = useState<any | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [cfgRes, listRes] = await Promise.all([
        apiRequest('/api/admin/payouts/config'),
        apiRequest(`/api/admin/payouts?orgId=${encodeURIComponent(orgId)}`),
      ]);
      setStatus(cfgRes.status);
      setConfig(cfgRes.config);
      setPayouts(listRes.payouts || []);
      setIntel(listRes.intelligence || null);
    } catch (err) {
      onNotice((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [orgId]);

  const toggleItem = (field: 'enabledRails' | 'allowedFiatCurrencies' | 'allowedCryptoAssets' | 'allowedCryptoNetworks', item: string) => {
    setConfig((prev: any) => {
      if (!prev) return prev;
      const list: string[] = prev[field] || [];
      const next = list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
      if (next.length === 0) return prev;
      return { ...prev, [field]: next };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;
    setSaving(true);
    try {
      const res = await apiRequest('/api/admin/payouts/config', {
        method: 'PATCH',
        body: JSON.stringify({
          enabledRails: config.enabledRails,
          defaultRail: config.defaultRail,
          defaultFiatCurrency: config.defaultFiatCurrency,
          defaultCryptoAsset: config.defaultCryptoAsset,
          defaultCryptoNetwork: config.defaultCryptoNetwork,
          allowedFiatCurrencies: config.allowedFiatCurrencies,
          allowedCryptoAssets: config.allowedCryptoAssets,
          allowedCryptoNetworks: config.allowedCryptoNetworks,
          approvalThresholdUsd: Number(config.approvalThresholdUsd) || 0,
          requireTruemoiForPayout: Boolean(config.requireTruemoiForPayout),
          autoScheduleHours: Number(config.autoScheduleHours) || 0,
          merchantId: config.merchantId || '',
          appId: config.appId || '',
        }),
      });
      setConfig(res.config);
      onNotice('Payout settings saved.');
    } catch (err) {
      onNotice((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleAction = async (id: string, action: 'approve' | 'reject' | 'cancel') => {
    try {
      await apiRequest(`/api/admin/payouts/${id}/${action}`, { method: 'POST' });
      onNotice(`Payout ${action === 'approve' ? 'approved and queued' : action === 'reject' ? 'rejected' : 'cancelled'}.`);
      await load();
    } catch (err) {
      onNotice((err as Error).message);
    }
  };

  const fetchQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/api/admin/payouts/quote', {
        method: 'POST',
        body: JSON.stringify(quoteForm),
      });
      setQuoteResult(res);
    } catch (err) {
      onNotice((err as Error).message);
    }
  };

  if (loading && !config) {
    return <div className="h-64 rounded-xl bg-slate-200/60 dark:bg-slate-800/50 animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      {/* Rail Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">OpenPay Connection</div>
          <div className={`text-lg font-semibold mt-0.5 ${status?.configured ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
            {status?.configured ? 'Connected' : 'Pending Credentials'}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {status?.baseUrlHost || 'Default OpenPay endpoint'}
          </div>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Fiat Volume</div>
          <div className="text-lg font-semibold mt-0.5">{fmtUsd(intel?.fiat?.totalVolumeUsd || 0)}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {intel?.fiat?.payoutsCount || 0} payouts · {intel?.fiat?.campaignsCount || 0} campaigns
          </div>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Crypto Volume</div>
          <div className="text-lg font-semibold mt-0.5">{fmtUsd(intel?.crypto?.totalVolumeUsd || 0)}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {intel?.crypto?.payoutsCount || 0} payouts · {intel?.crypto?.campaignsCount || 0} campaigns
          </div>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Awaiting Action</div>
          <div className="text-lg font-semibold mt-0.5">{intel?.awaitingApprovalCount || 0}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {intel?.awaitingDestinationCount || 0} missing destination
          </div>
        </div>
      </div>

      {/* Configuration Form + FX Quote Tool */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <form onSubmit={handleSave} className="xl:col-span-8 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5 text-xs">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-semibold">OpenPay Payout Configuration</h2>
              <p className="text-xs text-slate-500 mt-0.5">Enable fiat bank and crypto wallet payouts for giveaway winners.</p>
            </div>
            <button
              type="button"
              onClick={load}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="font-medium text-slate-700 dark:text-slate-300">Enabled Payout Rails</div>
              <div className="flex gap-2">
                {(['fiat', 'crypto'] as const).map((rail) => {
                  const active = (config?.enabledRails || []).includes(rail);
                  return (
                    <button
                      key={rail}
                      type="button"
                      disabled={!canWrite}
                      onClick={() => toggleItem('enabledRails', rail)}
                      className={`h-9 px-3.5 rounded-lg border inline-flex items-center gap-2 font-medium transition-colors ${
                        active
                          ? 'bg-[#2563EB] text-white border-[#2563EB]'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {rail === 'fiat' ? <Landmark className="w-3.5 h-3.5" /> : <Coins className="w-3.5 h-3.5" />}
                      <span className="capitalize">{rail}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">Default Campaign Rail</span>
              <select
                disabled={!canWrite}
                value={config?.defaultRail || 'fiat'}
                onChange={(e) => setConfig({ ...config, defaultRail: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120]"
              >
                <option value="fiat">Fiat (Bank Transfer)</option>
                <option value="crypto">Crypto (Wallet Transfer)</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1">
              <span className="text-slate-500">Merchant ID</span>
              <input
                disabled={!canWrite}
                value={config?.merchantId || ''}
                onChange={(e) => setConfig({ ...config, merchantId: e.target.value })}
                placeholder="OpenPay merchant ID"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">Workspace / App ID (optional)</span>
              <input
                disabled={!canWrite}
                value={config?.appId || ''}
                onChange={(e) => setConfig({ ...config, appId: e.target.value })}
                placeholder="OpenPay app ID"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120]"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="space-y-1">
              <span className="text-slate-500">Default Fiat Currency</span>
              <select
                disabled={!canWrite}
                value={config?.defaultFiatCurrency || 'USD'}
                onChange={(e) => setConfig({ ...config, defaultFiatCurrency: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120]"
              >
                {FIAT_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">Default Crypto Asset</span>
              <select
                disabled={!canWrite}
                value={config?.defaultCryptoAsset || 'USDT'}
                onChange={(e) => setConfig({ ...config, defaultCryptoAsset: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120]"
              >
                {CRYPTO_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">Default Network</span>
              <select
                disabled={!canWrite}
                value={config?.defaultCryptoNetwork || 'TRC20'}
                onChange={(e) => setConfig({ ...config, defaultCryptoNetwork: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120]"
              >
                {NETWORK_OPTIONS.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          </div>

          <div className="space-y-2">
            <div className="text-slate-500">Allowed Fiat Currencies</div>
            <div className="flex flex-wrap gap-1.5">
              {FIAT_OPTIONS.map((c) => {
                const on = (config?.allowedFiatCurrencies || []).includes(c);
                return (
                  <button
                    key={c}
                    type="button"
                    disabled={!canWrite}
                    onClick={() => toggleItem('allowedFiatCurrencies', c)}
                    className={`px-2.5 py-1 rounded border text-[11px] font-medium ${
                      on ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900' : 'border-slate-200 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    {c}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-slate-500">Allowed Crypto Assets & Networks</div>
            <div className="flex flex-wrap gap-1.5">
              {CRYPTO_OPTIONS.map((c) => {
                const on = (config?.allowedCryptoAssets || []).includes(c);
                return (
                  <button
                    key={c}
                    type="button"
                    disabled={!canWrite}
                    onClick={() => toggleItem('allowedCryptoAssets', c)}
                    className={`px-2.5 py-1 rounded border text-[11px] font-medium ${
                      on ? 'border-[#2563EB] bg-[#2563EB] text-white' : 'border-slate-200 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    {c}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {NETWORK_OPTIONS.map((n) => {
                const on = (config?.allowedCryptoNetworks || []).includes(n);
                return (
                  <button
                    key={n}
                    type="button"
                    disabled={!canWrite}
                    onClick={() => toggleItem('allowedCryptoNetworks', n)}
                    className={`px-2 py-0.5 rounded border text-[11px] ${
                      on ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30' : 'border-slate-200 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    {n}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <label className="space-y-1">
              <span className="text-slate-500">Approval Threshold (USD)</span>
              <input
                disabled={!canWrite}
                type="number"
                min={0}
                value={config?.approvalThresholdUsd ?? 500}
                onChange={(e) => setConfig({ ...config, approvalThresholdUsd: Number(e.target.value) })}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">Auto-Schedule Delay (hrs)</span>
              <input
                disabled={!canWrite}
                type="number"
                min={0}
                max={720}
                value={config?.autoScheduleHours ?? 0}
                onChange={(e) => setConfig({ ...config, autoScheduleHours: Number(e.target.value) })}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] tabular-nums"
              />
            </label>
            <label className="flex items-center gap-2 pt-5 cursor-pointer">
              <input
                disabled={!canWrite}
                type="checkbox"
                checked={Boolean(config?.requireTruemoiForPayout)}
                onChange={(e) => setConfig({ ...config, requireTruemoiForPayout: e.target.checked })}
              />
              <span className="text-slate-700 dark:text-slate-300">Require verification before payout</span>
            </label>
          </div>

          {canWrite && (
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Save Payout Settings'}
            </button>
          )}
        </form>

        {/* Live FX Quote Preview */}
        <form onSubmit={fetchQuote} className="xl:col-span-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <ArrowRightLeft className="w-4 h-4 text-[#2563EB]" />
            <span>FX Conversion Quote</span>
          </div>
          <div className="space-y-2.5">
            <label className="block space-y-1">
              <span className="text-slate-500">Amount</span>
              <input
                type="number"
                min={1}
                value={quoteForm.amount}
                onChange={(e) => setQuoteForm({ ...quoteForm, amount: Number(e.target.value) })}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] tabular-nums"
              />
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-slate-500">From</span>
                <select
                  value={quoteForm.fromCurrency}
                  onChange={(e) => setQuoteForm({ ...quoteForm, fromCurrency: e.target.value })}
                  className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120]"
                >
                  {[...FIAT_OPTIONS, ...CRYPTO_OPTIONS].map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">To</span>
                <select
                  value={quoteForm.toCurrency}
                  onChange={(e) => setQuoteForm({ ...quoteForm, toCurrency: e.target.value })}
                  className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120]"
                >
                  {[...FIAT_OPTIONS, ...CRYPTO_OPTIONS].map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
            </div>
            <button type="submit" className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 font-medium hover:bg-slate-50 dark:hover:bg-slate-800">
              Get Quote
            </button>
          </div>
          {quoteResult?.quote && (
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 space-y-1 tabular-nums">
              <div className="text-sm font-semibold">
                {quoteResult.quote.converted_amount.toLocaleString()} {quoteResult.quote.to_currency}
              </div>
              <div className="text-[11px] text-slate-500">
                Rate: 1 {quoteResult.quote.from_currency} = {quoteResult.quote.market_rate} {quoteResult.quote.to_currency}
              </div>
              <div className="text-[11px] text-slate-400">
                Source: {quoteResult.source === 'openpay_live' ? 'Live OpenPay Quote' : 'Reference Estimate'}
              </div>
            </div>
          )}
        </form>
      </div>

      {/* Payout Ledger & Approval Queue */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Winner Payout Ledger</h2>
          <span className="text-xs text-slate-500 tabular-nums">{payouts.length} records</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-4 font-medium">Recipient</th>
                <th className="py-2.5 px-3 font-medium">Campaign</th>
                <th className="py-2.5 px-3 font-medium">Rail</th>
                <th className="py-2.5 px-3 font-medium text-right">Amount</th>
                <th className="py-2.5 px-3 font-medium">Destination</th>
                <th className="py-2.5 px-3 font-medium">Status</th>
                <th className="py-2.5 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 tabular-nums">
              {payouts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-slate-500">
                    No winner payouts dispatched yet. Trigger payouts from the Campaigns winner drawer.
                  </td>
                </tr>
              ) : (
                payouts.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-4 font-medium">{p.recipientName}</td>
                    <td className="py-2.5 px-3 text-slate-500">{p.campaignName}</td>
                    <td className="py-2.5 px-3 uppercase font-medium">{p.rail}{p.network ? ` · ${p.network}` : ''}</td>
                    <td className="py-2.5 px-3 text-right font-semibold">{p.amount} {p.currency}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">{p.destinationSummary}</td>
                    <td className={`py-2.5 px-3 capitalize font-medium ${statusColorClass(p.status === 'success' ? 'fulfilled' : p.status)}`}>
                      {String(p.status).replace(/_/g, ' ')}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {canWrite && p.status === 'awaiting_approval' && (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleAction(p.id, 'approve')}
                            className="h-7 px-2 rounded bg-emerald-600 text-white inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3 h-3" /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAction(p.id, 'reject')}
                            className="h-7 px-2 rounded border border-red-300 text-red-600 inline-flex items-center gap-1"
                          >
                            <XCircle className="w-3 h-3" /> Reject
                          </button>
                        </div>
                      )}
                      {canWrite && (p.status === 'processing' || p.status === 'scheduled') && (
                        <button
                          type="button"
                          onClick={() => handleAction(p.id, 'cancel')}
                          className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                        >
                          Cancel
                        </button>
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
