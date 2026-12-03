// components/admin-dashboard/AdminClients.tsx
//
// Covers the "leads", "users", and "assessments" tabs. These three were
// separate tab blocks in the original file but share the same table
// shape (search + filter + rows), so they're grouped into one file
// with a `view` prop rather than three near-identical files.

'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, ArrowUpRight, BadgeCheck, CalendarDays, Check, ChevronRight, CircleUserRound, Clock3, FolderKanban, Globe2, LoaderCircle, Mail, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import { apiClient } from '@/lib/api';
import type { Lead, User, Assessment } from './AdminDashboard_types';

type AccountActionResult = { success: boolean; message?: string };

interface AdminClientsProps {
  view: 'leads' | 'users' | 'assessments';
  leads: Lead[];
  users: User[];
  assessments: Assessment[];
  searchTerm: string;
  setSearchTerm: (value: string) => void;
  filterStatus: string;
  setFilterStatus: (value: string) => void;
  onUpdateLeadStatus: (id: string, status: string) => void;
  onDeleteLead: (id: string) => void;
  onToggleUserBan: (id: string, currentBanned: boolean) => Promise<AccountActionResult>;
  onUpdateUserRole: (id: string, role: string) => void;
  onDeleteUser: (id: string) => Promise<AccountActionResult>;
  onViewAssessment: (assessment: Assessment) => void;
  onDeleteAssessment: (id: string) => void;
  loading?: boolean;
  onStartBuild?: () => void;
  onOpenSite: (siteId: string) => void;
  onOpenBuild: (projectId: string) => void;
}

