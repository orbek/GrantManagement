'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Box,
  Typography,
  Button,
  Container,
  TextField,
  FormControlLabel,
  Checkbox,
  Card,
  CardContent,
  Alert,
  CircularProgress,
  Grid,
} from '@mui/material';
import { ArrowBack as ArrowBackIcon } from '@mui/icons-material';
import { reefsApi, AttendanceSubmission } from '@/services/api/reefsApi';

const VISIT_REASONS = [
  { id: 'workshop', label: '🎓 Workshop', value: 'Workshop' },
  { id: 'tutoring', label: '👨‍🏫 Tutoring', value: 'Tutoring' },
  { id: 'study', label: '📚 Study Space', value: 'Study' },
  { id: 'advisement', label: '🤝 Advisement', value: 'Advisement' },
  { id: 'others', label: '💡 Other', value: 'Others' },
];

export default function AttendancePage() {
  const [currentTime, setCurrentTime] = useState<string>('');
  const [studentId, setStudentId] = useState('');
  const [selectedReasons, setSelectedReasons] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Set current time in Eastern Time
    const updateTime = () => {
      const now = new Date();
      const estTime = now.toLocaleString('en-US', {
        timeZone: 'America/New_York',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      });
      setCurrentTime(estTime);
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const handleStudentIdChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value.replace(/[^0-9]/g, '');
    setStudentId(value);
  };

  const handleReasonToggle = (value: string) => {
    setSelectedReasons(prev =>
      prev.includes(value)
        ? prev.filter(reason => reason !== value)
        : [...prev, value]
    );
  };

  const isFormValid = () => {
    return (
      studentId.length === 10 &&
      /^[14]/.test(studentId) &&
      selectedReasons.length > 0
    );
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!isFormValid()) {
      if (studentId.length !== 10 || !/^[14]/.test(studentId)) {
        setError('Student ID must be 10 digits starting with 1 or 4');
        return;
      }
      if (selectedReasons.length === 0) {
        setError('Please select at least one reason for your visit');
        return;
      }
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const attendanceData: AttendanceSubmission = {
        student_id: studentId,
        device_id: 'kiosk_default',
        visit_reasons: selectedReasons,
      };

      const result = await reefsApi.submitAttendance(attendanceData);

      if (result.status === 'success') {
        setSuccess(true);
        // Reset form after 3 seconds
        setTimeout(() => {
          setStudentId('');
          setSelectedReasons([]);
          setSuccess(false);
        }, 3000);
      } else {
        setError(result.message || 'Failed to record attendance. Please try again.');
      }
    } catch (err) {
      setError('Network error. Please check your connection and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getValidationText = () => {
    if (studentId.length === 0) {
      return 'Must be 10 digits starting with 1 or 4';
    }
    if (studentId.length === 10 && /^[14]/.test(studentId)) {
      return '✓ Valid Student ID';
    }
    if (studentId.length === 10 && !/^[14]/.test(studentId)) {
      return 'ID must start with 1 or 4';
    }
    return `${10 - studentId.length} more digits needed`;
  };

  const getValidationColor = () => {
    if (studentId.length === 10 && /^[14]/.test(studentId)) {
      return '#28a745';
    }
    if (studentId.length === 10 && !/^[14]/.test(studentId)) {
      return '#dc3545';
    }
    if (studentId.length > 0) {
      return '#dc3545';
    }
    return '#2c5082';
  };

  if (success) {
    return (
      <Box
        sx={{
          minHeight: '100vh',
          background: 'linear-gradient(135deg, #1e3a5f 0%, #2c5082 100%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 2,
        }}
      >
        <Container maxWidth="md">
          <Card
            sx={{
              borderRadius: 4,
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.1)',
              overflow: 'hidden',
              position: 'relative',
              background: 'linear-gradient(135deg, #d4edda, #c3e6cb)',
              border: '2px solid #28a745',
              '&::before': {
                content: '""',
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: '5px',
                background: 'linear-gradient(90deg, #28a745, #34ce57)',
              },
            }}
          >
            <CardContent sx={{ p: 4, textAlign: 'center' }}>
              <Typography
                variant="h4"
                sx={{
                  color: '#28a745',
                  fontWeight: 600,
                  mb: 3,
                }}
              >
                🎉 Welcome to the STEM REEFS Center!
              </Typography>

              <Typography
                variant="h6"
                sx={{
                  color: '#155724',
                  mb: 2,
                }}
              >
                Your attendance has been recorded successfully.
              </Typography>

              <Typography
                variant="body1"
                sx={{
                  color: '#155724',
                  fontStyle: 'italic',
                }}
              >
                Thank you for visiting! The form will reset in a few seconds.
              </Typography>
            </CardContent>
          </Card>
        </Container>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        minHeight: '100vh',
        background: 'linear-gradient(135deg, #1e3a5f 0%, #2c5082 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 2,
      }}
    >
      <Container maxWidth="md">
        <Card
          sx={{
            borderRadius: 4,
            boxShadow: '0 20px 40px rgba(0, 0, 0, 0.1)',
            overflow: 'hidden',
            position: 'relative',
            '&::before': {
              content: '""',
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: '5px',
              background: 'linear-gradient(90deg, #f4c430 0%, #f7d464 100%)',
            },
          }}
        >
          <CardContent sx={{ p: 4 }}>
            {/* Header */}
            <Box sx={{ textAlign: 'center', mb: 4 }}>
              <Image
                src="/REEFS.png"
                alt="STEM REEFS Center Logo"
                width={200}
                height={200}
                style={{ 
                  marginBottom: '1rem', 
                  width: 'auto', 
                  height: 'auto',
                  display: 'block',
                  margin: '0 auto 1rem auto'
                }}
              />
              <Typography
                variant="h3"
                sx={{
                  color: '#1e3a5f',
                  fontSize: '2.2rem',
                  fontWeight: 700,
                  mb: 0.5,
                  letterSpacing: '-0.5px',
                }}
              >
                Student Attendance
              </Typography>
              <Typography
                variant="h6"
                sx={{
                  color: '#333333',
                  fontSize: '1.1rem',
                  mb: 0.5,
                  opacity: 0.8,
                }}
              >
                Welcome to the STEM REEFS Center
              </Typography>
              <Typography
                variant="body1"
                sx={{
                  color: '#2c5082',
                  fontSize: '0.9rem',
                  fontWeight: 500,
                }}
              >
                {currentTime}
              </Typography>
            </Box>

            {/* Error Alert */}
            {error && (
              <Alert severity="error" sx={{ mb: 3 }}>
                {error}
              </Alert>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit}>
              {/* Student ID Input */}
              <Box sx={{ textAlign: 'center', mb: 4 }}>
                <Typography
                  variant="h6"
                  sx={{
                    color: '#1e3a5f',
                    fontSize: '1.2rem',
                    fontWeight: 600,
                    mb: 2,
                    display: 'block',
                  }}
                >
                  Enter Your Student ID
                </Typography>
                <TextField
                  value={studentId}
                  onChange={handleStudentIdChange}
                  placeholder="0000000000"
                  inputProps={{
                    maxLength: 10,
                    inputMode: 'numeric',
                    pattern: '[0-9]*',
                    style: {
                      fontSize: '2.5rem',
                      textAlign: 'center',
                      letterSpacing: '2px',
                      fontWeight: 600,
                    },
                  }}
                  sx={{
                    '& .MuiOutlinedInput-root': {
                      borderRadius: 4,
                      border: '3px solid #e9ecef',
                      backgroundColor: '#f8f9fa',
                      color: '#1e3a5f',
                      transition: 'all 0.3s ease',
                      '&:hover': {
                        borderColor: '#f4c430',
                      },
                      '&.Mui-focused': {
                        borderColor: '#f4c430',
                        backgroundColor: 'white',
                        boxShadow: '0 0 0 4px rgba(244, 196, 48, 0.2)',
                        transform: 'translateY(-2px)',
                      },
                    },
                    maxWidth: 350,
                    width: '100%',
                  }}
                />
                <Typography
                  variant="body2"
                  sx={{
                    mt: 1,
                    color: getValidationColor(),
                    fontStyle: 'italic',
                    fontSize: '0.9rem',
                  }}
                >
                  {getValidationText()}
                </Typography>
              </Box>

              {/* Visit Reasons */}
              <Box sx={{ mb: 4 }}>
                <Typography
                  variant="h6"
                  sx={{
                    color: '#1e3a5f',
                    fontSize: '1.3rem',
                    fontWeight: 600,
                    textAlign: 'center',
                    mb: 2,
                  }}
                >
                  What brings you to the STEM REEFS Center today?
                </Typography>
                <Typography
                  variant="body2"
                  sx={{
                    textAlign: 'center',
                    color: '#2c5082',
                    mb: 3,
                    fontStyle: 'italic',
                  }}
                >
                  Select all that apply
                </Typography>

                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                    gap: 2,
                    maxWidth: 500,
                    mx: 'auto',
                  }}
                >
                  {VISIT_REASONS.map((reason) => (
                    <Box
                      key={reason.id}
                      onClick={() => handleReasonToggle(reason.value)}
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        p: 2,
                        border: selectedReasons.includes(reason.value)
                          ? '2px solid #f4c430'
                          : '2px solid #e9ecef',
                        backgroundColor: selectedReasons.includes(reason.value)
                          ? 'linear-gradient(135deg, #f4c430, #f7d464)'
                          : 'white',
                        borderRadius: 3,
                        cursor: 'pointer',
                        transition: 'all 0.3s ease',
                        position: 'relative',
                        overflow: 'hidden',
                        '&:hover': {
                          borderColor: '#f4c430',
                          transform: 'translateY(-2px)',
                          boxShadow: '0 5px 15px rgba(0, 0, 0, 0.1)',
                        },
                      }}
                    >
                      <Checkbox
                        checked={selectedReasons.includes(reason.value)}
                        onChange={() => handleReasonToggle(reason.value)}
                        sx={{
                          color: '#1e3a5f',
                          mr: 2,
                          '&.Mui-checked': {
                            color: '#1e3a5f',
                          },
                        }}
                      />
                      <Typography
                        variant="body1"
                        sx={{
                          fontSize: '1.1rem',
                          fontWeight: selectedReasons.includes(reason.value) ? 600 : 500,
                          color: selectedReasons.includes(reason.value)
                            ? '#1e3a5f'
                            : 'inherit',
                          flexGrow: 1,
                          userSelect: 'none',
                        }}
                      >
                        {reason.label}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              </Box>

              {/* Submit Button */}
              <Box sx={{ textAlign: 'center', mb: 3 }}>
                <Button
                  type="submit"
                  variant="contained"
                  disabled={!isFormValid() || isSubmitting}
                  startIcon={isSubmitting ? <CircularProgress size={20} /> : null}
                  sx={{
                    py: 2.5,
                    px: 6,
                    fontSize: '1.3rem',
                    fontWeight: 600,
                    borderRadius: 12,
                    background: isFormValid()
                      ? 'linear-gradient(135deg, #28a745, #34ce57)'
                      : '#cccccc',
                    boxShadow: isFormValid()
                      ? '0 5px 15px rgba(40, 167, 69, 0.3)'
                      : 'none',
                    '&:hover': {
                      background: isFormValid()
                        ? 'linear-gradient(135deg, #1e7e34, #28a745)'
                        : '#cccccc',
                      transform: isFormValid() ? 'translateY(-3px)' : 'none',
                      boxShadow: isFormValid()
                        ? '0 10px 25px rgba(40, 167, 69, 0.4)'
                        : 'none',
                    },
                    '&:active': {
                      transform: isFormValid() ? 'translateY(-1px)' : 'none',
                    },
                    textTransform: 'uppercase',
                    letterSpacing: '1px',
                    transition: 'all 0.3s ease',
                  }}
                >
                  {isSubmitting ? 'Recording...' : 'Record My Attendance'}
                </Button>
              </Box>
            </form>

            {/* Footer */}
            <Box sx={{ textAlign: 'center', mt: 4, pt: 3, borderTop: '1px solid #e9ecef' }}>
              <Link href="/reefs" style={{ textDecoration: 'none' }}>
                <Button
                  startIcon={<ArrowBackIcon />}
                  sx={{
                    background: '#1e3a5f',
                    color: 'white',
                    px: 3,
                    py: 1,
                    borderRadius: 3,
                    fontWeight: 500,
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                    '&:hover': {
                      background: '#2c5082',
                      transform: 'translateY(-2px)',
                      boxShadow: '0 5px 15px rgba(30, 58, 95, 0.3)',
                    },
                    transition: 'all 0.3s ease',
                  }}
                >
                  Back to Home
                </Button>
              </Link>
            </Box>
          </CardContent>
        </Card>
      </Container>
    </Box>
  );
}
