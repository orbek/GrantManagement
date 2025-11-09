'use client';

import { useState } from 'react';
import {
  Container,
  Box,
  Typography,
  Button,
  Paper,
  Tabs,
  Tab,
  Card,
  CardContent,
  Chip,
  Grid,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Alert,
  CircularProgress,
  Tooltip,
  IconButton,
} from '@mui/material';
import { TutorLoginForm } from '@/components/forms/TutorLoginForm';
import { SessionLogForm } from '@/components/forms/SessionLogForm';
import { SessionTimeoutWarning } from '@/components/security';
import { useSessionTimeout } from '@/hooks/useSessionTimeout';
import { useQuery } from '@tanstack/react-query';
import { tutorApi } from '@/services/api/tutorApi';
import type { TutorLoginResponse } from '@/types/tutor';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CancelIcon from '@mui/icons-material/Cancel';
import PersonOffIcon from '@mui/icons-material/PersonOff';
import EditIcon from '@mui/icons-material/Edit';

// Helper function to parse date string (YYYY-MM-DD) as local date, not UTC
const parseLocalDate = (dateString: string): Date => {
  const [year, month, day] = dateString.split('-').map(Number);
  return new Date(year, month - 1, day);
};

interface TutorBooking {
  booking_id: string;
  student_emplid: string;
  student_name: string;
  student_email: string;
  student_phone: string;
  session_date: string;
  start_time: string;
  end_time: string;
  duration: number;
  subject: string;
  topic: string;
  status: string;
  student_notes: string;
  tutor_notes: string;
  booking_date: string;
  cancelled_date?: string;
  cancel_reason?: string;
}

