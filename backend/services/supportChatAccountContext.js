const { prisma } = require('../config/db');

const includesAny = (text, phrases) => phrases.some(phrase => text.includes(phrase));
const clean = value => typeof value === 'string' ? value.replace(/[\r\n\t]+/g, ' ').slice(0, 140) : '';
const dateOnly = value => value instanceof Date && Number.isFinite(value.getTime()) ? value.toISOString().slice(0, 10) : null;
const compactData = value => {
  if (value == null) return null;
  try { return JSON.stringify(value).slice(0, 1600); } catch { return null; }
};

const detectIntents = text => {
  const value = text.toLowerCase();
  return {
    projects: includesAny(value, ['build', 'project', 'my site', 'my website', 'milestone', 'progress', 'launch', 'handoff', 'staging', 'scope', 'proposal', 'quote', 'agreed cost', 'project cost']),
    repairs: includesAny(value, ['repair', 'broken', 'website issue', 'site issue', 'site problem', 'website problem', 'recovery']),
    billing: includesAny(value, ['invoice', 'payment', 'paid', 'refund', 'billing', 'receipt', 'renewal', 'subscription', 'balance']),
    sites: includesAny(value, ['domain', 'hosting', 'add-on', 'addon', 'site status', 'my site', 'my website', 'website status', 'ssl', 'dns']),
    performance: includesAny(value, ['performance', 'slow', 'speed', 'uptime', 'availability', 'lighthouse', 'pagespeed', 'page speed'])
  };
};

