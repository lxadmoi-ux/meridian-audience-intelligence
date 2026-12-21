import React, { useState } from 'react';
import {
  BarChart3,
  Bell,
  Building2,
  ChevronLeft,
  ChevronRight,
  FileText,
  FlaskConical,
  GitBranch,
  Globe2,
  LayoutDashboard,
  LogOut,
  Map,
  Megaphone,
  Menu,
  Moon,
  Search,
  Settings,
  ShieldAlert,
  Sun,
  Users,
  X,
} from 'lucide-react';
import type { NavSection, Organization, SafeAdminUser } from '../types/meridian';

interface AppShellProps {
  activeSection: NavSection;
  onSelectSection: (s: NavSection) => void;
  user: SafeAdminUser;
  permissions: string[];
  organizations: Organization[];
  selectedOrgId: string;
  onOrgChange: (orgId: string) => void;
  rangeDays: number;
  onRangeDaysChange: (d: number) => void;
  darkMode: boolean;
  onToggleDark: () => void;
  onLogout: () => void;
  notifications: { id: string; title: string; message: string; category: string; read: boolean; createdAt: string }[];
  onMarkNotificationRead: (id: string) => void;
  datasetLabel: string;
  children: React.ReactNode;
}

const NAV_GROUPS: {
  label: string;
  items: { key: NavSection; label: string; icon: React.ComponentType<{ className?: string }>; perm?: string }[];
}[] = [
  {
    label: 'Intelligence',
    items: [
      { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, perm: 'dashboard:read' },
      { key: 'geo', label: 'Geographic Map', icon: Map, perm: 'geo:read' },
      { key: 'analytics', label: 'Analytics & AI', icon: BarChart3, perm: 'analytics:read' },
    ],
  },
  {
    label: 'Audience',
    items: [
      { key: 'audience', label: 'Audience CDP', icon: Users, perm: 'audience:read' },
      { key: 'segments', label: 'Segments', icon: GitBranch, perm: 'segments:read' },
    ],
  },
  {
    label: 'Growth',
    items: [
      { key: 'campaigns', label: 'Campaigns', icon: Megaphone, perm: 'campaigns:read' },
      { key: 'simulator', label: 'Simulator', icon: FlaskConical, perm: 'campaigns:simulate' },
      { key: 'acquisition', label: 'Acquisition & Referrals', icon: Globe2, perm: 'acquisition:read' },
    ],
  },
  {
    label: 'Governance',
    items: [
      { key: 'trust', label: 'Fraud & Trust', icon: ShieldAlert, perm: 'trust:read' },
      { key: 'reports', label: 'Reports', icon: FileText, perm: 'reports:read' },
      { key: 'admin', label: 'Administration', icon: Settings, perm: 'admin:read' },
    ],
  },
];

