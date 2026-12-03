'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  CircleDot,
  Clock3,
  CreditCard,
  FileText,
  Users,
} from 'lucide-react';
import type { DashboardStats, ProjectRequest, Subscription } from './AdminDashboard_types';

interface AdminOverviewProps {
  stats: DashboardStats | null;
  projectRequests: ProjectRequest[];
  reviewProjects: Subscription[];
  attentionQueueUnavailable: boolean;
  loading: boolean;
  onOpenTab: (tab: string) => void;
  onCreateBuild: () => void;
}

type AttentionItem = {
  id: string;
  category: 'Build' | 'Review' | 'Lead';
  title: string;
  detail: string;
  destination: string;
  state: 'urgent' | 'action' | 'waiting';
  date?: string;
};

const closedProjectStates = new Set(['completed', 'cancelled', 'canceled', 'rejected', 'declined']);
const closedTaskStates = new Set(['resolved', 'done', 'complete', 'completed']);

function dateLabel(value?: string | null) {
  if (!value) return undefined;
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) return undefined;
  const monthLabel = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][month - 1];
  return monthLabel ? `${day} ${monthLabel}` : undefined;
}

function isOverdue(value?: string | null) {
  if (!value) return false;
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) return false;
  const dueDate = new Date(year, month - 1, day);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return dueDate < today;
}

function getBuildAction(project: ProjectRequest): AttentionItem | null {
  const status = project.status.toLowerCase();
  if (closedProjectStates.has(status)) return null;

  const person = project.user?.name || project.user?.email || 'Client';
  if (project.clientConfirmationStatus === 'changes_requested') {
    return {
      id: `build-correction-${project.id}`,
      category: 'Build',
      title: project.title,
      detail: `${person} requested a correction to the meeting record`,
      destination: 'project-requests',
      state: 'urgent',
    };
  }

  if (isOverdue(project.dueDate)) {
    return {
      id: `build-overdue-${project.id}`,
      category: 'Build',
      title: project.title,
      detail: `${person} · target date passed`,
      destination: 'project-requests',
      state: 'urgent',
      date: dateLabel(project.dueDate),
    };
  }

  const blocker = project.studioBlockers?.find((item) => !closedTaskStates.has(item.status.toLowerCase()));
  const blockedTask = project.studioTasks?.find((item) => item.status.toLowerCase() === 'blocked');
  const blockedMilestone = project.buildMilestones?.find((item) => item.status.toLowerCase() === 'blocked');
  if (blocker || blockedTask || blockedMilestone) {
    const blockerTitle = blocker?.title || blockedTask?.title || blockedMilestone?.title;
    return {
      id: `build-blocked-${project.id}`,
      category: 'Build',
      title: project.title,
      detail: `${person} · ${blockerTitle ? `blocked by ${blockerTitle}` : 'work is blocked'}`,
      destination: 'project-requests',
      state: 'action',
    };
  }

  if (project.clientConfirmationStatus === 'pending') {
    return {
      id: `build-confirmation-${project.id}`,
      category: 'Build',
      title: project.title,
      detail: `${person} · waiting for meeting details confirmation`,
      destination: 'project-requests',
      state: 'waiting',
    };
  }

  return null;
}

function buildAttentionItems(
  projects: ProjectRequest[],
  reviews: Subscription[],
  recentLeads: DashboardStats['recentLeads'] = [],
): AttentionItem[] {
  const projectItems = projects.map(getBuildAction).filter((item): item is AttentionItem => Boolean(item));
  const reviewItems: AttentionItem[] = reviews.map((site) => ({
    id: `review-${site.id}`,
    category: 'Review',
    title: site.siteName || site.customName || 'Site review',
    detail: `${site.user?.name || site.user?.email || 'Client'} · review requested`,
    destination: 'review',
    state: 'action',
  }));
  const leadItems: AttentionItem[] = recentLeads
    .filter((lead) => lead.status.toLowerCase() === 'new')
    .map((lead) => ({
      id: `lead-${lead.id}`,
      category: 'Lead',
      title: lead.name || 'New lead',
      detail: lead.email,
      destination: 'leads',
      state: 'action',
    }));

  const stateOrder: Record<AttentionItem['state'], number> = { urgent: 0, action: 1, waiting: 2 };
  return [...projectItems, ...reviewItems, ...leadItems]
    .sort((left, right) => stateOrder[left.state] - stateOrder[right.state]);
}

