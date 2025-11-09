'use client';

import { useState } from 'react';
import {
  Box,
  Paper,
  Typography,
  TextField,
  Button,
  Alert,
  CircularProgress,
  Grid,
  Tabs,
  Tab,
} from '@mui/material';
import { adminApi } from '@/services/api/adminApi';
import type { AdminLoginData, AdminLoginResponse } from '@/services/api/adminApi';
import { PasswordChangeModal } from '@/components/security';

interface AdminLoginFormProps {
  onLogin: (data: AdminLoginResponse) => void;
}

export function AdminLoginForm({ onLogin }: AdminLoginFormProps) {
  const [tabValue, setTabValue] = useState(0);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Password reset state
  const [resetEmail, setResetEmail] = useState('');
  const [resetSuccess, setResetSuccess] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetLoading, setResetLoading] = useState(false);

  // Password change modal state
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [loginResult, setLoginResult] = useState<AdminLoginResponse | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const credentials: AdminLoginData = {
        email,
        password,
      };

      console.log('🔐 Admin login attempt:', { email });

      const result = await adminApi.adminLogin(credentials);

      if (result.status === 'success') {
        console.log('✅ Admin login successful:', result);

        // Check if password migration is required
        if (result.password_migration_required || result.is_temporary_password) {
          console.log('⚠️ Password change required');
          setLoginResult(result);
          setCurrentPassword(password); // Store for password change
          setShowPasswordModal(true);
        } else {
          // Normal login - proceed to dashboard
          onLogin(result);
        }
      } else {
        setError(result.message || 'Login failed. Please check your credentials.');
      }
    } catch (err) {
      console.error('❌ Admin login error:', err);
      
      // Extract error message
      let errorMsg = 'An error occurred during login. Please try again.';
      
      if (err instanceof Error) {
        errorMsg = err.message || errorMsg;
      }
      
      setError(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    setResetSuccess(false);
    setResetLoading(true);

    try {
      const result = await adminApi.passwordResetRequest(resetEmail);

      if (result.status === 'success') {
        setResetSuccess(true);
        setResetEmail('');
      } else {
        setResetError(result.message || 'Failed to send reset email. Please try again.');
      }
    } catch (err) {
      console.error('Password reset error:', err);
      
      // Extract error message
      let errorMsg = 'An error occurred. Please try again.';
      
      if (err instanceof Error) {
        errorMsg = err.message || errorMsg;
      }
      
      setResetError(errorMsg);
    } finally {
      setResetLoading(false);
    }
  };

  const handlePasswordChanged = async (newPassword: string) => {
    if (!loginResult || !loginResult.user_id) {
      throw new Error('User information not available');
    }

    try {
      console.log('🔐 Changing password for user:', loginResult.user_id);

      await adminApi.changePassword(
        loginResult.user_id,
        currentPassword,
        newPassword
      );

      console.log('✅ Password changed successfully');

      // Close modal and proceed with login
      setShowPasswordModal(false);
      onLogin(loginResult);
    } catch (error) {
      console.error('❌ Password change failed:', error);
      throw error; // Let PasswordChangeModal handle the error display
    }
  };

  return (
    <>
      <PasswordChangeModal
        open={showPasswordModal}
        onPasswordChanged={handlePasswordChanged}
        userEmail={loginResult?.email || email}
        requireCurrentPassword={false}
        title={loginResult?.is_temporary_password ? 'Set Your Password' : 'Password Update Required'}
        description={
          loginResult?.is_temporary_password
            ? 'Welcome! Please set your permanent password to continue.'
            : 'For security reasons, you must update your password to continue using the system.'
        }
      />
    <Paper elevation={3} sx={{ p: 4, maxWidth: 500, mx: 'auto' }}>
      <Box sx={{ textAlign: 'center', mb: 3 }}>
        <Typography
          variant="h4"
          component="h1"
          gutterBottom
          sx={{
            background: 'linear-gradient(45deg, #1e3a5f, #2c5082)',
            backgroundClip: 'text',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            fontWeight: 700,
          }}
        >
          🔐 Admin Login
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Access the STEM PACTS administration panel
        </Typography>
      </Box>

      <Tabs value={tabValue} onChange={(_, newValue) => setTabValue(newValue)} sx={{ mb: 3 }}>
        <Tab label="🔐 Login" />
        <Tab label="🔑 Reset Password" />
      </Tabs>

      {/* Login Tab */}
      {tabValue === 0 && (
        <Box>
          {error && (
            <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError(null)}>
              {error}
            </Alert>
          )}

          <Box component="form" onSubmit={handleSubmit}>
            <Grid container spacing={3}>
              <Grid size={{ xs: 12 }}>
                <TextField
                  fullWidth
                  label="Admin Email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="admin@mdc.edu"
                  disabled={loading}
                />
              </Grid>

              <Grid size={{ xs: 12 }}>
                <TextField
                  fullWidth
                  label="Password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  disabled={loading}
                />
              </Grid>

              <Grid size={{ xs: 12 }}>
                <Button
                  type="submit"
                  variant="contained"
                  size="large"
                  fullWidth
                  disabled={loading || !email || !password}
                  sx={{ py: 1.5 }}
                >
                  {loading ? (
                    <>
                      <CircularProgress size={20} sx={{ mr: 1 }} />
                      Signing In...
                    </>
                  ) : (
                    '🚀 Access Admin Panel'
                  )}
                </Button>
              </Grid>
            </Grid>
          </Box>

          <Box sx={{ mt: 3, p: 2, bgcolor: 'grey.50', borderRadius: 2 }}>
            <Typography variant="caption" color="text.secondary">
              <strong>Admin Access Required:</strong> This panel provides access to all system
              management functions including user administration, reports, and system configuration.
            </Typography>
          </Box>
        </Box>
      )}

      {/* Password Reset Tab */}
      {tabValue === 1 && (
        <Box>
          <Typography variant="h6" gutterBottom>
            🔑 Reset Password
          </Typography>
          <Alert severity="info" sx={{ mb: 2 }}>
            Enter your admin email address to receive a password reset link.
          </Alert>

          {resetSuccess && (
            <Alert severity="success" sx={{ mb: 2 }}>
              ✅ Password reset email sent! Check your inbox and spam folder.
              <br />
              💡 The reset link will expire in 24 hours for security.
            </Alert>
          )}

          {resetError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {resetError}
            </Alert>
          )}

          <Box component="form" onSubmit={handlePasswordReset}>
            <Grid container spacing={3}>
              <Grid size={{ xs: 12 }}>
                <TextField
                  fullWidth
                  label="📧 Admin Email Address"
                  type="email"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  required
                  placeholder="admin@mdc.edu"
                  helperText="Enter your registered admin email address"
                  disabled={resetLoading}
                />
              </Grid>

              <Grid size={{ xs: 12 }}>
                <Button
                  type="submit"
                  variant="contained"
                  size="large"
                  fullWidth
                  disabled={resetLoading || !resetEmail}
                  sx={{ py: 1.5 }}
                >
                  {resetLoading ? (
                    <>
                      <CircularProgress size={20} sx={{ mr: 1 }} />
                      Sending...
                    </>
                  ) : (
                    '📧 Send Reset Link'
                  )}
                </Button>
              </Grid>
            </Grid>
          </Box>
        </Box>
      )}
    </Paper>
    </>
  );
}
