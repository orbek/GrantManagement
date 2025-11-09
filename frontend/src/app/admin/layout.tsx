'use client';

import { useState, useEffect, ReactNode } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { AdminProvider } from '@/contexts/AdminContext';
import type { AdminLoginResponse } from '@/services/api/adminApi';

const ADMIN_SESSION_KEY = 'admin_session';

export default function AdminLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [adminData, setAdminData] = useState<AdminLoginResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const savedSession = localStorage.getItem(ADMIN_SESSION_KEY);
    if (savedSession) {
      try {
        const sessionData = JSON.parse(savedSession);
        const sessionAge = Date.now() - sessionData.timestamp;
        const maxAge = 24 * 60 * 60 * 1000; // 24 hours

        if (sessionAge < maxAge) {
          setAdminData(sessionData.data);
        } else {
          localStorage.removeItem(ADMIN_SESSION_KEY);
          if (pathname !== '/admin') {
            router.push('/admin');
          }
        }
      } catch (e) {
        localStorage.removeItem(ADMIN_SESSION_KEY);
        if (pathname !== '/admin') {
          router.push('/admin');
        }
      }
    } else if (pathname !== '/admin') {
      // No session and not on login page, redirect to login
      router.push('/admin');
    }
    setIsLoading(false);
  }, [pathname, router]);

  if (isLoading) {
    return null;
  }

  return <AdminProvider adminData={adminData}>{children}</AdminProvider>;
}
