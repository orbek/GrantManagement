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
  Tabs,
  Tab,
} from '@mui/material';
import { tutorApi } from '@/services/api/tutorApi';
import type { TutorLoginData, TutorLoginResponse } from '@/types/tutor';
import { PasswordChangeModal } from '@/components/security';

interface TutorLoginFormProps {
  onLogin: (data: TutorLoginResponse) => void;
}

export function TutorLoginForm({ onLogin }: TutorLoginFormProps) {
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
  const [loginResult, setLoginResult] = useState<TutorLoginResponse | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      console.log('🔐 Tutor login attempt:', { email });
      const credentials: TutorLoginData = { email, password };
      const result = await tutorApi.login(credentials);

      console.log('Login result:', result);

      if (result.status === 'success') {
        console.log('✅ Tutor login successful:', result);

        // Check if password migration is required
        if (result.password_migration_required || result.is_temporary_password) {
          console.log('⚠️ Password change required');
          setLoginResult(result);
          setCurrentPassword(password); // Store for password change
          setShowPasswordModal(true);
        } else {
          // Normal login - proceed to tutor portal
          onLogin(result);
        }
      } else {
        const errorMsg = result.message || 'Login failed. Please check your credentials.';
        console.error('Login failed:', errorMsg);
        setError(errorMsg);
      }
    } catch (err) {
      console.error('❌ Tutor login error:', err);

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
      const result = await tutorApi.passwordResetRequest(resetEmail);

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
    if (!loginResult || !loginResult.tutor_id) {
      throw new Error('Tutor information not available');
    }

    try {
      console.log('🔐 Changing password for tutor:', loginResult.tutor_id);

      await tutorApi.changePassword(
        loginResult.tutor_id,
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
        userEmail={loginResult?.tutor_email || email}
        requireCurrentPassword={false}
        title={loginResult?.is_temporary_password ? 'Set Your Password' : 'Password Update Required'}
        description={
          loginResult?.is_temporary_password
            ? 'Welcome! Please set your permanent password to continue.'
            : 'For security reasons, you must update your password to continue using the system.'
        }
      />
    <Paper elevation={3} sx={{ p: 4 }}>
      <Typography variant="h4" gutterBottom>
        👨‍🏫 Tutor Login
      </Typography>
      <Typography variant="body2" color="text.secondary" paragraph>
        Please log in with your @mymdc.net credentials to access the tutor portal
      </Typography>

      <Tabs value={tabValue} onChange={(_, newValue) => setTabValue(newValue)} sx={{ mb: 3 }}>
        <Tab label="🔐 Login" />
        <Tab label="🔑 Reset Password" />
      </Tabs>

      {/* Login Tab */}
      {tabValue === 0 && (
        <Box>
          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}

          <Box component="form" onSubmit={handleSubmit}>
            <TextField
              fullWidth
              label="📧 Email Address"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              margin="normal"
              autoComplete="email"
              placeholder="your.name@mymdc.net"
              helperText="Enter your @mymdc.net email address"
            />

            <TextField
              fullWidth
              label="🔑 Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              margin="normal"
              autoComplete="current-password"
            />

            <Button
              type="submit"
              fullWidth
              variant="contained"
              size="large"
              disabled={loading}
              sx={{ mt: 3 }}
            >
              {loading ? <CircularProgress size={24} /> : '🚀 Login'}
            </Button>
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
            Enter your @mymdc.net email address to receive a password reset link.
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
            <TextField
              fullWidth
              label="📧 Email Address"
              type="email"
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
              required
              margin="normal"
              placeholder="your.name@mymdc.net"
              helperText="Enter your registered @mymdc.net email address"
            />

            <Button
              type="submit"
              fullWidth
              variant="contained"
              size="large"
              disabled={resetLoading}
              sx={{ mt: 3 }}
            >
              {resetLoading ? <CircularProgress size={24} /> : '📧 Send Reset Link'}
            </Button>
          </Box>
        </Box>
      )}
    </Paper>
    </>
  );
}

