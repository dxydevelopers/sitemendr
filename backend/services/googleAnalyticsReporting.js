const crypto = require('crypto');
const axios = require('axios');

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REPORT_URL = 'https://analyticsdata.googleapis.com/v1beta';
const TOKEN_SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';
const tokenState = { value: null, expiresAt: 0 };
const reportCache = new Map();
const REPORT_CACHE_MS = 5 * 60 * 1000;

const PERIOD_DAYS = { '7d': 7, '30d': 30, '90d': 90, '1y': 365 };

const base64url = value => Buffer.from(value).toString('base64url');

const getDateRanges = (period) => {
  const days = PERIOD_DAYS[period] || PERIOD_DAYS['30d'];
  const yesterday = new Date();
  yesterday.setUTCHours(0, 0, 0, 0);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const currentEnd = new Date(yesterday);
  const currentStart = new Date(currentEnd);
  currentStart.setUTCDate(currentStart.getUTCDate() - days + 1);
  const previousEnd = new Date(currentStart);
  previousEnd.setUTCDate(previousEnd.getUTCDate() - 1);
  const previousStart = new Date(previousEnd);
  previousStart.setUTCDate(previousStart.getUTCDate() - days + 1);
  const toDate = date => date.toISOString().slice(0, 10);
  return {
    days,
    current: { startDate: toDate(currentStart), endDate: toDate(currentEnd) },
    previous: { startDate: toDate(previousStart), endDate: toDate(previousEnd) },
  };
};

const getConfiguration = () => {
  const propertyId = String(process.env.GA4_PROPERTY_ID || '').trim();
  const clientEmail = String(process.env.GA4_SERVICE_ACCOUNT_EMAIL || '').trim();
  const privateKey = String(process.env.GA4_SERVICE_ACCOUNT_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();
  if (!/^\d+$/.test(propertyId) || !clientEmail || !privateKey.includes('BEGIN PRIVATE KEY')) return null;
  return { propertyId, clientEmail, privateKey };
};

const createAssertion = ({ clientEmail, privateKey }) => {
  const issuedAt = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64url(JSON.stringify({
    iss: clientEmail,
    scope: TOKEN_SCOPE,
    aud: TOKEN_URL,
    iat: issuedAt,
    exp: issuedAt + 3600,
  }));
  const content = `${header}.${payload}`;
  const signature = crypto.sign('RSA-SHA256', Buffer.from(content), privateKey).toString('base64url');
  return `${content}.${signature}`;
};

const getAccessToken = async config => {
  if (tokenState.value && tokenState.expiresAt > Date.now() + 60_000) return tokenState.value;
  const assertion = createAssertion(config);
  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion,
  });
  const response = await axios.post(TOKEN_URL, body.toString(), {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    timeout: 12_000,
  });
  tokenState.value = response.data.access_token;
  tokenState.expiresAt = Date.now() + (Number(response.data.expires_in) || 3600) * 1000;
  return tokenState.value;
};

const publicWebsiteFilter = () => {
  const mainDomain = String(process.env.MAIN_DOMAIN || 'sitemendr.com').trim().toLowerCase();
  const hostnames = [...new Set([mainDomain, `www.${mainDomain}`])];
  const hostFilter = {
    orGroup: {
      expressions: hostnames.map(value => ({ filter: {
        fieldName: 'hostName',
        stringFilter: { matchType: 'EXACT', value, caseSensitive: false },
      } })),
    },
  };
  const excludedPaths = ['/admin', '/dashboard', '/client', '/login', '/register', '/auth', '/api'];
  const internalPathFilter = {
    notExpression: {
      orGroup: {
        expressions: excludedPaths.map(value => ({ filter: {
          fieldName: 'pagePath',
          stringFilter: { matchType: 'BEGINS_WITH', value, caseSensitive: false },
        } })),
      },
    },
  };
  return { andGroup: { expressions: [hostFilter, internalPathFilter] } };
};

const runReport = async (config, token, { dateRange, dimensions = [], metrics, limit = 10, orderBys = [] }) => {
  const response = await axios.post(
    `${REPORT_URL}/properties/${config.propertyId}:runReport`,
    {
      dateRanges: [dateRange],
      ...(dimensions.length ? { dimensions: dimensions.map(name => ({ name })) } : {}),
      metrics: metrics.map(name => ({ name })),
      dimensionFilter: publicWebsiteFilter(),
      limit,
      ...(orderBys.length ? { orderBys } : {}),
    },
    { headers: { Authorization: `Bearer ${token}` }, timeout: 15_000 },
  );
  const dimensionNames = (response.data.dimensionHeaders || []).map(header => header.name);
  const metricNames = (response.data.metricHeaders || []).map(header => header.name);
  return (response.data.rows || []).map(row => {
    const values = {};
    dimensionNames.forEach((name, index) => { values[name] = row.dimensionValues?.[index]?.value || ''; });
    metricNames.forEach((name, index) => { values[name] = Number(row.metricValues?.[index]?.value || 0); });
    return values;
  });
};