export default function AdminClients({
  view, leads, users, assessments, searchTerm, setSearchTerm, filterStatus, setFilterStatus,
  onUpdateLeadStatus, onDeleteLead, onToggleUserBan, onUpdateUserRole, onDeleteUser,
  onViewAssessment, onDeleteAssessment, loading = false, onStartBuild, onOpenSite, onOpenBuild,
}: AdminClientsProps) {
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [selectedClientDetails, setSelectedClientDetails] = useState<User | null>(null);
  const [clientDetailsLoading, setClientDetailsLoading] = useState(false);
  const [setupSending, setSetupSending] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [accountAction, setAccountAction] = useState<'suspend' | 'delete' | null>(null);
  const [accountActionBusy, setAccountActionBusy] = useState(false);
  const [clientSearchResults, setClientSearchResults] = useState<User[] | null>(null);
  const [clientSearchLoading, setClientSearchLoading] = useState(false);
  const [clientSearchError, setClientSearchError] = useState<string | null>(null);

  useEffect(() => {
    if (view !== 'users') {
      setSelectedClientId(null);
      setNotice(null);
      setAccountAction(null);
    }
  }, [view]);

  useEffect(() => {
    const query = searchTerm.trim();
    if (view !== 'users' || !query) {
      setClientSearchResults(null);
      setClientSearchLoading(false);
      setClientSearchError(null);
      return;
    }
    let current = true;
    setClientSearchResults(null);
    setClientSearchError(null);
    setClientSearchLoading(true);
    const timeout = setTimeout(async () => {
      try {
        const response = await apiClient.getAdminUsers(query);
        if (!response.success) throw new Error(response.message || 'Could not search client records.');
        if (current) setClientSearchResults(response.data);
      } catch (error) {
        if (current) setClientSearchError(error instanceof Error ? error.message : 'Could not search sites and builds.');
      } finally {
        if (current) setClientSearchLoading(false);
      }
    }, 250);
    return () => { current = false; clearTimeout(timeout); };
  }, [view, searchTerm]);

  if (view === 'leads') {
  const filtered = leads.filter(l => (filterStatus === 'ALL' || l.status === filterStatus) && (l.name.toLowerCase().includes(searchTerm.toLowerCase()) || l.email.toLowerCase().includes(searchTerm.toLowerCase())));
  return (
  <div className="space-y-6 animate-fade-in">
  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 px-2">
  <div className="flex flex-col">
  <h2 className="text-lg font-semibold flex items-center gap-3"><span className="w-1.5 h-6 bg-expert-green rounded-full"></span>Lead Management</h2>
  <span className="text-[8px] font-semibold text-medium-gray mt-1">TOTAL_RECORDS: {leads.length}</span>
  </div>
  <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
  <input type="text" placeholder="Search..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-[10px] font-semibold focus:outline-none focus:border-ai-blue transition-colors flex-1 md:w-64" />
  <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-[10px] font-semibold focus:outline-none focus:border-ai-blue transition-colors">
  <option value="ALL">ALL_STATUS</option><option value="new">NEW</option><option value="contacted">CONTACTED</option><option value="qualified">QUALIFIED</option><option value="converted">CONVERTED</option><option value="lost">LOST</option>
  </select>
  </div>
  </div>
  <div className="bg-white/[0.01] border border-white/5 rounded-3xl overflow-hidden">
  <div className="overflow-x-auto">
  <table className="w-full text-left border-collapse">
  <thead><tr className="border-b border-white/5 bg-white/[0.02]">
  <th className="p-5 text-[9px] font-semibold text-medium-gray">Name/Email</th>
  <th className="p-5 text-[9px] font-semibold text-medium-gray">Source</th>
  <th className="p-5 text-[9px] font-semibold text-medium-gray">Status</th>
  <th className="p-5 text-[9px] font-semibold text-medium-gray">Assigned</th>
  <th className="p-5 text-[9px] font-semibold text-medium-gray">Actions</th>
  </tr></thead>
  <tbody className="divide-y divide-white/5">
  {filtered.map((lead, i) => (
  <tr key={lead.id || i} className="hover:bg-white/[0.02] transition-colors group">
  <td className="p-5"><p className="text-[11px] font-semibold ">{lead.name}</p><p className="text-[9px] text-medium-gray font-medium ">{lead.email}</p></td>
  <td className="p-5"><span className="text-[8px] font-semibold text-ai-blue block">{lead.source?.replace('_', ' ') || 'DIRECT'}</span></td>
  <td className="p-5"><span className={`px-2 py-0.5 text-[7px] font-semibold rounded border ${lead.status.toLowerCase() === 'new' ? 'bg-expert-green/10 border-expert-green/20 text-expert-green' : lead.status.toLowerCase() === 'contacted' ? 'bg-ai-blue/10 border-ai-blue/20 text-ai-blue' : 'bg-white/5 border-white/10 text-medium-gray'}`}>{lead.status}</span></td>
  <td className="p-5"><p className="text-[9px] font-semibold text-medium-gray">{typeof lead.assignedTo === 'object' && lead.assignedTo !== null ? (lead.assignedTo as { name: string }).name : (lead.assignedTo || 'UNASSIGNED')}</p></td>
  <td className="p-5">
  <div className="flex items-center gap-3">
  <select value={lead.status} onChange={(e) => onUpdateLeadStatus(lead.id, e.target.value)} className="bg-white/5 border border-white/10 rounded-lg px-3 py-1 text-[9px] font-semibold focus:outline-none focus:border-ai-blue transition-colors text-ai-blue">
  <option value="new">NEW</option><option value="contacted">CONTACTED</option><option value="qualified">QUALIFIED</option><option value="converted">CONVERTED</option><option value="lost">LOST</option>
  </select>
  <button onClick={() => window.location.href = `mailto:${lead.email}`} className="text-[9px] font-semibold text-ai-blue hover:text-white transition-colors">ENGAGE</button>
  <button onClick={() => { if (confirm('Permanently delete this lead?')) onDeleteLead(lead.id); }} className="text-[9px] font-semibold text-red-500 hover:text-white transition-colors">DELETE</button>
  </div>
  </td>
  </tr>
  ))}
  </tbody>
  </table>
  </div>
  </div>
  </div>
  );
  }

  if (view === 'users') {
  const needle = searchTerm.trim().toLowerCase();
  const allClients = users.filter(user => user.role === 'user' || user.role === 'client');
  const clients = (clientSearchResults ?? users).filter(user => user.role === 'user' || user.role === 'client');
  const selectedClient = selectedClientDetails;
  const openClient = async (clientId: string) => {
    setSelectedClientId(clientId);
    setSelectedClientDetails(null);
    setClientDetailsLoading(true);
    setNotice(null);
    setAccountAction(null);
    try {
      const response = await apiClient.getAdminUserDetails(clientId);
      if (!response.success || !response.data) throw new Error('Could not load this client record.');
      setSelectedClientDetails(response.data);
    } catch (error) {
      setNotice({ type: 'error', text: error instanceof Error ? error.message : 'Could not load this client record.' });
    } finally {
      setClientDetailsLoading(false);
    }
  };
  const activeBuildCount = (client: User) => client._count?.projectRequests || 0;
  const hasAttention = (client: User) => !client.isEmailVerified || (client._count?.attentionProjectRequests || 0) > 0;
  const counts = {
    clients: allClients.length,
    active: allClients.filter(client => !client.banned).length,
    setup: allClients.filter(client => !client.isEmailVerified).length,
    suspended: allClients.filter(client => client.banned).length,
    builds: allClients.reduce((total, client) => total + activeBuildCount(client), 0),
  };
  const filtered = clients.filter(client => {
    const haystack = [client.name, client.email].filter(Boolean).join(' ').toLowerCase();
    const matchesSearch = !needle || clientSearchResults !== null || haystack.includes(needle);
    const matchesFilter = filterStatus === 'ALL'
      || (filterStatus === 'ACTIVE' && !client.banned && (activeBuildCount(client) > 0 || (client._count?.subscriptions || 0) > 0))
      || (filterStatus === 'ATTENTION' && hasAttention(client))
      || (filterStatus === 'SETUP' && !client.isEmailVerified)
      || (filterStatus === 'SUSPENDED' && client.banned);
    return matchesSearch && matchesFilter;
  });
  const formatDate = (value?: string | null) => value ? new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'No sign-in yet';
  const statusLabel = (status: string) => status.replace(/[_-]/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase());
  const resendSetup = async () => {
    if (!selectedClient) return;
    setSetupSending(true); setNotice(null);
    try {
      const response = await apiClient.sendAdminClientPasswordSetup(selectedClient.id);
      if (!response.success) throw new Error(response.message || 'Could not send the setup link.');
      setNotice({ type: 'success', text: 'A secure account setup link has been sent to the client.' });
    } catch (error) {
      setNotice({ type: 'error', text: error instanceof Error ? error.message : 'Could not send the setup link.' });
    } finally { setSetupSending(false); }
  };
  const summaryItems: Array<{ label: string; value: number; Icon: typeof CircleUserRound }> = [
    { label: 'Clients', value: counts.clients, Icon: CircleUserRound },
    { label: 'Active accounts', value: counts.active, Icon: ShieldCheck },
    { label: 'Setup incomplete', value: counts.setup, Icon: Mail },
    { label: 'Suspended', value: counts.suspended, Icon: ShieldAlert },
    { label: 'Active builds', value: counts.builds, Icon: FolderKanban },
  ];
  const runAccountAction = async () => {
    if (!selectedClient || !accountAction || accountActionBusy) return;
    setAccountActionBusy(true);
    setNotice(null);
    try {
      const result = accountAction === 'delete'
        ? await onDeleteUser(selectedClient.id)
        : await onToggleUserBan(selectedClient.id, selectedClient.banned);
      if (!result.success) {
        setNotice({ type: 'error', text: result.message || 'The account action could not be completed.' });
        return;
      }
      if (accountAction === 'delete') {
        const deletedName = selectedClient.name || selectedClient.email;
        setSelectedClientId(null);
        setSelectedClientDetails(null);
        setAccountAction(null);
        setNotice({ type: 'success', text: `${deletedName} was deleted successfully.` });
      } else {
        setSelectedClientDetails({ ...selectedClient, banned: !selectedClient.banned });
        setAccountAction(null);
        setNotice({ type: 'success', text: selectedClient.banned ? 'Client access restored.' : 'Client access suspended.' });
      }
    } catch (error) {
      setNotice({ type: 'error', text: error instanceof Error ? error.message : 'The account action could not be completed.' });
    } finally {
      setAccountActionBusy(false);
    }
  };
  return (
  <div className="space-y-6 animate-fade-in">
    {!selectedClientId && <>
    <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
      <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-sky-300">Relationships</p><h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">Client records</h2><p className="mt-2 max-w-xl text-sm leading-6 text-white/50">Accounts, active work and access details in one place.</p></div>
      <button type="button" onClick={onStartBuild} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 text-sm font-semibold text-white shadow-sm shadow-sky-950/40 transition hover:bg-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-300 focus:ring-offset-2 focus:ring-offset-[#0A0C10]"><FolderKanban className="h-4 w-4" />Start build</button>
    </div>

    {notice && <div role="status" className={`flex items-start gap-2 rounded-lg border px-4 py-3 text-sm ${notice.type === 'success' ? 'border-emerald-400/20 bg-emerald-400/[0.07] text-emerald-200' : 'border-red-400/20 bg-red-400/[0.07] text-red-200'}`}>{notice.type === 'success' ? <Check className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}{notice.text}</div>}

    <section aria-label="Client summary" className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.08] sm:grid-cols-3 xl:grid-cols-5">
      {summaryItems.map(({ label, value, Icon }) => <div key={label} className="min-w-0 bg-[#101319] px-4 py-4 sm:px-5"><div className="flex items-center justify-between gap-2"><p className="text-xs font-medium text-white/48">{label}</p><Icon className="h-4 w-4 shrink-0 text-white/30" /></div><p className="mt-2 text-2xl font-semibold tracking-tight text-white">{value}</p></div>)}
    </section>

    <section aria-label="Client directory" className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#101319]">
      <div className="space-y-4 border-b border-white/[0.08] p-4 sm:p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"><div><h3 className="text-sm font-semibold text-white">Directory</h3><p className="mt-1 text-xs text-white/42">{filtered.length} {filtered.length === 1 ? 'record' : 'records'}</p></div>
          <label className="flex min-h-10 w-full items-center gap-2.5 rounded-lg border border-white/10 bg-black/15 px-3 text-white/45 focus-within:border-sky-400/60 sm:max-w-sm">{clientSearchLoading ? <LoaderCircle className="h-4 w-4 shrink-0 animate-spin" /> : <Search className="h-4 w-4 shrink-0" />}<span className="sr-only">Search clients, sites and builds</span><input value={searchTerm} onChange={event => setSearchTerm(event.target.value)} placeholder="Search clients, sites or builds" className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/30" /></label>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-0.5" role="group" aria-label="Filter clients">
          {[['ALL', 'All'], ['ACTIVE', 'Active work'], ['ATTENTION', 'Needs attention'], ['SETUP', 'Setup incomplete'], ['SUSPENDED', 'Suspended']].map(([key, label]) => <button key={key} type="button" onClick={() => setFilterStatus(key)} aria-pressed={filterStatus === key} className={`shrink-0 rounded-md border px-3 py-2 text-xs font-medium transition focus:outline-none focus:ring-2 focus:ring-sky-300 ${filterStatus === key ? 'border-sky-400/35 bg-sky-400/10 text-sky-200' : 'border-white/[0.08] text-white/48 hover:bg-white/[0.04] hover:text-white/80'}`}>{label}</button>)}
        </div>
      </div>
      {clientSearchError && <p role="status" className="border-b border-amber-300/15 px-4 py-3 text-xs text-amber-100/75">{clientSearchError} Showing matches by client name and email only.</p>}
      {(clientSearchLoading && filtered.length === 0) || (loading && clients.length === 0 && !needle) ? <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-white/45"><LoaderCircle className="h-4 w-4 animate-spin" />{clientSearchLoading ? 'Searching client, site and build records' : 'Loading client records'}</div>
        : filtered.length === 0 ? <div className="flex min-h-52 flex-col items-center justify-center px-5 text-center"><CircleUserRound className="h-8 w-8 text-white/20" /><p className="mt-3 text-sm font-medium text-white/70">{clients.length ? 'No records match this search' : 'No client accounts yet'}</p><p className="mt-1 text-xs text-white/38">{clients.length ? 'Try another name, site, build or filter.' : 'Client accounts will appear here when they are created.'}</p></div>
        : <div className="divide-y divide-white/[0.07]">
          {filtered.map(client => {
            const activeBuilds = activeBuildCount(client);
            return <button key={client.id} type="button" onClick={() => void openClient(client.id)} className="group flex w-full min-w-0 flex-col gap-4 px-4 py-4 text-left transition hover:bg-white/[0.025] focus:outline-none focus-visible:bg-white/[0.035] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-300 sm:flex-row sm:items-center sm:px-5">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.035] text-sm font-semibold text-white/70">{client.name.trim().split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase() || 'C'}</span>
              <span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-2"><span className="truncate text-sm font-semibold text-white">{client.name || 'Unnamed client'}</span>{client.isEmailVerified ? <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300"><BadgeCheck className="h-3.5 w-3.5" />Verified</span> : <span className="inline-flex items-center gap-1 text-[11px] text-amber-200"><Clock3 className="h-3.5 w-3.5" />Setup incomplete</span>}</span><span className="mt-1 block truncate text-xs text-white/43">{client.email}</span></span>
              <span className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 text-xs text-white/50"><span className="inline-flex items-center gap-1.5"><Globe2 className="h-3.5 w-3.5 text-white/32" />{client._count?.subscriptions || 0} {(client._count?.subscriptions || 0) === 1 ? 'site' : 'sites'}</span><span className="inline-flex items-center gap-1.5"><FolderKanban className="h-3.5 w-3.5 text-white/32" />{activeBuilds} active {activeBuilds === 1 ? 'build' : 'builds'}</span><span className={`rounded-md border px-2 py-1 text-[11px] ${client.banned ? 'border-red-400/20 bg-red-400/[0.08] text-red-200' : 'border-white/[0.08] text-white/55'}`}>{client.banned ? 'Suspended' : 'Active'}</span></span>
              <span className="flex shrink-0 items-center justify-between gap-2 border-t border-white/[0.06] pt-3 text-xs text-white/38 sm:ml-2 sm:border-0 sm:pt-0"><span className="inline-flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" />{client.lastLogin ? `Last sign-in ${formatDate(client.lastLogin)}` : 'No sign-in yet'}</span><span className="inline-flex items-center gap-1 font-semibold text-sky-200">Open record<ChevronRight className="h-4 w-4 transition group-hover:translate-x-0.5" /></span></span>
            </button>;
          })}
        </div>}
    </section>

    </>}
    {selectedClientId && !selectedClient ? <div className="flex min-h-56 flex-col items-center justify-center gap-3 text-center">
      {clientDetailsLoading ? <><LoaderCircle className="h-5 w-5 animate-spin text-sky-300" /><p className="text-sm text-white/55">Loading client workspace…</p></> : <><AlertTriangle className="h-5 w-5 text-amber-200" /><p className="max-w-md text-sm text-white/70">{notice?.text || 'Could not load this client record.'}</p><button type="button" onClick={() => void openClient(selectedClientId)} className="rounded-md border border-white/10 px-3 py-2 text-xs font-medium text-white/70 hover:bg-white/[0.05]">Retry</button><button type="button" onClick={() => { setSelectedClientId(null); setNotice(null); }} className="text-xs text-white/40 hover:text-white/70">Back to clients</button></>}
    </div> : selectedClient && <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
        <button type="button" onClick={() => { setSelectedClientId(null); setSelectedClientDetails(null); setNotice(null); }} className="inline-flex min-h-9 items-center gap-2 rounded-md px-2 text-sm font-medium text-white/55 hover:bg-white/[0.04] hover:text-white focus:outline-none focus:ring-2 focus:ring-sky-300"><ChevronRight className="h-4 w-4 rotate-180" />Back to clients</button>
        <p className="text-xs text-white/35">Client workspace</p>
      </div>
      <section aria-labelledby="client-record-title" className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#101319]">
        <div className="flex flex-col justify-between gap-5 border-b border-white/[0.08] p-5 sm:flex-row sm:items-center sm:p-6"><div className="flex min-w-0 items-center gap-3"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-sm font-semibold text-white/75">{selectedClient.name.trim().split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase() || 'C'}</span><div className="min-w-0"><p className="text-xs font-medium text-sky-200">Client record</p><h3 id="client-record-title" className="mt-0.5 truncate text-xl font-semibold text-white sm:text-2xl">{selectedClient.name || 'Unnamed client'}</h3><p className="truncate text-sm text-white/45">{selectedClient.email}</p></div></div><span className={`w-fit rounded-md border px-2.5 py-1.5 text-xs font-medium ${selectedClient.banned ? 'border-red-400/20 bg-red-400/[0.08] text-red-200' : 'border-emerald-400/20 bg-emerald-400/[0.06] text-emerald-200'}`}>{selectedClient.banned ? 'Suspended' : 'Active account'}</span></div>
        <div className="space-y-6 p-5 sm:p-6">
          {notice && <div role="status" className={`flex gap-2 rounded-lg border px-3 py-2.5 text-xs ${notice.type === 'success' ? 'border-emerald-400/20 bg-emerald-400/[0.07] text-emerald-200' : 'border-red-400/20 bg-red-400/[0.07] text-red-200'}`}>{notice.type === 'success' ? <Check className="h-4 w-4 shrink-0" /> : <AlertTriangle className="h-4 w-4 shrink-0" />}{notice.text}</div>}
          <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-lg border border-white/[0.08] bg-white/[0.02] p-3"><p className="text-[11px] text-white/40">Account access</p><p className={`mt-1 text-sm font-medium ${selectedClient.banned ? 'text-red-200' : 'text-emerald-200'}`}>{selectedClient.banned ? 'Suspended' : 'Active'}</p></div><div className="rounded-lg border border-white/[0.08] bg-white/[0.02] p-3"><p className="text-[11px] text-white/40">Email status</p><p className={`mt-1 text-sm font-medium ${selectedClient.isEmailVerified ? 'text-emerald-200' : 'text-amber-200'}`}>{selectedClient.isEmailVerified ? 'Verified' : 'Setup incomplete'}</p></div><div className="rounded-lg border border-white/[0.08] bg-white/[0.02] p-3"><p className="text-[11px] text-white/40">Last sign-in</p><p className="mt-1 text-sm font-medium text-white/80">{formatDate(selectedClient.lastLogin)}</p></div></div>
          <section>
            <div className="mb-3 flex items-center justify-between"><h4 className="text-sm font-semibold text-white">Sites</h4><span className="text-xs text-white/40">{(selectedClient.subscriptions || []).length}</span></div>
            {(selectedClient.subscriptions || []).length ? <div className="divide-y divide-white/[0.07] overflow-hidden rounded-lg border border-white/[0.08]">{selectedClient.subscriptions!.map(site => <button key={site.id} type="button" onClick={() => onOpenSite(site.id)} className="group flex w-full min-w-0 items-center justify-between gap-3 px-3 py-3 text-left transition hover:bg-white/[0.035] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-300"><span className="flex min-w-0 items-center gap-2.5"><Globe2 className="h-4 w-4 shrink-0 text-sky-200/70" /><span className="min-w-0"><span className="block truncate text-xs font-medium text-white/85">{site.customName || site.siteName || site.domain || 'Unnamed site'}</span>{site.domain && <span className="block truncate text-[11px] text-white/40">{site.domain}</span>}</span></span><span className="flex shrink-0 items-center gap-2"><span className="rounded-md border border-white/[0.08] px-2 py-1 text-[10px] text-white/50">{statusLabel(site.status)}</span><ArrowUpRight className="h-4 w-4 text-white/30 transition group-hover:text-sky-200" /></span></button>)}</div> : <p className="rounded-lg border border-dashed border-white/10 px-3 py-4 text-xs text-white/40">No sites linked to this account yet.</p>}
          </section>
          <section>
            <div className="mb-3 flex items-center justify-between"><h4 className="text-sm font-semibold text-white">Builds</h4><span className="text-xs text-white/40">{(selectedClient.projectRequests || []).length}</span></div>
            {(selectedClient.projectRequests || []).length ? <div className="divide-y divide-white/[0.07] overflow-hidden rounded-lg border border-white/[0.08]">{selectedClient.projectRequests!.map(project => <button key={project.id} type="button" onClick={() => onOpenBuild(project.id)} className="group flex w-full min-w-0 items-start justify-between gap-3 px-3 py-3 text-left transition hover:bg-white/[0.035] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-300"><span className="min-w-0"><span className="block truncate text-xs font-medium text-white/85">{project.title || 'Website build'}</span><span className="mt-1 block text-[11px] text-white/40">{project.dueDate ? `Target ${formatDate(project.dueDate)}` : 'No target date'}</span>{project.clientConfirmationStatus && project.clientConfirmationStatus !== 'pending' && <span className="mt-1 block text-[11px] text-sky-200/70">Client response: {statusLabel(project.clientConfirmationStatus)}</span>}</span><span className="flex shrink-0 items-center gap-2"><span className="rounded-md border border-white/[0.08] px-2 py-1 text-[10px] text-white/50">{statusLabel(project.status)}</span><ArrowUpRight className="h-4 w-4 text-white/30 transition group-hover:text-sky-200" /></span></button>)}</div> : <p className="rounded-lg border border-dashed border-white/10 px-3 py-4 text-xs text-white/40">No build projects linked to this account yet.</p>}
          </section>
          <section className="border-t border-white/[0.08] pt-5">
            <div className="flex flex-wrap items-end justify-between gap-3"><div><h4 className="text-sm font-semibold text-white">Account management</h4><p className="mt-1 text-xs text-white/42">Control access or permanently remove this account.</p></div><div className="flex flex-wrap gap-2"><button type="button" onClick={() => { setSelectedClientId(null); onStartBuild?.(); }} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-sky-500 px-3 text-xs font-semibold text-white hover:bg-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-300"><FolderKanban className="h-4 w-4" />Start build</button>{!selectedClient.isEmailVerified && <button type="button" disabled={setupSending} onClick={resendSetup} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-white/10 px-3 text-xs font-semibold text-white/75 hover:bg-white/[0.05] disabled:opacity-50"><Mail className="h-4 w-4" />{setupSending ? 'Sending setup link…' : 'Send setup link'}</button>}</div></div>
            <div className="mt-4 divide-y divide-white/[0.07] overflow-hidden rounded-lg border border-white/[0.08]">
              <div className="flex flex-col justify-between gap-3 px-4 py-4 sm:flex-row sm:items-center"><div><p className="text-sm font-medium text-white/85">Account access</p><p className="mt-1 text-xs text-white/42">{selectedClient.banned ? 'This client cannot sign in while access is suspended.' : 'This client can sign in and use their workspace.'}</p></div><button type="button" disabled={accountActionBusy} onClick={() => { setNotice(null); setAccountAction(accountAction === 'suspend' ? null : 'suspend'); }} className={`inline-flex min-h-9 items-center justify-center gap-2 rounded-md border px-3 text-xs font-semibold transition disabled:opacity-50 ${selectedClient.banned ? 'border-emerald-400/30 bg-emerald-400/[0.08] text-emerald-200 hover:bg-emerald-400/[0.13]' : 'border-amber-300/25 bg-amber-300/[0.05] text-amber-100 hover:bg-amber-300/[0.1]'}`}><ShieldAlert className="h-4 w-4" />{selectedClient.banned ? 'Restore access' : 'Suspend access'}</button></div>
              <div className="flex flex-col justify-between gap-3 px-4 py-4 sm:flex-row sm:items-center"><div><p className="text-sm font-medium text-white/85">Permanent deletion</p>{(selectedClient._count?.payments || 0) > 0 ? <p className="mt-1 inline-flex items-start gap-1.5 text-xs leading-5 text-amber-200/80"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />Unavailable: {selectedClient._count?.payments} payment record{selectedClient._count?.payments === 1 ? '' : 's'} must be retained. Suspend access instead.</p> : <p className="mt-1 text-xs text-white/42">Permanently remove this account if it has no retained payment history.</p>}</div>{(selectedClient._count?.payments || 0) > 0 ? <button type="button" disabled aria-disabled="true" title="Accounts with payment history cannot be deleted" className="inline-flex min-h-9 cursor-not-allowed items-center justify-center gap-2 rounded-md border border-white/[0.08] px-3 text-xs font-semibold text-white/30"><AlertTriangle className="h-4 w-4" />Delete unavailable</button> : <button type="button" disabled={accountActionBusy} onClick={() => { setNotice(null); setAccountAction(accountAction === 'delete' ? null : 'delete'); }} className="inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-red-400/20 px-3 text-xs font-semibold text-red-200 transition hover:bg-red-400/[0.07] disabled:opacity-50"><AlertTriangle className="h-4 w-4" />Delete account</button>}</div>
            </div>
            {accountAction && <div className={`mt-3 rounded-lg border p-4 ${accountAction === 'delete' ? 'border-red-400/20 bg-red-400/[0.04]' : 'border-amber-300/20 bg-amber-300/[0.035]'}`}>
              <p className="text-sm font-semibold text-white">{accountAction === 'delete' ? 'Permanently delete this client?' : selectedClient.banned ? 'Restore this client’s access?' : 'Suspend this client’s access?'}</p>
              <p className="mt-1 text-xs leading-5 text-white/50">{accountAction === 'delete' ? `This removes ${selectedClient.name || selectedClient.email} from the client directory. Any linked records can still block deletion.` : selectedClient.banned ? 'The client will be able to sign in to their workspace again.' : 'The client will no longer be able to sign in. Their sites, builds and payment records will remain.'}</p>
              {accountAction === 'delete' && (selectedClient.subscriptions?.length || selectedClient.projectRequests?.length) ? <p className="mt-2 text-xs font-medium text-amber-200/80">Linked records: {selectedClient.subscriptions?.length || 0} sites · {selectedClient.projectRequests?.length || 0} builds</p> : null}
              <div className="mt-3 flex justify-end gap-2"><button type="button" disabled={accountActionBusy} onClick={() => setAccountAction(null)} className="min-h-9 rounded-md px-3 text-xs font-medium text-white/55 hover:bg-white/[0.05] disabled:opacity-50">Cancel</button><button type="button" disabled={accountActionBusy} onClick={() => void runAccountAction()} className={`inline-flex min-h-9 items-center justify-center gap-2 rounded-md px-3 text-xs font-semibold text-white disabled:opacity-50 ${accountAction === 'delete' ? 'bg-red-600 hover:bg-red-500' : 'bg-amber-500/90 hover:bg-amber-400'}`}>{accountActionBusy && <LoaderCircle className="h-3.5 w-3.5 animate-spin" />}{accountActionBusy ? 'Working…' : accountAction === 'delete' ? 'Delete permanently' : selectedClient.banned ? 'Restore access' : 'Suspend access'}</button></div>
            </div>}
            <p className="mt-2 text-[11px] leading-5 text-white/35">Deleting removes the account only when no linked records prevent it; suspension is reversible.</p>
          </section>
        </div>
      </section>
    </div>}
  </div>
  );
  }

  // view === 'assessments'
  const filtered = assessments.filter(a => (a.name || 'Anonymous').toLowerCase().includes(searchTerm.toLowerCase()) || (a.id || '').toLowerCase().includes(searchTerm.toLowerCase()));
  return (
  <div className="space-y-6 animate-fade-in">
  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 px-2">
  <div className="flex flex-col">
  <h2 className="text-lg font-bold flex items-center gap-3"><span className="w-1.5 h-6 bg-tech-purple rounded-full"></span>Audit Repository</h2>
  <span className="text-[8px] font-bold text-medium-gray mt-1">LOG_ENTRIES: {assessments.length}</span>
  </div>
  <div className="w-full md:w-64"><input type="text" placeholder="Search audits..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-[10px] font-semibold focus:outline-none focus:border-ai-blue transition-colors" /></div>
  </div>
  <div className="bg-white/[0.01] border border-white/5 rounded-3xl overflow-hidden">
  <div className="overflow-x-auto">
  <table className="w-full text-left border-collapse">
  <thead><tr className="border-b border-white/5 bg-white/[0.02]">
  <th className="p-5 text-[9px] font-semibold text-medium-gray">Assessment ID</th>
  <th className="p-5 text-[9px] font-semibold text-medium-gray">Client</th>
  <th className="p-5 text-[9px] font-semibold text-medium-gray">Timestamp</th>
  <th className="p-5 text-[9px] font-semibold text-medium-gray">Actions</th>
  </tr></thead>
  <tbody className="divide-y divide-white/5">
  {filtered.map((assessment, i) => (
  <tr key={assessment.id || i} className="hover:bg-white/[0.02] transition-colors group">
  <td className="p-5"><p className="text-[9px] font-semibold font-mono text-ai-blue ">{(assessment.id || '').slice(-8).toUpperCase()}</p></td>
  <td className="p-5"><p className="text-[11px] font-semibold ">{assessment.name || 'Anonymous'}</p></td>
  <td className="p-5"><p className="text-[9px] font-semibold text-medium-gray">{new Date(assessment.createdAt).toLocaleString()}</p></td>
  <td className="p-5">
  <div className="flex items-center gap-4">
  <button onClick={() => onViewAssessment(assessment)} className="text-[9px] font-semibold text-ai-blue hover:text-white transition-colors">VIEW_REPORT</button>
  <button onClick={() => { if (confirm('Delete this assessment?')) onDeleteAssessment(assessment.id); }} className="text-[9px] font-semibold text-red-500 hover:text-white transition-colors">DELETE</button>
  </div>
  </td>
  </tr>
  ))}
  </tbody>
  </table>
  </div>
  </div>
  </div>
  );
}
