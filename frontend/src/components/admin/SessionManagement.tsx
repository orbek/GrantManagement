'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Button,
  Alert,
  CircularProgress,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  TextField,
  FormControlLabel,
  Switch,
  IconButton,
  Tooltip,
} from '@mui/material';
import { Refresh as RefreshIcon, Delete as DeleteIcon } from '@mui/icons-material';
import { adminApi } from '@/services/api/adminApi';

interface Session {
  session_id: number;
  session_token: string;
  created_at: string;
  expires_at: string;
  last_activity: string;
  ip_address: string;
  user_agent: string;
  device_info: string;
  is_active: boolean;
  revoked_at?: string;
  revoked_by?: string;
  revoke_reason?: string;
}

interface SessionManagementProps {
  adminData: any;
}

export function SessionManagement({ adminData }: SessionManagementProps) {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [activeOnly, setActiveOnly] = useState(true);
  const [revokeDialogOpen, setRevokeDialogOpen] = useState(false);
  const [sessionToRevoke, setSessionToRevoke] = useState<Session | null>(null);
  const [revokeReason, setRevokeReason] = useState('Manual revocation by admin');
  const [searchEmail, setSearchEmail] = useState(adminData?.email || '');

  const loadSessions = useCallback(async () => {
    if (!searchEmail) {
      setError('Please enter a user email address');
      return;
    }

    setLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const response = await adminApi.getUserSessions(searchEmail, activeOnly);

      if (response.status === 'success') {
        setSessions(response.sessions || []);
        setSuccess(`Loaded ${response.count} session(s)`);
      } else {
        setError(response.message || 'Failed to load sessions');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load sessions');
      console.error('Error loading sessions:', err);
    } finally {
      setLoading(false);
    }
  }, [searchEmail, activeOnly]);

  useEffect(() => {
    if (searchEmail) {
      loadSessions();
    }
  }, [searchEmail, activeOnly, loadSessions]);

  const handleRevokeClick = (session: Session) => {
    setSessionToRevoke(session);
    setRevokeDialogOpen(true);
  };

  const handleRevokeConfirm = async () => {
    if (!sessionToRevoke || !adminData?.email) return;

    setLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const response = await adminApi.revokeSession(
        sessionToRevoke.session_token,
        adminData.email,
        revokeReason
      );

      if (response.status === 'success') {
        setSuccess('Session revoked successfully');
        setRevokeDialogOpen(false);
        setSessionToRevoke(null);
        setRevokeReason('Manual revocation by admin');
        // Reload sessions
        await loadSessions();
      } else {
        setError(response.message || 'Failed to revoke session');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to revoke session');
      console.error('Error revoking session:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCleanup = async () => {
    setLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const response = await adminApi.cleanupSessions();

      if (response.status === 'success') {
        setSuccess('Expired sessions cleaned up successfully');
        await loadSessions();
      } else {
        setError(response.message || 'Failed to cleanup sessions');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to cleanup sessions');
      console.error('Error cleaning up sessions:', err);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString: string) => {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    return date.toLocaleString('en-US', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  const isExpired = (expiresAt: string) => {
    return new Date(expiresAt) < new Date();
  };

  return (
    <Card>
      <CardContent>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
          <Typography variant="h5" component="h2">
            Session Management
          </Typography>
          <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
            <FormControlLabel
              control={
                <Switch
                  checked={activeOnly}
                  onChange={(e) => setActiveOnly(e.target.checked)}
                  color="primary"
                />
              }
              label="Active Only"
            />
            <Button
              variant="outlined"
              startIcon={<RefreshIcon />}
              onClick={loadSessions}
              disabled={loading}
            >
              Refresh
            </Button>
            <Button
              variant="outlined"
              color="warning"
              onClick={handleCleanup}
              disabled={loading}
            >
              Cleanup Expired
            </Button>
          </Box>
        </Box>

        <Box sx={{ mb: 3, display: 'flex', gap: 2 }}>
          <TextField
            label="User Email"
            value={searchEmail}
            onChange={(e) => setSearchEmail(e.target.value)}
            fullWidth
            size="small"
            placeholder="Enter user email to view sessions"
          />
          <Button
            variant="contained"
            onClick={loadSessions}
            disabled={loading || !searchEmail}
          >
            Search
          </Button>
        </Box>

        {error && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        {success && (
          <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccess(null)}>
            {success}
          </Alert>
        )}

        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
            <CircularProgress />
          </Box>
        ) : sessions.length === 0 ? (
          <Alert severity="info">
            {searchEmail
              ? 'No sessions found for this user'
              : 'Enter a user email to view sessions'}
          </Alert>
        ) : (
          <TableContainer component={Paper} variant="outlined">
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Session ID</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>IP Address</TableCell>
                  <TableCell>Device</TableCell>
                  <TableCell>Created</TableCell>
                  <TableCell>Last Activity</TableCell>
                  <TableCell>Expires</TableCell>
                  <TableCell>Revoked Info</TableCell>
                  <TableCell align="center">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {sessions.map((session) => (
                  <TableRow
                    key={session.session_id}
                    sx={{
                      '&:hover': { backgroundColor: 'action.hover' },
                      opacity: session.is_active ? 1 : 0.6,
                    }}
                  >
                    <TableCell>
                      <Typography variant="body2" fontFamily="monospace">
                        {session.session_id}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      {session.is_active ? (
                        isExpired(session.expires_at) ? (
                          <Chip label="Expired" color="warning" size="small" />
                        ) : (
                          <Chip label="Active" color="success" size="small" />
                        )
                      ) : (
                        <Chip label="Revoked" color="error" size="small" />
                      )}
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" fontFamily="monospace">
                        {session.ip_address || 'N/A'}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">
                        {session.device_info || 'Unknown'}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">
                        {formatDate(session.created_at)}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">
                        {formatDate(session.last_activity)}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography
                        variant="body2"
                        color={isExpired(session.expires_at) ? 'error' : 'textPrimary'}
                      >
                        {formatDate(session.expires_at)}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      {!session.is_active && (
                        <Box>
                          <Typography variant="caption" display="block">
                            By: {session.revoked_by || 'System'}
                          </Typography>
                          <Typography variant="caption" display="block">
                            Reason: {session.revoke_reason || 'N/A'}
                          </Typography>
                          <Typography variant="caption" display="block">
                            At: {formatDate(session.revoked_at || '')}
                          </Typography>
                        </Box>
                      )}
                    </TableCell>
                    <TableCell align="center">
                      {session.is_active && (
                        <Tooltip title="Revoke Session">
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => handleRevokeClick(session)}
                            disabled={loading}
                          >
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </CardContent>

      {/* Revoke Confirmation Dialog */}
      <Dialog open={revokeDialogOpen} onClose={() => setRevokeDialogOpen(false)}>
        <DialogTitle>Revoke Session</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            Are you sure you want to revoke this session? The user will be logged out immediately.
          </DialogContentText>
          {sessionToRevoke && (
            <Box sx={{ mb: 2, p: 2, bgcolor: 'grey.100', borderRadius: 1 }}>
              <Typography variant="body2">
                <strong>Session ID:</strong> {sessionToRevoke.session_id}
              </Typography>
              <Typography variant="body2">
                <strong>IP Address:</strong> {sessionToRevoke.ip_address}
              </Typography>
              <Typography variant="body2">
                <strong>Device:</strong> {sessionToRevoke.device_info}
              </Typography>
              <Typography variant="body2">
                <strong>Created:</strong> {formatDate(sessionToRevoke.created_at)}
              </Typography>
            </Box>
          )}
          <TextField
            label="Revocation Reason"
            value={revokeReason}
            onChange={(e) => setRevokeReason(e.target.value)}
            fullWidth
            multiline
            rows={2}
            placeholder="Enter reason for revoking this session..."
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRevokeDialogOpen(false)} disabled={loading}>
            Cancel
          </Button>
          <Button onClick={handleRevokeConfirm} color="error" variant="contained" disabled={loading}>
            Revoke Session
          </Button>
        </DialogActions>
      </Dialog>
    </Card>
  );
}
