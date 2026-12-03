import React, { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { ArrowDown, ArrowUp, ChevronLeft, Eye, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { apiClient } from '@/lib/api';

interface StarterPrompt { id: string; label: string; enabled: boolean; order: number; destination: 'assistant' }
interface PromptConfig { prompts: StarterPrompt[] }

const fallback: PromptConfig = { prompts: [
  { id: 'general', label: 'How can I get started with Sitemendr?', enabled: true, order: 0, destination: 'assistant' },
  { id: 'account', label: 'I need help signing in to my account.', enabled: true, order: 1, destination: 'assistant' },
  { id: 'billing', label: 'I have a question about an invoice or payment.', enabled: true, order: 2, destination: 'assistant' },
  { id: 'build', label: 'How can I check on my website build?', enabled: true, order: 3, destination: 'assistant' },
  { id: 'repair', label: 'I have a problem with my website.', enabled: true, order: 4, destination: 'assistant' }
] };

const createId = () => `custom-${typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`}`;
const normalizeOrder = (prompts: StarterPrompt[]) => prompts.map((prompt, order) => ({ ...prompt, order, destination: 'assistant' as const }));

const SupportChatPromptSettings: React.FC = () => {
  const [config, setConfig] = useState<PromptConfig>(fallback);
  const [savedSnapshot, setSavedSnapshot] = useState('');
  const [selectedPromptId, setSelectedPromptId] = useState('general');
  const [mobilePanel, setMobilePanel] = useState<'list' | 'edit' | 'preview'>('list');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const sorted = useMemo(() => [...config.prompts].sort((a, b) => a.order - b.order), [config.prompts]);
  const selected = sorted.find(prompt => prompt.id === selectedPromptId) || sorted.find(prompt => prompt.enabled) || sorted[0];
  const activeCount = sorted.filter(prompt => prompt.enabled).length;
  const dirty = !loading && savedSnapshot !== JSON.stringify(config);

  useEffect(() => {
    let active = true;
    void apiClient.getAdminSupportChatPrompts().then(response => {
      if (!active) return;
      const next: PromptConfig = response.success && response.data?.prompts?.length
        ? { prompts: normalizeOrder(response.data.prompts.map(prompt => ({ id: prompt.id, label: prompt.label, enabled: prompt.enabled, order: prompt.order, destination: 'assistant' }))) }
        : fallback;
      setConfig(next);
      setSavedSnapshot(JSON.stringify(next));
      if (next.prompts[0]) setSelectedPromptId(next.prompts[0].id);
      if (!response.success) setError(response.message || 'Could not load starter prompts.');
    }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : 'Could not load starter prompts.'); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const updatePrompt = (id: string, update: (prompt: StarterPrompt) => StarterPrompt) => setConfig(current => ({ ...current, prompts: current.prompts.map(prompt => prompt.id === id ? update(prompt) : prompt) }));
  const movePrompt = (id: string, direction: -1 | 1) => {
    const items = [...sorted]; const index = items.findIndex(prompt => prompt.id === id); const target = index + direction;
    if (index < 0 || target < 0 || target >= items.length) return;
    [items[index], items[target]] = [items[target], items[index]];
    setConfig(current => ({ ...current, prompts: normalizeOrder(items) }));
  };
  const openPrompt = (id: string) => { setSelectedPromptId(id); setMobilePanel('edit'); };
  const addPrompt = () => {
    const prompt: StarterPrompt = { id: createId(), label: 'I have another question for Sitemendr.', enabled: true, order: sorted.length, destination: 'assistant' };
    setConfig(current => ({ ...current, prompts: [...current.prompts, prompt] }));
    setSelectedPromptId(prompt.id);
    setMobilePanel('edit');
    setNotice('New starter prompt added. Edit its wording, then save.');
    setError('');
  };
  const deletePrompt = (id: string) => {
    const remaining = sorted.filter(prompt => prompt.id !== id);
    setConfig(current => ({ ...current, prompts: normalizeOrder(remaining) }));
    setSelectedPromptId(remaining[0]?.id || '');
    setMobilePanel('list');
  };
  const save = async () => {
    if (config.prompts.some(prompt => prompt.enabled && !prompt.label.trim())) { setError('Each visible prompt needs question wording.'); return; }
    setSaving(true); setError(''); setNotice('');
    const next = { prompts: normalizeOrder(sorted).map(prompt => ({ ...prompt, label: prompt.label.trim(), followUps: [] })) };
    try {
      const response = await apiClient.updateAdminSupportChatPrompts(next);
      if (!response.success) throw new Error(response.message || 'Could not save starter prompts.');
      const responsePrompts = (response.data as { prompts?: Array<{ id: string; label: string; enabled: boolean; order: number }> } | undefined)?.prompts;
      const saved = responsePrompts?.length ? { prompts: normalizeOrder(responsePrompts.map(prompt => ({ ...prompt, destination: 'assistant' as const }))) } : { prompts: next.prompts.map(({ id, label, enabled, order }) => ({ id, label, enabled, order, destination: 'assistant' as const })) };
      setConfig(saved); setSavedSnapshot(JSON.stringify(saved)); setNotice('Starter prompts are live for clients.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not save starter prompts.'); }
    finally { setSaving(false); }
  };

  const clientPreview = <div className="border border-white/[.08] bg-[#080b10] p-3.5 sm:p-4">
    <div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-full border border-white/10"><Image src="/brand/icon-512.png" alt="" width={20} height={20} className="h-5 w-5 object-contain" /></span><div><p className="text-[10px] font-semibold text-white/75">Sitemendr Live Support</p><p className="text-[9px] text-white/38">What can I help with today?</p></div></div>
    <p className="mb-2 mt-3 text-[9px] text-white/35">Tap a prompt to start the chat with that question</p>
    <div className="flex flex-wrap gap-1.5">{sorted.filter(prompt => prompt.enabled).map(prompt => <button key={prompt.id} type="button" onClick={() => openPrompt(prompt.id)} className={'min-h-7 max-w-full rounded-full border px-2.5 text-left text-[9px] transition ' + (selected?.id === prompt.id ? 'border-sky-200/40 bg-sky-200/[.08] text-sky-100' : 'border-white/10 text-white/60')}>{prompt.label}</button>)}</div>
    <span className="mt-3 inline-flex min-h-7 items-center rounded-full border border-sky-200/10 px-2.5 text-[9px] text-sky-100/60">Talk to a person</span>
  </div>;

  return <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
      {error && <p role="alert" className="mb-3 border border-rose-300/20 bg-rose-300/[.05] px-3 py-2 text-[11px] text-rose-100">{error}</p>}
      {notice && <p role="status" className="mb-3 border border-emerald-300/20 bg-emerald-300/[.05] px-3 py-2 text-[11px] text-emerald-100">{notice}</p>}
      <div className="mx-auto grid w-full max-w-7xl gap-3 pb-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className={(mobilePanel === 'list' ? 'block' : 'hidden') + ' min-w-0 border border-white/[.09] bg-[#0b1017] lg:block lg:overflow-y-auto'}>
          <div className="flex items-center justify-between gap-2 border-b border-white/[.08] px-3.5 py-3.5"><div><h2 className="text-xs font-semibold text-white/85">Starter prompts</h2><p className="mt-1 text-[10px] text-white/40">{activeCount} of {sorted.length} shown to clients</p></div><button type="button" onClick={addPrompt} disabled={config.prompts.length >= 12 || loading} aria-label="Add starter prompt" title="Add starter prompt" className="grid h-8 w-8 place-items-center border border-white/10 text-white/65 transition hover:bg-white/[.05] disabled:opacity-40"><Plus className="h-4 w-4" /></button></div>
          {loading ? <div className="space-y-2 p-3"><div className="h-12 animate-pulse bg-white/[.035]" /><div className="h-12 animate-pulse bg-white/[.035]" /><div className="h-12 animate-pulse bg-white/[.035]" /></div> : <div className="divide-y divide-white/[.06]">{sorted.map((prompt, index) => <div key={prompt.id} className={'flex items-center gap-1 px-2 py-1.5 ' + (selected?.id === prompt.id ? 'bg-sky-200/[.055]' : '')}>
            <button type="button" onClick={() => openPrompt(prompt.id)} className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 px-2 text-left"><span className={'h-1.5 w-1.5 shrink-0 rounded-full ' + (prompt.enabled ? 'bg-emerald-300' : 'bg-white/20')} /><span className="min-w-0 flex-1"><span className="block line-clamp-2 text-[10px] font-medium leading-4 text-white/78">{prompt.label || 'Untitled question'}</span></span></button>
            <div className="flex shrink-0"><button type="button" aria-label="Move prompt up" disabled={!index} onClick={() => movePrompt(prompt.id, -1)} className="grid h-7 w-6 place-items-center text-white/30 hover:text-white disabled:opacity-15"><ArrowUp className="h-3 w-3" /></button><button type="button" aria-label="Move prompt down" disabled={index === sorted.length - 1} onClick={() => movePrompt(prompt.id, 1)} className="grid h-7 w-6 place-items-center text-white/30 hover:text-white disabled:opacity-15"><ArrowDown className="h-3 w-3" /></button></div>
          </div>)}</div>}
          <div className="border-t border-white/[.07] px-3 py-3"><button type="button" onClick={() => setMobilePanel('preview')} className="inline-flex min-h-8 items-center gap-1.5 text-[10px] font-medium text-sky-100/70 hover:text-sky-100 lg:hidden"><Eye className="h-3.5 w-3.5" />Preview client chat</button><p className="hidden text-[9px] leading-4 text-white/35 lg:block">These are sample questions, not topic menus. Tapping one sends it as the client’s first message.</p></div>
        </aside>

        <main className={(mobilePanel === 'list' ? 'hidden' : 'block') + ' min-w-0 border border-white/[.09] bg-[#0b1017] lg:overflow-y-auto'}>
          <div className="flex min-h-12 items-center justify-between gap-3 border-b border-white/[.08] px-3.5 py-2.5 sm:px-5">
            <button type="button" onClick={() => setMobilePanel(mobilePanel === 'preview' ? 'edit' : 'list')} className="inline-flex min-h-8 items-center gap-1 text-[10px] font-medium text-white/50 hover:text-white lg:hidden"><ChevronLeft className="h-3.5 w-3.5" />{mobilePanel === 'preview' ? 'Edit question' : 'Prompts'}</button>
            <div className="hidden min-w-0 lg:block"><h2 className="truncate text-xs font-semibold text-white/85">{selected?.label || 'Prompt settings'}</h2><p className="mt-0.5 text-[9px] text-white/38">Edit the question clients can use to start a conversation.</p></div>
            {mobilePanel !== 'preview' && <button type="button" onClick={() => setMobilePanel('preview')} className="inline-flex min-h-8 items-center gap-1.5 text-[10px] font-medium text-sky-100/70 hover:text-sky-100 lg:hidden"><Eye className="h-3.5 w-3.5" />Preview</button>}
          </div>
          {mobilePanel === 'preview' ? <div className="space-y-3 p-3.5 sm:p-5"><div className="flex items-center gap-2"><Eye className="h-4 w-4 text-sky-200" /><h2 className="text-xs font-semibold">Client preview</h2></div>{clientPreview}</div> : selected ? <div className="space-y-4 p-3.5 sm:space-y-5 sm:p-5">
            <div className="hidden lg:block"><div className="mb-2 flex items-center gap-2"><Eye className="h-3.5 w-3.5 text-sky-200/75" /><h3 className="text-[10px] font-semibold text-white/55">Client preview</h3></div>{clientPreview}</div>
            <section className="border border-white/[.08] bg-[#090d13] p-3.5 sm:p-4">
              <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[9px] font-semibold uppercase tracking-[.11em] text-white/38">Starter question</p><p className="mt-1 text-[10px] text-white/45">Sent as the client’s first message to Sitemendr Live Support.</p></div><label className="inline-flex min-h-8 items-center gap-2 text-[10px] text-white/55"><input type="checkbox" checked={selected.enabled} onChange={event => updatePrompt(selected.id, item => ({ ...item, enabled: event.target.checked }))} className="accent-sky-200" />Show to clients</label></div>
              <label className="mt-4 block text-[9px] font-medium text-white/42">Question wording<textarea aria-label="Starter question wording" maxLength={120} rows={3} value={selected.label} onChange={event => updatePrompt(selected.id, item => ({ ...item, label: event.target.value }))} className="mt-1.5 min-h-20 w-full resize-y border border-white/10 bg-black/20 px-3 py-2.5 text-xs leading-5 text-white outline-none focus:border-sky-200/35" placeholder="I have a question about…" /></label>
              <div className="mt-3 inline-flex min-h-7 items-center border border-sky-200/10 px-2.5 text-[9px] text-sky-100/60">Starts an AI conversation</div>
            </section>
            {selected.id.startsWith('custom-') && <button type="button" onClick={() => deletePrompt(selected.id)} className="inline-flex min-h-9 items-center gap-2 px-1 text-[10px] font-medium text-rose-200/70 hover:text-rose-100"><Trash2 className="h-3.5 w-3.5" />Delete this prompt</button>}
          </div> : <div className="grid min-h-52 place-items-center p-6 text-center text-[11px] text-white/40">Add a starter question to set up your client chat.</div>}
        </main>
      </div>
    </div>
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-white/[.08] bg-[#0b1017]/95 px-3 py-2.5 backdrop-blur sm:px-5"><span className="text-[10px] text-white/42">{loading ? 'Loading prompts…' : dirty ? 'Unsaved changes' : 'All changes saved'}</span><div className="flex items-center gap-2"><button type="button" disabled={!dirty || saving} onClick={() => { if (savedSnapshot) setConfig(JSON.parse(savedSnapshot) as PromptConfig); setError(''); setNotice(''); }} className="inline-flex min-h-9 items-center gap-1.5 px-2 text-[10px] font-medium text-white/50 hover:text-white disabled:opacity-30"><RotateCcw className="h-3.5 w-3.5" />Discard</button><button type="button" disabled={!dirty || saving || loading} onClick={() => void save()} className="inline-flex min-h-9 items-center gap-1.5 bg-sky-200 px-3 text-[10px] font-semibold text-slate-950 transition hover:bg-sky-100 disabled:opacity-40"><Save className="h-3.5 w-3.5" />{saving ? 'Saving…' : 'Save changes'}</button></div></div>
  </div>;
};

export default SupportChatPromptSettings;
