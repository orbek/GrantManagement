'use client';

import { useState, useEffect } from 'react';
import {
  Container,
  Box,
  Typography,
  Card,
  CardContent,
  Button,
  Alert,
  CircularProgress,
  Paper,
  Grid,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  RadioGroup,
  FormControlLabel,
  Radio,
  Tabs,
  Tab,
  Chip,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Checkbox,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  IconButton,
  Tooltip,
} from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import CancelIcon from '@mui/icons-material/Cancel';
import EditIcon from '@mui/icons-material/Edit';
import { useQuery } from '@tanstack/react-query';
import { studentApi } from '@/services/api/studentApi';

// Helper function to parse date string (YYYY-MM-DD) as local date, not UTC
const parseLocalDate = (dateString: string): Date => {
  const [year, month, day] = dateString.split('-').map(Number);
  return new Date(year, month - 1, day);
};

interface StudentData {
  emplid: string;
  name: string;
  email: string;
}

interface Tutor {
  emplid: string;
  name: string;
  course_codes: string;
}

interface TimeSlot {
  start_time: string;
  end_time: string;
}

interface Booking {
  booking_id: string;
  tutor_name: string;
  subject: string;
  status: string;
  session_date: string;
  start_time: string;
  end_time: string;
  duration: string;
  topic: string;
  student_notes: string;
  tutor_notes: string;
}

