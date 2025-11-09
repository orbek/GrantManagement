'use client';

import { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Paper,
  Button,
  Grid,
  TextField,
  Card,
  CardContent,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Alert,
  CircularProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  Chip,
  Autocomplete,
} from '@mui/material';
import {
  Download as DownloadIcon,
  Refresh as RefreshIcon,
  TrendingUp as TrendingUpIcon,
  People as PeopleIcon,
  LocationOn as LocationIcon,
  Schedule as ScheduleIcon,
} from '@mui/icons-material';
import { useQuery } from '@tanstack/react-query';
import { adminApi } from '@/services/api/adminApi';

interface REEFSAttendance {
  AttendanceID: number;
  StudentID: string;
  StudentName: string;
  LogTime: string;
  VisitReasons: string;
  Location: string;
  DeviceID: string;
  StudentEmail: string;
  StudentPhone: string;
  CreatedAt: string;
}

interface REEFSAttendanceSummary {
  total_visits: number;
  unique_students: number;
  average_duration: number;
  most_common_reasons: Array<{
    reason: string;
    count: number;
    percentage: number;
  }>;
  location_stats: Array<{
    location: string;
    count: number;
    percentage: number;
  }>;
  daily_visits: Array<{
    date: string;
    visits: number;
    unique_students: number;
  }>;
}

