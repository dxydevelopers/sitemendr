const DEFAULT_SUPPORT_CHAT_PROMPTS = {
  prompts: [
    { id: 'general', label: 'How can I get started with Sitemendr?', enabled: true, order: 0, destination: 'assistant', followUps: [] },
    { id: 'account', label: 'I need help signing in to my account.', enabled: true, order: 1, destination: 'assistant', followUps: [] },
    { id: 'billing', label: 'I have a question about an invoice or payment.', enabled: true, order: 2, destination: 'assistant', followUps: [] },
    { id: 'build', label: 'How can I check on my website build?', enabled: true, order: 3, destination: 'assistant', followUps: [] },
    { id: 'repair', label: 'I have a problem with my website.', enabled: true, order: 4, destination: 'assistant', followUps: [] }
  ]
};

const cleanLabel = (value, fallback) => typeof value === 'string' && value.trim() ? value.trim().slice(0, 64) : fallback;

function normalizeSupportChatPrompts(input) {
  const storedPrompts = Array.isArray(input?.prompts) ? input.prompts : [];
  const existingById = new Map(storedPrompts.filter(item => item && typeof item.id === 'string').map(item => [item.id, item]));
  const previousDefaultLabels = {
    general: 'General question',
    account: 'Account or sign-in',
    billing: 'Billing or payments',
    build: 'My build',
    repair: 'Website issue'
  };
  const normalized = DEFAULT_SUPPORT_CHAT_PROMPTS.prompts.map((defaults, index) => {
    const item = existingById.get(defaults.id) || {};
    const label = item.label === previousDefaultLabels[defaults.id] ? defaults.label : cleanLabel(item.label, defaults.label);
    return {
      ...defaults,
      label,
      enabled: typeof item.enabled === 'boolean' ? item.enabled : true,
      order: Number.isInteger(item.order) ? Math.max(0, Math.min(99, item.order)) : index,
      destination: 'assistant',
      followUps: []
    };
  });

  for (const item of storedPrompts) {
    if (!item || typeof item.id !== 'string' || !item.id.startsWith('custom-') || normalized.some(prompt => prompt.id === item.id)) continue;
    normalized.push({
      id: item.id.slice(0, 48),
      label: cleanLabel(item.label, 'New prompt'),
      enabled: item.enabled !== false,
      order: Number.isInteger(item.order) ? Math.max(0, Math.min(99, item.order)) : normalized.length,
      destination: 'assistant',
      followUps: []
    });
  }

  return { prompts: normalized.sort((a, b) => a.order - b.order).map((item, order) => ({ ...item, order, followUps: item.followUps.sort((a, b) => a.order - b.order).map((choice, choiceOrder) => ({ ...choice, order: choiceOrder })) })) };
}

module.exports = { DEFAULT_SUPPORT_CHAT_PROMPTS, normalizeSupportChatPrompts };
