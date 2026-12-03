'use client';

import { useState } from 'react';
import { Bell, Check, CreditCard, LoaderCircle } from 'lucide-react';
import { apiClient } from '@/lib/api';
import type { NotificationItem } from '../ClientDashboard/ClientDashboard_types';

interface ClientNotificationsProps {
  notifications: NotificationItem[];
  onRefresh: () => void;
  onOpenBilling: () => void;
  onOpenSupportChat: () => void;
}

export default function ClientNotifications({ notifications, onRefresh, onOpenBilling, onOpenSupportChat }: ClientNotificationsProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const markRead = async (notification: NotificationItem) => {
    if (notification.isRead || busyId) return;
    setBusyId(notification.id);
    setError('');
    try {
      const response = await apiClient.markClientNotificationRead(notification.id);
      if (!response.success) throw new Error(response.message || 'Could not update notification.');
      onRefresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update notification.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="mx-auto w-full max-w-5xl space-y-5 text-white">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-sky-300">Account updates</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Notifications</h1>
        <p className="mt-2 text-sm text-white/48">System updates and billing reminders for your account. Project conversations are in each build; site issues go through Repair.</p>
      </header>
      {error && <p role="alert" className="border border-rose-300/20 bg-rose-300/[.05] px-4 py-3 text-sm text-rose-200">{error}</p>}
      {notifications.length ? <div className="divide-y divide-white/[.07] overflow-hidden rounded-xl border border-white/[.09] bg-white/[.02]">
        {notifications.map(notification => {
          const billing = notification.subject.toLowerCase().includes('payment reminder');
          const liveChatReply = notification.subject.toLowerCase().includes('live chat reply');
          return <article key={notification.id} className={`flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5 ${notification.isRead ? '' : 'bg-sky-300/[.025]'}`}>
            <div className="flex min-w-0 gap-3">
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg border ${billing ? 'border-amber-300/20 bg-amber-300/[.06] text-amber-200' : 'border-sky-300/20 bg-sky-300/[.06] text-sky-200'}`}>{billing ? <CreditCard className="h-4 w-4" /> : <Bell className="h-4 w-4" />}</span>
              <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-semibold text-white/90">{notification.subject || 'Account update'}</h2>{!notification.isRead && <span className="rounded-full bg-sky-300/10 px-2 py-0.5 text-[10px] font-medium text-sky-200">New</span>}</div><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-white/58">{notification.content}</p><p className="mt-2 text-[11px] text-white/35">{new Date(notification.createdAt).toLocaleString()} · {notification.sender || 'Sitemendr'}</p></div>
            </div>
            <div className="flex shrink-0 items-center gap-2 pl-12 sm:pl-0">
              {billing && <button type="button" onClick={onOpenBilling} className="min-h-9 border border-sky-300/20 px-3 text-xs font-medium text-sky-100 hover:bg-sky-300/[.06]">Open billing</button>}
              {liveChatReply && <button type="button" onClick={onOpenSupportChat} className="min-h-9 border border-sky-300/20 px-3 text-xs font-medium text-sky-100 hover:bg-sky-300/[.06]">Open chat</button>}
              {!notification.isRead && <button type="button" onClick={() => void markRead(notification)} disabled={busyId !== null} className="inline-flex min-h-9 items-center gap-1.5 border border-white/10 px-3 text-xs text-white/65 hover:bg-white/[.04] disabled:opacity-50">{busyId === notification.id ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}Mark read</button>}
            </div>
          </article>;
        })}
      </div> : <div className="grid min-h-64 place-items-center border border-dashed border-white/10 px-5 text-center"><div><Bell className="mx-auto h-7 w-7 text-white/25" /><p className="mt-3 text-sm font-medium text-white/75">You’re all caught up</p><p className="mt-1 text-xs text-white/40">Account notices and billing reminders will appear here.</p></div></div>}
    </section>
  );
}
