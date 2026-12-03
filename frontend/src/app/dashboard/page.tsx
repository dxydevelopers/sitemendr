'use client';

import { useState, useEffect, useCallback } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import ClientDashboard from '@/components/ClientDashboard';

import { apiClient } from '@/lib/api';

export default function DashboardPage() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();
  const routeTab = pathname.split('/').filter(Boolean)[1];
  const initialTab = routeTab || 'dashboard';
  const loginWithReturnPath = useCallback(() => `/login?redirect=${encodeURIComponent(`${pathname}${window.location.hash}`)}`, [pathname]);

  const checkAuthStatus = useCallback(async () => {
  try {
  const token = localStorage.getItem('sitemendr_auth_token');
  if (!token) {
  setLoading(false);
  router.push(loginWithReturnPath());
  return;
  }

  const data = await apiClient.getProfile();

  if (data.success && data.user) {
  if (data.user.role === 'user' || data.user.role === 'client') {
  setIsAuthenticated(true);
  localStorage.setItem('sitemendr_client_user', JSON.stringify(data.user));
  localStorage.setItem('user', JSON.stringify(data.user));
  localStorage.removeItem('sitemendr_admin_user');
  } else if (data.user.role === 'admin') {
  router.push('/admin');
  } else {
  router.push(loginWithReturnPath());
  }
  } else {
  router.push(loginWithReturnPath());
  }
  } catch (error) {
  console.error('Auth check failed:', error);
  router.push(loginWithReturnPath());
  }
  setLoading(false);
  }, [loginWithReturnPath, pathname, router]);

  useEffect(() => {
  checkAuthStatus();
  }, [checkAuthStatus]);

  const handleLogout = () => {
  localStorage.removeItem('sitemendr_auth_token');
  localStorage.removeItem('user');
  localStorage.removeItem('sitemendr_client_user');
  localStorage.removeItem('sitemendr_admin_user');
  window.dispatchEvent(new Event('sitemendr:auth-changed'));
  setIsAuthenticated(false);
  router.push('/');
  };

  if (loading) {
  return (
  <div className="min-h-screen bg-[#0A0C10] flex items-center justify-center">
  <div className="animate-spin rounded-full h-32 w-32 border-b-4 border-ai-blue"></div>
  </div>
  );
  }

  return (
  <main className="min-h-screen bg-[#0A0C10] text-white selection:bg-ai-blue/30">
  {isAuthenticated ? (
  <ClientDashboard onLogout={handleLogout} initialTab={initialTab} />
  ) : null}
  </main>
  );
}
