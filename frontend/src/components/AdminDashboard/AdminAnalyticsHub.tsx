'use client';

import { ArrowRight, BarChart3, Globe2 } from 'lucide-react';

interface AdminAnalyticsHubProps {
  onSelect: (view: 'business' | 'traffic') => void;
}

const destinations = [
  {
    id: 'business' as const,
    title: 'Business analytics',
    description: 'Client growth, project delivery, payments, and operational attention.',
    detail: 'Clients · Projects · Payments',
    icon: BarChart3,
    accent: 'text-sky-200 bg-sky-300/10 border-sky-300/20',
  },
  {
    id: 'traffic' as const,
    title: 'Website traffic',
    description: 'Public-site visitors, acquisition channels, popular pages, and tracked actions.',
    detail: 'Visitors · Sources · Pages',
    icon: Globe2,
    accent: 'text-violet-200 bg-violet-300/10 border-violet-300/20',
  },
];

export default function AdminAnalyticsHub({ onSelect }: AdminAnalyticsHubProps) {
  return (
    <main className="mx-auto w-full max-w-5xl space-y-7 pb-10">
      <header className="border-b border-white/10 pb-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-sky-300">Business intelligence</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-4xl">Analytics</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-white/55">Choose a view. Business operations and public website activity are reported separately.</p>
      </header>
      <section aria-label="Analytics views" className="grid gap-3 md:grid-cols-2">
        {destinations.map(destination => <button key={destination.id} type="button" onClick={() => onSelect(destination.id)} className="group flex min-h-48 flex-col border border-white/10 bg-white/[0.02] p-5 text-left transition hover:border-white/20 hover:bg-white/[0.04] focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 sm:p-6">
          <span className={`grid h-11 w-11 place-items-center border ${destination.accent}`}><destination.icon className="h-5 w-5" /></span>
          <span className="mt-5 flex w-full items-center justify-between gap-3 text-lg font-semibold text-white">{destination.title}<ArrowRight className="h-4 w-4 shrink-0 text-white/40 transition group-hover:translate-x-1 group-hover:text-white" /></span>
          <span className="mt-2 block max-w-lg text-sm leading-6 text-white/50">{destination.description}</span>
          <span className="mt-4 text-xs text-white/35">{destination.detail}</span>
        </button>)}
      </section>
    </main>
  );
}
