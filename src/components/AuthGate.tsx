import React, { useState } from 'react';
import { Globe2, Moon, Sun } from 'lucide-react';
import { apiRequest } from '../utils/meridianApi';
import { useWhitelabel } from '../utils/whitelabel';
import type { SessionBundle } from '../types/meridian';

interface AuthGateProps {
  requiresBootstrap: boolean;
  darkMode: boolean;
  onToggleDark: () => void;
  onAuthenticated: (bundle: SessionBundle) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  requiresBootstrap,
  darkMode,
  onToggleDark,
  onAuthenticated,
}) => {
  const { branding } = useWhitelabel();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint = requiresBootstrap ? '/api/auth/bootstrap' : '/api/auth/login';
      const payload = requiresBootstrap ? { fullName, email, password } : { email, password };
      const bundle = await apiRequest<SessionBundle>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      onAuthenticated(bundle);
    } catch (err) {
      setError((err as Error).message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC] flex flex-col">
      <header className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          {branding.logoUrl ? (
            <img
              src={branding.logoUrl}
              alt={branding.brandName}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-lg object-contain"
            />
          ) : (
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center text-white"
              style={{ backgroundColor: branding.primaryColor }}
            >
              <Globe2 className="w-4 h-4" />
            </div>
          )}
          <div>
            <span className="font-semibold tracking-tight text-sm block leading-none">{branding.brandName}</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">Intelligence Platform</span>
          </div>
        </div>
        <button
          type="button"
          onClick={onToggleDark}
          aria-label="Toggle color theme"
          className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-4xl grid md:grid-cols-12 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#111827]">
          {/* Brand overview pane */}
          <div className="md:col-span-5 p-8 bg-slate-50 dark:bg-[#0F172A] border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-[#2563EB] dark:text-blue-400 mb-3">
                Enterprise Command Platform
              </p>
              <h1 className="text-2xl font-semibold tracking-tight leading-snug mb-4">
                Understand where your audience is, and grow where it matters most.
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Unifies global geospatial analytics, audience segmentation, acquisition funnels, campaign orchestration, fraud review, and privacy governance in one workspace.
              </p>
            </div>
          </div>

          {/* Auth form pane */}
          <div className="md:col-span-7 p-8 flex flex-col justify-center">
            <h2 className="text-xl font-semibold tracking-tight mb-1">
              {requiresBootstrap ? 'Claim Super Admin Account' : `Sign in to ${branding.brandName}`}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
              {requiresBootstrap
                ? 'Create the initial administrator account to access the workspace.'
                : 'Enter your administrator credentials to access your organization workspace.'}
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              {requiresBootstrap && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ada Lovelace"
                    className="w-full h-10 px-3 rounded-lg text-sm bg-white dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Work Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@company.com"
                  className="w-full h-10 px-3 rounded-lg text-sm bg-white dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  minLength={requiresBootstrap ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={requiresBootstrap ? 'Minimum 8 characters' : 'Enter password'}
                  className="w-full h-10 px-3 rounded-lg text-sm bg-white dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
                />
              </div>

              {error && (
                <div className="text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-3 py-2">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full h-10 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium transition-colors disabled:opacity-60"
              >
                {loading
                  ? 'Authenticating…'
                  : requiresBootstrap
                    ? 'Create Super Admin & Enter'
                    : 'Sign In'}
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
};
