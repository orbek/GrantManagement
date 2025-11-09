'use client';

import { useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Button,
  Alert,
  Box,
  Typography,
  LinearProgress,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  IconButton,
  InputAdornment,
} from '@mui/material';
import {
  CheckCircle as CheckCircleIcon,
  Cancel as CancelIcon,
  Visibility as VisibilityIcon,
  VisibilityOff as VisibilityOffIcon,
  Lock as LockIcon,
} from '@mui/icons-material';

interface PasswordChangeModalProps {
  open: boolean;
  onClose?: () => void;
  onPasswordChanged: (newPassword: string) => Promise<void>;
  userEmail: string;
  requireCurrentPassword?: boolean;
  currentPasswordHash?: string;
  title?: string;
  description?: string;
}

interface PasswordRequirement {
  label: string;
  test: (password: string) => boolean;
}

const PASSWORD_REQUIREMENTS: PasswordRequirement[] = [
  {
    label: 'At least 8 characters long',
    test: (pwd) => pwd.length >= 8,
  },
  {
    label: 'Contains at least one uppercase letter (A-Z)',
    test: (pwd) => /[A-Z]/.test(pwd),
  },
  {
    label: 'Contains at least one lowercase letter (a-z)',
    test: (pwd) => /[a-z]/.test(pwd),
  },
  {
    label: 'Contains at least one digit (0-9)',
    test: (pwd) => /[0-9]/.test(pwd),
  },
  {
    label: 'Contains at least one symbol (!@#$%^&* etc.)',
    test: (pwd) => /[!@#$%^&*()_+\-=\[\]{};:'",.<>?/\\|`~]/.test(pwd),
  },
];

export function PasswordChangeModal({
  open,
  onClose,
  onPasswordChanged,
  userEmail,
  requireCurrentPassword = false,
  currentPasswordHash,
  title = 'Password Update Required',
  description = 'For security reasons, you must update your password to continue using the system.',
}: PasswordChangeModalProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Calculate password strength
  const calculateStrength = (password: string): number => {
    if (!password) return 0;
    const passed = PASSWORD_REQUIREMENTS.filter((req) => req.test(password)).length;
    return (passed / PASSWORD_REQUIREMENTS.length) * 100;
  };

  const strength = calculateStrength(newPassword);
  const strengthColor =
    strength === 100 ? 'success' : strength >= 60 ? 'warning' : 'error';
  const strengthLabel =
    strength === 100 ? 'Strong' : strength >= 60 ? 'Fair' : 'Weak';

  // Check if all requirements are met
  const allRequirementsMet = PASSWORD_REQUIREMENTS.every((req) =>
    req.test(newPassword)
  );

  // Check if passwords match
  const passwordsMatch = newPassword === confirmPassword && confirmPassword !== '';

  // Check if form is valid
  const isFormValid =
    allRequirementsMet &&
    passwordsMatch &&
    (!requireCurrentPassword || currentPassword !== '') &&
    newPassword !== currentPassword;

  const handleSubmit = async () => {
    setError(null);

    // Validation
    if (!allRequirementsMet) {
      setError('Password does not meet all requirements');
      return;
    }

    if (!passwordsMatch) {
      setError('Passwords do not match');
      return;
    }

    if (requireCurrentPassword && !currentPassword) {
      setError('Current password is required');
      return;
    }

    if (newPassword === currentPassword) {
      setError('New password must be different from current password');
      return;
    }

    setLoading(true);

    try {
      await onPasswordChanged(newPassword);

      // Clear form on success
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setError(err.message || 'Failed to change password. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    if (!loading && onClose) {
      onClose();
    }
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="sm"
      fullWidth
      disableEscapeKeyDown={!onClose}
    >
      <DialogTitle>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <LockIcon color="primary" />
          {title}
        </Box>
      </DialogTitle>

      <DialogContent>
        <Box sx={{ mb: 2 }}>
          <Alert severity="warning" sx={{ mb: 2 }}>
            {description}
          </Alert>

          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Account: <strong>{userEmail}</strong>
          </Typography>

          {/* Current Password (if required) */}
          {requireCurrentPassword && (
            <TextField
              fullWidth
              type={showCurrentPassword ? 'text' : 'password'}
              label="Current Password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              disabled={loading}
              margin="normal"
              required
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                      edge="end"
                      disabled={loading}
                    >
                      {showCurrentPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />
          )}

          {/* New Password */}
          <TextField
            fullWidth
            type={showNewPassword ? 'text' : 'password'}
            label="New Password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            disabled={loading}
            margin="normal"
            required
            error={newPassword !== '' && !allRequirementsMet}
            InputProps={{
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    edge="end"
                    disabled={loading}
                  >
                    {showNewPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                  </IconButton>
                </InputAdornment>
              ),
            }}
          />

          {/* Password Strength Indicator */}
          {newPassword && (
            <Box sx={{ mt: 1, mb: 2 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                <Typography variant="caption" color="text.secondary">
                  Password Strength:
                </Typography>
                <Typography
                  variant="caption"
                  color={strengthColor === 'success' ? 'success.main' : strengthColor === 'warning' ? 'warning.main' : 'error.main'}
                  fontWeight="bold"
                >
                  {strengthLabel}
                </Typography>
              </Box>
              <LinearProgress
                variant="determinate"
                value={strength}
                color={strengthColor}
                sx={{ height: 8, borderRadius: 1 }}
              />
            </Box>
          )}

          {/* Confirm Password */}
          <TextField
            fullWidth
            type={showConfirmPassword ? 'text' : 'password'}
            label="Confirm New Password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            disabled={loading}
            margin="normal"
            required
            error={confirmPassword !== '' && !passwordsMatch}
            helperText={
              confirmPassword !== '' && !passwordsMatch
                ? 'Passwords do not match'
                : ''
            }
            InputProps={{
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    edge="end"
                    disabled={loading}
                  >
                    {showConfirmPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                  </IconButton>
                </InputAdornment>
              ),
            }}
          />

          {/* Password Requirements */}
          <Box sx={{ mt: 3 }}>
            <Typography variant="subtitle2" gutterBottom>
              Password Requirements:
            </Typography>
            <List dense>
              {PASSWORD_REQUIREMENTS.map((req, index) => {
                const isMet = req.test(newPassword);
                return (
                  <ListItem key={index} sx={{ py: 0.5 }}>
                    <ListItemIcon sx={{ minWidth: 36 }}>
                      {isMet ? (
                        <CheckCircleIcon color="success" fontSize="small" />
                      ) : (
                        <CancelIcon color="disabled" fontSize="small" />
                      )}
                    </ListItemIcon>
                    <ListItemText
                      primary={req.label}
                      primaryTypographyProps={{
                        variant: 'body2',
                        color: isMet ? 'text.primary' : 'text.disabled',
                      }}
                    />
                  </ListItem>
                );
              })}
            </List>
          </Box>

          {/* Error Message */}
          {error && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {error}
            </Alert>
          )}
        </Box>
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2 }}>
        {onClose && (
          <Button onClick={handleClose} disabled={loading}>
            Cancel
          </Button>
        )}
        <Button
          onClick={handleSubmit}
          variant="contained"
          disabled={!isFormValid || loading}
          sx={{ minWidth: 120 }}
        >
          {loading ? 'Updating...' : 'Update Password'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
