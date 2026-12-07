// API client for communicating with the backend
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  banned: boolean;
  isEmailVerified?: boolean;
  phoneVerified?: boolean;
  phone?: string;
  country?: string;
  defaultCurrency?: string;
  accountType?: string;
  billingRegion?: string;
  entityName?: string;
  entityContactEmail?: string;
  entityPhone?: string;
  pendingEmail?: string;
  billingAddressLine1?: string;
  billingAddressLine2?: string;
  billingCity?: string;
  billingPostalCode?: string;
  billingCountry?: string;
  lastLogin?: string;
  createdAt?: string;
}

export type OAuthProvider = 'google' | 'github' | 'apple';
export type OAuthProviderStatus = Partial<Record<OAuthProvider, { available: boolean; callbackUrl: string }>>;

export interface RepairRequestRecord {
  id: string; title: string; status: string; priority?: string; summary?: string; createdAt: string; updatedAt?: string;
  subscriptionId?: string | null; repairContext?: Record<string, any> | null;
  subscription?: { siteName?: string | null; customName?: string | null; domain?: string | null } | null;
  quoteVersions?: Array<{ id: string; version: number; status: string; snapshot?: Record<string, any> }>;
  conversationMessages?: Array<{ id: string; senderRole: string; message: string; createdAt: string; eventData?: Record<string, any> }>;
  billingInvoices?: Array<{ id: string; stage: string; description: string; amountMinor: number; currency: string; status: string }>;
  user?: { name?: string; email?: string };
}

export interface NotificationRule {
  id: string;
  slug: string;
  name: string;
  category: string;
  trigger: string;
  recipientType: 'user' | 'admin' | 'all_admins' | 'specific_email';
  recipientOverride?: string | null;
  senderName?: string | null;
  senderEmail?: string | null;
  replyTo?: string | null;
  subject: string;
  htmlTemplate: string;
  availableVariables: string[];
  channels: string[];
  status: 'active' | 'paused' | 'removed';
  sourceFile?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AssessmentResultsData {
  recommendedPackage: string;
  confidence: number;
  recommendedFeatures: string[];
  pricing: {
    package: string;
    basePrice: number;
    estimatedTotal: number;
    currency: string;
    breakdown: {
      basePackage: number;
      features: Record<string, number>;
      total: number;
    };
  };
  timeline: string;
  aiInsights: string;
  predictions: {
    trafficIncrease: string;
    conversionImprovement: string;
    roiTimeline: string;
    maintenanceNeeds: string;
  };
  riskAssessment: string[];
  competitorAnalysis: string;
  marketTrends: string[];
  nextSteps: string[];
}

export interface Subscription {
  id: string;
  status: string;
  planType: string;
  tier: string;
  expiresAt: string;
  lastPaymentDate?: string;
  siteName?: string;
  customName?: string;
  reviewRequested?: boolean;
  reviewNotes?: string;
  revisionCount?: number;
  isCurrent?: boolean;
  createdAt?: string;
  paymentStatus?: {
    active: boolean;
    daysOverdue: number;
    isExpired: boolean;
    nextBillingDate: string;
    amountDue: number;
  };
}

export interface AddonFulfillmentPurchase {
  siteId: string;
  siteName: string;
  domain?: string | null;
  user: { name: string; email: string };
  addon: { id: string; name: string; price: number };
  paymentId?: string | null;
  purchasedAt?: string | null;
  status: 'pending' | 'in_progress' | 'fulfilled' | 'active';
  adminNote?: string;
  statusUpdatedAt?: string | null;
}

export interface Milestone {
  id: string;
  title: string;
  description: string;
  status: string;
  order: number;
}

// Client Dashboard Types
export interface ClientProject {
  id: string;
  name: string;
  status: string;
  progress: number;
  planType: string;
  siteUrl?: string;
  domain?: string;
  reviewRequested?: boolean;
  reviewNotes?: string;
  revisionCount?: number;
  isCurrent?: boolean;
  purchasedAddons?: string | unknown[];
  suspended?: boolean;
}

export interface ClientStats {
  totalProjects: number;
  activeProjects: number;
  totalRevenue: number;
  recentActivity: number;
}

export interface ClientActivity {
  id: string;
  type: string;
  description: string;
  timestamp: string;
}

export interface BillingItem {
  id: string;
  amount: number;
  status: string;
  date: string;
  description: string;
}

export interface MessageItem {
  id: string;
  from: string;
  subject: string;
  preview: string;
  timestamp: string;
  read: boolean;
}

export interface ResourceItem {
  id: string;
  title: string;
  type: string;
  url?: string | null;
  description?: string;
  content?: string | null;
}

export interface CustomDomain {
  id: string;
  domain: string;
  status: string;
  sslEnabled: boolean;
}

export interface UserData {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface AnalysisResult {
  id: string;
  status: string;
  result?: unknown;
}

export interface SupportChatAttachment { id: string; name: string; mimeType: string; size: number; url?: string }

class ApiClient {
  private baseURL: string;
  private cache: Record<string, { data: unknown; timestamp: number }> = {};
  private pendingRequests: Map<string, Promise<unknown>> = new Map();

  constructor(baseURL: string) {
    // Clean up baseURL: remove trailing slash
    let cleanedBaseURL = baseURL.replace(/\/$/, '');
    
    // If it ends with /api, remove it because our request method adds it
    if (cleanedBaseURL.endsWith('/api')) {
      cleanedBaseURL = cleanedBaseURL.substring(0, cleanedBaseURL.length - 4);
    }
    
    this.baseURL = cleanedBaseURL;
  }

