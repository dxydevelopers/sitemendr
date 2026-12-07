const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const { createHash, randomBytes } = require('crypto');
const logger = require('../config/logger');
const { prisma, isDbConnected } = require('../config/db');
const { Prisma } = require('@prisma/client');
const { withTimeout } = require('../utils/promise');
const { sendEmail } = require('../config/email');

const SUPPORT_CHAT_TOKEN_SCOPE = 'sitemendr_support_chat';
const SUPPORT_CHAT_TYPES = new Set(['general', 'technical', 'billing', 'sales']);
const SUPPORT_SESSION_PAGE_SIZE = 30;
const ADMIN_SUPPORT_SESSION_SELECT = {
  id: true, externalId: true, userId: true, guestName: true, guestEmail: true, guestPhone: true,
  type: true, status: true, updatedAt: true, lastClientMessageAt: true, lastAdminReadAt: true,
  archivedAt: true,
  messages: { take: 1, orderBy: { timestamp: 'desc' }, select: { text: true } }
};
const normalizeOrigin = value => typeof value === 'string' ? value.replace(/\/$/, '') : value;
const serializeAttachment = attachment => ({
  id: attachment.id,
  name: attachment.originalName,
  mimeType: attachment.mimeType,
  size: attachment.size,
  url: `/api/support/live-chat/attachments/${encodeURIComponent(attachment.id)}?token=${encodeURIComponent(jwt.sign({ scope: 'sitemendr_support_attachment', attachmentId: attachment.id }, process.env.JWT_SECRET, { expiresIn: '15m' }))}`
});

const getAdminSupportSessionPage = async (view, cursor) => {
  const statuses = view === 'inbox' ? ['waiting', 'active'] : ['closed', 'inactive'];
  const cursorDate = cursor?.updatedAt ? new Date(cursor.updatedAt) : null;
  const afterCursor = cursorDate && !Number.isNaN(cursorDate.getTime()) && typeof cursor.id === 'string'
    ? { OR: [{ updatedAt: { lt: cursorDate } }, { updatedAt: cursorDate, id: { lt: cursor.id } }] }
    : {};
  const filters = [{ status: { in: statuses } }, { archivedAt: view === 'archive' ? { not: null } : null }];
  if (afterCursor.OR) filters.push(afterCursor);
  if (view !== 'inbox') filters.push({ OR: [
    { messages: { some: {} } },
    { guestEmail: { not: null } },
    { assignedAdminId: { not: null } }
  ] });
  const rows = await withTimeout(prisma.chatSession.findMany({
    where: { AND: filters },
    orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
    take: SUPPORT_SESSION_PAGE_SIZE + 1,
    select: ADMIN_SUPPORT_SESSION_SELECT
  }), 5000, 'Timeout fetching support sessions');
  const hasMore = rows.length > SUPPORT_SESSION_PAGE_SIZE;
  const sessions = rows.slice(0, SUPPORT_SESSION_PAGE_SIZE);
  const lastSession = sessions[sessions.length - 1];
  const nextCursor = hasMore && lastSession ? { updatedAt: lastSession.updatedAt.toISOString(), id: lastSession.id } : null;
  if (!sessions.length) return { sessions: [], hasMore: false, nextCursor: null };

  const assignments = await prisma.$queryRaw`SELECT "externalId", "assignedAdminId", "assignedAdminName" FROM "ChatSession" WHERE "externalId" IN (${Prisma.join(sessions.map(session => session.externalId))})`;
  const assignmentsByChat = new Map(assignments.map(assignment => [assignment.externalId, assignment]));
  const userIds = [...new Set(sessions.map(session => session.userId).filter(Boolean))];
  const users = userIds.length
    ? await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, email: true, phone: true } })
    : [];
  const usersById = new Map(users.map(account => [account.id, account]));
  const subscriptions = userIds.length ? await prisma.subscription.findMany({
    where: { userId: { in: userIds } },
    orderBy: { updatedAt: 'desc' },
    select: { id: true, userId: true, siteName: true, customName: true, domain: true, status: true }
  }) : [];
  const sitesByUser = new Map();
  for (const site of subscriptions) {
    const clientSites = sitesByUser.get(site.userId) || [];
    if (clientSites.length < 8) clientSites.push({ id: site.id, name: site.customName || site.siteName || site.domain || 'Website', domain: site.domain, status: site.status });
    sitesByUser.set(site.userId, clientSites);
  }
  const historyEmails = view !== 'inbox' ? [...new Set(sessions.map(session => {
    const email = session.userId && usersById.has(session.userId) ? usersById.get(session.userId).email : session.guestEmail;
    return typeof email === 'string' ? email.trim().toLowerCase() : '';
  }).filter(Boolean))] : [];
  const historyCounts = historyEmails.length ? await prisma.$queryRaw`
    SELECT chat."userId" AS "userId", LOWER(COALESCE(account."email", chat."guestEmail")) AS "email", COUNT(*)::int AS "count"
    FROM "ChatSession" AS chat
    LEFT JOIN "User" AS account ON account."id" = chat."userId"
    WHERE LOWER(COALESCE(account."email", chat."guestEmail")) IN (${Prisma.join(historyEmails)})
      AND (EXISTS (SELECT 1 FROM "ChatMessage" AS chat_message WHERE chat_message."sessionId" = chat."id") OR chat."guestEmail" IS NOT NULL OR chat."assignedAdminId" IS NOT NULL)
      AND chat."archivedAt" IS ${view === 'archive' ? Prisma.sql`NOT NULL` : Prisma.sql`NULL`}
    GROUP BY chat."userId", LOWER(COALESCE(account."email", chat."guestEmail"))
  ` : [];
  const historyCountsByIdentity = new Map(historyCounts.map(row => [row.userId ? `account:${row.userId}` : `email:${row.email}`, row.count]));

  return {
    hasMore,
    nextCursor,
    sessions: sessions.map(session => ({
      chatId: session.externalId,
      type: session.type,
      status: session.status,
      archivedAt: session.archivedAt,
      timestamp: session.updatedAt,
      hasUnread: !session.archivedAt && Boolean(session.lastClientMessageAt && (!session.lastAdminReadAt || session.lastClientMessageAt > session.lastAdminReadAt)),
      assignedAdminId: assignmentsByChat.get(session.externalId)?.assignedAdminId || null,
      assignedAdminName: assignmentsByChat.get(session.externalId)?.assignedAdminName || null,
      contact: session.userId && usersById.has(session.userId)
        ? { accountId: session.userId, name: usersById.get(session.userId).name, email: usersById.get(session.userId).email, phone: usersById.get(session.userId).phone || '', authenticated: true, sites: sitesByUser.get(session.userId) || [], conversationCount: historyCountsByIdentity.get(`account:${session.userId}`) || 1 }
        : { accountId: null, name: session.guestName || '', email: session.guestEmail || '', phone: session.guestPhone || '', authenticated: false, sites: [], conversationCount: historyCountsByIdentity.get(`email:${(session.guestEmail || '').toLowerCase()}`) || 1 },
      lastMessage: session.messages[0]?.text
    }))
  };
};

