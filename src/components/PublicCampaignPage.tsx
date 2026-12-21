import React, { useEffect, useState } from 'react';
import { CheckCircle2, Globe2 } from 'lucide-react';
import { fmtNum, fmtUsd } from '../types/meridian';

interface PublicCampaignPageProps {
  slug: string;
}

export const PublicCampaignPage: React.FC<PublicCampaignPageProps> = ({ slug }) => {
  const [campaign, setCampaign] = useState<any | null>(null);
  const [cities, setCities] = useState<any[]>([]);
  const [interests, setInterests] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitResult, setSubmitResult] = useState<any | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const refCode = new URLSearchParams(window.location.search).get('ref') || '';

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '+234',
    cityId: 'city_lagos_ikeja',
    age: 24,
    interests: [] as string[],
    marketingConsent: false,
    guardianConsent: false,
    referralCode: refCode,
  });

  useEffect(() => {
    fetch(`/api/public/campaigns/${encodeURIComponent(slug)}`)
      .then(async (r) => {
        if (!r.ok) throw new Error('Campaign not found');
        return r.json();
      })
      .then((res) => {
        setCampaign(res.campaign);
        setCities(res.geoCities || []);
        setInterests(res.interests || []);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [slug]);

  const toggleInterest = (item: string) => {
    setForm((p) => ({
      ...p,
      interests: p.interests.includes(item) ? p.interests.filter((x) => x !== item) : [...p.interests, item],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/public/campaigns/${encodeURIComponent(slug)}/enter`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Entry rejected by eligibility rules.');
      setSubmitResult(json);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">Loading campaign…</div>;
  }

  if (!campaign) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center space-y-3">
        <h1 className="text-xl font-semibold">Campaign Unavailable</h1>
        <p className="text-sm text-slate-500">{error || 'This campaign link is not active.'}</p>
        <a href="/" className="text-sm text-[#2563EB] hover:underline">Return home</a>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC]">
      <header className="border-b border-slate-200 dark:border-slate-800 px-6 py-4 flex items-center justify-between bg-white dark:bg-[#0F172A]">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Globe2 className="w-4 h-4 text-[#2563EB]" />
          <span>{campaign.organizationName}</span>
        </div>
        <a href="/" className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">Platform Sign In</a>
      </header>

      <main className="max-w-3xl mx-auto p-6 py-10 space-y-8">
        <div className="space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#2563EB]">
            {campaign.category} · {campaign.status}
          </div>
          <h1 className="text-3xl font-semibold tracking-tight">{campaign.name}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{campaign.description}</p>
          <div className="text-xs text-slate-500 tabular-nums">
            {fmtNum(campaign.entryCount)} entries recorded · Eligibility ages {campaign.eligibility.minAge}–{campaign.eligibility.maxAge}
          </div>
        </div>

        {campaign.rewards?.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {campaign.rewards.map((r: any) => (
              <div key={r.id} className="p-4 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-xs">
                <div className="text-slate-500">{r.tier}</div>
                <div className="font-semibold text-sm mt-0.5">{r.title}</div>
                <div className="text-[#2563EB] dark:text-blue-400 mt-1 tabular-nums">{r.quantity}× · {fmtUsd(r.unitValueUsd)} value</div>
              </div>
            ))}
          </div>
        )}

        {submitResult ? (
          <div className="p-8 rounded-xl bg-white dark:bg-[#111827] border border-emerald-200 dark:border-emerald-900 space-y-4">
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-semibold">
              <CheckCircle2 className="w-5 h-5" />
              <span>Entry Confirmed ({submitResult.status})</span>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Your entry reference ID is <code className="font-mono font-semibold">{submitResult.entryId}</code>.
            </p>
            {submitResult.referralCode && (
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 space-y-1 text-xs">
                <div className="font-semibold">Share your personal referral link</div>
                <code className="block font-mono text-[#2563EB] dark:text-blue-400 select-all">
                  {window.location.origin}{submitResult.shareUrl}
                </code>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
            <h2 className="text-base font-semibold">Enter Campaign</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input required placeholder="First name" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" />
              <input required placeholder="Last name" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input required type="email" placeholder="Email address" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" />
              <input required placeholder="Phone number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select value={form.cityId} onChange={(e) => setForm({ ...form, cityId: e.target.value })} className="sm:col-span-2 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1120]">
                {cities.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
              <input required type="number" min={13} max={100} value={form.age} onChange={(e) => setForm({ ...form, age: Number(e.target.value) })} placeholder="Age" className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" />
            </div>

            <div className="space-y-1.5">
              <span className="font-medium text-slate-600 dark:text-slate-300">Interests (optional)</span>
              <div className="flex flex-wrap gap-1.5">
                {interests.slice(0, 8).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleInterest(item)}
                    className={`px-2.5 py-1 rounded-md border transition-colors ${
                      form.interests.includes(item)
                        ? 'bg-[#2563EB] border-[#2563EB] text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            {form.referralCode && (
              <div className="text-slate-500">Referral code applied: <code className="font-mono font-medium">{form.referralCode}</code></div>
            )}

            <label className="flex items-start gap-2 pt-2">
              <input type="checkbox" checked={form.marketingConsent} onChange={(e) => setForm({ ...form, marketingConsent: e.target.checked })} className="mt-0.5 accent-[#2563EB]" />
              <span className="text-slate-600 dark:text-slate-400">I explicitly opt in to receive campaign updates and marketing communications (you can withdraw consent at any time).</span>
            </label>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400">{error}</div>
            )}

            <button type="submit" disabled={submitting} className="w-full h-10 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium disabled:opacity-50">
              {submitting ? 'Validating Eligibility…' : 'Submit Entry'}
            </button>
          </form>
        )}
      </main>
    </div>
  );
};
