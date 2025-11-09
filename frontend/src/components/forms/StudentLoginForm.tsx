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
} from '@mui/material';
import { studentApi } from '@/services/api/studentApi';

interface StudentLoginFormProps {
  onLogin: (data: any) => void;
}

export function StudentLoginForm({ onLogin }: StudentLoginFormProps) {
  const [studentId, setStudentId] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    if (studentId.length !== 10 || !/^\d+$/.test(studentId)) {
      setError('Please enter a valid 10-digit student ID');
      setLoading(false);
      return;
    }

    try {
      // Validate student exists and get their email
      const result = await studentApi.validateStudent(studentId);

      if (result.status === 'success' && result.student_email) {
        // Check if emails match (case-insensitive)
        const dbEmail = result.student_email.toLowerCase().trim();
        const inputEmail = email.toLowerCase().trim();

        if (dbEmail === inputEmail) {
          onLogin({
            student_emplid: studentId,
            student_name: result.student_name || 'Student',
            student_email: result.student_email,
          });
        } else {
          setError('Email mismatch. Please enter the email address associated with your student ID.');
        }
      } else {
        setError('Student ID not found in the system. Please verify your ID or contact support.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to validate student information');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Paper elevation={3} sx={{ p: 4 }}>
      <Typography variant="h4" gutterBottom>
        📚 Student Login
      </Typography>
      <Typography variant="body2" color="text.secondary" paragraph>
        Please enter your student ID and MDC email to access the booking system.
      </Typography>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      <Box component="form" onSubmit={handleSubmit}>
        <TextField
          fullWidth
          label="Student ID"
          value={studentId}
          onChange={(e) => setStudentId(e.target.value)}
          required
          margin="normal"
          placeholder="Enter your 10-digit student ID"
          inputProps={{ maxLength: 10 }}
          helperText="10-digit student ID"
        />

        <TextField
          fullWidth
          label="Student Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          margin="normal"
          placeholder="Enter your MDC student email"
          autoComplete="email"
        />

        <Button
          type="submit"
          fullWidth
          variant="contained"
          size="large"
          disabled={loading}
          sx={{ mt: 3 }}
        >
          {loading ? <CircularProgress size={24} /> : 'Sign In'}
        </Button>
      </Box>
    </Paper>
  );
}

