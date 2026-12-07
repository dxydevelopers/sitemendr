// components/admin-dashboard/AdminDashboard.tsx
//
// Shell only: sidebar navigation, header, and tab switching.
// All data/logic lives in useAdminDashboard(). All heavy screens live
// in their own files or are the existing shared components from
// components/dashboard/.

'use client';

import dynamic from 'next/dynamic';
import Image from 'next/image';
import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import {
  PanelLeftClose, PanelLeftOpen, ChevronLeft, X,
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { useAdminDashboard } from './useAdminDashboard';
import { adminTabs, adminTabGroups } from './utils';
import type { AdminDashboardProps, SiteVitals } from './AdminDashboard_types';
import AdminOverview from './AdminOverview';
import AdminBuildPipeline from './AdminBuildPipeline';
import AdminClients from './AdminClients';
import AdminBilling from './AdminBilling';
import AdminTransactions from './AdminTransactions';
import AdminContent from './AdminContent';
import AdminSystem from './AdminSystem';
import AdminAddonFulfillment from './AdminAddonFulfillment';
import AdminPerformanceRequests from './AdminPerformanceRequests';
import AdminRepairRequests from './AdminRepairRequests';
import AdminResources from './AdminResources';
import { DrillList } from '@/components/ui/DrillShell';

const AssessmentModal = dynamic(() => import('../AssessmentModal'), { ssr: false });
const LiveSupportManager = dynamic(() => import('../dashboard/LiveSupportManager'), { ssr: false });
const MilestoneManager = dynamic(() => import('../dashboard/MilestoneManager'), { ssr: false });
const CommentManager = dynamic(() => import('../dashboard/CommentManager'), { ssr: false });

export default function AdminDashboard({ onLogout, initialTab }: AdminDashboardProps) {
  const dashboard = useAdminDashboard(initialTab);
  const handleAnalyticsPeriodChange = useCallback((period: string) => {
    void dashboard.fetchData(false, period);
  }, [dashboard.fetchData]);
  const [openBuildCreatorFromOverview, setOpenBuildCreatorFromOverview] = useState(false);
  const {
  activeTab, setActiveTab, openAdminTab, isSidebarOpen, setIsSidebarOpen, isSidebarExpanded, setIsSidebarExpanded,
  stats, leads, users, subscriptions, assessments, projectRequests, reviewProjects, attentionQueueUnavailable, media, analytics, analyticsPeriod, setAnalyticsPeriod, analyticsLoading, analyticsError, loading, submitting,
  searchTerm, setSearchTerm, filterStatus, setFilterStatus,
  selectedSubscriptionForEditor, setSelectedSubscriptionForEditor,
  selectedSiteForVitals, setSelectedSiteForVitals, siteVitals, setSiteVitals, loadingVitals, setLoadingVitals,
  enforcementSettings, setEnforcementSettings, isSystemWorking,
  handleRunSuspensionCheck, handleRunDNSVerification, handleUpdateEnforcementSettings,
  handleUpdateLeadStatus, handleDeleteLead, handleToggleUserBan, handleUpdateUserRole, handleDeleteUser,
  handleUploadMedia, handleDeleteMedia, handleDeploySite, handleUpdateReview, handleCompleteReview,
  handleTriggerAIGeneration, handleViewAssessment, handleDeleteAssessment,
  handleSuspendSubscription, handleDeleteSubscription,
  selectedAssessment, isAssessmentModalOpen, setIsAssessmentModalOpen,
  handleLogout,
  } = dashboard;

  const currentTab = adminTabs.find(t => t.id === activeTab);
  const activeArea = adminTabGroups.find(group => group.id === activeTab && group.tabs.length > 1) || null;
  const currentGroup = adminTabGroups.find(group => group.tabs.includes(activeTab))
    || adminTabGroups.find(group => group.id === activeTab)
    || adminTabGroups[0];
  const displayedGroup = activeArea;

  const handleCreateBuildFromOverview = () => {
    setOpenBuildCreatorFromOverview(true);
    openAdminTab('project-requests');
  };

  useEffect(() => {
    const syncRoute = () => {
      const routeTab = window.location.pathname.split('/').filter(Boolean)[1] || 'dashboard';
      const nextTab = routeTab === 'bookings' ? 'dashboard' : routeTab;
      setActiveTab(nextTab);
    };
    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, [setActiveTab]);

  const openAdminArea = (groupId: string) => {
  const group = adminTabGroups.find(item => item.id === groupId);
  if (!group) return;
  if (group.id === 'overview' || group.tabs.length === 1) openAdminTab(group.tabs[0]);
  else openAdminTab(group.id);
  setIsSidebarOpen(false);
  };

  const areaDescriptions: Record<string, string> = {
  'project-requests': 'Review requests, prepare scope and manage active builds.',
  'performance-requests': 'Triage site performance reports and follow client decisions.',
  'repair-requests': 'Diagnose and coordinate website repair work.',
  review: 'Review submitted sites and record approvals.',
  milestones: 'Track delivery milestones across client work.',
  health: 'Monitor site health, maintenance and enforcement.',
  users: 'View client accounts and manage access.',
  leads: 'Follow prospective clients and update their status.',
  assessments: 'Review submitted project assessments.',
  'live-support': 'Respond to visitors and clients who need help right now.',
  comments: 'Moderate comments submitted on published blog posts.',
  resources: 'Publish and maintain guides shared in client workspaces.',
  subscriptions: 'Review billing plans and client agreements.',
  'addon-fulfillment': 'Track add-on setup work.',
  transactions: 'Review payment activity and transaction records.',
  analytics: 'Review business performance and trends.',
  media: 'Organize images and other uploaded media.',
  blog: 'Write and manage published articles.',
  portfolio: 'Manage published project examples.',
  };

  const fetchSiteVitals = async (id: string): Promise<SiteVitals | null> => {
  try {
  const res = await apiClient.getSiteVitals(id);
  return res.success ? res.vitals : null;
  } catch (err) {
  console.error('Failed to fetch vitals:', err);
  return null;
  }
  };

  const toggleSidebar = () => {
    if (window.matchMedia('(min-width: 768px)').matches) {
      setIsSidebarExpanded(value => !value);
      return;
    }
    setIsSidebarOpen(value => !value);
  };

  return (
  <div className="flex h-screen bg-[#0A0C10] text-white selection:bg-ai-blue/30 overflow-hidden font-sans relative">
  {isSidebarOpen && <button type="button" aria-label="Close navigation" onClick={() => setIsSidebarOpen(false)} className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm md:hidden" />}

  <aside className={`fixed inset-y-0 left-0 z-[110] flex w-[min(18rem,88vw)] transform flex-col border-r border-white/10 bg-[#0A0C10]/96 backdrop-blur-2xl transition-[width,transform] duration-300 md:relative md:z-20 md:translate-x-0 md:bg-[#0A0C10] ${isSidebarExpanded ? 'md:w-80' : 'md:w-20'} ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`}>
  <div className={`flex min-h-16 items-center gap-3 border-b border-white/10 px-3 py-3 ${isSidebarExpanded ? 'justify-between' : 'md:justify-center'}`}>
  <div className={`flex min-w-0 items-center gap-3 px-2 ${isSidebarExpanded ? '' : 'md:hidden'}`}>
  <Image src="/brand/icon-512.png" alt="Sitemendr" width={36} height={36} className="h-9 w-9 shrink-0 object-contain" />
  <div className="min-w-0"><p className="truncate text-sm font-semibold text-white">Sitemendr</p><p className="truncate text-[10px] font-medium text-white/42">Admin workspace</p></div>
  </div>
  <button type="button" onClick={toggleSidebar} className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-white/55 transition hover:bg-white/[0.06] hover:text-white" aria-label={isSidebarExpanded ? 'Collapse sidebar' : 'Close navigation'}>
  <span className="md:hidden"><X className="h-5 w-5" /></span>
  <span className="hidden md:block">{isSidebarExpanded ? <PanelLeftClose className="h-5 w-5" /> : <PanelLeftOpen className="h-5 w-5" />}</span>
  </button>
  </div>
  <nav aria-label="Admin workspace" className="flex-1 overflow-y-auto px-3 py-4">
  <div className="space-y-2">
  {adminTabGroups.map(group => {
  const selectedGroup = activeArea?.id === group.id || currentGroup.id === group.id;
  return (
  <button key={group.id} type="button" onClick={() => openAdminArea(group.id)} className={`group/nav flex min-h-12 w-full items-center gap-3 px-3 py-2.5 text-left transition ${isSidebarExpanded ? '' : 'md:justify-center'} ${selectedGroup ? 'bg-white/[0.065] text-white' : 'text-white/52 hover:bg-white/[0.045] hover:text-white'}`} aria-label={group.label} title={isSidebarExpanded ? undefined : group.label}>
  <span className={`grid h-8 w-8 shrink-0 place-items-center ${selectedGroup ? group.accent : 'text-white/38 group-hover/nav:text-white/72'}`}>{group.icon}</span>
  <span className={`min-w-0 flex-1 ${isSidebarExpanded ? '' : 'md:hidden'}`}><span className="block truncate text-[13px] font-semibold">{group.label}</span></span>
  </button>
  );
  })}
  </div>
  </nav>

  <div className="border-t border-white/10 p-4">
  <button type="button" onClick={() => handleLogout(onLogout)} title={!isSidebarExpanded ? 'Sign out' : undefined} className={`flex min-h-11 w-full items-center gap-3 px-3 py-2.5 text-left text-sm font-semibold text-white/46 transition hover:bg-red-500/10 hover:text-red-300 ${isSidebarExpanded ? 'justify-between' : 'md:justify-center'}`}>
  <span className={isSidebarExpanded ? '' : 'md:hidden'}>Sign out</span>{isSidebarExpanded && <span className="text-red-300">Exit</span>}
  </button>
  </div>
  </aside>

  <div className="relative z-10 flex min-w-0 flex-1 flex-col overflow-hidden">
  <header className="flex min-h-16 items-center gap-2 border-b border-white/10 bg-[#0A0C10]/95 px-3 py-3 sm:gap-3 sm:px-4 lg:px-6">
  <div className="flex shrink-0 items-center gap-1.5 md:hidden">
  <Image src="/brand/icon-512.png" alt="Sitemendr" width={30} height={30} className="h-[30px] w-[30px] object-contain" />
  <button type="button" onClick={() => setIsSidebarOpen(true)} className="grid h-9 w-9 place-items-center rounded-lg text-white/65 transition hover:bg-white/[0.06] hover:text-white" aria-label="Open navigation" aria-expanded={isSidebarOpen}><PanelLeftOpen className="h-5 w-5" /></button>
  </div>
  {displayedGroup && <button type="button" onClick={() => openAdminTab('dashboard')} className="inline-flex h-9 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-medium text-white/55 transition hover:bg-white/[0.05] hover:text-white" aria-label="Back to Overview"><ChevronLeft className="h-4 w-4" /><span>Overview</span></button>}
  {!displayedGroup && activeTab !== 'dashboard' && currentGroup.tabs.length > 1 && <button type="button" onClick={() => openAdminTab(currentGroup.id)} className="inline-flex h-9 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-medium text-white/55 transition hover:bg-white/[0.05] hover:text-white" aria-label={`Back to ${currentGroup.label}`}><ChevronLeft className="h-4 w-4" /><span>{currentGroup.label}</span></button>}
  <p className="min-w-0 flex-1 truncate text-sm font-semibold text-white">{displayedGroup?.label || (activeTab === 'dashboard' ? 'Overview' : currentTab?.name || 'Admin workspace')}</p>
  </header>

  <main className={`relative flex-1 overflow-y-auto ${activeTab === 'project-requests' ? 'p-0' : 'p-4 sm:p-6 lg:p-7'}`}>
  {displayedGroup && (
  <section className="mx-auto w-full max-w-4xl animate-fade-in">
  <div className="mb-7 border-b border-white/[0.08] pb-6 sm:mb-8 sm:pb-7">
  <div className="flex items-center gap-2 text-xs font-medium text-white/42">
  <span className={displayedGroup.accent}>{displayedGroup.icon}</span>
  <span>Admin workspace</span>
  <span aria-hidden="true" className="text-white/22">/</span>
  <span className="text-white/65">{displayedGroup.label}</span>
  </div>
  <h1 className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-4xl">{displayedGroup.label}</h1>
  <p className="mt-2 max-w-2xl text-sm leading-6 text-white/52">{displayedGroup.id === 'communication' ? 'Choose the channel that matches the client’s need and keep the response in the right place.' : displayedGroup.id === 'content' ? 'Manage published content, media, comments, and resources for client workspaces.' : 'Manage this area of the admin workspace.'}</p>
  </div>
  <DrillList
  items={displayedGroup.tabs.map(tabId => {
  const tab = adminTabs.find(item => item.id === tabId);
  if (!tab) return null;
  const meta = areaDescriptions[tab.id];
  return { id: tab.id, icon: tab.icon, label: tab.name, ...(meta ? { meta } : {}) };
  }).filter((item): item is NonNullable<typeof item> => item !== null)}
  onSelect={openAdminTab}
  />
  </section>
  )}

  {activeTab === 'dashboard' && <AdminOverview stats={stats} projectRequests={projectRequests} reviewProjects={reviewProjects} attentionQueueUnavailable={attentionQueueUnavailable} loading={loading} onOpenTab={openAdminTab} onCreateBuild={handleCreateBuildFromOverview} />}

  {activeTab === 'project-requests' && <AdminBuildPipeline dashboard={dashboard} openCreateProject={openBuildCreatorFromOverview} onCreateProjectOpenHandled={() => setOpenBuildCreatorFromOverview(false)} />}
  {activeTab === 'performance-requests' && <AdminPerformanceRequests />}
  {activeTab === 'repair-requests' && <AdminRepairRequests />}

  {(activeTab === 'leads' || activeTab === 'users' || activeTab === 'assessments') && (
  <AdminClients
  view={activeTab} leads={leads} users={users} assessments={assessments}
  searchTerm={searchTerm} setSearchTerm={setSearchTerm} filterStatus={filterStatus} setFilterStatus={setFilterStatus}
  onUpdateLeadStatus={handleUpdateLeadStatus} onDeleteLead={handleDeleteLead}
  onToggleUserBan={handleToggleUserBan} onUpdateUserRole={handleUpdateUserRole} onDeleteUser={handleDeleteUser}
  onViewAssessment={handleViewAssessment} onDeleteAssessment={handleDeleteAssessment}
  loading={loading} onStartBuild={handleCreateBuildFromOverview}
  onOpenSite={(siteId) => dashboard.router.push(`/admin/subscriptions/${siteId}`)}
  onOpenBuild={(projectId) => { openAdminTab('project-requests'); dashboard.setSelectedProjectRequestId(projectId); dashboard.setActiveAdminBuildChapter(null); }}
  />
  )}

  {(activeTab === 'subscriptions' || activeTab === 'review') && (
  <AdminBilling
  view={activeTab} subscriptions={subscriptions} reviewProjects={reviewProjects}
  sidebarExpanded={isSidebarExpanded}
  searchTerm={searchTerm} setSearchTerm={setSearchTerm} filterStatus={filterStatus} setFilterStatus={setFilterStatus}
  selectedSubscriptionForEditor={selectedSubscriptionForEditor} setSelectedSubscriptionForEditor={setSelectedSubscriptionForEditor}
  isSystemWorking={isSystemWorking} onTriggerAIGeneration={handleTriggerAIGeneration}
  onSuspendSubscription={handleSuspendSubscription} onDeleteSubscription={handleDeleteSubscription}
  onUpdateReview={handleUpdateReview} onCompleteReview={handleCompleteReview} onDeploySite={handleDeploySite}
  onOpenProjectRequest={(projectId) => { openAdminTab('project-requests'); dashboard.setSelectedProjectRequestId(projectId); dashboard.setActiveAdminBuildChapter(null); }}
  />
  )}

  {activeTab === 'transactions' && <AdminTransactions sidebarExpanded={isSidebarExpanded} />}

  {activeTab === 'addon-fulfillment' && <AdminAddonFulfillment />}

  {(activeTab === 'media' || activeTab === 'blog' || activeTab === 'portfolio') && (
  <AdminContent view={activeTab} media={media} searchTerm={searchTerm} setSearchTerm={setSearchTerm} onUploadMedia={handleUploadMedia} onDeleteMedia={handleDeleteMedia} />
  )}

  {(activeTab === 'analytics' || activeTab === 'system' || activeTab === 'health') && (
  <AdminSystem
  view={activeTab} analytics={analytics} enforcementSettings={enforcementSettings} setEnforcementSettings={setEnforcementSettings}
  analyticsPeriod={analyticsPeriod} setAnalyticsPeriod={setAnalyticsPeriod} analyticsLoading={analyticsLoading} analyticsError={analyticsError} onAnalyticsRefresh={handleAnalyticsPeriodChange} onNavigate={openAdminTab}
  submitting={submitting} onUpdateEnforcementSettings={handleUpdateEnforcementSettings}
  isSystemWorking={isSystemWorking} onRunSuspensionCheck={handleRunSuspensionCheck} onRunDNSVerification={handleRunDNSVerification}
  subscriptions={subscriptions} selectedSiteForVitals={selectedSiteForVitals} setSelectedSiteForVitals={setSelectedSiteForVitals}
  siteVitals={siteVitals} setSiteVitals={setSiteVitals} loadingVitals={loadingVitals} setLoadingVitals={setLoadingVitals}
  fetchSiteVitals={fetchSiteVitals}
  />
  )}

  {activeTab === 'milestones' && <div className="animate-fade-in"><MilestoneManager /></div>}
  {activeTab === 'live-support' && <div className="animate-fade-in"><LiveSupportManager /></div>}
  {activeTab === 'comments' && <div className="animate-fade-in"><CommentManager /></div>}
  {activeTab === 'resources' && <div className="animate-fade-in"><AdminResources /></div>}
  </main>
  </div>

  <AssessmentModal isOpen={isAssessmentModalOpen} onClose={() => setIsAssessmentModalOpen(false)} assessment={selectedAssessment} />
  </div>
  );
}
