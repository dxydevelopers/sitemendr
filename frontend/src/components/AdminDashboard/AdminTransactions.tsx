'use client';

import { useEffect, useState, useCallback } from 'react';
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, CircleDashed, CreditCard, Search, ChevronDown, SlidersHorizontal, RefreshCw, X } from 'lucide-react';
import { apiClient } from '@/lib/api';

interface Transaction {
  id: string;
  reference: string;
  amount: number;
  currency: string;
  status: string;
  serviceType: string;
  description: string;
  gateway: string;
  createdAt: string;
  payer: { id: string; name: string; email: string } | null;
  channel: string;
  cardType: string | null;
  last4: string | null;
  bank: string | null;
}

const formatAmount = (amountInSubunits: number, currency: string) =>
  `${currency} ${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format((amountInSubunits || 0) / 100)}`;

const statusTone: Record<string, string> = {
  completed: 'border-emerald-300/20 bg-emerald-300/[.06] text-emerald-200',
  success: 'border-emerald-300/20 bg-emerald-300/[.06] text-emerald-200',
  pending: 'border-amber-300/20 bg-amber-300/[.06] text-amber-100',
  failed: 'border-rose-300/20 bg-rose-300/[.06] text-rose-200',
  superseded: 'border-white/10 bg-white/[.025] text-white/45',
};

const statusIcon = (status: string) => {
  if (status === 'completed' || status === 'success') return <CheckCircle2 className="h-3.5 w-3.5" />;
  if (status === 'pending') return <CircleDashed className="h-3.5 w-3.5" />;
  if (status === 'failed') return <AlertTriangle className="h-3.5 w-3.5" />;
  return <CreditCard className="h-3.5 w-3.5" />;
};

