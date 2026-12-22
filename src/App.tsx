import React, { useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import { AuthGate } from './components/AuthGate';
import { PublicCampaignPage } from './components/PublicCampaignPage';
import { UserPortal } from './components/UserPortal';
import { DashboardView } from './components/views/DashboardView';
import { GeoIntelligenceView } from './components/views/GeoIntelligenceView';
import { AudienceView } from './components/views/AudienceView';
import { SegmentsView } from './components/views/SegmentsView';
import { CampaignsView } from './components/views/CampaignsView';
import { SimulatorView } from './components/views/SimulatorView';
import { AcquisitionView } from './components/views/AcquisitionView';
import { AnalyticsView } from './components/views/AnalyticsView';
import { TrustView } from './components/views/TrustView';
import { ReportsView } from './components/views/ReportsView';
import { AdminView } from './components/views/AdminView';
import { apiRequest, setAuthToken, setUnauthorizedHandler } from './utils/meridianApi';
import { WhitelabelProvider } from './utils/whitelabel';
import { OfflineIndicator } from './components/OfflineIndicator';
import type { NavSection, Organization, SafeAdminUser, SessionBundle } from './types/meridian';

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('argxi_audience_theme') ?? localStorage.getItem('meridian_theme');
      return saved === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('argxi_audience_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage failure
    }
  }, [darkMode]);

  const path = window.location.pathname;
  const publicCampaignMatch = path.match(/^\/c\/([^/]+)/);

  return (
    <WhitelabelProvider>
      {publicCampaignMatch ? (
        <PublicCampaignPage slug={decodeURIComponent(publicCampaignMatch[1])} />
      ) : /^\/admin(\/|$)/.test(path) ? (
        <ArgxiAudienceApp darkMode={darkMode} onToggleDark={() => setDarkMode((d) => !d)} />
      ) : (
        <UserPortal darkMode={darkMode} onToggleDark={() => setDarkMode((d) => !d)} />
      )}
      <OfflineIndicator />
    </WhitelabelProvider>
  );
}

interface ArgxiAudienceAppProps {
  darkMode: boolean;
  onToggleDark: () => void;
}

function ArgxiAudienceApp({ darkMode, onToggleDark }: ArgxiAudienceAppProps) {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [requiresBootstrap, setRequiresBootstrap] = useState(false);
  const [user, setUser] = useState<SafeAdminUser | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<string>('all');
  const [rangeDays, setRangeDays] = useState<number>(30);
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [notifications, setNotifications] = useState<any[]>([]);
  const [datasetLabel, setDatasetLabel] = useState('Demo Seed Dataset — Synthetic Cohort');
  const [prefillDraft, setPrefillDraft] = useState<{
    name: string;
    budgetUsd: number;
    durationDays: number;
    targetGeoIds: string[];
    payoutRail?: 'fiat' | 'crypto' | 'none';
    payoutCurrency?: string;
    payoutNetwork?: string;
  } | null>(null);
  const [geoSegmentPrefill, setGeoSegmentPrefill] = useState<{
    countryIds: string[];
    label: string;
  } | null>(null);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setAuthToken(null);
      setUser(null);
    });
    Promise.all([
      fetch('/api/auth/status').then((r) => r.json()),
      fetch('/api/health').then((r) => r.json()),
    ])
      .then(([status, health]) => {
        setRequiresBootstrap(Boolean(status.requiresBootstrap));
        if (health.datasetLabel) setDatasetLabel(health.datasetLabel);
      })
      .catch(() => {})
      .finally(() => setCheckingAuth(false));
  }, []);

  const handleAuthenticated = (bundle: SessionBundle) => {
    setAuthToken(bundle.token);
    setUser(bundle.user);
    setPermissions(bundle.permissions);
    setOrganizations(bundle.organizations);
    setSelectedOrgId(
      bundle.user.role === 'super_admin'
        ? 'all'
        : bundle.organizations[0]?.id || ''
    );
    setRequiresBootstrap(false);
    setActiveSection('dashboard');
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore logout network error
    }
    setAuthToken(null);
    setUser(null);
  };

  const markNotificationRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    await apiRequest(`/api/notifications/${id}/read`, { method: 'POST' }).catch(() => {});
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120] flex items-center justify-center text-sm text-slate-500">
        Loading Argxi Audience…
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGate
        requiresBootstrap={requiresBootstrap}
        darkMode={darkMode}
        onToggleDark={onToggleDark}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <AppShell
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      user={user}
      permissions={permissions}
      organizations={organizations}
      selectedOrgId={selectedOrgId}
      onOrgChange={setSelectedOrgId}
      rangeDays={rangeDays}
      onRangeDaysChange={setRangeDays}
      darkMode={darkMode}
      onToggleDark={onToggleDark}
      onLogout={handleLogout}
      notifications={notifications}
      onMarkNotificationRead={markNotificationRead}
      datasetLabel={datasetLabel}
    >
      {activeSection === 'dashboard' && (
        <DashboardView
          orgId={selectedOrgId}
          rangeDays={rangeDays}
          darkMode={darkMode}
          onNavigate={setActiveSection}
          onNotificationsLoaded={setNotifications}
        />
      )}
      {activeSection === 'geo' && (
        <GeoIntelligenceView
          orgId={selectedOrgId}
          rangeDays={rangeDays}
          darkMode={darkMode}
          onLaunchCampaignForTerritory={(geoIds, label) => {
            setPrefillDraft({
              name: `${label} Territory Campaign`,
              budgetUsd: 5000,
              durationDays: 30,
              targetGeoIds: geoIds,
            });
            setActiveSection('campaigns');
          }}
          onCreateSegmentForTerritory={(countryIds, label) => {
            setGeoSegmentPrefill({ countryIds, label });
            setActiveSection('segments');
          }}
        />
      )}
      {activeSection === 'audience' && (
        <AudienceView orgId={selectedOrgId} permissions={permissions} />
      )}
      {activeSection === 'segments' && (
        <SegmentsView
          orgId={selectedOrgId}
          permissions={permissions}
          prefillTerritory={geoSegmentPrefill}
          onClearPrefill={() => setGeoSegmentPrefill(null)}
        />
      )}
      {activeSection === 'campaigns' && (
        <CampaignsView
          orgId={selectedOrgId}
          permissions={permissions}
          prefillDraft={prefillDraft}
          onClearPrefill={() => setPrefillDraft(null)}
        />
      )}
      {activeSection === 'simulator' && (
        <SimulatorView
          orgId={selectedOrgId}
          darkMode={darkMode}
          onCreateDraftFromScenario={(draft) => {
            setPrefillDraft(draft);
            setActiveSection('campaigns');
          }}
        />
      )}
      {activeSection === 'acquisition' && (
        <AcquisitionView orgId={selectedOrgId} darkMode={darkMode} />
      )}
      {activeSection === 'analytics' && (
        <AnalyticsView orgId={selectedOrgId} rangeDays={rangeDays} darkMode={darkMode} />
      )}
      {activeSection === 'trust' && (
        <TrustView orgId={selectedOrgId} permissions={permissions} />
      )}
      {activeSection === 'reports' && (
        <ReportsView orgId={selectedOrgId} rangeDays={rangeDays} />
      )}
      {activeSection === 'admin' && (
        <AdminView orgId={selectedOrgId} permissions={permissions} />
      )}
    </AppShell>
  );
}
