import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getSupportChatAccountContext } = require('../services/supportChatAccountContext');
const prismaMock = {
  projectRequest: { findMany: vi.fn() },
  subscription: { findMany: vi.fn() },
  customDomain: { findMany: vi.fn() },
  siteAvailabilityCheck: { findMany: vi.fn() },
  performanceScan: { findMany: vi.fn() },
  billingInvoice: { findMany: vi.fn() },
  payment: { findMany: vi.fn() },
  billingRefund: { findMany: vi.fn() }
};

describe('Support chat account context', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    for (const model of Object.values(prismaMock)) model.findMany.mockResolvedValue([]);
  });

  it('does not query records when the chat owner differs from the signed-in user', async () => {
    const context = await getSupportChatAccountContext({
      userId: 'user-a', sessionUserId: 'user-b', message: 'What is my invoice status?', db: prismaMock
    });

    expect(context).toBe('');
    for (const model of Object.values(prismaMock)) expect(model.findMany).not.toHaveBeenCalled();
  });

  it('does not query account records for general questions', async () => {
    const context = await getSupportChatAccountContext({
      userId: 'user-a', sessionUserId: 'user-a', message: 'What services does Sitemendr offer?', db: prismaMock
    });

    expect(context).toBe('');
    for (const model of Object.values(prismaMock)) expect(model.findMany).not.toHaveBeenCalled();
  });

  it('scopes project and billing lookups to the verified user', async () => {
    prismaMock.projectRequest.findMany.mockResolvedValue([{
      title: 'Client build', serviceType: 'build', status: 'in_development', updatedAt: new Date('2026-12-01T00:00:00Z'),
      dueDate: null, quotedAmount: 900, totalAgreedAmount: 900, quoteCurrency: 'USD', buildMilestones: [], subscription: null
    }]);
    prismaMock.billingInvoice.findMany.mockResolvedValue([{ invoiceNumber: 'SMI-100', description: 'Build deposit', stage: 'deposit', serviceType: 'build', amountMinor: 9000, currency: 'USD', status: 'paid', issuedAt: new Date(), dueAt: null, paidAt: new Date() }]);
    prismaMock.payment.findMany.mockResolvedValue([]);
    prismaMock.billingRefund.findMany.mockResolvedValue([{ refundNumber: 'SMR-100', amountMinor: 1000, currency: 'USD', status: 'pending', processedAmountMinor: 0, processedAt: null, createdAt: new Date(), invoice: null }]);

    const context = await getSupportChatAccountContext({
      userId: 'user-a', sessionUserId: 'user-a', message: 'What is happening with my build and payment?', db: prismaMock
    });

    expect(prismaMock.projectRequest.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'user-a', serviceType: { in: ['build', 'performance'] } } }));
    expect(prismaMock.billingInvoice.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'user-a' } }));
    expect(prismaMock.billingRefund.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'user-a' } }));
    expect(context).toContain('Client build');
    expect(context).toContain('SMI-100');
    expect(context).toContain('SMR-100');
  });

  it('scopes domain, availability, and performance data through the user-owned site', async () => {
    const context = await getSupportChatAccountContext({
      userId: 'user-a', sessionUserId: 'user-a', message: 'Is my domain active and how is my website performance?', db: prismaMock
    });

    expect(prismaMock.customDomain.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'user-a' } }));
    expect(prismaMock.siteAvailabilityCheck.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { subscription: { userId: 'user-a' } } }));
    expect(prismaMock.performanceScan.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { subscription: { userId: 'user-a' } } }));
    expect(context).toBe('');
  });
});
