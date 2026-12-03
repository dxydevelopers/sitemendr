'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, BookOpen, Loader2, Plus, RotateCcw, Save, Sparkles, Trash2 } from 'lucide-react';
import { apiClient } from '@/lib/api';

interface KnowledgeArticle {
  id: string;
  title: string;
  category: string;
  keywords: string[];
  enabled: boolean;
  order: number;
  content: string;
}

const createId = () => `custom-${typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`}`;
const normalizeOrder = (articles: KnowledgeArticle[]) => articles.map((article, order) => ({ ...article, order }));
const previewSamples = [
  'I need help signing in to my account.',
  'Where do I find updates about my website build?',
  'How can I report a problem with my website?',
  'Where can I check an invoice or payment?',
  'I want to talk to a person.'
];

const SupportChatKnowledgeSettings: React.FC = () => {
  const [articles, setArticles] = useState<KnowledgeArticle[]>([]);
  const [savedSnapshot, setSavedSnapshot] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [mobilePanel, setMobilePanel] = useState<'list' | 'edit'>('list');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [previewQuestion, setPreviewQuestion] = useState(previewSamples[0]);
  const [previewAnswer, setPreviewAnswer] = useState('');
  const [previewProvider, setPreviewProvider] = useState('');
  const [previewing, setPreviewing] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const sorted = useMemo(() => [...articles].sort((a, b) => a.order - b.order), [articles]);
  const selected = sorted.find(article => article.id === selectedId) || sorted[0];
  const dirty = !loading && savedSnapshot !== JSON.stringify(articles);

  useEffect(() => {
    let active = true;
    void apiClient.getAdminSupportChatKnowledge().then(response => {
      if (!active) return;
      const next = response.success && response.data?.articles ? response.data.articles : [];
      setArticles(normalizeOrder(next));
      setSavedSnapshot(JSON.stringify(normalizeOrder(next)));
      setSelectedId(next[0]?.id || '');
      if (!response.success) setError(response.message || 'Could not load assistant guidance.');
    }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : 'Could not load assistant guidance.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const updateSelected = (update: (article: KnowledgeArticle) => KnowledgeArticle) => {
    if (!selected) return;
    setArticles(current => current.map(article => article.id === selected.id ? update(article) : article));
    setPreviewAnswer('');
    setPreviewProvider('');
  };

  const previewAnswerForQuestion = async () => {
    if (!previewQuestion.trim()) { setPreviewError('Enter a sample question first.'); return; }
    setPreviewing(true); setPreviewError(''); setPreviewAnswer(''); setPreviewProvider('');
    try {
      const response = await apiClient.previewAdminSupportChatKnowledge(previewQuestion.trim(), { articles: normalizeOrder(sorted) });
      if (!response.success || !response.message) throw new Error(response.message || 'Could not generate a preview answer.');
      setPreviewAnswer(response.message);
      setPreviewProvider(response.provider || '');
    } catch (reason) { setPreviewError(reason instanceof Error ? reason.message : 'Could not generate a preview answer.'); }
    finally { setPreviewing(false); }
  };

  const addArticle = () => {
    if (sorted.length >= 24) return;
    const article: KnowledgeArticle = { id: createId(), title: 'New guidance', category: 'General', keywords: [], enabled: true, order: sorted.length, content: '' };
    setArticles(current => [...current, article]);
    setSelectedId(article.id);
    setMobilePanel('edit');
    setNotice('Add verified guidance, then save to make it available to the assistant.');
    setError('');
  };

  const moveArticle = (id: string, direction: -1 | 1) => {
    const next = [...sorted];
    const index = next.findIndex(article => article.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setArticles(normalizeOrder(next));
  };

  const deleteSelected = () => {
    if (!selected || !selected.id.startsWith('custom-')) return;
    const next = normalizeOrder(sorted.filter(article => article.id !== selected.id));
    setArticles(next);
    setSelectedId(next[0]?.id || '');
    setMobilePanel('list');
  };

  const save = async () => {
    if (sorted.some(article => article.enabled && (!article.title.trim() || !article.content.trim()))) {
      setError('Each enabled article needs a title and verified guidance.');
      return;
    }
    setSaving(true); setError(''); setNotice('');
    const next = normalizeOrder(sorted).map(article => ({ ...article, title: article.title.trim(), category: article.category.trim() || 'General', keywords: article.keywords.map(item => item.trim()).filter(Boolean) }));
    try {
      const response = await apiClient.updateAdminSupportChatKnowledge({ articles: next });
      if (!response.success) throw new Error(response.message || 'Could not save assistant guidance.');
      const saved = normalizeOrder(response.data?.articles || next);
      setArticles(saved); setSavedSnapshot(JSON.stringify(saved)); setNotice('Approved guidance is saved and will be used in new assistant replies.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not save assistant guidance.'); }
    finally { setSaving(false); }
  };

  return <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      {error && <p role="alert" className="mb-3 border border-rose-300/20 bg-rose-300/[.05] px-3 py-2 text-[11px] text-rose-100">{error}</p>}
      {notice && <p role="status" className="mb-3 border border-emerald-300/20 bg-emerald-300/[.05] px-3 py-2 text-[11px] text-emerald-100">{notice}</p>}
      <div className="mx-auto grid w-full max-w-7xl gap-3 pb-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className={(mobilePanel === 'list' ? 'block' : 'hidden') + ' min-w-0 border border-white/[.09] bg-[#0b1017] lg:block lg:overflow-y-auto'}>
          <div className="flex items-center justify-between gap-2 border-b border-white/[.08] px-3.5 py-3.5"><div><h2 className="text-xs font-semibold text-white/85">Knowledge articles</h2><p className="mt-1 text-[10px] text-white/40">{sorted.filter(article => article.enabled).length} active · {sorted.length} total</p></div><button type="button" onClick={addArticle} disabled={sorted.length >= 24 || loading} aria-label="Add knowledge article" title="Add knowledge article" className="grid h-8 w-8 place-items-center border border-white/10 text-white/65 transition hover:bg-white/[.05] disabled:opacity-40"><Plus className="h-4 w-4" /></button></div>
          {loading ? <div className="space-y-2 p-3"><div className="h-12 animate-pulse bg-white/[.035]" /><div className="h-12 animate-pulse bg-white/[.035]" /><div className="h-12 animate-pulse bg-white/[.035]" /></div> : sorted.length ? <div className="divide-y divide-white/[.06]">{sorted.map((article, index) => <div key={article.id} className={'flex items-center gap-1 px-2 py-1.5 ' + (selected?.id === article.id ? 'bg-sky-200/[.055]' : '')}>
            <button type="button" onClick={() => { setSelectedId(article.id); setMobilePanel('edit'); }} className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 px-2 text-left"><span className={'h-1.5 w-1.5 shrink-0 rounded-full ' + (article.enabled ? 'bg-emerald-300' : 'bg-white/20')} /><span className="min-w-0 flex-1"><span className="block truncate text-[10px] font-medium text-white/78">{article.title}</span><span className="mt-0.5 block text-[9px] text-white/35">{article.category}</span></span></button>
            <div className="flex shrink-0"><button type="button" aria-label="Move article up" disabled={!index} onClick={() => moveArticle(article.id, -1)} className="grid h-7 w-6 place-items-center text-white/30 hover:text-white disabled:opacity-15"><ArrowUp className="h-3 w-3" /></button><button type="button" aria-label="Move article down" disabled={index === sorted.length - 1} onClick={() => moveArticle(article.id, 1)} className="grid h-7 w-6 place-items-center text-white/30 hover:text-white disabled:opacity-15"><ArrowDown className="h-3 w-3" /></button></div>
          </div>)}</div> : <p className="p-4 text-[11px] text-white/40">No knowledge articles yet.</p>}
          <div className="border-t border-white/[.07] px-3 py-3"><p className="text-[9px] leading-4 text-white/35">Only enabled, saved guidance is considered for assistant answers. Chat messages do not automatically change these articles.</p></div>
        </aside>

        <main className={(mobilePanel === 'list' ? 'hidden' : 'block') + ' min-w-0 border border-white/[.09] bg-[#0b1017] lg:block lg:overflow-y-auto'}>
          <div className="flex min-h-12 items-center justify-between gap-3 border-b border-white/[.08] px-3.5 py-2.5 sm:px-5"><button type="button" onClick={() => setMobilePanel('list')} className="min-h-8 text-[10px] font-medium text-white/50 hover:text-white lg:hidden">← Articles</button><div className="min-w-0"><h2 className="truncate text-xs font-semibold text-white/85">{selected?.title || 'Assistant knowledge'}</h2><p className="mt-0.5 text-[9px] text-white/38">Verified answers and workflows for Sitemendr Live Support</p></div></div>
          {selected ? <div className="space-y-4 p-3.5 sm:space-y-5 sm:p-5">
            <section className="border border-white/[.08] bg-[#090d13] p-3.5 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><BookOpen className="h-4 w-4 text-sky-200" /><p className="text-[10px] font-semibold text-white/70">Article details</p></div><label className="inline-flex min-h-8 items-center gap-2 text-[10px] text-white/55"><input type="checkbox" checked={selected.enabled} onChange={event => updateSelected(article => ({ ...article, enabled: event.target.checked }))} className="accent-sky-200" />Use in answers</label></div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="block text-[9px] font-medium text-white/42">Title<input aria-label="Article title" maxLength={120} value={selected.title} onChange={event => updateSelected(article => ({ ...article, title: event.target.value }))} className="mt-1.5 min-h-10 w-full border border-white/10 bg-black/20 px-3 text-xs text-white outline-none focus:border-sky-200/35" /></label><label className="block text-[9px] font-medium text-white/42">Category<input aria-label="Article category" maxLength={64} value={selected.category} onChange={event => updateSelected(article => ({ ...article, category: event.target.value }))} className="mt-1.5 min-h-10 w-full border border-white/10 bg-black/20 px-3 text-xs text-white outline-none focus:border-sky-200/35" /></label></div>
              <label className="mt-3 block text-[9px] font-medium text-white/42">Search keywords <span className="font-normal text-white/30">(comma separated)</span><input aria-label="Search keywords" maxLength={1000} value={selected.keywords.join(', ')} onChange={event => updateSelected(article => ({ ...article, keywords: event.target.value.split(',').slice(0, 30) }))} className="mt-1.5 min-h-10 w-full border border-white/10 bg-black/20 px-3 text-xs text-white outline-none focus:border-sky-200/35" placeholder="account, password, sign in" /></label>
              <label className="mt-3 block text-[9px] font-medium text-white/42">Verified guidance<textarea aria-label="Verified guidance" maxLength={6000} rows={12} value={selected.content} onChange={event => updateSelected(article => ({ ...article, content: event.target.value }))} className="mt-1.5 min-h-64 w-full resize-y border border-white/10 bg-black/20 px-3 py-2.5 text-xs leading-5 text-white outline-none focus:border-sky-200/35" placeholder="Write only facts and steps the Sitemendr team has verified." /></label>
              <p className="mt-2 text-[9px] text-white/32">{selected.content.length.toLocaleString()} / 6,000 characters. Write the real client-facing steps; avoid promises that depend on individual account data.</p>
            </section>
            <section aria-label="Preview an assistant answer" className="border border-sky-200/[.13] bg-sky-200/[.025] p-3.5 sm:p-4">
              <div className="flex items-start gap-2.5"><Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-sky-200" /><div><h3 className="text-[10px] font-semibold text-white/80">Try a sample question</h3><p className="mt-1 text-[9px] leading-4 text-white/42">The preview uses your current edits, even before saving. It makes one AI request and does not save a chat.</p></div></div>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row"><select aria-label="Sample question" value={previewSamples.includes(previewQuestion) ? previewQuestion : '__custom'} onChange={event => { if (event.target.value !== '__custom') setPreviewQuestion(event.target.value); else setPreviewQuestion(''); setPreviewAnswer(''); setPreviewError(''); }} className="min-h-10 min-w-0 flex-1 border border-white/10 bg-[#090d13] px-3 text-[11px] text-white outline-none focus:border-sky-200/35"><option value="__custom">Write a question…</option>{previewSamples.map(question => <option key={question} value={question}>{question}</option>)}</select><button type="button" onClick={() => void previewAnswerForQuestion()} disabled={previewing || loading || !sorted.some(article => article.enabled)} className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 bg-sky-200 px-3 text-[10px] font-semibold text-slate-950 transition hover:bg-sky-100 disabled:opacity-45">{previewing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}{previewing ? 'Generating…' : 'Preview answer'}</button></div>
              {(!previewSamples.includes(previewQuestion) || previewQuestion === '') && <textarea aria-label="Custom sample question" maxLength={1200} rows={2} value={previewQuestion} onChange={event => { setPreviewQuestion(event.target.value); setPreviewAnswer(''); setPreviewError(''); }} className="mt-2 min-h-16 w-full resize-y border border-white/10 bg-[#090d13] px-3 py-2 text-[11px] leading-5 text-white outline-none placeholder:text-white/32 focus:border-sky-200/35" placeholder="Ask something a client might ask…" />}
              {previewError && <p role="alert" className="mt-3 border border-rose-300/20 bg-rose-300/[.05] px-3 py-2 text-[10px] text-rose-100">{previewError}</p>}
              {previewAnswer && <div role="status" className="mt-3 border border-white/[.09] bg-[#090d13] px-3 py-3"><p className="text-[9px] font-semibold uppercase tracking-[.08em] text-sky-100/55">Preview answer{previewProvider ? ` · ${previewProvider}` : ''}</p><p className="mt-2 whitespace-pre-wrap text-[11px] leading-5 text-white/75">{previewAnswer}</p></div>}
            </section>
            {selected.id.startsWith('custom-') && <button type="button" onClick={deleteSelected} className="inline-flex min-h-9 items-center gap-2 px-1 text-[10px] font-medium text-rose-200/70 hover:text-rose-100"><Trash2 className="h-3.5 w-3.5" />Delete this article</button>}
          </div> : <div className="grid min-h-52 place-items-center p-6 text-center text-[11px] text-white/40">Select an article or add verified guidance.</div>}
        </main>
      </div>
    </div>
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-white/[.08] bg-[#0b1017]/95 px-3 py-2.5 backdrop-blur sm:px-5"><span className="text-[10px] text-white/42">{loading ? 'Loading guidance…' : dirty ? 'Unsaved changes' : 'All changes saved'}</span><div className="flex items-center gap-2"><button type="button" disabled={!dirty || saving} onClick={() => { if (savedSnapshot) setArticles(JSON.parse(savedSnapshot) as KnowledgeArticle[]); setError(''); setNotice(''); }} className="inline-flex min-h-9 items-center gap-1.5 px-2 text-[10px] font-medium text-white/50 hover:text-white disabled:opacity-30"><RotateCcw className="h-3.5 w-3.5" />Discard</button><button type="button" disabled={!dirty || saving || loading} onClick={() => void save()} className="inline-flex min-h-9 items-center gap-1.5 bg-sky-200 px-3 text-[10px] font-semibold text-slate-950 transition hover:bg-sky-100 disabled:opacity-40"><Save className="h-3.5 w-3.5" />{saving ? 'Saving…' : 'Save guidance'}</button></div></div>
  </div>;
};

export default SupportChatKnowledgeSettings;
