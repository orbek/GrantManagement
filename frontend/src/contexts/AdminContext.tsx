'use client';

import { createContext, useContext, ReactNode } from 'react';
import type { AdminLoginResponse } from '@/services/api/adminApi';

interface AdminContextType {
  adminData: AdminLoginResponse | null;
  adminEmail?: string;
}

const AdminContext = createContext<AdminContextType | undefined>(undefined);

export function AdminProvider({
  children,
  adminData
}: {
  children: ReactNode;
  adminData: AdminLoginResponse | null;
}) {
  const adminEmail = adminData?.email;

  return (
    <AdminContext.Provider value={{ adminData, adminEmail }}>
      {children}
    </AdminContext.Provider>
  );
}

export function useAdmin() {
  const context = useContext(AdminContext);
  if (context === undefined) {
    throw new Error('useAdmin must be used within AdminProvider');
  }
  return context;
}
