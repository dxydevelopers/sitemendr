'use client';

import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { ChevronRight, Eye, Search, FileText, Wallet, Clock3, CircleAlert, RefreshCw, ArrowUpRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { apiClient } from '@/lib/api';
import type { Subscription } from './AdminDashboard_types';

const TemplateEditor = dynamic(() => import('../dashboard/TemplateEditor'), { ssr: false });

interface AdminBillingProps {
  view: 'subscriptions' | 'review';
  subscriptions: Subscription[];
  reviewProjects: Subscription[];
  searchTerm: string;
  setSearchTerm: (v: string) => void;
  filterStatus: string;
  setFilterStatus: (v: string) => void;
  selectedSubscriptionForEditor: string | null;
  setSelectedSubscriptionForEditor: (id: string | null) => void;
  isSystemWorking: boolean;
  onTriggerAIGeneration: (id: string) => void;
  onSuspendSubscription: (id: string, currentStatus: string) => void;
  onDeleteSubscription: (id: string) => void;
  onUpdateReview: (id: string, notes: string, increment?: boolean) => void;
  onCompleteReview: (id: string) => void;
  onDeploySite: (id: string) => void;
  onOpenProjectRequest: (id: string) => void;
  sidebarExpanded?: boolean;
}

const label = 'text-[9px] font-semibold text-white/34';
const value = 'text-[14px] font-semibold text-white';
const tierRank: Record<string, number> = {
  ai_foundation: 1,
  pro_enhancement: 2,
  enterprise: 3,
};

type BillingPayment = { id: string; reference: string; amount: number; currency: string; status: string; createdAt: string };
type AdminInvoice = { id: string; invoiceNumber: string; description: string; amountMinor: number; currency: string; status: string; stage: string; serviceType: string; issuedAt: string; dueAt?: string | null; paidAt?: string | null; user?: { id: string; name: string; email: string }; payments: BillingPayment[]; receipts?: Array<{ id: string; receiptNumber: string; issuedAt: string }>; snapshot?: Record<string, unknown>; projectRequestId?: string | null };
type AdminAgreement = { id: string; title: string; businessName?: string | null; serviceType: string; status: string; paymentAgreementStatus: string; paymentAgreementType?: string | null; totalAgreedAmount?: number | null; quotedAmount?: number | null; depositAmount?: number | null; quoteCurrency: string; paymentDueDate?: string | null; paymentConfirmedAt?: string | null; updatedAt: string; user: { id: string; name: string; email: string }; quoteVersions: Array<{ id: string; version: number; acceptedAt?: string | null; snapshot: Record<string, unknown> }> };

const money = (minor: number, currency: string) => `${currency} ${(Number(minor || 0) / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const groupedMoney = (items: AdminInvoice[]) => {
  const totals = items.reduce<Record<string, number>>((result, item) => { const currency = (item.currency || 'USD').toUpperCase(); result[currency] = (result[currency] || 0) + item.amountMinor; return result; }, {});
  return Object.entries(totals).map(([currency, amount]) => money(amount, currency)).join(' · ') || '—';
};
const stateTone: Record<string, string> = { paid: 'text-emerald-200 border-emerald-300/20 bg-emerald-300/[.05]', open: 'text-amber-100 border-amber-300/20 bg-amber-300/[.05]', processing: 'text-sky-100 border-sky-300/20 bg-sky-300/[.05]', overdue: 'text-rose-100 border-rose-300/20 bg-rose-300/[.05]', void: 'text-white/45 border-white/10 bg-white/[.025]', confirmed: 'text-emerald-200 border-emerald-300/20 bg-emerald-300/[.05]', sent: 'text-sky-100 border-sky-300/20 bg-sky-300/[.05]', pending: 'text-amber-100 border-amber-300/20 bg-amber-300/[.05]' };

function BillingCenter({ onOpenProjectRequest, sidebarExpanded }: { onOpenProjectRequest: (id: string) => void; sidebarExpanded: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [section, setSection] = useState<'agreements' | 'invoices'>(searchParams.get('section') === 'invoices' ? 'invoices' : 'agreements');
  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [filter, setFilter] = useState(searchParams.get('status') || 'all');
  const [invoices, setInvoices] = useState<AdminInvoice[]>([]);
  const [agreements, setAgreements] = useState<AdminAgreement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = async () => {
    setLoading(true); setError('');
    try {
      const result = await apiClient.getAdminBillingOverview();
      if (!result.success) throw new Error(result.message || 'Billing records could not be loaded.');
      setInvoices(result.invoices as AdminInvoice[]); setAgreements(result.agreements as AdminAgreement[]);
    } catch (err) { setError(err instanceof Error ? err.message : 'Billing records could not be loaded.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const visibleInvoices = useMemo(() => invoices.filter(item => (filter === 'all' || item.status === filter) && [item.invoiceNumber, item.description, item.user?.name, item.user?.email, item.serviceType].some(value => String(value || '').toLowerCase().includes(search.toLowerCase()))), [invoices, filter, search]);
  const visibleAgreements = useMemo(() => agreements.filter(item => (filter === 'all' || item.paymentAgreementStatus === filter) && [item.title, item.businessName, item.user?.name, item.user?.email, item.serviceType].some(value => String(value || '').toLowerCase().includes(search.toLowerCase()))), [agreements, filter, search]);
  const awaitingAgreement = agreements.filter(item => item.paymentAgreementStatus === 'sent').length;
  const rows = section === 'invoices' ? visibleInvoices : visibleAgreements;
  const responsive = sidebarExpanded
    ? { metrics: 'sm:grid-cols-2 xl:grid-cols-3', finalMetric: 'sm:col-span-2 xl:col-span-1', toolbar: 'xl:flex-row' }
    : { metrics: 'sm:grid-cols-2 2xl:grid-cols-3', finalMetric: 'sm:col-span-2 2xl:col-span-1', toolbar: 'md:flex-row' };
  const recordType = searchParams.get('record');
  const recordId = searchParams.get('id');
  const selectedInvoice = recordType === 'invoice' ? invoices.find(item => item.id === recordId) : undefined;
  const selectedAgreement = recordType === 'agreement' ? agreements.find(item => item.id === recordId) : undefined;
  const openRecord = (type: 'invoice' | 'agreement', id: string) => {
    const params = new URLSearchParams();
    params.set('section', section); params.set('q', search); params.set('status', filter);
    params.set('record', type); params.set('id', id);
    router.push(`/admin/subscriptions?${params.toString()}`);
  };
  const backToList = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete('record'); params.delete('id');
    router.push(`/admin/subscriptions${params.size ? `?${params.toString()}` : ''}`);
  };
  const openProject = (id?: string | null) => { if (id) onOpenProjectRequest(id); };
  const detailShell = (title: string, subtitle: string, status: string, children: ReactNode) => <div className="animate-fade-in space-y-5">
    <header className="border-b border-white/[.08] pb-5"><button type="button" onClick={backToList} className="mb-4 inline-flex min-h-9 items-center gap-2 text-xs font-semibold text-white/55 hover:text-white"><ChevronRight className="h-3.5 w-3.5 rotate-180"/>Back to billing records</button><div className="flex min-w-0 flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1"><p className="text-[10px] font-semibold uppercase tracking-[.14em] text-sky-200/70">Business · Billing</p><h1 className="mt-2 break-words text-2xl font-semibold text-white [overflow-wrap:anywhere]">{title}</h1><p className="mt-1 break-words text-xs text-white/45 [overflow-wrap:anywhere]">{subtitle}</p></div><span className={'shrink-0 border px-2.5 py-1.5 text-[10px] font-semibold ' + (stateTone[status] || stateTone.pending)}>{status}</span></div></header>
    {children}
  </div>;
  if (recordType && recordId) {
    if (loading) return <div className="space-y-3 py-8"><div className="h-12 animate-pulse bg-white/[.03]"/><div className="h-40 animate-pulse bg-white/[.03]"/><p className="text-center text-xs text-white/40">Loading billing record…</p></div>;
    if (recordType === 'invoice') {
      if (!selectedInvoice) return detailShell('Invoice unavailable', 'This invoice could not be found in the current billing records.', 'unavailable', <button onClick={backToList} className="text-xs text-sky-100 underline">Return to billing records</button>);
      const invoice = selectedInvoice;
      const agreement = agreements.find(item => item.id === invoice.projectRequestId);
      return detailShell(invoice.invoiceNumber, invoice.description, invoice.status, <>
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[
          ['Amount due', money(invoice.amountMinor, invoice.currency)], ['Issued', new Date(invoice.issuedAt).toLocaleDateString()], ['Due date', invoice.dueAt ? new Date(invoice.dueAt).toLocaleDateString() : 'Not specified'], ['Service', `${invoice.serviceType} · ${invoice.stage.replace(/_/g, ' ')}`]
        ].map(([labelText, valueText]) => <article key={labelText} className="border border-white/[.08] bg-white/[.02] p-4"><p className="text-[10px] font-medium text-white/40">{labelText}</p><p className="mt-2 text-sm font-semibold capitalize text-white">{valueText}</p></article>)}</section>
        <section className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(280px,.75fr)]"><article className="min-w-0 border border-white/[.08] bg-[#0b1017] p-4 sm:p-5"><h2 className="text-sm font-semibold text-white">Payment activity</h2><p className="mt-1 text-xs text-white/40">Attempts and receipts recorded against this invoice.</p>{invoice.status === 'paid' && <p className="mt-4 border-l-2 border-emerald-300/60 pl-3 text-xs text-emerald-100">Payment verified{invoice.paidAt ? ` on ${new Date(invoice.paidAt).toLocaleDateString()}` : ''}.</p>}{invoice.payments.length ? <div className="mt-4 divide-y divide-white/[.06]">{invoice.payments.map(payment => <div key={payment.id} className="flex flex-wrap items-center justify-between gap-2 py-3"><div><p className="break-all font-mono text-[11px] text-white/75">{payment.reference || 'Payment attempt'}</p><p className="mt-1 text-[10px] text-white/38">{new Date(payment.createdAt).toLocaleString()}</p></div><div className="text-right"><p className="text-xs font-semibold text-white">{money(Math.round(payment.amount), payment.currency)}</p><p className="mt-1 text-[10px] capitalize text-white/40">{payment.status}</p></div></div>)}</div> : <p className="mt-4 text-xs text-white/40">No payment attempts recorded.</p>}{invoice.receipts?.length ? <div className="mt-4 border-t border-white/[.07] pt-4"><p className="text-[10px] font-semibold uppercase tracking-wide text-white/40">Receipts</p>{invoice.receipts.map(receipt => <p key={receipt.id} className="mt-2 text-xs text-emerald-100">{receipt.receiptNumber} · issued {new Date(receipt.issuedAt).toLocaleDateString()}</p>)}</div> : null}</article>
          <article className="min-w-0 border border-white/[.08] bg-[#0b1017] p-4 sm:p-5"><h2 className="text-sm font-semibold text-white">Client and project</h2><p className="mt-3 text-sm text-white/80">{invoice.user?.name || 'Client'}</p><p className="mt-1 break-all text-xs text-white/45">{invoice.user?.email || 'No email on record'}</p><p className="mt-4 text-[10px] uppercase tracking-wide text-white/35">Invoice</p><p className="mt-1 font-mono text-xs text-white/65">{invoice.invoiceNumber}</p><div className="mt-5 flex flex-wrap gap-2">{invoice.projectRequestId && <button type="button" onClick={() => openProject(invoice.projectRequestId)} className="inline-flex min-h-9 items-center gap-2 border border-white/10 px-3 text-xs font-semibold text-white/70 hover:bg-white/[.04]">Open project <ArrowUpRight className="h-3 w-3"/></button>}{agreement && <button type="button" onClick={() => openRecord('agreement', agreement.id)} className="inline-flex min-h-9 items-center gap-2 border border-sky-200/20 px-3 text-xs font-semibold text-sky-100 hover:bg-sky-200/[.05]">View agreement <ChevronRight className="h-3 w-3"/></button>}</div></article></section>
      </>);
    }
    if (recordType === 'agreement') {
      if (!selectedAgreement) return detailShell('Agreement unavailable', 'This agreement could not be found in the current billing records.', 'unavailable', <button onClick={backToList} className="text-xs text-sky-100 underline">Return to billing records</button>);
      const agreement = selectedAgreement;
      const total = Number(agreement.totalAgreedAmount || agreement.quotedAmount || 0);
      const linkedInvoices = invoices.filter(item => item.projectRequestId === agreement.id);
      const quoteSnapshot = agreement.quoteVersions[0]?.snapshot || {};
      const scope = [quoteSnapshot.scope, quoteSnapshot.description, quoteSnapshot.summary, quoteSnapshot.deliverables].find(value => typeof value === 'string' && value.trim()) as string | undefined;
      return detailShell(agreement.businessName || agreement.title, `${agreement.user.name} · ${agreement.user.email}`, agreement.paymentAgreementStatus, <>
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[
          ['Agreed total', total ? `${agreement.quoteCurrency} ${total.toLocaleString()}` : 'Not set'], ['Deposit', agreement.depositAmount ? `${agreement.quoteCurrency} ${agreement.depositAmount.toLocaleString()}` : 'Not set'], ['Payment terms', agreement.paymentAgreementType?.replace(/_/g, ' ') || 'Not specified'], ['Due date', agreement.paymentDueDate ? new Date(agreement.paymentDueDate).toLocaleDateString() : 'Not specified']
        ].map(([labelText, valueText]) => <article key={labelText} className="border border-white/[.08] bg-white/[.02] p-4"><p className="text-[10px] font-medium capitalize text-white/40">{labelText}</p><p className="mt-2 text-sm font-semibold capitalize text-white">{valueText}</p></article>)}</section>
        <section className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(280px,.75fr)]"><article className="min-w-0 border border-white/[.08] bg-[#0b1017] p-4 sm:p-5"><h2 className="text-sm font-semibold text-white">Accepted terms</h2><p className="mt-1 text-xs text-white/40">{agreement.serviceType} · project {agreement.status.replace(/_/g, ' ')}</p>{agreement.quoteVersions[0] ? <p className="mt-4 text-xs text-white/65">Version {agreement.quoteVersions[0].version} accepted {agreement.quoteVersions[0].acceptedAt ? new Date(agreement.quoteVersions[0].acceptedAt).toLocaleDateString() : 'on an unrecorded date'}.</p> : <p className="mt-4 text-xs text-white/45">No accepted quote version is linked.</p>}{scope && <div className="mt-4 border-t border-white/[.07] pt-4"><p className="text-[10px] font-semibold uppercase tracking-wide text-white/40">Scope summary</p><p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-white/65">{scope}</p></div>}<button type="button" onClick={() => openProject(agreement.id)} className="mt-5 inline-flex min-h-9 items-center gap-2 border border-white/10 px-3 text-xs font-semibold text-white/70 hover:bg-white/[.04]">Open project <ArrowUpRight className="h-3 w-3"/></button></article>
          <article className="min-w-0 border border-white/[.08] bg-[#0b1017] p-4 sm:p-5"><h2 className="text-sm font-semibold text-white">Invoices and payments</h2><p className="mt-1 text-xs text-white/40">Invoices linked to this project agreement.</p>{linkedInvoices.length ? <div className="mt-3 divide-y divide-white/[.06]">{linkedInvoices.map(invoice => <button type="button" key={invoice.id} onClick={() => openRecord('invoice', invoice.id)} className="flex w-full items-center justify-between gap-3 py-3 text-left hover:bg-white/[.025]"><span className="min-w-0"><span className="block truncate text-xs font-semibold text-white">{invoice.invoiceNumber}</span><span className="mt-1 block text-[10px] capitalize text-white/40">{invoice.status} · {new Date(invoice.issuedAt).toLocaleDateString()}</span></span><span className="shrink-0 text-xs font-semibold text-white">{money(invoice.amountMinor, invoice.currency)}</span></button>)}</div> : <p className="mt-4 text-xs text-white/45">No invoices have been issued for this project.</p>}</article></section>
      </>);
    }
  }
  return <div className="animate-fade-in space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[.08] pb-5"><div><p className="text-[10px] font-semibold uppercase tracking-[.14em] text-sky-200/70">Business · Billing</p><h1 className="mt-2 text-2xl font-semibold text-white">Billing & Agreements</h1><p className="mt-1 max-w-2xl text-xs leading-5 text-white/45">Follow client terms, issued invoices, and verified payments from the same records shown in their workspace.</p></div><button type="button" onClick={() => void load()} disabled={loading} className="inline-flex min-h-10 items-center gap-2 border border-white/10 px-3 text-xs font-semibold text-white/65 hover:bg-white/[.04] disabled:opacity-50"><RefreshCw className={'h-3.5 w-3.5 ' + (loading ? 'animate-spin' : '')}/>Refresh</button></header>
    {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border border-rose-300/20 bg-rose-300/[.04] px-4 py-3 text-xs text-rose-100">{error}<button type="button" onClick={() => void load()} className="underline underline-offset-4">Retry</button></div>}
    <section className={`grid gap-3 ${responsive.metrics}`}><article className="border border-white/[.08] bg-white/[.02] p-4"><p className="flex items-center gap-2 text-[10px] font-medium text-white/45"><FileText className="h-3.5 w-3.5 text-sky-200"/>Agreements awaiting client</p><p className="mt-3 text-2xl font-semibold text-white">{awaitingAgreement}</p><p className="mt-1 text-[10px] text-white/38">Sent terms not yet confirmed</p></article><article className="border border-white/[.08] bg-white/[.02] p-4"><p className="flex items-center gap-2 text-[10px] font-medium text-white/45"><Clock3 className="h-3.5 w-3.5 text-amber-200"/>Invoices requiring payment</p><p className="mt-3 text-xl font-semibold text-amber-100">{invoices.filter(item => ['open', 'processing', 'overdue'].includes(item.status)).length}</p><p className="mt-1 text-[10px] text-white/38">{groupedMoney(invoices.filter(item => ['open', 'processing', 'overdue'].includes(item.status)))} outstanding, in original currencies</p></article><article className={`border border-white/[.08] bg-white/[.02] p-4 ${responsive.finalMetric}`}><p className="flex items-center gap-2 text-[10px] font-medium text-white/45"><Wallet className="h-3.5 w-3.5 text-emerald-200"/>Verified invoice value</p><p className="mt-3 text-xl font-semibold text-emerald-100">{invoices.filter(item => item.status === 'paid').length} paid invoices</p><p className="mt-1 break-words text-[10px] text-white/38">{groupedMoney(invoices.filter(item => item.status === 'paid'))} · verified records only</p></article></section>
    <section className="min-w-0 border border-white/[.08] bg-[#0b1017]"><div className={`flex min-w-0 flex-col gap-3 border-b border-white/[.07] p-3 ${responsive.toolbar} sm:p-4`}><div role="tablist" aria-label="Billing records" className="flex w-fit max-w-full shrink-0 border border-white/[.08] p-1"><button role="tab" aria-selected={section === 'agreements'} onClick={() => {setSection('agreements');setFilter('all');}} className={'min-h-9 px-3 text-xs font-semibold ' + (section === 'agreements' ? 'bg-sky-200/10 text-sky-100' : 'text-white/45')}>Agreements <span className="ml-1 opacity-60">{agreements.length}</span></button><button role="tab" aria-selected={section === 'invoices'} onClick={() => {setSection('invoices');setFilter('all');}} className={'min-h-9 px-3 text-xs font-semibold ' + (section === 'invoices' ? 'bg-sky-200/10 text-sky-100' : 'text-white/45')}>Invoices <span className="ml-1 opacity-60">{invoices.length}</span></button></div><div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] gap-2"><label className="relative min-w-0"><Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/35"/><input aria-label="Search billing records" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search client or record" className="h-10 w-full min-w-0 border border-white/10 bg-black/20 pl-9 pr-3 text-xs text-white outline-none placeholder:text-white/35 focus:border-sky-200/30"/></label><select aria-label="Filter billing status" value={filter} onChange={event => setFilter(event.target.value)} className="h-10 max-w-32 border border-white/10 bg-[#10151d] px-2 text-xs text-white outline-none"><option value="all">All status</option>{(section === 'invoices' ? ['open','processing','paid','overdue','void'] : ['pending','sent','confirmed']).map(value => <option key={value} value={value}>{value}</option>)}</select></div></div>
    {loading ? <div className="space-y-3 p-4"><div className="h-16 animate-pulse bg-white/[.03]"/><div className="h-16 animate-pulse bg-white/[.03]"/><p className="text-center text-xs text-white/40">Loading billing records…</p></div> : rows.length === 0 ? <div className="px-5 py-16 text-center"><CircleAlert className="mx-auto h-6 w-6 text-white/25"/><p className="mt-3 text-sm font-medium text-white/70">No matching {section}</p><p className="mt-1 text-xs text-white/40">{section === 'agreements' ? 'Agreements appear here when project terms are sent or accepted.' : 'Invoices appear here when a payment request is issued.'}</p></div> : <div className="divide-y divide-white/[.06]">{section === 'invoices' ? visibleInvoices.map(invoice => <button key={invoice.id} type="button" onClick={() => openRecord('invoice', invoice.id)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 px-4 py-4 text-left transition hover:bg-white/[.025] xl:grid-cols-[minmax(0,1fr)_minmax(120px,.55fr)_minmax(110px,.45fr)_auto] xl:items-center"><span className="col-span-2 min-w-0 xl:col-span-1"><span className="flex flex-wrap items-center gap-2"><span className="truncate text-sm font-semibold text-white">{invoice.description}</span><span className={'border px-2 py-1 text-[9px] font-semibold ' + (stateTone[invoice.status] || stateTone.open)}>{invoice.status}</span></span><span className="mt-1 block truncate text-[11px] text-white/42">{invoice.user?.name || 'Client'} · {invoice.user?.email || 'No email'} · {invoice.invoiceNumber}</span><span className="mt-1 block text-[10px] text-white/35">{invoice.serviceType} · {invoice.stage.replace(/_/g,' ')}</span></span><span className="col-start-1 self-center text-xs text-white/55">Issued {new Date(invoice.issuedAt).toLocaleDateString()}<br/><span className="text-[10px] text-white/35">Due {invoice.dueAt ? new Date(invoice.dueAt).toLocaleDateString() : 'on request'}</span></span><span className="col-start-2 row-start-2 self-center text-right text-sm font-semibold text-white xl:row-auto">{money(invoice.amountMinor, invoice.currency)}</span><ChevronRight className="hidden h-4 w-4 text-white/35 xl:block"/></button>) : visibleAgreements.map(agreement => {const total=Number(agreement.totalAgreedAmount || agreement.quotedAmount || 0); return <button key={agreement.id} type="button" onClick={() => openRecord('agreement', agreement.id)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 px-4 py-4 text-left transition hover:bg-white/[.025] xl:grid-cols-[minmax(0,1fr)_minmax(130px,.55fr)_minmax(110px,.45fr)_auto] xl:items-center"><span className="col-span-2 min-w-0 xl:col-span-1"><span className="flex flex-wrap items-center gap-2"><span className="truncate text-sm font-semibold text-white">{agreement.businessName || agreement.title}</span><span className={'border px-2 py-1 text-[9px] font-semibold ' + (stateTone[agreement.paymentAgreementStatus] || stateTone.pending)}>{agreement.paymentAgreementStatus}</span></span><span className="mt-1 block truncate text-[11px] text-white/42">{agreement.user.name} · {agreement.user.email}</span><span className="mt-1 block text-[10px] capitalize text-white/35">{agreement.serviceType} · project {agreement.status.replace(/_/g,' ')}</span></span><span className="col-start-1 self-center text-xs text-white/55">{agreement.paymentAgreementType?.replace(/_/g,' ') || 'Payment terms'}<br/><span className="text-[10px] text-white/35">Due {agreement.paymentDueDate ? new Date(agreement.paymentDueDate).toLocaleDateString() : 'No due date'}</span></span><span className="col-start-2 row-start-2 self-center text-right text-sm font-semibold text-white xl:row-auto">{total ? `${agreement.quoteCurrency} ${total.toLocaleString()}` : 'Amount not set'}</span><ChevronRight className="hidden h-4 w-4 text-white/35 xl:block"/></button>})}</div>}
    </section>
  </div>;
}

function SectionHeader({ title, detail }: { title: string; detail: string }) {
  return (
  <div className="border-b border-white/12 pb-4">
  <p className="text-[9px] font-semibold text-white/42">{title}</p>
  <p className="mt-2 max-w-2xl text-sm leading-6 text-white/42">{detail}</p>
  </div>
  );
}

function TierPill({ valueText }: { valueText: string }) {
  return (
  <span className="inline-flex items-center border border-white/12 px-2.5 py-1 text-[8px] font-semibold text-white/68">
  {valueText}
  </span>
  );
}

function MetaBlock({ title, valueText }: { title: string; valueText: string }) {
  return (
  <div>
  <p className={label}>{title}</p>
  <p className={value}>{valueText}</p>
  </div>
  );
}

function ActionButton({
  children,
  onClick,
  tone = 'default',
  disabled,
  title,
}: {
  children: ReactNode;
  onClick: () => void;
  tone?: 'default' | 'green' | 'blue' | 'danger';
  disabled?: boolean;
  title?: string;
}) {
  const toneClass =
  tone === 'green'
  ? 'text-expert-green hover:border-expert-green/35'
  : tone === 'blue'
  ? 'text-ai-blue hover:border-ai-blue/35'
  : tone === 'danger'
  ? 'text-red-300 hover:border-red-500/35'
  : 'text-white/76 hover:border-white/30 hover:text-white';

  return (
  <button
  type="button"
  onClick={onClick}
  disabled={disabled}
  title={title}
  className={`inline-flex min-h-9 items-center gap-2 border border-white/12 px-2.5 py-1.5 text-[9px] font-semibold transition disabled:opacity-50 ${toneClass}`}
  >
  {children}
  </button>
  );
}

export default function AdminBilling({
  view,
  subscriptions,
  reviewProjects,
  searchTerm,
  setSearchTerm,
  filterStatus,
  setFilterStatus,
  selectedSubscriptionForEditor,
  setSelectedSubscriptionForEditor,
  isSystemWorking,
  onTriggerAIGeneration,
  onSuspendSubscription,
  onDeleteSubscription,
  onUpdateReview,
  onCompleteReview,
  onDeploySite,
  onOpenProjectRequest,
  sidebarExpanded,
}: AdminBillingProps) {
  const router = useRouter();

  if (String(view) === 'subscriptions') return <BillingCenter onOpenProjectRequest={onOpenProjectRequest} sidebarExpanded={sidebarExpanded ?? true} />;

  if (selectedSubscriptionForEditor) {
  return (
  <div className="animate-fade-in">
  <button
  type="button"
  onClick={() => setSelectedSubscriptionForEditor(null)}
  className="mb-6 inline-flex items-center gap-2 text-[10px] font-semibold text-white/42 transition hover:text-white"
  >
  <ChevronRight className="h-3.5 w-3.5 rotate-180" />
  Back to list
  </button>
  <TemplateEditor subscriptionId={selectedSubscriptionForEditor} onClose={() => setSelectedSubscriptionForEditor(null)} />
  </div>
  );
  }

  if (view === 'subscriptions') {
  const filtered = subscriptions
  .filter((sub) =>
  (filterStatus === 'ALL' || sub.tier === filterStatus)
  && (
  (sub.customName || sub.siteName || '').toLowerCase().includes(searchTerm.toLowerCase())
  || (sub.user?.name || '').toLowerCase().includes(searchTerm.toLowerCase())
  || (sub.id || '').toLowerCase().includes(searchTerm.toLowerCase())
  ),
  )
  .sort((a, b) => (tierRank[a.tier] || 99) - (tierRank[b.tier] || 99) || (a.customName || a.siteName || '').localeCompare(b.customName || b.siteName || ''));

  return (
  <div className="animate-fade-in space-y-7">
  <SectionHeader
  title="Site Management"
  detail={`${subscriptions.filter((s) => s.status === 'active').length} active of ${subscriptions.length} deployments`}
  />

  <div className="border-b border-white/10 pb-4">
  <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:gap-4">
  <label className="relative min-w-0 flex-1">
  <span className="mb-2 block text-[9px] font-semibold text-white/28">Search</span>
  <Search className="pointer-events-none absolute left-0 top-[2.15rem] h-3.5 w-3.5 text-white/28" />
  <input
  type="text"
  placeholder="Search deployments"
  value={searchTerm}
  onChange={(e) => setSearchTerm(e.target.value)}
  className="min-h-11 w-full border border-white/12 bg-[#0A0C10] py-2.5 pl-6 pr-4 text-[11px] font-semibold text-white outline-none transition placeholder:text-white/24 focus:border-white/22 focus:ring-0"
  />
  </label>

  <label className="relative min-w-[12rem] lg:w-48">
  <span className="mb-2 block text-[9px] font-semibold text-white/28">Tier</span>
  <select
  value={filterStatus}
  onChange={(e) => setFilterStatus(e.target.value)}
  className="min-h-11 w-full appearance-none border border-white/12 bg-[#0A0C10] px-3 py-2.5 text-[11px] font-semibold text-white outline-none transition focus:border-white/22 focus:ring-0"
  >
  <option value="ALL">All tiers</option>
  <option value="ai_foundation">AI foundation</option>
  <option value="pro_enhancement">Pro enhancement</option>
  <option value="enterprise">Enterprise</option>
  </select>
  </label>
  </div>
  </div>

  <div className="border-y border-white/20">
  <div className="hidden grid-cols-12 gap-4 border-b border-white/20 px-4 py-2.5 text-[8px] font-semibold text-white/28 xl:grid">
  <div className="col-span-7">Deployment</div>
  <div className="col-span-2">Billing</div>
  <div className="col-span-3 text-right">View details</div>
  </div>
  {filtered.length === 0 ? (
  <p className="py-16 text-center text-sm text-white/34">No deployments match these filters.</p>
  ) : (
  <div className="divide-y divide-white/20">
  {filtered.map((sub, i) => {
  const currentPaymentLabel = sub.paymentStatus || 'UNKNOWN';
  const tierLabel = sub.tier?.replace(/_/g, ' ');
  const tierNumber = tierRank[sub.tier] || i + 1;

  return (
  <div key={sub.id || i} className="px-4 py-4">
  <button
  type="button"
  onClick={() => router.push(`/admin/subscriptions/${sub.id}`)}
  className="grid w-full grid-cols-1 gap-4 text-left transition hover:bg-white/[0.01] xl:grid-cols-[minmax(0,1fr)_170px_170px] xl:items-center"
  >
  <div className="min-w-0">
  <div className="flex flex-wrap items-center gap-3">
  <span className={label}>ID {(sub.id || '').slice(0, 8)}</span>
  <span className={`text-[10px] font-semibold ${sub.status === 'active' ? 'text-expert-green' : 'text-amber-300'}`}>{sub.status}</span>
  {!sub.isCurrent && <span className="text-[8px] font-semibold text-white/34">Previous</span>}
  </div>

  <h3 className="mt-1.5 truncate text-[17px] font-semibold text-white">{sub.customName || sub.siteName}</h3>
  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm leading-6 text-white/42">
  <span>Client {sub.user?.name || 'Guest'}</span>
  <span className="text-white/24">&middot;</span>
  <span>{tierLabel}</span>
  <span className="text-white/24">&middot;</span>
  <span>Tier {tierNumber}</span>
  </div>
  </div>

  <div className="min-h-full xl:border-l xl:border-white/20 xl:pl-4">
  <p className={label}>Billing</p>
  <p className={`mt-2 text-[15px] font-semibold ${currentPaymentLabel === 'PAID' ? 'text-expert-green' : 'text-amber-300'}`}>{currentPaymentLabel}</p>
  <p className="mt-2 text-sm leading-6 text-white/40">Latest commercial state for this deployment.</p>
  </div>

  <div className="flex items-center justify-end gap-2 self-stretch xl:border-l xl:border-white/20 xl:pl-4">
  <span className="text-[10px] font-semibold text-amber-300/80">Open</span>
  <ChevronRight className="h-4 w-4 text-amber-300/80 transition group-hover:translate-x-0.5" />
  </div>
  </button>
  </div>
  );
  })}
  </div>
  )}
  </div>
  </div>
  );
  }

  const filteredReview = reviewProjects.filter(
  (p) =>
  (p.customName || p.siteName || '').toLowerCase().includes(searchTerm.toLowerCase())
  || (p.user?.name || '').toLowerCase().includes(searchTerm.toLowerCase())
  || (p.domain || '').toLowerCase().includes(searchTerm.toLowerCase()),
  );

  return (
  <div className="animate-fade-in space-y-6">
  <SectionHeader
  title="Review Queue"
  detail={`${reviewProjects.length} pending review${reviewProjects.length === 1 ? '' : 's'}`}
  />

  <div className="border-b border-white/10 pb-4">
  <label className="relative block lg:w-[28rem]">
  <span className="mb-2 block text-[9px] font-semibold text-white/28">Search</span>
  <Search className="pointer-events-none absolute left-0 top-[2.15rem] h-3.5 w-3.5 text-white/28" />
  <input
  type="text"
  placeholder="Search projects"
  value={searchTerm}
  onChange={(e) => setSearchTerm(e.target.value)}
  className="min-h-11 w-full border border-white/12 bg-[#0A0C10] py-2.5 pl-6 pr-4 text-[11px] font-semibold text-white outline-none transition placeholder:text-white/24 focus:border-white/22 focus:ring-0"
  />
  </label>
  </div>

  {filteredReview.length === 0 ? (
  <div className="border-y border-white/10 py-20 text-center">
  <Eye className="mx-auto mb-4 h-8 w-8 text-white/15" />
  <p className="text-[10px] font-semibold text-white/34">No projects currently awaiting review</p>
  </div>
  ) : (
  <div className="border-y border-white/30">
  <div className="hidden grid-cols-12 gap-4 border-b border-white/30 px-5 py-3 text-[8px] font-semibold text-white/28 xl:grid">
  <div className="col-span-7">Project</div>
  <div className="col-span-2">Review</div>
  <div className="col-span-3 text-right">Actions</div>
  </div>
  <div className="divide-y divide-white/30">
  {filteredReview.map((project, i) => (
  <div key={project.id || i} className="px-5 py-6">
  <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_240px_220px] xl:items-stretch">
  <div className="min-w-0">
  <div className="flex items-start justify-between gap-3">
  <div className="min-w-0">
  <h3 className="truncate text-[16px] font-semibold text-white">{project.domain || 'no-domain.sitemendr.com'}</h3>
  <p className="mt-1 text-[10px] font-semibold text-white/34">{project.tier?.replace(/_/g, ' ')}</p>
  </div>
  <span className={`shrink-0 text-[9px] font-semibold ${project.status === 'active' ? 'text-expert-green' : 'text-amber-300'}`}>{project.status}</span>
  </div>

  <div className="mt-4 grid grid-cols-1 gap-2.5 border-t border-white/30 pt-3.5 sm:grid-cols-3">
  <MetaBlock title="Owner" valueText={project.user?.email || 'Unknown'} />
  <MetaBlock title="Requested" valueText={new Date(project.createdAt || Date.now()).toLocaleDateString()} />
  <MetaBlock title="Revisions" valueText={`${project.revisionCount ?? 0}`} />
  </div>
  </div>

  <div className="min-h-full xl:border-l xl:border-white/30 xl:pl-5">
  <label className="mb-2 block text-[8px] font-semibold text-white/28">Review notes</label>
  <textarea
  defaultValue={project.reviewNotes || ''}
  onBlur={(e) => {
  if (e.target.value !== (project.reviewNotes || '')) onUpdateReview(project.id, e.target.value);
  }}
  className="h-20 w-full resize-none border border-white/12 bg-[#0A0C10] px-3 py-3 text-[10px] leading-5 text-white outline-none transition placeholder:text-white/24 focus:border-ai-blue/40 focus:ring-0"
  placeholder="Leave concise feedback..."
  />
  </div>

  <div className="flex min-h-full flex-wrap gap-2 xl:justify-end xl:pt-1 xl:border-l xl:border-white/30 xl:pl-5">
  <ActionButton
  onClick={() => window.open(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/preview/${project.id}`, '_blank')}
  >
  <Eye size={12} />
  Preview
  </ActionButton>
  <ActionButton onClick={() => onCompleteReview(project.id)} tone="green">
  Complete review
  </ActionButton>
  <ActionButton onClick={() => setSelectedSubscriptionForEditor(project.id)}>
  Edit template
  </ActionButton>
  <ActionButton onClick={() => onDeploySite(project.id)} tone="blue">
  Deploy live
  </ActionButton>
  </div>
  </div>
  </div>
  ))}
  </div>
  </div>
  )}
  </div>
  );
}


