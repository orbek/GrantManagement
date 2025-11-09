'use client';

import { useState } from 'react';
import {
  Box,
  Typography,
  Paper,
  Button,
  Grid,
  Alert,
  CircularProgress,
  TextField,
} from '@mui/material';
import {
  Download as DownloadIcon,
} from '@mui/icons-material';
import { DataGrid, GridColDef } from '@mui/x-data-grid';
import { useQuery } from '@tanstack/react-query';
import { adminApi } from '@/services/api/adminApi';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

export function TutoringSessionReport() {
  const [startDate, setStartDate] = useState<string>(
    new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [endDate, setEndDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [generateReport, setGenerateReport] = useState(false);

  const { data: reportData, isLoading, error } = useQuery({
    queryKey: ['tutoringSessionReport', startDate, endDate, generateReport],
    queryFn: () => adminApi.getTutoringSessionReport({ start_date: startDate, end_date: endDate }),
    enabled: generateReport,
  });

  const sessions = Array.isArray(reportData) ? reportData : [];

  // Calculate metrics
  const totalSessions = sessions.length;
  const uniqueStudents = new Set(sessions.map((s: any) => s.StudentID)).size;
  const uniqueTutors = new Set(sessions.map((s: any) => s.TutorName)).size;
  const uniqueSubjects = new Set(sessions.map((s: any) => s.ClassCode)).size;

  // Chart data - Most Popular Subjects
  const subjectCounts = sessions.reduce((acc: Record<string, number>, session: any) => {
    const subject = session.ClassCode || 'Unknown';
    acc[subject] = (acc[subject] || 0) + 1;
    return acc;
  }, {});

  const topSubjects = Object.entries(subjectCounts)
    .sort(([, a], [, b]) => (b as number) - (a as number))
    .slice(0, 10)
    .map(([subject, count]) => ({ subject, count }));

  // Chart data - Tutor Activity
  const tutorCounts = sessions.reduce((acc: Record<string, number>, session: any) => {
    const tutor = session.TutorName || 'Unknown';
    acc[tutor] = (acc[tutor] || 0) + 1;
    return acc;
  }, {});

  const topTutors = Object.entries(tutorCounts)
    .sort(([, a], [, b]) => (b as number) - (a as number))
    .slice(0, 10)
    .map(([tutor, count]) => ({ tutor, count }));

  const columns: GridColDef[] = [
    {
      field: 'InteractionDate',
      headerName: 'Date',
      width: 120,
      valueGetter: (value: any, row: any) => row.InteractionDate || row.Date || row.date || '',
    },
    {
      field: 'InteractionTime',
      headerName: 'Time',
      width: 100,
      valueGetter: (value: any, row: any) => row.InteractionTime || row.Time || row.time || '',
    },
    {
      field: 'StudentID',
      headerName: 'Student ID',
      width: 120,
      valueGetter: (value: any, row: any) => row.StudentID || row.student_id || row.EMPLID || '',
    },
    {
      field: 'StudentName',
      headerName: 'Student Name',
      width: 180,
      valueGetter: (value: any, row: any) => row.StudentName || row.student_name || row.Name || '',
    },
    {
      field: 'TutorName',
      headerName: 'Tutor',
      width: 150,
      valueGetter: (value: any, row: any) => row.TutorName || row.tutor_name || row.Tutor || '',
    },
    {
      field: 'ClassCode',
      headerName: 'Subject',
      width: 130,
      valueGetter: (value: any, row: any) => row.ClassCode || row.class_code || row.Subject || '',
    },
    {
      field: 'InteractionType',
      headerName: 'Type',
      width: 120,
      valueGetter: (value: any, row: any) => row.InteractionType || row.interaction_type || row.Type || '',
    },
    {
      field: 'Duration',
      headerName: 'Duration (min)',
      width: 130,
      valueGetter: (value: any, row: any) => row.Duration || row.duration || row.DurationMinutes || '',
    },
  ];

  const handleDownloadCSV = () => {
    if (sessions.length === 0) return;

    const headers = columns.map(col => col.headerName).join(',');
    const rows = sessions.map((session: any) =>
      columns.map(col => {
        const value = session[col.field] || '';
        return typeof value === 'string' && value.includes(',') ? `"${value}"` : value;
      }).join(',')
    );

    const csv = [headers, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tutoring_sessions_${startDate}_to_${endDate}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  };

  return (
    <Box>
      <Typography
        variant="h4"
        component="h1"
        sx={{
          mb: 3,
          background: 'linear-gradient(45deg, #1e3a5f, #2c5082)',
          backgroundClip: 'text',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          fontWeight: 700,
        }}
      >
        📊 Tutoring Session Report
      </Typography>

      <Typography variant="body1" sx={{ mb: 3, color: 'text.secondary' }}>
        Generate comprehensive reports on tutoring interactions
      </Typography>

      {/* Report Configuration */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" gutterBottom>📅 Report Configuration</Typography>
        <Grid container spacing={2} sx={{ mb: 2 }}>
          <Grid size={{ xs: 12, md: 5 }}>
            <TextField
              fullWidth
              label="📅 Start Date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 5 }}>
            <TextField
              fullWidth
              label="📅 End Date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 2 }}>
            <Button
              fullWidth
              variant="contained"
              onClick={() => setGenerateReport(true)}
              disabled={isLoading}
              sx={{ height: '56px' }}
            >
              📊 Generate
            </Button>
          </Grid>
        </Grid>
      </Paper>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error instanceof Error ? error.message : 'Failed to load report data'}
        </Alert>
      )}

      {isLoading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
          <CircularProgress />
        </Box>
      )}

      {!isLoading && generateReport && sessions.length > 0 && (
        <>
          {/* Report Summary */}
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" gutterBottom>📊 Report Summary</Typography>
            <Grid container spacing={3}>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <Box sx={{ textAlign: 'center' }}>
                  <Typography variant="h3" color="primary">{totalSessions}</Typography>
                  <Typography variant="body2" color="text.secondary">📝 Total Sessions</Typography>
                </Box>
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <Box sx={{ textAlign: 'center' }}>
                  <Typography variant="h3" color="primary">{uniqueStudents}</Typography>
                  <Typography variant="body2" color="text.secondary">👥 Unique Students</Typography>
                </Box>
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <Box sx={{ textAlign: 'center' }}>
                  <Typography variant="h3" color="primary">{uniqueTutors}</Typography>
                  <Typography variant="body2" color="text.secondary">👨‍🏫 Active Tutors</Typography>
                </Box>
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <Box sx={{ textAlign: 'center' }}>
                  <Typography variant="h3" color="primary">{uniqueSubjects}</Typography>
                  <Typography variant="body2" color="text.secondary">📚 Subjects Covered</Typography>
                </Box>
              </Grid>
            </Grid>
          </Paper>

          {/* Session Analytics */}
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" gutterBottom>📈 Session Analytics</Typography>
            <Grid container spacing={3}>
              <Grid size={{ xs: 12, md: 6 }}>
                <Typography variant="subtitle1" gutterBottom>📚 Most Popular Subjects</Typography>
                <ResponsiveContainer width="100%" height={400}>
                  <BarChart data={topSubjects}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="subject" angle={-45} textAnchor="end" height={120} />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="count" fill="#1e3a5f" name="Sessions" label={{ position: 'top', fill: '#1e3a5f' }} />
                  </BarChart>
                </ResponsiveContainer>
              </Grid>
              <Grid size={{ xs: 12, md: 6 }}>
                <Typography variant="subtitle1" gutterBottom>👨‍🏫 Tutor Activity</Typography>
                <ResponsiveContainer width="100%" height={400}>
                  <BarChart data={topTutors}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="tutor" angle={-45} textAnchor="end" height={120} />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="count" fill="#f4c430" name="Sessions" label={{ position: 'top', fill: '#d4a824' }} />
                  </BarChart>
                </ResponsiveContainer>
              </Grid>
            </Grid>
          </Paper>

          {/* Detailed Session Records */}
          <Paper sx={{ p: 3, mb: 3 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Typography variant="h6">📋 Detailed Session Records</Typography>
              <Button
                variant="outlined"
                startIcon={<DownloadIcon />}
                onClick={handleDownloadCSV}
              >
                📥 Download Report
              </Button>
            </Box>
            <DataGrid
              rows={sessions.map((session: any, index: number) => ({
                id: session.InteractionID || index,
                ...session,
              }))}
              columns={columns}
              pageSizeOptions={[10, 25, 50, 100]}
              initialState={{
                pagination: { paginationModel: { pageSize: 25 } },
              }}
              sx={{ height: 600 }}
            />
          </Paper>
        </>
      )}

      {!isLoading && generateReport && sessions.length === 0 && (
        <Alert severity="info">
          📝 No tutoring session data available for the selected date range.
        </Alert>
      )}
    </Box>
  );
}
