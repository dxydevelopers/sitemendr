'use client';

import { AlertTriangle, BriefcaseBusiness, LoaderCircle, RefreshCw, ShieldCheck, Users } from 'lucide-react';
import type { AnalyticsData } from './AdminDashboard_types';

const periods: Record<string, string> = {
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  '90d': 'Last 90 days',
  '1y': 'Last 12 months',
};

interface AdminAnalyticsProps {
  analytics: AnalyticsData;
  period: string;
  loading: boolean;
  error: string | null;
  onPeriodChange: (period: string) => void;
  onRefresh: () => void;
  onNavigate: (tab: string) => void;
}

export default function AdminAnalytics({ analytics, period, loading, error, onPeriodChange, onRefresh, onNavigate }: AdminAnalyticsProps) {
  const business = analytics?.business;
  const projectStatuses = [...(business?.projects?.byStatus || [])].sort((a, b) => b[1] - a[1]);
  const projectServices = [...(business?.projects?.byService || [])].sort((a, b) => b[1] - a[1]);
  const serviceTotal = projectServices.reduce((total, [, count]) => total + count, 0);
  const maxStatusCount = Math.max(1, ...projectStatuses.map(([, count]) => count));
  const formatCount = (value?: number) => value == null ? '—' : new Intl.NumberFormat().format(value);
  const formatMoney = (currency: string, value: number) => {
    try {
      return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(value);
    } catch {
      return `${currency} ${formatCount(value)}`;
    }
  };
  const periodDays: Record<string, number> = { '7d': 7, '30d': 30, '90d': 90, '1y': 365 };
  const dailySeries = (values: { date: string; count: number }[] = []) => {
    const days = periodDays[period] || 30;
    const buckets = new Map(values.map(item => [item.date, item.count]));
    const result: { date: string; count: number }[] = [];
    for (let offset = days - 1; offset >= 0; offset -= 1) {
      const day = new Date();
      day.setDate(day.getDate() - offset);
      const date = day.toISOString().slice(0, 10);
      result.push({ date, count: buckets.get(date) || 0 });
    }
    return result;
  };
  const clientTrend = dailySeries(business?.trends?.clients);
  const projectTrend = dailySeries(business?.trends?.projects);
  const completionTrend = dailySeries(business?.trends?.completed);
  const paymentCurrencies = [...new Set((business?.trends?.payments || []).map(row => row.currency))];
  const paymentTrendByCurrency = paymentCurrencies.map(currency => ({
    currency,
    values: dailySeries((business?.trends?.payments || []).filter(row => row.currency === currency).map(row => ({ date: row.date, count: row.total })))
  }));
  const compare = (current: number, previous: number) => {
    if (!previous) return current ? 'New activity this period' : 'No change from the previous period';
    const change = Math.round(((current - previous) / previous) * 100);
    return `${change > 0 ? '+' : ''}${change}% vs previous period`;
  };

  const metrics = [
    { label: 'New client accounts', value: formatCount(business?.clients?.new), context: business ? `${compare(business.clients.new, business.clients.previousNew)} · ${formatCount(business.clients.total)} total accounts` : 'Waiting for report data', icon: Users, tone: 'text-sky-300 bg-sky-400/10' },
    { label: 'Project requests', value: formatCount(business?.projects?.total), context: business ? compare(business.projects.total, business.projects.previousTotal) : 'Waiting for report data', icon: BriefcaseBusiness, tone: 'text-violet-300 bg-violet-400/10' },
    { label: 'Active requests', value: formatCount(business?.projects?.active), context: 'Currently open across all periods', icon: RefreshCw, tone: 'text-amber-200 bg-amber-300/10' },
    { label: 'Completed requests', value: formatCount(business?.projects?.completed), context: 'Completed during this period', icon: ShieldCheck, tone: 'text-emerald-300 bg-emerald-400/10' },
  ];

  return (
    <main className="space-y-6 pb-8">
      <header className="flex flex-col gap-5 border-b border-white/10 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-sky-300">Business intelligence</p>
          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">Analytics</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-white/55">A clear view of client growth, project delivery, and completed payments.</p>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="analytics-period" className="sr-only">Reporting period</label>
          <select id="analytics-period" value={period} onChange={event => onPeriodChange(event.target.value)} className="min-h-11 flex-1 rounded-lg border border-white/10 bg-[#101216] px-3 text-sm text-white outline-none focus:border-sky-400 sm:flex-none">
            {Object.entries(periods).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <button type="button" onClick={onRefresh} disabled={loading} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-white/10 px-3 text-sm text-white/70 transition hover:border-white/20 hover:text-white disabled:cursor-wait disabled:opacity-55" aria-label="Refresh analytics">
            {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}<span className="hidden sm:inline">{loading ? 'Updating' : 'Refresh'}</span>
          </button>
        </div>
      </header>
      {error && <div role="alert" className="rounded-lg border border-rose-400/25 bg-rose-400/[0.07] px-4 py-3 text-sm leading-6 text-rose-100">{error}</div>}
      <div role="status" aria-live="polite" className={`flex items-center gap-2 text-xs text-sky-200 transition-opacity ${loading ? 'opacity-100' : 'h-0 overflow-hidden opacity-0'}`}>
        {loading && <><LoaderCircle className="h-3.5 w-3.5 animate-spin" />Updating analytics for {periods[period]?.toLowerCase()}…</>}
      </div>

      <section aria-label="Business performance" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(metric => <article key={metric.label} className="rounded-xl border border-white/10 bg-white/[0.025] p-5">
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm text-white/60">{metric.label}</p>
            <span className={`grid h-9 w-9 place-items-center rounded-lg ${metric.tone}`}><metric.icon className="h-4 w-4" /></span>
          </div>
          <p className="mt-5 text-3xl font-semibold tracking-tight text-white">{metric.value}</p>
          <p className="mt-2 text-xs leading-5 text-white/45">{metric.context}</p>
        </article>)}
      </section>

      <section className="rounded-xl border border-white/10 bg-white/[0.02]">
        <div className="flex flex-col gap-2 border-b border-white/10 px-5 py-4 sm:flex-row sm:items-end sm:justify-between">
          <div><h2 className="font-semibold text-white">Business activity</h2><p className="mt-1 text-xs text-white/45">Daily client sign-ups, new requests, and completed work.</p></div>
          <span className="text-xs text-white/40">{periods[period]}</span>
        </div>
        <div className="grid grid-cols-1 gap-5 p-5 lg:grid-cols-[1fr_190px] lg:items-center">
          {business ? <TrendChart series={[
            { label: 'New clients', color: '#38bdf8', values: clientTrend },
            { label: 'Project requests', color: '#a78bfa', values: projectTrend },
            { label: 'Completed work', color: '#34d399', values: completionTrend },
          ]} /> : <p className="py-12 text-center text-sm text-white/45">{loading ? 'Loading business activity…' : 'Business activity is unavailable.'}</p>}
          <div className="flex flex-wrap gap-x-5 gap-y-3 lg:flex-col">
            {[['New clients', '#38bdf8'], ['Project requests', '#a78bfa'], ['Completed work', '#34d399']].map(([label, color]) => <div key={label} className="flex items-center gap-2 text-xs text-white/60"><span className="h-2 w-2 rounded-full" style={{ background: color }} />{label}</div>)}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.2fr_0.8fr]">
        <section className="rounded-xl border border-white/10 bg-white/[0.02]">
          <div className="border-b border-white/10 px-5 py-4">
            <h2 className="font-semibold text-white">Project request mix</h2>
            <p className="mt-1 text-xs text-white/45">Requests created in {periods[period]?.toLowerCase()}, grouped by their current status.</p>
          </div>
          <div className="space-y-5 p-5">
            {projectStatuses.length ? projectStatuses.map(([status, count]) => <div key={status}>
              <div className="mb-2 flex items-center justify-between gap-4 text-sm">
                <span className="capitalize text-white/70">{status.replace(/[_-]/g, ' ')}</span>
                <span className="tabular-nums text-white">{formatCount(count)}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/[0.07]">
                <div className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-300" style={{ width: `${Math.max(4, (count / maxStatusCount) * 100)}%` }} />
              </div>
            </div>) : <p className="py-8 text-center text-sm text-white/45">No project requests were created in this period.</p>}
          </div>
        </section>

        <section className="rounded-xl border border-white/10 bg-white/[0.02]">
          <div className="border-b border-white/10 px-5 py-4"><h2 className="font-semibold text-white">Requests by service</h2><p className="mt-1 text-xs text-white/45">Service mix for requests opened in this period.</p></div>
          <div className="space-y-4 p-5">
            {projectServices.length ? projectServices.map(([service, count]) => <div key={service}>
              <div className="mb-2 flex items-center justify-between gap-4 text-sm"><span className="capitalize text-white/70">{service.replace(/[_-]/g, ' ')}</span><span className="text-white">{formatCount(count)} <span className="text-xs text-white/40">({serviceTotal ? Math.round((count / serviceTotal) * 100) : 0}%)</span></span></div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.07]"><div className="h-full rounded-full bg-violet-400" style={{ width: `${serviceTotal ? Math.max(3, (count / serviceTotal) * 100) : 0}%` }} /></div>
            </div>) : <p className="py-6 text-center text-sm text-white/45">No service requests in this period.</p>}
          </div>
        </section>

        <section className="rounded-xl border border-white/10 bg-white/[0.02]">
          <div className="border-b border-white/10 px-5 py-4">
            <h2 className="font-semibold text-white">Completed payments</h2>
            <p className="mt-1 text-xs text-white/45">Successful payment records, kept separate by currency.</p>
          </div>
          <div className="divide-y divide-white/[0.07]">
            {business?.revenue?.currencies?.length ? business.revenue.currencies.map(item => <div key={item.currency} className="flex items-center justify-between gap-4 px-5 py-4">
              <div><p className="text-lg font-semibold text-white">{formatMoney(item.currency, item.total)}</p><p className="mt-1 text-xs text-white/45">{formatCount(item.payments)} successful payments · {item.currency}</p></div>
              <div className="text-right"><p className="text-xs text-white/45">Previous period</p><p className="mt-1 text-sm text-white/70">{formatMoney(item.currency, item.previousTotal)}</p></div>
            </div>) : <p className="px-5 py-10 text-center text-sm text-white/45">No successful payments in this period.</p>}
          </div>
          {paymentTrendByCurrency.length > 0 && <div className="border-t border-white/10 px-5 py-4"><p className="mb-3 text-xs font-medium text-white/55">Daily payment trend</p><div className="space-y-4">{paymentTrendByCurrency.map(item => <div key={item.currency} className="flex items-center gap-3"><span className="w-10 shrink-0 text-xs text-white/50">{item.currency}</span><TrendChart compact series={[{ label: item.currency, color: '#34d399', values: item.values }]} /><span className="shrink-0 text-xs tabular-nums text-white/70">{formatMoney(item.currency, business?.revenue?.currencies?.find(row => row.currency === item.currency)?.total || 0)}</span></div>)}</div></div>}
          <div className="grid grid-cols-1 gap-3 border-t border-white/10 p-4 sm:grid-cols-2">
            <button type="button" onClick={() => onNavigate('subscriptions')} className="rounded-lg bg-white/[0.03] p-3 text-left transition hover:bg-white/[0.06] focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"><p className="flex items-center gap-2 text-xs text-white/50"><AlertTriangle className="h-3.5 w-3.5 text-amber-300" />Overdue invoices</p><p className="mt-2 text-xl font-semibold text-white">{formatCount(business?.revenue?.overdueInvoices)}</p><span className="mt-2 inline-block text-xs text-sky-300">Open billing records</span></button>
            <button type="button" onClick={() => onNavigate('project-requests')} className="rounded-lg bg-white/[0.03] p-3 text-left transition hover:bg-white/[0.06] focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"><p className="flex items-center gap-2 text-xs text-white/50"><BriefcaseBusiness className="h-3.5 w-3.5 text-amber-300" />Past-due projects</p><p className="mt-2 text-xl font-semibold text-white">{formatCount(business?.revenue?.overdueProjects)}</p><span className="mt-2 inline-block text-xs text-sky-300">Open project pipeline</span></button>
          </div>
        </section>
      </div>
      <p className="text-xs leading-5 text-white/35">Reporting period: {periods[period]}. New clients and project requests are measured by creation date; completed work by completion date; active work and overdue items show current totals. Payment amounts are not combined across currencies.</p>
    </main>
  );
}

