const DEFAULT_SUPPORT_CHAT_KNOWLEDGE = {
  articles: [
    {
      id: 'service-overview', title: 'Sitemendr services', category: 'Services',
      keywords: ['service', 'website', 'build', 'repair', 'performance', 'maintenance', 'store', 'commerce', 'dropshipping', 'affiliate'], enabled: true, order: 0,
      content: 'Sitemendr builds custom websites and platforms, repairs and recovers existing sites, reviews site performance, provides scoped ongoing website care, and discusses online stores and affiliate commerce. A new project starts with a conversation about the client’s goal. Sitemendr reviews and clarifies the request, then shares scope, price, and payment terms before the client agrees. Do not promise that a service, feature, supplier, integration, timeline, or price is available unless it is confirmed in the current proposal or an approved knowledge article. Dropshipping supplier access, fulfillment, and seller payouts are still being defined; do not promise them.'
    },
    {
      id: 'project-process', title: 'How new work begins', category: 'Services',
      keywords: ['start', 'new project', 'quote', 'scope', 'price', 'payment', 'approve', 'contact'], enabled: true, order: 1,
      content: 'The client describes the goal using Contact or discusses it with Sitemendr. Sitemendr reviews the request and asks for details needed to understand the work. The client reviews the proposed scope, price, and payment terms; work begins after the client agrees and completes any required initial payment. Milestones depend on the service and proposal. Never invent a quote, promise a start date, or say work has been approved or started without verified project data.'
    },
    {
      id: 'account-access', title: 'Account access and password reset', category: 'Account',
      keywords: ['account', 'login', 'log in', 'sign in', 'password', 'email', 'reset', 'verification'], enabled: true, order: 2,
      content: 'The Sitemendr account pages are /login, /register, /forgot-password, /reset-password, and /verify-email on the current site. For a sign-in problem, first ask one short question to distinguish a forgotten password from an email or sign-in error. If the client forgot the password, direct them to /forgot-password and explain that they should use the reset link sent to their account email. If they are not receiving email, suggest checking the address and spam folder, then offer a human agent. Email verification uses the verification flow when prompted. Do not claim that Sitemendr supports two-factor authentication unless an approved article confirms it. Never ask the client to share a password, verification code, or reset link in chat.'
    },
    {
      id: 'client-dashboard', title: 'Client dashboard and My Sites', category: 'Client workspace',
      keywords: ['dashboard', 'my sites', 'project', 'site', 'build journey', 'progress', 'milestone', 'update'], enabled: true, order: 3,
      content: 'The client dashboard is available at /dashboard. My Sites is the home for a client’s sites and project records. A build journey is opened from its project/site record and contains its progress, updates, decisions, and project conversation. Direct project questions, scope decisions, and build approvals to the conversation attached to that specific build, not to general Live Chat. Do not claim a particular status or milestone unless it is visible in the authenticated client’s account.'
    },
    {
      id: 'build-journey', title: 'Build requests and project conversations', category: 'Builds',
      keywords: ['build', 'website project', 'request', 'brief', 'journey', 'milestone', 'admin', 'client'], enabled: true, order: 4,
      content: 'A client can submit a build request, and an admin can create a project record for a client after a discussion outside the app. The resulting project appears in the client’s My Sites area. The build journey keeps the project’s current scope, updates, milestone progress, review decisions, files, and project-specific messages together. Clients and admins use that project conversation for decisions and clarifications. The admin manages project scope and progress; the client sees the approved record and updates. Do not treat general live chat as the build’s project thread.'
    },
    {
      id: 'repair-requests', title: 'Website repair and recovery', category: 'Repair',
      keywords: ['repair', 'broken', 'error', 'hacked', 'recovery', 'website problem', 'site issue'], enabled: true, order: 5,
      content: 'For a fault on an existing website, guide the client to Repair in the client dashboard or the repair request page. The team reviews the reported issue, investigates where needed, and confirms the proposed repair scope and cost before repair work begins. Keep repair details in the repair request/workspace. Do not route a site fault into a build conversation unless it is part of that build’s agreed scope. Never promise recovery or a fix before the team has assessed the issue.'
    },
    {
      id: 'performance-care', title: 'Performance reviews and ongoing care', category: 'Services',
      keywords: ['slow', 'performance', 'uptime', 'optimization', 'maintenance', 'care', 'monitoring'], enabled: true, order: 6,
      content: 'Performance improvement reviews loading speed, availability, and technical performance, then provides prioritized recommendations and any separately agreed implementation work. Ongoing website care is a scoped arrangement for planned updates, technical upkeep, and follow-up support. Availability of live monitoring or site-management tools can depend on the site being live and the project’s handoff/payment state. Do not promise specific performance gains, monitoring coverage, or maintenance tasks unless the client’s plan or proposal confirms them.'
    },
    {
      id: 'billing', title: 'Billing, invoices, and payments', category: 'Billing',
      keywords: ['billing', 'invoice', 'payment', 'refund', 'subscription', 'renewal', 'receipt', 'balance'], enabled: true, order: 7,
      content: 'Clients can review billing information in the Billing area of /dashboard, including available invoices, receipts, payment history, and refund records. Explain general billing navigation, but do not claim whether a payment, invoice, subscription, or refund is paid, due, active, or approved unless verified from that client’s account. Do not promise a refund or change payment terms. For a client-specific billing issue, ask them to sign in and check Billing or request a human agent.'
    },
    {
      id: 'domains-addons-resources', title: 'Domains, add-ons, and shared resources', category: 'Client workspace',
      keywords: ['domain', 'addon', 'add-on', 'resource', 'file', 'hosting', 'site settings'], enabled: true, order: 8,
      content: 'The client dashboard includes Domains and Performance areas, alongside site-specific information in My Sites. Domain records can show setup state and SSL information. Performance has saved site scans and availability details when those checks exist for a site. Purchased add-ons and site-management controls depend on the client’s site and project state; some controls unlock only after required handoff acceptance and payment closeout. Direct clients to the relevant site and dashboard area. Do not claim an add-on is purchased, a domain is connected, or a check has passed without verified account data.'
    },
    {
      id: 'live-chat', title: 'Live chat, human support, and history', category: 'Support',
      keywords: ['live chat', 'agent', 'human', 'guest', 'end chat', 'history', 'conversation', 'offline'], enabled: true, order: 9,
      content: 'Live Chat can answer general Sitemendr questions. A client can request a human agent; a public guest is asked for name, email, and phone at that handoff, not before general AI help. Account-specific requests may require signing in so the team can verify the account. Support may be online, away, or offline; when offline, the request can remain queued for the team. Clients can end a conversation; the history is saved and they can start a new chat. Closed chats can be reopened within seven days. Do not promise a response time.'
    },
    {
      id: 'privacy-and-escalation', title: 'Privacy, accuracy, and handoff', category: 'Support',
      keywords: ['private', 'password', 'security', 'agent', 'unknown', 'help', 'personal data'], enabled: true, order: 10,
      content: 'Use only approved Sitemendr guidance and verified account data. The assistant does not have permission to inspect a client account, invoice, build, or repair record unless a dedicated authenticated lookup is explicitly provided. If a question depends on private status, ask the client to sign in and open the relevant dashboard section, or offer a human agent. If guidance is missing or uncertain, say so and ask one focused follow-up or hand off. Never request passwords, reset links, payment card numbers, or verification codes.'
    }
  ]
};

