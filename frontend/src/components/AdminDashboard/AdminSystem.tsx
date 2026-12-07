// components/admin-dashboard/AdminSystem.tsx
//
// Covers "analytics", "system", and "health". Grouped together since
// they're all operational/monitoring screens rather than client-facing
// workflow, and all three are comparatively short once separated out.

'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import type { ComponentType } from 'react';
import { Settings2, Bell, Wrench, CreditCard, ArrowRight, ShieldCheck, FileClock, ChevronLeft } from 'lucide-react';
import type { AnalyticsData, EnforcementSettings, SiteVitals, Subscription } from './AdminDashboard_types';
import AdminNotifications from './AdminNotifications';
import AdminAnalytics from './AdminAnalytics';
import AdminAnalyticsHub from './AdminAnalyticsHub';
import AdminWebsiteTraffic from './AdminWebsiteTraffic';

const AdminSystemHealth = dynamic(() => import('../dashboard/AdminSystemHealth'), { ssr: false });
const PerformanceAudit = dynamic(() => import('../dashboard/PerformanceAudit'), { ssr: false });

type SystemPage = 'settings' | 'notifications' | 'maintenance' | 'payments';

const systemPages: Array<{
  id: SystemPage;
  label: string;
  icon: ComponentType<{ className?: string }>;
  accent: string;
}> = [
  {
  id: 'settings',
  label: 'Settings',
  icon: Settings2,
  accent: 'text-ai-blue',
  },
  {
  id: 'notifications',
  label: 'Notifications',
  icon: Bell,
  accent: 'text-tech-purple',
  },
  {
  id: 'maintenance',
  label: 'Maintenance',
  icon: Wrench,
  accent: 'text-expert-green',
  },
  {
  id: 'payments',
  label: 'Payments',
  icon: CreditCard,
  accent: 'text-amber-300',
  },
];

interface AdminSystemProps {
  view: 'analytics' | 'system' | 'health';
  analytics: AnalyticsData;
  analyticsPeriod: string;
  setAnalyticsPeriod: (period: string) => void;
  analyticsLoading: boolean;
  analyticsError: string | null;
  onAnalyticsRefresh: (period: string) => void;
  onNavigate: (tab: string) => void;
  enforcementSettings: EnforcementSettings | null;
  setEnforcementSettings: (updater: (prev: EnforcementSettings | null) => EnforcementSettings | null) => void;
  submitting: boolean;
  onUpdateEnforcementSettings: (e: React.FormEvent) => void;
  isSystemWorking: boolean;
  onRunSuspensionCheck: () => void;
  onRunDNSVerification: () => void;
  subscriptions: Subscription[];
  selectedSiteForVitals: string | null;
  setSelectedSiteForVitals: (id: string | null) => void;
  siteVitals: SiteVitals | null;
  setSiteVitals: (v: SiteVitals | null) => void;
  loadingVitals: boolean;
  setLoadingVitals: (v: boolean) => void;
  fetchSiteVitals: (id: string) => Promise<SiteVitals | null>;
}

