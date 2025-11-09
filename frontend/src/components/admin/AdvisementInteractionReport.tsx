'use client';

import React, { useState } from 'react';
import {
  Box,
  Paper,
  Typography,
  TextField,
  Button,
  Alert,
  CircularProgress,
  Grid,
  Card,
  CardContent,
  MenuItem,
  Select,
  FormControl,
  InputLabel,
  Tabs,
  Tab,
  Chip,
} from '@mui/material';
import { DataGrid, GridColDef } from '@mui/x-data-grid';
import { useQuery } from '@tanstack/react-query';
import { adminApi } from '@/services/api/adminApi';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line } from 'recharts';
import DownloadIcon from '@mui/icons-material/Download';
import SearchIcon from '@mui/icons-material/Search';

interface AdvisementInteraction {
  interaction_id: number;
  student_id: string;
  advisor_username: string;
  interaction_date: string;
  services: string;
  modality: string;
  notes: string;
  logged_at: string;
}

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8', '#82CA9D', '#FFC658'];

export function AdvisementInteractionReport() {
  const [startDate, setStartDate] = useState<string>(
    new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [endDate, setEndDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [advisorFilter, setAdvisorFilter] = useState<string>('');
  const [modalityFilter, setModalityFilter] = useState<string>('All Modalities');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [tabValue, setTabValue] = useState(0);

  // Fetch report data
  const { data: reportData, isLoading, error } = useQuery({
    queryKey: ['advisementInteractionReport', startDate, endDate, selectedServices, advisorFilter],
    queryFn: async () => {
      const filters: any = {
        start_date: startDate,
        end_date: endDate,
      };

      if (selectedServices.length > 0) {
        filters.services = selectedServices;
      }

      if (advisorFilter) {
        filters.advisor_filter = advisorFilter;
      }

      const response = await adminApi.getAdvisementInteractionReport(filters);

      // Handle different response formats
      let rawData: any[] = [];
      if (response?.status === 'success') {
        rawData = response.interactions || response.data || [];
      } else if (Array.isArray(response)) {
        rawData = response;
      }

      // Normalize field names (convert PascalCase to snake_case)
      return rawData.map((item: any) => ({
        interaction_id: item.interaction_id || item.InteractionID,
        student_id: item.student_id || item.StudentID,
        advisor_username: item.advisor_username || item.AdvisorUsername,
        interaction_date: item.interaction_date || item.InteractionDate,
        services: item.services || item.Services,
        modality: item.modality || item.Modality,
        notes: item.notes || item.Notes,
        logged_at: item.logged_at || item.LoggedAtUTC,
      }));
    },
  });

  const interactions: AdvisementInteraction[] = reportData || [];

  // Apply client-side filters
  const filteredInteractions = interactions.filter(interaction => {
    // Modality filter
    if (modalityFilter !== 'All Modalities' && interaction.modality !== modalityFilter) {
      return false;
    }

    // Search filter
    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase();
      return (
        interaction.student_id?.toLowerCase().includes(searchLower) ||
        interaction.advisor_username?.toLowerCase().includes(searchLower) ||
        interaction.services?.toLowerCase().includes(searchLower) ||
        interaction.notes?.toLowerCase().includes(searchLower)
      );
    }

    return true;
  });

  // Calculate metrics
  const totalInteractions = filteredInteractions.length;
  const uniqueStudents = new Set(filteredInteractions.map(i => i.student_id)).size;
  const uniqueAdvisors = new Set(filteredInteractions.map(i => i.advisor_username)).size;
  const inPersonCount = filteredInteractions.filter(i => i.modality === 'In-Person').length;

  // Calculate average per day
  const daysDiff = Math.max(1, (new Date(endDate).getTime() - new Date(startDate).getTime()) / (1000 * 60 * 60 * 24));
  const avgPerDay = totalInteractions / daysDiff;

  // Services analysis
  const servicesCount: { [key: string]: number } = {};
  filteredInteractions.forEach(interaction => {
    const services = interaction.services?.split(',') || [];
    services.forEach(service => {
      const trimmed = service.trim();
      if (trimmed) {
        servicesCount[trimmed] = (servicesCount[trimmed] || 0) + 1;
      }
    });
  });

  const servicesData = Object.entries(servicesCount)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);

  // Advisor performance
  const advisorCount: { [key: string]: number } = {};
  filteredInteractions.forEach(interaction => {
    const advisor = interaction.advisor_username || 'Unknown';
    advisorCount[advisor] = (advisorCount[advisor] || 0) + 1;
  });

  const advisorData = Object.entries(advisorCount)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);

  // Time trends (group by date)
  const dateCount: { [key: string]: number } = {};
  filteredInteractions.forEach(interaction => {
    const date = interaction.interaction_date?.split('T')[0] || 'Unknown';
    dateCount[date] = (dateCount[date] || 0) + 1;
  });

  const timeData = Object.entries(dateCount)
    .map(([date, count]) => ({ date, count }))
    .sort((a, b) => a.date.localeCompare(b.date));

  // Modality breakdown
  const modalityCount: { [key: string]: number } = {};
  filteredInteractions.forEach(interaction => {
    const modality = interaction.modality || 'Unknown';
    modalityCount[modality] = (modalityCount[modality] || 0) + 1;
  });

  const modalityData = Object.entries(modalityCount).map(([name, value]) => ({ name, value }));

  // Student engagement metrics
  const studentInteractionCounts: { [key: string]: number } = {};
  filteredInteractions.forEach(interaction => {
    const student = interaction.student_id;
    studentInteractionCounts[student] = (studentInteractionCounts[student] || 0) + 1;
  });

  const interactionCountValues = Object.values(studentInteractionCounts);
  const avgInteractionsPerStudent = interactionCountValues.length > 0
    ? interactionCountValues.reduce((a, b) => a + b, 0) / interactionCountValues.length
    : 0;
  const repeatStudents = interactionCountValues.filter(count => count > 1).length;
  const maxInteractions = interactionCountValues.length > 0 ? Math.max(...interactionCountValues) : 0;

  const columns: GridColDef[] = [
    { field: 'interaction_id', headerName: 'ID', width: 90 },
    { field: 'student_id', headerName: 'Student ID', width: 130 },
    {
      field: 'interaction_date',
      headerName: 'Date',
      width: 120,
      valueGetter: (value: any) => {
        if (!value) return 'N/A';
        try {
          return new Date(value).toLocaleDateString();
        } catch {
          return value;
        }
      },
    },
    { field: 'services', headerName: 'Services', width: 200 },
    {
      field: 'modality',
      headerName: 'Modality',
      width: 130,
      renderCell: (params) => (
        <Chip
          label={params.value || 'N/A'}
          size="small"
          color={params.value === 'In-Person' ? 'primary' : 'default'}
        />
      ),
    },
    { field: 'advisor_username', headerName: 'Advisor', width: 150 },
    { field: 'notes', headerName: 'Notes', width: 300 },
  ];

  const handleDownloadCSV = () => {
    if (filteredInteractions.length === 0) return;

    const headers = columns.map(col => col.headerName).join(',');
    const rows = filteredInteractions.map((record: any) =>
      columns.map(col => {
        const value = record[col.field] || '';
        return typeof value === 'string' && value.includes(',') ? `"${value}"` : value;
      }).join(',')
    );

    const csv = [headers, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `advisement_interactions_${startDate}_to_${endDate}.csv`;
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
        👥 Advisement Interaction Analytics
      </Typography>

      <Typography variant="body1" sx={{ mb: 3, color: 'text.secondary' }}>
        Comprehensive analysis of student advisory services
      </Typography>

      {/* Filters */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" sx={{ mb: 2 }}>📅 Report Configuration</Typography>

        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 6 }}>
            <TextField
              fullWidth
              type="date"
              label="Start Date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <TextField
              fullWidth
              type="date"
              label="End Date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
            />
          </Grid>

          <Grid size={{ xs: 12, md: 6 }}>
            <FormControl fullWidth>
              <InputLabel>Filter by Modality</InputLabel>
              <Select
                value={modalityFilter}
                label="Filter by Modality"
                onChange={(e) => setModalityFilter(e.target.value)}
              >
                <MenuItem value="All Modalities">All Modalities</MenuItem>
                <MenuItem value="In-Person">In-Person</MenuItem>
                <MenuItem value="Remote">Remote</MenuItem>
              </Select>
            </FormControl>
          </Grid>

          <Grid size={{ xs: 12, md: 6 }}>
            <TextField
              fullWidth
              label="Filter by Advisor"
              placeholder="Enter advisor username"
              value={advisorFilter}
              onChange={(e) => setAdvisorFilter(e.target.value)}
            />
          </Grid>
        </Grid>

        {startDate > endDate && (
          <Alert severity="error" sx={{ mt: 2 }}>
            ⚠️ Start date cannot be after end date
          </Alert>
        )}
      </Paper>

      {/* Loading/Error States */}
      {isLoading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
          <CircularProgress />
        </Box>
      )}

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          Error loading report: {error instanceof Error ? error.message : 'Unknown error'}
        </Alert>
      )}

      {/* Results */}
      {!isLoading && interactions.length > 0 && (
        <>
          {/* Summary Metrics */}
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" sx={{ mb: 2 }}>📊 Report Summary</Typography>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6, md: 2.4 }}>
                <Card>
                  <CardContent>
                    <Typography color="text.secondary" gutterBottom variant="body2">
                      📋 Total Interactions
                    </Typography>
                    <Typography variant="h4">{totalInteractions}</Typography>
                  </CardContent>
                </Card>
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 2.4 }}>
                <Card>
                  <CardContent>
                    <Typography color="text.secondary" gutterBottom variant="body2">
                      👥 Unique Students
                    </Typography>
                    <Typography variant="h4">{uniqueStudents}</Typography>
                  </CardContent>
                </Card>
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 2.4 }}>
                <Card>
                  <CardContent>
                    <Typography color="text.secondary" gutterBottom variant="body2">
                      👤 Active Advisors
                    </Typography>
                    <Typography variant="h4">{uniqueAdvisors}</Typography>
                  </CardContent>
                </Card>
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 2.4 }}>
                <Card>
                  <CardContent>
                    <Typography color="text.secondary" gutterBottom variant="body2">
                      🏢 In-Person Sessions
                    </Typography>
                    <Typography variant="h4">{inPersonCount}</Typography>
                  </CardContent>
                </Card>
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 2.4 }}>
                <Card>
                  <CardContent>
                    <Typography color="text.secondary" gutterBottom variant="body2">
                      📈 Avg/Day
                    </Typography>
                    <Typography variant="h4">{avgPerDay.toFixed(1)}</Typography>
                  </CardContent>
                </Card>
              </Grid>
            </Grid>
          </Paper>

          {/* Student Engagement Metrics */}
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" sx={{ mb: 2 }}>👥 Student Engagement Metrics</Typography>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, md: 4 }}>
                <Card>
                  <CardContent>
                    <Typography color="text.secondary" gutterBottom>
                      📊 Avg Interactions/Student
                    </Typography>
                    <Typography variant="h4">{avgInteractionsPerStudent.toFixed(1)}</Typography>
                  </CardContent>
                </Card>
              </Grid>
              <Grid size={{ xs: 12, md: 4 }}>
                <Card>
                  <CardContent>
                    <Typography color="text.secondary" gutterBottom>
                      🔄 Repeat Students
                    </Typography>
                    <Typography variant="h4">{repeatStudents}</Typography>
                  </CardContent>
                </Card>
              </Grid>
              <Grid size={{ xs: 12, md: 4 }}>
                <Card>
                  <CardContent>
                    <Typography color="text.secondary" gutterBottom>
                      🏆 Max Interactions (One Student)
                    </Typography>
                    <Typography variant="h4">{maxInteractions}</Typography>
                  </CardContent>
                </Card>
              </Grid>
            </Grid>
          </Paper>

          {/* Search and Data Table */}
          <Paper sx={{ p: 3, mb: 3 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Typography variant="h6">📋 Detailed Interaction Records</Typography>
              <Button
                variant="outlined"
                startIcon={<DownloadIcon />}
                onClick={handleDownloadCSV}
              >
                Download CSV
              </Button>
            </Box>

            <TextField
              fullWidth
              placeholder="🔍 Search by student ID, advisor, services, or notes..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              sx={{ mb: 2 }}
              InputProps={{
                startAdornment: <SearchIcon sx={{ mr: 1, color: 'text.secondary' }} />,
              }}
            />

            {searchTerm && (
              <Alert severity="info" sx={{ mb: 2 }}>
                🔍 Search found {filteredInteractions.length} matching interactions
              </Alert>
            )}

            <DataGrid
              rows={filteredInteractions.map((row, idx) => ({ id: row.interaction_id || idx, ...row }))}
              columns={columns}
              initialState={{
                pagination: { paginationModel: { pageSize: 10 } },
                sorting: { sortModel: [{ field: 'interaction_date', sort: 'desc' }] },
              }}
              pageSizeOptions={[10, 25, 50, 100]}
              autoHeight
              disableRowSelectionOnClick
            />
          </Paper>

          {/* Analytics Dashboard */}
          <Paper sx={{ p: 3 }}>
            <Typography variant="h6" sx={{ mb: 2 }}>📈 Analytics Dashboard</Typography>

            <Tabs value={tabValue} onChange={(e, newValue) => setTabValue(newValue)} sx={{ mb: 3 }}>
              <Tab label="🛠️ Services Analysis" />
              <Tab label="👤 Advisor Performance" />
              <Tab label="📅 Time Trends" />
              <Tab label="📍 Modality Breakdown" />
            </Tabs>

            {/* Services Analysis */}
            {tabValue === 0 && (
              <Box>
                <Typography variant="subtitle1" sx={{ mb: 2 }}>Services Requested</Typography>
                <ResponsiveContainer width="100%" height={400}>
                  <BarChart data={servicesData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" angle={-45} textAnchor="end" height={100} />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="value" fill="#1e3a5f" name="Count" />
                  </BarChart>
                </ResponsiveContainer>
              </Box>
            )}

            {/* Advisor Performance */}
            {tabValue === 1 && (
              <Box>
                <Typography variant="subtitle1" sx={{ mb: 2 }}>Interactions by Advisor</Typography>
                <ResponsiveContainer width="100%" height={400}>
                  <BarChart data={advisorData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" angle={-45} textAnchor="end" height={100} />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="value" fill="#2c5082" name="Interactions" />
                  </BarChart>
                </ResponsiveContainer>
              </Box>
            )}

            {/* Time Trends */}
            {tabValue === 2 && (
              <Box>
                <Typography variant="subtitle1" sx={{ mb: 2 }}>Interactions Over Time</Typography>
                <ResponsiveContainer width="100%" height={400}>
                  <LineChart data={timeData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" angle={-45} textAnchor="end" height={100} />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="count" stroke="#1e3a5f" strokeWidth={2} name="Daily Interactions" />
                  </LineChart>
                </ResponsiveContainer>
              </Box>
            )}

            {/* Modality Breakdown */}
            {tabValue === 3 && (
              <Box sx={{ display: 'flex', justifyContent: 'center' }}>
                <ResponsiveContainer width="100%" height={400}>
                  <PieChart>
                    <Pie
                      data={modalityData}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={(props: any) => `${props.name}: ${((props.percent || 0) * 100).toFixed(0)}%`}
                      outerRadius={150}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {modalityData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </Box>
            )}
          </Paper>
        </>
      )}

      {!isLoading && interactions.length === 0 && !error && (
        <Alert severity="info">
          No interaction records found for the selected date range and filters.
        </Alert>
      )}
    </Box>
  );
}