const cleanText = (value, maxLength) => typeof value === 'string' ? value.trim().slice(0, maxLength) : '';

function normalizeSupportChatKnowledge(input) {
  const providedArticles = Array.isArray(input?.articles) ? input.articles : DEFAULT_SUPPORT_CHAT_KNOWLEDGE.articles;
  const storedById = new Map(providedArticles.filter(item => item && typeof item.id === 'string').map(item => [item.id, item]));
  const defaultIds = new Set(DEFAULT_SUPPORT_CHAT_KNOWLEDGE.articles.map(article => article.id));
  const source = [
    ...DEFAULT_SUPPORT_CHAT_KNOWLEDGE.articles.map((article, index) => ({ ...article, ...(storedById.get(article.id) || {}), order: storedById.has(article.id) ? storedById.get(article.id).order : index })),
    ...providedArticles.filter(article => article && typeof article.id === 'string' && !defaultIds.has(article.id))
  ];
  const seen = new Set();
  const articles = source.slice(0, 24).map((article, index) => {
    const id = cleanText(article?.id, 64).replace(/[^a-zA-Z0-9_-]/g, '');
    if (!id || seen.has(id)) return null;
    seen.add(id);
    return {
      id,
      title: cleanText(article?.title, 120) || 'Untitled guidance',
      category: cleanText(article?.category, 64) || 'General',
      keywords: Array.isArray(article?.keywords) ? article.keywords.slice(0, 30).map(word => cleanText(word, 48)).filter(Boolean) : [],
      enabled: article?.enabled !== false,
      order: Number.isInteger(article?.order) ? Math.max(0, Math.min(99, article.order)) : index,
      content: cleanText(article?.content, 6000)
    };
  }).filter(article => article && article.content);
  return { articles: articles.sort((a, b) => a.order - b.order) };
}

const STOP_WORDS = new Set(['about', 'after', 'again', 'also', 'and', 'are', 'can', 'could', 'does', 'for', 'from', 'have', 'help', 'how', 'into', 'its', 'just', 'like', 'need', 'our', 'please', 'that', 'the', 'their', 'them', 'there', 'this', 'what', 'when', 'where', 'with', 'would', 'you', 'your']);

function getRelevantSupportKnowledge(question, history, input) {
  const knowledge = normalizeSupportChatKnowledge(input);
  const query = `${question} ${(Array.isArray(history) ? history.slice(-4).map(item => item?.text || '').join(' ') : '')}`.toLowerCase();
  const terms = [...new Set(query.match(/[a-z0-9-]{3,}/g) || [])].filter(term => !STOP_WORDS.has(term));
  const ranked = knowledge.articles.filter(article => article.enabled).map(article => {
    const title = article.title.toLowerCase();
    const keywords = article.keywords.map(keyword => keyword.toLowerCase());
    const content = article.content.toLowerCase();
    const score = terms.reduce((total, term) => total + (keywords.some(keyword => keyword.includes(term) || term.includes(keyword)) ? 5 : title.includes(term) ? 3 : content.includes(term) ? 1 : 0), 0);
    return { article, score };
  }).filter(item => item.score > 0).sort((a, b) => b.score - a.score || a.article.order - b.article.order).slice(0, 4);
  return ranked.map(({ article }) => `[${article.category}] ${article.title}\n${article.content}`).join('\n\n');
}

module.exports = { DEFAULT_SUPPORT_CHAT_KNOWLEDGE, normalizeSupportChatKnowledge, getRelevantSupportKnowledge };
