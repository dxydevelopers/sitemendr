'use client';

import React, { useState, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import Image from 'next/image';
import { apiClient } from '@/lib/api';
import { io, Socket } from 'socket.io-client';
import { 
  ChevronRight,
  MessageSquare, 
  X, 
  Send, 
  Minus, 
  Loader2, 
  User, 
  History,
  Paperclip,
  Check,
  XCircle,
} from 'lucide-react';
import type { SupportChatAttachment } from '@/lib/api';

interface ChatHistoryItem {
  id: string;
  text: string;
  sender: string;
  timestamp: string;
  attachments?: SupportChatAttachment[];
}

interface ChatMessageData {
  id: string;
  text: string;
  sender: 'user' | 'bot' | 'agent';
  timestamp: string;
  attachments?: SupportChatAttachment[];
}

interface Message {
  id: string;
  text: string;
  sender: 'user' | 'bot' | 'agent';
  timestamp: Date;
  attachments?: SupportChatAttachment[];
}

interface SupportChatCredentials { chatId: string; chatToken: string }
interface GuestContact { name: string; email: string; phone: string }
interface ChatHistoryEntry {
  chatId: string;
  type: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  chatToken: string;
  messages: ChatHistoryItem[];
}

interface ChatPrompt { id: string; label: string; enabled: boolean; order: number; destination: string }

const defaultChatPrompts: ChatPrompt[] = [
  { id: 'general', label: 'How can I get started with Sitemendr?', enabled: true, order: 0, destination: 'assistant' },
  { id: 'account', label: 'I need help signing in to my account.', enabled: true, order: 1, destination: 'assistant' },
  { id: 'billing', label: 'I have a question about an invoice or payment.', enabled: true, order: 2, destination: 'assistant' },
  { id: 'build', label: 'How can I check on my website build?', enabled: true, order: 3, destination: 'assistant' },
  { id: 'repair', label: 'I have a problem with my website.', enabled: true, order: 4, destination: 'assistant' }
];

const isUnexpiredSupportToken = (token: string) => {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.exp === 'number' && payload.exp * 1000 > Date.now() + 60_000;
  } catch { return false; }
};

const formatChatTimestamp = (date: Date) => new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit'
}).format(date);