export default function AdminTransactions({ sidebarExpanded = true }: { sidebarExpanded?: boolean }) {
  const responsive = sidebarExpanded
    ? { filterGrid: 'md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_10rem_10rem] xl:items-end', searchSpan: 'md:col-span-2 xl:col-span-1', tableGrid: 'xl:grid-cols-12 xl:gap-4', header: 'xl:grid', payer: 'xl:col-span-4', reference: 'xl:col-span-2', amount: 'xl:col-span-2', date: 'xl:col-span-3', arrow: 'xl:block' }
    : { filterGrid: 'md:grid-cols-[minmax(0,1fr)_10rem_10rem] md:items-end', searchSpan: '', tableGrid: 'md:grid-cols-12 md:gap-4', header: 'md:grid', payer: 'md:col-span-4', reference: 'md:col-span-2', amount: 'md:col-span-2', date: 'md:col-span-3', arrow: 'md:block' };
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [serviceTypeFilter, setServiceTypeFilter] = useState('ALL');
  const [openMenu, setOpenMenu] = useState<'status' | 'type' | null>(null);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 25, total: 0, totalPages: 1 });
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);

  const loadTransactions = useCallback(async () => {
  setLoading(true);
  setError('');
  try {
  const res = await apiClient.getTransactions({
  page,
  limit: 25,
  status: statusFilter,
  serviceType: serviceTypeFilter,
  search: searchTerm || undefined,
  });
  if (res.success) {
  setTransactions(res.data as Transaction[]);
  setPagination(res.pagination);
  } else {
  setError('message' in res && typeof res.message === 'string' ? res.message : 'Transactions could not be loaded.');
  }
  } catch (err) {
  console.error('Failed to load transactions:', err);
  setError(err instanceof Error ? err.message : 'Transactions could not be loaded.');
  } finally {
  setLoading(false);
  setHasLoaded(true);
  }
  }, [page, statusFilter, serviceTypeFilter, searchTerm]);

  useEffect(() => {
  const timeout = setTimeout(loadTransactions, searchTerm ? 400 : 0);
  return () => clearTimeout(timeout);
  }, [loadTransactions, searchTerm]);

  useEffect(() => {
  setPage(1);
  }, [statusFilter, serviceTypeFilter, searchTerm]);

  useEffect(() => {
  const handleClickOutside = () => setOpenMenu(null);
  window.addEventListener('click', handleClickOutside);
  return () => window.removeEventListener('click', handleClickOutside);
  }, []);

  if (selectedTransaction) {
  const tx = selectedTransaction;
  const detailRows = [
  ['Payment reference', tx.reference],
  ['Service', tx.serviceType?.replace(/_/g, ' ') || 'Not recorded'],
  ['Description', tx.description || 'Not recorded'],
  ['Gateway', tx.gateway || 'Not recorded'],
  ['Payment channel', tx.cardType ? `${tx.cardType} ending in ${tx.last4 || '—'}` : tx.channel?.replace(/_/g, ' ') || 'Not recorded'],
  ['Bank', tx.bank || 'Not provided'],
  ['Date and time', new Date(tx.createdAt).toLocaleString()],
  ];
  return <div className="animate-fade-in mx-auto w-full max-w-5xl space-y-6">
  <header className="border-b border-white/10 pb-5"><button type="button" onClick={() => setSelectedTransaction(null)} className="mb-4 inline-flex min-h-9 items-center gap-2 text-xs font-semibold text-white/55 transition hover:text-white"><ChevronLeft className="h-4 w-4"/>Back to transactions</button><p className="text-[10px] font-semibold uppercase tracking-[.14em] text-sky-200/70">Business · Finance · Transaction</p><div className="mt-2 flex min-w-0 flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h1 className="break-all font-mono text-xl font-semibold text-white sm:text-2xl">{tx.reference}</h1><p className="mt-1 break-words text-sm text-white/50">{tx.description || 'Payment record'}</p></div><span className={`inline-flex shrink-0 items-center gap-2 border px-3 py-2 text-xs font-semibold capitalize ${statusTone[tx.status] || 'border-white/10 bg-white/[.025] text-white/50'}`}>{statusIcon(tx.status)}{tx.status}</span></div></header>
  <section className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(260px,.8fr)]"><article className="border border-white/[.08] bg-[#0b1017] p-5 sm:p-6"><p className="text-xs font-medium text-white/45">Transaction amount</p><p className="mt-2 break-words text-3xl font-semibold tracking-tight text-white sm:text-4xl">{formatAmount(tx.amount, tx.currency)}</p><p className="mt-3 text-xs leading-5 text-white/45">{tx.status === 'completed' || tx.status === 'success' ? 'Payment was recorded as successful.' : tx.status === 'pending' ? 'This payment is still pending.' : tx.status === 'failed' ? 'This payment attempt failed.' : 'Review the recorded transaction status and gateway details.'}</p></article><article className="border border-white/[.08] bg-[#0b1017] p-5 sm:p-6"><p className="text-xs font-semibold text-white/75">Payer</p><p className="mt-3 break-words text-base font-semibold text-white">{tx.payer?.name || 'Unknown payer'}</p><p className="mt-1 break-all text-sm text-white/45">{tx.payer?.email || 'No email recorded'}</p></article></section>
  <section className="border border-white/[.08] bg-[#0b1017] px-4 sm:px-6"><h2 className="border-b border-white/[.07] py-4 text-sm font-semibold text-white">Transaction details</h2><dl className="divide-y divide-white/[.06]">{detailRows.map(([label, value]) => <div key={label} className="grid gap-1 py-3 sm:grid-cols-[minmax(160px,.6fr)_minmax(0,1.4fr)] sm:gap-4"><dt className="text-xs text-white/40">{label}</dt><dd className="break-words text-sm capitalize text-white/75 [overflow-wrap:anywhere]">{value}</dd></div>)}</dl></section>
  </div>;
  }

  return (
  <div className="animate-fade-in space-y-5">
  <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
  <div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-[.14em] text-sky-200/70">Business · Finance</p><h1 className="mt-2 text-2xl font-semibold text-white">Transactions</h1><p className="mt-1 max-w-2xl text-xs leading-5 text-white/45">Review payment attempts, their status, and the client or service they belong to.</p></div>
  <div className="flex shrink-0 items-center gap-2">{loading && hasLoaded && <span className="text-xs text-white/45">Updating…</span>}<span className="border border-white/10 bg-white/[.02] px-3 py-2 text-xs font-medium text-white/60">{pagination.total.toLocaleString()} records</span><button type="button" onClick={() => void loadTransactions()} disabled={loading} aria-label="Refresh transactions" className="grid h-9 w-9 place-items-center border border-white/10 text-white/55 transition hover:bg-white/[.04] hover:text-white disabled:opacity-50"><RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}/></button></div>
  </header>

  <section className="border-b border-white/10 pb-4"><div className={`grid min-w-0 gap-3 ${responsive.filterGrid}`}>
  <label className={`relative ${responsive.searchSpan}`}>
  <span className="mb-2 flex items-center gap-2 text-[11px] font-medium text-white/50">
  <Search className="h-3 w-3" />
  Search
  </span>
  <Search className="pointer-events-none absolute left-3 top-[2.4rem] h-3.5 w-3.5 text-white/28" />
  <input
  type="text"
  placeholder="Search name, email, reference..."
  value={searchTerm}
  onChange={(e) => setSearchTerm(e.target.value)}
  className="min-h-10 w-full min-w-0 border border-white/12 bg-[#0A0C10] py-2.5 pl-9 pr-4 text-xs font-medium text-white outline-none transition placeholder:text-white/30 focus:border-sky-200/30"
  />
  </label>

  <div className="relative">
  <span className="mb-2 flex items-center gap-2 text-[11px] font-medium text-white/50">
  <SlidersHorizontal className="h-3 w-3" />
  Status
  </span>
  <button
  type="button"
  onClick={(e) => {
  e.stopPropagation();
  setOpenMenu(openMenu === 'status' ? null : 'status');
  }}
  className="flex min-h-10 w-full items-center justify-between border border-white/12 bg-[#0A0C10] px-3 py-2.5 text-left text-xs font-medium text-white transition hover:border-white/20"
  >
  <span>{statusFilter === 'ALL' ? 'All status' : statusFilter}</span>
  <ChevronDown className="h-4 w-4 text-white/28" />
  </button>
  {openMenu === 'status' && (
  <div className="absolute left-0 right-0 top-[calc(100%+0.5rem)] z-20 overflow-hidden border border-white/12 bg-[#0A0C10] shadow-2xl shadow-black/40">
  {[
  ['ALL', 'All status'],
  ['completed', 'Completed'],
  ['pending', 'Pending'],
  ['failed', 'Failed'],
  ['superseded', 'Superseded'],
  ].map(([value, label]) => (
  <button
  key={value}
  type="button"
  onClick={(e) => {
  e.stopPropagation();
  setStatusFilter(value);
  setOpenMenu(null);
  }}
  className="block w-full px-3 py-2 text-left text-[11px] font-semibold text-white/72 transition hover:bg-white/[0.04] hover:text-white"
  >
  {label}
  </button>
  ))}
  </div>
  )}
  </div>

  <div className="relative">
  <span className="mb-2 flex items-center gap-2 text-[11px] font-medium text-white/50">
  <SlidersHorizontal className="h-3 w-3" />
  Type
  </span>
  <button
  type="button"
  onClick={(e) => {
  e.stopPropagation();
  setOpenMenu(openMenu === 'type' ? null : 'type');
  }}
  className="flex min-h-10 w-full items-center justify-between border border-white/12 bg-[#0A0C10] px-3 py-2.5 text-left text-xs font-medium text-white transition hover:border-white/20"
  >
  <span>{serviceTypeFilter === 'ALL' ? 'All types' : serviceTypeFilter.replace(/_/g, ' ')}</span>
  <ChevronDown className="h-4 w-4 text-white/28" />
  </button>
  {openMenu === 'type' && (
  <div className="absolute left-0 right-0 top-[calc(100%+0.5rem)] z-20 overflow-hidden border border-white/12 bg-[#0A0C10] shadow-2xl shadow-black/40">
  {[
  ['ALL', 'All types'],
  ['build', 'Build'],
  ['performance', 'Performance'],
  ['repair', 'Repair'],
  ['care', 'Care'],
  ['addon', 'Add-on'],
  ].map(([value, label]) => (
  <button
  key={value}
  type="button"
  onClick={(e) => {
  e.stopPropagation();
  setServiceTypeFilter(value);
  setOpenMenu(null);
  }}
  className="block w-full px-3 py-2 text-left text-[11px] font-semibold text-white/72 transition hover:bg-white/[0.04] hover:text-white"
  >
  {label}
  </button>
  ))}
  </div>
  )}
  </div>
  </div>
  {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border border-rose-300/20 bg-rose-300/[.04] px-4 py-3 text-xs text-rose-100"><span className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 shrink-0"/>{error}</span><button type="button" onClick={() => void loadTransactions()} className="inline-flex items-center gap-1 font-semibold underline underline-offset-4">Retry</button></div>}
  </section>

  <section className="border-t border-white/[.08]">
  {transactions.length > 0 && <div className={`hidden grid-cols-12 gap-4 border-b border-white/[.08] px-4 py-3 text-[10px] font-medium text-white/40 ${responsive.header}`}><span className={`col-span-4 ${responsive.payer}`}>Payer</span><span className={`col-span-2 ${responsive.reference}`}>Reference</span><span className={`col-span-2 ${responsive.amount}`}>Amount</span><span className={`col-span-3 text-right ${responsive.date}`}>Date</span><span className="col-span-1"/></div>}
  {loading && !hasLoaded ? (
  <div className="space-y-3 py-6" aria-label="Loading transactions"><div className="h-16 animate-pulse bg-white/[.03]"/><div className="h-16 animate-pulse bg-white/[.03]"/><div className="h-16 animate-pulse bg-white/[.03]"/><p className="text-center text-[10px] text-white/40">Loading transactions...</p></div>
  ) : error && transactions.length === 0 ? null : transactions.length === 0 ? (
  <div className="border border-dashed border-white/10 px-5 py-16 text-center">
  <CreditCard className="mx-auto mb-4 h-8 w-8 text-white/20" />
  <p className="text-sm font-semibold text-white/70">No transactions match these filters</p>
  <p className="mt-1 text-xs text-white/40">Try a different search or clear the active filters.</p>
  {(searchTerm || statusFilter !== 'ALL' || serviceTypeFilter !== 'ALL') && <button type="button" onClick={() => {setSearchTerm('');setStatusFilter('ALL');setServiceTypeFilter('ALL');}} className="mt-4 inline-flex min-h-9 items-center gap-2 border border-white/10 px-3 text-xs font-semibold text-white/65 hover:bg-white/[.04]"><X className="h-3.5 w-3.5"/>Clear filters</button>}
  </div>
  ) : (
  <div className="divide-y divide-white/[.07]">
  {transactions.map((tx) => (
  <article key={tx.id} role="button" tabIndex={0} onClick={() => setSelectedTransaction(tx)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelectedTransaction(tx); } }} className={`group grid w-full min-w-0 cursor-pointer grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-3 px-2 py-4 text-left transition hover:bg-white/[.025] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-sky-200/50 sm:px-4 ${responsive.tableGrid}`}>
  <div className={`col-span-3 min-w-0 ${responsive.payer}`}>
  <div className="flex flex-wrap items-center gap-2">
  <p className="min-w-0 break-words text-sm font-semibold text-white">{tx.payer?.name || 'Unknown'}</p>
  <span className={`inline-flex shrink-0 items-center gap-1 border px-2 py-1 text-[10px] font-semibold capitalize ${statusTone[tx.status] || 'border-white/10 bg-white/[.025] text-white/50'}`}>
  {statusIcon(tx.status)}
  {tx.status}
  </span>
  </div>
  <p className="mt-1 break-all text-xs text-white/45">{tx.payer?.email || '—'}</p>
  <div className="mt-3 flex flex-wrap gap-2">
  <span className="inline-flex items-center border border-white/10 bg-white/[.02] px-2.5 py-1 text-[10px] font-medium capitalize text-white/60">
  {tx.serviceType?.replace(/_/g, ' ')}
  </span>
  <span className="inline-flex items-center border border-white/10 bg-white/[.02] px-2.5 py-1 text-[10px] font-medium capitalize text-white/60">
  {tx.cardType ? `${tx.cardType} •••• ${tx.last4 || ''}` : tx.channel?.replace(/_/g, ' ')}
  </span>
  {tx.bank && (
  <span className="inline-flex items-center border border-white/10 bg-white/[.02] px-2.5 py-1 text-[10px] font-medium text-white/50">
  {tx.bank}
  </span>
  )}
  </div>
  </div>

  <div className={`col-span-1 grid min-w-0 gap-1 ${responsive.reference}`}>
  <p className="text-[11px] font-medium text-white/45">Reference</p>
  <p className="truncate font-mono text-[10px] font-medium text-sky-200 xl:break-all xl:text-xs">{tx.reference}</p>
  </div>

  <div className={`col-span-1 grid min-w-0 gap-1 ${responsive.amount}`}>
  <p className="text-[11px] font-medium text-white/45">Amount</p>
  <p className="break-words text-sm font-semibold text-white">{formatAmount(tx.amount, tx.currency)}</p>
  </div>

  <div className={`col-span-1 flex min-w-0 items-center justify-end ${responsive.date}`}>
  <div className="text-right">
  <p className="text-[11px] font-medium text-white/45">Date</p>
  <p className="text-xs font-medium text-white/65">
  {new Date(tx.createdAt).toLocaleDateString()}
  </p>
  </div>
  </div>
  <ChevronRight className={`hidden h-4 w-4 justify-self-end text-white/25 transition group-hover:translate-x-0.5 group-hover:text-white/60 ${responsive.arrow}`}/>
  </article>
  ))}
  </div>
  )}
  </section>

  {pagination.totalPages > 1 && (
  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
  <p className="text-xs text-white/50">
  Showing {(pagination.page - 1) * pagination.limit + 1}–{Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total.toLocaleString()} · page {pagination.page} of {pagination.totalPages}
  </p>
  <div className="flex gap-2">
  <button
  type="button"
  onClick={() => setPage((p) => Math.max(1, p - 1))}
  disabled={page <= 1}
  aria-label="Previous page"
  className="grid h-9 w-9 place-items-center border border-white/10 text-white/60 transition hover:border-white/20 hover:text-white disabled:opacity-30"
  >
  <ChevronLeft className="h-3.5 w-3.5" />
  </button>
  <button
  type="button"
  onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
  disabled={page >= pagination.totalPages}
  aria-label="Next page"
  className="grid h-9 w-9 place-items-center border border-white/10 text-white/60 transition hover:border-white/20 hover:text-white disabled:opacity-30"
  >
  <ChevronRight className="h-3.5 w-3.5" />
  </button>
  </div>
  </div>
  )}
  </div>
  );
}