async function getSupportChatAccountContext({ userId, sessionUserId, message, history = [], db = prisma }) {
  if (!userId || !sessionUserId || userId !== sessionUserId) return '';
  const recentHistory = Array.isArray(history) ? history.slice(-4).map(item => item?.text || '').join(' ') : '';
  const intents = detectIntents(`${message} ${recentHistory}`);
  if (!intents.projects && !intents.repairs && !intents.billing && !intents.sites && !intents.performance) return '';

  const sections = [];
  const requestTypes = [];
  if (intents.projects) requestTypes.push('build', 'performance');
  if (intents.repairs) requestTypes.push('repair');
  if (requestTypes.length) {
    const requests = await db.projectRequest.findMany({
      where: { userId, serviceType: { in: requestTypes } },
      orderBy: { updatedAt: 'desc' },
      take: 8,
      select: {
        title: true, serviceType: true, status: true, updatedAt: true, dueDate: true,
        quotedAmount: true, totalAgreedAmount: true, quoteCurrency: true,
        buildMilestones: { orderBy: { order: 'asc' }, take: 8, select: { title: true, status: true, progress: true, dueDate: true } },
        subscription: { select: { siteName: true, customName: true, domain: true } }
      }
    });
    if (requests.length) {
      sections.push(`Client project and repair records (most recently updated first):\n${JSON.stringify(requests.map(request => ({
        title: clean(request.title), service: request.serviceType, status: request.status,
        lastUpdated: dateOnly(request.updatedAt), dueDate: dateOnly(request.dueDate),
        agreedAmount: request.totalAgreedAmount ?? request.quotedAmount ?? null,
        currency: request.quoteCurrency || null,
        site: clean(request.subscription?.customName || request.subscription?.siteName || request.subscription?.domain),
        milestones: request.buildMilestones.map(milestone => ({ title: clean(milestone.title), status: milestone.status, progress: milestone.progress, dueDate: dateOnly(milestone.dueDate) }))
      })))}`);
    }
  }

  if (intents.sites) {
    const sites = await db.subscription.findMany({
      where: { userId }, orderBy: { updatedAt: 'desc' }, take: 8,
      select: {
        customName: true, siteName: true, domain: true, status: true, suspended: true, updatedAt: true,
        milestones: { orderBy: { order: 'asc' }, take: 8, select: { title: true, status: true, progress: true } }
      }
    });
    if (sites.length) sections.push(`Client sites:\n${JSON.stringify(sites.map(site => ({
      name: clean(site.customName || site.siteName || site.domain || 'Website'), domain: clean(site.domain),
      status: site.suspended ? 'suspended' : site.status, lastUpdated: dateOnly(site.updatedAt),
      milestones: site.milestones.map(milestone => ({ title: clean(milestone.title), status: milestone.status, progress: milestone.progress }))
    })))}`);

    const domains = await db.customDomain.findMany({
      where: { userId }, orderBy: { updatedAt: 'desc' }, take: 8,
      select: { domain: true, setup: true, status: true, sslEnabled: true, sslExpiresAt: true, updatedAt: true, subscription: { select: { siteName: true, customName: true } } }
    });
    if (domains.length) sections.push(`Client custom domains:\n${JSON.stringify(domains.map(domain => ({
      domain: clean(domain.domain), setup: clean(domain.setup), status: domain.status, sslEnabled: domain.sslEnabled,
      sslExpiresAt: dateOnly(domain.sslExpiresAt), lastUpdated: dateOnly(domain.updatedAt),
      site: clean(domain.subscription?.customName || domain.subscription?.siteName)
    })))}`);

    const availability = await db.siteAvailabilityCheck.findMany({
      where: { subscription: { userId } }, orderBy: { checkedAt: 'desc' }, take: 8,
      select: { status: true, statusCode: true, responseTimeMs: true, error: true, checkedAt: true, subscription: { select: { siteName: true, customName: true, domain: true } } }
    });
    if (availability.length) sections.push(`Recent site availability checks:\n${JSON.stringify(availability.map(check => ({
      site: clean(check.subscription?.customName || check.subscription?.siteName || check.subscription?.domain),
      status: check.status, statusCode: check.statusCode, responseTimeMs: check.responseTimeMs,
      checkedAt: dateOnly(check.checkedAt), error: clean(check.error)
    })))}`);
  }

  if (intents.performance) {
    const scans = await db.performanceScan.findMany({
      where: { subscription: { userId } }, orderBy: { scannedAt: 'desc' }, take: 6,
      select: { provider: true, url: true, strategy: true, score: true, recommendations: true, issues: true, scannedAt: true, subscription: { select: { siteName: true, customName: true, domain: true } } }
    });
    if (scans.length) sections.push(`Recent performance scans:\n${JSON.stringify(scans.map(scan => ({
      site: clean(scan.subscription?.customName || scan.subscription?.siteName || scan.subscription?.domain),
      url: clean(scan.url), provider: scan.provider, strategy: scan.strategy, score: scan.score,
      scannedAt: dateOnly(scan.scannedAt), recommendations: compactData(scan.recommendations), issues: compactData(scan.issues)
    })))}`);
  }

  if (intents.billing) {
    const invoices = await db.billingInvoice.findMany({
      where: { userId }, orderBy: { issuedAt: 'desc' }, take: 8,
      select: { invoiceNumber: true, description: true, stage: true, serviceType: true, amountMinor: true, currency: true, status: true, issuedAt: true, dueAt: true, paidAt: true }
    });
    const payments = await db.payment.findMany({
      where: { userId }, orderBy: { createdAt: 'desc' }, take: 8,
      select: { amount: true, currency: true, status: true, serviceType: true, description: true, createdAt: true, invoice: { select: { invoiceNumber: true } } }
    });
    const refunds = await db.billingRefund.findMany({
      where: { userId }, orderBy: { createdAt: 'desc' }, take: 8,
      select: { refundNumber: true, amountMinor: true, currency: true, status: true, processedAmountMinor: true, processedAt: true, createdAt: true, invoice: { select: { invoiceNumber: true } } }
    });
    if (invoices.length || payments.length || refunds.length) sections.push(`Client billing records:\n${JSON.stringify({
      invoices: invoices.map(invoice => ({ number: invoice.invoiceNumber, description: clean(invoice.description), stage: invoice.stage, service: invoice.serviceType, amount: `${invoice.currency} ${(invoice.amountMinor / 100).toFixed(2)}`, status: invoice.status, issued: dateOnly(invoice.issuedAt), due: dateOnly(invoice.dueAt), paid: dateOnly(invoice.paidAt) })),
      payments: payments.map(payment => ({ description: clean(payment.description), service: payment.serviceType, amount: `${payment.currency} ${Number(payment.amount).toFixed(2)}`, status: payment.status, date: dateOnly(payment.createdAt), invoice: payment.invoice?.invoiceNumber || null })),
      refunds: refunds.map(refund => ({ number: refund.refundNumber, amount: `${refund.currency} ${(refund.amountMinor / 100).toFixed(2)}`, status: refund.status, processedAmount: `${refund.currency} ${(refund.processedAmountMinor / 100).toFixed(2)}`, processedAt: dateOnly(refund.processedAt), createdAt: dateOnly(refund.createdAt), invoice: refund.invoice?.invoiceNumber || null }))
    })}`);
  }

  return sections.join('\n\n');
}

module.exports = { getSupportChatAccountContext };