export function REEFSAttendanceReport() {
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [startDate, setStartDate] = useState(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [studentId, setStudentId] = useState('');
  const [visitReasons, setVisitReasons] = useState<string[]>([]);
  const [facilityFilter, setFacilityFilter] = useState('all');
  const [studentTypeFilter, setStudentTypeFilter] = useState('all');
  const [error, setError] = useState<string | null>(null);

  // Get REEFS attendance data
  const { data: attendanceData = [], isLoading: attendanceLoading, refetch, error: attendanceError } = useQuery({
    queryKey: ['reefsAttendance', startDate, endDate, studentId, visitReasons],
    queryFn: () => adminApi.getREEFSAttendanceReport({
      start_date: startDate,
      end_date: endDate,
      student_id: studentId || undefined,
      visit_reasons: visitReasons.length > 0 ? visitReasons : undefined,
      facility_filter: facilityFilter === 'all' ? undefined : facilityFilter,
      student_type_filter: studentTypeFilter === 'all' ? undefined : studentTypeFilter,
    } as any),
  });

  // Log attendance data
  useEffect(() => {
    if (attendanceData) {
      console.log('🏢 REEFS attendance data received:', attendanceData);
      if (attendanceData.length > 0) {
        console.log('📊 Sample attendance record:', attendanceData[0]);
        console.log('🔍 Visit reasons in sample:', attendanceData[0]?.visit_reasons);
      }
    }
    if (attendanceError) {
      console.error('❌ REEFS attendance error:', attendanceError);
    }
  }, [attendanceData, attendanceError]);

  // Get REEFS attendance summary
  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: ['reefsAttendanceSummary', startDate, endDate],
    queryFn: () => adminApi.getREEFSAttendanceSummary({ start_date: startDate, end_date: endDate }),
  });

  // Get available visit reasons (mock for now)
  const availableReasons = ['Workshop', 'Tutoring', 'Study', 'Advisement', 'Others'];

  const handleExport = () => {
    // TODO: Implement export functionality
    console.log('Export REEFS attendance data:', { attendanceData, summary });
  };

  const formatDate = (dateString: string) => {
    if (!dateString) return 'N/A';
    try {
      return new Date(dateString).toLocaleDateString();
    } catch (error) {
      console.error('Date formatting error:', error, 'Input:', dateString);
      return 'Invalid Date';
    }
  };

  const formatDateTime = (dateString: string) => {
    if (!dateString) return 'N/A';
    try {
      return new Date(dateString).toLocaleString();
    } catch (error) {
      console.error('DateTime formatting error:', error, 'Input:', dateString);
      return 'Invalid Date';
    }
  };

  const formatDuration = (minutes?: number) => {
    if (!minutes) return 'N/A';
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
  };

  const getReasonColor = (reason: string) => {
    const colors = ['primary', 'secondary', 'success', 'warning', 'error', 'info'];
    const index = reason.length % colors.length;
    return colors[index];
  };

  return (
    <Box>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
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
          🏢 REEFS Attendance Report
        </Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={() => refetch()}
            disabled={attendanceLoading || summaryLoading}
          >
            Refresh
          </Button>
          <Button
            variant="contained"
            startIcon={<DownloadIcon />}
            onClick={handleExport}
            disabled={attendanceData.length === 0}
          >
            Export
          </Button>
        </Box>
      </Box>

      {/* Filters */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" gutterBottom>
          🔍 Filters
        </Typography>
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <TextField
              fullWidth
              label="Start Date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <TextField
              fullWidth
              label="End Date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <TextField
              fullWidth
              label="Student ID"
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              placeholder="Filter by student ID"
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <FormControl fullWidth>
              <InputLabel>Facility</InputLabel>
              <Select
                value={facilityFilter}
                onChange={(e) => setFacilityFilter(e.target.value)}
                label="Facility"
              >
                <MenuItem value="all">All Facilities</MenuItem>
                <MenuItem value="STEM REEFS Center">STEM REEFS Center</MenuItem>
                <MenuItem value="Library">Library</MenuItem>
                <MenuItem value="Computer Lab">Computer Lab</MenuItem>
                <MenuItem value="Study Room">Study Room</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 6 }}>
            <Autocomplete
              multiple
              options={availableReasons}
              value={visitReasons}
              onChange={(_, newValue) => setVisitReasons(newValue)}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label="Visit Reasons"
                  placeholder="Select visit reasons"
                />
              )}
              renderTags={(value, getTagProps) =>
                value.map((option, index) => (
                  <Chip
                    {...getTagProps({ index })}
                    key={option}
                    label={option}
                    size="small"
                  />
                ))
              }
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 6 }}>
            <FormControl fullWidth>
              <InputLabel>Student Type</InputLabel>
              <Select
                value={studentTypeFilter}
                onChange={(e) => setStudentTypeFilter(e.target.value)}
                label="Student Type"
              >
                <MenuItem value="all">All Student Types</MenuItem>
                <MenuItem value="undergraduate">Undergraduate</MenuItem>
                <MenuItem value="graduate">Graduate</MenuItem>
                <MenuItem value="continuing_education">Continuing Education</MenuItem>
              </Select>
            </FormControl>
          </Grid>
        </Grid>
      </Paper>

      {/* Summary Statistics */}
      {summaryLoading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
          <CircularProgress />
        </Box>
      ) : summary ? (
        <Grid container spacing={3} sx={{ mb: 4 }}>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card>
              <CardContent sx={{ textAlign: 'center' }}>
                <PeopleIcon color="primary" sx={{ fontSize: 40, mb: 1 }} />
                <Typography variant="h3" color="primary" gutterBottom>
                  {summary.total_visits || 0}
                </Typography>
                <Typography variant="h6" color="text.secondary">
                  Total Visits
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card>
              <CardContent sx={{ textAlign: 'center' }}>
                <PeopleIcon color="secondary" sx={{ fontSize: 40, mb: 1 }} />
                <Typography variant="h3" color="secondary" gutterBottom>
                  {summary.unique_students || 0}
                </Typography>
                <Typography variant="h6" color="text.secondary">
                  Unique Students
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card>
              <CardContent sx={{ textAlign: 'center' }}>
                <ScheduleIcon color="success" sx={{ fontSize: 40, mb: 1 }} />
                <Typography variant="h3" color="success.main" gutterBottom>
                  {summary.average_duration?.toFixed(0) || 0}
                </Typography>
                <Typography variant="h6" color="text.secondary">
                  Avg Duration (min)
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card>
              <CardContent sx={{ textAlign: 'center' }}>
                <LocationIcon color="warning" sx={{ fontSize: 40, mb: 1 }} />
                <Typography variant="h3" color="warning.main" gutterBottom>
                  {summary.location_stats?.length || 0}
                </Typography>
                <Typography variant="h6" color="text.secondary">
                  Active Locations
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      ) : null}

      {/* Most Common Reasons */}
      {summary?.most_common_reasons && summary.most_common_reasons.length > 0 && (
        <Paper sx={{ p: 3, mb: 3 }}>
          <Typography variant="h6" gutterBottom>
            📊 Most Common Visit Reasons
          </Typography>
          <Grid container spacing={2}>
            {summary.most_common_reasons.slice(0, 6).map((reason, index) => (
              <Grid size={{ xs: 12, sm: 6, md: 4 }} key={reason.reason}>
                <Card variant="outlined">
                  <CardContent>
                    <Typography variant="h6" color="primary" gutterBottom>
                      {reason.count}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" gutterBottom>
                      {reason.reason}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {reason.percentage.toFixed(1)}% of visits
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
        </Paper>
      )}

      {/* Attendance Details Table */}
      <Paper>
        <Typography variant="h6" gutterBottom sx={{ p: 2, pb: 0 }}>
          📝 Attendance Details
        </Typography>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Student</TableCell>
                <TableCell>Visit Date & Time</TableCell>
                <TableCell>Visit Reason</TableCell>
                <TableCell>Location</TableCell>
                <TableCell>Phone</TableCell>
                <TableCell>Device</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {attendanceLoading ? (
                <TableRow>
                  <TableCell colSpan={6} sx={{ textAlign: 'center', py: 4 }}>
                    <CircularProgress />
                  </TableCell>
                </TableRow>
              ) : attendanceData.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} sx={{ textAlign: 'center', py: 4 }}>
                    No attendance records found for the selected filters
                  </TableCell>
                </TableRow>
              ) : (
                attendanceData
                  .slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)
                  .map((attendance: any) => (
                    <TableRow key={attendance.AttendanceID} hover>
                      <TableCell>
                        <Box>
                          <Typography variant="body2" fontWeight="medium">
                            {attendance.StudentName}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            ID: {attendance.StudentID}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" display="block">
                            {attendance.StudentEmail}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">
                          {formatDate(attendance.LogTime)}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {formatDateTime(attendance.LogTime)}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                          {attendance.VisitReasons ? (
                            <Chip
                              label={attendance.VisitReasons}
                              size="small"
                              color={getReasonColor(attendance.VisitReasons) as any}
                            />
                          ) : (
                            <Typography variant="body2" color="text.secondary">
                              No reasons specified
                            </Typography>
                          )}
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">
                          {attendance.Location || 'Unknown'}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">
                          {attendance.StudentPhone || 'N/A'}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">
                          {attendance.DeviceID || 'N/A'}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          rowsPerPageOptions={[10, 25, 50, 100]}
          component="div"
          count={attendanceData.length}
          rowsPerPage={rowsPerPage}
          page={page}
          onPageChange={(_, newPage) => setPage(newPage)}
          onRowsPerPageChange={(event) => {
            setRowsPerPage(parseInt(event.target.value, 10));
            setPage(0);
          }}
        />
      </Paper>
    </Box>
  );
}