function TrendChart({
  series,
  compact = false,
}: {
  series: { label: string; color: string; values: { date: string; count: number }[] }[];
  compact?: boolean;
}) {
  const width = 720;
  const height = compact ? 48 : 220;
  const left = compact ? 0 : 8;
  const top = compact ? 4 : 12;
  const plotWidth = width - left * 2;
  const plotHeight = height - top - (compact ? 4 : 24);
  const maxValue = Math.max(1, ...series.flatMap(item => item.values.map(point => point.count)));
  const paths = series.map(item => {
    const points = item.values.map((point, index) => {
      const x = left + (item.values.length <= 1 ? 0 : (index / (item.values.length - 1)) * plotWidth);
      const y = top + plotHeight - (point.count / maxValue) * plotHeight;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    return { ...item, points: points.join(' '), last: item.values[item.values.length - 1] };
  });
  const startDate = series[0]?.values[0]?.date;
  const endDate = series[0]?.values[series[0].values.length - 1]?.date;

  return (
    <div className={compact ? 'min-w-0 flex-1' : 'min-w-0'}>
      <svg className="block w-full overflow-visible" style={{ height }} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={series.map(item => `${item.label}: ${item.values.reduce((sum, point) => sum + point.count, 0)} total`).join(', ')}>
        {!compact && [0, 1, 2, 3].map(index => {
          const y = top + (plotHeight / 3) * index;
          return <line key={index} x1={left} x2={width - left} y1={y} y2={y} stroke="rgba(255,255,255,0.08)" strokeDasharray="3 6" />;
        })}
        {paths.map(item => <g key={item.label}>
          <polyline points={item.points} fill="none" stroke={item.color} strokeWidth={compact ? 3 : 2.5} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          {!compact && item.last && <circle cx={width - left} cy={top + plotHeight - (item.last.count / maxValue) * plotHeight} r="4" fill={item.color} stroke="#0b0d10" strokeWidth="2" />}
        </g>)}
      </svg>
      {!compact && <div className="mt-2 flex justify-between text-[11px] text-white/35"><span>{startDate ? new Date(`${startDate}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'Start'}</span><span>{endDate ? new Date(`${endDate}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'Today'}</span></div>}
      {compact && <span className="sr-only">{paths.map(item => `${item.label}: ${item.last?.count || 0} on the final day`).join(', ')}</span>}
    </div>
  );
}