const queueStateStyle: Record<AttentionItem['state'], { label: string; text: string; icon: typeof AlertCircle }> = {
  urgent: { label: 'Overdue', text: 'text-amber-200', icon: AlertCircle },
  action: { label: 'Team action', text: 'text-ai-blue', icon: CircleDot },
  waiting: { label: 'Waiting on client', text: 'text-white/55', icon: Clock3 },
};

const lifecycleStages = [
  { label: 'Intake', statuses: ['submitted', 'in_review'], color: 'bg-sky-300' },
  { label: 'Scope & agreement', statuses: ['quote_ready', 'payment_agreement', 'approved'], color: 'bg-violet-300' },
  { label: 'In production', statuses: ['in_development', 'staging_review', 'handoff'], color: 'bg-emerald-300' },
  { label: 'Complete', statuses: ['completed'], color: 'bg-white/35' },
];

function getLifecycleStatus(project: ProjectRequest) {
  const status = project.status.toLowerCase();
  return lifecycleStages.find((stage) => stage.statuses.includes(status))?.label || 'Other';
}

function formatCount(value: number) {
  return new Intl.NumberFormat().format(value);
}

export default function AdminOverview({ stats, projectRequests, reviewProjects, attentionQueueUnavailable, loading, onOpenTab, onCreateBuild }: AdminOverviewProps) {
  const [queueFilter, setQueueFilter] = useState<'all' | 'team' | 'waiting'>('all');
  const [localDate, setLocalDate] = useState('');
  const attentionItems = useMemo(
    () => buildAttentionItems(projectRequests, reviewProjects, stats?.recentLeads),
    [projectRequests, reviewProjects, stats?.recentLeads],
  );
  const filteredAttentionItems = attentionItems.filter((item) =>
    queueFilter === 'all' || (queueFilter === 'team' ? item.state !== 'waiting' : item.state === 'waiting'),
  );
  const visibleAttentionItems = filteredAttentionItems.slice(0, 8);
  const teamActionCount = attentionItems.filter((item) => item.state !== 'waiting').length;
  const waitingCount = attentionItems.filter((item) => item.state === 'waiting').length;

  useEffect(() => {
    setLocalDate(new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date()));
  }, []);

  const activeProjects = projectRequests.filter((project) => !closedProjectStates.has(project.status.toLowerCase()));
  const stageCounts = lifecycleStages.map((stage) => ({
    ...stage,
    count: projectRequests.filter((project) => stage.statuses.includes(project.status.toLowerCase())).length,
  }));
  const namedLifecycleStatuses = new Set(lifecycleStages.flatMap((stage) => stage.statuses));
  stageCounts.push({
    label: 'Other / closed',
    statuses: [],
    count: projectRequests.filter((project) => !namedLifecycleStatuses.has(project.status.toLowerCase())).length,
    color: 'bg-white/25',
  });
  const activeBuildCount = activeProjects.length;
  const recentActivity = [
    ...(stats?.recentLeads || []).slice(0, 4).map((lead) => ({
      id: `lead-${lead.id}`,
      title: lead.name || 'New lead',
      detail: lead.email,
      status: lead.status,
      date: undefined as string | undefined,
      destination: 'leads',
      kind: 'Lead',
    })),
    ...(stats?.recentAssessments || []).slice(0, 4).map((assessment) => ({
      id: `assessment-${assessment.id}`,
      title: 'New build assessment',
      detail: (assessment.id || '').slice(-8).toUpperCase(),
      status: undefined as string | undefined,
      date: assessment.createdAt ? new Date(assessment.createdAt).toLocaleDateString() : undefined,
      destination: 'assessments',
      kind: 'Assessment',
    })),
  ].sort((left, right) => {
    if (!left.date) return 1;
    if (!right.date) return -1;
    return new Date(right.date).getTime() - new Date(left.date).getTime();
  }).slice(0, 6);

  if (loading) {
    return <div className="flex h-80 items-center justify-center border-y border-white/10 text-sm font-medium text-white/45">Loading admin overview…</div>;
  }
  if (!stats) {
    return (
      <div className="flex min-h-64 flex-col items-center justify-center gap-3 border-y border-white/10 px-5 text-center text-sm text-white/55" role="status">
        <AlertCircle className="h-5 w-5 text-amber-200" aria-hidden="true" />
        <p>Overview stats and recent lead data could not be loaded, so the attention queue is incomplete.</p>
        <p className="text-xs text-white/45">Check Build Pipeline, Reviews, or Leads directly.</p>
      </div>
    );
  }

  const trendDays = [...new Set([...(stats.userGrowth || []).map((day) => day.date), ...(stats.leadGrowth || []).map((day) => day.date)])].sort().slice(-30);
  const userByDate = new Map((stats.userGrowth || []).map((day) => [day.date, day.count]));
  const leadsByDate = new Map((stats.leadGrowth || []).map((day) => [day.date, day.count]));
  const trendMax = Math.max(...trendDays.map((date) => Math.max(userByDate.get(date) || 0, leadsByDate.get(date) || 0)), 1);

  return (
    <div className="animate-fade-in space-y-7 pb-8">
      <header className="flex flex-col gap-5 border-b border-white/10 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium text-white/45">{localDate || 'Admin workspace'}</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">Overview</h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-white/55">See what needs a decision, what is moving, and where the business stands.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onCreateBuild} className="inline-flex min-h-10 items-center gap-2 bg-ai-blue px-3.5 text-sm font-semibold text-[#07111c] transition hover:bg-sky-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ai-blue">
            <FileText className="h-4 w-4" aria-hidden="true" /> New build
          </button>
          <button type="button" onClick={() => onOpenTab('users')} className="inline-flex min-h-10 items-center gap-2 border border-white/15 px-3.5 text-sm font-semibold text-white/80 transition hover:border-white/30 hover:bg-white/[0.04] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60">
            <Users className="h-4 w-4" aria-hidden="true" /> Clients
          </button>
        </div>
      </header>

      <section aria-labelledby="attention-queue-title" className="overflow-hidden border border-white/12 bg-[#0D1015]">
        <div className="flex flex-col gap-4 border-b border-white/10 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center border border-amber-300/20 bg-amber-300/[0.06] text-amber-200">
              <AlertCircle className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="attention-queue-title" className="text-base font-semibold text-white">Needs your attention</h2>
                <span className="border border-white/10 px-2 py-0.5 text-xs font-medium tabular-nums text-white/70">{attentionItems.length}</span>
              </div>
              <p className="mt-1 text-xs leading-5 text-white/50">The most urgent build, review, and client follow-ups.</p>
              {attentionQueueUnavailable && <p className="mt-1 text-xs leading-5 text-amber-100/80" role="status">Some queue data could not be loaded. Check Build Pipeline, Reviews, or Leads directly.</p>}
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5" aria-label="Filter attention items">
            {([
              ['all', `All ${attentionItems.length}`],
              ['team', `Team action ${teamActionCount}`],
              ['waiting', `Waiting ${waitingCount}`],
            ] as const).map(([filter, label]) => (
              <button key={filter} type="button" aria-pressed={queueFilter === filter} onClick={() => setQueueFilter(filter)} className={`min-h-8 border px-2.5 text-[11px] font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-ai-blue ${queueFilter === filter ? 'border-white/25 bg-white/[0.08] text-white' : 'border-white/10 text-white/55 hover:border-white/20 hover:text-white/85'}`}>
                {label}
              </button>
            ))}
          </div>
        </div>
        {filteredAttentionItems.length > visibleAttentionItems.length && (
          <p className="border-b border-white/[0.07] px-4 py-2.5 text-xs text-white/45 sm:px-5" aria-live="polite">
            Showing {visibleAttentionItems.length} of {filteredAttentionItems.length} items in this view.
          </p>
        )}
        {visibleAttentionItems.length ? (
          <ul className="divide-y divide-white/[0.07]">
            {visibleAttentionItems.map((item) => {
              const state = queueStateStyle[item.state];
              const StateIcon = state.icon;
              return (
                <li key={item.id}>
                  <button type="button" onClick={() => onOpenTab(item.destination)} className="group grid min-h-[68px] w-full min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3.5 text-left transition hover:bg-white/[0.025] focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-ai-blue sm:gap-4 sm:px-5">
                    <span className={`flex h-8 w-8 items-center justify-center border border-white/10 bg-white/[0.025] ${state.text}`} aria-hidden="true"><StateIcon className="h-4 w-4" /></span>
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="truncate text-sm font-semibold text-white">{item.title}</span><span className="text-[10px] font-medium text-white/45">{item.category}</span></span>
                      <span className="mt-1 block break-words text-xs leading-5 text-white/55">{item.detail}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      {item.date && <span className="hidden text-xs tabular-nums text-white/45 sm:inline">{item.date}</span>}
                      <span className={`hidden text-[10px] font-semibold sm:inline ${state.text}`}>{state.label}</span>
                      <ChevronRight className="h-4 w-4 text-white/30 transition group-hover:translate-x-0.5 group-hover:text-white/80" aria-hidden="true" />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : attentionItems.length ? (
          <div className="flex min-h-24 items-center gap-3 px-5 py-6 text-sm text-white/55"><CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />Nothing in this view needs attention.</div>
        ) : attentionQueueUnavailable ? (
          <div className="flex min-h-24 items-center gap-3 px-5 py-6 text-sm text-white/55"><AlertCircle className="h-4 w-4 shrink-0 text-amber-200" aria-hidden="true" />The queue could not be fully loaded. Open Build Pipeline, Reviews, or Leads to check current work.</div>
        ) : (
          <div className="flex min-h-24 items-center gap-3 px-5 py-6 text-sm text-white/55"><CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />No build blockers, pending reviews, new leads, or meeting confirmations need attention.</div>
        )}
      </section>

      <section aria-labelledby="build-workload-title" className="border-y border-white/10 py-5 sm:py-6">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-sky-200/75">Workload</p>
            <h2 id="build-workload-title" className="mt-1 text-lg font-semibold text-white">Build pipeline</h2>
            <p className="mt-1 text-xs text-white/50">{formatCount(activeBuildCount)} active projects across intake, agreement, and production.</p>
          </div>
          <button type="button" onClick={() => onOpenTab('project-requests')} className="inline-flex min-h-9 items-center gap-1.5 px-2 text-xs font-semibold text-sky-200 transition hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-ai-blue">
            Open pipeline <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
        <div className="flex h-2.5 overflow-hidden bg-white/[0.06]" role="img" aria-label={stageCounts.map((stage) => `${stage.count} ${stage.label.toLowerCase()}`).join(', ')}>
          {stageCounts.map((stage) => (
            <span key={stage.label} className={`${stage.color} transition-[width] duration-500`} style={{ width: `${projectRequests.length ? (stage.count / projectRequests.length) * 100 : 0}%` }} />
          ))}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-x-5 gap-y-4 md:grid-cols-5">
          {stageCounts.map((stage) => (
            <div key={stage.label} className="flex min-w-0 items-start gap-2.5">
              <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 ${stage.color}`} aria-hidden="true" />
              <div className="min-w-0"><p className="truncate text-xs font-medium text-white/55">{stage.label}</p><p className="mt-1 text-xl font-semibold tabular-nums text-white">{formatCount(stage.count)}</p></div>
            </div>
          ))}
        </div>
      </section>

      <section aria-label="Business snapshot" className="grid grid-cols-2 divide-x divide-white/10 border-y border-white/10 md:grid-cols-3">
        {[
          { label: 'Active builds', value: activeBuildCount, note: 'in progress', icon: <FileText className="h-4 w-4" />, color: 'text-sky-200', tab: 'project-requests' },
          { label: 'Waiting on clients', value: waitingCount, note: 'in attention queue', icon: <Clock3 className="h-4 w-4" />, color: 'text-white/55', tab: 'project-requests' },
          { label: 'Revenue', value: `$${formatCount(stats.revenue?.total || 0)}`, note: `${stats.subscriptions?.active || 0} active sites`, icon: <CreditCard className="h-4 w-4" />, color: 'text-emerald-200', tab: 'subscriptions' },
        ].map((metric) => (
          <button key={metric.label} type="button" onClick={() => onOpenTab(metric.tab)} className="group min-w-0 px-3 py-4 text-left transition hover:bg-white/[0.025] focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-ai-blue sm:px-4 sm:py-5">
            <span className={`flex items-center gap-2 text-xs font-medium ${metric.color}`}>{metric.icon}{metric.label}</span>
            <span className="mt-3 block truncate text-xl font-semibold tabular-nums text-white sm:text-2xl">{metric.value}</span>
            <span className="mt-1 block text-[11px] text-white/45">{metric.note}</span>
          </button>
        ))}
      </section>

      <section className="grid gap-7 xl:grid-cols-[minmax(0,1.25fr)_minmax(17rem,0.75fr)]">
        <div className="min-w-0 border-y border-white/10 py-5">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div><p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/40">Business trends</p><h2 className="mt-1 text-base font-semibold text-white">Client and lead growth</h2></div>
            <div className="flex gap-4 text-[11px] font-medium text-white/55"><span className="flex items-center gap-2"><span className="h-2 w-2 bg-sky-300" />Clients</span><span className="flex items-center gap-2"><span className="h-2 w-2 bg-emerald-300" />Leads</span></div>
          </div>
          {trendDays.length ? (
            <div className="flex h-36 items-end gap-[3px] sm:h-40" role="img" aria-label="30 day client and lead growth, clients shown in blue and leads in green">
              {trendDays.map((date) => {
                const users = userByDate.get(date) || 0;
                const leads = leadsByDate.get(date) || 0;
                return (
                  <div key={date} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end gap-[2px]" title={`${date}: ${users} clients, ${leads} leads`}>
                    <span className="w-full bg-emerald-300/75" style={{ height: `${Math.max((leads / trendMax) * 100, leads ? 3 : 0)}%` }} />
                    <span className="w-full bg-sky-300/75" style={{ height: `${Math.max((users / trendMax) * 100, users ? 3 : 0)}%` }} />
                  </div>
                );
              })}
            </div>
          ) : <div className="flex h-36 items-center justify-center text-sm text-white/45">No growth data yet.</div>}
          {trendDays.length > 0 && <div className="mt-3 flex justify-between text-[10px] text-white/35"><span>30 days ago</span><span>Today</span></div>}
        </div>

        <div className="min-w-0 border-y border-white/10 py-5">
          <div className="mb-3 flex items-end justify-between gap-3">
            <div><p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/40">Latest arrivals</p><h2 className="mt-1 text-base font-semibold text-white">Recent intake</h2></div>
            <Activity className="h-4 w-4 text-white/35" aria-hidden="true" />
          </div>
          {recentActivity.length ? (
            <ul className="divide-y divide-white/[0.07]">
              {recentActivity.map((item) => (
                <li key={item.id}>
                  <button type="button" onClick={() => onOpenTab(item.destination)} className="group flex min-h-[58px] w-full min-w-0 items-center justify-between gap-3 py-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-ai-blue">
                    <span className="min-w-0"><span className="flex flex-wrap items-center gap-2"><span className="truncate text-xs font-semibold text-white/85">{item.title}</span><span className="text-[10px] text-white/40">{item.kind}</span></span><span className="mt-1 block truncate text-[11px] text-white/45">{item.detail}</span></span>
                    <span className="shrink-0 text-right text-[10px] text-white/40">{item.date || item.status || ''}<ChevronRight className="ml-1 inline h-3.5 w-3.5 text-white/30 transition group-hover:translate-x-0.5" aria-hidden="true" /></span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <div className="flex min-h-28 items-center text-sm text-white/45">New lead and assessment submissions will appear here.</div>}
          <div className="mt-3 flex gap-3 border-t border-white/[0.07] pt-3">
            <button type="button" onClick={() => onOpenTab('leads')} className="text-xs font-semibold text-sky-200 transition hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-ai-blue">All leads</button>
            <button type="button" onClick={() => onOpenTab('assessments')} className="text-xs font-semibold text-sky-200 transition hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-ai-blue">Assessments</button>
          </div>
        </div>
      </section>
    </div>
  );
}
