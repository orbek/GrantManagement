'use client';

import { useState, useEffect } from 'react';
import {
  Box,
  Paper,
  Typography,
  TextField,
  Button,
  MenuItem,
  Alert,
  CircularProgress,
  Grid,
} from '@mui/material';
import { tutorApi } from '@/services/api/tutorApi';
import { studentApi } from '@/services/api/studentApi';
import type { TutoringSessionData, ClassCode } from '@/types/tutor';

interface SessionLogFormProps {
  tutorData: {
    tutor_emplid?: string;
    tutor_name?: string;
    current_term?: string;
  };
}

export function SessionLogForm({ tutorData }: SessionLogFormProps) {
  const [studentId, setStudentId] = useState('');
  const [studentName, setStudentName] = useState('');
  const [fetchingStudentName, setFetchingStudentName] = useState(false);
  const [classCode, setClassCode] = useState('');
  const [sessionTopic, setSessionTopic] = useState('');
  const [modality, setModality] = useState<'In-Person' | 'Virtual'>('In-Person');
  const [notes, setNotes] = useState('');
  const [classCodes, setClassCodes] = useState<ClassCode[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingClassCodes, setLoadingClassCodes] = useState(true);

  useEffect(() => {
    const fetchClassCodes = async () => {
      if (!tutorData.tutor_emplid) {
        console.log('No tutor_emplid provided');
        setLoadingClassCodes(false);
        return;
      }

      console.log('Fetching class codes for tutor:', tutorData.tutor_emplid);
      try {
        setLoadingClassCodes(true);
        setError(null);
        const codes = await tutorApi.getTutorClassCodes(tutorData.tutor_emplid);
        console.log('Class codes received:', codes);
        setClassCodes(codes);
      } catch (err) {
        console.error('Error fetching class codes:', err);
        setError('Failed to load class codes: ' + (err instanceof Error ? err.message : 'Unknown error'));
      } finally {
        setLoadingClassCodes(false);
      }
    };

    fetchClassCodes();
  }, [tutorData.tutor_emplid]);

  // Fetch student name when student ID is entered (10 digits)
  useEffect(() => {
    const fetchStudentName = async () => {
      if (studentId.length === 10) {
        setFetchingStudentName(true);
        setStudentName('');
        try {
          const result = await studentApi.getStudentName(studentId);
          if (result.student_name) {
            setStudentName(result.student_name);
          }
        } catch (err) {
          console.error('Error fetching student name:', err);
          setStudentName('');
        } finally {
          setFetchingStudentName(false);
        }
      } else {
        setStudentName('');
      }
    };

    fetchStudentName();
  }, [studentId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);

    try {
      const sessionData: TutoringSessionData = {
        emplid: tutorData.tutor_emplid || '',
        student_id: studentId,
        class_code: classCode,
        session_topic: sessionTopic,
        modality,
        notes,
      };

      const result = await tutorApi.logSession(sessionData);

      if (result.status === 'success') {
        setSuccess('✅ Session logged successfully!');
        // Reset form
        setStudentId('');
        setStudentName('');
        setClassCode('');
        setSessionTopic('');
        setModality('In-Person');
        setNotes('');
      } else {
        setError(result.message || 'Failed to log session');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  if (loadingClassCodes) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Paper elevation={2} sx={{ p: 3 }}>
      <Typography variant="h5" gutterBottom>
        📝 Log Tutoring Session
      </Typography>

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

      {classCodes.length === 0 && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          No class codes assigned to you for {tutorData.current_term}. Please contact your administrator.
        </Alert>
      )}

      <Box component="form" onSubmit={handleSubmit}>
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 6 }}>
            <TextField
              fullWidth
              label="Student ID"
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              required
              placeholder="Enter 10-digit Student ID"
              slotProps={{
                htmlInput: { maxLength: 10 }
              }}
              helperText={
                fetchingStudentName
                  ? 'Fetching student name...'
                  : studentName
                    ? `Student: ${studentName}`
                    : '10-digit student ID'
              }
            />
          </Grid>

          <Grid size={{ xs: 12, md: 6 }}>
            <TextField
              fullWidth
              select
              label="Class Code"
              value={classCode}
              onChange={(e) => setClassCode(e.target.value)}
              required
              disabled={classCodes.length === 0}
            >
              {classCodes.map((code) => (
                <MenuItem key={code.code} value={code.code}>
                  {code.code}
                  {code.description && ` - ${code.description}`}
                </MenuItem>
              ))}
            </TextField>
          </Grid>

          <Grid size={{ xs: 12, md: 6 }}>
            <TextField
              fullWidth
              label="Session Topic"
              value={sessionTopic}
              onChange={(e) => setSessionTopic(e.target.value)}
              required
              placeholder="e.g., Quadratic Equations, Lab Report"
            />
          </Grid>

          <Grid size={{ xs: 12, md: 6 }}>
            <TextField
              fullWidth
              select
              label="Modality"
              value={modality}
              onChange={(e) => setModality(e.target.value as any)}
              required
            >
              <MenuItem value="In-Person">In-Person</MenuItem>
              <MenuItem value="Virtual">Virtual</MenuItem>
            </TextField>
          </Grid>

          <Grid size={{ xs: 12 }}>
            <TextField
              fullWidth
              label="Notes (Optional)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              multiline
              rows={3}
              placeholder="Additional notes about the session..."
            />
          </Grid>

          <Grid size={{ xs: 12 }}>
            <Button
              type="submit"
              variant="contained"
              size="large"
              fullWidth
              disabled={loading || classCodes.length === 0}
            >
              {loading ? <CircularProgress size={24} /> : '💾 Log Session'}
            </Button>
          </Grid>
        </Grid>
      </Box>
    </Paper>
  );
}