export default function AdminSystem({
  view, analytics, analyticsPeriod, setAnalyticsPeriod, analyticsLoading, analyticsError, onAnalyticsRefresh, onNavigate, enforcementSettings, setEnforcementSettings, submitting, onUpdateEnforcementSettings,
  isSystemWorking, onRunSuspensionCheck, onRunDNSVerification,
  subscriptions, selectedSiteForVitals, setSelectedSiteForVitals, siteVitals, setSiteVitals, loadingVitals, setLoadingVitals, fetchSiteVitals,
}: AdminSystemProps) {
  const [systemPage, setSystemPage] = useState<SystemPage | null>(null);
  const [analyticsDestination, setAnalyticsDestination] = useState<'home' | 'business' | 'traffic'>('home');
  if (view === 'analytics') {
    if (analyticsDestination === 'traffic') return <AdminWebsiteTraffic onBack={() => setAnalyticsDestination('home')} />;
    if (analyticsDestination === 'business') return <div className="space-y-4">
      <button type="button" onClick={() => setAnalyticsDestination('home')} className="inline-flex items-center gap-2 text-sm text-white/55 transition hover:text-white"><ChevronLeft className="h-4 w-4" />All analytics</button>
      <AdminAnalytics analytics={analytics} period={analyticsPeriod} loading={analyticsLoading} error={analyticsError} onPeriodChange={setAnalyticsPeriod} onRefresh={() => onAnalyticsRefresh(analyticsPeriod)} onNavigate={onNavigate} />
    </div>;
    return <AdminAnalyticsHub onSelect={setAnalyticsDestination} />;
  }

  if (view === 'health') {
  return (
  <div className="space-y-12 animate-fade-in">
  <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
  <div className="flex flex-col">
  <span className="text-[8px] font-semibold text-ai-blue mb-1">System Audit</span>
  <h2 className="text-xl font-bold flex items-center gap-3 "><span className="w-1.5 h-8 bg-ai-blue rounded-full"></span>System & Site Vitals</h2>
  </div>
  <div className="flex items-center gap-4 bg-white/[0.02] border border-white/5 p-2 rounded-2xl">
  <span className="text-[8px] font-semibold text-medium-gray ml-4">Monitor Site:</span>
  <select className="bg-black/40 border border-white/10 rounded-xl px-4 py-2 text-[10px] font-semibold focus:outline-none focus:border-ai-blue min-w-[200px]" value={selectedSiteForVitals || ''} onChange={async (e) => {
  const id = e.target.value;
  setSelectedSiteForVitals(id);
  if (id) { setLoadingVitals(true); const vitals = await fetchSiteVitals(id); setSiteVitals(vitals); setLoadingVitals(false); }
  else setSiteVitals(null);
  }}>
  <option value="">-- SYSTEM GLOBAL --</option>
  {subscriptions.map(sub => <option key={sub.id} value={sub.id}>{sub.siteName || sub.customName || sub.id.slice(0, 8)} ({sub.tier})</option>)}
  </select>
  </div>
  </div>

  {selectedSiteForVitals && siteVitals ? (
  <PerformanceAudit
  data={{ metrics: { score: siteVitals.performance, vitals: { fcp: siteVitals.coreWebVitals?.fcp || siteVitals.coreWebVitals?.lcp, inp: siteVitals.coreWebVitals?.inp, cls: siteVitals.coreWebVitals?.cls, lcp: siteVitals.coreWebVitals?.lcp } } }}
  isRefreshing={loadingVitals}
  onRefresh={async () => { if (selectedSiteForVitals) { setLoadingVitals(true); const vitals = await fetchSiteVitals(selectedSiteForVitals); setSiteVitals(vitals); setLoadingVitals(false); } }}
  />
  ) : <AdminSystemHealth />}
  </div>
  );
  }

  if (view === 'system') {
  const currentPage = systemPages.find(page => page.id === systemPage) || null;

  if (!systemPage || !currentPage) {
  return (
  <div className="space-y-4 animate-fade-in">
  <div className="flex items-center gap-3">
  <span className="text-ai-blue">
  <Settings2 className="h-5 w-5" />
  </span>
  <span className="text-[8px] font-semibold text-white/60">System</span>
  </div>

  <div className="flex flex-col gap-4 w-full">
  {systemPages.map((page) => {
  const Icon = page.icon;
  return (
  <button
  key={page.id}
  type="button"
  onClick={() => setSystemPage(page.id)}
  className="flex w-full items-center justify-between gap-3 border-b border-white/10 py-4 text-left text-white/70 transition-all hover:text-white"
  >
  <div className="flex items-center gap-3">
  <span className={page.accent}>
  <Icon className="h-4 w-4" />
  </span>
  <span className="text-[11px] font-semibold text-white">{page.label}</span>
  </div>
  <ArrowRight className="h-3.5 w-3.5 text-white/25 transition-transform" />
  </button>
  );
  })}
  </div>
  </div>
  );
  }

  return (
  <div className="animate-fade-in">
  {systemPage === 'settings' ? (
  <SystemPageShell title="Settings" icon={currentPage.icon} onBack={() => setSystemPage(null)}>
  {enforcementSettings ? (
  <form onSubmit={onUpdateEnforcementSettings} className="space-y-6 max-w-xl">
  <div className="space-y-2">
  <label className="text-[8px] font-semibold text-medium-gray ">Grace Period (Days)</label>
  <input type="number" value={enforcementSettings.gracePeriodDays || 0} onChange={(e) => setEnforcementSettings(prev => prev ? { ...prev, gracePeriodDays: parseInt(e.target.value) } : prev)} className="w-full bg-white/[0.02] border border-white/10 rounded-xl px-4 py-3 text-xs font-semibold focus:outline-none focus:border-ai-blue transition-colors" />
  </div>
  <div className="space-y-2">
  <label className="text-[8px] font-semibold text-medium-gray ">Overlay Threshold (%)</label>
  <input type="number" value={enforcementSettings.overlayThreshold || 0} onChange={(e) => setEnforcementSettings(prev => prev ? { ...prev, overlayThreshold: parseInt(e.target.value) } : prev)} className="w-full bg-white/[0.02] border border-white/10 rounded-xl px-4 py-3 text-xs font-semibold focus:outline-none focus:border-ai-blue transition-colors" />
  </div>
  <div className="flex items-center gap-4 py-2">
  <input type="checkbox" id="enforceOverlays" checked={enforcementSettings.enforceOverlays || false} onChange={(e) => setEnforcementSettings(prev => prev ? { ...prev, enforceOverlays: e.target.checked } : prev)} className="w-4 h-4 rounded border-white/10 bg-white/[0.02] text-ai-blue focus:ring-ai-blue" />
  <label htmlFor="enforceOverlays" className="text-[10px] font-semibold cursor-pointer">Enable Global Enforcement</label>
  </div>
  <button type="submit" disabled={submitting} className="w-full py-4 bg-ai-blue text-white font-semibold text-[10px] rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50">{submitting ? 'Saving...' : 'Save configuration'}</button>
  </form>
  ) : <div className="py-12 text-center"><p className="text-[9px] font-semibold text-medium-gray ">Loading settings...</p></div>}
  </SystemPageShell>
  ) : null}

  {systemPage === 'notifications' ? (
  <SystemPageShell title="Notifications" icon={currentPage.icon} onBack={() => setSystemPage(null)}>
  <AdminNotifications />
  </SystemPageShell>
  ) : null}

  {systemPage === 'maintenance' ? (
  <SystemPageShell title="Maintenance" icon={currentPage.icon} onBack={() => setSystemPage(null)}>
  <div className="space-y-4 max-w-2xl">
  <div className="p-6 bg-white/[0.02] border border-white/5 rounded-2xl flex items-center justify-between">
  <div className="flex items-start gap-3">
  <span className="text-expert-green">
  <ShieldCheck className="h-4 w-4" />
  </span>
  <div>
  <p className="font-semibold text-[11px] mb-1">Suspension Watchdog</p>
  <p className="text-[8px] text-medium-gray font-bold opacity-70">Check for overdue subscriptions and apply suspensions.</p>
  </div>
  </div>
  <button onClick={onRunSuspensionCheck} disabled={isSystemWorking} className="px-4 py-2 bg-white/5 border border-white/10 rounded-lg text-[8px] font-semibold hover:bg-red-500/20 hover:border-red-500/30 hover:text-red-500 transition-all disabled:opacity-50">EXECUTE</button>
  </div>
  <div className="p-6 bg-white/[0.02] border border-white/5 rounded-2xl flex items-center justify-between">
  <div className="flex items-start gap-3">
  <span className="text-ai-blue">
  <FileClock className="h-4 w-4" />
  </span>
  <div>
  <p className="font-semibold text-[11px] mb-1">DNS Verify Worker</p>
  <p className="text-[8px] text-medium-gray font-bold opacity-70">Validate custom domain records across global DNS.</p>
  </div>
  </div>
  <button onClick={onRunDNSVerification} disabled={isSystemWorking} className="px-4 py-2 bg-white/5 border border-white/10 rounded-lg text-[8px] font-semibold hover:bg-expert-green/20 hover:border-expert-green/30 hover:text-expert-green transition-all disabled:opacity-50">EXECUTE</button>
  </div>
  </div>
  </SystemPageShell>
  ) : null}

  {systemPage === 'payments' ? (
  <SystemPageShell title="Payments" icon={currentPage.icon} onBack={() => setSystemPage(null)}>
  {enforcementSettings ? (
  <div className="space-y-6 max-w-xl">
  <div className="space-y-2">
  <p className="text-[8px] font-semibold text-medium-gray ">Grace Period (Days)</p>
  <p className="text-lg font-semibold ">{enforcementSettings.gracePeriodDays || 0}</p>
  </div>
  <div className="space-y-2">
  <p className="text-[8px] font-semibold text-medium-gray ">Overlay Threshold (%)</p>
  <p className="text-lg font-semibold ">{enforcementSettings.overlayThreshold || 0}</p>
  </div>
  <div className="space-y-2">
  <p className="text-[8px] font-semibold text-medium-gray ">Global Enforcement</p>
  <p className="text-sm font-semibold ">{enforcementSettings.enforceOverlays ? 'Enabled' : 'Disabled'}</p>
  </div>
  </div>
  ) : (
  <div className="py-12 text-center">
  <p className="text-[9px] font-semibold text-medium-gray ">Loading billing controls...</p>
  </div>
  )}
  </SystemPageShell>
  ) : null}
  </div>
  );
  }

  return null;
}

function SystemPageShell({
  title,
  icon: Icon,
  onBack,
  children,
}: {
  title: string;
  icon: ComponentType<{ className?: string }>;
  onBack: () => void;
  children: React.ReactNode;
}) {
  return (
  <div className="space-y-8">
  <div className="flex items-center gap-3">
  <button
  type="button"
  onClick={onBack}
  className="inline-flex items-center justify-center text-white/60 transition hover:text-white"
  aria-label="Back"
  >
  <ChevronLeft className="h-4 w-4" />
  </button>
  <div className="flex items-center gap-3">
  <span className="text-ai-blue">
  <Icon className="h-5 w-5" />
  </span>
  <h3 className="text-sm font-semibold ">{title}</h3>
  </div>
  </div>
  {children}
  </div>
  );
}
