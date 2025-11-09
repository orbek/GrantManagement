'use client';

import { useState } from 'react';
import {
  Container,
  Box,
  Typography,
  Card,
  CardContent,
  Button,
  TextField,
  Alert,
  CircularProgress,
  Paper,
  Grid,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { eventsApi } from '@/services/api/eventsApi';
import { adminApi } from '@/services/api/adminApi';

export default function EventsAttendancePage() {
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [studentId, setStudentId] = useState('');
  const [selectedEvent, setSelectedEvent] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [studentName, setStudentName] = useState('');
  const [studentEmail, setStudentEmail] = useState('');
  const [fetchingStudentInfo, setFetchingStudentInfo] = useState(false);

  const { data: events, isLoading, refetch } = useQuery({
    queryKey: ['events', selectedDate.toISOString().split('T')[0]],
    queryFn: () => eventsApi.getEventsByDate(selectedDate),
  });

  const handleCheckIn = async (event: any) => {
    if (!studentId || studentId.length !== 10) {
      setError('Please enter a valid 10-digit student ID');
      return;
    }

    setError(null);
    setFetchingStudentInfo(true);

    try {
      // Fetch student name and email information
      const nameInfo = await adminApi.fetchStudentName(studentId);

      if (nameInfo.student_name) {
        setStudentName(nameInfo.student_name);

        // Fetch student email
        try {
          const emailInfo = await adminApi.fetchStudentEmail(studentId);
          setStudentEmail(emailInfo.student_email || '');
        } catch (e) {
          setStudentEmail('');
        }

        setSelectedEvent(event);
        setConfirmDialogOpen(true);
      } else {
        setError('Student not found. Please check the ID and try again.');
      }
    } catch (err) {
      setError('Failed to fetch student information. Please try again.');
    } finally {
      setFetchingStudentInfo(false);
    }
  };

  const handleConfirmAttendance = async () => {
    if (!selectedEvent || !studentId) return;

    setLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const result = await eventsApi.registerAttendance({
        event_id: selectedEvent.event_id,
        student_id: studentId,
      });

      if (result.status === 'success' || result.student_name) {
        setSuccess(
          `✅ ${studentName} (${studentId}) registered for ${selectedEvent.title} successfully!\n` +
          `📧 A confirmation email has been sent to your MDC email address.`
        );
        setStudentId('');
        setStudentName('');
        setStudentEmail('');
        setSelectedEvent(null);
        setConfirmDialogOpen(false);
      } else {
        setError(result.message || 'Failed to register attendance');
        setConfirmDialogOpen(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
      setConfirmDialogOpen(false);
    } finally {
      setLoading(false);
    }
  };

  const handleCancelConfirmation = () => {
    setConfirmDialogOpen(false);
    setStudentName('');
    setStudentEmail('');
  };

  return (
    <Container maxWidth="lg">
      <Box sx={{ my: 4 }}>
        <Typography
          variant="h4"
          gutterBottom
          sx={{
            background: 'linear-gradient(45deg, #1e3a5f, #2c5082)',
            backgroundClip: 'text',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            fontWeight: 700,
          }}
        >
          🎉 Event Attendance
        </Typography>

        <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
          Check in to events by entering your Student ID. You'll receive a confirmation email after checking in.
        </Typography>

        {/* Date Selection */}
        <Paper sx={{ p: 2, mb: 3 }}>
          <TextField
            type="date"
            label="Select Event Date"
            value={selectedDate.toISOString().split('T')[0]}
            onChange={(e) => setSelectedDate(new Date(e.target.value))}
            fullWidth
            InputLabelProps={{ shrink: true }}
          />
        </Paper>

        {/* Alerts */}
        {error && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        {success && (
          <Alert severity="success" sx={{ mb: 2, whiteSpace: 'pre-line' }} onClose={() => setSuccess(null)}>
            {success}
          </Alert>
        )}

        {/* Events List */}
        {isLoading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
            <CircularProgress />
          </Box>
        ) : events && events.length > 0 ? (
          <Grid container spacing={2}>
            {events.map((event: any, index: number) => (
              <Grid size={{ xs: 12, md: 6 }} key={event.event_id || index}>
                <Card>
                  <CardContent>
                    {/* Event Name - Prominently Displayed */}
                    <Typography
                      variant="h5"
                      gutterBottom
                      sx={{
                        fontWeight: 600,
                        color: 'primary.main',
                        mb: 2,
                      }}
                    >
                      {event.title || 'Untitled Event'}
                    </Typography>

                    {/* Event Details */}
                    <Box sx={{ mb: 2 }}>
                      <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
                        👤 <strong>Presenter:</strong> {event.presenter || 'N/A'}
                      </Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
                        🕐 <strong>Time:</strong> {event.time || 'N/A'}
                      </Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
                        📍 <strong>Location:</strong> {event.location || 'N/A'}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        🏷️ <strong>Type:</strong> {event.event_type || 'N/A'}
                      </Typography>
                    </Box>

                    {/* Student ID Input - Always visible per your request */}
                    <Box sx={{ mt: 2 }}>
                      <TextField
                        fullWidth
                        label="Student ID"
                        value={studentId}
                        onChange={(e) => setStudentId(e.target.value.replace(/\D/g, ''))}
                        placeholder="Enter 10-digit Student ID"
                        inputProps={{ maxLength: 10 }}
                        size="small"
                        sx={{ mb: 1 }}
                        onKeyPress={(e) => {
                          if (e.key === 'Enter' && studentId.length === 10) {
                            handleCheckIn(event);
                          }
                        }}
                      />
                      <Button
                        variant="contained"
                        fullWidth
                        size="large"
                        onClick={() => handleCheckIn(event)}
                        disabled={fetchingStudentInfo || studentId.length !== 10}
                      >
                        {fetchingStudentInfo ? <CircularProgress size={20} /> : 'Check In'}
                      </Button>
                    </Box>
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
        ) : (
          <Paper sx={{ p: 4, textAlign: 'center' }}>
            <Typography variant="h6" color="text.secondary" gutterBottom>
              No events scheduled for this date.
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Please select a different date or check back later.
            </Typography>
          </Paper>
        )}
      </Box>

      {/* Confirmation Dialog */}
      <Dialog
        open={confirmDialogOpen}
        onClose={handleCancelConfirmation}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>
          Confirm Attendance
        </DialogTitle>
        <DialogContent>
          <Box sx={{ py: 2 }}>
            <Typography variant="body1" sx={{ mb: 1 }}>
              <strong>Student Name:</strong> {studentName}
            </Typography>
            <Typography variant="body1" sx={{ mb: 1 }}>
              <strong>Student Email:</strong> {studentEmail || 'N/A'}
            </Typography>
            <Typography variant="body1" sx={{ mb: 2 }}>
              <strong>Event:</strong> {selectedEvent?.title} by {selectedEvent?.presenter} at {selectedEvent?.time} ({selectedEvent?.event_type})
            </Typography>

            <Alert severity="info">
              Please verify your information is correct before confirming.
              A confirmation email will be sent to your MDC email address.
            </Alert>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCancelConfirmation}>
            Cancel
          </Button>
          <Button
            onClick={handleConfirmAttendance}
            variant="contained"
            disabled={loading}
          >
            {loading ? <CircularProgress size={20} /> : 'Confirm'}
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