const summarize = rows => ({
  activeUsers: rows[0]?.activeUsers || 0,
  newUsers: rows[0]?.newUsers || 0,
  sessions: rows[0]?.sessions || 0,
  pageViews: rows[0]?.screenPageViews || 0,
  engagementRate: rows[0]?.engagementRate || 0,
  averageSessionDuration: rows[0]?.averageSessionDuration || 0,
  keyEvents: rows[0]?.keyEvents || 0,
});

const formatGoogleError = error => {
  const status = error?.response?.status;
  if (status === 401 || status === 403) return 'Google Analytics access is not authorized. Confirm the service account has Viewer access to the GA4 property and that the Google Analytics Data API is enabled.';
  if (status === 404) return 'The GA4 property was not found. Check GA4_PROPERTY_ID.';
  if (status === 429) return 'Google Analytics reporting is temporarily rate limited. Try again shortly.';
  return 'Google Analytics could not return the traffic report. Check the GA4 property and reporting configuration.';
};

const getWebsiteTrafficReport = async period => {
  const config = getConfiguration();
  if (!config) return { configured: false, source: 'Google Analytics 4' };

  const safePeriod = PERIOD_DAYS[period] ? period : '30d';
  const cacheKey = `${config.propertyId}:${safePeriod}`;
  const cached = reportCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  try {
    const ranges = getDateRanges(safePeriod);
    const token = await getAccessToken(config);
    const summaryMetrics = ['activeUsers', 'newUsers', 'sessions', 'screenPageViews', 'engagementRate', 'averageSessionDuration', 'keyEvents'];
    const [summaryRows, previousRows, trendRows, channelRows, pageRows, deviceRows, countryRows, eventRows] = await Promise.all([
      runReport(config, token, { dateRange: ranges.current, metrics: summaryMetrics }),
      runReport(config, token, { dateRange: ranges.previous, metrics: summaryMetrics }),
      runReport(config, token, { dateRange: ranges.current, dimensions: ['date'], metrics: ['sessions', 'activeUsers', 'screenPageViews'], limit: 400, orderBys: [{ dimension: { dimensionName: 'date' } }] }),
      runReport(config, token, { dateRange: ranges.current, dimensions: ['sessionDefaultChannelGroup', 'sessionSourceMedium'], metrics: ['sessions', 'activeUsers', 'screenPageViews'], limit: 12, orderBys: [{ metric: { metricName: 'sessions' }, desc: true }] }),
      runReport(config, token, { dateRange: ranges.current, dimensions: ['pagePath', 'pageTitle'], metrics: ['screenPageViews', 'activeUsers'], limit: 10, orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }] }),
      runReport(config, token, { dateRange: ranges.current, dimensions: ['deviceCategory'], metrics: ['sessions', 'activeUsers'], limit: 8, orderBys: [{ metric: { metricName: 'sessions' }, desc: true }] }),
      runReport(config, token, { dateRange: ranges.current, dimensions: ['country'], metrics: ['sessions', 'activeUsers'], limit: 8, orderBys: [{ metric: { metricName: 'sessions' }, desc: true }] }),
      runReport(config, token, { dateRange: ranges.current, dimensions: ['eventName'], metrics: ['eventCount', 'activeUsers'], limit: 12, orderBys: [{ metric: { metricName: 'eventCount' }, desc: true }] }),
    ]);

    const value = {
      configured: true,
      source: 'Google Analytics 4',
      period: safePeriod,
      dateRange: ranges.current,
      previousDateRange: ranges.previous,
      summary: summarize(summaryRows),
      previousSummary: summarize(previousRows),
      trends: trendRows.map(row => ({
        date: `${row.date.slice(0, 4)}-${row.date.slice(4, 6)}-${row.date.slice(6, 8)}`,
        sessions: row.sessions,
        activeUsers: row.activeUsers,
        pageViews: row.screenPageViews,
      })),
      channels: channelRows.map(row => ({ channel: row.sessionDefaultChannelGroup, sourceMedium: row.sessionSourceMedium, sessions: row.sessions, activeUsers: row.activeUsers, pageViews: row.screenPageViews })),
      pages: pageRows.map(row => ({ path: row.pagePath, title: row.pageTitle, pageViews: row.screenPageViews, activeUsers: row.activeUsers })),
      devices: deviceRows.map(row => ({ device: row.deviceCategory, sessions: row.sessions, activeUsers: row.activeUsers })),
      countries: countryRows.map(row => ({ country: row.country, sessions: row.sessions, activeUsers: row.activeUsers })),
      events: eventRows.map(row => ({ eventName: row.eventName, count: row.eventCount, activeUsers: row.activeUsers })),
      updatedAt: new Date().toISOString(),
    };
    reportCache.set(cacheKey, { value, expiresAt: Date.now() + REPORT_CACHE_MS });
    return value;
  } catch (error) {
    error.publicMessage = formatGoogleError(error);
    throw error;
  }
};

module.exports = { getWebsiteTrafficReport };