const getAdminClientSupportPage = async (identity, cursor) => {
  const identityWhere = identity.accountId
    ? { userId: identity.accountId }
    : identity.guestEmail
      ? { userId: null, guestEmail: { equals: identity.guestEmail, mode: 'insensitive' } }
      : { externalId: identity.chatId };
  const cursorDate = cursor?.updatedAt ? new Date(cursor.updatedAt) : null;
  const filters = [identityWhere, { OR: [
    { messages: { some: {} } },
    { guestEmail: { not: null } },
    { assignedAdminId: { not: null } }
  ] }];
  if (cursorDate && !Number.isNaN(cursorDate.getTime()) && typeof cursor.id === 'string') {
    filters.push({ OR: [{ updatedAt: { lt: cursorDate } }, { updatedAt: cursorDate, id: { lt: cursor.id } }] });
  }
  const rows = await withTimeout(prisma.chatSession.findMany({
    where: { AND: filters },
    orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
    take: SUPPORT_SESSION_PAGE_SIZE + 1,
    select: ADMIN_SUPPORT_SESSION_SELECT
  }), 5000, 'Timeout fetching client conversations');
  const hasMore = rows.length > SUPPORT_SESSION_PAGE_SIZE;
  const sessions = rows.slice(0, SUPPORT_SESSION_PAGE_SIZE);
  const lastSession = sessions[sessions.length - 1];
  const nextCursor = hasMore && lastSession ? { updatedAt: lastSession.updatedAt.toISOString(), id: lastSession.id } : null;
  if (!sessions.length) return { sessions: [], hasMore: false, nextCursor: null };

  const [account, assignments] = await Promise.all([
    identity.accountId ? prisma.user.findUnique({ where: { id: identity.accountId }, select: { id: true, name: true, email: true, phone: true } }) : null,
    prisma.$queryRaw`SELECT "externalId", "assignedAdminId", "assignedAdminName" FROM "ChatSession" WHERE "externalId" IN (${Prisma.join(sessions.map(session => session.externalId))})`
  ]);
  const assignmentsByChat = new Map(assignments.map(assignment => [assignment.externalId, assignment]));

  return {
    sessions: sessions.map(session => ({
      chatId: session.externalId,
      type: session.type,
      status: session.status,
      archivedAt: session.archivedAt,
      timestamp: session.updatedAt,
      hasUnread: !session.archivedAt && Boolean(session.lastClientMessageAt && (!session.lastAdminReadAt || session.lastClientMessageAt > session.lastAdminReadAt)),
      assignedAdminId: assignmentsByChat.get(session.externalId)?.assignedAdminId || null,
      assignedAdminName: assignmentsByChat.get(session.externalId)?.assignedAdminName || null,
      contact: account
        ? { accountId: account.id, name: account.name, email: account.email, phone: account.phone || '', authenticated: true, sites: [] }
        : { accountId: null, name: session.guestName || '', email: session.guestEmail || identity.guestEmail || '', phone: session.guestPhone || '', authenticated: false, sites: [] },
      lastMessage: session.messages[0]?.text
    })),
    hasMore,
    nextCursor
  };
};

let io;
const typingTimers = new Map();

const publishTyping = (chatId, sender, isTyping) => {
  const key = `${chatId}:${sender}`;
  const existing = typingTimers.get(key);
  if (existing) clearTimeout(existing);
  typingTimers.delete(key);
  if (io) io.to(chatId).emit('typing_status', { chatId, sender, isTyping });
  if (isTyping) {
    const timeout = setTimeout(() => {
      typingTimers.delete(key);
      if (io) io.to(chatId).emit('typing_status', { chatId, sender, isTyping: false });
    }, 4000);
    timeout.unref?.();
    typingTimers.set(key, timeout);
  }
};

const getSupportAvailability = async () => {
  if (!io) return { status: 'offline', available: false, connected: false };
  const connectedAdmins = await io.in('admin_room').fetchSockets();
  const setting = await prisma.setting.findUnique({ where: { key: 'support_availability' }, select: { value: true } }).catch(() => null);
  const status = ['online', 'away', 'offline'].includes(setting?.value) ? setting.value : 'online';
  return { status, connected: connectedAdmins.length > 0, available: status === 'online' && connectedAdmins.length > 0 };
};

const broadcastSupportAvailability = async () => {
  if (!io) return;
  try {
    io.emit('support_availability', await getSupportAvailability());
  } catch (error) {
    logger.warn('Could not update live support availability', { error: error.message });
  }
};

const expireInactiveChats = async () => {
  if (!io || !isDbConnected()) return;
  const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  try {
    const sessions = await prisma.chatSession.findMany({
      where: { status: { in: ['bot', 'waiting', 'active'] }, lastClientMessageAt: { lt: cutoff } },
      select: { id: true, externalId: true }
    });
    for (const session of sessions) {
      const changedAt = new Date();
      const changed = await prisma.chatSession.updateMany({
        where: { id: session.id, status: { in: ['bot', 'waiting', 'active'] }, lastClientMessageAt: { lt: cutoff } },
        data: { status: 'inactive', updatedAt: changedAt }
      });
      if (changed.count) {
        io.to(session.externalId).emit('chat_inactive', { chatId: session.externalId });
        io.to('admin_room').emit('support_inbox_update', { chatId: session.externalId, status: 'inactive', hasUnread: false, timestamp: changedAt.toISOString() });
      }
    }
  } catch (error) {
    logger.warn('Could not expire inactive support chats', { error: error.message });
  }
};