  private async request<T = unknown>(endpoint: string, options: RequestInit = {}): Promise<T> {
    // Ensure the endpoint starts with /api if it doesn't already
    let normalizedEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    
    if (!normalizedEndpoint.startsWith('/api/') && normalizedEndpoint !== '/api') {
      normalizedEndpoint = `/api${normalizedEndpoint}`;
    }

    const url = `${this.baseURL}${normalizedEndpoint}`;
    
    // Simple 30-second cache for GET requests to profile and stats to prevent rate limiting
    const cacheKey = `${options.method || 'GET'}:${endpoint}`;
    const now = Date.now();
    const CACHE_TTL = 30000; // 30 seconds
    const isGetRequest = !options.method || options.method === 'GET';
    const shouldCacheGet = isGetRequest && (
      endpoint === '/auth/profile'
      || endpoint === '/admin/dashboard/stats'
      || endpoint === '/client/stats'
      || endpoint.startsWith('/client/stats?')
    );

    if (shouldCacheGet) {
      if (this.cache[cacheKey] && (now - this.cache[cacheKey].timestamp < CACHE_TTL)) {
        return this.cache[cacheKey].data as T;
      }
    }
    // Coalesce overlapping GETs, but never serve cached support conversations.
    if (isGetRequest && this.pendingRequests.has(cacheKey)) {
      return this.pendingRequests.get(cacheKey) as Promise<T>;
    }

    const performRequest = async (): Promise<T> => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      
      // Merge any custom headers from options
      if (options.headers) {
        Object.assign(headers, options.headers);
      }

      // Add authorization header if we have a session token or auth token
      if (typeof window !== 'undefined') {
        const authToken = localStorage.getItem('sitemendr_auth_token') || localStorage.getItem('token');
        const sessionToken = localStorage.getItem('assessment_session_token');
        
        // Prioritize sessionToken for assessment-related endpoints
        const isAssessmentEndpoint = endpoint.startsWith('/assessment/') || endpoint.startsWith('/api/assessment/');
        
        const isDashboardBuildStart = endpoint.includes('/assessment/start') && typeof options.body === 'string' && options.body.includes('dashboard_build');

        if (isAssessmentEndpoint && sessionToken && !endpoint.includes('/details') && !isDashboardBuildStart) {
          headers.Authorization = `Bearer ${sessionToken}`;
        } else if (authToken) {
          headers.Authorization = `Bearer ${authToken}`;
        } else if (sessionToken) {
          headers.Authorization = `Bearer ${sessionToken}`;
        }
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30000); // 30 second timeout (increased for slow database)

      const config: RequestInit = {
        ...options,
        headers,
        signal: controller.signal,
      };

      const isProfileCheck = endpoint === '/auth/profile' || endpoint.includes('/auth/profile');

      try {
        const response = await fetch(url, config);
        clearTimeout(timeoutId);
        
        // Handle network errors
        if (!response.ok || response.status >= 400) {
          let errorData;
          try {
            errorData = await response.json();
          } catch {
            errorData = { message: `HTTP ${response.status}: ${response.statusText}` };
          }
          
          // Clear invalid tokens on 401 Unauthorized
          if (response.status === 401 && typeof window !== 'undefined') {
            // Clear tokens on any 401 to prevent infinite loops of failed requests
            if (!isProfileCheck) {
              console.warn('Invalid or expired token, clearing from localStorage');
            }
            
            localStorage.removeItem('sitemendr_auth_token');
            localStorage.removeItem('assessment_session_token');
            localStorage.removeItem('user');
            localStorage.removeItem('sitemendr_admin_user');
            localStorage.removeItem('sitemendr_client_user');
            window.dispatchEvent(new Event('sitemendr:auth-changed'));
          }
          
          // Instead of throwing, return error response so UI can handle it gracefully
          return {
            success: false,
            message: errorData.message || `Request failed: ${response.status}`,
            status: response.status
          } as T;
        }

        const responseText = await response.text();
        const data = responseText ? JSON.parse(responseText) : { success: true };
        
        // Save to cache if it's a candidate for caching
        if (shouldCacheGet) {
          this.cache[cacheKey] = { data, timestamp: Date.now() };
        }
        
        return data;
      } catch (error) {
        if (error instanceof TypeError && error.message === 'Failed to fetch') {
          return {
            success: false,
            message: 'Unable to connect to the server. Please check your internet connection and ensure the backend server is running.',
            status: 0
          } as T;
        }
        
        // Handle abort errors (timeouts)
        if ((error as Error).name === 'AbortError') {
          return {
            success: false,
            message: 'Request timed out. The server is taking too long to respond.',
            status: 408
          } as T;
        }
        
        // Don't log 401 for profile check as it's expected when not logged in
        if ((error as { status?: number }).status !== 401 || !isProfileCheck) {
          console.error('API request error:', error);
        }
        // Return error response instead of throwing to allow graceful handling
        return {
          success: false,
          message: error instanceof Error ? error.message : 'Request failed',
          status: (error as { status?: number }).status || 500
        } as T;
      } finally {
        // Clean up pending requests
        if (!options.method || options.method === 'GET') {
          this.pendingRequests.delete(cacheKey);
        }
      }
    };

    if (!options.method || options.method === 'GET') {
      const requestPromise = performRequest();
      this.pendingRequests.set(cacheKey, requestPromise);
      return requestPromise;
    }

    return performRequest();
  }

  // Generic HTTP methods
  async get(endpoint: string, options: RequestInit = {}) {
    return this.request(endpoint, { ...options, method: 'GET' });
  }

  async post<T = unknown>(endpoint: string, body: unknown, options: RequestInit = {}) {
    return this.request<T>(endpoint, {
      ...options,
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  async put<T = unknown>(endpoint: string, body: unknown, options: RequestInit = {}) {
    return this.request<T>(endpoint, {
      ...options,
      method: 'PUT',
      body: JSON.stringify(body),
    });
  }

  async delete<T = unknown>(endpoint: string, options: RequestInit = {}) {
    return this.request<T>(endpoint, { ...options, method: 'DELETE' });
  }

  // Auth API methods
  async login(credentials: Record<string, unknown>) {
    this.cache = {}; // Clear cache on login
    const data = await this.request<{ success: boolean; token?: string; user?: User; message?: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    });
    if (data.token) {
      if (typeof window !== 'undefined') {
        localStorage.setItem('sitemendr_auth_token', data.token);
        if (data.user?.role === 'admin') {
          localStorage.setItem('sitemendr_admin_user', JSON.stringify(data.user));
          localStorage.removeItem('sitemendr_client_user');
          localStorage.removeItem('user');
        } else if (data.user) {
          localStorage.setItem('sitemendr_client_user', JSON.stringify(data.user));
          localStorage.setItem('user', JSON.stringify(data.user));
          localStorage.removeItem('sitemendr_admin_user');
        }
        window.dispatchEvent(new Event('sitemendr:auth-changed'));
      }
    }
    return data;
  }

  async getOAuthProviders() {
    return this.request<{ success: boolean; providers: OAuthProviderStatus }>('/auth/oauth/providers');
  }

  beginOAuth(provider: OAuthProvider, flow: 'login' | 'register' = 'login') {
    if (typeof window === 'undefined') return;
    const nonceBytes = new Uint8Array(32);
    window.crypto.getRandomValues(nonceBytes);
    const browserNonce = btoa(String.fromCharCode(...nonceBytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    this.cache = {};
    localStorage.removeItem('sitemendr_auth_token');
    localStorage.removeItem('sitemendr_admin_user');
    localStorage.removeItem('sitemendr_client_user');
    localStorage.removeItem('user');
    sessionStorage.setItem('sitemendr_oauth_browser_nonce', browserNonce);
    window.location.assign(`${this.baseURL}/api/auth/oauth/${provider}?flow=${flow}&browser_nonce=${browserNonce}`);
  }

  async logout() {
    this.cache = {}; // Clear cache on logout
    if (typeof window !== 'undefined') {
      localStorage.removeItem('sitemendr_auth_token');
      localStorage.removeItem('assessment_session_token');
      localStorage.removeItem('user');
      localStorage.removeItem('sitemendr_admin_user');
      localStorage.removeItem('sitemendr_client_user');
      window.dispatchEvent(new Event('sitemendr:auth-changed'));
    }
  }

  async getProfile() {
    this.cache = {};
    if (typeof window !== 'undefined') {
      const authToken = localStorage.getItem('sitemendr_auth_token');
      if (!authToken) {
        return { success: false, message: 'No authentication token found', user: {} as User };
      }
    }
    return this.request<{ success: boolean; user: User }>('/auth/profile');
  }

  async register(userData: Record<string, unknown>) {
    return this.request<{ success: boolean; message: string; verificationEmailSent?: boolean; user?: User }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(userData),
    });
  }

  async forgotPassword(email: string) {
    return this.request<{ success: boolean; message: string }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  async resetPassword(resetData: Record<string, unknown>) {
    return this.request<{ success: boolean; message: string }>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(resetData),
    });
  }

  async updateProfile(profileData: Record<string, unknown>) {
    this.cache = {}; // Clear cache on update
    return this.request<{ success: boolean; user?: User; message?: string }>('/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(profileData),
    });
  }