export const AppShell: React.FC<AppShellProps> = ({
  activeSection,
  onSelectSection,
  user,
  permissions,
  organizations,
  selectedOrgId,
  onOrgChange,
  rangeDays,
  onRangeDaysChange,
  darkMode,
  onToggleDark,
  onLogout,
  notifications,
  onMarkNotificationRead,
  datasetLabel,
  children,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const unreadCount = notifications.filter((n) => !n.read).length;

  const visibleItems = NAV_GROUPS.flatMap((g) => g.items).filter(
    (item) => !item.perm || permissions.includes(item.perm)
  );
  const filteredQuickJump = visibleItems.filter((i) =>
    i.label.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const renderSidebarContent = (isMobile = false) => (
    <div className="h-full flex flex-col bg-white dark:bg-[#0F172A] border-r border-slate-200 dark:border-slate-800">
      <div className="h-14 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className="w-7 h-7 rounded-lg bg-[#2563EB] flex items-center justify-center text-white shrink-0">
            <Globe2 className="w-4 h-4" />
          </div>
          {(!collapsed || isMobile) && (
            <div className="truncate">
              <div className="text-sm font-semibold tracking-tight leading-none">Meridian</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Intelligence Suite</div>
            </div>
          )}
        </div>
        {isMobile ? (
          <button type="button" onClick={() => setMobileOpen(false)} className="p-1 text-slate-500">
            <X className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
        {NAV_GROUPS.map((group) => {
          const items = group.items.filter((item) => !item.perm || permissions.includes(item.perm));
          if (!items.length) return null;
          return (
            <div key={group.label}>
              {(!collapsed || isMobile) && (
                <div className="px-2.5 mb-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {group.label}
                </div>
              )}
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        onSelectSection(item.key);
                        setMobileOpen(false);
                      }}
                      title={collapsed && !isMobile ? item.label : undefined}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm transition-colors ${
                        active
                          ? 'bg-[#2563EB]/10 text-[#2563EB] dark:bg-blue-500/15 dark:text-blue-400 font-medium'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-200 dark:border-slate-800 shrink-0">
        {(!collapsed || isMobile) ? (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-medium truncate">{user.fullName}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate capitalize">
                {user.role.replace('_', ' ')}
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              title="Sign out"
              className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            className="w-full flex justify-center p-1.5 rounded-md text-slate-500 hover:text-red-600"
          >
            <LogOut className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC]">
      {/* Desktop Sidebar */}
      <aside className={`hidden lg:block shrink-0 transition-all duration-200 ${collapsed ? 'w-[68px]' : 'w-60'}`}>
        <div className="sticky top-0 h-screen">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileOpen(false)} />
          <div className="relative w-64 max-w-[85vw] h-full z-10">{renderSidebarContent(true)}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-14 bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <Building2 className="w-4 h-4 text-slate-400 hidden sm:block shrink-0" />
              <select
                value={selectedOrgId}
                onChange={(e) => onOrgChange(e.target.value)}
                aria-label="Organization scope"
                className="h-8 px-2.5 rounded-lg text-xs font-medium bg-slate-50 dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 max-w-[190px] sm:max-w-none"
              >
                {user.role === 'super_admin' && <option value="all">All Organizations (Global)</option>}
                {organizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              value={rangeDays}
              onChange={(e) => onRangeDaysChange(Number(e.target.value))}
              aria-label="Date range"
              className="h-8 px-2.5 rounded-lg text-xs bg-slate-50 dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 tabular-nums"
            >
              <option value={7}>Last 7d</option>
              <option value={30}>Last 30d</option>
              <option value={90}>Last 90d</option>
              <option value={180}>Last 180d</option>
            </select>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Quick navigation"
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hidden sm:flex items-center gap-1.5"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Jump</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="relative p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-600 text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg z-40 overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-xs font-semibold">Alerts & Notifications</span>
                    <button type="button" onClick={() => setNotifOpen(false)} className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">Close</button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-xs text-slate-500">No notifications.</div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => onMarkNotificationRead(n.id)}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${n.read ? 'opacity-65' : ''}`}
                        >
                          <div className="text-xs font-medium text-slate-900 dark:text-slate-100">{n.title}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{n.message}</div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onToggleDark}
              aria-label="Toggle color theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Explicit Dataset Provenance Notice */}
        <div className="px-4 lg:px-6 py-2 bg-amber-50/70 dark:bg-amber-950/20 border-b border-amber-200/70 dark:border-amber-900/40 text-xs text-amber-800 dark:text-amber-300 flex flex-wrap items-center justify-between gap-2">
          <span>
            {datasetLabel} · First-party platform metrics are strictly separated from external population reference estimates.
          </span>
          <span className="text-[11px] text-amber-700 dark:text-amber-400 font-mono">
            k-anonymity threshold active
          </span>
        </div>

        {/* Page Container */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Quick Jump Modal */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-24 bg-slate-900/50 p-4" onClick={() => setSearchOpen(false)}>
          <div className="w-full max-w-md bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center px-3 border-b border-slate-200 dark:border-slate-800">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                autoFocus
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Jump to workspace view…"
                className="w-full h-11 px-3 text-sm bg-transparent focus:outline-none"
              />
            </div>
            <div className="max-h-64 overflow-y-auto p-1.5">
              {filteredQuickJump.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      onSelectSection(item.key);
                      setSearchOpen(false);
                      setSearchQuery('');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Icon className="w-4 h-4 text-slate-400" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
