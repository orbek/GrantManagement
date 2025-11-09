'use client';

import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Typography,
  LinearProgress,
  Box,
  Alert,
} from '@mui/material';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import AccessTimeIcon from '@mui/icons-material/AccessTime';

interface SessionTimeoutWarningProps {
  open: boolean;
  remainingSeconds: number;
  onStayLoggedIn: () => void;
  onLogout: () => void;
}

export function SessionTimeoutWarning({
  open,
  remainingSeconds,
  onStayLoggedIn,
  onLogout,
}: SessionTimeoutWarningProps) {
  const [timeLeft, setTimeLeft] = useState(remainingSeconds);

  useEffect(() => {
    if (!open) {
      setTimeLeft(remainingSeconds);
      return;
    }

    setTimeLeft(remainingSeconds);

    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          onLogout(); // Auto-logout when time runs out
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [open, remainingSeconds, onLogout]);

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const progress = (timeLeft / remainingSeconds) * 100;

  return (
    <Dialog
      open={open}
      onClose={(_, reason) => {
        // Prevent closing by clicking outside or pressing ESC
        if (reason === 'backdropClick' || reason === 'escapeKeyDown') {
          return;
        }
      }}
      maxWidth="sm"
      fullWidth
      PaperProps={{
        sx: {
          borderTop: '4px solid',
          borderColor: timeLeft <= 30 ? 'error.main' : 'warning.main',
        },
      }}
    >
      <DialogTitle sx={{ pb: 1 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <WarningAmberIcon color={timeLeft <= 30 ? 'error' : 'warning'} />
          <Typography variant="h6" component="span">
            Session Timeout Warning
          </Typography>
        </Box>
      </DialogTitle>

      <DialogContent>
        <Alert severity={timeLeft <= 30 ? 'error' : 'warning'} sx={{ mb: 3 }}>
          Your session is about to expire due to inactivity.
        </Alert>

        <Box sx={{ textAlign: 'center', mb: 3 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1, mb: 2 }}>
            <AccessTimeIcon sx={{ fontSize: 40, color: timeLeft <= 30 ? 'error.main' : 'warning.main' }} />
            <Typography
              variant="h3"
              sx={{
                fontWeight: 'bold',
                color: timeLeft <= 30 ? 'error.main' : 'warning.main',
              }}
            >
              {formatTime(timeLeft)}
            </Typography>
          </Box>

          <LinearProgress
            variant="determinate"
            value={progress}
            color={timeLeft <= 30 ? 'error' : 'warning'}
            sx={{ height: 8, borderRadius: 4 }}
          />
        </Box>

        <Typography variant="body1" color="text.secondary" sx={{ textAlign: 'center' }}>
          Click <strong>Stay Logged In</strong> to continue your session, or{' '}
          <strong>Logout Now</strong> to end your session.
        </Typography>
      </DialogContent>

      <DialogActions sx={{ p: 3, pt: 0 }}>
        <Button
          onClick={onLogout}
          variant="outlined"
          color="error"
          fullWidth
        >
          Logout Now
        </Button>
        <Button
          onClick={onStayLoggedIn}
          variant="contained"
          color="primary"
          fullWidth
          autoFocus
        >
          Stay Logged In
        </Button>
      </DialogActions>
    </Dialog>
  );
}