  async changePassword(passwordData: Record<string, unknown>) {
    return this.request<{ success: boolean; message?: string }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(passwordData),
    });
  }

  async requestEmailChange(email: string, password: string) {
    this.cache = {};
    return this.request<{ success: boolean; message: string; pendingEmail?: string }>('/auth/request-email-change', {
      method: 'POST', body: JSON.stringify({ email, password }),
    });
  }

  async cancelEmailChange() {
    this.cache = {};
    return this.request<{ success: boolean; message: string }>('/auth/cancel-email-change', { method: 'POST' });
  }

  async getVerificationMethods() {
    return this.request<{ success: boolean; email: boolean; sms: boolean; whatsapp: boolean }>('/auth/verification-methods');
  }

  async sendPhoneVerificationCode(phone: string, channel: 'sms' | 'whatsapp') {
    return this.request<{ success: boolean; message: string; whatsappLink?: string; whatsappWebLink?: string }>('/auth/send-phone-otp', {
      method: 'POST', body: JSON.stringify({ phone, channel }),
    });
  }

  async getPhoneVerificationStatus() {
    return this.request<{ success: boolean; verified: boolean; phone?: string | null; pending: boolean; pendingPhone?: string | null; expiresAt?: string | null }>('/auth/phone-verification-status');
  }

  async savePendingPhoneChange(phone: string) {
    this.cache = {};
    return this.request<{ success: boolean; message: string; pendingPhone?: string }>('/auth/save-pending-phone-change', {
      method: 'POST', body: JSON.stringify({ phone }),
    });
  }

  async cancelPhoneVerification() {
    return this.request<{ success: boolean; message: string }>('/auth/cancel-phone-verification', { method: 'POST' });
  }

  async verifyPhoneCode(otp: string) {
    this.cache = {};
    return this.request<{ success: boolean; message: string; phone?: string; phoneVerified?: boolean }>('/auth/verify-phone-otp', {
      method: 'POST', body: JSON.stringify({ otp }),
    });
  }

  async confirmEmailChange(token: string) {
    return this.request<{ success: boolean; message: string; email?: string }>('/auth/confirm-email-change', {
      method: 'POST', body: JSON.stringify({ token }),
    });
  }

  async verifyEmail(token: string) {
    return this.request<{ success: boolean; message: string; token?: string; user?: User }>(`/auth/verify-email/${token}`);
  }

  async checkUserExistence(email: string) {
    return this.request<{ success: boolean; exists: boolean; message?: string }>('/auth/check-user', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  async resendVerification(email: string) {
    return this.request<{ success: boolean; message: string }>('/auth/resend-verification', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  // Subscription API methods
  async getMySubscription() {
    return this.request<{ success: boolean; data: Subscription }>('/subscriptions/my-subscription');
  }

  // Payment API methods
  async initializePayment(paymentData: Record<string, unknown>) {
    return this.request<{ success: boolean; data?: { publicKey?: string; payment?: { reference?: string; amount?: number; currency?: string }; paystack?: { authorization_url: string; access_code?: string; reference?: string } }; message?: string }>('/payments/initialize', {
      method: 'POST',
      body: JSON.stringify(paymentData),
    });
  }

  async getClientRepairRequests() {
    return this.request<{ success: boolean; data: RepairRequestRecord[]; message?: string }>('/client/repair/requests');
  }

  async createRepairRequest(data: Record<string, unknown>) {
    return this.request<{ success: boolean; data?: RepairRequestRecord; message?: string }>('/client/repair/requests', { method: 'POST', body: JSON.stringify(data) });
  }

  async respondToRepairProposal(requestId: string, action: 'accept' | 'decline', termsAccepted = false) {
    return this.request<{ success: boolean; data?: { status: string }; message?: string }>(`/client/repair/requests/${requestId}/proposal-response`, { method: 'POST', body: JSON.stringify({ action, termsAccepted }) });
  }

  async respondToRepairReview(requestId: string, action: 'accept' | 'changes' | 'extend', message = '') {
    return this.request<{ success: boolean; data?: { status: string }; message?: string }>(`/client/repair/requests/${requestId}/review-response`, { method: 'POST', body: JSON.stringify({ action, message }) });
  }

  async requestRepairCancellation(requestId: string, message: string) {
    return this.request<{ success: boolean; data?: unknown; message?: string }>(`/client/repair/requests/${requestId}/cancellation`, { method: 'POST', body: JSON.stringify({ message }) });
  }

  async verifyPayment(reference: string) {
    return this.request<{ success: boolean; data: { payment: { reference?: string; status?: string }; paystack?: Record<string, unknown>; addonProvisioned?: boolean }; message?: string }>(`/payments/verify/${reference}`);
  }

  // Assessment API methods
  async startAssessment(source = 'homepage', referrer = '') {
    return this.request<{ success: boolean; assessmentId: string; sessionToken: string }>('/assessment/start', {
      method: 'POST',
      body: JSON.stringify({ source, referrer }),
    });
  }

  async saveAssessmentResponses(assessmentId: string, step: number, responses: Record<string, unknown>) {
    return this.request<{ success: boolean }>(`/assessment/${assessmentId}/responses`, {
      method: 'POST',
      body: JSON.stringify({ step, responses }),
    });
  }

  async processAssessment(assessmentId: string, finalResponses: Record<string, unknown>) {
    return this.request<{ success: boolean; results: AssessmentResultsData; assessmentId: string; token?: string; user?: User; projectCreated?: boolean }>(`/assessment/${assessmentId}/process`, {
      method: 'POST',
      body: JSON.stringify({ finalResponses }),
    });
  }

  async getAssessmentResults(assessmentId: string) {
    return this.request<{ success: boolean; results: AssessmentResultsData }>(`/assessment/${assessmentId}/results`);
  }

  async getAssessmentDetails(assessmentId: string) {
    return this.request<{ success: boolean; data: unknown }>(`/assessment/${assessmentId}/details`);
  }

  async convertToLead(assessmentId: string, leadData: Record<string, unknown>) {
    return this.request(`/assessment/${assessmentId}/lead`, {
      method: 'POST',
      body: JSON.stringify(leadData),
    });
  }

  // Client Dashboard API methods
  async getClientStats(subscriptionId?: string) {
    const query = subscriptionId ? `?subscriptionId=${subscriptionId}` : '';
    return this.request(`/client/stats${query}`);
  }

  async getSiteVitals(subscriptionId: string) {
    return this.request<{
      success: boolean;
      vitals: Record<string, unknown> | null;
      aiInsights?: Record<string, unknown>;
      strategy?: 'mobile' | 'desktop' | null;
      timestamp?: string;
      availability?: {
        status: 'UP' | 'DOWN' | null;
        latency: number | null;
        statusCode: number | null;
        lastChecked: string | null;
        error: string | null;
      };
    }>(`/client/vitals/${subscriptionId}`);
  }

  async getPerformanceScans(subscriptionId: string) {
    return this.request<{ success: boolean; data: Array<Record<string, unknown>>; historyAvailable?: boolean; message?: string }>(
      `/client/performance/${subscriptionId}/scans`
    );
  }

  async getSiteAvailabilityHistory(subscriptionId: string) {
    return this.request<{
      success: boolean;
      data: Array<{ id: string; status: 'UP' | 'DOWN'; statusCode: number | null; responseTimeMs: number | null; error: string | null; source: 'scheduled' | 'manual'; checkedAt: string }>;
      historyAvailable?: boolean;
      summary?: { periodDays: number; retentionDays?: number; scheduledChecks: number; uptimePercent: number | null };
      message?: string;
    }>(`/client/performance/${subscriptionId}/availability`);
  }

  async getPerformanceRequests(subscriptionId: string) {
    return this.request<{ success: boolean; data: Array<Record<string, unknown>>; message?: string }>(
      `/client/performance/${subscriptionId}/requests`
    );
  }

  async createPerformanceRequest(subscriptionId: string, request: {
    goal: string;
    scanId?: string;
    findingIndex?: number;
    evidenceLinks?: string[];
    notes?: string;
  }) {
    return this.request<{ success: boolean; data: Record<string, unknown>; message: string }>(
      `/client/performance/${subscriptionId}/requests`,
      { method: 'POST', body: JSON.stringify(request) }
    );
  }

  async getClientProjects() {
    try {
      const projectsResponse = await this.request<{ success: boolean; data?: unknown[]; projects?: unknown[] }>('/client/projects');
      return {
        success: projectsResponse.success,
        data: projectsResponse.data || projectsResponse.projects || []
      };
    } catch (err) {
      console.error('Error fetching client projects:', err);
      return { success: false, data: [] };
    }
  }

  async getClientAssessments() {
    const response = await this.request<{ success: boolean; data?: unknown[]; assessments?: unknown[] }>('/client/assessments');
    return {
      success: response.success,
      data: response.data || response.assessments || []
    };
  }

  async getProjectTemplate(subscriptionId: string) {
    return this.request<{ success: boolean; data: { html: string; css: string; js: string } }>(`/client/projects/${subscriptionId}/template`);
  }

  async updateProjectTemplate(subscriptionId: string, templateData: { html?: string; css?: string; js?: string }) {
    return this.request<{ success: boolean }>(`/client/projects/${subscriptionId}/template`, {
      method: 'PUT',
      body: JSON.stringify(templateData),
    });
  }

  async getProjectMilestones(subscriptionId: string) {
    return this.request<{ success: boolean; data: Milestone[] }>(`/client/projects/${subscriptionId}/milestones`);
  }

  async regenerateProjectAI(subscriptionId: string) {
    return this.request<{ success: boolean; message: string }>(`/client/projects/${subscriptionId}/regenerate`, {
      method: 'POST',
    });
  }

  async exportProjectCodebase(subscriptionId: string) {
    return this.request<{ success: boolean; data: { name: string; files: Record<string, string>; instructions: string } }>(`/client/projects/${subscriptionId}/export`);
  }

  async requestProjectReview(subscriptionId: string) {
    return this.request<{ success: boolean; message: string }>(`/client/projects/${subscriptionId}/request-review`, {
      method: 'POST',
    });
  }

  async respondToProjectQuote(requestId: string, action: 'accept' | 'discuss', message = '') {
    return this.request<{ success: boolean; message: string; data?: unknown }>(`/client/project-requests/${requestId}/quote-response`, {
      method: 'POST',
      body: JSON.stringify({ action, message }),
    });
  }

  async respondToPerformanceQuote(requestId: string, data: { action: 'accept' | 'decline' | 'discuss'; message?: string; termsAccepted?: boolean }) {
    return this.request<{ success: boolean; data?: Record<string, unknown>; invoice?: Record<string, unknown>; message?: string }>(`/client/project-requests/${requestId}/performance-quote-response`, {
      method: 'POST', body: JSON.stringify(data),
    });
  }

  async respondToPerformanceReview(requestId: string, data: { action: 'accept' | 'changes'; message?: string }) {
    return this.request<{ success: boolean; data?: Record<string, unknown>; invoice?: Record<string, unknown>; message?: string }>(`/client/project-requests/${requestId}/performance-review-response`, {
      method: 'POST', body: JSON.stringify(data),
    });
  }

  async respondToBriefClarification(requestId: string, message: string) {
    return this.request<{ success: boolean; message: string; data?: unknown }>(`/client/project-requests/${requestId}/brief-clarification`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    });
  }

  async respondToAdminMeetingConfirmation(requestId: string, data: { action: 'confirm' | 'changes_requested'; message?: string }) {
    return this.request<{ success: boolean; message: string; data?: Record<string, unknown> }>(`/client/project-requests/${requestId}/meeting-confirmation`, {
      method: 'POST', body: JSON.stringify(data),
    });
  }

  async respondToStagingReview(requestId: string, action: 'approve' | 'changes', message = '') {
    return this.request<{ success: boolean; message: string; data?: unknown }>(`/client/project-requests/${requestId}/staging-review`, {
      method: 'POST',
      body: JSON.stringify({ action, message }),
    });
  }

  async getClientReviewChat(requestId: string) {
    return this.request<{ success: boolean; data: unknown[] }>(`/client/project-requests/${requestId}/review-chat`);
  }

  async getClientProjectConversation(requestId: string) {
    return this.request<{ success: boolean; data: unknown[]; message?: string }>(`/client/project-requests/${requestId}/conversation`);
  }

  async sendClientReviewChat(requestId: string, data: Record<string, unknown>) {
    return this.request<{ success: boolean; data: unknown; message?: string }>(`/client/project-requests/${requestId}/review-chat`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async sendClientProjectConversation(requestId: string, data: Record<string, unknown>) {
    return this.request<{ success: boolean; data: unknown; message?: string }>(`/client/project-requests/${requestId}/conversation`, {
      method: 'POST', body: JSON.stringify(data),
    });
  }

  async requestProjectPauseOrCancellation(requestId: string, data: { type: 'pause' | 'cancel'; message: string }) {
    return this.request<{ success: boolean; data?: unknown; message?: string }>(`/client/project-requests/${requestId}/lifecycle-request`, {
      method: 'POST', body: JSON.stringify(data),
    });
  }

  async respondToHandoff(requestId: string, action: 'complete' | 'issue', message = '') {
    return this.request<{ success: boolean; message: string; data?: unknown }>(`/client/project-requests/${requestId}/handoff-response`, {
      method: 'POST',
      body: JSON.stringify({ action, message }),
    });
  }

  async getClientHandoffChat(requestId: string) {
    return this.request<{ success: boolean; data: unknown[] }>(`/client/project-requests/${requestId}/handoff-chat`);
  }

  async sendClientHandoffChat(requestId: string, data: Record<string, unknown>) {
    return this.request<{ success: boolean; data: unknown; message?: string }>(`/client/project-requests/${requestId}/handoff-chat`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // ============================================
  // PAGE EDITOR API
  // ============================================

  // Pages
  async getPages(subscriptionId: string) {
    return this.request<{ success: boolean; data: unknown[] }>(`/editor/pages?subscriptionId=${subscriptionId}`);
  }

  async getPage(pageId: string) {
    return this.request<{ success: boolean; data: unknown }>(`/editor/pages/${pageId}`);
  }

  async createPage(data: { subscriptionId: string; type?: string; slug?: string; title: string; isHome?: boolean }) {
    return this.request<{ success: boolean; data: unknown }>('/editor/pages', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updatePage(pageId: string, data: { title?: string; slug?: string; type?: string; isPublished?: boolean; isHome?: boolean }) {
    return this.request<{ success: boolean; data: unknown }>(`/editor/pages/${pageId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deletePage(pageId: string) {
    return this.request<{ success: boolean; message: string }>(`/editor/pages/${pageId}`, {
      method: 'DELETE',
    });
  }

  async publishPage(pageId: string) {
    return this.request<{ success: boolean; data: unknown }>(`/editor/pages/${pageId}/publish`, {
      method: 'POST',
    });
  }

  async unpublishPage(pageId: string) {
    return this.request<{ success: boolean; data: unknown }>(`/editor/pages/${pageId}/unpublish`, {
      method: 'POST',
    });
  }

  // Sections
  async getSectionTemplates(category?: string) {
    const query = category ? `?category=${category}` : '';
    return this.request<{ success: boolean; data: unknown[] }>(`/editor/sections${query}`);
  }

  async getSectionCategories() {
    return this.request<{ success: boolean; data: string[] }>('/editor/sections/categories');
  }

  async addSectionToPage(pageId: string, sectionId: string, settings?: Record<string, unknown>, order?: number) {
    return this.request<{ success: boolean; data: unknown }>(`/editor/pages/${pageId}/sections`, {
      method: 'POST',
      body: JSON.stringify({ sectionId, settings, order }),
    });
  }

  async updatePageSection(pageId: string, sectionId: string, settings?: Record<string, unknown>, order?: number) {
    return this.request<{ success: boolean; data: unknown }>(`/editor/pages/${pageId}/sections/${sectionId}`, {
      method: 'PUT',
      body: JSON.stringify({ settings, order }),
    });
  }

  async removeSectionFromPage(pageId: string, sectionId: string) {
    return this.request<{ success: boolean; message: string }>(`/editor/pages/${pageId}/sections/${sectionId}`, {
      method: 'DELETE',
    });
  }

  async reorderSections(pageId: string, sections: { id: string; order: number }[]) {
    return this.request<{ success: boolean; message: string }>(`/editor/pages/${pageId}/sections/reorder`, {
      method: 'PUT',
      body: JSON.stringify({ sections }),
    });
  }

  // Theme
  async getThemeSettings(subscriptionId: string) {
    return this.request<{ success: boolean; data: unknown }>(`/editor/theme?subscriptionId=${subscriptionId}`);
  }

  async updateThemeSettings(subscriptionId: string, data: Record<string, unknown>) {
    return this.request<{ success: boolean; data: unknown }>(`/editor/theme/${subscriptionId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async resetTheme(subscriptionId: string) {
    return this.request<{ success: boolean; data: unknown }>(`/editor/theme/${subscriptionId}/reset`, {
      method: 'POST',
    });
  }

  async getClientActivities() {
    return this.request<{ success: boolean; data: unknown[] }>('/client/activities');
  }

  async getClientBilling() {
    return this.request<{ success: boolean; billing: unknown[]; invoices?: unknown[]; receipts?: unknown[]; refunds?: unknown[] }>('/client/billing');
  }

  async downloadClientBillingPdf(kind: 'invoice' | 'receipt', id: string) {
    const token = typeof window !== 'undefined'
      ? localStorage.getItem('sitemendr_auth_token') || localStorage.getItem('token')
      : null;
    if (!token) throw new Error('Sign in again to download this billing document.');
    const endpoint = kind === 'invoice' ? 'invoices' : 'receipts';
    const baseUrl = API_BASE_URL.replace(/\/api\/?$/, '').replace(/\/$/, '');
    const response = await fetch(`${baseUrl}/api/client/billing/${endpoint}/${encodeURIComponent(id)}/pdf`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!response.ok) {
      const error = await response.json().catch(() => null);
      throw new Error(error?.message || `Could not download the ${kind}.`);
    }
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    const suggestedName = response.headers.get('content-disposition')?.match(/filename="?([^";]+)"?/i)?.[1];
    link.download = suggestedName || `${kind}-${id}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }

  async getContractBilling(contractId: string) {
    return this.request<{ success: boolean; contract: Record<string, unknown>; payments: unknown[] }>(`/client/billing/contract/${contractId}`);
  }

  async getCurrencyRates() {
    return this.request<{ success: boolean; base: string; rates: Record<string, number>; majors: string[]; currencyCount: number; source: string; lastFetchedAt: number | null }>('/currency/rates');
  }

  async getClientNotifications() {
    return this.request<{ success: boolean; data: Record<string, unknown>[] }>('/client/notifications');
  }

  async markClientNotificationRead(id: string) {
    return this.request<{ success: boolean; message?: string }>(`/client/notifications/${encodeURIComponent(id)}/read`, { method: 'POST', body: JSON.stringify({}) });
  }

  async getClientResources() {
    return this.request<{ success: boolean; resources: unknown[] }>('/client/resources');
  }

  async getClientDomains() {
    return this.request('/client/domains');
  }

  async addCustomDomain(domainData: Record<string, unknown>) {
    return this.request<{
      success: boolean;
      message?: string;
      domain?: { id: string; domain: string; setup: string; status?: string };
    }>('/client/domains', {
      method: 'POST',
      body: JSON.stringify(domainData),
    });
  }

  async moveCustomDomain(domainId: string, siteId: string) {
    return this.request<{ success: boolean; message?: string }>(`/client/domains/${domainId}/site`, {
      method: 'PATCH',
      body: JSON.stringify({ siteId }),
    });
  }

  async verifyDomainDNS(domainId: string) {
    return this.request<{
      success: boolean;
      verified: boolean;
      sslEnabled?: boolean;
      sslExpiresAt?: string | null;
      message: string;
      checks?: {
        root: { hostname: string; verified: boolean; aRecords: string[] };
        www: { hostname: string; verified: boolean; aRecords: string[] };
      };
      targets?: { a: string };
    }>(`/client/domains/${domainId}/verify`, {
      method: 'POST',
    });
  }

  async requestManagedDomain(email: string, domainInterest: string) {
    return this.request<{ success: boolean; message: string }>('/request-managed-domain', {
      method: 'POST',
      body: JSON.stringify({ email, domainInterest }),
    });
  }

  async optimizeContent(content: string, type: string = 'text', instructions: string = '') {
    return this.request<{ success: boolean; data: string }>('/client/optimize-content', {
      method: 'POST',
      body: JSON.stringify({ content, type, instructions }),
    });
  }

  async sendContactMessage(contactData: Record<string, unknown>) {
    return this.request('/contact', {
      method: 'POST',
      body: JSON.stringify(contactData),
    });
  }

  // Blog API methods
  async getBlogPosts(params: Record<string, string> = {}) {
    const query = new URLSearchParams(params).toString();
    return this.request(`/blog/posts${query ? `?${query}` : ''}`);
  }

  async getBlogPostBySlug(slug: string) {
    return this.request(`/blog/posts/${slug}`);
  }

  async getRelatedPosts(slug: string) {
    return this.request(`/blog/posts/${slug}/related`);
  }

  async getBlogMeta() {
    return this.request('/blog/meta');
  }

  async getBlogComments(slug: string) {
    return this.request(`/blog/posts/${slug}/comments`);
  }

  async addBlogComment(slug: string, content: string) {
    return this.request(`/blog/posts/${slug}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    });
  }

  async toggleBlogLike(slug: string) {
    return this.request(`/blog/posts/${slug}/like`, {
      method: 'POST',
    });
  }

  // Ecommerce API methods
  async getAllProducts(subscriptionId?: string) {
    const query = subscriptionId ? `?subscriptionId=${subscriptionId}` : '';
    return this.request<unknown[]>(`/ecommerce/products${query}`);
  }

  async getProductById(id: string) {
    return this.request<unknown>(`/ecommerce/products/${id}`);
  }

  async createOrder(items: Array<{ productId: string; quantity: number }>, subscriptionId?: string) {
    return this.request('/ecommerce/orders', {
      method: 'POST',
      body: JSON.stringify({ items, subscriptionId }),
    });
  }

  async getUserOrders(subscriptionId?: string) {
    const query = subscriptionId ? `?subscriptionId=${subscriptionId}` : '';
    return this.request(`/ecommerce/my-orders${query}`);
  }

  async createProduct(productData: Record<string, unknown>) {
    return this.request('/ecommerce/products', {
      method: 'POST',
      body: JSON.stringify(productData),
    });
  }

  async updateProduct(id: string, productData: Record<string, unknown>) {
    return this.request(`/ecommerce/products/${id}`, {
      method: 'PUT',
      body: JSON.stringify(productData),
    });
  }

  async deleteProduct(id: string) {
    return this.request(`/ecommerce/products/${id}`, {
      method: 'DELETE',
    });
  }

  // Analytics API methods
  async getAnalyticsDashboard(period: string = '30d') {
    return this.request(`/analytics/dashboard?period=${period}`);
  }

  async exportAnalytics(type: string, format: string = 'json', period: string = '30d') {
    return this.request(`/analytics/export?type=${type}&format=${format}&period=${period}`);
  }

  // Support Chat API
  async getSupportChatPrompts() {
    return this.request<{ success: boolean; data?: { prompts: Array<{ id: string; label: string; enabled: boolean; order: number; destination: string; followUps: Array<{ id: string; label: string; enabled: boolean; order: number; action: string }> }> }; message?: string }>('/support/live-chat/prompts');
  }

  async getAdminSupportChatPrompts() {
    return this.request<{ success: boolean; data?: { prompts: Array<{ id: string; label: string; enabled: boolean; order: number; destination: string; followUps: Array<{ id: string; label: string; enabled: boolean; order: number; action: string }> }> }; message?: string }>('/admin/support-chat/prompts');
  }

  async getAdminSupportChatKnowledge() {
    return this.request<{ success: boolean; data?: { articles: Array<{ id: string; title: string; category: string; keywords: string[]; enabled: boolean; order: number; content: string }> }; message?: string }>('/admin/support-chat/knowledge');
  }

  async updateAdminSupportChatKnowledge(data: unknown) {
    return this.request<{ success: boolean; data?: { articles: Array<{ id: string; title: string; category: string; keywords: string[]; enabled: boolean; order: number; content: string }> }; message?: string }>('/admin/support-chat/knowledge', { method: 'PUT', body: JSON.stringify({ data }) });
  }

  async previewAdminSupportChatKnowledge(message: string, knowledge: unknown) {
    return this.request<{ success: boolean; message?: string; provider?: string; status?: number }>('/admin/support-chat/preview', { method: 'POST', body: JSON.stringify({ message, knowledge }) });
  }

  async updateAdminSupportChatPrompts(data: unknown) {
    return this.request<{ success: boolean; data?: unknown; message?: string }>('/admin/support-chat/prompts', { method: 'PUT', body: JSON.stringify({ data }) });
  }

  async createSupportChatSession(newConversation = false) {
    return this.request<{ success: boolean; data: { chatId: string; chatToken: string }; message?: string }>('/support/live-chat/session', {
      method: 'POST',
      body: JSON.stringify({ newConversation }),
    });
  }

  async exchangeGuestSupportChatAccess(chatId: string, accessToken: string) {
    return this.request<{ success: boolean; data?: { chatId: string; chatToken: string; status: string }; message?: string }>('/support/live-chat/guest-access', {
      method: 'POST',
      body: JSON.stringify({ chatId, accessToken }),
    });
  }

  async getSupportChatHistory() {
    return this.request<{ success: boolean; data?: Array<{ chatId: string; type: string; status: string; createdAt: string; updatedAt: string; chatToken: string; messages: Array<{ id: string; text: string; sender: string; timestamp: string; attachments?: SupportChatAttachment[] }> }>; message?: string }>('/support/live-chat/history');
  }

  async uploadSupportChatAttachment(chatId: string, chatToken: string, file: File) {
    const form = new FormData();
    form.append('file', file);
    const authToken = typeof window !== 'undefined' ? localStorage.getItem('sitemendr_auth_token') || localStorage.getItem('token') : null;
    const response = await fetch(`${this.baseURL}/api/support/live-chat/${encodeURIComponent(chatId)}/attachments`, {
      method: 'POST',
      headers: { 'x-support-chat-token': chatToken, ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}) },
      body: form,
    });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.message || 'The attachment could not be uploaded.');
    return result as { success: boolean; data: SupportChatAttachment };
  }

  async chatWithSupport(message: string, history: Array<{ sender: string; text: string }> = [], chatId?: string, chatToken?: string) {
    return this.request<{ success: boolean; message: string; provider?: string }>('/support/chat', {
      method: 'POST',
      body: JSON.stringify({ message, history, chatId, chatToken }),
    });
  }

  // Monitoring API
  async checkUptime(subscriptionId: string) {
    return this.request<{
      success: boolean;
      data?: { url: string; status: 'UP' | 'DOWN'; statusCode?: number; responseTime?: string; timestamp: string; error?: string; saved?: boolean };
      message?: string;
    }>(`/monitoring/uptime?subscriptionId=${encodeURIComponent(subscriptionId)}`);
  }

  async analyzePerformance(url: string, subscriptionId?: string, strategy: 'mobile' | 'desktop' = 'mobile') {
    return this.request<{
      success: boolean;
      data?: Record<string, unknown>;
      message?: string;
      status?: number;
    }>('/monitoring/analyze', {
      method: 'POST',
      body: JSON.stringify({ url, subscriptionId, strategy }),
    });
  }

  // Media API methods
  async getMedia() {
    return this.request<{ success: boolean; data: unknown[] }>('/media');
  }

  async uploadMedia(formData: FormData) {
    const authToken = typeof window !== 'undefined' ? localStorage.getItem('sitemendr_auth_token') : null;
    const sessionToken = typeof window !== 'undefined' ? localStorage.getItem('assessment_session_token') : null;
    
    const headers: Record<string, string> = {};
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    } else if (sessionToken) {
      headers.Authorization = `Bearer ${sessionToken}`;
    }

    const response = await fetch(`${this.baseURL}/api/media/upload`, {
      method: 'POST',
      headers,
      body: formData,
    });

    if (!response.ok) {
      const errorData = (await response.json().catch(() => ({}))) as { message?: string };
      throw new Error(errorData.message || 'Upload failed');
    }

    return response.json() as Promise<{ success: boolean; data: unknown }>;
  }

  async deleteMedia(id: string) {
    return this.request<{ success: boolean }>(`/media/${id}`, {
      method: 'DELETE',
    });
  }

  // Admin Dashboard API methods
  async getAdminStats() {
    return this.request<{ success: boolean; data: Record<string, unknown> }>('/admin/dashboard/stats');
  }

  async getAdminAnalytics(period = '30d') {
    return this.request<{ success: boolean; analytics: Record<string, unknown> }>(`/admin/analytics?period=${encodeURIComponent(period)}`);
  }

  async getAdminWebsiteTraffic(period = '30d') {
    return this.request<{ success: boolean; traffic: Record<string, any>; message?: string }>(`/admin/analytics/traffic?period=${encodeURIComponent(period)}`);
  }

  async getAdminSubscriptions() {
    return this.request<{ success: boolean; data: unknown[] }>('/admin/subscriptions');
  }

  async getAdminAddonPurchases() {
    return this.request<{ success: boolean; data: AddonFulfillmentPurchase[]; message?: string }>('/admin/addon-purchases');
  }

  async updateAdminAddonFulfillment(siteId: string, addonId: string, status: 'pending' | 'in_progress' | 'fulfilled', adminNote: string) {
    return this.request<{ success: boolean; data?: Record<string, unknown>; message?: string }>(`/admin/subscriptions/${siteId}/addons/${addonId}/fulfillment`, {
      method: 'PATCH',
      body: JSON.stringify({ status, adminNote }),
    });
  }

  async deleteSubscription(id: string) {
    return this.request<{ success: boolean }>(`/admin/subscriptions/${id}`, {
      method: 'DELETE',
    });
  }

  async suspendSubscription(id: string, suspended: boolean) {
    return this.request<{ success: boolean }>(`/admin/subscriptions/${id}/suspend`, {
      method: 'PUT',
      body: JSON.stringify({ suspended }),
    });
  }

  async updateSubscription(id: string, data: Record<string, unknown>) {
    return this.request<{ success: boolean }>(`/admin/subscriptions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async updateSubscriptionReview(id: string, reviewData: Record<string, unknown>) {
    return this.request<{ success: boolean; data: unknown }>(`/admin/subscriptions/${id}/review`, {
      method: 'PUT',
      body: JSON.stringify(reviewData),
    });
  }

  async triggerAIGeneration(subscriptionId: string) {
    return this.request<{ success: boolean; message: string }>(`/admin/subscriptions/${subscriptionId}/generate`, {
      method: 'POST',
    });
  }

  async getAdminTemplate(subscriptionId: string) {
    return this.request<{ success: boolean; data: unknown }>(`/admin/subscriptions/${subscriptionId}/template`);
  }

  async updateAdminTemplate(subscriptionId: string, templateData: Record<string, unknown>) {
    return this.request<{ success: boolean }>(`/admin/subscriptions/${subscriptionId}/template`, {
      method: 'PUT',
      body: JSON.stringify(templateData),
    });
  }

  async deployTemplate(subscriptionId: string) {
    return this.request<{ success: boolean; data: unknown }>(`/admin/subscriptions/${subscriptionId}/deploy`, {
      method: 'POST',
    });
  }

  async getAdminMilestones(subscriptionId: string) {
    return this.request<{ success: boolean; data: unknown[] }>(`/admin/milestones/${subscriptionId}`);
  }

  async createMilestone(milestoneData: Record<string, unknown>) {
    return this.request<{ success: boolean; data: unknown }>('/admin/milestones', {
      method: 'POST',
      body: JSON.stringify(milestoneData),
    });
  }

  async updateMilestone(id: string, milestoneData: Record<string, unknown>) {
    return this.request<{ success: boolean; data: unknown }>(`/admin/milestones/${id}`, {
      method: 'PUT',
      body: JSON.stringify(milestoneData),
    });
  }

  async createDefaultBuildMilestones(requestId: string) {
    return this.request<{ success: boolean; data: unknown; message: string }>(`/admin/project-requests/${requestId}/build-milestones/defaults`, {
      method: 'POST',
    });
  }

  async updateBuildMilestone(requestId: string, milestoneId: string, milestoneData: Record<string, unknown>) {
    return this.request<{ success: boolean; data: unknown; message: string }>(`/admin/project-requests/${requestId}/build-milestones/${milestoneId}`, {
      method: 'PUT',
      body: JSON.stringify(milestoneData),
    });
  }

  async deleteMilestone(id: string) {
    return this.request<{ success: boolean }>(`/admin/milestones/${id}`, {
      method: 'DELETE',
    });
  }

  async getAdminResources() {
    return this.request<{ success: boolean; data: Array<{ id: string; title: string; description: string; content?: string | null; type: string; url?: string | null; isPublished: boolean }>; message?: string }>('/admin/resources');
  }

  async createAdminResource(data: { title: string; description: string; content: string; type: string; url: string; isPublished: boolean }) {
    return this.request<{ success: boolean; data: { id: string; title: string; description: string; content?: string | null; type: string; url?: string | null; isPublished: boolean }; message?: string }>('/admin/resources', {
      method: 'POST', body: JSON.stringify(data),
    });
  }

  async updateAdminResource(id: string, data: { title: string; description: string; content: string; type: string; url: string; isPublished: boolean }) {
    return this.request<{ success: boolean; data: { id: string; title: string; description: string; content?: string | null; type: string; url?: string | null; isPublished: boolean }; message?: string }>(`/admin/resources/${id}`, {
      method: 'PUT', body: JSON.stringify(data),
    });
  }

  async deleteAdminResource(id: string) {
    return this.request<{ success: boolean; message?: string }>(`/admin/resources/${id}`, { method: 'DELETE' });
  }

  async getAdminComments(status?: string) {
    const query = status ? `?status=${status}` : '';
    return this.request<{ success: boolean; data: Record<string, unknown>[] }>(`/admin/comments${query}`);
  }

  async updateCommentStatus(id: string, status: string) {
    return this.request<{ success: boolean }>(`/admin/comments/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
  }

  async deleteComment(id: string) {
    return this.request<{ success: boolean }>(`/admin/comments/${id}`, {
      method: 'DELETE',
    });
  }

  async getTransactions(params: { page?: number; limit?: number; status?: string; serviceType?: string; search?: string; startDate?: string; endDate?: string } = {}) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== '' && value !== 'ALL') query.set(key, String(value));
    });
    const qs = query.toString();
    return this.request<{ success: boolean; data: unknown[]; pagination: { page: number; limit: number; total: number; totalPages: number } }>(`/admin/transactions${qs ? `?${qs}` : ''}`);
  }

  async getAdminBillingOverview() {
    return this.request<{ success: boolean; invoices: unknown[]; agreements: unknown[]; message?: string }>('/admin/billing-overview');
  }

  async getAdminLeads() {
    return this.request<{ success: boolean; data: unknown[] }>('/admin/leads');
  }

  async updateLeadStatus(id: string, status: string) {
    return this.request<{ success: boolean }>(`/admin/leads/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
  }

  async deleteLead(id: string) {
    return this.request<{ success: boolean }>(`/admin/leads/${id}`, {
      method: 'DELETE',
    });
  }

  async getAdminUsers(search?: string) {
    const query = search ? `?search=${encodeURIComponent(search)}` : '';
    return this.request<{ success: boolean; data: User[]; message?: string }>(`/admin/users${query}`);
  }

  async getAdminUserDetails(id: string) {
    return this.request<{ success: boolean; data: User; message?: string }>(`/admin/users/${id}`);
  }

  async deleteUser(id: string) {
    return this.request<{ success: boolean }>(`/admin/users/${id}`, {
      method: 'DELETE',
    });
  }

  async toggleUserBan(id: string, banned: boolean) {
    return this.request<{ success: boolean }>(`/admin/users/${id}/ban`, {
      method: 'PUT',
      body: JSON.stringify({ banned }),
    });
  }

  async updateUserRole(id: string, role: string) {
    return this.request<{ success: boolean }>(`/admin/users/${id}/role`, {
      method: 'PUT',
      body: JSON.stringify({ role }),
    });
  }

  async getAdminAssessments() {
    return this.request('/admin/assessments');
  }

  async getAdminProjectRequests(serviceType: 'build' | 'performance' | 'repair' = 'build') {
    return this.request(`/admin/project-requests?serviceType=${serviceType}&limit=200`);
  }

  async createAdminBuildProject(data: Record<string, unknown>) {
    return this.request<{ success: boolean; data?: Record<string, unknown>; accountCreated?: boolean; passwordSetupNeeded?: boolean; invitationSent?: boolean; message?: string }>('/admin/project-requests', {
      method: 'POST', body: JSON.stringify(data),
    });
  }

  async updateAdminMeetingDetails(projectId: string, data: Record<string, unknown>) {
    return this.request<{ success: boolean; data?: Record<string, unknown>; message?: string }>(`/admin/project-requests/${projectId}/meeting-details`, {
      method: 'PUT', body: JSON.stringify(data),
    });
  }

  async sendAdminClientPasswordSetup(userId: string) {
    return this.request<{ success: boolean; message?: string }>(`/admin/users/${userId}/password-setup`, { method: 'POST' });
  }

  async setRepairDiagnosisFee(requestId: string, data: Record<string, unknown>) {
    return this.request<{ success: boolean; data?: unknown; message?: string }>(`/admin/repair/requests/${requestId}/diagnosis-fee`, { method: 'POST', body: JSON.stringify(data) });
  }

  async sendRepairProposal(requestId: string, data: Record<string, unknown>) {
    return this.request<{ success: boolean; data?: unknown; message?: string }>(`/admin/repair/requests/${requestId}/proposal`, { method: 'POST', body: JSON.stringify(data) });
  }

  async submitRepairForReview(requestId: string, data: Record<string, unknown>) {
    return this.request<{ success: boolean; data?: unknown; message?: string }>(`/admin/repair/requests/${requestId}/review`, { method: 'POST', body: JSON.stringify(data) });
  }

  async updateRepairStatus(requestId: string, status: string, message = '') {
    return this.request<{ success: boolean; data?: unknown; message?: string }>(`/admin/repair/requests/${requestId}/status`, { method: 'POST', body: JSON.stringify({ status, message }) });
  }

  async decideRepairCancellation(requestId: string, messageId: string, data: Record<string, unknown>) {
    return this.request<{ success: boolean; data?: unknown; message?: string }>(`/admin/repair/requests/${requestId}/cancellation/${messageId}`, { method: 'POST', body: JSON.stringify(data) });
  }

  async recordRepairCancellationRefund(requestId: string, amount: number, reference: string) {
    return this.request<{ success: boolean; data?: unknown; message?: string }>(`/admin/repair/requests/${requestId}/cancellation-refund`, { method: 'POST', body: JSON.stringify({ amount, reference }) });
  }

  async createAdminPerformanceQuote(requestId: string, data: Record<string, unknown>) {
    return this.request<{ success: boolean; data?: Record<string, unknown>; quote?: Record<string, unknown>; message?: string }>(`/admin/project-requests/${requestId}/performance-quote`, {
      method: 'POST', body: JSON.stringify(data),
    });
  }

  async getAdminPerformanceScans(requestId: string) {
    return this.request<{ success: boolean; data: Array<Record<string, unknown>>; historyAvailable?: boolean }>(`/admin/project-requests/${requestId}/performance-scans`);
  }

  async getAdminPerformanceAvailability() {
    return this.request<{
      success: boolean;
      historyAvailable?: boolean;
      policy?: { checkIntervalMinutes: number; summaryDays: number; retentionDays: number; cleanupEnabled: boolean };
      data: Array<{
        subscriptionId: string;
        siteName: string;
        domain: string | null;
        clientName: string | null;
        clientEmail: string | null;
        status: 'UP' | 'DOWN' | null;
        lastChecked: string | null;
        statusCode: number | null;
        responseTimeMs: number | null;
        scheduledChecks: number;
        observedUptimePercent: number | null;
        summaryDays?: number;
        retentionDays?: number;
        recentTransitions?: Array<{ previousStatus: 'UP' | 'DOWN'; status: 'UP' | 'DOWN'; checkedAt: string }>;
      }>;
      message?: string;
    }>('/admin/performance/availability');
  }

  async submitAdminPerformanceReview(requestId: string, data: { completionNote: string; followupScanId?: string }) {
    return this.request<{ success: boolean; data?: Record<string, unknown>; message?: string }>(`/admin/project-requests/${requestId}/performance-review`, {
      method: 'POST', body: JSON.stringify(data),
    });
  }

  async updateAdminProjectRequest(id: string, data: Record<string, unknown>) {
    return this.request(`/admin/project-requests/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async getAdminReviewChat(requestId: string) {
    return this.request<{ success: boolean; data: unknown[] }>(`/admin/project-requests/${requestId}/review-chat`);
  }

  async getAdminProjectConversation(requestId: string) {
    return this.request<{ success: boolean; data: unknown[]; message?: string }>(`/admin/project-requests/${requestId}/conversation`);
  }

  async sendAdminReviewChat(requestId: string, data: Record<string, unknown>) {
    return this.request<{ success: boolean; data: unknown; message?: string }>(`/admin/project-requests/${requestId}/review-chat`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async sendAdminProjectConversation(requestId: string, data: Record<string, unknown>) {
    return this.request<{ success: boolean; data: unknown; message?: string }>(`/admin/project-requests/${requestId}/conversation`, {
      method: 'POST', body: JSON.stringify(data),
    });
  }

  async decideProjectLifecycleRequest(requestId: string, messageId: string, data: { decision: 'confirm' | 'decline' | 'resume' | 'reopen'; message?: string; settlementSelection?: { completedMilestoneIndexes: number[]; incurredCostIndexes: number[] } }) {
    return this.request<{ success: boolean; data?: unknown; message?: string }>(`/admin/project-requests/${requestId}/lifecycle-request/${messageId}/decision`, {
      method: 'POST', body: JSON.stringify(data),
    });
  }

  async recordProjectCancellationRefund(requestId: string, data: { amount: number; reference: string }) {
    return this.request<{ success: boolean; data?: unknown; message?: string }>(`/admin/project-requests/${requestId}/cancellation-refund`, {
      method: 'POST', body: JSON.stringify(data),
    });
  }

  async getAdminHandoffChat(requestId: string) {
    return this.request<{ success: boolean; data: unknown[] }>(`/admin/project-requests/${requestId}/handoff-chat`);
  }

  async sendAdminHandoffChat(requestId: string, data: Record<string, unknown>) {
    return this.request<{ success: boolean; data: unknown; message?: string }>(`/admin/project-requests/${requestId}/handoff-chat`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async createStudioTask(projectRequestId: string, data: Record<string, unknown>) {
    return this.request(`/admin/project-requests/${projectRequestId}/studio/tasks`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateStudioTask(projectRequestId: string, taskId: string, data: Record<string, unknown>) {
    return this.request(`/admin/project-requests/${projectRequestId}/studio/tasks/${taskId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteStudioTask(projectRequestId: string, taskId: string) {
    return this.request(`/admin/project-requests/${projectRequestId}/studio/tasks/${taskId}`, {
      method: 'DELETE',
    });
  }

  async createStudioLink(projectRequestId: string, data: Record<string, unknown>) {
    return this.request(`/admin/project-requests/${projectRequestId}/studio/links`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateStudioLink(projectRequestId: string, linkId: string, data: Record<string, unknown>) {
    return this.request(`/admin/project-requests/${projectRequestId}/studio/links/${linkId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async createStudioBlocker(projectRequestId: string, data: Record<string, unknown>) {
    return this.request(`/admin/project-requests/${projectRequestId}/studio/blockers`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateStudioBlocker(projectRequestId: string, blockerId: string, data: Record<string, unknown>) {
    return this.request(`/admin/project-requests/${projectRequestId}/studio/blockers/${blockerId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async createStudioUpdate(projectRequestId: string, data: Record<string, unknown>) {
    return this.request(`/admin/project-requests/${projectRequestId}/studio/updates`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async deleteAssessment(id: string) {
    return this.request<{ success: boolean }>(`/admin/assessments/${id}`, {
      method: 'DELETE',
    });
  }

  async getAdminBlogPosts() {
    return this.request('/admin/blog');
  }

  async createBlogPost(data: Record<string, unknown>) {
    return this.request('/blog/posts', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateBlogPost(id: string, data: Record<string, unknown>) {
    return this.request(`/blog/posts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteBlogPost(id: string) {
    return this.request(`/blog/posts/${id}`, {
      method: 'DELETE',
    });
  }

  async publishBlogPost(id: string) {
    return this.request(`/blog/posts/${id}/publish`, {
      method: 'POST',
    });
  }

  async unpublishBlogPost(id: string) {
    return this.request(`/blog/posts/${id}/unpublish`, {
      method: 'POST',
    });
  }

  // Admin System Management
  async getSystemHealth() {
    return this.request('/admin/system/health');
  }

  async getEnforcementSettings() {
    return this.request('/admin/settings/enforcement');
  }

  async updateEnforcementSettings(settings: object) {
    return this.request('/admin/settings/enforcement', {
      method: 'PUT',
      body: JSON.stringify(settings),
    });
  }

  async runSuspensionCheck() {
    return this.request('/admin/automation/suspension-check', {
      method: 'POST',
    });
  }

  async runDNSVerification() {
    return this.request('/admin/automation/dns-verify', {
      method: 'POST',
    });
  }

  async healthCheck() {
    return this.request('/api/health');
  }

  // Notification Rules API
  async getNotificationRules() {
    return this.request<{ success: boolean; data: NotificationRule[] }>('/admin/notification-rules');
  }

  async getNotificationRule(id: string) {
    return this.request<{ success: boolean; data: NotificationRule }>(`/admin/notification-rules/${id}`);
  }

  async updateNotificationRule(id: string, data: Partial<NotificationRule>) {
    return this.request<{ success: boolean; data: NotificationRule; message?: string }>(`/admin/notification-rules/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  async getEmailConfig() {
    return this.request<{ success: boolean; data: { transport: string } }>('/admin/notification-rules/email-config');
  }

  async updateEmailConfig(transport: string) {
    return this.request<{ success: boolean; data: { transport: string }; message?: string }>('/admin/notification-rules/email-config', {
      method: 'PATCH',
      body: JSON.stringify({ transport }),
    });
  }
}

export const apiClient = new ApiClient(API_BASE_URL);

// Helper functions for session management
export const saveSessionToken = (token: string) => {
  if (typeof window !== 'undefined') {
    localStorage.setItem('assessment_session_token', token);
  }
};

export const getSessionToken = (): string | null => {
  if (typeof window !== 'undefined') {
    return localStorage.getItem('assessment_session_token');
  }
  return null;
};

export const clearSessionToken = () => {
  if (typeof window !== 'undefined') {
    localStorage.removeItem('assessment_session_token');
  }
};