export default function TutorSessionPage() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [tutorData, setTutorData] = useState<TutorLoginResponse | null>(null);
  const [activeTab, setActiveTab] = useState(0);

  // Tutor bookings state
  const [statusFilter, setStatusFilter] = useState('all');
  const [updateDialogOpen, setUpdateDialogOpen] = useState(false);
  const [bookingToUpdate, setBookingToUpdate] = useState<TutorBooking | null>(null);
  const [newStatus, setNewStatus] = useState('');
  const [tutorNotes, setTutorNotes] = useState('');
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = (data: TutorLoginResponse) => {
    console.log('Tutor login data received:', data);
    setTutorData(data);
    setIsAuthenticated(true);
  };

  const handleLogout = () => {
    console.log('🚪 Tutor logout');
    setIsAuthenticated(false);
    setTutorData(null);
    setActiveTab(0);
  };

  // Session timeout hook
  const { showWarning, remainingSeconds, stayLoggedIn, logout } = useSessionTimeout({
    timeoutDuration: 30 * 60 * 1000, // 30 minutes
    warningDuration: 5 * 60 * 1000,  // 5 minutes warning
    onTimeout: handleLogout,
    enabled: isAuthenticated,
  });

  // Get tutor bookings
  const { data: bookings = [], isLoading: bookingsLoading, refetch: refetchBookings } = useQuery({
    queryKey: ['tutorBookings', tutorData?.tutor_emplid, statusFilter],
    queryFn: () => tutorApi.getTutorBookings(tutorData?.tutor_emplid || '', undefined, statusFilter),
    enabled: !!tutorData?.tutor_emplid && isAuthenticated,
  });

  const handleUpdateBooking = (booking: TutorBooking) => {
    setBookingToUpdate(booking);
    setNewStatus(booking.status);
    setTutorNotes(booking.tutor_notes || '');
    setUpdateDialogOpen(true);
  };

  const confirmUpdateBooking = async () => {
    if (!bookingToUpdate || !tutorData) return;

    setUpdating(true);
    setError(null);

    try {
      const result = await tutorApi.updateSessionStatus(
        bookingToUpdate.booking_id,
        newStatus,
        tutorNotes,
        tutorData.tutor_name || 'Tutor'
      );

      if (result.status === 'success') {
        setUpdateDialogOpen(false);
        setBookingToUpdate(null);
        setNewStatus('');
        setTutorNotes('');
        // Refresh bookings
        refetchBookings();
      } else {
        setError(result.message || 'Failed to update booking.');
      }
    } catch (err) {
      console.error('Update booking error:', err);
      setError('An error occurred while updating the booking. Please try again.');
    } finally {
      setUpdating(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Scheduled': return 'success';
      case 'Completed': return 'primary';
      case 'Cancelled': return 'error';
      case 'NoShow': return 'warning';
      default: return 'default';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'Scheduled': return <CheckCircleIcon />;
      case 'Completed': return <CheckCircleIcon />;
      case 'Cancelled': return <CancelIcon />;
      case 'NoShow': return <PersonOffIcon />;
      default: return <CheckCircleIcon />;
    }
  };

  if (!isAuthenticated) {
    return (
      <Container maxWidth="sm">
        <Box sx={{ mt: 4 }}>
          <TutorLoginForm onLogin={handleLogin} />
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
      <Container maxWidth="lg">
        <Box sx={{ my: 4 }}>
          {/* Header */}
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              mb: 3,
            }}
          >
            <Typography
              variant="h4"
              component="h1"
              sx={{
                background: 'linear-gradient(45deg, #1e3a5f, #2c5082)',
                backgroundClip: 'text',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                fontWeight: 700,
              }}
            >
              Tutor Session Tracker
            </Typography>
            <Button variant="outlined" onClick={handleLogout}>
            🚪 Logout
          </Button>
        </Box>

        {/* Tutor Info */}
        <Paper sx={{ p: 2, mb: 3, backgroundColor: 'primary.50' }}>
          <Typography variant="body2" color="text.secondary">
            Welcome, <strong>{tutorData?.tutor_name || 'Tutor'}</strong> ({tutorData?.tutor_email})
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Term: <strong>{tutorData?.current_term || 'N/A'}</strong>
          </Typography>
        </Paper>

        {/* Temporary Password Warning */}
        {tutorData?.is_temporary_password && (
          <Paper sx={{ p: 2, mb: 3, backgroundColor: 'warning.light' }}>
            <Typography variant="body2">
              ⚠️ You are using a temporary password. Please change your password after logging your first session.
            </Typography>
          </Paper>
        )}

        {/* Tabs */}
        <Paper sx={{ mb: 3 }}>
          <Tabs
            value={activeTab}
            onChange={(_, newValue) => setActiveTab(newValue)}
            variant="fullWidth"
          >
            <Tab label="📝 Log Session" />
            <Tab label="📅 My Bookings" />
          </Tabs>
        </Paper>

        {/* Tab Content */}
        {activeTab === 0 && (
          <>
            {console.log('Passing tutorData to SessionLogForm:', tutorData)}
            <SessionLogForm tutorData={tutorData || {}} />
          </>
        )}
        {activeTab === 1 && (
          <Box>
            <Typography variant="h5" gutterBottom>
              📅 My Bookings
            </Typography>

            {/* Filter Controls */}
            <Paper sx={{ p: 2, mb: 3 }}>
              <Grid container spacing={2} alignItems="center">
                <Grid size={{ xs: 12, sm: 6, md: 4 }}>
                  <FormControl fullWidth>
                    <InputLabel>Filter by Status</InputLabel>
                    <Select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      label="Filter by Status"
                    >
                      <MenuItem value="all">All Bookings</MenuItem>
                      <MenuItem value="scheduled">Scheduled Only</MenuItem>
                      <MenuItem value="completed">Completed Only</MenuItem>
                      <MenuItem value="cancelled">Cancelled Only</MenuItem>
                      <MenuItem value="noshow">No-Show Only</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
                <Grid size={{ xs: 12, sm: 6, md: 8 }}>
                  <Typography variant="body2" color="text.secondary">
                    Showing {bookings.length} booking(s) for {tutorData?.current_term}
                  </Typography>
                </Grid>
              </Grid>
            </Paper>

            {/* Error Display */}
            {error && (
              <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
                {error}
              </Alert>
            )}

            {/* Bookings List */}
            {bookingsLoading ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
                <CircularProgress />
              </Box>
            ) : bookings.length > 0 ? (
              <Box>
                {bookings.map((booking: TutorBooking) => (
                  <Card key={booking.booking_id} sx={{ mb: 2 }}>
                    <CardContent>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                        <Box>
                          <Typography variant="h6">
                            {booking.student_name}
                          </Typography>
                          <Typography variant="body2" color="text.secondary">
                            {parseLocalDate(booking.session_date).toLocaleDateString()} at {booking.start_time} - {booking.end_time}
                          </Typography>
                          <Typography variant="body2" color="text.secondary">
                            {booking.student_email} • {booking.student_phone}
                          </Typography>
                        </Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Chip
                            icon={getStatusIcon(booking.status)}
                            label={booking.status}
                            color={getStatusColor(booking.status) as any}
                            size="small"
                          />
                          <Tooltip title="Update session status and notes">
                            <IconButton
                              size="small"
                              onClick={() => handleUpdateBooking(booking)}
                            >
                              <EditIcon />
                            </IconButton>
                          </Tooltip>
                        </Box>
                      </Box>

                      {/* Session Details */}
                      <Grid container spacing={2} sx={{ mb: 2 }}>
                        <Grid size={{ xs: 12, sm: 6 }}>
                          <Typography variant="body2" color="text.secondary">
                            <strong>Subject:</strong> {booking.subject || 'Not specified'}
                          </Typography>
                        </Grid>
                        <Grid size={{ xs: 12, sm: 6 }}>
                          <Typography variant="body2" color="text.secondary">
                            <strong>Duration:</strong> {booking.duration} minutes
                          </Typography>
                        </Grid>
                        {booking.topic && (
                          <Grid size={{ xs: 12 }}>
                            <Typography variant="body2" color="text.secondary">
                              <strong>Topic:</strong> {booking.topic}
                            </Typography>
                          </Grid>
                        )}
                      </Grid>

                      {/* Notes */}
                      {(booking.student_notes || booking.tutor_notes) && (
                        <Box sx={{ mt: 1 }}>
                          <Typography variant="body2" color="text.secondary">
                            <strong>Notes:</strong>
                          </Typography>
                          {booking.student_notes && (
                            <Typography variant="body2" sx={{ ml: 2, mt: 0.5 }}>
                              <strong>Student:</strong> {booking.student_notes}
                            </Typography>
                          )}
                          {booking.tutor_notes && (
                            <Typography variant="body2" sx={{ ml: 2, mt: 0.5 }}>
                              <strong>Tutor:</strong> {booking.tutor_notes}
                            </Typography>
                          )}
                        </Box>
                      )}

                      {/* Cancellation Info */}
                      {booking.status === 'Cancelled' && booking.cancel_reason && (
                        <Box sx={{ mt: 1, p: 1, bgcolor: 'error.50', borderRadius: 1 }}>
                          <Typography variant="body2" color="error">
                            <strong>Cancellation Reason:</strong> {booking.cancel_reason}
                          </Typography>
                        </Box>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </Box>
            ) : (
              <Alert severity="info">
                📭 No bookings found with the selected filter. Try changing the status filter or check back later.
              </Alert>
            )}

            {/* Update Session Dialog */}
            <Dialog open={updateDialogOpen} onClose={() => setUpdateDialogOpen(false)} maxWidth="md" fullWidth>
              <DialogTitle>Update Session Status</DialogTitle>
              <DialogContent>
                {bookingToUpdate && (
                  <Box sx={{ mb: 3, p: 2, bgcolor: 'grey.50', borderRadius: 1 }}>
                    <Typography variant="subtitle2" gutterBottom>
                      Session Details:
                    </Typography>
                    <Typography variant="body2">
                      <strong>Student:</strong> {bookingToUpdate.student_name}
                    </Typography>
                    <Typography variant="body2">
                      <strong>Date:</strong> {parseLocalDate(bookingToUpdate.session_date).toLocaleDateString()}
                    </Typography>
                    <Typography variant="body2">
                      <strong>Time:</strong> {bookingToUpdate.start_time} - {bookingToUpdate.end_time}
                    </Typography>
                    <Typography variant="body2">
                      <strong>Subject:</strong> {bookingToUpdate.subject}
                    </Typography>
                  </Box>
                )}

                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <FormControl fullWidth>
                      <InputLabel>Status</InputLabel>
                      <Select
                        value={newStatus}
                        onChange={(e) => setNewStatus(e.target.value)}
                        label="Status"
                      >
                        <MenuItem value="Scheduled">Scheduled</MenuItem>
                        <MenuItem value="Completed">Completed</MenuItem>
                        <MenuItem value="NoShow">No-Show</MenuItem>
                        <MenuItem value="Cancelled">Cancelled</MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>
                  <Grid size={{ xs: 12 }}>
                    <TextField
                      fullWidth
                      label="Tutor Notes"
                      value={tutorNotes}
                      onChange={(e) => setTutorNotes(e.target.value)}
                      multiline
                      rows={3}
                      placeholder="Add notes about the session, student progress, or any observations..."
                    />
                  </Grid>
                </Grid>
              </DialogContent>
              <DialogActions>
                <Button onClick={() => setUpdateDialogOpen(false)} disabled={updating}>
                  Cancel
                </Button>
                <Button
                  onClick={confirmUpdateBooking}
                  variant="contained"
                  disabled={updating || !newStatus}
                  startIcon={updating ? <CircularProgress size={16} /> : <EditIcon />}
                >
                  {updating ? 'Updating...' : 'Update Session'}
                </Button>
              </DialogActions>
            </Dialog>
          </Box>
        )}
      </Box>
    </Container>
    </>
  );
}

