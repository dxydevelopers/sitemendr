'use client';

import { useState, type FormEvent } from 'react';
import { Plus, X, LoaderCircle, CheckCircle2 } from 'lucide-react';
import { apiClient } from '@/lib/api';
import type { ProjectRequest } from './AdminDashboard_types';

interface Props {
  onCreated: (project: ProjectRequest) => void;
  compact?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

const inputClass = 'mt-2 w-full rounded-xl border border-white/10 bg-[#0A0C10] px-3.5 py-3 text-sm text-white outline-none transition placeholder:text-white/25 focus:border-ai-blue/60';
const emptyForm = { title: '', clientName: '', email: '', businessName: '', packageIntent: '', timeline: '', budget: '', dueDate: '', summary: '', adminNotes: '' };

export default function AdminCreateBuildProject({ onCreated, compact = false, open: controlledOpen, onOpenChange }: Props) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState<{ project: ProjectRequest; message: string; accountCreated: boolean; passwordSetupNeeded: boolean; invitationSent: boolean } | null>(null);
  const [form, setForm] = useState(emptyForm);

  const setOpen = (nextOpen: boolean) => {
    if (controlledOpen === undefined) setInternalOpen(nextOpen);
    onOpenChange?.(nextOpen);
  };

  const close = () => {
    if (submitting) return;
    setOpen(false);
    setError('');
    setCreated(null);
    setForm(emptyForm);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const response = await apiClient.createAdminBuildProject(form);
      if (!response.success || !response.data) throw new Error(response.message || 'Could not create the project.');
      const project = response.data as unknown as ProjectRequest;
      onCreated(project);
      setCreated({ project, message: response.message || 'Project created.', accountCreated: Boolean(response.accountCreated), passwordSetupNeeded: Boolean(response.passwordSetupNeeded), invitationSent: Boolean(response.invitationSent) });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Could not create the project.');
    } finally {
      setSubmitting(false);
    }
  };

  const update = (field: keyof typeof form, value: string) => setForm(current => ({ ...current, [field]: value }));

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={compact
        ? 'inline-flex h-9 items-center gap-2 rounded-full border border-ai-blue/35 px-4 text-xs font-semibold text-white transition hover:border-ai-blue/70 hover:bg-ai-blue/10'
        : 'inline-flex items-center gap-2 rounded-xl bg-ai-blue px-4 py-3 text-sm font-semibold text-white transition hover:bg-ai-blue/85'}>
        <Plus className="h-4 w-4" /> Add project
      </button>

      {open && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-6" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) close(); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="add-build-title" className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#101319] shadow-2xl">
            <header className="flex items-start justify-between gap-4 border-b border-white/10 px-5 py-5 sm:px-7">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ai-blue">Build pipeline</p>
                <h2 id="add-build-title" className="mt-1 text-xl font-semibold text-white">Add a project</h2>
                <p className="mt-1 text-sm text-white/48">Record a project agreed in a meeting and connect it to the client’s workspace.</p>
              </div>
              <button type="button" aria-label="Close" onClick={close} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-white/55 transition hover:bg-white/10 hover:text-white"><X className="h-4 w-4" /></button>
            </header>

            {created ? (
              <div className="px-5 py-10 text-center sm:px-7">
                <CheckCircle2 className="mx-auto h-10 w-10 text-expert-green" />
                <h3 className="mt-4 text-lg font-semibold text-white">Project added</h3>
                <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-white/55">{created.message}</p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                  {created.passwordSetupNeeded && !created.invitationSent && <button type="button" onClick={async () => {
                    const clientId = created.project.user?.id;
                    if (!clientId) return;
                    setSubmitting(true);
                    try {
                      const response = await apiClient.sendAdminClientPasswordSetup(clientId);
                      setCreated(current => current ? { ...current, invitationSent: response.success, message: response.message || current.message } : current);
                      if (!response.success) setError(response.message || 'Could not resend the password setup link.');
                    } catch (retryError) {
                      setError(retryError instanceof Error ? retryError.message : 'Could not resend the password setup link.');
                    } finally { setSubmitting(false); }
                  }} disabled={submitting} className="rounded-xl border border-ai-blue/30 px-5 py-2.5 text-sm font-semibold text-ai-blue disabled:opacity-40">{submitting ? 'Sending…' : 'Retry setup email'}</button>}
                  <button type="button" onClick={close} className="rounded-xl bg-ai-blue px-5 py-2.5 text-sm font-semibold text-white">Open project</button>
                  <button type="button" onClick={close} className="rounded-xl border border-white/10 px-5 py-2.5 text-sm font-semibold text-white/70">Done</button>
                </div>
                {error && <p role="alert" className="mx-auto mt-3 max-w-md text-sm text-red-200">{error}</p>}
              </div>
            ) : (
              <form onSubmit={submit} className="min-h-0 overflow-y-auto">
                <div className="grid gap-4 px-5 py-5 sm:grid-cols-2 sm:px-7 sm:py-6">
                  <label className="text-xs font-medium text-white/65">Project name *
                    <input required maxLength={180} value={form.title} onChange={event => update('title', event.target.value)} className={inputClass} placeholder="e.g. Northstar booking website" />
                  </label>
                  <label className="text-xs font-medium text-white/65">Build type or package
                    <input value={form.packageIntent} onChange={event => update('packageIntent', event.target.value)} className={inputClass} placeholder="Custom website, AI Foundation…" />
                  </label>
                  <label className="text-xs font-medium text-white/65">Client name *
                    <input required maxLength={120} value={form.clientName} onChange={event => update('clientName', event.target.value)} className={inputClass} autoComplete="name" />
                  </label>
                  <label className="text-xs font-medium text-white/65">Client email *
                    <input required type="email" maxLength={254} value={form.email} onChange={event => update('email', event.target.value)} className={inputClass} autoComplete="email" placeholder="Used to find or create their account" />
                  </label>
                  <label className="text-xs font-medium text-white/65">Business or site name
                    <input value={form.businessName} onChange={event => update('businessName', event.target.value)} className={inputClass} />
                  </label>
                  <label className="text-xs font-medium text-white/65">Agreed timeline
                    <input value={form.timeline} onChange={event => update('timeline', event.target.value)} className={inputClass} placeholder="e.g. 6–8 weeks" />
                  </label>
                  <label className="text-xs font-medium text-white/65">Target date <span className="text-white/35">(optional)</span>
                    <input type="date" value={form.dueDate} onChange={event => update('dueDate', event.target.value)} className={inputClass} />
                  </label>
                  <label className="text-xs font-medium text-white/65 sm:col-span-2">Budget or payment terms discussed
                    <input value={form.budget} onChange={event => update('budget', event.target.value)} className={inputClass} placeholder="Optional. Recording this does not mark a payment as received." />
                  </label>
                  <label className="text-xs font-medium text-white/65 sm:col-span-2">Meeting notes for the client *
                    <textarea required rows={4} value={form.summary} onChange={event => update('summary', event.target.value)} className={`${inputClass} resize-y`} placeholder="Record the goals, agreed features, content and other points discussed." />
                  </label>
                  <label className="text-xs font-medium text-white/65 sm:col-span-2">Private admin notes
                    <textarea rows={3} value={form.adminNotes} onChange={event => update('adminNotes', event.target.value)} className={`${inputClass} resize-y`} placeholder="Only visible to the team." />
                  </label>
                </div>
                <div className="border-t border-white/10 bg-white/[0.02] px-5 py-4 sm:px-7">
                  <p className="text-xs leading-5 text-white/45">An existing account is matched by email. A new client gets an email link to set their own password. The project is added to the pipeline immediately and the client can confirm the meeting details in their workspace.</p>
                  {error && <p role="alert" className="mt-3 rounded-lg border border-red-400/20 bg-red-400/5 px-3 py-2 text-sm text-red-200">{error}</p>}
                  <div className="mt-4 flex justify-end gap-3">
                    <button type="button" onClick={close} disabled={submitting} className="rounded-xl border border-white/10 px-4 py-2.5 text-sm font-semibold text-white/65 disabled:opacity-40">Cancel</button>
                    <button type="submit" disabled={submitting} className="inline-flex items-center gap-2 rounded-xl bg-ai-blue px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ai-blue/85 disabled:opacity-50">
                      {submitting && <LoaderCircle className="h-4 w-4 animate-spin" />} {submitting ? 'Adding project…' : 'Add to pipeline'}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </>
  );
}