const initSocket = server => {
  const allowedOrigins = [
    process.env.FRONTEND_URL || 'http://localhost:3000',
    'http://localhost:3000',
    'http://127.0.0.1:3000'
  ].map(normalizeOrigin);

  io = new Server(server, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(normalizeOrigin(origin))) callback(null, true);
        else callback(new Error('Not allowed by CORS'));
      },
      methods: ['GET', 'POST'],
      credentials: true
    }
  });

  // Connections may be anonymous for the public help widget, but private room
  // access is granted only by a user JWT or a signed, chat-specific capability.
  io.use((socket, next) => {
    const { token, chatToken } = socket.handshake.auth || {};
    if (token) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const userId = decoded.userId || decoded.id;
        if (typeof userId !== 'string' || !userId) return next(new Error('Unauthorized'));
        socket.data.userId = userId;
      } catch { return next(new Error('Unauthorized')); }
    }
    if (chatToken) {
      try {
        const capability = jwt.verify(chatToken, process.env.JWT_SECRET);
        if (capability.scope !== SUPPORT_CHAT_TOKEN_SCOPE || typeof capability.chatId !== 'string') return next(new Error('Unauthorized'));
        socket.data.liveChatId = capability.chatId;
      } catch { return next(new Error('Unauthorized')); }
    }
    next();
  });

  logger.info('WebSocket server initialized');
  io.on('connection', socket => {
    logger.info(`User connected: ${socket.id}`);

    socket.on('join_user', () => {
      if (socket.data.userId) socket.join(`user_${socket.data.userId}`);
    });

    socket.on('check_support_availability', async acknowledge => {
      const respond = typeof acknowledge === 'function' ? acknowledge : () => {};
      try { respond({ success: true, ...(await getSupportAvailability()) }); }
      catch { respond({ success: false, available: false }); }
    });

    socket.on('join_chat', async (data, acknowledge) => {
      const respond = typeof acknowledge === 'function' ? acknowledge : () => {};
      const chatId = typeof data === 'string' ? data : data?.chatId;
      if (typeof chatId !== 'string' || chatId.length > 64 || (!socket.data.isAdmin && socket.data.liveChatId !== chatId)) {
        return respond({ success: false, message: 'This support conversation is not available.' });
      }
      if (!isDbConnected()) return respond({ success: false, message: 'Support chat is temporarily unavailable.' });

      try {
        const session = await withTimeout(prisma.chatSession.findUnique({
          where: { externalId: chatId },
          select: { id: true, userId: true, status: true, type: true, messages: { orderBy: { timestamp: 'asc' }, take: 100, include: { attachments: true } } }
        }), 5000, 'Timeout fetching chat history');
        if (!session || (socket.data.userId && session.userId && session.userId !== socket.data.userId && !socket.data.isAdmin)) {
          return respond({ success: false, message: 'This support conversation is not available.' });
        }
        if (session.status === 'closed' && !socket.data.isAdmin) {
          socket.join(chatId);
          socket.emit('chat_history', session.messages.map(message => ({ ...message, attachments: (message.attachments || []).map(serializeAttachment) })));
          socket.emit('chat_closed', { chatId });
          return respond({ success: true, status: 'closed', type: session.type });
        }
        if (session.status === 'inactive' && !socket.data.isAdmin) {
          socket.join(chatId);
          socket.emit('chat_history', session.messages.map(message => ({ ...message, attachments: (message.attachments || []).map(serializeAttachment) })));
          socket.emit('chat_inactive', { chatId });
          return respond({ success: true, status: 'inactive', type: session.type });
        }
        if (socket.data.isAdmin) {
          const readAt = new Date();
          await prisma.chatSession.update({ where: { id: session.id }, data: { lastAdminReadAt: readAt } });
          io.to('admin_room').emit('support_inbox_update', { chatId, hasUnread: false });
        }
        if (!socket.data.isAdmin && socket.data.userId && !session.userId) {
          await prisma.chatSession.update({ where: { id: session.id }, data: { userId: socket.data.userId } });
        }
        socket.join(chatId);
        socket.emit('chat_history', session.messages.map(message => ({ ...message, attachments: (message.attachments || []).map(serializeAttachment) })));
        respond({ success: true, status: session.status, type: session.type });
      } catch (error) {
        logger.error('SOCKET_CHAT_JOIN_ERROR:', { errorCode: 'SOCKET_CHAT_JOIN_ERROR', error: error.message, chatId });
        respond({ success: false, message: 'Could not open this support conversation.' });
      }
    });

    socket.on('send_message', async (data, acknowledge) => {
      const respond = typeof acknowledge === 'function' ? acknowledge : () => {};
      const chatId = data?.chatId;
      const text = typeof data?.text === 'string' ? data.text.trim() : '';
      const attachmentIds = Array.isArray(data?.attachmentIds) ? [...new Set(data.attachmentIds.filter(id => typeof id === 'string'))] : [];
      if (typeof chatId !== 'string' || !socket.rooms.has(chatId) || (!socket.data.isAdmin && socket.data.liveChatId !== chatId)) {
        return respond({ success: false, message: 'Join an authorized support conversation before sending.' });
      }
      publishTyping(chatId, socket.data.isAdmin ? 'agent' : 'user', false);
      if ((!text && !attachmentIds.length) || text.length > 4000 || attachmentIds.length > 5) return respond({ success: false, message: 'Write a message up to 4,000 characters and attach up to five files.' });
      if (!isDbConnected()) return respond({ success: false, message: 'Message not sent because support chat is unavailable.' });

      try {
        const sessionLookupStartedAt = Date.now();
        const session = await withTimeout(prisma.chatSession.findUnique({
          where: { externalId: chatId },
          select: { id: true, userId: true, status: true, guestEmail: true }
        }), 3000, 'Timeout finding chat session');
        const sessionLookupDurationMs = Date.now() - sessionLookupStartedAt;
        if (!session || session.status === 'closed' || (socket.data.userId && session.userId && session.userId !== socket.data.userId && !socket.data.isAdmin)) {
          return respond({ success: false, message: 'This support conversation is not available.' });
        }
        if (!socket.data.isAdmin && !['waiting', 'active'].includes(session.status)) {
          return respond({ success: false, message: 'Request a Sitemendr agent before sending a live message.' });
        }
        let attachments = [];
        if (attachmentIds.length) {
          attachments = await prisma.chatAttachment.findMany({ where: { id: { in: attachmentIds }, sessionId: session.id, messageId: null } });
          if (attachments.length !== attachmentIds.length) return respond({ success: false, message: 'One or more attachments are no longer available. Please attach them again.' });
        }
        const messagePersistenceStartedAt = Date.now();
        const saved = await withTimeout(prisma.chatMessage.create({
          data: { sessionId: session.id, text, sender: socket.data.isAdmin ? 'agent' : 'user', ...(attachments.length ? { attachments: { connect: attachments.map(attachment => ({ id: attachment.id })) } } : {}) },
          ...(attachments.length ? { include: { attachments: true } } : {})
        }), 3000, 'Timeout persisting support message');
        const messagePersistenceDurationMs = Date.now() - messagePersistenceStartedAt;
        const message = { id: saved.id, chatId, text: saved.text, sender: saved.sender, timestamp: saved.timestamp, attachments: (saved.attachments || []).map(attachment => ({
          id: attachment.id, name: attachment.originalName, mimeType: attachment.mimeType, size: attachment.size,
          url: `/api/support/live-chat/attachments/${encodeURIComponent(attachment.id)}?token=${encodeURIComponent(jwt.sign({ scope: 'sitemendr_support_attachment', attachmentId: attachment.id }, process.env.JWT_SECRET, { expiresIn: '15m' }))}`
        })) };
        socket.to(chatId).emit('receive_message', message);
        respond({ success: true, data: message });
        logger.info('Support chat message persisted', {
          actorType: socket.data.isAdmin ? 'agent' : 'client',
          hasAttachments: attachments.length > 0,
          sessionLookupDurationMs,
          messagePersistenceDurationMs
        });

        if (!socket.data.isAdmin) {
          io.to('admin_room').emit('support_inbox_update', {
            chatId,
            lastMessage: saved.text || (attachments.length ? 'Sent an attachment' : ''),
            timestamp: saved.timestamp
          });
          void (async () => {
            try {
              const agentsInConversation = await io.in(chatId).fetchSockets();
              const agentViewing = agentsInConversation.some(agent => agent.data.isAdmin);
              await prisma.chatSession.update({
                where: { id: session.id },
                data: { lastClientMessageAt: saved.timestamp, ...(agentViewing ? { lastAdminReadAt: saved.timestamp } : {}) }
              });
              io.to('admin_room').emit('support_inbox_update', { chatId, hasUnread: !agentViewing, timestamp: saved.timestamp });
            } catch (activityError) {
              logger.warn('Could not update live chat inbox activity', { chatId, errorCode: activityError.code || 'LIVE_CHAT_ACTIVITY_UPDATE_ERROR' });
            }
          })();
        }
        if (socket.data.isAdmin && !session.userId && session.guestEmail) {
          try {
            const accessToken = randomBytes(32).toString('hex');
            const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
            await prisma.guestChatAccessToken.create({
              data: { sessionId: session.id, tokenHash: createHash('sha256').update(accessToken).digest('hex'), expiresAt }
            });
            const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '');
            const returnUrl = `${frontendUrl}/#support-chat=${encodeURIComponent(`${chatId}:${accessToken}`)}`;
            void sendEmail({
              to: session.guestEmail,
              subject: 'Sitemendr Support replied to your chat',
              html: `<div style="font-family:Arial,sans-serif;color:#172033;max-width:560px;margin:auto;padding:28px"><h1 style="font-size:22px">A reply is waiting for you</h1><p>Sitemendr Support replied to your conversation. Use the private link below to return to the same chat and continue.</p><p style="margin:28px 0"><a href="${returnUrl}" style="background:#b9e8ff;color:#10202d;padding:13px 20px;border-radius:8px;text-decoration:none;font-weight:700">Open your conversation</a></p><p style="font-size:13px;color:#657184">This private link expires in 7 days. We don’t include your conversation text in this email.</p></div>`
            }).catch(error => logger.warn('Could not email guest live chat reply link', { chatId, errorCode: error.code || 'GUEST_CHAT_EMAIL_ERROR' }));
          } catch (accessError) {
            logger.warn('Could not create guest live chat return link', { chatId, errorCode: accessError.code || 'GUEST_CHAT_ACCESS_ERROR' });
          }
        }
        if (socket.data.isAdmin && session.userId) {
          try {
            const account = await prisma.user.findUnique({ where: { id: session.userId }, select: { email: true } });
            const notification = await prisma.message.create({
              data: {
                userId: session.userId,
                subject: 'Live chat reply',
                content: 'Sitemendr Support replied to your live chat. Open the support chat to read and reply.',
                sender: 'Sitemendr'
              }
            });
            notifyUser(session.userId, 'new_system_message', { id: notification.id, subject: notification.subject });
            if (account?.email) {
              const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '');
              const dashboardPath = `/dashboard#support-chat=${encodeURIComponent(chatId)}`;
              const returnUrl = `${frontendUrl}${dashboardPath}`;
              void sendEmail({
                to: account.email,
                subject: 'New reply in Sitemendr Live Support',
                html: `<div style="font-family:Arial,sans-serif;color:#172033;max-width:560px;margin:auto;padding:28px"><h1 style="font-size:22px">A reply is waiting for you</h1><p>Sitemendr Support replied to your conversation. Sign in to your account to open the saved conversation and reply.</p><p style="margin:28px 0"><a href="${returnUrl}" style="background:#b9e8ff;color:#10202d;padding:13px 20px;border-radius:8px;text-decoration:none;font-weight:700">Open your conversation</a></p><p style="font-size:13px;color:#657184">For your privacy, this email does not include chat messages.</p></div>`
              }).catch(error => logger.warn('Could not email client live chat reply link', { chatId, errorCode: error.code || 'LIVE_CHAT_EMAIL_ERROR' }));
            }
          } catch (notificationError) {
            logger.warn('Could not notify client about live chat reply', { chatId, errorCode: notificationError.code || 'LIVE_CHAT_NOTIFICATION_ERROR' });
          }
        }
      } catch (error) {
        logger.error('SOCKET_MESSAGE_PERSIST_ERROR:', { errorCode: 'SOCKET_MESSAGE_PERSIST_ERROR', error: error.message, chatId });
        respond({ success: false, message: 'Message could not be saved. Please try again.' });
      }
    });

    socket.on('set_typing', data => {
      const chatId = data?.chatId;
      const isTyping = data?.isTyping === true;
      if (typeof chatId !== 'string' || !socket.rooms.has(chatId) || (!socket.data.isAdmin && socket.data.liveChatId !== chatId)) return;
      publishTyping(chatId, socket.data.isAdmin ? 'agent' : 'user', isTyping);
    });

    socket.on('set_support_availability', async (data, acknowledge) => {
      const respond = typeof acknowledge === 'function' ? acknowledge : () => {};
      const status = data?.status;
      if (!socket.data.isAdmin) return respond({ success: false, message: 'Admin access is required.' });
      if (!['online', 'away', 'offline'].includes(status)) return respond({ success: false, message: 'Choose Online, Away, or Offline.' });
      try {
        await prisma.setting.upsert({ where: { key: 'support_availability' }, create: { key: 'support_availability', value: status }, update: { value: status } });
        const availability = await getSupportAvailability();
        io.emit('support_availability', availability);
        respond({ success: true, ...availability });
      } catch (error) {
        logger.error('SUPPORT_AVAILABILITY_UPDATE_ERROR:', { errorCode: 'SUPPORT_AVAILABILITY_UPDATE_ERROR', error: error.message });
        respond({ success: false, message: 'Support availability could not be updated.' });
      }
    });

    socket.on('request_agent', async (data, acknowledge) => {
      const respond = typeof acknowledge === 'function' ? acknowledge : () => {};
      const { chatId, type, guestContact } = data || {};
      if (socket.data.liveChatId !== chatId || !SUPPORT_CHAT_TYPES.has(type)) {
        return respond({ success: false, message: 'This support request is invalid.' });
      }
      if (!isDbConnected()) return respond({ success: false, message: 'Support is temporarily unavailable. Please try again shortly.' });
      try {
        const session = await prisma.chatSession.findUnique({ where: { externalId: chatId }, select: { id: true, userId: true, status: true } });
        if (!session || session.status === 'closed' || (socket.data.userId && session.userId && session.userId !== socket.data.userId)) {
          return respond({ success: false, message: 'This support conversation is not available.' });
        }
        let contactData = {};
        if (socket.data.userId && !session.userId) contactData.userId = socket.data.userId;
        if (!session.userId && !socket.data.userId) {
          const name = typeof guestContact?.name === 'string' ? guestContact.name.trim() : '';
          const email = typeof guestContact?.email === 'string' ? guestContact.email.trim().toLowerCase() : '';
          const phone = typeof guestContact?.phone === 'string' ? guestContact.phone.trim() : '';
          if (name.length < 2 || name.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || phone.length < 6 || phone.length > 32) {
            return respond({ success: false, message: 'Enter your name, a valid email address, and a phone number so the team can follow up.' });
          }
          contactData = { guestName: name, guestEmail: email, guestPhone: phone };
        }
        const updated = await prisma.chatSession.update({ where: { id: session.id }, data: { status: 'waiting', type, lastClientMessageAt: new Date(), ...contactData } });
        const account = updated.userId
          ? await prisma.user.findUnique({ where: { id: updated.userId }, select: { id: true, name: true, email: true, phone: true } })
          : null;
        io.to('admin_room').emit('new_support_request', {
          chatId,
          type,
          timestamp: updated.updatedAt,
          hasUnread: true,
          contact: account
            ? { accountId: account.id, name: account.name, email: account.email, phone: account.phone || '', authenticated: true }
            : { accountId: null, name: updated.guestName || '', email: updated.guestEmail || '', phone: updated.guestPhone || '', authenticated: false }
        });
        respond({ success: true, ...(await getSupportAvailability()) });
      } catch (error) {
        logger.error('SOCKET_AGENT_REQUEST_ERROR:', { errorCode: 'SOCKET_AGENT_REQUEST_ERROR', error: error.message, chatId });
        respond({ success: false, message: 'Your request could not be sent. Please try again.' });
      }
    });

    socket.on('reopen_chat', async (data, acknowledge) => {
      const respond = typeof acknowledge === 'function' ? acknowledge : () => {};
      const chatId = data?.chatId;
      if (socket.data.liveChatId !== chatId || !isDbConnected()) {
        return respond({ success: false, message: 'This support conversation is not available.' });
      }
      try {
        const session = await prisma.chatSession.findUnique({
          where: { externalId: chatId },
          select: { id: true, userId: true, guestName: true, guestEmail: true, guestPhone: true, type: true, status: true, updatedAt: true }
        });
        if (!session || (socket.data.userId && session.userId && session.userId !== socket.data.userId)) {
          return respond({ success: false, message: 'This support conversation is not available.' });
        }
        if (session.status !== 'closed') return respond({ success: false, message: 'This conversation is already open.' });
        if (session.updatedAt.getTime() < Date.now() - 7 * 24 * 60 * 60 * 1000) {
          return respond({ success: false, message: 'The seven-day reopen period has ended. Start a new chat and the team can refer to this history.' });
        }
        const updated = await prisma.chatSession.update({ where: { id: session.id }, data: { status: 'waiting', lastClientMessageAt: new Date() } });
        socket.join(chatId);
        const account = updated.userId
          ? await prisma.user.findUnique({ where: { id: updated.userId }, select: { id: true, name: true, email: true, phone: true } })
          : null;
        io.to('admin_room').emit('new_support_request', {
          chatId,
          type: updated.type,
          timestamp: updated.updatedAt,
          hasUnread: true,
          contact: account
            ? { accountId: account.id, name: account.name, email: account.email, phone: account.phone || '', authenticated: true }
            : { accountId: null, name: updated.guestName || '', email: updated.guestEmail || '', phone: updated.guestPhone || '', authenticated: false }
        });
        respond({ success: true, ...(await getSupportAvailability()) });
      } catch (error) {
        logger.error('SOCKET_CHAT_REOPEN_ERROR:', { errorCode: 'SOCKET_CHAT_REOPEN_ERROR', error: error.message, chatId });
        respond({ success: false, message: 'Could not reopen this conversation. Please try again.' });
      }
    });

    socket.on('end_chat', async (data, acknowledge) => {
      const respond = typeof acknowledge === 'function' ? acknowledge : () => {};
      const chatId = data?.chatId;
      if (socket.data.isAdmin || typeof chatId !== 'string' || socket.data.liveChatId !== chatId || !isDbConnected()) {
        return respond({ success: false, message: 'This support conversation is not available.' });
      }
      try {
        const session = await prisma.chatSession.findUnique({
          where: { externalId: chatId },
          select: { id: true, userId: true, status: true }
        });
        if (!session || (socket.data.userId && session.userId && session.userId !== socket.data.userId)) {
          return respond({ success: false, message: 'This support conversation is not available.' });
        }
        if (['closed', 'inactive'].includes(session.status)) {
          return respond({ success: false, message: 'This conversation has already ended.' });
        }
        const closedAt = new Date();
        const changed = await prisma.chatSession.updateMany({
          where: { id: session.id, status: { in: ['bot', 'waiting', 'active'] } },
          data: { status: 'closed', updatedAt: closedAt }
        });
        if (!changed.count) return respond({ success: false, message: 'This conversation has already ended.' });
        io.to(chatId).emit('chat_closed', { chatId });
        io.to('admin_room').emit('support_inbox_update', { chatId, status: 'closed', hasUnread: false, timestamp: closedAt.toISOString() });
        respond({ success: true });
      } catch (error) {
        logger.error('SOCKET_CHAT_END_ERROR:', { errorCode: 'SOCKET_CHAT_END_ERROR', error: error.message, chatId });
        respond({ success: false, message: 'Could not end this conversation. Please try again.' });
      }
    });

    socket.on('admin_join', async (acknowledge) => {
      const respond = typeof acknowledge === 'function' ? acknowledge : () => {};
      if (!socket.data.userId || !isDbConnected()) return respond({ success: false, message: 'Admin access is required.' });
      try {
        const user = await prisma.user.findUnique({ where: { id: socket.data.userId }, select: { role: true } });
        if (user?.role !== 'admin') {
          logger.warn('Rejected socket admin room join for a non-admin user', { socketId: socket.id });
          return respond({ success: false, message: 'Admin access is required.' });
        }
        socket.data.isAdmin = true;
        socket.join('admin_room');
        void broadcastSupportAvailability();
        const [openPage, historyPage, archivePage] = await Promise.all([
          getAdminSupportSessionPage('inbox', null),
          getAdminSupportSessionPage('history', null),
          getAdminSupportSessionPage('archive', null)
        ]);
        const supportAgents = await prisma.user.findMany({ where: { role: 'admin', banned: false }, orderBy: { name: 'asc' }, select: { id: true, name: true } });
        socket.emit('support_agents', supportAgents);
        socket.emit('active_sessions', [...openPage.sessions, ...historyPage.sessions, ...archivePage.sessions]);
        socket.emit('support_session_page_info', {
          inbox: { hasMore: openPage.hasMore, nextCursor: openPage.nextCursor },
          history: { hasMore: historyPage.hasMore, nextCursor: historyPage.nextCursor },
          archive: { hasMore: archivePage.hasMore, nextCursor: archivePage.nextCursor }
        });
        respond({ success: true });
      } catch (error) {
        logger.warn('Could not initialize socket admin session', { socketId: socket.id, errorCode: error.code || 'SOCKET_ADMIN_AUTH_ERROR' });
        respond({ success: false, message: 'Admin support could not be loaded.' });
      }
    });

    socket.on('load_support_sessions', async (data, acknowledge) => {
      const respond = typeof acknowledge === 'function' ? acknowledge : () => {};
      if (!socket.data.isAdmin || !isDbConnected()) return respond({ success: false, message: 'Admin support access is required.' });
      const view = data?.view;
      const cursor = data?.cursor && typeof data.cursor === 'object' ? data.cursor : null;
      if (!['inbox', 'history', 'archive'].includes(view) || (cursor && (typeof cursor.id !== 'string' || cursor.id.length > 64 || typeof cursor.updatedAt !== 'string' || cursor.updatedAt.length > 40 || Number.isNaN(Date.parse(cursor.updatedAt))))) {
        return respond({ success: false, message: 'That conversation page is invalid.' });
      }
      try {
        const page = await getAdminSupportSessionPage(view, cursor || null);
        respond({ success: true, ...page });
      } catch (error) {
        logger.warn('Could not load another live support page', { errorCode: error.code || 'SUPPORT_PAGE_LOAD_ERROR', view });
        respond({ success: false, message: 'More conversations could not be loaded. Try again.' });
      }
    });

    socket.on('archive_support_chat', async (data, acknowledge) => {
      const respond = typeof acknowledge === 'function' ? acknowledge : () => {};
      const chatId = typeof data?.chatId === 'string' ? data.chatId.trim() : '';
      if (!socket.data.isAdmin || !chatId || chatId.length > 64 || !isDbConnected()) return respond({ success: false, message: 'Admin support access is required.' });
      try {
        const archivedAt = new Date();
        const changed = await prisma.chatSession.updateMany({
          where: { externalId: chatId, status: { in: ['closed', 'inactive'] }, archivedAt: null },
          data: { archivedAt, updatedAt: archivedAt }
        });
        if (!changed.count) {
          const session = await prisma.chatSession.findUnique({ where: { externalId: chatId }, select: { status: true, archivedAt: true } });
          if (!session) return respond({ success: false, message: 'Conversation not found.' });
          if (!['closed', 'inactive'].includes(session.status)) return respond({ success: false, message: 'Only resolved or inactive conversations can be archived.' });
          if (session.archivedAt) return respond({ success: true, archivedAt: session.archivedAt.toISOString(), alreadyArchived: true });
          return respond({ success: false, message: 'This conversation changed. Refresh and try again.' });
        }
        io.to('admin_room').emit('support_inbox_update', { chatId, archivedAt: archivedAt.toISOString(), timestamp: archivedAt.toISOString() });
        respond({ success: true, archivedAt: archivedAt.toISOString() });
      } catch (error) {
        logger.warn('Could not archive support conversation', { errorCode: error.code || 'SUPPORT_ARCHIVE_ERROR', chatId });
        respond({ success: false, message: 'This conversation could not be archived. Try again.' });
      }
    });

    socket.on('restore_support_chat', async (data, acknowledge) => {
      const respond = typeof acknowledge === 'function' ? acknowledge : () => {};
      const chatId = typeof data?.chatId === 'string' ? data.chatId.trim() : '';
      if (!socket.data.isAdmin || !chatId || chatId.length > 64 || !isDbConnected()) return respond({ success: false, message: 'Admin support access is required.' });
      try {
        const restoredAt = new Date();
        const changed = await prisma.chatSession.updateMany({
          where: { externalId: chatId, status: { in: ['closed', 'inactive'] }, archivedAt: { not: null } },
          data: { archivedAt: null, updatedAt: restoredAt }
        });
        if (!changed.count) {
          const session = await prisma.chatSession.findUnique({ where: { externalId: chatId }, select: { status: true, archivedAt: true } });
          if (!session) return respond({ success: false, message: 'Conversation not found.' });
          if (!session.archivedAt) return respond({ success: true, alreadyRestored: true });
          return respond({ success: false, message: 'This conversation changed. Refresh and try again.' });
        }
        io.to('admin_room').emit('support_inbox_update', { chatId, archivedAt: null, timestamp: restoredAt.toISOString() });
        respond({ success: true });
      } catch (error) {
        logger.warn('Could not restore support conversation', { errorCode: error.code || 'SUPPORT_RESTORE_ERROR', chatId });
        respond({ success: false, message: 'This conversation could not be restored. Try again.' });
      }
    });

    socket.on('load_client_support_sessions', async (data, acknowledge) => {
      const respond = typeof acknowledge === 'function' ? acknowledge : () => {};
      if (!socket.data.isAdmin || !isDbConnected()) return respond({ success: false, message: 'Admin support access is required.' });
      const accountId = typeof data?.accountId === 'string' ? data.accountId.trim() : '';
      const guestEmail = typeof data?.guestEmail === 'string' ? data.guestEmail.trim().toLowerCase() : '';
      const chatId = typeof data?.chatId === 'string' ? data.chatId.trim() : '';
      const identityCount = Number(Boolean(accountId)) + Number(Boolean(guestEmail)) + Number(Boolean(chatId));
      const cursor = data?.cursor && typeof data.cursor === 'object' ? data.cursor : null;
      if (identityCount !== 1 || accountId.length > 64 || chatId.length > 64 || guestEmail.length > 254 || (guestEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail)) || (cursor && (typeof cursor.id !== 'string' || cursor.id.length > 64 || typeof cursor.updatedAt !== 'string' || cursor.updatedAt.length > 40 || Number.isNaN(Date.parse(cursor.updatedAt))))) {
        return respond({ success: false, message: 'That client conversation list is invalid.' });
      }
      try {
        respond({ success: true, ...await getAdminClientSupportPage({ accountId, guestEmail, chatId }, cursor) });
      } catch (error) {
        logger.warn('Could not load client support conversations', { errorCode: error.code || 'CLIENT_SUPPORT_PAGE_ERROR' });
        respond({ success: false, message: 'This client’s conversations could not be loaded. Try again.' });
      }
    });

    socket.on('agent_joined', async (data, acknowledge) => {
      const respond = typeof acknowledge === 'function' ? acknowledge : () => {};
      const chatId = data?.chatId;
      if (!socket.data.isAdmin || typeof chatId !== 'string' || !isDbConnected()) {
        return respond({ success: false, message: 'Admin access is required.' });
      }
      try {
        const session = await prisma.chatSession.findUnique({ where: { externalId: chatId }, select: { id: true, type: true, status: true, assignedAdminId: true } });
        if (!session) return respond({ success: false, message: 'Support conversation not found.' });
        if (session.status === 'closed' || session.status === 'inactive') return respond({ success: false, message: 'This conversation is no longer active.' });
        socket.join(chatId);
        if (session.status === 'active') return respond({ success: true, alreadyActive: true });
        if (session.status !== 'waiting') return respond({ success: false, message: 'The client has not requested a live agent in this conversation.' });
        const claimingAdmin = !session.assignedAdminId
          ? await prisma.user.findUnique({ where: { id: socket.data.userId }, select: { id: true, name: true } })
          : null;
        const transitioned = await prisma.chatSession.updateMany({
          where: { id: session.id, status: 'waiting', assignedAdminId: session.assignedAdminId },
          data: {
            status: 'active',
            ...(claimingAdmin ? { assignedAdminId: claimingAdmin.id, assignedAdminName: claimingAdmin.name } : {})
          }
        });
        if (!transitioned.count) {
          const current = await prisma.chatSession.findUnique({ where: { id: session.id }, select: { status: true } });
          if (current?.status === 'active') return respond({ success: true, alreadyActive: true });
          return respond({ success: false, message: 'This conversation is no longer waiting for an agent.' });
        }
        if (claimingAdmin) io.to('admin_room').emit('support_assignment_update', { chatId, adminId: claimingAdmin.id, adminName: claimingAdmin.name });
        io.to('admin_room').emit('support_inbox_update', { chatId, status: 'active', timestamp: new Date().toISOString() });
        io.to(chatId).emit('agent_joined', { agentName: 'Sitemendr Support', type: session.type });
        respond({ success: true });
      } catch (error) {
        logger.error('SOCKET_AGENT_JOIN_ERROR:', { errorCode: 'SOCKET_AGENT_JOIN_ERROR', error: error.message, chatId });
        respond({ success: false, message: 'Could not join this conversation.' });
      }
    });

    socket.on('admin_reopen_support_chat', async (data, acknowledge) => {
      const respond = typeof acknowledge === 'function' ? acknowledge : () => {};
      const chatId = data?.chatId;
      if (!socket.data.isAdmin || typeof chatId !== 'string' || !isDbConnected()) {
        return respond({ success: false, message: 'Admin access is required.' });
      }
      try {
        const session = await prisma.chatSession.findUnique({ where: { externalId: chatId }, select: { id: true, type: true, status: true } });
        if (!session) return respond({ success: false, message: 'Support conversation not found.' });
        if (session.status === 'closed') return respond({ success: false, message: 'This conversation is resolved and read-only.' });
        if (session.status === 'active') return respond({ success: true, alreadyActive: true });
        if (!['bot', 'inactive'].includes(session.status)) return respond({ success: false, message: 'This conversation cannot be continued right now.' });
        const agent = await prisma.user.findUnique({ where: { id: socket.data.userId }, select: { id: true, name: true } });
        if (!agent) return respond({ success: false, message: 'The assigned support agent is not available.' });
        const reopenedAt = new Date();
        const changed = await prisma.chatSession.updateMany({
          where: { id: session.id, status: { in: ['bot', 'inactive'] } },
          data: { status: 'active', assignedAdminId: agent.id, assignedAdminName: agent.name, lastAdminReadAt: reopenedAt, updatedAt: reopenedAt }
        });
        if (!changed.count) return respond({ success: false, message: 'This conversation changed before it could be reopened. Refresh the client’s chat list.' });
        socket.join(chatId);
        io.to('admin_room').emit('support_assignment_update', { chatId, adminId: agent.id, adminName: agent.name });
        io.to('admin_room').emit('support_inbox_update', { chatId, status: 'active', hasUnread: false, timestamp: reopenedAt.toISOString() });
        io.to(chatId).emit('agent_joined', { agentName: 'Sitemendr Support', type: session.type });
        respond({ success: true, status: 'active', adminId: agent.id, adminName: agent.name });
      } catch (error) {
        logger.error('ADMIN_REOPEN_SUPPORT_CHAT_ERROR:', { errorCode: error.code || 'ADMIN_REOPEN_SUPPORT_CHAT_ERROR', chatId });
        respond({ success: false, message: 'This conversation could not be continued. Try again.' });
      }
    });

    socket.on('assign_chat', async (data, acknowledge) => {
      const respond = typeof acknowledge === 'function' ? acknowledge : () => {};
      const chatId = data?.chatId;
      const adminId = typeof data?.adminId === 'string' && data.adminId ? data.adminId : null;
      if (!socket.data.isAdmin || typeof chatId !== 'string' || !isDbConnected()) return respond({ success: false, message: 'Admin access is required.' });
      try {
        const [session] = await prisma.$queryRaw`SELECT "id", "status" FROM "ChatSession" WHERE "externalId" = ${chatId} LIMIT 1`;
        if (!session || ['closed', 'inactive'].includes(session.status)) return respond({ success: false, message: 'Only open conversations can be assigned.' });
        let assignee = null;
        if (adminId) {
          assignee = await prisma.user.findFirst({ where: { id: adminId, role: 'admin', banned: false }, select: { id: true, name: true } });
          if (!assignee) return respond({ success: false, message: 'That admin is no longer available.' });
        }
        await prisma.$executeRaw`UPDATE "ChatSession" SET "assignedAdminId" = ${assignee?.id || null}, "assignedAdminName" = ${assignee?.name || null} WHERE "id" = ${session.id}`;
        const assignment = { chatId, adminId: assignee?.id || null, adminName: assignee?.name || null };
        io.to('admin_room').emit('support_assignment_update', assignment);
        respond({ success: true, ...assignment });
      } catch (error) {
        logger.error('SUPPORT_CHAT_ASSIGN_ERROR:', { errorCode: 'SUPPORT_CHAT_ASSIGN_ERROR', error: error.message, chatId });
        respond({ success: false, message: 'Conversation assignment could not be updated.' });
      }
    });

    socket.on('close_chat', async (data, acknowledge) => {
      const respond = typeof acknowledge === 'function' ? acknowledge : () => {};
      const chatId = data?.chatId;
      if (!socket.data.isAdmin || typeof chatId !== 'string' || !isDbConnected()) {
        return respond({ success: false, message: 'Admin access is required.' });
      }
      try {
        const session = await prisma.chatSession.findUnique({ where: { externalId: chatId }, select: { id: true, status: true, userId: true, guestEmail: true } });
        if (!session) return respond({ success: false, message: 'Support conversation not found.' });
        if (['closed', 'inactive'].includes(session.status)) return respond({ success: false, message: 'This conversation is already resolved or inactive.' });
        const closedAt = new Date();
        await prisma.chatSession.update({ where: { id: session.id }, data: { status: 'closed', lastAdminReadAt: closedAt, updatedAt: closedAt } });
        if (session.userId) {
          try {
            const notification = await prisma.message.create({ data: { userId: session.userId, subject: 'Live chat resolved', content: 'Sitemendr Support marked your live chat as resolved. You can reopen the conversation from the same chat for up to 7 days.', sender: 'Sitemendr' } });
            notifyUser(session.userId, 'new_system_message', { id: notification.id, subject: notification.subject });
          } catch (notificationError) {
            logger.warn('Could not create live chat resolution notification', { chatId, errorCode: notificationError.code || 'LIVE_CHAT_RESOLUTION_NOTIFICATION_ERROR' });
          }
        } else if (session.guestEmail) {
          try {
            const accessToken = randomBytes(32).toString('hex');
            await prisma.guestChatAccessToken.create({
              data: { sessionId: session.id, tokenHash: createHash('sha256').update(accessToken).digest('hex'), expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) }
            });
            const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '');
            const returnUrl = `${frontendUrl}/#support-chat=${encodeURIComponent(`${chatId}:${accessToken}`)}`;
            void sendEmail({
              to: session.guestEmail,
              subject: 'Your Sitemendr Support conversation was resolved',
              html: `<div style="font-family:Arial,sans-serif;color:#172033;max-width:560px;margin:auto;padding:28px"><h1 style="font-size:22px">Your conversation was resolved</h1><p>Sitemendr Support marked your conversation as resolved. Use the private link below to review the saved chat or reopen it within seven days if you still need help.</p><p style="margin:28px 0"><a href="${returnUrl}" style="background:#b9e8ff;color:#10202d;padding:13px 20px;border-radius:8px;text-decoration:none;font-weight:700">Review your conversation</a></p><p style="font-size:13px;color:#657184">This private link expires in seven days.</p></div>`
            }).catch(error => logger.warn('Could not email guest about resolved live chat', { chatId, errorCode: error.code || 'GUEST_CHAT_RESOLUTION_EMAIL_ERROR' }));
          } catch (notificationError) {
            logger.warn('Could not create guest chat resolution link', { chatId, errorCode: notificationError.code || 'GUEST_CHAT_RESOLUTION_LINK_ERROR' });
          }
        }
        io.to(chatId).emit('chat_closed', { chatId });
        io.to('admin_room').emit('support_inbox_update', { chatId, status: 'closed', hasUnread: false, timestamp: closedAt.toISOString() });
        respond({ success: true });
      } catch (error) {
        logger.error('SOCKET_CHAT_CLOSE_ERROR:', { errorCode: 'SOCKET_CHAT_CLOSE_ERROR', error: error.message, chatId });
        respond({ success: false, message: 'Could not close this conversation.' });
      }
    });

    socket.on('disconnect', () => {
      logger.info(`User disconnected: ${socket.id}`);
      for (const room of socket.rooms) {
        if (room !== socket.id && room !== 'admin_room' && (socket.data.isAdmin || socket.data.liveChatId === room)) {
          publishTyping(room, socket.data.isAdmin ? 'agent' : 'user', false);
        }
      }
      if (socket.data.isAdmin) void broadcastSupportAvailability();
    });
  });

  void expireInactiveChats();
  const inactiveChatTimer = setInterval(() => { void expireInactiveChats(); }, 60 * 60 * 1000);
  inactiveChatTimer.unref?.();

  return io;
};

const getIO = () => {
  if (!io) throw new Error('Socket.io not initialized!');
  return io;
};

const notifyUser = (userId, event, data) => {
  if (io) io.to(`user_${userId}`).emit(event, data);
};

const notifyAdmins = (event, data) => {
  if (io) io.to('admin_room').emit(event, data);
};

module.exports = { initSocket, getIO, notifyUser, notifyAdmins };
