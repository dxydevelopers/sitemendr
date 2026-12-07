'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import AdminDashboard from '@/components/AdminDashboard';
import AdminLogin from '@/components/AdminLogin';
import { apiClient } from '@/lib/api';

export default function AdminRoutePage({ initialTab }: { initialTab?: string }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const checkAuthStatus = useCallback(async () => {
    try {
      const token = localStorage.getItem('sitemendr_auth_token');
      if (!token) {
        setLoading(false);
        return;
      }
      const data = await apiClient.getProfile();
      if (data.success && data.user) {
        if (data.user.role === 'admin') {
          setIsAuthenticated(true);
          localStorage.setItem('sitemendr_admin_user', JSON.stringify(data.user));
          localStorage.removeItem('sitemendr_client_user');
          localStorage.removeItem('user');
        } else {
          router.replace('/dashboard');
        }
      } else {
        router.replace('/login');
      }
    } catch (error) {
      console.error('Auth check failed:', error);
      router.replace('/login');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => { void checkAuthStatus(); }, [checkAuthStatus]);

  const handleLogin = () => {
    setIsAuthenticated(true);
    router.replace(initialTab ? `/admin/${initialTab}` : '/admin');
  };

  const handleLogout = () => {
    localStorage.removeItem('sitemendr_auth_token');
    localStorage.removeItem('user');
    localStorage.removeItem('sitemendr_admin_user');
    localStorage.removeItem('sitemendr_client_user');
    setIsAuthenticated(false);
    router.replace('/login');
  };

  if (loading) return <div className="flex min-h-screen items-center justify-center bg-[#0A0C10]"><div className="h-10 w-10 animate-spin rounded-full border-2 border-white/15 border-t-sky-300"/></div>;

  return <main className="min-h-screen bg-[#0A0C10] text-light-text">{isAuthenticated ? <AdminDashboard onLogout={handleLogout} initialTab={initialTab}/> : <AdminLogin onLogin={handleLogin}/>}</main>;
}