const ChatSupport: React.FC = () => {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [socketAuthToken, setSocketAuthToken] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [clientPrompts, setClientPrompts] = useState<ChatPrompt[]>(defaultChatPrompts);
  const [hasChosenStarter, setHasChosenStarter] = useState(false);
  const [chatHistory, setChatHistory] = useState<ChatHistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<SupportChatAttachment[]>([]);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const attachmentInputRef = useRef<HTMLInputElement>(null);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      text: "Hi, I'm Sitemendr's AI assistant. What can I help you with today?",
      sender: 'bot',
      timestamp: new Date(),
    }
  ]);
  const [isLoading, setIsLoading] = useState(false);
  const [isInitializingChat, setIsInitializingChat] = useState(false);
  const [chatError, setChatError] = useState('');
  const [chatCredentials, setChatCredentials] = useState<SupportChatCredentials | null>(null);
  const [isSocketConnected, setIsSocketConnected] = useState(false);
  const [isSupportAvailable, setIsSupportAvailable] = useState<boolean | null>(null);
  const [isAgentConnected, setIsAgentConnected] = useState(false);
  const [isHumanSupportRequested, setIsHumanSupportRequested] = useState(false);
  const [isChatClosed, setIsChatClosed] = useState(false);
  const [isChatInactive, setIsChatInactive] = useState(false);
  const [showEndChatConfirmation, setShowEndChatConfirmation] = useState(false);
  const chatClosedRef = useRef(false);
  const [isAgentTyping, setIsAgentTyping] = useState(false);
  const [agentType, setAgentType] = useState<string | null>(null);
  const [showGuestContactForm, setShowGuestContactForm] = useState(false);
  const [guestContact, setGuestContact] = useState<GuestContact>({ name: '', email: '', phone: '' });
  const [pendingAgentType, setPendingAgentType] = useState<'general' | 'technical' | 'billing' | 'sales'>('general');
  const socketRef = useRef<Socket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const isReadingRef = useRef(false);
  const isClientTypingRef = useRef(false);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sessionInitRef = useRef<Promise<void> | null>(null);
  const authTokenRef = useRef<string | null>(null);

  useEffect(() => {
    isReadingRef.current = isOpen && !isMinimized;
  }, [isOpen, isMinimized]);

  useEffect(() => {
    const syncAuthentication = () => {
      const token = localStorage.getItem('sitemendr_auth_token') || localStorage.getItem('token');
      const previousToken = authTokenRef.current;
      authTokenRef.current = token;
      setSocketAuthToken(token);
      setIsAuthenticated(Boolean(token));
      if (previousToken && !token) {
        localStorage.removeItem('sitemendr_chat_id');
        localStorage.removeItem('sitemendr_chat_token');
        setChatCredentials(null);
        setMessages([{ id: `welcome-${Date.now()}`, text: "Hi, I'm Sitemendr's AI assistant. What can I help you with today?", sender: 'bot', timestamp: new Date() }]);
        setHasChosenStarter(false);
        setIsHumanSupportRequested(false);
        setIsAgentConnected(false);
        setAgentType(null);
        setIsChatClosed(false);
        setIsChatInactive(false);
        setIsLoading(false);
        setShowEndChatConfirmation(false);
        setShowGuestContactForm(false);
        setGuestContact({ name: '', email: '', phone: '' });
        setPendingAttachments([]);
        setChatHistory([]);
        setUnreadCount(0);
        setChatError('');
      }
    };
    const openSupportChat = () => { syncAuthentication(); setIsOpen(true); setIsMinimized(false); setUnreadCount(0); void ensureChatSession(); };
    syncAuthentication();
    void apiClient.getSupportChatPrompts().then(response => {
      if (response.success && response.data?.prompts) setClientPrompts(response.data.prompts as ChatPrompt[]);
    }).catch(() => undefined);
    window.addEventListener('sitemendr:open-support-chat', openSupportChat);
    window.addEventListener('sitemendr:auth-changed', syncAuthentication);
    window.addEventListener('storage', syncAuthentication);
    return () => {
      window.removeEventListener('sitemendr:open-support-chat', openSupportChat);
      window.removeEventListener('sitemendr:auth-changed', syncAuthentication);
      window.removeEventListener('storage', syncAuthentication);
    };
  }, [pathname]);

  const loadChatHistory = async () => {
    setShowHistory(true);
    setHistoryLoading(true);
    setChatError('');
    try {
      const response = await apiClient.getSupportChatHistory();
      if (!response.success) throw new Error(response.message || 'Could not load chat history.');
      setChatHistory(response.data || []);
    } catch (error) {
      setChatError(error instanceof Error ? error.message : 'Could not load chat history.');
    } finally {
      setHistoryLoading(false);
    }
  };

  const openPastChat = (entry: ChatHistoryEntry) => {
    setPendingAttachments([]);
    setIsAgentTyping(false);
    const credentials = { chatId: entry.chatId, chatToken: entry.chatToken };
    localStorage.setItem('sitemendr_chat_id', credentials.chatId);
    localStorage.setItem('sitemendr_chat_token', credentials.chatToken);
    setChatCredentials(credentials);
    setIsChatClosed(entry.status === 'closed');
    chatClosedRef.current = entry.status === 'closed';
    setIsChatInactive(entry.status === 'inactive');
    setIsHumanSupportRequested(['waiting', 'active'].includes(entry.status));
    setIsAgentConnected(entry.status === 'active');
    setMessages(entry.messages.map(item => ({ ...item, sender: item.sender as Message['sender'], timestamp: new Date(item.timestamp) })));
    setShowHistory(false);
  };

  useEffect(() => {
    if (!isOpen || isMinimized) return;
    localStorage.setItem('sitemendr_chat_last_read_at', String(Date.now()));
    setUnreadCount(0);
  }, [isOpen, isMinimized]);

  useEffect(() => {
    let cancelled = false;
    const initialize = async () => {
      const returnParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const guestReturn = returnParams.get('support-chat');
      if (guestReturn && guestReturn.includes(':')) {
        const separator = guestReturn.indexOf(':');
        const chatId = separator > 0 ? guestReturn.slice(0, separator) : '';
        const accessToken = separator > 0 ? guestReturn.slice(separator + 1) : '';
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
        setIsOpen(true);
        if (!chatId || !accessToken) {
          setChatError('This private chat link is invalid. Ask Sitemendr Support for a new link.');
          return;
        }
        try {
          const response = await apiClient.exchangeGuestSupportChatAccess(chatId, accessToken);
          if (!response.success || !response.data?.chatToken) throw new Error(response.message || 'This private chat link could not be opened.');
          if (cancelled) return;
          localStorage.setItem('sitemendr_chat_id', response.data.chatId);
          localStorage.setItem('sitemendr_chat_token', response.data.chatToken);
          setChatCredentials({ chatId: response.data.chatId, chatToken: response.data.chatToken });
          setChatError('');
        } catch (error) {
          if (!cancelled) setChatError(error instanceof Error ? error.message : 'This private chat link could not be opened.');
        }
        return;
      }
      const cachedChatId = localStorage.getItem('sitemendr_chat_id');
      const cachedChatToken = localStorage.getItem('sitemendr_chat_token');
      if (cachedChatId && cachedChatToken && isUnexpiredSupportToken(cachedChatToken)) {
        setChatCredentials({ chatId: cachedChatId, chatToken: cachedChatToken });
        return;
      }
      // Keep the page light: create an anonymous chat session only when the
      // visitor opens the widget. Existing sessions are still restored above.
    };
    void initialize();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const chatId = new URLSearchParams(window.location.hash.replace(/^#/, '')).get('support-chat');
    if (!chatId || chatId.includes(':')) return;
    let cancelled = false;
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    setIsOpen(true);
    setIsMinimized(false);
    const openAccountConversation = async () => {
      try {
        const response = await apiClient.getSupportChatHistory();
        if (!response.success) throw new Error(response.message || 'Sign in to open this support conversation.');
        const entry = response.data?.find(item => item.chatId === chatId);
        if (!entry) throw new Error('This conversation is not available in the signed-in account.');
        if (cancelled) return;
        openPastChat(entry);
        setChatError('');
      } catch (error) {
        if (!cancelled) setChatError(error instanceof Error ? error.message : 'This support conversation could not be opened.');
      }
    };
    void openAccountConversation();
    return () => { cancelled = true; };
  }, [pathname]);

  useEffect(() => {
    if (!chatCredentials || (!isOpen && !isHumanSupportRequested)) return;
    // Initialize socket connection
    let socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
    // Remove /api from the end for socket connection if using API URL as fallback
    if (!process.env.NEXT_PUBLIC_SOCKET_URL && socketUrl.includes('/api')) {
      socketUrl = socketUrl.replace(/\/api$/, '');
    }
    socketRef.current = io(socketUrl, { auth: { chatToken: chatCredentials.chatToken, ...(socketAuthToken ? { token: socketAuthToken } : {}) } });

    socketRef.current.on('connect', () => {
      setIsSocketConnected(true);
      socketRef.current?.emit('check_support_availability', (result: { success: boolean; available?: boolean }) => {
        if (result?.success) setIsSupportAvailable(Boolean(result.available));
      });
      socketRef.current?.emit('join_chat', { chatId: chatCredentials.chatId }, (result: { success: boolean; status?: string; type?: string; message?: string }) => {
        if (!result?.success) setChatError(result?.message || 'Could not open support chat.');
        else {
          setChatError('');
          const humanRequested = result.status === 'waiting' || result.status === 'active';
          setIsHumanSupportRequested(humanRequested);
          setIsAgentConnected(humanRequested && result.status === 'active');
          setAgentType(humanRequested ? result.type || null : null);
          setIsChatClosed(result.status === 'closed');
          chatClosedRef.current = result.status === 'closed';
          setIsChatInactive(result.status === 'inactive');
        }
      });
    });
    socketRef.current.on('disconnect', () => { setIsSocketConnected(false); setIsAgentTyping(false); });
    socketRef.current.on('typing_status', (data: { chatId: string; sender: 'user' | 'agent'; isTyping: boolean }) => {
      if (data.chatId === chatCredentials.chatId && data.sender === 'agent') setIsAgentTyping(data.isTyping);
    });
    socketRef.current.on('support_availability', (data: { available: boolean }) => setIsSupportAvailable(Boolean(data.available)));
    socketRef.current.on('connect_error', () => { setIsSocketConnected(false); setChatError('Live chat is disconnected. Check your connection and try again.'); });

    socketRef.current.on('chat_history', (history: ChatHistoryItem[]) => {
      if (history.length > 0) {
        if (isReadingRef.current) {
          setUnreadCount(0);
        } else {
          const lastReadAt = Number(localStorage.getItem('sitemendr_chat_last_read_at') || 0);
          setUnreadCount(history.filter(msg => msg.sender === 'agent' && new Date(msg.timestamp).getTime() > lastReadAt).length);
        }
        setMessages(history.map(msg => ({
          ...msg,
          sender: msg.sender as 'user' | 'bot' | 'agent',
          timestamp: new Date(msg.timestamp),
          attachments: Array.isArray(msg.attachments) ? msg.attachments : []
        })));
      }
    });

    socketRef.current.on('receive_message', (data: ChatMessageData) => {
      if (data.sender === 'agent') setIsAgentTyping(false);
      setMessages(prev => prev.some(item => item.id === data.id) ? prev : [...prev, { ...data, timestamp: new Date(data.timestamp) }]);
      if (data.sender === 'agent' && !isReadingRef.current) setUnreadCount(count => count + 1);
    });

    socketRef.current.on('message_sent', (data: ChatMessageData) => {
      setMessages(prev => prev.some(item => item.id === data.id) ? prev : [...prev, { ...data, timestamp: new Date(data.timestamp) }]);
    });

    socketRef.current.on('chat_closed', (data: { chatId?: string }) => {
      if (data?.chatId && data.chatId !== chatCredentials.chatId) return;
      chatClosedRef.current = true;
      setIsAgentTyping(false);
      setIsChatClosed(true);
      setIsChatInactive(false);
      setIsAgentConnected(false);
      setIsHumanSupportRequested(false);
      setShowEndChatConfirmation(false);
      setIsLoading(false);
      setChatError('');
    });
    socketRef.current.on('chat_inactive', (data: { chatId?: string }) => {
      if (data?.chatId && data.chatId !== chatCredentials.chatId) return;
      setIsAgentTyping(false);
      setIsChatInactive(true);
      setIsChatClosed(false);
      chatClosedRef.current = false;
      setIsAgentConnected(false);
      setIsHumanSupportRequested(false);
    });

    socketRef.current.on('agent_joined', (data: { agentName: string, type: string }) => {
      setIsAgentTyping(false);
      setIsChatInactive(false);
      setIsChatClosed(false);
      setIsAgentConnected(true);
      setIsHumanSupportRequested(true);
      setAgentType(data.type);
      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        text: `${data.agentName} joined the conversation.`,
        sender: 'bot',
        timestamp: new Date()
      }]);
    });

    return () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      socketRef.current?.disconnect();
    };
  }, [chatCredentials, isOpen, isHumanSupportRequested, socketAuthToken]);

  const ensureChatSession = async () => {
    if (chatCredentials) return;
    if (sessionInitRef.current) return sessionInitRef.current;
    setIsInitializingChat(true);
    setChatError('');
    const initialization = (async () => {
      try {
        const cachedChatId = localStorage.getItem('sitemendr_chat_id');
        const cachedChatToken = localStorage.getItem('sitemendr_chat_token');
        if (cachedChatId && cachedChatToken && isUnexpiredSupportToken(cachedChatToken)) {
          setChatCredentials({ chatId: cachedChatId, chatToken: cachedChatToken });
          return;
        }
        const response = await apiClient.createSupportChatSession();
        if (!response.success || !response.data?.chatId || !response.data?.chatToken) throw new Error(response.message || 'Support chat is temporarily unavailable.');
        localStorage.setItem('sitemendr_chat_id', response.data.chatId);
        localStorage.setItem('sitemendr_chat_token', response.data.chatToken);
        setChatCredentials(response.data);
      } catch (error) {
        setChatError(error instanceof Error ? error.message : 'Support chat is temporarily unavailable.');
      } finally {
        setIsInitializingChat(false);
        sessionInitRef.current = null;
      }
    })();
    sessionInitRef.current = initialization;
    return initialization;
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen && !isMinimized) {
      scrollToBottom();
    }
  }, [messages, isOpen, isMinimized]);

  const setClientTyping = (isTyping: boolean) => {
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = null;
    if (isClientTypingRef.current !== isTyping && socketRef.current?.connected && chatCredentials) {
      socketRef.current.emit('set_typing', { chatId: chatCredentials.chatId, isTyping });
    }
    isClientTypingRef.current = isTyping;
  };

  const handleClientMessageChange = (value: string) => {
    setMessage(value);
    if (!isHumanSupportRequested || isChatClosed || isChatInactive || !value.trim()) {
      setClientTyping(false);
      return;
    }
    setClientTyping(true);
    typingTimeoutRef.current = setTimeout(() => setClientTyping(false), 1200);
  };

  const handleSendMessage = async (e?: React.FormEvent, suggestedText?: string) => {
    e?.preventDefault();
    const content = (suggestedText ?? message).trim();
    if ((!content && !pendingAttachments.length) || isLoading || uploadingAttachment) return;
    setClientTyping(false);
    if (isChatClosed) { setChatError('This support conversation has been closed. Use Repair for a site issue or the conversation inside your Build for a project question.'); return; }
    if (!chatCredentials) {
      setChatError('Support chat is still connecting. Please try again in a moment.');
      return;
    }
    setHasChosenStarter(true);

    const userMsg: Message = {
      id: Date.now().toString(),
      text: content,
      sender: 'user',
      timestamp: new Date(),
    };

    setMessage('');

    if (isAgentConnected || isHumanSupportRequested) {
      if (!socketRef.current?.connected) {
        setChatError('Live chat is disconnected. Your message was not sent.');
        setMessage(content);
        return;
      }
      setIsLoading(true);
      socketRef.current.emit('send_message', { chatId: chatCredentials.chatId, text: content, attachmentIds: pendingAttachments.map(attachment => attachment.id) }, (result: { success: boolean; data?: ChatMessageData; message?: string }) => {
        setIsLoading(false);
        if (!result?.success || !result.data) {
          setChatError(result?.message || 'Your message could not be sent.');
          setMessage(content);
          return;
        }
        setChatError('');
        setPendingAttachments([]);
        setMessages(prev => prev.some(item => item.id === result.data?.id) ? prev : [...prev, { ...result.data!, timestamp: new Date(result.data!.timestamp) }]);
      });
      return;
    }

    if (pendingAttachments.length) {
      setChatError('Request an agent before attaching files. The AI assistant can answer general questions without attachments.');
      return;
    }

    setIsLoading(true);
    setMessages(prev => [...prev, userMsg]);

    try {
      // Prepare history for API (last 5 messages for context)
      const history = messages
        .slice(-5)
        .map(msg => ({
          sender: msg.sender === 'bot' ? 'assistant' : 'user',
          text: msg.text
        }));

      const response = await apiClient.chatWithSupport(content, history, chatCredentials.chatId, chatCredentials.chatToken);
      if (!response.success) throw new Error(response.message || 'The assistant could not respond.');
      
      const botMsg: Message = {
        id: (Date.now() + 1).toString(),
        text: response.message,
        sender: 'bot',
        timestamp: new Date(),
      };

      setMessages(prev => [...prev, botMsg]);
      setChatError('');
    } catch (error) {
      console.error('Chat error:', error);
      const errorMsg: Message = {
        id: (Date.now() + 1).toString(),
        text: "I'm sorry, I'm having trouble connecting right now. Please try again later or email us at support@sitemendr.com",
        sender: 'bot',
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const uploadAttachment = async (file?: File) => {
    if (!file || !chatCredentials || !isHumanSupportRequested) return;
    if (pendingAttachments.length >= 5) { setChatError('You can attach up to five files to one message.'); return; }
    setUploadingAttachment(true);
    setChatError('');
    try {
      const response = await apiClient.uploadSupportChatAttachment(chatCredentials.chatId, chatCredentials.chatToken, file);
      setPendingAttachments(current => [...current, response.data]);
    } catch (error) {
      setChatError(error instanceof Error ? error.message : 'The attachment could not be uploaded.');
    } finally {
      setUploadingAttachment(false);
      if (attachmentInputRef.current) attachmentInputRef.current.value = '';
    }
  };

  const attachmentHref = (url?: string) => {
    if (!url) return '#';
    const configuredApi = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
    return new URL(url, configuredApi).toString();
  };

  const requestHumanAgent = (type: 'general' | 'technical' | 'billing' | 'sales', contact?: GuestContact) => {
    if (!chatCredentials || !socketRef.current?.connected) {
      setChatError('Live chat is disconnected. Please try again when connected.');
      return;
    }
    const authToken = localStorage.getItem('sitemendr_auth_token') || localStorage.getItem('token');
    if (!authToken && !contact) {
      setPendingAgentType(type);
      setShowGuestContactForm(true);
      setChatError('');
      return;
    }
    setIsLoading(true);
    setChatError('');
    socketRef.current.emit('request_agent', { chatId: chatCredentials.chatId, type, ...(contact ? { guestContact: contact } : {}) }, (result: { success: boolean; message?: string; available?: boolean; status?: 'online' | 'away' | 'offline'; connected?: boolean }) => {
      if (!result?.success) {
        setChatError(result?.message || 'Your request could not be sent.');
        setIsLoading(false);
        return;
      }
      setShowGuestContactForm(false);
      setIsHumanSupportRequested(true);
      if (typeof result.available === 'boolean') setIsSupportAvailable(result.available);
      const botMsg: Message = {
        id: Date.now().toString(),
        text: result.available === false
          ? result.status === 'away'
            ? 'Support is away right now. Your request and conversation are saved, and the team can reply here when they return. You can close this chat and come back later.'
            : result.status === 'offline'
              ? 'Support is offline right now. Your request and conversation are saved, and the team can reply here when support is back. You can close this chat and return later.'
              : 'No agent is connected right now. Your request and conversation are saved, and the team can reply here when an agent is available. You can close this chat and return later.'
          : 'Your request is in the support queue. A Sitemendr agent will join this conversation here.',
        sender: 'bot',
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, botMsg]);
      setIsLoading(false);
    });
  };

  const reopenChat = () => {
    if (!chatCredentials || !socketRef.current?.connected) {
      setChatError('Live chat is disconnected. Reconnect before reopening this conversation.');
      return;
    }
    setIsLoading(true);
    setChatError('');
    socketRef.current.emit('reopen_chat', { chatId: chatCredentials.chatId }, (result: { success: boolean; available?: boolean; message?: string }) => {
      setIsLoading(false);
      if (!result?.success) {
        setChatError(result?.message || 'This conversation could not be reopened.');
        return;
      }
      setIsChatClosed(false);
      chatClosedRef.current = false;
      setIsChatInactive(false);
      setIsAgentTyping(false);
      setIsHumanSupportRequested(true);
      setIsAgentConnected(false);
      if (typeof result.available === 'boolean') setIsSupportAvailable(result.available);
      setMessages(current => [...current, {
        id: `reopened-${Date.now()}`,
        text: 'This conversation has been reopened. The support team can continue from the history above.',
        sender: 'bot',
        timestamp: new Date()
      }]);
    });
  };

  const endChat = () => {
    if (!chatCredentials || !socketRef.current?.connected) {
      setChatError('Live chat is disconnected. Reconnect before ending this conversation.');
      return;
    }
    setIsLoading(true);
    setChatError('');
    socketRef.current.emit('end_chat', { chatId: chatCredentials.chatId }, (result: { success: boolean; message?: string }) => {
      setIsLoading(false);
      if (!result?.success) {
        if (chatClosedRef.current) {
          setShowEndChatConfirmation(false);
          setIsChatClosed(true);
          setIsChatInactive(false);
          setChatError('');
          return;
        }
        setChatError(result?.message || 'This conversation could not be ended. Please try again.');
        return;
      }
      setShowEndChatConfirmation(false);
      setIsChatClosed(true);
      chatClosedRef.current = true;
      setIsChatInactive(false);
      setIsAgentTyping(false);
      setIsAgentConnected(false);
      setIsHumanSupportRequested(false);
    });
  };

  const startNewChat = async () => {
    setIsLoading(true);
    setChatError('');
    try {
      const response = await apiClient.createSupportChatSession(true);
      if (!response.success || !response.data?.chatId || !response.data?.chatToken) throw new Error(response.message || 'Could not start a new conversation.');
      const credentials = { chatId: response.data.chatId, chatToken: response.data.chatToken };
      localStorage.setItem('sitemendr_chat_id', credentials.chatId);
      localStorage.setItem('sitemendr_chat_token', credentials.chatToken);
      setChatCredentials(credentials);
      setIsChatClosed(false);
      chatClosedRef.current = false;
      setIsChatInactive(false);
      setShowEndChatConfirmation(false);
      setIsAgentTyping(false);
      setIsHumanSupportRequested(false);
      setIsAgentConnected(false);
      setAgentType(null);
      setHasChosenStarter(false);
      setShowGuestContactForm(false);
      setGuestContact({ name: '', email: '', phone: '' });
      setMessages([{ id: `welcome-${Date.now()}`, text: "Hi, I'm Sitemendr's AI assistant. What can I help you with today?", sender: 'bot', timestamp: new Date() }]);
      setPendingAttachments([]);
    } catch (error) {
      setChatError(error instanceof Error ? error.message : 'Could not start a new conversation.');
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) {
    return (
        <button
        onClick={() => { setIsOpen(true); setUnreadCount(0); void ensureChatSession(); }}
        className={`fixed bottom-4 right-4 sm:bottom-6 sm:right-6 grid h-14 w-14 place-items-center rounded-full border border-white/15 bg-[#111923] text-white transition duration-200 hover:-translate-y-0.5 hover:border-sky-300/50 z-[100] group ${isSocketConnected ? 'chat-bubble-live shadow-[0_12px_40px_rgba(0,0,0,.42)]' : 'shadow-[0_12px_40px_rgba(0,0,0,.42)]'}`}
        aria-label="Open live support chat"
        title="Live support chat"
      >
        {isSocketConnected && <span aria-hidden="true" className="chat-live-ring pointer-events-none absolute inset-0 rounded-full border border-emerald-200/50" />}
        <MessageSquare size={22} className={`relative text-sky-200 transition-transform group-hover:scale-105 ${isSocketConnected ? 'chat-bubble-live-icon' : ''}`} />
        {unreadCount > 0 && <span aria-label={`${unreadCount} unread support ${unreadCount === 1 ? 'reply' : 'replies'}`} className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full border-2 border-[#05070a] bg-rose-400 px-1 text-[10px] font-bold leading-none text-slate-950">{unreadCount > 9 ? '9+' : unreadCount}</span>}
        {isSocketConnected && <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-[#111923] bg-emerald-300 shadow-[0_0_10px_rgba(110,231,183,.8)]">
          {isSocketConnected && <span aria-hidden="true" className="absolute inset-0 rounded-full bg-emerald-200/70 animate-ping motion-reduce:animate-none" />}
        </span>}
      </button>
    );
  }

  return (
    <section
      aria-label="Sitemendr support chat"
      className={`fixed inset-x-0 bottom-0 sm:inset-x-auto sm:bottom-6 sm:right-6 w-full sm:w-[min(400px,calc(100vw-3rem))] bg-[#0b1017] sm:rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,.58)] border-t sm:border border-white/10 overflow-hidden transition-all duration-300 z-[100] flex flex-col ${
        isMinimized ? 'h-14 sm:h-16' : 'h-[100dvh] sm:h-[500px]'
      } ${!isOpen && 'hidden'}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] bg-[#0e151e] px-4 py-3.5 text-white" onClick={() => isMinimized && setIsMinimized(false)}>
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.04]">
            <Image src="/brand/icon-512.png" alt="" width={27} height={27} className="h-7 w-7 object-contain" />
          </div>
          <div>
            <h3 className="truncate text-sm font-semibold tracking-[-0.01em]">
              Sitemendr Live Support
            </h3>
            <div className="mt-1 flex items-center gap-1.5">
              <span className={`h-1.5 w-1.5 rounded-full ${isAgentConnected ? 'bg-emerald-300' : isChatInactive ? 'bg-white/35' : isChatClosed ? 'bg-white/35' : isHumanSupportRequested ? isSupportAvailable === false ? 'bg-rose-300' : 'bg-amber-300' : 'bg-sky-300'}`}></span>
              <span className="text-[11px] text-white/55">
                {isInitializingChat ? 'Connecting to support…' : isAgentConnected ? 'Agent connected' : isChatInactive ? 'Inactive · history saved' : isChatClosed ? 'Resolved · history saved' : isHumanSupportRequested ? (isSupportAvailable === false ? 'Team offline · request saved' : 'Waiting for an agent') : 'AI assistant · Online'}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {isAuthenticated && <button type="button" onClick={() => void loadChatHistory()} aria-label="Chat history" aria-pressed={showHistory} title="Chat history" className={`flex min-w-10 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 transition ${showHistory ? 'bg-sky-200/10 text-sky-100' : 'text-white/60 hover:bg-white/[0.08] hover:text-white'}`}><History size={16} /><span className="text-[8px] leading-none">History</span></button>}
          {isAuthenticated && <span aria-hidden="true" className="mx-1 h-5 w-px bg-white/10" />}
          <button 
            onClick={(e) => {
              e.stopPropagation();
              setIsMinimized(!isMinimized);
            }}
            aria-label={isMinimized ? 'Expand chat' : 'Minimize chat'}
            className="grid h-9 w-9 place-items-center rounded-lg text-white/60 transition hover:bg-white/[0.08] hover:text-white"
          >
            <Minus size={18} />
          </button>
          <button 
            onClick={(e) => {
              e.stopPropagation();
              setIsOpen(false);
            }}
            aria-label="Close chat"
            className="grid h-9 w-9 place-items-center rounded-lg text-white/60 transition hover:bg-white/[0.08] hover:text-white"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      {!isMinimized && (
        <>
          {/* Messages */}
          <div aria-live="polite" className="flex-1 overflow-y-auto bg-[#090d13] px-4 py-5 space-y-4 custom-scrollbar sm:px-5">
            {showHistory ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
                  <div><p className="text-sm font-semibold text-white">Chat history</p><p className="mt-1 text-xs text-white/45">Your conversations with Sitemendr Support</p></div>
                  <button type="button" onClick={() => setShowHistory(false)} className="min-h-9 rounded-lg border border-white/10 px-3 text-xs text-white/70 hover:bg-white/[0.05]">Back</button>
                </div>
                {historyLoading ? <p className="py-8 text-center text-xs text-white/45">Loading your conversations…</p> : chatHistory.length ? chatHistory.map(entry => (
                  <button key={entry.chatId} type="button" onClick={() => openPastChat(entry)} className={`w-full rounded-xl border p-3 text-left transition hover:border-sky-200/25 hover:bg-white/[0.035] ${entry.chatId === chatCredentials?.chatId ? 'border-sky-200/20 bg-sky-200/[0.04]' : 'border-white/[0.08] bg-white/[0.02]'}`}>
                    <span className="flex items-center justify-between gap-3"><span className="text-xs font-semibold text-white">{entry.type === 'general' ? 'Support conversation' : `${entry.type} support`}</span><span className="text-[10px] capitalize text-white/45">{entry.status}</span></span>
                    <span className="mt-1 block text-[11px] text-white/45">{new Date(entry.updatedAt).toLocaleDateString()} · {entry.messages.length ? entry.messages[entry.messages.length - 1].text : 'No messages yet'}</span>
                  </button>
                )) : <p className="py-8 text-center text-xs text-white/45">Your previous support conversations will appear here.</p>}
                {chatError && <p role="alert" className="rounded-lg border border-rose-300/15 bg-rose-300/[.05] px-3 py-2 text-xs text-rose-200">{chatError}</p>}
              </div>
            ) : messages.map((msg) => (
              <div 
                key={msg.id} 
                className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div className={`flex gap-2 max-w-[85%] ${msg.sender === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                  <div className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center ${
                    msg.sender === 'user' ? 'bg-ai-blue text-white' : 
                    msg.sender === 'agent' ? 'bg-expert-green text-black' : 'bg-white/10 text-white/60'
                  }`}>
                    {msg.sender === 'user' ? <User size={14} /> : msg.sender === 'agent' ? <User size={14} /> : <Image src="/brand/icon-512.png" alt="" width={22} height={22} className="h-[22px] w-[22px] object-contain" />}
                  </div>
                  <div className={`rounded-2xl px-3.5 py-2.5 text-sm leading-6 ${
                    msg.sender === 'user' 
                      ? 'bg-ai-blue text-white rounded-tr-none' 
                      : msg.sender === 'agent'
                      ? 'bg-expert-green text-black rounded-tl-none font-medium'
                      : 'bg-white/[0.045] text-white/80 border border-white/[0.08] rounded-tl-none shadow-sm'
                  }`}>
                    {msg.sender !== 'user' && <p className={`mb-1 text-[10px] font-semibold ${msg.sender === 'agent' ? 'text-emerald-950/70' : 'text-sky-100/80'}`}>{msg.sender === 'agent' ? 'Sitemendr Support' : 'Sitemendr Live Support'}</p>}
                    {msg.text && <p className="whitespace-pre-wrap">{msg.text}</p>}
                    {!!msg.attachments?.length && <div className="mt-2 space-y-1.5">{msg.attachments.map(file => <a key={file.id} href={attachmentHref(file.url)} target="_blank" rel="noreferrer" className="flex max-w-full items-center gap-2 rounded-lg border border-current/15 bg-black/10 px-2.5 py-2 text-xs underline underline-offset-2"><Paperclip size={13} className="shrink-0" /><span className="truncate">{file.name}</span><span className="shrink-0 opacity-60">{Math.max(1, Math.round(file.size / 1024))} KB</span></a>)}</div>}
                    <div className={`text-[10px] mt-1 ${msg.sender === 'user' ? 'text-white/70' : 'text-white/40'}`}>
                      {formatChatTimestamp(msg.timestamp)}
                    </div>
                  </div>
                </div>
              </div>
            ))}
            {!showHistory && isAgentTyping && !isLoading && <div role="status" aria-live="polite" className="flex items-center gap-2 text-[11px] text-white/50">
              <Image src="/brand/icon-512.png" alt="" width={18} height={18} className="h-[18px] w-[18px] object-contain" />
              <span>Support is typing</span>
              <span className="inline-flex items-center gap-0.5" aria-hidden="true"><i className="h-1 w-1 animate-bounce rounded-full bg-sky-200 [animation-delay:-.25s]" /><i className="h-1 w-1 animate-bounce rounded-full bg-sky-200 [animation-delay:-.12s]" /><i className="h-1 w-1 animate-bounce rounded-full bg-sky-200" /></span>
            </div>}
            {isLoading && (
              <div className="flex justify-start">
                <div className="flex gap-2 max-w-[85%]">
                  <div className="w-8 h-8 rounded-full bg-white/10 text-white/60 flex items-center justify-center">
                    <Image src="/brand/icon-512.png" alt="" width={22} height={22} className="h-[22px] w-[22px] object-contain" />
                  </div>
                  <div className="p-3 rounded-2xl rounded-tl-none bg-white/5 border border-white/10 shadow-sm">
                    <Loader2 size={16} className="animate-spin text-ai-blue" />
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {!showHistory && !isAgentConnected && !isChatClosed && !isChatInactive && messages.length === 1 && !hasChosenStarter && !isHumanSupportRequested && !showGuestContactForm && (
            <div className="border-t border-white/[0.07] bg-[#0b1017] px-4 py-2.5 sm:px-5">
              <p className="mb-2 text-[10px] text-white/42">Try asking</p>
              <div className="flex flex-wrap gap-1.5">
                {clientPrompts.filter(prompt => prompt.enabled).sort((a, b) => a.order - b.order).map(prompt => <button key={prompt.id} type="button" disabled={isInitializingChat || !chatCredentials} onClick={() => void handleSendMessage(undefined, prompt.label)} className="min-h-8 max-w-full rounded-full border border-white/[.1] bg-white/[.025] px-3 text-left text-[10px] font-medium text-white/68 transition hover:border-sky-200/30 hover:bg-sky-200/[.06] hover:text-sky-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/60 disabled:cursor-wait disabled:opacity-45 sm:text-[11px]">
                  <span className="truncate">{prompt.label}</span>
                </button>)}
              </div>
              <button type="button" onClick={() => requestHumanAgent('general')} className="mt-2 inline-flex min-h-7 items-center gap-1 text-[10px] font-medium text-sky-100/65 transition hover:text-sky-100">Talk to a person <ChevronRight size={12} /></button>
            </div>
          )}

          {!showHistory && showGuestContactForm && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                requestHumanAgent(pendingAgentType, guestContact);
              }}
              className="border-t border-white/[0.07] bg-[#0b1017] px-4 py-4 sm:px-5"
            >
              <div className="mb-3">
                <p className="text-sm font-semibold text-white">Connect with the Sitemendr team</p>
                <p className="mt-1 text-xs leading-5 text-white/50">Share your contact details so the team can identify your request and follow up. Don’t include passwords or payment details.</p>
              </div>
              <div className="grid gap-2">
                <input aria-label="Your name" autoComplete="name" required minLength={2} maxLength={120} value={guestContact.name} onChange={event => setGuestContact(current => ({ ...current, name: event.target.value }))} placeholder="Full name" className="min-h-10 rounded-lg border border-white/10 bg-white/[0.035] px-3 text-sm text-white outline-none placeholder:text-white/35 focus:border-sky-200/35" />
                <input aria-label="Email address" type="email" autoComplete="email" required maxLength={254} value={guestContact.email} onChange={event => setGuestContact(current => ({ ...current, email: event.target.value }))} placeholder="Email address" className="min-h-10 rounded-lg border border-white/10 bg-white/[0.035] px-3 text-sm text-white outline-none placeholder:text-white/35 focus:border-sky-200/35" />
                <input aria-label="Phone number" type="tel" autoComplete="tel" required minLength={6} maxLength={32} value={guestContact.phone} onChange={event => setGuestContact(current => ({ ...current, phone: event.target.value }))} placeholder="Phone number" className="min-h-10 rounded-lg border border-white/10 bg-white/[0.035] px-3 text-sm text-white outline-none placeholder:text-white/35 focus:border-sky-200/35" />
              </div>
              <div className="mt-3 flex items-center justify-between gap-3">
                <button type="button" onClick={() => setShowGuestContactForm(false)} className="min-h-10 px-3 text-xs font-medium text-white/55 transition hover:text-white">Back to chat</button>
                <button type="submit" disabled={isLoading} className="min-h-10 rounded-lg bg-sky-200 px-4 text-xs font-semibold text-slate-950 transition hover:bg-sky-100 disabled:opacity-50">{isLoading ? 'Connecting…' : 'Request an agent'}</button>
              </div>
            </form>
          )}

          {/* Input */}
          {showHistory ? <div className="border-t border-white/[0.08] bg-[#0e151e] p-3.5 sm:p-4"><button type="button" onClick={() => setShowHistory(false)} className="min-h-10 text-xs font-medium text-sky-200 hover:text-sky-100">Return to this conversation</button></div> : <form onSubmit={handleSendMessage} className="border-t border-white/[0.08] bg-[#0e151e] p-3.5 sm:p-4">
            {!showGuestContactForm && !isAgentConnected && !isHumanSupportRequested && messages.length > 1 && <button type="button" onClick={() => requestHumanAgent('general')} className="mb-3 text-xs font-medium text-sky-200/80 underline decoration-sky-200/25 underline-offset-4 transition hover:text-sky-100">Need a person? Request an agent</button>}
            {chatError && <p role="alert" className="mb-3 rounded-lg border border-rose-300/15 bg-rose-300/[.05] px-3 py-2 text-xs text-rose-200">{chatError}</p>}
            {!isChatClosed && !isChatInactive && messages.length > 1 && !showEndChatConfirmation && <button type="button" onClick={() => setShowEndChatConfirmation(true)} className="mb-3 block min-h-8 text-[11px] text-white/45 underline decoration-white/15 underline-offset-4 transition hover:text-white/75">End this chat</button>}
            {showEndChatConfirmation && !isChatClosed && !isChatInactive && <div role="group" aria-label="Confirm ending this chat" className="mb-3 rounded-xl border border-white/10 bg-white/[.035] px-3 py-3"><p className="text-xs font-medium text-white/80">End this conversation?</p><p className="mt-1 text-[11px] leading-5 text-white/50">The conversation will close and its history will be saved. You can start a new chat any time.</p><div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={endChat} disabled={isLoading} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-sky-200 px-3 text-xs font-semibold text-slate-950 transition hover:bg-sky-100 disabled:opacity-50">{isLoading ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}End chat</button><button type="button" onClick={() => setShowEndChatConfirmation(false)} disabled={isLoading} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/10 px-3 text-xs font-medium text-white/65 transition hover:bg-white/[.05] disabled:opacity-50"><XCircle size={13} />Keep chatting</button></div></div>}
            {isChatClosed && <div role="status" className="mb-3 flex flex-col gap-2 rounded-lg border border-white/10 bg-white/[.03] px-3 py-3 text-xs text-white/60"><span>This conversation is resolved. Its history is saved. Reopen it within seven days or start a new conversation.</span><div className="flex flex-wrap gap-2"><button type="button" onClick={reopenChat} disabled={isLoading} className="min-h-9 rounded-lg border border-sky-200/20 px-3 font-medium text-sky-100 transition hover:bg-sky-200/[.06] disabled:opacity-50">{isLoading ? 'Working…' : 'I still need help'}</button><button type="button" onClick={() => void startNewChat()} disabled={isLoading} className="min-h-9 rounded-lg border border-white/10 px-3 font-medium text-white/65 transition hover:bg-white/[.05] disabled:opacity-50">Start a new chat</button></div></div>}
            {isChatInactive && <div role="status" className="mb-3 flex flex-col gap-2 rounded-lg border border-white/10 bg-white/[.03] px-3 py-3 text-xs text-white/60"><span>This conversation became inactive after seven days without a client reply. Its history is saved.</span><button type="button" onClick={() => void startNewChat()} disabled={isLoading} className="min-h-9 self-start rounded-lg border border-sky-200/20 px-3 font-medium text-sky-100 transition hover:bg-sky-200/[.06] disabled:opacity-50">{isLoading ? 'Starting…' : 'Start a new chat'}</button></div>}
            <div className="relative">
              <input ref={attachmentInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif,application/pdf" className="hidden" onChange={event => void uploadAttachment(event.target.files?.[0])} />
              <input
                type="text"
                value={message}
                onChange={(e) => handleClientMessageChange(e.target.value)}
                placeholder={isInitializingChat ? 'Connecting to support…' : 'Type your message...'}
                disabled={isInitializingChat || !chatCredentials || isChatClosed || isChatInactive}
                className={`min-h-12 w-full rounded-xl border border-white/[0.11] bg-white/[0.035] py-3 ${isHumanSupportRequested ? 'pl-12' : 'pl-4'} pr-12 text-sm text-white outline-none transition placeholder:text-white/35 focus:border-sky-200/35 focus:ring-2 focus:ring-sky-200/10`}
              />
              {isHumanSupportRequested && <button type="button" onClick={() => attachmentInputRef.current?.click()} disabled={isChatClosed || isChatInactive || uploadingAttachment || pendingAttachments.length >= 5} aria-label="Attach an image or PDF" title="Attach an image or PDF (up to 5 MB)" className="absolute left-1.5 top-1/2 -translate-y-1/2 rounded-lg p-2.5 text-white/55 transition hover:bg-white/[0.08] hover:text-sky-100 disabled:opacity-35"><Paperclip size={16} /></button>}
              <button
                type="submit"
                disabled={(!message.trim() && !pendingAttachments.length) || isLoading || uploadingAttachment || isInitializingChat || !chatCredentials || isChatClosed || isChatInactive}
                aria-label="Send message"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg bg-sky-200 p-2.5 text-slate-950 transition hover:bg-sky-100 disabled:bg-white/10 disabled:text-white/35"
              >
                <Send size={16} />
              </button>
            </div>
            {uploadingAttachment && <p className="mt-2 text-[11px] text-sky-100/70">Uploading attachment…</p>}
            {!!pendingAttachments.length && <div className="mt-2 flex flex-wrap gap-2">{pendingAttachments.map(file => <span key={file.id} className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-white/10 bg-white/[.04] px-2 py-1.5 text-[11px] text-white/70"><Paperclip size={12} /><span className="max-w-40 truncate">{file.name}</span><button type="button" onClick={() => setPendingAttachments(current => current.filter(item => item.id !== file.id))} aria-label={`Remove ${file.name}`} className="ml-1 text-white/45 hover:text-white">×</button></span>)}</div>}
            {isHumanSupportRequested && <p className="mt-2 text-[10px] text-white/35">Images or PDF, up to 5 MB each. Don’t attach passwords or payment details.</p>}
            <p className="mt-2 flex items-center justify-center gap-1.5 text-[10px] text-white/40">
              <span className={`w-1 h-1 rounded-full ${isSocketConnected ? 'bg-ai-blue animate-pulse' : 'bg-amber-300'}`}></span>
              {isInitializingChat ? 'Setting up your conversation' : isSocketConnected ? 'Support chat connected' : 'Connecting to support'}
            </p>
          </form>}
        </>
      )}
    </section>
  );
};

export default ChatSupport;