export default function TutorBookingPage() {
  const [studentId, setStudentId] = useState('');
  const [studentEmail, setStudentEmail] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [studentData, setStudentData] = useState<StudentData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState(0);

  // Booking form state
  const [selectedDate, setSelectedDate] = useState<Date | null>(new Date());
  const [selectedTerm, setSelectedTerm] = useState('');
  const [selectedTutor, setSelectedTutor] = useState<Tutor | null>(null);
  const [selectedDuration, setSelectedDuration] = useState(60);
  const [availableSlots, setAvailableSlots] = useState<TimeSlot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<TimeSlot | null>(null);
  const [subject, setSubject] = useState('');
  const [topic, setTopic] = useState('');
  const [studentNotes, setStudentNotes] = useState('');
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [bookingSuccess, setBookingSuccess] = useState(false);

  // Cancel dialog state
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [bookingToCancel, setBookingToCancel] = useState<Booking | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  // Get term from date
  const getTermFromDate = (date: Date): string => {
    const month = date.getMonth() + 1; // getMonth() returns 0-11
    const year = date.getFullYear();
    
    if (8 <= month && month <= 12) {
      return `Fall ${year}`;
    } else if (1 <= month && month <= 4) {
      return `Spring ${year}`;
    } else {
      return `Summer ${year}`;
    }
  };

  // Update term when date changes
  useEffect(() => {
    if (selectedDate) {
      setSelectedTerm(getTermFromDate(selectedDate));
    }
  }, [selectedDate]);

  const handleStudentLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    if (!studentId || !studentEmail || studentId.length !== 10 || !/^\d+$/.test(studentId)) {
      setError('Please enter a valid 10-digit student ID and your MDC email address.');
      setLoading(false);
      return;
    }

    try {
      // Validate student exists with matching email
      const validationResult = await studentApi.validateStudent(studentId);
      
      if (validationResult.status === 'success') {
        const dbStudentEmail = validationResult.student_email?.trim().toLowerCase();
        const dbStudentName = validationResult.student_name?.trim();
        const inputEmail = studentEmail.trim().toLowerCase();
        
        if (dbStudentEmail && dbStudentName && dbStudentEmail === inputEmail) {
          setStudentData({
            emplid: studentId,
            name: dbStudentName,
            email: dbStudentEmail
          });
          setIsAuthenticated(true);
        } else if (!dbStudentEmail || !dbStudentName) {
          setError('Student information incomplete. Please contact support.');
        } else {
          setError('Email mismatch. Please enter the email address associated with your student ID.');
        }
      } else {
        setError('Student ID not found in the system. Please verify your ID or contact support.');
      }
    } catch (err) {
      console.error('Student validation error:', err);
      setError('Unable to validate student information. Please try again or contact support.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    setStudentData(null);
    setStudentId('');
    setStudentEmail('');
    setError(null);
    setActiveTab(0);
    setBookingSuccess(false);
  };

  // Get available tutors
  const { data: tutors = [], isLoading: tutorsLoading } = useQuery({
    queryKey: ['tutors', selectedTerm],
    queryFn: () => studentApi.getAvailableTutors(selectedTerm),
    enabled: !!selectedTerm && isAuthenticated,
  });

  // Get available time slots when tutor and date are selected
  const { data: timeSlots = [], isLoading: slotsLoading } = useQuery({
    queryKey: ['timeSlots', selectedTutor?.emplid, selectedDate, selectedDuration, selectedTerm],
    queryFn: () => {
      if (!selectedTutor || !selectedDate) return Promise.resolve([]);
      const dateStr = selectedDate.toISOString().split('T')[0];
      return studentApi.getAvailableTimeSlots(selectedTutor.emplid, dateStr, selectedDuration, selectedTerm);
    },
    enabled: !!selectedTutor && !!selectedDate && isAuthenticated,
  });

  // Get student bookings
  const { data: bookings = [], isLoading: bookingsLoading, refetch: refetchBookings } = useQuery({
    queryKey: ['bookings', studentData?.emplid],
    queryFn: () => studentApi.getStudentBookings(studentData?.emplid || ''),
    enabled: !!studentData?.emplid && isAuthenticated,
  });

  const handleBookSession = async () => {
    if (!selectedTutor || !selectedSlot || !subject || !topic || !agreeTerms) {
      setError('Please fill in all required fields and agree to the terms.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const bookingData = {
        tutor_emplid: selectedTutor.emplid,
        student_emplid: studentData!.emplid,
        session_date: selectedDate!.toISOString().split('T')[0],
        start_time: selectedSlot.start_time,
        duration: selectedDuration,
        subject: subject,
        topic: topic,
        student_notes: studentNotes,
        term: selectedTerm,
      };

      const result = await studentApi.bookSession(bookingData);
      
      if (result.status === 'success') {
        setBookingSuccess(true);
        // Reset form
        setSelectedTutor(null);
        setSelectedSlot(null);
        setSubject('');
        setTopic('');
        setStudentNotes('');
        setAgreeTerms(false);
        // Refresh bookings
        refetchBookings();
      } else {
        setError(result.message || 'Failed to book session.');
      }
    } catch (err) {
      console.error('Booking error:', err);
      setError('An error occurred while booking the session. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleCancelBooking = (booking: Booking) => {
    setBookingToCancel(booking);
    setCancelReason('');
    setCancelDialogOpen(true);
  };

  const confirmCancelBooking = async () => {
    if (!bookingToCancel || !studentData) return;

    setCancelling(true);
    try {
      const result = await studentApi.cancelBooking(
        bookingToCancel.booking_id,
        studentData.emplid,
        cancelReason
      );

      if (result.status === 'success') {
        setCancelDialogOpen(false);
        setBookingToCancel(null);
        setCancelReason('');
        // Refresh bookings
        refetchBookings();
        setError(null);
      } else {
        setError(result.message || 'Failed to cancel booking.');
      }
    } catch (err) {
      console.error('Cancel booking error:', err);
      setError('An error occurred while cancelling the booking. Please try again.');
    } finally {
      setCancelling(false);
    }
  };

  const canCancelBooking = (booking: Booking): boolean => {
    if (booking.status !== 'Scheduled') return false;
    
    // Check if session is more than 24 hours away
    try {
      const sessionDate = parseLocalDate(booking.session_date);
      const sessionTime = booking.start_time.split(':');
      const sessionDateTime = new Date(sessionDate);
      sessionDateTime.setHours(parseInt(sessionTime[0]), parseInt(sessionTime[1]), 0, 0);
      
      const now = new Date();
      const hoursUntilSession = (sessionDateTime.getTime() - now.getTime()) / (1000 * 60 * 60);
      
      return hoursUntilSession > 24;
    } catch (error) {
      console.error('Error checking cancellation eligibility:', error);
      return false;
    }
  };

  if (!isAuthenticated) {
    return (
      <Container maxWidth="md">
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
            📚 Student Login
          </Typography>
          <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
            Please enter your student ID and MDC email to access the booking system.
          </Typography>

          <Paper sx={{ p: 4 }}>
            <Box component="form" onSubmit={handleStudentLogin}>
              <Grid container spacing={2}>
                <Grid size={{ xs: 12 }}>
                  <TextField
                    fullWidth
                    label="Student ID"
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    placeholder="Enter your 10-digit student ID"
                    inputProps={{ maxLength: 10 }}
                    required
                  />
                </Grid>
                <Grid size={{ xs: 12 }}>
                  <TextField
                    fullWidth
                    label="Student Email"
                    type="email"
                    value={studentEmail}
                    onChange={(e) => setStudentEmail(e.target.value)}
                    placeholder="Enter your MDC student email"
                    required
                  />
                </Grid>
                <Grid size={{ xs: 12 }}>
                  <Button
                    type="submit"
                    variant="contained"
                    size="large"
                    fullWidth
                    disabled={loading}
                  >
                    {loading ? <CircularProgress size={24} /> : 'Login'}
                  </Button>
                </Grid>
              </Grid>
            </Box>

            {error && (
              <Alert severity="error" sx={{ mt: 2 }}>
                {error}
              </Alert>
            )}
          </Paper>
        </Box>
      </Container>
    );
  }

  return (
    <LocalizationProvider dateAdapter={AdapterDateFns}>
      <Container maxWidth="lg">
        <Box sx={{ my: 4 }}>
          {/* Header */}
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
            <Box>
              <Typography variant="h4" gutterBottom>
                📚 Tutor Booking
              </Typography>
              <Typography variant="body1" color="text.secondary">
                Welcome, {studentData?.name} (ID: {studentData?.emplid})
              </Typography>
            </Box>
            <Button variant="outlined" onClick={handleLogout}>
              🚪 Logout
            </Button>
          </Box>

          {/* Tabs */}
          <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}>
            <Tabs value={activeTab} onChange={(e, newValue) => setActiveTab(newValue)}>
              <Tab label="📅 Book New Session" />
              <Tab label="📋 My Bookings" />
            </Tabs>
          </Box>

          {/* Tab Content */}
          {activeTab === 0 && (
            <Box>
              {bookingSuccess && (
                <Alert severity="success" sx={{ mb: 3 }}>
                  🎉 Session booked successfully! A confirmation email will be sent to your MDC email address.
                </Alert>
              )}

              <Paper sx={{ p: 4 }}>
                <Typography variant="h5" gutterBottom>
                  📅 Book a New Session
                </Typography>

                {/* Date Selection */}
                <Box sx={{ mb: 3 }}>
                  <Typography variant="h6" gutterBottom>
                    Select Date
                  </Typography>
                  <DatePicker
                    label="Session Date"
                    value={selectedDate}
                    onChange={(newValue) => setSelectedDate(newValue)}
                    minDate={new Date()}
                    maxDate={new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)} // 14 days from now
                    slotProps={{
                      textField: {
                        fullWidth: true,
                        helperText: "Select the date for your tutoring session (up to 14 days in advance)"
                      }
                    }}
                  />
                  {selectedTerm && (
                    <Alert severity="info" sx={{ mt: 1 }}>
                      📚 Academic Term: {selectedTerm} (automatically determined from date)
                    </Alert>
                  )}
                </Box>

                {/* Tutor Selection */}
                <Box sx={{ mb: 3 }}>
                  <Typography variant="h6" gutterBottom>
                    Select Tutor
                  </Typography>
                  {tutorsLoading ? (
                    <CircularProgress />
                  ) : tutors.length > 0 ? (
                    <FormControl fullWidth>
                      <InputLabel>Tutor</InputLabel>
                      <Select
                        value={selectedTutor?.emplid || ''}
                        onChange={(e) => {
                          const tutor = tutors.find(t => t.emplid === e.target.value);
                          setSelectedTutor(tutor || null);
                          setSelectedSlot(null); // Reset slot when tutor changes
                        }}
                        label="Tutor"
                      >
                        {tutors.map((tutor) => (
                          <MenuItem key={tutor.emplid} value={tutor.emplid}>
                            {tutor.name} {tutor.course_codes && `- ${tutor.course_codes}`}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  ) : (
                    <Alert severity="warning">
                      No tutors with availability found for the selected term.
                    </Alert>
                  )}
                </Box>

                {/* Duration Selection */}
                <Box sx={{ mb: 3 }}>
                  <Typography variant="h6" gutterBottom>
                    Session Duration
                  </Typography>
                  <RadioGroup
                    value={selectedDuration}
                    onChange={(e) => setSelectedDuration(Number(e.target.value))}
                    row
                  >
                    <FormControlLabel value={30} control={<Radio />} label="30 minutes" />
                    <FormControlLabel value={60} control={<Radio />} label="60 minutes" />
                  </RadioGroup>
                </Box>

                {/* Time Slot Selection */}
                {selectedTutor && selectedDate && (
                  <Box sx={{ mb: 3 }}>
                    <Typography variant="h6" gutterBottom>
                      Select Time Slot
                    </Typography>
                    {slotsLoading ? (
                      <CircularProgress />
                    ) : timeSlots.length > 0 ? (
                      <FormControl fullWidth>
                        <InputLabel>Available Times</InputLabel>
                        <Select
                          value={selectedSlot ? `${selectedSlot.start_time}-${selectedSlot.end_time}` : ''}
                          onChange={(e) => {
                            const [startTime, endTime] = e.target.value.split('-');
                            setSelectedSlot({ start_time: startTime, end_time: endTime });
                          }}
                          label="Available Times"
                        >
                          {timeSlots.map((slot, index) => (
                            <MenuItem key={index} value={`${slot.start_time}-${slot.end_time}`}>
                              {slot.start_time} - {slot.end_time}
                            </MenuItem>
                          ))}
                        </Select>
                      </FormControl>
                    ) : (
                      <Alert severity="warning">
                        No time slots available for the selected date and duration.
                      </Alert>
                    )}
                  </Box>
                )}

                {/* Session Details Form */}
                {selectedSlot && (
                  <Box sx={{ mb: 3 }}>
                    <Typography variant="h6" gutterBottom>
                      Session Details
                    </Typography>
                    <Grid container spacing={2}>
                      <Grid size={{ xs: 12 }}>
                        <TextField
                          fullWidth
                          label="Subject/Course"
                          value={subject}
                          onChange={(e) => setSubject(e.target.value)}
                          placeholder="e.g., MAT1033, CHM1045"
                          required
                        />
                      </Grid>
                      <Grid size={{ xs: 12 }}>
                        <TextField
                          fullWidth
                          label="Topic/Area of Focus"
                          value={topic}
                          onChange={(e) => setTopic(e.target.value)}
                          placeholder="Describe what you'd like help with..."
                          multiline
                          rows={3}
                          required
                        />
                      </Grid>
                      <Grid size={{ xs: 12 }}>
                        <TextField
                          fullWidth
                          label="Additional Notes (Optional)"
                          value={studentNotes}
                          onChange={(e) => setStudentNotes(e.target.value)}
                          placeholder="Any specific questions or materials to bring..."
                          multiline
                          rows={2}
                        />
                      </Grid>
                    </Grid>
                  </Box>
                )}

                {/* Booking Summary */}
                {selectedTutor && selectedSlot && (
                  <Box sx={{ mb: 3 }}>
                    <Typography variant="h6" gutterBottom>
                      Booking Summary
                    </Typography>
                    <Card variant="outlined">
                      <CardContent>
                        <Grid container spacing={2}>
                          <Grid size={{ xs: 12, sm: 6 }}>
                            <Typography variant="body2" color="text.secondary">Tutor</Typography>
                            <Typography variant="body1">{selectedTutor.name}</Typography>
                          </Grid>
                          <Grid size={{ xs: 12, sm: 6 }}>
                            <Typography variant="body2" color="text.secondary">Date</Typography>
                            <Typography variant="body1">
                              {selectedDate?.toLocaleDateString('en-US', { 
                                weekday: 'long', 
                                year: 'numeric', 
                                month: 'long', 
                                day: 'numeric' 
                              })}
                            </Typography>
                          </Grid>
                          <Grid size={{ xs: 12, sm: 6 }}>
                            <Typography variant="body2" color="text.secondary">Time</Typography>
                            <Typography variant="body1">
                              {selectedSlot.start_time} - {selectedSlot.end_time}
                            </Typography>
                          </Grid>
                          <Grid size={{ xs: 12, sm: 6 }}>
                            <Typography variant="body2" color="text.secondary">Duration</Typography>
                            <Typography variant="body1">{selectedDuration} minutes</Typography>
                          </Grid>
                          {subject && (
                            <Grid size={{ xs: 12 }}>
                              <Typography variant="body2" color="text.secondary">Subject</Typography>
                              <Typography variant="body1">{subject}</Typography>
                            </Grid>
                          )}
                        </Grid>
                      </CardContent>
                    </Card>
                  </Box>
                )}

                {/* Terms and Conditions */}
                <Box sx={{ mb: 3 }}>
                  <Accordion>
                    <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                      <Typography variant="h6">📋 Terms and Conditions</Typography>
                    </AccordionSummary>
                    <AccordionDetails>
                      <Typography variant="body2" component="div">
                        <strong>By booking this tutoring session, you agree to the following terms:</strong>
                        <br /><br />
                        <strong>🕐 Attendance & Punctuality:</strong>
                        <br />- You are responsible for showing up at your scheduled time
                        <br />- Arrive on time and prepared with necessary materials
                        <br />- Late arrivals may result in shortened sessions
                        <br /><br />
                        <strong>📞 Cancellation Policy:</strong>
                        <br />- If anything changes, cancel the session through this system immediately
                        <br />- Provide at least 24 hours notice when possible
                        <br />- Contact your tutor directly if you need to cancel with short notice
                        <br /><br />
                        <strong>📚 Session Guidelines:</strong>
                        <br />- Come prepared with specific questions or topics to discuss
                        <br />- Actively participate in the learning process
                        <br />- Respect your tutor's time and expertise
                        <br />- Follow all campus and STEM PACTS policies
                        <br /><br />
                        <strong>🚫 No-Show Policy:</strong>
                        <br />- Repeated no-shows may affect your future booking privileges
                        <br />- Emergency situations will be considered on a case-by-case basis
                        <br /><br />
                        <strong>📧 Communication:</strong>
                        <br />- Check your MDC email for confirmation and reminders
                        <br />- Contact your tutor if you have questions about the session
                        <br />- Report any issues to the STEM PACTS tutoring center
                      </Typography>
                    </AccordionDetails>
                  </Accordion>
                </Box>

                {/* Agreement Checkbox */}
                <Box sx={{ mb: 3 }}>
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={agreeTerms}
                        onChange={(e) => setAgreeTerms(e.target.checked)}
                      />
                    }
                    label="✅ I have read and agree to the tutoring session terms and conditions"
                  />
                </Box>

                {/* Submit Button */}
                <Button
                  variant="contained"
                  size="large"
                  fullWidth
                  onClick={handleBookSession}
                  disabled={loading || !selectedTutor || !selectedSlot || !subject || !topic || !agreeTerms}
                >
                  {loading ? <CircularProgress size={24} /> : '🎯 Book Session'}
                </Button>

                {error && (
                  <Alert severity="error" sx={{ mt: 2 }}>
                    {error}
                  </Alert>
                )}
              </Paper>
            </Box>
          )}

          {/* My Bookings Tab */}
          {activeTab === 1 && (
            <Box>
              <Typography variant="h5" gutterBottom>
                📋 My Bookings
              </Typography>
              
              {bookingsLoading ? (
                <CircularProgress />
              ) : bookings.length > 0 ? (
                <Box>
                  <Typography variant="body1" sx={{ mb: 2 }}>
                    Found {bookings.length} booking(s)
                  </Typography>
                  {bookings.map((booking: Booking) => (
                    <Card key={booking.booking_id} sx={{ mb: 2 }}>
                      <CardContent>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                          <Box>
                            <Typography variant="h6">
                              {booking.tutor_name} - {booking.subject || 'No subject'}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                              {parseLocalDate(booking.session_date).toLocaleDateString()} at {booking.start_time} - {booking.end_time}
                            </Typography>
                          </Box>
                          <Chip
                            label={booking.status}
                            color={
                              booking.status === 'Scheduled' ? 'success' :
                              booking.status === 'Completed' ? 'primary' :
                              booking.status === 'Cancelled' ? 'error' : 'default'
                            }
                          />
                        </Box>
                        
                        {booking.topic && (
                          <Typography variant="body2" sx={{ mb: 1 }}>
                            <strong>Topic:</strong> {booking.topic}
                          </Typography>
                        )}
                        
                        {(booking.student_notes || booking.tutor_notes) && (
                          <Box sx={{ mt: 1 }}>
                            <Typography variant="body2" color="text.secondary">
                              <strong>Notes:</strong>
                            </Typography>
                            {booking.student_notes && (
                              <Typography variant="body2" sx={{ ml: 2 }}>
                                <strong>Your Notes:</strong> {booking.student_notes}
                              </Typography>
                            )}
                            {booking.tutor_notes && (
                              <Typography variant="body2" sx={{ ml: 2 }}>
                                <strong>Tutor Notes:</strong> {booking.tutor_notes}
                              </Typography>
                            )}
                          </Box>
                        )}

                        {/* Action Buttons */}
                        {booking.status === 'Scheduled' && (
                          <Box sx={{ mt: 2, display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
                            {canCancelBooking(booking) ? (
                              <Tooltip title="Cancel this booking">
                                <Button
                                  variant="outlined"
                                  color="error"
                                  size="small"
                                  startIcon={<CancelIcon />}
                                  onClick={() => handleCancelBooking(booking)}
                                >
                                  Cancel
                                </Button>
                              </Tooltip>
                            ) : (
                              <Tooltip title="Cannot cancel - session is within 24 hours or has passed">
                                <span>
                                  <Button
                                    variant="outlined"
                                    color="error"
                                    size="small"
                                    startIcon={<CancelIcon />}
                                    disabled
                                  >
                                    Cancel
                                  </Button>
                                </span>
                              </Tooltip>
                            )}
                            
                            <Tooltip title="Edit booking (coming soon)">
                              <span>
                                <Button
                                  variant="outlined"
                                  color="primary"
                                  size="small"
                                  startIcon={<EditIcon />}
                                  disabled
                                >
                                  Edit
                                </Button>
                              </span>
                            </Tooltip>
                          </Box>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </Box>
              ) : (
                <Alert severity="info">
                  📭 No bookings found. Ready to book your first session? Use the 'Book New Session' tab above!
                </Alert>
              )}
            </Box>
          )}
        </Box>

        {/* Cancel Confirmation Dialog */}
        <Dialog open={cancelDialogOpen} onClose={() => setCancelDialogOpen(false)} maxWidth="sm" fullWidth>
          <DialogTitle>Cancel Booking</DialogTitle>
          <DialogContent>
            <Typography variant="body1" sx={{ mb: 2 }}>
              Are you sure you want to cancel this booking?
            </Typography>
            
            {bookingToCancel && (
              <Box sx={{ mb: 2, p: 2, bgcolor: 'grey.50', borderRadius: 1 }}>
                <Typography variant="subtitle2" gutterBottom>
                  Booking Details:
                </Typography>
                <Typography variant="body2">
                  <strong>Tutor:</strong> {bookingToCancel.tutor_name}
                </Typography>
                <Typography variant="body2">
                  <strong>Date:</strong> {parseLocalDate(bookingToCancel.session_date).toLocaleDateString()}
                </Typography>
                <Typography variant="body2">
                  <strong>Time:</strong> {bookingToCancel.start_time} - {bookingToCancel.end_time}
                </Typography>
                {bookingToCancel.subject && (
                  <Typography variant="body2">
                    <strong>Subject:</strong> {bookingToCancel.subject}
                  </Typography>
                )}
              </Box>
            )}

            <TextField
              fullWidth
              label="Reason for cancellation (optional)"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              multiline
              rows={3}
              placeholder="Please provide a reason for cancelling this session..."
            />
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setCancelDialogOpen(false)} disabled={cancelling}>
              Keep Booking
            </Button>
            <Button
              onClick={confirmCancelBooking}
              color="error"
              variant="contained"
              disabled={cancelling}
              startIcon={cancelling ? <CircularProgress size={16} /> : <CancelIcon />}
            >
              {cancelling ? 'Cancelling...' : 'Cancel Booking'}
            </Button>
          </DialogActions>
        </Dialog>
      </Container>
    </LocalizationProvider>
  );
}