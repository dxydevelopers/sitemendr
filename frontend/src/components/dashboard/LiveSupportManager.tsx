import React, { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import { io, Socket } from 'socket.io-client';
import { ArrowLeft, Archive, BookOpen, CheckCircle2, CircleUserRound, Clock3, Info, Mail, MessageSquare, Paperclip, Phone, Search, Send, ShieldCheck, User, Wifi, WifiOff, X, Globe2, AlertCircle, SlidersHorizontal, Loader2, ChevronRight, RotateCcw } from 'lucide-react';
import type { SupportChatAttachment } from '@/lib/api';
import SupportChatPromptSettings from './SupportChatPromptSettings';
import SupportChatKnowledgeSettings from './SupportChatKnowledgeSettings';

interface ChatSessionData {
  chatId: string;
  type: string;
  timestamp: string;
  status: string;
  contact?: ChatContact;
  lastMessage?: string;
  hasUnread?: boolean;
  assignedAdminId?: string | null;
  assignedAdminName?: string | null;
  archivedAt?: string | null;
}

interface SupportSessionCursor {
  updatedAt: string;
  id: string;
}

interface SupportSessionPageInfo {
  hasMore: boolean;
  nextCursor: SupportSessionCursor | null;
}

interface ChatContact {
  accountId?: string | null;
  name: string;
  email: string;
  phone: string;
  authenticated: boolean;
  conversationCount?: number;
  sites?: Array<{ id: string; name: string; domain?: string | null; status: string }>;
}

interface ChatSession {
  chatId: string;
  type: string;
  timestamp: Date;
  messages: Message[];
  status: 'active' | 'waiting' | 'closed' | 'inactive';
  contact: ChatContact;
  lastMessage?: string;
  hasUnread: boolean;
  assignedAdminId: string | null;
  assignedAdminName: string | null;
  archivedAt: Date | null;
  lastClientMessageAt?: Date | null;
}

interface ConversationRow {
  session: ChatSession;
  conversationCount: number;
}

interface Message {
  id: string;
  text: string;
  sender: 'user' | 'bot' | 'agent';
  timestamp: Date;
  attachments?: SupportChatAttachment[];
}

interface SupportAgent { id: string; name: string }

const normalizeChatSession = (data: ChatSessionData): ChatSession => ({
  chatId: data.chatId,
  type: data.type,
  timestamp: new Date(data.timestamp),
  messages: [],
  status: data.status as ChatSession['status'],
  lastMessage: data.lastMessage,
  hasUnread: Boolean(data.hasUnread),
  assignedAdminId: data.assignedAdminId || null,
  assignedAdminName: data.assignedAdminName || null,
  archivedAt: data.archivedAt ? new Date(data.archivedAt) : null,
  contact: data.contact || { name: '', email: '', phone: '', authenticated: false }
});

const sortClientConversations = (conversations: ChatSession[]) => [...conversations].sort((a, b) =>
  Number(a.status === 'closed') - Number(b.status === 'closed') || b.timestamp.getTime() - a.timestamp.getTime()
);

const LiveSupportManager: React.FC = () => {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [sessionPages, setSessionPages] = useState<{ inbox: SupportSessionPageInfo; history: SupportSessionPageInfo; archive: SupportSessionPageInfo }>({
    inbox: { hasMore: false, nextCursor: null },
    history: { hasMore: false, nextCursor: null },
    archive: { hasMore: false, nextCursor: null }
  });
  const [loadingMore, setLoadingMore] = useState<'inbox' | 'history' | 'archive' | null>(null);
  const [selectedClient, setSelectedClient] = useState<ChatContact | null>(null);
  const [clientConversations, setClientConversations] = useState<ChatSession[]>([]);
  const [clientConversationPage, setClientConversationPage] = useState<SupportSessionPageInfo>({ hasMore: false, nextCursor: null });
  const [clientConversationsLoading, setClientConversationsLoading] = useState(false);
  const [clientConversationsLoadingMore, setClientConversationsLoadingMore] = useState(false);
  const [clientConversationsError, setClientConversationsError] = useState('');
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const selectedChatIdRef = useRef<string | null>(null);
  const [message, setMessage] = useState('');
  const [chatError, setChatError] = useState('');
  const [connected, setConnected] = useState(false);
  const [queueReady, setQueueReady] = useState(false);
  const [sending, setSending] = useState(false);
  const [clientIsTyping, setClientIsTyping] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'waiting' | 'active' | 'closed' | 'inactive'>('all');
  const [queueView, setQueueView] = useState<'inbox' | 'history' | 'archive'>('inbox');
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [supportAvailability, setSupportAvailability] = useState<'online' | 'away' | 'offline'>('online');
  const [supportAgentConnected, setSupportAgentConnected] = useState(false);
  const [resolvePanelOpen, setResolvePanelOpen] = useState(false);
  const [resolutionNote, setResolutionNote] = useState('');
  const [resolving, setResolving] = useState(false);
  const [updatingArchive, setUpdatingArchive] = useState<string | null>(null);
  const [supportAgents, setSupportAgents] = useState<SupportAgent[]>([]);
  const [activeView, setActiveView] = useState<'inbox' | 'prompts' | 'knowledge'>('inbox');
  const socketRef = useRef<Socket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const adminTypingRef = useRef(false);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeChat = sessions.find(s => s.chatId === selectedChatId);
  const attachmentHref = (url?: string) => url ? new URL(url, process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').toString() : '#';
  const waitingCount = sessions.filter(session => session.status === 'waiting').length;
  const activeCount = sessions.filter(session => session.status === 'active').length;
  const unreadCount = sessions.filter(session => session.hasUnread && !['closed', 'inactive'].includes(session.status)).length;
  const openCount = waitingCount + activeCount;
  const historyCount = sessions.filter(session => ['closed', 'inactive'].includes(session.status) && !session.archivedAt).length;
  const archiveCount = sessions.filter(session => Boolean(session.archivedAt)).length;
  const pageCountLabel = (count: number, view: 'inbox' | 'history' | 'archive') => `${count}${sessionPages[view].hasMore ? '+' : ''}`;
  const filters: Array<{ id: typeof statusFilter; label: string }> = queueView === 'inbox'
    ? [{ id: 'all', label: 'All open' }, { id: 'waiting', label: 'Waiting' }, { id: 'active', label: 'Active' }]
    : queueView === 'archive'
      ? [{ id: 'all', label: 'All archived' }]
      : [{ id: 'all', label: 'All history' }, { id: 'closed', label: 'Resolved' }, { id: 'inactive', label: 'Inactive' }];
  const visibleSessions = sessions
    .filter(session => queueView === 'inbox'
      ? ['waiting', 'active'].includes(session.status) && !session.archivedAt
      : ['closed', 'inactive'].includes(session.status) && (queueView === 'archive' ? Boolean(session.archivedAt) : !session.archivedAt))
    .filter(session => statusFilter === 'all' || session.status === statusFilter)
    .filter(session => {
      const query = searchTerm.trim().toLowerCase();
      if (!query) return true;
      return [session.contact.name, session.contact.email, session.contact.phone, session.type, session.chatId, session.lastMessage]
        .some(value => value?.toLowerCase().includes(query));
    })
    .sort((a, b) => {
      if (queueView === 'inbox') {
        const priority = (session: ChatSession) => (session.status === 'waiting' ? 2 : 0) + (session.hasUnread ? 1 : 0);
        const priorityDifference = priority(b) - priority(a);
        if (priorityDifference) return priorityDifference;
        if (a.status === 'waiting' && b.status === 'waiting') return a.timestamp.getTime() - b.timestamp.getTime();
      }
      return b.timestamp.getTime() - a.timestamp.getTime();
    });
  const visibleRows: ConversationRow[] = queueView !== 'inbox'
    ? (() => {
      const groups = new Map<string, ChatSession[]>();
      visibleSessions.forEach(session => {
        const email = session.contact.email.trim().toLowerCase();
        const key = session.contact.accountId ? `account:${session.contact.accountId}` : email ? `email:${email}` : `chat:${session.chatId}`;
        groups.set(key, [...(groups.get(key) || []), session]);
      });
      return [...groups.values()].map(group => ({
        session: [...group].sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())[0],
        conversationCount: Math.max(group.length, ...group.map(session => session.contact.conversationCount || 0))
      })).sort((a, b) => b.session.timestamp.getTime() - a.session.timestamp.getTime());
    })()
    : visibleSessions.map(session => ({ session, conversationCount: 1 }));
  const visibleClientConversations = clientConversations.filter(session => queueView === 'archive' ? Boolean(session.archivedAt) : !session.archivedAt);
  const formatListTime = (date: Date) => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(date);
  const formatWaitTime = (date: Date) => {
    const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
    return minutes < 1 ? 'Waiting now' : minutes < 60 ? `Waiting ${minutes}m` : `Waiting ${Math.floor(minutes / 60)}h ${minutes % 60}m`;
  };
  const formatMessageTime = (date: Date) => new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(date);

  const updateAvailability = (status: 'online' | 'away' | 'offline') => {
    if (!socketRef.current?.connected) { setChatError('Connect to the support queue before changing availability.'); return; }
    socketRef.current.emit('set_support_availability', { status }, (result: { success: boolean; status?: 'online' | 'away' | 'offline'; connected?: boolean; message?: string }) => {
      if (!result.success) { setChatError(result.message || 'Support availability could not be updated.'); return; }
      if (result.status) setSupportAvailability(result.status);
      if (typeof result.connected === 'boolean') setSupportAgentConnected(result.connected);
      setChatError('');
    });
  };

  useEffect(() => {
  selectedChatIdRef.current = selectedChatId;
  }, [selectedChatId]);

  useEffect(() => {
  let socketUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
  // Remove /api from the end for socket connection
  socketUrl = socketUrl.replace(/\/api$/, '');
  const authToken = localStorage.getItem('sitemendr_auth_token') || localStorage.getItem('token');
  socketRef.current = io(socketUrl, { auth: authToken ? { token: authToken } : {} });

  socketRef.current.on('connect', () => {
  setConnected(true);
  socketRef.current?.emit('admin_join', (result: { success: boolean; message?: string; status?: 'online' | 'away' | 'offline'; connected?: boolean }) => {
  setQueueReady(true);
  if (!result?.success) setChatError(result?.message || 'Admin support access could not be verified.');
  else {
    setChatError('');
    if (result.status) setSupportAvailability(result.status);
    setSupportAgentConnected(Boolean(result.connected));
    const selectedChatId = selectedChatIdRef.current;
    if (selectedChatId) socketRef.current?.emit('join_chat', selectedChatId, (joinResult: { success: boolean; status?: string; message?: string }) => {
      if (!joinResult?.success) { setChatError(joinResult?.message || 'Could not reopen the selected conversation.'); return; }
      if (joinResult.status === 'waiting') socketRef.current?.emit('agent_joined', { chatId: selectedChatId }, (agentResult: { success: boolean; message?: string }) => {
        if (!agentResult?.success) setChatError(agentResult?.message || 'Could not join this conversation.');
      });
    });
  }
  });
  });
  socketRef.current.on('disconnect', () => { setConnected(false); setQueueReady(false); });
  socketRef.current.on('support_availability', (data: { status?: 'online' | 'away' | 'offline'; connected?: boolean }) => {
    if (data.status) setSupportAvailability(data.status);
    if (typeof data.connected === 'boolean') setSupportAgentConnected(data.connected);
  });
  socketRef.current.on('support_agents', (data: SupportAgent[]) => setSupportAgents(Array.isArray(data) ? data : []));
  socketRef.current.on('support_assignment_update', (data: { chatId: string; adminId: string | null; adminName: string | null }) => {
    setSessions(previous => previous.map(session => session.chatId === data.chatId ? { ...session, assignedAdminId: data.adminId, assignedAdminName: data.adminName } : session));
    setClientConversations(previous => previous.map(session => session.chatId === data.chatId ? { ...session, assignedAdminId: data.adminId, assignedAdminName: data.adminName } : session));
  });
  socketRef.current.on('support_inbox_update', (data: { chatId: string; status?: string; hasUnread?: boolean; lastMessage?: string; timestamp?: string; archivedAt?: string | null }) => {
    const updateSession = (session: ChatSession) => session.chatId === data.chatId ? {
      ...session,
      ...(data.status && ['waiting', 'active', 'closed', 'inactive'].includes(data.status) ? { status: data.status as ChatSession['status'] } : {}),
      ...(typeof data.hasUnread === 'boolean' ? { hasUnread: data.hasUnread } : {}),
      ...('archivedAt' in data ? { archivedAt: data.archivedAt ? new Date(data.archivedAt) : null } : {}),
      ...(typeof data.lastMessage === 'string' ? { lastMessage: data.lastMessage } : {}),
      ...(data.timestamp ? { timestamp: new Date(data.timestamp) } : {})
    } : session;
    setSessions(previous => previous.map(updateSession));
    setClientConversations(previous => sortClientConversations(previous.map(updateSession)));
  });
  socketRef.current.on('typing_status', (data: { chatId: string; sender: 'user' | 'agent'; isTyping: boolean }) => {
  if (data.chatId === selectedChatIdRef.current && data.sender === 'user') setClientIsTyping(data.isTyping);
  });
  socketRef.current.on('connect_error', () => { setConnected(false); setQueueReady(false); setChatError('Live chat connection failed. Check the API connection and sign-in.'); });

  socketRef.current.on('active_sessions', (data: ChatSessionData[]) => {
  setSessions(current => data.map(s => ({
  chatId: s.chatId,
  type: s.type,
  timestamp: new Date(s.timestamp),
  messages: current.find(existing => existing.chatId === s.chatId)?.messages || [],
  status: s.status as 'active' | 'waiting' | 'closed' | 'inactive',
  lastMessage: s.lastMessage,
  hasUnread: Boolean(s.hasUnread),
  assignedAdminId: s.assignedAdminId || null,
  assignedAdminName: s.assignedAdminName || null,
  archivedAt: s.archivedAt ? new Date(s.archivedAt) : null,
  contact: s.contact || current.find(existing => existing.chatId === s.chatId)?.contact || { name: '', email: '', phone: '', authenticated: false }
  })));
  });

  socketRef.current.on('support_session_page_info', (data: { inbox?: SupportSessionPageInfo; history?: SupportSessionPageInfo; archive?: SupportSessionPageInfo }) => {
    setSessionPages({
      inbox: data.inbox || { hasMore: false, nextCursor: null },
      history: data.history || { hasMore: false, nextCursor: null },
      archive: data.archive || { hasMore: false, nextCursor: null }
    });
  });

  socketRef.current.on('chat_history', (messages: Message[]) => {
  setSessions(prev => prev.map(s => {
  if (s.chatId === selectedChatIdRef.current) {
  return {
  ...s,
  messages: messages.map(m => ({ ...m, timestamp: new Date(m.timestamp) }))
  };
  }
  return s;
  }));
  });

  socketRef.current.on('new_support_request', (data: { chatId: string, type: string, timestamp: string, contact?: ChatContact }) => {
  setSessions(prev => {
  if (prev.find(s => s.chatId === data.chatId)) return prev.map(s => s.chatId === data.chatId
  ? { ...s, type: data.type, timestamp: new Date(data.timestamp), status: 'waiting', hasUnread: true, contact: data.contact || s.contact }
  : s);
  return [...prev, {
  chatId: data.chatId,
  type: data.type,
  timestamp: new Date(data.timestamp),
  messages: [],
  status: 'waiting',
  lastMessage: '',
  hasUnread: true,
  assignedAdminId: null,
  assignedAdminName: null,
  archivedAt: null,
  contact: data.contact || { name: '', email: '', phone: '', authenticated: false }
  }];
  });
  });

  socketRef.current.on('receive_message', (data: Message & { chatId: string }) => {
  if (data.sender === 'user' && data.chatId === selectedChatIdRef.current) setClientIsTyping(false);
  const updateMessage = (session: ChatSession) => {
  if (session.chatId === data.chatId) {
  return {
  ...session,
  lastMessage: data.text || (data.attachments?.length ? 'Sent an attachment' : session.lastMessage),
  timestamp: new Date(data.timestamp),
  messages: session.messages.some(message => message.id === data.id) ? session.messages : [...session.messages, { ...data, timestamp: new Date(data.timestamp) }]
  };
  }
  return session;
  };
  setSessions(prev => prev.map(updateMessage));
  setClientConversations(prev => sortClientConversations(prev.map(updateMessage)));
  });

  return () => {
  if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
  socketRef.current?.disconnect();
  };
  }, []);

  const joinChat = (chatId: string) => {
  if (sessions.find(session => session.chatId === chatId)?.archivedAt) {
    setChatError('Restore this conversation from Archive before opening it.');
    return;
  }
  if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
  if (adminTypingRef.current && selectedChatIdRef.current) socketRef.current?.emit('set_typing', { chatId: selectedChatIdRef.current, isTyping: false });
  adminTypingRef.current = false;
  setClientIsTyping(false);
  setSelectedChatId(chatId);
  selectedChatIdRef.current = chatId;
  setResolvePanelOpen(false);
  setResolutionNote('');
  setDetailsOpen(false);
  setChatError('');
  if (!socketRef.current?.connected || !connected) { setChatError('Live chat is disconnected. Reconnect before opening a conversation.'); return; }
  socketRef.current.emit('join_chat', chatId, (result: { success: boolean; status?: string; message?: string }) => {
  if (!result?.success) { setChatError(result?.message || 'Could not open this conversation.'); return; }
  if (result.status === 'closed') {
    setSessions(prev => prev.map(session => session.chatId === chatId ? { ...session, status: result.status as ChatSession['status'] } : session));
    return;
  }
  if (result.status === 'inactive' || result.status === 'bot') {
    socketRef.current?.emit('admin_reopen_support_chat', { chatId }, (reopened: { success: boolean; adminId?: string; adminName?: string; message?: string }) => {
      if (!reopened?.success) { setChatError(reopened?.message || 'This conversation could not be continued.'); return; }
      setSessions(prev => prev.map(session => session.chatId === chatId ? { ...session, status: 'active', hasUnread: false, assignedAdminId: reopened.adminId || session.assignedAdminId, assignedAdminName: reopened.adminName || session.assignedAdminName } : session));
      setClientConversations(prev => sortClientConversations(prev.map(session => session.chatId === chatId ? { ...session, status: 'active', hasUnread: false, assignedAdminId: reopened.adminId || session.assignedAdminId, assignedAdminName: reopened.adminName || session.assignedAdminName } : session)));
    });
    return;
  }
  socketRef.current?.emit('agent_joined', { chatId }, (joined: { success: boolean; message?: string }) => {
  if (!joined?.success) { setChatError(joined?.message || 'Could not join this conversation.'); return; }
  setSessions(prev => prev.map(s => s.chatId === chatId ? { ...s, status: 'active' } : s));
  });
  });
  };

  const handleAdminMessageChange = (value: string) => {
  setMessage(value);
  if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
  if (!selectedChatId || !value.trim() || !['waiting', 'active'].includes(activeChat?.status || '')) {
  if (adminTypingRef.current && selectedChatId) socketRef.current?.emit('set_typing', { chatId: selectedChatId, isTyping: false });
  adminTypingRef.current = false;
  return;
  }
  if (!adminTypingRef.current) socketRef.current?.emit('set_typing', { chatId: selectedChatId, isTyping: true });
  adminTypingRef.current = true;
  typingTimeoutRef.current = setTimeout(() => {
  if (adminTypingRef.current && selectedChatIdRef.current) socketRef.current?.emit('set_typing', { chatId: selectedChatIdRef.current, isTyping: false });
  adminTypingRef.current = false;
  }, 1200);
  };

  const handleSendMessage = (e: React.FormEvent) => {
  e.preventDefault();
  const content = message.trim();
  if (!content || !selectedChatId || sending) return;
  if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
  if (adminTypingRef.current) socketRef.current?.emit('set_typing', { chatId: selectedChatId, isTyping: false });
  adminTypingRef.current = false;
  setClientIsTyping(false);
  if (!socketRef.current?.connected) { setChatError('Live chat is disconnected. The reply was not sent.'); return; }
  setSending(true); setChatError('');
  socketRef.current.emit('send_message', { chatId: selectedChatId, text: content }, (result: { success: boolean; data?: Message; message?: string }) => {
  setSending(false);
  if (!result?.success || !result.data) { setChatError(result?.message || 'The reply could not be sent.'); return; }
  const appendReply = (session: ChatSession) => session.chatId === selectedChatId
    ? { ...session, lastMessage: content, timestamp: new Date(result.data!.timestamp), messages: session.messages.some(item => item.id === result.data?.id) ? session.messages : [...session.messages, { ...result.data!, timestamp: new Date(result.data!.timestamp) }] }
    : session;
  setSessions(prev => prev.map(appendReply));
  setClientConversations(prev => sortClientConversations(prev.map(appendReply)));
  setMessage('');
  });
  };

  const resolveChat = () => {
    if (!selectedChatId || activeChat?.status === 'closed' || !socketRef.current?.connected || resolving) return;
    const chatId = selectedChatId;
    const note = resolutionNote.trim();
    if (note.length > 4000) { setChatError('Keep the closing note under 4,000 characters.'); return; }
    setResolving(true);
    setChatError('');
    const finishResolution = () => {
      socketRef.current?.emit('close_chat', { chatId }, (result: { success: boolean; message?: string }) => {
        setResolving(false);
        if (!result?.success) { setChatError(result?.message || 'Could not resolve this conversation.'); return; }
        setClientIsTyping(false);
        setResolvePanelOpen(false);
        setResolutionNote('');
        const markResolved = (session: ChatSession) => session.chatId === chatId ? { ...session, status: 'closed' as const, hasUnread: false } : session;
        setSessions(prev => prev.map(markResolved));
        setClientConversations(prev => sortClientConversations(prev.map(markResolved)));
      });
    };
    if (!note) { finishResolution(); return; }
    socketRef.current.emit('send_message', { chatId, text: note }, (sent: { success: boolean; data?: Message; message?: string }) => {
      if (!sent.success || !sent.data) { setResolving(false); setChatError(sent.message || 'The closing note could not be sent.'); return; }
      setSessions(prev => prev.map(session => session.chatId === chatId ? {
        ...session,
        lastMessage: sent.data!.text,
        timestamp: new Date(sent.data!.timestamp),
        messages: session.messages.some(existing => existing.id === sent.data!.id) ? session.messages : [...session.messages, { ...sent.data!, timestamp: new Date(sent.data!.timestamp) }]
      } : session));
      setClientConversations(prev => sortClientConversations(prev.map(session => session.chatId === chatId ? {
        ...session,
        lastMessage: sent.data!.text,
        timestamp: new Date(sent.data!.timestamp),
        messages: session.messages.some(existing => existing.id === sent.data!.id) ? session.messages : [...session.messages, { ...sent.data!, timestamp: new Date(sent.data!.timestamp) }]
      } : session)));
      finishResolution();
    });
  };

  const assignChat = (adminId: string) => {
    if (!selectedChatId || !socketRef.current?.connected) return;
    setChatError('');
    socketRef.current.emit('assign_chat', { chatId: selectedChatId, adminId }, (result: { success: boolean; message?: string }) => {
      if (!result.success) setChatError(result.message || 'Conversation assignment could not be updated.');
    });
  };

  const toggleConversationArchive = (session: ChatSession) => {
    if (!socketRef.current?.connected || updatingArchive) return;
    const event = session.archivedAt ? 'restore_support_chat' : 'archive_support_chat';
    const destinationView = event === 'archive_support_chat' ? 'archive' : 'history';
    const previousArchivedAt = session.archivedAt;
    const optimisticArchivedAt = event === 'archive_support_chat' ? new Date() : null;
    setUpdatingArchive(session.chatId);
    setChatError('');
    const update = (item: ChatSession, archivedAt: Date | null) => item.chatId === session.chatId ? { ...item, archivedAt, timestamp: archivedAt || new Date() } : item;
    setSessions(current => current.map(item => update(item, optimisticArchivedAt)));
    setClientConversations(current => sortClientConversations(current.map(item => update(item, optimisticArchivedAt))));
    setQueueView(destinationView);
    setStatusFilter('all');
    socketRef.current.emit(event, { chatId: session.chatId }, (result: { success: boolean; archivedAt?: string; message?: string }) => {
      setUpdatingArchive(null);
      if (!result?.success) {
        setSessions(current => current.map(item => update(item, previousArchivedAt)));
        setClientConversations(current => sortClientConversations(current.map(item => update(item, previousArchivedAt))));
        setQueueView(event === 'archive_support_chat' ? 'history' : 'archive');
        setChatError(result?.message || 'Conversation archive state could not be updated.');
        return;
      }
      if (event === 'archive_support_chat' && result.archivedAt) {
        const savedArchivedAt = new Date(result.archivedAt);
        setSessions(current => current.map(item => update(item, savedArchivedAt)));
        setClientConversations(current => sortClientConversations(current.map(item => update(item, savedArchivedAt))));
      }
    });
  };

  const loadMoreSessions = () => {
    const view = queueView;
    const page = sessionPages[view];
    if (!page.hasMore || !page.nextCursor || !socketRef.current?.connected || loadingMore) return;
    setLoadingMore(view);
    setChatError('');
    socketRef.current.emit('load_support_sessions', { view, cursor: page.nextCursor }, (result: { success: boolean; sessions?: ChatSessionData[]; hasMore?: boolean; nextCursor?: SupportSessionCursor | null; message?: string }) => {
      setLoadingMore(null);
      if (!result?.success || !Array.isArray(result.sessions)) {
        setChatError(result?.message || 'More conversations could not be loaded. Try again.');
        return;
      }
      setSessions(current => {
        const merged = new Map(current.map(session => [session.chatId, session]));
        result.sessions!.forEach(item => {
          const existing = merged.get(item.chatId);
          merged.set(item.chatId, {
            chatId: item.chatId,
            type: item.type,
            timestamp: new Date(item.timestamp),
            messages: existing?.messages || [],
            status: item.status as ChatSession['status'],
            lastMessage: item.lastMessage,
            hasUnread: Boolean(item.hasUnread),
            assignedAdminId: item.assignedAdminId || null,
            assignedAdminName: item.assignedAdminName || null,
            archivedAt: item.archivedAt ? new Date(item.archivedAt) : null,
            contact: item.contact || existing?.contact || { name: '', email: '', phone: '', authenticated: false }
          });
        });
        return [...merged.values()];
      });
      setSessionPages(current => ({
        ...current,
        [view]: { hasMore: Boolean(result.hasMore), nextCursor: result.nextCursor || null }
      }));
    });
  };

  const clientSessionIdentity = (contact: ChatContact, fallbackChatId: string) => contact.accountId
    ? { accountId: contact.accountId }
    : contact.email.trim()
      ? { guestEmail: contact.email.trim().toLowerCase() }
      : { chatId: fallbackChatId };

  const openClientConversations = (contact: ChatContact, fallbackChatId: string) => {
    if (!socketRef.current?.connected) { setChatError('Live chat is disconnected. Reconnect before opening this client.'); return; }
    const cached = sessions.filter(session => contact.accountId
      ? session.contact.accountId === contact.accountId
      : contact.email.trim()
        ? !session.contact.accountId && session.contact.email.trim().toLowerCase() === contact.email.trim().toLowerCase()
        : session.chatId === fallbackChatId);
    setSelectedClient(contact);
    setSelectedChatId(null);
    selectedChatIdRef.current = null;
    setClientConversations(sortClientConversations(cached));
    setClientConversationPage({ hasMore: false, nextCursor: null });
    setClientConversationsLoading(true);
    setClientConversationsError('');
    setDetailsOpen(false);
    const identity = clientSessionIdentity(contact, fallbackChatId);
    socketRef.current.emit('load_client_support_sessions', { ...identity }, (result: { success: boolean; sessions?: ChatSessionData[]; hasMore?: boolean; nextCursor?: SupportSessionCursor | null; message?: string }) => {
      setClientConversationsLoading(false);
      if (!result?.success || !Array.isArray(result.sessions)) {
        setClientConversationsError(result?.message || 'This client’s conversations could not be loaded.');
        return;
      }
      const loaded = result.sessions.map(item => {
        const session = normalizeChatSession(item);
        return { ...session, contact: { ...session.contact, sites: contact.sites || [], conversationCount: contact.conversationCount } };
      });
      setClientConversations(sortClientConversations(loaded));
      setClientConversationPage({ hasMore: Boolean(result.hasMore), nextCursor: result.nextCursor || null });
      setSessions(current => {
        const merged = new Map(current.map(session => [session.chatId, session]));
        loaded.forEach(session => merged.set(session.chatId, { ...merged.get(session.chatId), ...session, messages: merged.get(session.chatId)?.messages || [] }));
        return [...merged.values()];
      });
    });
  };

  const loadMoreClientConversations = () => {
    if (!selectedClient || !clientConversationPage.hasMore || !clientConversationPage.nextCursor || !socketRef.current?.connected || clientConversationsLoadingMore) return;
    setClientConversationsLoadingMore(true);
    const identity = clientSessionIdentity(selectedClient, clientConversations[0]?.chatId || '');
    socketRef.current.emit('load_client_support_sessions', { ...identity, cursor: clientConversationPage.nextCursor }, (result: { success: boolean; sessions?: ChatSessionData[]; hasMore?: boolean; nextCursor?: SupportSessionCursor | null; message?: string }) => {
      setClientConversationsLoadingMore(false);
      if (!result?.success || !Array.isArray(result.sessions)) {
        setClientConversationsError(result?.message || 'Older conversations could not be loaded. Try again.');
        return;
      }
      const loaded = result.sessions.map(item => {
        const session = normalizeChatSession(item);
        return { ...session, contact: { ...session.contact, sites: selectedClient.sites || [], conversationCount: selectedClient.conversationCount } };
      });
      setClientConversations(current => sortClientConversations([...new Map([...current, ...loaded].map(session => [session.chatId, session])).values()]));
      setClientConversationPage({ hasMore: Boolean(result.hasMore), nextCursor: result.nextCursor || null });
      setSessions(current => {
        const merged = new Map(current.map(session => [session.chatId, session]));
        loaded.forEach(session => merged.set(session.chatId, { ...merged.get(session.chatId), ...session, messages: merged.get(session.chatId)?.messages || [] }));
        return [...merged.values()];
      });
    });
  };

  useEffect(() => {
  messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeChat?.messages]);

  return (
    <section className="flex h-[min(calc(100dvh_-_12rem),860px)] min-h-[min(460px,calc(100dvh_-_12rem))] flex-col overflow-hidden font-sans text-white">
      <header className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-3 sm:mb-5">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Live Chat</h1>
          <p className="mt-1 text-xs text-white/48 sm:text-sm">{activeView === 'inbox' ? 'Respond to client and guest conversations.' : activeView === 'prompts' ? 'Manage the starter questions clients see.' : 'Manage verified information used to answer client questions.'}</p>
        </div>
        {activeView === 'inbox' && <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3">
          <label className="inline-flex min-h-9 items-center gap-2 border border-white/10 bg-white/[.025] px-2.5">
            <span className={'h-1.5 w-1.5 rounded-full ' + (supportAvailability === 'online' && supportAgentConnected ? 'bg-emerald-300' : supportAvailability === 'away' ? 'bg-amber-200' : 'bg-white/35')} />
            <span className="text-[10px] text-white/48">Support</span>
            <select aria-label="Support availability" value={supportAvailability} onChange={event => updateAvailability(event.target.value as 'online' | 'away' | 'offline')} className="bg-transparent text-[11px] font-medium capitalize text-white outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70">
              <option value="online" className="bg-[#0b1017]">Online</option><option value="away" className="bg-[#0b1017]">Away</option><option value="offline" className="bg-[#0b1017]">Offline</option>
            </select>
          </label>
          <span className={'inline-flex min-h-8 items-center gap-1.5 text-[10px] ' + (connected ? 'text-emerald-200/75' : 'text-amber-100/75')}>
            {connected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}{connected ? 'Connected' : 'Reconnecting'}
          </span>
          <div className="hidden h-8 items-center gap-3 border-l border-white/10 pl-3 text-xs sm:flex">
            <span className="text-white/50"><b className="mr-1.5 font-semibold text-amber-200">{waitingCount}</b>waiting</span>
            <span className="text-white/50"><b className="mr-1.5 font-semibold text-emerald-200">{activeCount}</b>active</span>
            <span className="text-white/50"><b className="mr-1.5 font-semibold text-sky-100">{unreadCount}</b>unread</span>
          </div>
        </div>}
      </header>

      <div role="tablist" aria-label="Live Chat workspace" className="mb-3 flex shrink-0 items-center gap-1 border-b border-white/[.08]">
        <button type="button" role="tab" aria-selected={activeView === 'inbox'} onClick={() => setActiveView('inbox')} className={'inline-flex min-h-10 items-center gap-2 border-b-2 px-3 text-xs font-medium transition ' + (activeView === 'inbox' ? 'border-sky-200 text-sky-100' : 'border-transparent text-white/45 hover:text-white/75')}><MessageSquare className="h-3.5 w-3.5" />Inbox<span className="text-[10px] text-white/38">{openCount}</span></button>
        <button type="button" role="tab" aria-selected={activeView === 'prompts'} onClick={() => setActiveView('prompts')} className={'inline-flex min-h-10 items-center gap-2 border-b-2 px-3 text-xs font-medium transition ' + (activeView === 'prompts' ? 'border-sky-200 text-sky-100' : 'border-transparent text-white/45 hover:text-white/75')}><SlidersHorizontal className="h-3.5 w-3.5" />Prompts</button>
        <button type="button" role="tab" aria-selected={activeView === 'knowledge'} onClick={() => setActiveView('knowledge')} className={'inline-flex min-h-10 items-center gap-2 border-b-2 px-3 text-xs font-medium transition ' + (activeView === 'knowledge' ? 'border-sky-200 text-sky-100' : 'border-transparent text-white/45 hover:text-white/75')}><BookOpen className="h-3.5 w-3.5" />Knowledge</button>
      </div>

      {activeView === 'prompts' ? <SupportChatPromptSettings /> : activeView === 'knowledge' ? <SupportChatKnowledgeSettings /> : <>
      {chatError && <div role="alert" className="mb-3 flex shrink-0 items-center justify-between gap-3 border border-rose-300/20 bg-rose-300/[.06] px-3 py-2.5 text-xs text-rose-100"><span>{chatError}</span><button type="button" onClick={() => setChatError('')} aria-label="Dismiss message" className="rounded p-1 text-rose-100/70 hover:bg-white/10 hover:text-white"><X className="h-4 w-4" /></button></div>}
      <div className="relative grid min-h-0 flex-1 grid-cols-1 overflow-hidden border border-white/[.09] bg-[#090d13] shadow-[0_18px_50px_rgba(0,0,0,.18)] lg:grid-cols-[minmax(235px,.82fr)_minmax(0,1.55fr)] xl:grid-cols-[minmax(250px,290px)_minmax(0,1fr)_minmax(235px,280px)]">
        <aside aria-label="Conversation inbox" className={(selectedChatId ? 'hidden' : 'flex') + ' min-h-0 min-w-0 flex-col border-r border-white/[.08] bg-[#0b1017] lg:flex'}>
          {selectedClient ? <div className="shrink-0 border-b border-white/[.08] px-4 pb-4 pt-4 sm:px-5">
            <button type="button" onClick={() => { setSelectedClient(null); setClientConversations([]); setClientConversationsError(''); setDetailsOpen(false); }} className="mb-4 inline-flex min-h-8 items-center gap-1.5 text-[11px] font-medium text-white/50 transition hover:text-sky-100"><ArrowLeft className="h-3.5 w-3.5" />Back to {queueView === 'archive' ? 'archive' : 'history'}</button>
            <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 className="truncate text-sm font-semibold">{selectedClient.name || 'Guest visitor'}</h2><p className="mt-1 truncate text-[11px] text-white/42">{selectedClient.email || (selectedClient.authenticated ? 'Client account' : 'Guest conversations')}</p></div><span className="shrink-0 border border-white/[.1] px-2 py-1 text-[10px] text-white/55">{selectedClient.conversationCount || clientConversations.length} chats</span></div>
            <p className="mt-3 text-[11px] leading-5 text-white/42">The latest conversation that is still open appears first. Choose a chat to continue it.{clientConversationsLoading && clientConversations.length > 0 && <span role="status" className="ml-1.5 text-sky-100/60">Refreshing…</span>}</p>
            {clientConversationsError && <p role="alert" className="mt-3 text-[11px] text-rose-200">{clientConversationsError}</p>}
          </div> : <div className="shrink-0 border-b border-white/[.08] px-4 pb-3 pt-4 sm:px-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div><h2 className="text-sm font-semibold">{queueView === 'inbox' ? 'Inbox' : queueView === 'archive' ? 'Archive' : 'History'}</h2><p className="mt-0.5 text-[11px] text-white/42">{queueView !== 'inbox' ? `${pageCountLabel(visibleSessions.length, queueView)} chats across ${visibleRows.length} clients / guests` : `${pageCountLabel(visibleSessions.length, 'inbox')} conversations shown`}</p></div>
              <span className="inline-flex items-center gap-1.5 text-[10px] text-white/42"><span className={'h-1.5 w-1.5 rounded-full ' + (connected ? 'bg-emerald-300' : 'bg-amber-200')} />{connected ? 'Live' : 'Reconnecting'}</span>
            </div>
            <label className="relative block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
              <input type="search" value={searchTerm} onChange={event => setSearchTerm(event.target.value)} placeholder="Search conversations" aria-label="Search conversations" className="h-10 w-full border border-white/[.1] bg-white/[.025] pl-9 pr-3 text-xs text-white outline-none transition placeholder:text-white/35 focus:border-sky-200/35 focus:ring-2 focus:ring-sky-200/10" />
            </label>
            <div role="group" aria-label="Conversation section" className="mt-3 grid grid-cols-3 border border-white/[.08] bg-white/[.02] p-1">
              <button type="button" aria-pressed={queueView === 'inbox'} onClick={() => { setQueueView('inbox'); setStatusFilter('all'); setSelectedClient(null); setSelectedChatId(null); setDetailsOpen(false); }} className={'min-h-9 px-2 text-[11px] font-medium transition ' + (queueView === 'inbox' ? 'bg-sky-200/10 text-sky-100' : 'text-white/48 hover:text-white/80')}>Inbox <span className="ml-1 text-[10px] opacity-65">{pageCountLabel(openCount, 'inbox')}</span>{unreadCount > 0 && <span className="ml-1.5 inline-grid h-4 min-w-4 place-items-center bg-sky-200 px-1 text-[9px] font-bold text-slate-950">{unreadCount > 99 ? '99+' : unreadCount}</span>}</button>
              <button type="button" aria-pressed={queueView === 'history'} onClick={() => { setQueueView('history'); setStatusFilter('all'); setSelectedClient(null); setSelectedChatId(null); setDetailsOpen(false); }} className={'min-h-9 px-2 text-[11px] font-medium transition ' + (queueView === 'history' ? 'bg-sky-200/10 text-sky-100' : 'text-white/48 hover:text-white/80')}>History <span className="ml-1 text-[10px] opacity-65">{pageCountLabel(historyCount, 'history')}</span></button>
              <button type="button" aria-pressed={queueView === 'archive'} onClick={() => { setQueueView('archive'); setStatusFilter('all'); setSelectedClient(null); setSelectedChatId(null); setDetailsOpen(false); }} className={'min-h-9 px-2 text-[11px] font-medium transition ' + (queueView === 'archive' ? 'bg-sky-200/10 text-sky-100' : 'text-white/48 hover:text-white/80')}>Archive <span className="ml-1 text-[10px] opacity-65">{pageCountLabel(archiveCount, 'archive')}</span></button>
            </div>
            <div role="group" aria-label="Filter conversations" className="mt-3 flex gap-1 overflow-x-auto pb-0.5">
              {filters.map(filter => <button key={filter.id} type="button" aria-pressed={statusFilter === filter.id} onClick={() => setStatusFilter(filter.id)} className={'min-h-8 shrink-0 border-b-2 px-2 text-[10px] font-medium transition ' + (statusFilter === filter.id ? 'border-sky-200 text-sky-100' : 'border-transparent text-white/48 hover:text-white/80')}>{filter.label}{filter.id === 'waiting' && waitingCount > 0 ? <span className="ml-1.5 text-amber-200">{waitingCount}</span> : null}</button>)}
            </div>
          </div>}

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {selectedClient ? clientConversationsLoading && clientConversations.length === 0 ? <div className="space-y-3 p-4" aria-label="Loading client conversations"><div className="h-16 animate-pulse bg-white/[.035]" /><div className="h-16 animate-pulse bg-white/[.035]" /><p className="text-center text-[11px] text-white/40">Loading this client’s chats…</p></div> : visibleClientConversations.length ? visibleClientConversations.map(session => {
              const statusLabel = session.archivedAt ? 'Archived' : session.status === 'closed' ? 'Resolved' : session.status === 'inactive' ? 'Inactive · continue' : session.status === 'waiting' ? 'Waiting for an agent' : session.status === 'active' ? 'Open conversation' : 'AI chat · continue';
              const statusColor = session.status === 'waiting' ? 'text-amber-200' : session.status === 'active' ? 'text-emerald-200' : session.status === 'closed' ? 'text-white/40' : 'text-sky-100/70';
              const preview = session.lastMessage || session.messages[session.messages.length - 1]?.text || 'Conversation started';
              return <div key={session.chatId} className="flex items-stretch border-b border-white/[.06] px-4 py-3.5 transition hover:bg-white/[.025] sm:px-5">
                <button key={session.chatId} type="button" onClick={() => session.archivedAt ? setChatError('Restore this conversation from Archive before opening it.') : joinChat(session.chatId)} className="group min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-200/70">
                <span className="flex items-center justify-between gap-3"><span className={'inline-flex min-w-0 items-center gap-2 text-[10px] font-medium ' + statusColor}><span className={'h-1.5 w-1.5 shrink-0 rounded-full ' + (session.status === 'waiting' ? 'bg-amber-200' : session.status === 'active' ? 'bg-emerald-300' : session.status === 'closed' ? 'bg-white/30' : 'bg-sky-200/65')} />{statusLabel}{session.hasUnread && <span className="shrink-0 bg-sky-200 px-1.5 py-0.5 text-[9px] font-semibold text-slate-950">Needs attention</span>}</span><time className="shrink-0 text-[10px] text-white/38" dateTime={session.timestamp.toISOString()}>{formatListTime(session.timestamp)}</time></span>
                <span className="mt-1.5 block truncate text-[11px] text-white/55">{preview}</span>
                <span className="mt-2 block text-[10px] capitalize text-white/35">{session.type} chat <span className="px-1 text-white/20">/</span>{session.assignedAdminName || (session.status === 'closed' ? 'Read history' : 'Open this conversation')}</span>
                </button>
                {['closed', 'inactive'].includes(session.status) && <button type="button" onClick={() => toggleConversationArchive(session)} disabled={!connected || updatingArchive === session.chatId} aria-label={session.archivedAt ? 'Restore conversation' : 'Archive conversation'} title={session.archivedAt ? 'Restore conversation' : 'Archive conversation'} className="ml-2 inline-flex min-h-9 shrink-0 items-center gap-1.5 self-center border border-white/[.1] px-2 text-[10px] font-medium text-white/55 transition hover:border-sky-200/25 hover:text-sky-100 disabled:opacity-40 sm:px-2.5">{updatingArchive === session.chatId ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : session.archivedAt ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}<span className="hidden sm:inline">{session.archivedAt ? 'Restore' : 'Archive'}</span></button>}
              </div>;
            }) : <div className="flex min-h-56 flex-col items-center justify-center px-6 py-10 text-center"><span className="mb-3 grid h-11 w-11 place-items-center border border-white/[.09] bg-white/[.025] text-white/40"><MessageSquare className="h-5 w-5" /></span><p className="text-xs font-medium text-white/75">{clientConversations.length ? queueView === 'archive' ? 'No archived chats for this client' : 'No chats left in History' : 'No conversations for this client'}</p><p className="mt-1.5 max-w-[220px] text-[11px] leading-5 text-white/42">{clientConversations.length ? 'This client’s chats moved to the other section.' : 'Chats with this client will appear here.'}</p></div>
            : !queueReady && sessions.length === 0 ? <div className="space-y-3 p-4" aria-label="Loading conversations"><div className="h-16 animate-pulse bg-white/[.035]" /><div className="h-16 animate-pulse bg-white/[.035]" /><p className="text-center text-[11px] text-white/40">Loading inbox...</p></div> : visibleRows.length ? visibleRows.map(({ session, conversationCount }) => {
              const preview = session.lastMessage || session.messages[session.messages.length - 1]?.text || 'Conversation started';
              const isSelected = session.chatId === selectedChatId;
              const statusStyle = session.status === 'waiting' ? 'bg-amber-200' : session.status === 'active' ? 'bg-emerald-300' : 'bg-white/35';
              const openProfile = queueView !== 'inbox' ? () => openClientConversations(session.contact, session.chatId) : () => joinChat(session.chatId);
              return <button key={session.chatId} type="button" onClick={openProfile} aria-current={isSelected ? 'true' : undefined} className={'group w-full border-b border-white/[.06] px-4 py-3.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-200/70 sm:px-5 ' + (isSelected ? 'bg-sky-200/[.07]' : 'hover:bg-white/[.035]')}>
                <span className="flex items-start gap-3">
                  <span className={'mt-0.5 grid h-9 w-9 shrink-0 place-items-center border text-xs font-semibold ' + (isSelected ? 'border-sky-200/25 bg-sky-200/10 text-sky-100' : 'border-white/10 bg-white/[.035] text-white/70')}>{session.contact.name?.trim().charAt(0).toUpperCase() || <CircleUserRound className="h-4 w-4" />}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2"><span className="flex min-w-0 items-center gap-2"><span className="truncate text-xs font-semibold text-white/90">{session.contact.name || 'Guest visitor'}</span>{queueView !== 'inbox' && <span className="shrink-0 border border-white/[.1] px-1.5 py-0.5 text-[9px] font-medium text-white/50">{conversationCount} {conversationCount === 1 ? 'chat' : 'chats'}</span>}{session.hasUnread && <span className="shrink-0 bg-sky-200 px-1.5 py-0.5 text-[9px] font-semibold text-slate-950">Needs attention</span>}</span><time className="shrink-0 text-[10px] text-white/38" dateTime={session.timestamp.toISOString()}>{session.status === 'waiting' ? formatWaitTime(session.timestamp) : formatListTime(session.timestamp)}</time></span>
                    <span className="mt-1 block truncate text-[11px] text-white/48">{preview}</span>
                    <span className="mt-2 flex items-center gap-2 text-[10px] text-white/42"><span className={'h-1.5 w-1.5 rounded-full ' + statusStyle} />{session.status === 'closed' ? 'Resolved' : session.status === 'inactive' ? 'Inactive' : session.status === 'waiting' ? 'Waiting' : 'Active'}<span className="text-white/20">/</span><span className="truncate capitalize">{session.type} / {session.contact.authenticated ? 'Client' : 'Guest'}</span>{session.assignedAdminName && <><span className="text-white/20">/</span><span className="truncate text-sky-100/70">{session.assignedAdminName}</span></>}{session.status === 'waiting' && <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-200" />}{queueView !== 'inbox' && <><span className="ml-auto text-sky-100/55">{queueView === 'archive' ? 'View archive' : 'View chats'}</span><ChevronRight className="h-3.5 w-3.5 shrink-0 text-white/35" /></>}</span>
                  </span>
                </span>
              </button>;
            }) : queueReady ? <div className="flex min-h-56 flex-col items-center justify-center px-6 py-10 text-center"><span className="mb-3 grid h-11 w-11 place-items-center border border-white/[.09] bg-white/[.025] text-white/40"><MessageSquare className="h-5 w-5" /></span><p className="text-xs font-medium text-white/75">{visibleSessions.length === 0 && (searchTerm || statusFilter !== 'all') ? 'No matching conversations' : queueView === 'inbox' ? 'Your inbox is clear' : queueView === 'archive' ? 'Archive is empty' : 'No chat history yet'}</p><p className="mt-1.5 max-w-[220px] text-[11px] leading-5 text-white/42">{visibleSessions.length === 0 && (searchTerm || statusFilter !== 'all') ? 'Try another search or status filter.' : queueView === 'inbox' ? 'New client requests will appear here.' : queueView === 'archive' ? 'Archived conversations stay saved here until restored.' : 'Resolved and inactive conversations will appear here.'}</p>{(searchTerm || statusFilter !== 'all') && <button type="button" onClick={() => { setSearchTerm(''); setStatusFilter('all'); }} className="mt-3 text-[11px] font-medium text-sky-200 hover:text-white">Clear filters</button>}</div> : null}
            {selectedClient ? clientConversationPage.hasMore && <div className="border-t border-white/[.06] px-4 py-3 sm:px-5"><button type="button" onClick={loadMoreClientConversations} disabled={!connected || clientConversationsLoadingMore} className="inline-flex min-h-10 w-full items-center justify-center gap-2 border border-white/[.1] bg-white/[.025] px-3 text-[11px] font-medium text-white/65 transition hover:border-sky-200/25 hover:bg-sky-200/[.05] hover:text-sky-100 disabled:cursor-not-allowed disabled:opacity-45">{clientConversationsLoadingMore ? <><Loader2 className="h-3.5 w-3.5 animate-spin" />Loading chats…</> : 'Load older chats'}</button></div>
              : sessionPages[queueView].hasMore && <div className="border-t border-white/[.06] px-4 py-3 sm:px-5"><button type="button" onClick={loadMoreSessions} disabled={!connected || loadingMore !== null} className="inline-flex min-h-10 w-full items-center justify-center gap-2 border border-white/[.1] bg-white/[.025] px-3 text-[11px] font-medium text-white/65 transition hover:border-sky-200/25 hover:bg-sky-200/[.05] hover:text-sky-100 disabled:cursor-not-allowed disabled:opacity-45">{loadingMore === queueView ? <><Loader2 className="h-3.5 w-3.5 animate-spin" />Loading conversations…</> : `Load more ${queueView === 'inbox' ? 'open' : queueView === 'archive' ? 'archived' : 'historical'} conversations`}</button><p className="mt-2 text-center text-[10px] text-white/35">Older conversations stay available here as the queue grows.</p></div>}
            {!selectedClient && !sessionPages[queueView].hasMore && visibleSessions.length > 0 && <p className="border-t border-white/[.06] px-4 py-3 text-center text-[10px] text-white/35">You’re up to date.</p>}
          </div>
        </aside>

        <section aria-label={activeChat ? 'Conversation with ' + (activeChat.contact.name || 'guest visitor') : 'Conversation'} className={(selectedChatId ? 'flex' : 'hidden') + ' min-h-0 min-w-0 flex-col bg-[#090d13] lg:flex'}>
          {activeChat ? <>
            <header className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[.08] bg-[#0b1017] px-3 py-3 sm:px-5 sm:py-3.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <button type="button" onClick={() => { setSelectedChatId(null); setDetailsOpen(false); }} aria-label="Back to inbox" className="grid h-9 w-9 shrink-0 place-items-center text-white/65 transition hover:bg-white/[.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 lg:hidden"><ArrowLeft className="h-4 w-4" /></button>
                <span className="grid h-9 w-9 shrink-0 place-items-center border border-white/10 bg-white/[.035] text-white/65">{activeChat.contact.authenticated ? <ShieldCheck className="h-4 w-4 text-sky-200" /> : <CircleUserRound className="h-4 w-4" />}</span>
                <span className="min-w-0"><span className="block truncate text-xs font-semibold text-white sm:text-sm">{activeChat.contact.name || 'Guest visitor'}</span><span className="mt-0.5 block truncate text-[10px] text-white/45">{activeChat.contact.authenticated ? 'Signed-in client' : 'Guest visitor'} <span className="px-1 text-white/20">/</span><span className="capitalize">{activeChat.type} support</span></span></span>
              </div>
              <div className="flex shrink-0 items-center gap-1 sm:gap-2">
                <button type="button" onClick={() => setDetailsOpen(true)} aria-label="View client details" title="Client details" className="grid h-9 w-9 place-items-center text-white/60 transition hover:bg-white/[.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 xl:hidden"><Info className="h-4 w-4" /></button>
                {!['closed', 'inactive'].includes(activeChat.status) && <label className="sr-only" htmlFor="support-chat-assignee">Assign conversation</label>}
                {!['closed', 'inactive'].includes(activeChat.status) && <select id="support-chat-assignee" aria-label="Assign conversation" value={activeChat.assignedAdminId || ''} onChange={event => assignChat(event.target.value)} className="min-h-9 max-w-[118px] border border-white/10 bg-[#0b1017] px-2 text-[10px] text-white/75 outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 sm:max-w-[150px] sm:text-xs"><option value="" className="bg-[#0b1017]">Unassigned</option>{supportAgents.map(agent => <option key={agent.id} value={agent.id} className="bg-[#0b1017]">{agent.name}</option>)}</select>}
                {!['closed', 'inactive'].includes(activeChat.status) && <button type="button" onClick={() => { setResolvePanelOpen(value => !value); setResolutionNote(''); }} aria-expanded={resolvePanelOpen} className="inline-flex min-h-9 items-center gap-1.5 border border-emerald-300/20 px-2.5 text-[10px] font-semibold text-emerald-100 transition hover:bg-emerald-300/[.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200/60 sm:px-3 sm:text-xs"><CheckCircle2 className="h-3.5 w-3.5" /><span>Resolve</span></button>}
              </div>
            </header>

            {resolvePanelOpen && <div className="shrink-0 border-b border-emerald-200/15 bg-emerald-200/[.045] px-4 py-4 sm:px-5">
              <div className="flex items-start gap-3"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-200" /><div className="min-w-0 flex-1"><h2 className="text-xs font-semibold text-white">Resolve this conversation?</h2><p className="mt-1 text-[11px] leading-5 text-white/48">It will move to History. You can add a final note that the client will receive before the conversation closes.</p>
                <label className="mt-3 block"><span className="sr-only">Optional closing note to client</span><textarea value={resolutionNote} onChange={event => setResolutionNote(event.target.value)} maxLength={4000} rows={2} placeholder="Optional closing note to the client" className="w-full resize-y border border-white/[.1] bg-black/20 px-3 py-2.5 text-xs leading-5 text-white outline-none placeholder:text-white/35 focus:border-emerald-200/35" /></label>
                <div className="mt-3 flex flex-wrap items-center justify-end gap-2"><button type="button" onClick={() => { setResolvePanelOpen(false); setResolutionNote(''); }} disabled={resolving} className="min-h-9 px-3 text-[11px] font-medium text-white/55 hover:text-white disabled:opacity-40">Keep open</button><button type="button" onClick={resolveChat} disabled={resolving || !connected} className="inline-flex min-h-9 items-center gap-1.5 bg-emerald-200 px-3 text-[11px] font-semibold text-slate-950 transition hover:bg-emerald-100 disabled:opacity-50"><CheckCircle2 className="h-3.5 w-3.5" />{resolving ? 'Resolving…' : 'Resolve conversation'}</button></div>
              </div></div>
            </div>}

            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-3 py-4 sm:px-5 sm:py-5 lg:px-7">
              {activeChat.messages.length === 0 ? <div className="flex flex-1 items-center justify-center text-center"><div><span className="mx-auto mb-3 grid h-11 w-11 place-items-center border border-white/[.09] text-white/35"><MessageSquare className="h-5 w-5" /></span><p className="text-xs font-medium text-white/65">No messages yet</p><p className="mt-1 text-[11px] text-white/40">Messages will appear here as the conversation continues.</p></div></div> : <div className="my-auto space-y-5">
                {activeChat.messages.map(msg => <div key={msg.id} className={'flex ' + (msg.sender === 'agent' ? 'justify-end' : 'justify-start')}>
                  <div className={'flex max-w-[92%] items-end gap-2 sm:max-w-[82%] ' + (msg.sender === 'agent' ? 'flex-row-reverse' : '')}>
                    <span className={'grid h-7 w-7 shrink-0 place-items-center border ' + (msg.sender === 'agent' ? 'border-sky-200/20 bg-sky-200/[.08] text-sky-100' : 'border-white/[.08] bg-white/[.035] text-white/55')}>{msg.sender === 'agent' ? <User className="h-3.5 w-3.5" /> : msg.sender === 'bot' ? <Image src="/brand/icon-512.png" alt="" width={20} height={20} className="h-5 w-5 object-contain" /> : <CircleUserRound className="h-3.5 w-3.5" />}</span>
                    <div className={'min-w-0 ' + (msg.sender === 'agent' ? 'text-right' : '')}>
                      <div className={'inline-block max-w-full border px-3.5 py-2.5 text-left text-xs leading-5 sm:px-4 ' + (msg.sender === 'agent' ? 'border-sky-200/15 bg-sky-200/[.09] text-white' : 'border-white/[.08] bg-white/[.035] text-white/80')}>
                        {msg.sender !== 'user' && <p className={'mb-1.5 text-[10px] font-semibold ' + (msg.sender === 'agent' ? 'text-sky-100' : 'text-white/65')}>{msg.sender === 'agent' ? 'Sitemendr Support' : 'Sitemendr Live Support'}</p>}
                        {msg.text && <p className="whitespace-pre-wrap break-words">{msg.text}</p>}
                        {!!msg.attachments?.length && <div className="mt-2 space-y-1.5">{msg.attachments.map(file => <a key={file.id} href={attachmentHref(file.url)} target="_blank" rel="noreferrer" className="flex max-w-full items-center gap-2 border border-white/10 bg-black/20 px-2.5 py-2 text-[11px] text-sky-100 underline underline-offset-2 hover:text-white"><Paperclip className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{file.name}</span><span className="shrink-0 text-white/45">{Math.max(1, Math.round(file.size / 1024))} KB</span></a>)}</div>}
                      </div>
                      <time className="mt-1 block text-[10px] text-white/38" dateTime={msg.timestamp.toISOString()}>{formatMessageTime(msg.timestamp)}</time>
                    </div>
                  </div>
                </div>)}
              </div>}
              {clientIsTyping && <div role="status" aria-live="polite" className="mt-4 flex shrink-0 items-center gap-2 text-[11px] text-white/50"><span className="inline-flex items-center gap-1"><i className="h-1 w-1 animate-bounce rounded-full bg-sky-200 [animation-delay:-.25s]" /><i className="h-1 w-1 animate-bounce rounded-full bg-sky-200 [animation-delay:-.12s]" /><i className="h-1 w-1 animate-bounce rounded-full bg-sky-200" /></span>Client is typing</div>}
              <div ref={messagesEndRef} />
            </div>

            {['closed', 'inactive'].includes(activeChat.status) ? <div className="shrink-0 border-t border-white/[.08] bg-[#0b1017] px-4 py-4 text-center text-[11px] text-white/50">This conversation is {activeChat.status === 'closed' ? 'resolved' : 'inactive'}. Its history is read-only.</div> : <form onSubmit={handleSendMessage} className="shrink-0 border-t border-white/[.08] bg-[#0b1017] p-3 sm:p-4">
              <div className="flex items-end gap-2">
                <textarea rows={1} value={message} onChange={event => handleAdminMessageChange(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); if (message.trim() && !sending) handleSendMessage(event as unknown as React.FormEvent); } }} placeholder="Write a reply..." aria-label="Write a reply" className="max-h-28 min-h-11 flex-1 resize-y border border-white/[.1] bg-white/[.025] px-3 py-3 text-xs leading-5 text-white outline-none transition placeholder:text-white/35 focus:border-sky-200/35 focus:ring-2 focus:ring-sky-200/10 sm:px-4" />
                <button type="submit" disabled={!message.trim() || sending || !connected} className="inline-flex h-11 shrink-0 items-center justify-center gap-2 bg-sky-200 px-3 text-xs font-semibold text-slate-950 transition hover:bg-sky-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-100 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/35 sm:px-4"><Send className="h-4 w-4" /><span className="hidden sm:inline">Send</span></button>
              </div>
              <p className="mt-2 text-[10px] text-white/35">Enter to send <span className="px-1 text-white/20">/</span> Shift + Enter for a new line</p>
            </form>}
          </> : <div className="hidden flex-1 flex-col items-center justify-center px-6 text-center lg:flex"><span className="mb-4 grid h-12 w-12 place-items-center border border-white/[.09] bg-white/[.025] text-white/45"><MessageSquare className="h-5 w-5" /></span><h2 className="text-sm font-semibold text-white/80">Select a conversation</h2><p className="mt-1.5 max-w-xs text-xs leading-5 text-white/45">Choose an item from the inbox to read the conversation and reply.</p></div>}
        </section>

        <aside aria-label="Client details" className="hidden min-h-0 min-w-0 flex-col border-l border-white/[.08] bg-[#0b1017] xl:flex">
          {activeChat ? <ClientContextPanel chat={activeChat} formatDate={formatMessageTime} /> : <div className="flex flex-1 items-center justify-center px-5 text-center text-[11px] leading-5 text-white/38">Client details appear here when you open a conversation.</div>}
        </aside>

        {detailsOpen && activeChat && <div className="absolute inset-0 z-30 flex justify-end bg-black/55 lg:inset-y-0 lg:left-auto lg:w-[min(350px,calc(100%-2rem))] xl:hidden"><button type="button" aria-label="Close client details" onClick={() => setDetailsOpen(false)} className="absolute inset-0 cursor-default" /><aside className="relative z-10 flex h-full w-full max-w-sm flex-col border-l border-white/10 bg-[#0b1017] shadow-2xl"><div className="flex h-14 shrink-0 items-center justify-between border-b border-white/[.08] px-4"><h2 className="text-sm font-semibold">Client details</h2><button type="button" onClick={() => setDetailsOpen(false)} aria-label="Close client details" className="grid h-9 w-9 place-items-center text-white/55 hover:bg-white/[.06] hover:text-white"><X className="h-4 w-4" /></button></div><ClientContextPanel chat={activeChat} formatDate={formatMessageTime} /></aside></div>}
      </div>
      </>}
    </section>
  );
};

const ClientContextPanel: React.FC<{ chat: ChatSession; formatDate: (date: Date) => string }> = ({ chat, formatDate }) => (
  <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-5">
    <div className="border-b border-white/[.08] pb-5">
      <span className="grid h-11 w-11 place-items-center border border-sky-200/15 bg-sky-200/[.06] text-sky-100">{chat.contact.authenticated ? <ShieldCheck className="h-5 w-5" /> : <CircleUserRound className="h-5 w-5" />}</span>
      <h2 className="mt-3 break-words text-sm font-semibold text-white">{chat.contact.name || 'Guest visitor'}</h2>
      <p className="mt-1 text-[11px] text-white/45">{chat.contact.authenticated ? 'Signed-in client' : 'Guest visitor'}</p>
    </div>
    <div className="space-y-4 border-b border-white/[.08] py-5">
      <p className="text-[10px] font-semibold uppercase tracking-[.12em] text-white/38">Contact</p>
      {chat.contact.email ? <a href={'mailto:' + chat.contact.email} className="flex min-w-0 items-start gap-2.5 text-xs text-white/75 transition hover:text-sky-100"><Mail className="mt-0.5 h-4 w-4 shrink-0 text-white/38" /><span className="break-all">{chat.contact.email}</span></a> : <p className="flex items-center gap-2.5 text-xs text-white/38"><Mail className="h-4 w-4" />No email provided</p>}
      {chat.contact.phone ? <a href={'tel:' + chat.contact.phone} className="flex items-center gap-2.5 text-xs text-white/75 transition hover:text-sky-100"><Phone className="h-4 w-4 shrink-0 text-white/38" /><span>{chat.contact.phone}</span></a> : <p className="flex items-center gap-2.5 text-xs text-white/38"><Phone className="h-4 w-4" />No phone provided</p>}
    </div>
    {chat.contact.authenticated && <div className="space-y-3 border-b border-white/[.08] py-5">
      <div className="flex items-center justify-between gap-2"><p className="text-[10px] font-semibold uppercase tracking-[.12em] text-white/38">Client sites</p><span className="text-[10px] text-white/35">{chat.contact.sites?.length || 0}</span></div>
      {chat.contact.sites?.length ? <div className="space-y-2">{chat.contact.sites.map(site => <a key={site.id} href={'/admin/subscriptions/' + encodeURIComponent(site.id)} className="block border border-white/[.08] bg-white/[.02] px-3 py-2.5 transition hover:border-sky-200/20 hover:bg-sky-200/[.035]"><span className="flex items-center gap-2"><Globe2 className="h-3.5 w-3.5 shrink-0 text-sky-100/65" /><span className="min-w-0 flex-1 truncate text-[11px] font-medium text-white/80">{site.name}</span><span className="shrink-0 text-[9px] capitalize text-white/42">{site.status}</span></span>{site.domain && <span className="mt-1 block truncate pl-5.5 text-[10px] text-white/38">{site.domain}</span>}</a>)}</div> : <p className="text-[11px] text-white/38">No sites are linked to this client account.</p>}
    </div>}
    <div className="space-y-4 py-5">
      <p className="text-[10px] font-semibold uppercase tracking-[.12em] text-white/38">Conversation</p>
      <div className="flex items-start gap-2.5"><MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-white/38" /><div><p className="text-[10px] text-white/40">Request type</p><p className="mt-1 text-xs capitalize text-white/75">{chat.type} support</p></div></div>
      <div className="flex items-start gap-2.5"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-white/38" /><div><p className="text-[10px] text-white/40">Status</p><p className="mt-1 text-xs capitalize text-white/75">{chat.status === 'closed' ? 'Resolved' : chat.status}</p></div></div>
      <div className="flex items-start gap-2.5"><Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-white/38" /><div><p className="text-[10px] text-white/40">Last activity</p><p className="mt-1 text-xs leading-5 text-white/75">{formatDate(chat.timestamp)}</p></div></div>
    </div>
  </div>
);

export default LiveSupportManager;
