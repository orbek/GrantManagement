'use client';

import { useState, useEffect } from 'react';
import { Container, Box, Button } from '@mui/material';
import { AdminLoginForm } from '@/components/forms/AdminLoginForm';
import { AdminDashboard } from '@/components/admin/AdminDashboard';
import { SessionTimeoutWarning } from '@/components/security';
import { useSessionTimeout } from '@/hooks/useSessionTimeout';
import type { AdminLoginResponse } from '@/services/api/adminApi';

const ADMIN_SESSION_KEY = 'admin_session';

export default function AdminPage() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [adminData, setAdminData] = useState<AdminLoginResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Check for existing session on mount
  useEffect(() => {
    const savedSession = localStorage.getItem(ADMIN_SESSION_KEY);
    if (savedSession) {
      try {
        const sessionData = JSON.parse(savedSession);
        // Check if session is still valid (e.g., within 24 hours)
        const sessionAge = Date.now() - sessionData.timestamp;
        const maxAge = 24 * 60 * 60 * 1000; // 24 hours

        if (sessionAge < maxAge) {
          setAdminData(sessionData.data);
          setIsAuthenticated(true);
        } else {
          // Session expired, clear it
          localStorage.removeItem(ADMIN_SESSION_KEY);
        }
      } catch (e) {
        localStorage.removeItem(ADMIN_SESSION_KEY);
      }
    }
    setIsLoading(false);
  }, []);

  const handleLogin = (data: AdminLoginResponse) => {
    console.log('Admin login successful:', data);

    // Save session to localStorage with token
    const sessionData = {
      data,
      timestamp: Date.now(),
      session_token: data.session_token,
      session_expires_at: data.session_expires_at,
    };
    localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(sessionData));

    // Log session info
    if (data.session_token) {
      console.log('✅ Server-side session created, expires:', data.session_expires_at);
    }

    setAdminData(data);
    setIsAuthenticated(true);
  };

  const handleLogout = () => {
    console.log('🚪 Admin logout');
    // Clear session
    localStorage.removeItem(ADMIN_SESSION_KEY);
    setIsAuthenticated(false);
    setAdminData(null);
  };

  // Session timeout hook
  const { showWarning, remainingSeconds, stayLoggedIn, logout } = useSessionTimeout({
    timeoutDuration: 30 * 60 * 1000, // 30 minutes
    warningDuration: 5 * 60 * 1000,  // 5 minutes warning
    onTimeout: handleLogout,
    enabled: isAuthenticated,
  });

  if (isLoading) {
    return null; // or a loading spinner
  }

  if (!isAuthenticated) {
    return (
      <Container maxWidth="sm">
        <Box sx={{ mt: 8 }}>
          <AdminLoginForm onLogin={handleLogin} />
        </Box>
      </Container>
    );
  }

  return (
    <>
      <SessionTimeoutWarning
        open={showWarning}
        remainingSeconds={remainingSeconds}
        onStayLoggedIn={stayLoggedIn}
        onLogout={logout}
      />
      <Container maxWidth="xl">
        <Box sx={{ my: 4 }}>
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 3 }}>
            <Button variant="outlined" onClick={handleLogout}>
              🚪 Logout
            </Button>
          </Box>
          <AdminDashboard adminData={adminData || {}} />
        </Box>
      </Container>
    </>
  );
}
