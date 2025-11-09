'use client';

import { useState, useEffect } from 'react';
import * as React from 'react';
import {
  Box,
  Typography,
  Paper,
  Button,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Alert,
  CircularProgress,
  Grid,
  Tabs,
  Tab,
  MenuItem,
  Card,
  CardContent,
  Chip,
  Select,
  FormControl,
  InputLabel,
} from '@mui/material';
import {
  Delete as DeleteIcon,
  Refresh as RefreshIcon,
  Download as DownloadIcon,
} from '@mui/icons-material';
import { DataGrid, GridColDef, GridRenderCellParams } from '@mui/x-data-grid';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminApi } from '@/services/api/adminApi';
import type { SharkPALS } from '@/services/api/adminApi';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { useAdmin } from '@/contexts/AdminContext';

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;
  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`shark-pals-tabpanel-${index}`}
      aria-labelledby={`shark-pals-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ pt: 3 }}>{children}</Box>}
    </div>
  );
}

export function SharkPalsManagement() {
  const [tabValue, setTabValue] = useState(0);
  const [selectedTerm, setSelectedTerm] = useState<string>('All Terms');
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedAssignment, setSelectedAssignment] = useState<SharkPALS | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [analyticsTerm, setAnalyticsTerm] = useState<string>('');
  const [comparisonTerm, setComparisonTerm] = useState<string>('None');

  const { adminEmail } = useAdmin();
  const queryClient = useQueryClient();
  const availableTerms = adminApi.generateTerms();

  // Set default analytics term
  if (!analyticsTerm && availableTerms.length > 0) {
    setAnalyticsTerm(availableTerms[0]);
  }

  // Get all Shark PALS assignments
  const { data: allAssignments = [], isLoading: loadingAll, refetch: refetchAll } = useQuery({
    queryKey: ['adminSharkPalsAll'],
    queryFn: () => adminApi.getAllSharkPALS(),
    enabled: selectedTerm === 'All Terms',
  });

  // Get Shark PALS assignments by term
  const { data: termAssignments = [], isLoading: loadingTerm, refetch: refetchTerm } = useQuery({
    queryKey: ['adminSharkPalsTerm', selectedTerm],
    queryFn: () => adminApi.getSharkPALSByTerm(selectedTerm),
    enabled: selectedTerm !== 'All Terms',
  });

  // Get analytics data
  const { data: analyticsData = [], isLoading: loadingAnalytics } = useQuery({
    queryKey: ['adminSharkPalsAnalytics', analyticsTerm],
    queryFn: () => adminApi.getSharkPALSByTerm(analyticsTerm),
    enabled: !!analyticsTerm && tabValue === 2,
  });

  // Get comparison data
  const { data: comparisonData = [] } = useQuery({
    queryKey: ['adminSharkPalsComparison', comparisonTerm],
    queryFn: () => adminApi.getSharkPALSByTerm(comparisonTerm),
    enabled: comparisonTerm !== 'None' && tabValue === 2,
  });

  const assignments = selectedTerm === 'All Terms' ? allAssignments : termAssignments;
  const isLoading = selectedTerm === 'All Terms' ? loadingAll : loadingTerm;

  // Delete Shark PALS assignment mutation
  const deleteAssignmentMutation = useMutation({
    mutationFn: (palsId: number) => adminApi.deleteSharkPALS(palsId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminSharkPalsAll'] });
      queryClient.invalidateQueries({ queryKey: ['adminSharkPalsTerm'] });
      setDeleteDialogOpen(false);
      setSelectedAssignment(null);
      setSuccess('Shark PALS assignment deleted successfully!');
    },
    onError: (error) => {
      setError(error instanceof Error ? error.message : 'Failed to delete assignment');
    },
  });

  // Create missing tutor logins mutation
  const createTutorLoginsMutation = useMutation({
    mutationFn: () => adminApi.createMissingTutorLogins(adminEmail || 'system@mdc.edu'),
    onSuccess: (result) => {
      if (result.status === 'success') {
        setSuccess(`✅ Created ${result.count} missing tutor accounts!${result.failed ? ` (${result.failed} failed)` : ''}`);
      } else {
        setError(result.message || 'Failed to create tutor logins');
      }
    },
    onError: (error) => {
      setError(error instanceof Error ? error.message : 'Failed to create tutor logins');
    },
  });

  const handleDeleteAssignment = (assignment: SharkPALS) => {
    setSelectedAssignment(assignment);
    setDeleteDialogOpen(true);
  };

  const handleConfirmDelete = () => {
    if (selectedAssignment && selectedAssignment.PALS_ID) {
      deleteAssignmentMutation.mutate(selectedAssignment.PALS_ID);
    }
  };

  const handleRefresh = () => {
    if (selectedTerm === 'All Terms') {
      refetchAll();
    } else {
      refetchTerm();
    }
  };

  // Prepare data grid rows
  const rows = Array.isArray(assignments) ? assignments.map((assignment: any, index: number) => ({
    id: assignment.PALS_ID || index,
    palsId: assignment.PALS_ID,
    studentId: assignment.EMPLID || 'N/A',
    studentName: assignment.StudentName || 'N/A',
    term: assignment.Term || 'N/A',
    category: assignment.Category || 'N/A',
    courseCode: assignment.CourseCode || 'N/A',
    faculty: assignment.FacultyName || 'N/A',
    classRef: assignment.ClassReference || 'N/A',
    dateAssigned: assignment.DateAssigned || 'N/A',
    rawAssignment: assignment,
  })) : [];

  const columns: GridColDef[] = [
    { field: 'studentId', headerName: 'Student ID', width: 130, filterable: true },
    { field: 'studentName', headerName: 'Student Name', width: 180, filterable: true },
    { field: 'term', headerName: 'Term', width: 130, filterable: true },
    { field: 'category', headerName: 'Category', width: 150, filterable: true },
    { field: 'courseCode', headerName: 'Course', width: 120, filterable: true },
    { field: 'faculty', headerName: 'Faculty', width: 180, filterable: true },
    { field: 'classRef', headerName: 'Class Ref', width: 120, filterable: true },
    {
      field: 'actions',
      headerName: 'Actions',
      width: 100,
      sortable: false,
      filterable: false,
      renderCell: (params: GridRenderCellParams) => (
        <IconButton
          size="small"
          onClick={() => handleDeleteAssignment(params.row.rawAssignment)}
          color="error"
        >
          <DeleteIcon />
        </IconButton>
      ),
    },
  ];

  // Analytics calculations
  const totalAssignments = analyticsData.length;
  const uniqueStudents = new Set(analyticsData.map(a => a.EMPLID)).size;
  const tutorsCount = analyticsData.filter(a => a.Category === 'Tutor').length;
  const leadersCount = analyticsData.filter(a => a.Category === 'Leader').length;

  // Category breakdown
  const categoryData = Object.entries(
    analyticsData.reduce((acc: Record<string, number>, assignment) => {
      const category = assignment.Category || 'Unknown';
      acc[category] = (acc[category] || 0) + 1;
      return acc;
    }, {})
  ).map(([name, count]) => ({ name, count }));

  // Course breakdown
  const courseData = Object.entries(
    analyticsData.reduce((acc: Record<string, number>, assignment) => {
      if (assignment.CourseCode) {
        const courses = assignment.CourseCode.split(',').map(c => c.trim());
        courses.forEach(course => {
          if (course) acc[course] = (acc[course] || 0) + 1;
        });
      }
      return acc;
    }, {})
  ).map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 15);

  // Faculty breakdown
  const facultyData = Object.entries(
    analyticsData
      .filter(a => a.FacultyName && a.Category && ['Lab Assistant', 'Learning Assistant'].includes(a.Category))
      .reduce((acc: Record<string, number>, assignment) => {
        if (assignment.FacultyName) {
          acc[assignment.FacultyName] = (acc[assignment.FacultyName] || 0) + 1;
        }
        return acc;
      }, {})
  ).map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  // Comparison metrics
  const comparisonMetrics = comparisonTerm !== 'None' ? {
    assignmentDelta: totalAssignments - comparisonData.length,
    studentDelta: uniqueStudents - new Set(comparisonData.map(a => a.EMPLID)).size,
  } : null;

  // Download CSV
  const handleDownloadAnalytics = () => {
    if (analyticsData.length === 0) return;

    const headers = ['PALS_ID', 'EMPLID', 'Category', 'Term', 'CourseCode', 'ClassReference', 'FacultyName', 'CreatedBy', 'DateAssigned'];
    const csvContent = [
      headers.join(','),
      ...analyticsData.map(row =>
        headers.map(header => JSON.stringify(row[header as keyof SharkPALS] || '')).join(',')
      )
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shark_pals_analytics_${analyticsTerm.replace(' ', '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Box>
      {/* Alerts */}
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

      {/* Tabs */}
      <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
        <Tabs value={tabValue} onChange={(e, newValue) => setTabValue(newValue)}>
          <Tab label="📋 View Assignments" />
          <Tab label="➕ Create Assignment" />
          <Tab label="📊 Term Analytics" />
          <Tab label="👥 Tutor Accounts" />
          <Tab label="📅 Tutor Availability" />
        </Tabs>
      </Box>

      {/* Tab 1: View Assignments */}
      <TabPanel value={tabValue} index={0}>
        <Box sx={{ mb: 3, display: 'flex', gap: 2, alignItems: 'center' }}>
          <TextField
            select
            label="🗓️ Filter by Term"
            value={selectedTerm}
            onChange={(e) => setSelectedTerm(e.target.value)}
            sx={{ minWidth: 200 }}
          >
            <MenuItem value="All Terms">All Terms</MenuItem>
            {availableTerms.map((term) => (
              <MenuItem key={term} value={term}>{term}</MenuItem>
            ))}
          </TextField>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={handleRefresh}
            disabled={isLoading}
          >
            Refresh
          </Button>
        </Box>

        {/* Summary Metrics */}
        {!isLoading && rows.length > 0 && (
          <Grid container spacing={2} sx={{ mb: 3 }}>
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <Card>
                <CardContent>
                  <Typography color="text.secondary" gutterBottom>Total Assignments</Typography>
                  <Typography variant="h4">{rows.length}</Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <Card>
                <CardContent>
                  <Typography color="text.secondary" gutterBottom>Unique Students</Typography>
                  <Typography variant="h4">{new Set(rows.map(r => r.studentId)).size}</Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <Card>
                <CardContent>
                  <Typography color="text.secondary" gutterBottom>Categories</Typography>
                  <Typography variant="h4">{new Set(rows.map(r => r.category)).size}</Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <Card>
                <CardContent>
                  <Typography color="text.secondary" gutterBottom>Current Term</Typography>
                  <Typography variant="h4">{selectedTerm !== 'All Terms' ? rows.length : '-'}</Typography>
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        )}

        {/* Assignments Table */}
        {isLoading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
            <CircularProgress />
          </Box>
        ) : rows.length === 0 ? (
          <Alert severity="info">
            No Shark PALS assignments found for {selectedTerm}.
          </Alert>
        ) : (
          <Paper sx={{ height: 600, width: '100%' }}>
            <DataGrid
              rows={rows}
              columns={columns}
              checkboxSelection
              pageSizeOptions={[10, 25, 50, 100]}
              initialState={{
                pagination: { paginationModel: { pageSize: 25 } },
              }}
              sx={{
                '& .MuiDataGrid-cell:focus': { outline: 'none' },
                '& .MuiDataGrid-row:hover': { backgroundColor: 'action.hover' },
              }}
            />
          </Paper>
        )}
      </TabPanel>

      {/* Tab 2: Create Assignment */}
      <TabPanel value={tabValue} index={1}>
        <CreateAssignmentForm
          availableTerms={availableTerms}
          adminEmail={adminEmail}
          onSuccess={(message) => {
            setSuccess(message);
            queryClient.invalidateQueries({ queryKey: ['adminSharkPalsAll'] });
            queryClient.invalidateQueries({ queryKey: ['adminSharkPalsTerm'] });
          }}
          onError={(message) => setError(message)}
        />
      </TabPanel>

      {/* Tab 3: Term Analytics */}
      <TabPanel value={tabValue} index={2}>
        <Box sx={{ mb: 3, display: 'flex', gap: 2, alignItems: 'center' }}>
          <TextField
            select
            label="🗓️ Select Term for Analytics"
            value={analyticsTerm}
            onChange={(e) => setAnalyticsTerm(e.target.value)}
            sx={{ minWidth: 200 }}
          >
            {availableTerms.map((term) => (
              <MenuItem key={term} value={term}>{term}</MenuItem>
            ))}
          </TextField>
          <Button
            variant="outlined"
            startIcon={<DownloadIcon />}
            onClick={handleDownloadAnalytics}
            disabled={analyticsData.length === 0}
          >
            Download CSV
          </Button>
        </Box>

        {loadingAnalytics ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
            <CircularProgress />
          </Box>
        ) : analyticsData.length === 0 ? (
          <Alert severity="info">No data found for {analyticsTerm}.</Alert>
        ) : (
          <>
            {/* Analytics Metrics */}
            <Grid container spacing={2} sx={{ mb: 3 }}>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <Card>
                  <CardContent>
                    <Typography color="text.secondary" gutterBottom>📋 Total Assignments</Typography>
                    <Typography variant="h4">{totalAssignments}</Typography>
                  </CardContent>
                </Card>
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <Card>
                  <CardContent>
                    <Typography color="text.secondary" gutterBottom>👥 Unique Students</Typography>
                    <Typography variant="h4">{uniqueStudents}</Typography>
                  </CardContent>
                </Card>
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <Card>
                  <CardContent>
                    <Typography color="text.secondary" gutterBottom>👨‍🏫 Tutors</Typography>
                    <Typography variant="h4">{tutorsCount}</Typography>
                  </CardContent>
                </Card>
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <Card>
                  <CardContent>
                    <Typography color="text.secondary" gutterBottom>🌟 Leaders</Typography>
                    <Typography variant="h4">{leadersCount}</Typography>
                  </CardContent>
                </Card>
              </Grid>
            </Grid>

            {/* Category Breakdown */}
            {categoryData.length > 0 && (
              <Paper sx={{ p: 3, mb: 3 }}>
                <Typography variant="h6" gutterBottom>📊 Assignments by Category</Typography>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={categoryData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="count" fill="#1e3a5f" />
                  </BarChart>
                </ResponsiveContainer>
              </Paper>
            )}

            {/* Course Breakdown */}
            {courseData.length > 0 && (
              <Paper sx={{ p: 3, mb: 3 }}>
                <Typography variant="h6" gutterBottom>📚 Assignments by Course (Top 15)</Typography>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={courseData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="count" fill="#2c5082" />
                  </BarChart>
                </ResponsiveContainer>
              </Paper>
            )}

            {/* Faculty Breakdown */}
            {facultyData.length > 0 && (
              <Paper sx={{ p: 3, mb: 3 }}>
                <Typography variant="h6" gutterBottom>👨‍🏫 Assignments by Faculty</Typography>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={facultyData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="count" fill="#3d6ba8" />
                  </BarChart>
                </ResponsiveContainer>
              </Paper>
            )}

            {/* Comparison */}
            <Box sx={{ mb: 3 }}>
              <TextField
                select
                label="🔄 Compare With Term (optional)"
                value={comparisonTerm}
                onChange={(e) => setComparisonTerm(e.target.value)}
                sx={{ minWidth: 200 }}
              >
                <MenuItem value="None">None</MenuItem>
                {availableTerms.filter(t => t !== analyticsTerm).map((term) => (
                  <MenuItem key={term} value={term}>{term}</MenuItem>
                ))}
              </TextField>
            </Box>

            {comparisonMetrics && (
              <Grid container spacing={2}>
                <Grid size={{ xs: 12, sm: 4 }}>
                  <Card>
                    <CardContent>
                      <Typography color="text.secondary" gutterBottom>📝 Assignment Change</Typography>
                      <Typography variant="h4">
                        {totalAssignments}
                        <Typography component="span" color={comparisonMetrics.assignmentDelta >= 0 ? 'success.main' : 'error.main'} sx={{ ml: 1, fontSize: '1rem' }}>
                          ({comparisonMetrics.assignmentDelta >= 0 ? '+' : ''}{comparisonMetrics.assignmentDelta})
                        </Typography>
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid size={{ xs: 12, sm: 4 }}>
                  <Card>
                    <CardContent>
                      <Typography color="text.secondary" gutterBottom>👥 Student Change</Typography>
                      <Typography variant="h4">
                        {uniqueStudents}
                        <Typography component="span" color={comparisonMetrics.studentDelta >= 0 ? 'success.main' : 'error.main'} sx={{ ml: 1, fontSize: '1rem' }}>
                          ({comparisonMetrics.studentDelta >= 0 ? '+' : ''}{comparisonMetrics.studentDelta})
                        </Typography>
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
              </Grid>
            )}
          </>
        )}
      </TabPanel>

      {/* Tab 4: Tutor Accounts */}
      <TabPanel value={tabValue} index={3}>
        <Typography variant="h6" gutterBottom>
          👥 Tutor Account Management
        </Typography>
        <Alert severity="info" sx={{ mb: 3 }}>
          This tool creates login accounts for tutors that don't have them yet.
        </Alert>

        <Button
          variant="contained"
          onClick={() => createTutorLoginsMutation.mutate()}
          disabled={createTutorLoginsMutation.isPending}
        >
          {createTutorLoginsMutation.isPending ? <CircularProgress size={24} /> : 'Create Missing Tutor Accounts'}
        </Button>

        <Paper sx={{ p: 3, mt: 3 }}>
          <Typography variant="h6" gutterBottom>ℹ️ About Tutor Accounts</Typography>
          <Typography paragraph>
            When tutors are added to the Shark PALS system with the "Tutor" category, they need corresponding login accounts to access the Tutor Session Tracker.
          </Typography>
          <Typography variant="subtitle2" gutterBottom>This tool:</Typography>
          <ul>
            <li>Finds all tutors in the SharkPALS table that don't have login accounts</li>
            <li>Retrieves their email addresses from the Students_Demographics table</li>
            <li>Creates new accounts with temporary passwords in the TutorLogins table</li>
            <li>Marks the passwords as temporary so tutors will be prompted to change them on first login</li>
          </ul>
          <Typography variant="caption" color="text.secondary">
            Note: Tutors will use their MDC email address and a temporary password to log in initially.
          </Typography>
        </Paper>
      </TabPanel>

      {/* Tab 5: Tutor Availability */}
      <TabPanel value={tabValue} index={4}>
        <TutorAvailabilityManager />
      </TabPanel>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)}>
        <DialogTitle>Confirm Delete</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete this Shark PALS assignment? This action cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)}>Cancel</Button>
          <Button
            onClick={handleConfirmDelete}
            color="error"
            variant="contained"
            disabled={deleteAssignmentMutation.isPending}
          >
            {deleteAssignmentMutation.isPending ? <CircularProgress size={20} /> : 'Delete'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

// Create Assignment Form Component
interface CreateAssignmentFormProps {
  availableTerms: string[];
  adminEmail: string | null;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

function CreateAssignmentForm({ availableTerms, adminEmail, onSuccess, onError }: CreateAssignmentFormProps) {
  const [emplid, setEmplid] = useState('');
  const [term, setTerm] = useState(availableTerms[0] || '');
  const [category, setCategory] = useState('Tutor');
  const [selectedCourses, setSelectedCourses] = useState<string[]>([]);
  const [classReference, setClassReference] = useState('');
  const [facultyName, setFacultyName] = useState('');
  const [coursesMenuOpen, setCoursesMenuOpen] = useState(false);

  const queryClient = useQueryClient();

  // Get class codes
  const { data: classCodesResponse } = useQuery({
    queryKey: ['classCodesDropdown'],
    queryFn: () => adminApi.listClassCodes(),
  });

  const classCodes: string[] = Array.isArray(classCodesResponse)
    ? classCodesResponse.map((code: any) => (Array.isArray(code) && code.length > 1 ? code[1] : code.class_code || '')).filter(Boolean).sort()
    : [];

  const addAssignmentMutation = useMutation({
    mutationFn: (assignmentData: any) => adminApi.addSharkPALS(assignmentData),
    onSuccess: () => {
      onSuccess('✅ Assignment added successfully!');
      // Reset form
      setEmplid('');
      setSelectedCourses([]);
      setClassReference('');
      setFacultyName('');
    },
    onError: (error: any) => {
      onError(error instanceof Error ? error.message : 'Failed to add assignment');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    // Validation
    const errors: string[] = [];
    if (!emplid || emplid.length !== 10 || !/^\d+$/.test(emplid)) {
      errors.push('⚠️ Please enter a valid 10-digit EMPLID.');
    }
    if (category === 'Tutor' && selectedCourses.length === 0) {
      errors.push('⚠️ Course code is mandatory for Tutors.');
    }
    if (['Lab Assistant', 'Learning Assistant'].includes(category)) {
      if (selectedCourses.length === 0) errors.push(`⚠️ Course code is mandatory for ${category}.`);
      if (!classReference.trim()) errors.push(`⚠️ Class reference is mandatory for ${category}.`);
      if (!facultyName.trim()) errors.push(`⚠️ Faculty name is mandatory for ${category}.`);
    }

    if (errors.length > 0) {
      onError(errors.join(' '));
      return;
    }

    const assignmentData = {
      emplid,
      term,
      category,
      course_code: selectedCourses.join(','),
      class_reference: classReference.trim(),
      faculty_name: facultyName.trim(),
      created_by: adminEmail || 'system@mdc.edu',
    };

    addAssignmentMutation.mutate(assignmentData);
  };

  return (
    <Box component="form" onSubmit={handleSubmit}>
      <Grid container spacing={3}>
        <Box sx={{ flex: 1 }}>
          <Typography variant="h6" gutterBottom>Basic Information</Typography>
          <TextField
            fullWidth
            label="👤 Student EMPLID"
            value={emplid}
            onChange={(e) => setEmplid(e.target.value)}
            placeholder="Enter 10-digit ID"
            required
            sx={{ mb: 2 }}
          />
          <TextField
            select
            fullWidth
            label="🗓️ Term"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            required
            sx={{ mb: 2 }}
          >
            {availableTerms.map((t) => (
              <MenuItem key={t} value={t}>{t}</MenuItem>
            ))}
          </TextField>
          <TextField
            select
            fullWidth
            label="🏷️ Category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            required
          >
            <MenuItem value="Tutor">Tutor</MenuItem>
            <MenuItem value="Lab Assistant">Lab Assistant</MenuItem>
            <MenuItem value="Learning Assistant">Learning Assistant</MenuItem>
            <MenuItem value="Leader">Leader</MenuItem>
          </TextField>
        </Box>

        <Box sx={{ flex: 1 }}>
          <Typography variant="h6" gutterBottom>Assignment Details</Typography>

          {category === 'Tutor' && (
            <>
              <Alert severity="info" sx={{ mb: 2 }}>
                📚 <strong>For Tutors:</strong> Course codes are required
              </Alert>
              <FormControl fullWidth>
                <InputLabel>📚 Course Codes *</InputLabel>
                <Select
                  multiple
                  value={selectedCourses}
                  onChange={(e) => setSelectedCourses(e.target.value as string[])}
                  open={coursesMenuOpen}
                  onOpen={() => setCoursesMenuOpen(true)}
                  onClose={() => setCoursesMenuOpen(false)}
                  label="📚 Course Codes *"
                  renderValue={(selected) =>
                    selected.length === 0 ? (
                      <Typography color="text.secondary">
                        Select courses...
                      </Typography>
                    ) : (
                      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                        {selected.map((value) => (
                          <Chip key={value} label={value} size="small" />
                        ))}
                      </Box>
                    )
                  }
                  sx={{
                    '& .MuiSelect-select': {
                      minHeight: '56px',
                      display: 'flex',
                      alignItems: 'center',
                    },
                  }}
                >
                  {classCodes.map((code) => (
                    <MenuItem
                      key={code}
                      value={code}
                      selected={selectedCourses.indexOf(code) > -1}
                    >
                      {code}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </>
          )}

          {['Lab Assistant', 'Learning Assistant'].includes(category) && (
            <>
              <Alert severity="info" sx={{ mb: 2 }}>
                📚 <strong>For {category}:</strong> Course codes, class reference, and faculty name are required
              </Alert>
              <FormControl fullWidth sx={{ mb: 2 }}>
                <InputLabel>📚 Course Codes *</InputLabel>
                <Select
                  multiple
                  value={selectedCourses}
                  onChange={(e) => setSelectedCourses(e.target.value as string[])}
                  open={coursesMenuOpen}
                  onOpen={() => setCoursesMenuOpen(true)}
                  onClose={() => setCoursesMenuOpen(false)}
                  label="📚 Course Codes *"
                  renderValue={(selected) =>
                    selected.length === 0 ? (
                      <Typography color="text.secondary">
                        Select courses...
                      </Typography>
                    ) : (
                      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                        {selected.map((value) => (
                          <Chip key={value} label={value} size="small" />
                        ))}
                      </Box>
                    )
                  }
                  sx={{
                    '& .MuiSelect-select': {
                      minHeight: '56px',
                      display: 'flex',
                      alignItems: 'center',
                    },
                  }}
                >
                  {classCodes.map((code) => (
                    <MenuItem
                      key={code}
                      value={code}
                      selected={selectedCourses.indexOf(code) > -1}
                    >
                      {code}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <TextField
                fullWidth
                label="📝 Class References *"
                value={classReference}
                onChange={(e) => setClassReference(e.target.value)}
                placeholder="REF001, REF002, REF003"
                multiline
                rows={2}
                sx={{ mb: 2 }}
              />
              <TextField
                fullWidth
                label="👨‍🏫 Faculty Name *"
                value={facultyName}
                onChange={(e) => setFacultyName(e.target.value)}
                placeholder="Dr. John Smith"
              />
            </>
          )}

          {category === 'Leader' && (
            <Alert severity="info">
              👑 <strong>For Leaders:</strong> No additional fields required
              <Typography variant="caption" display="block" sx={{ mt: 1 }}>
                Leaders don't require course assignments or faculty information.
              </Typography>
            </Alert>
          )}
        </Box>

        <Grid size={{ xs: 12 }}>
          <Button
            type="submit"
            variant="contained"
            size="large"
            fullWidth
            disabled={addAssignmentMutation.isPending}
          >
            {addAssignmentMutation.isPending ? <CircularProgress size={24} /> : '✨ Add Assignment'}
          </Button>
        </Grid>
      </Grid>
    </Box>
  );
}

// Tutor Availability Manager Component
function TutorAvailabilityManager() {
  const [selectedTutor, setSelectedTutor] = useState<string>('');
  const [selectedTerm, setSelectedTerm] = useState<string>('');
  const [dayOfWeek, setDayOfWeek] = useState<string>('');
  const [startTime, setStartTime] = useState<string>('');
  const [endTime, setEndTime] = useState<string>('');
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const queryClient = useQueryClient();

  // Generate available terms (current and next year)
  const generateTerms = () => {
    const currentYear = new Date().getFullYear();
    const terms: string[] = [];

    // Generate terms for current and next year
    for (let year = currentYear; year <= currentYear + 1; year++) {
      terms.push(`Spring ${year}`);
      terms.push(`Summer ${year}`);
      terms.push(`Fall ${year}`);
    }

    return terms;
  };

  const availableTerms = generateTerms();

  // Calculate current term based on current date
  const getCurrentTerm = () => {
    const now = new Date();
    const month = now.getMonth() + 1; // 1-12
    const year = now.getFullYear();

    let semester: string;
    let termYear: number;

    if (month >= 8 && month <= 12) {
      // Mid August to end of December = Fall
      semester = 'Fall';
      termYear = year;
    } else if (month >= 1 && month <= 4) {
      // January 1st to end of April = Spring
      semester = 'Spring';
      termYear = year;
    } else {
      // May to July = Summer
      semester = 'Summer';
      termYear = year;
    }

    return `${semester} ${termYear}`;
  };

  // Set default term to current term based on date
  useEffect(() => {
    if (availableTerms.length > 0 && !selectedTerm) {
      const currentTerm = getCurrentTerm();
      // Check if current term exists in available terms
      if (availableTerms.includes(currentTerm)) {
        setSelectedTerm(currentTerm);
      } else {
        // Fallback to first available term if current term not found
        setSelectedTerm(availableTerms[0]);
      }
    }
  }, [availableTerms, selectedTerm]);

  // Get all Shark PALS
  const { data: allSharkPals } = useQuery({
    queryKey: ['allSharkPals'],
    queryFn: () => adminApi.getAllSharkPALS(),
  });

  // Filter tutors by selected term
  const tutors = React.useMemo(() => {
    if (!selectedTerm || !allSharkPals) return [];

    // Filter for the selected term and Tutor category
    const tutorsForTerm = allSharkPals.filter((item: any) =>
      item.Term === selectedTerm && item.Category === 'Tutor'
    );

    // Create unique tutor list by EMPLID with student name
    const tutorMap = new Map();
    tutorsForTerm.forEach((t: any) => {
      if (!tutorMap.has(t.EMPLID)) {
        tutorMap.set(t.EMPLID, {
          EMPLID: t.EMPLID,
          StudentName: t.StudentName,
          Term: t.Term,
          // Collect all course codes for this tutor
          CourseCodes: [t.CourseCode]
        });
      } else {
        // Add course code to existing tutor
        const existing = tutorMap.get(t.EMPLID);
        if (t.CourseCode && !existing.CourseCodes.includes(t.CourseCode)) {
          existing.CourseCodes.push(t.CourseCode);
        }
      }
    });

    return Array.from(tutorMap.values());
  }, [allSharkPals, selectedTerm]);

  // Get availability for selected tutor
  const { data: availabilityData, refetch: refetchAvailability } = useQuery({
    queryKey: ['tutorAvailability', selectedTutor, selectedTerm],
    queryFn: () => adminApi.getTutorAvailability(selectedTutor, selectedTerm),
    enabled: !!selectedTutor && !!selectedTerm,
  });

  const availability = Array.isArray(availabilityData) ? availabilityData : [];

  // Add availability mutation
  const addAvailabilityMutation = useMutation({
    mutationFn: (data: any) => adminApi.addTutorAvailability(data),
    onSuccess: () => {
      setSuccess('✅ Availability slot added successfully!');
      setError(null);
      setDayOfWeek('');
      setStartTime('');
      setEndTime('');
      refetchAvailability();
    },
    onError: (err: any) => {
      setError(err.message || 'Failed to add availability slot');
      setSuccess(null);
    },
  });

  // Delete availability mutation
  const deleteAvailabilityMutation = useMutation({
    mutationFn: (availabilityId: number) => adminApi.deleteTutorAvailability(availabilityId),
    onSuccess: () => {
      setSuccess('✅ Availability slot deleted successfully!');
      setError(null);
      refetchAvailability();
    },
    onError: (err: any) => {
      setError(err.message || 'Failed to delete availability slot');
      setSuccess(null);
    },
  });

  const handleAddAvailability = () => {
    console.log('🎯 handleAddAvailability called', {
      selectedTutor,
      selectedTerm,
      dayOfWeek,
      startTime,
      endTime
    });

    if (!selectedTutor || !selectedTerm || !dayOfWeek || !startTime || !endTime) {
      console.error('❌ Missing required fields');
      setError('Please fill in all fields');
      return;
    }

    // Convert day name to day number (1=Monday, 2=Tuesday, ..., 7=Sunday)
    const dayMap: { [key: string]: number } = {
      'Monday': 1,
      'Tuesday': 2,
      'Wednesday': 3,
      'Thursday': 4,
      'Friday': 5,
      'Saturday': 6,
      'Sunday': 7
    };

    console.log('✅ All fields valid, submitting...');
    addAvailabilityMutation.mutate({
      tutor_emplid: selectedTutor,
      term: selectedTerm,
      day_of_week: dayMap[dayOfWeek],
      start_time: startTime, // Keep as HH:MM format
      end_time: endTime, // Keep as HH:MM format
    });
  };

  const daysOfWeek = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  // Convert day number to day name
  const getDayName = (dayValue: any) => {
    // If it's already a string, return it
    if (typeof dayValue === 'string') return dayValue;

    // If it's a number, convert it (assuming 0=Sunday or 1=Monday)
    const dayNum = parseInt(dayValue, 10);

    // Try both formats: 0-6 (Sunday first) and 1-7 (Monday first)
    const dayMap0to6 = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const dayMap1to7 = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

    // Most databases use 1-7 with Monday=1
    if (dayNum >= 1 && dayNum <= 7) {
      return dayMap1to7[dayNum - 1];
    }

    // Fallback to 0-6 format
    if (dayNum >= 0 && dayNum <= 6) {
      return dayMap0to6[dayNum];
    }

    return dayValue.toString();
  };

  // Format time from integer HHMM to HH:MM string
  const formatTime = (time: any) => {
    if (typeof time === 'string' && time.includes(':')) return time;

    const timeStr = time.toString().padStart(4, '0');
    return `${timeStr.slice(0, 2)}:${timeStr.slice(2)}`;
  };

  // Debug: Log state changes
  React.useEffect(() => {
    console.log('📊 State Update:', {
      dayOfWeek,
      startTime,
      endTime,
      isDisabled: !dayOfWeek || !startTime || !endTime
    });
  }, [dayOfWeek, startTime, endTime]);

  return (
    <Box>
      <Typography variant="h6" gutterBottom>
        📅 Tutor Availability Management
      </Typography>
      <Alert severity="info" sx={{ mb: 3 }}>
        Set weekly availability schedules for tutors to help students book sessions.
      </Alert>

      {success && (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccess(null)}>
          {success}
        </Alert>
      )}

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Grid container spacing={3}>
        {/* Select Term first, then Tutor */}
        <Grid size={{ xs: 12, md: 6 }}>
          <FormControl fullWidth>
            <InputLabel>Select Term</InputLabel>
            <Select
              value={selectedTerm}
              label="Select Term"
              onChange={(e) => {
                setSelectedTerm(e.target.value);
                setSelectedTutor(''); // Reset tutor when term changes
                setSuccess(null);
                setError(null);
              }}
            >
              {availableTerms.map((term: string) => (
                <MenuItem key={term} value={term}>
                  {term}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Grid>

        <Grid size={{ xs: 12, md: 6 }}>
          <FormControl fullWidth>
            <InputLabel>Select Tutor</InputLabel>
            <Select
              value={selectedTutor}
              label="Select Tutor"
              onChange={(e) => {
                setSelectedTutor(e.target.value);
                setSuccess(null);
                setError(null);
              }}
              disabled={!selectedTerm || tutors.length === 0}
            >
              {tutors.length === 0 && (
                <MenuItem disabled>
                  {selectedTerm ? 'No tutors found for this term' : 'Select a term first'}
                </MenuItem>
              )}
              {tutors.map((tutor: any) => (
                <MenuItem key={tutor.EMPLID} value={tutor.EMPLID}>
                  {tutor.StudentName} ({tutor.EMPLID}) - {tutor.CourseCodes?.join(', ') || 'No courses'}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Grid>

        {/* Current Availability */}
        {selectedTutor && selectedTerm && (
          <Grid size={{ xs: 12 }}>
            <Paper sx={{ p: 2 }}>
              <Typography variant="subtitle1" gutterBottom>
                📋 Current Availability for {selectedTutor} ({selectedTerm})
              </Typography>
              {availability.length > 0 ? (
                <Box>
                  {availability.map((slot: any, index: number) => (
                    <Chip
                      key={index}
                      label={`${getDayName(slot.day_of_week)}: ${formatTime(slot.start_time)} - ${formatTime(slot.end_time)}`}
                      sx={{ m: 0.5 }}
                      color="primary"
                      variant="outlined"
                      onDelete={() => {
                        if (window.confirm(`Delete availability: ${getDayName(slot.day_of_week)} ${formatTime(slot.start_time)}-${formatTime(slot.end_time)}?`)) {
                          deleteAvailabilityMutation.mutate(slot.availability_id || slot.AvailabilityID || slot.id);
                        }
                      }}
                    />
                  ))}
                </Box>
              ) : (
                <Typography color="text.secondary">No availability set yet</Typography>
              )}
            </Paper>
          </Grid>
        )}

        {/* Add New Availability Slot */}
        {selectedTutor && selectedTerm && (
          <>
            <Grid size={{ xs: 12 }}>
              <Typography variant="subtitle1" gutterBottom sx={{ mt: 2 }}>
                ➕ Add New Availability Slot
              </Typography>
            </Grid>

            <Grid size={{ xs: 12, md: 4 }}>
              <FormControl fullWidth>
                <InputLabel>Day of Week</InputLabel>
                <Select
                  value={dayOfWeek}
                  label="Day of Week"
                  onChange={(e) => setDayOfWeek(e.target.value)}
                >
                  {daysOfWeek.map((day) => (
                    <MenuItem key={day} value={day}>
                      {day}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid size={{ xs: 12, md: 3 }}>
              <TextField
                fullWidth
                type="time"
                label="Start Time"
                value={startTime}
                onChange={(e) => {
                  console.log('⏰ Start time changed:', e.target.value);
                  setStartTime(e.target.value);
                }}
                InputLabelProps={{ shrink: true }}
                inputProps={{
                  step: 300, // 5 minute increments
                }}
                placeholder="--:--"
                required
                helperText={!startTime ? "Click to select start time" : ""}
              />
            </Grid>

            <Grid size={{ xs: 12, md: 3 }}>
              <TextField
                fullWidth
                type="time"
                label="End Time"
                value={endTime}
                onChange={(e) => {
                  console.log('⏰ End time changed:', e.target.value);
                  setEndTime(e.target.value);
                }}
                InputLabelProps={{ shrink: true }}
                inputProps={{
                  step: 300, // 5 minute increments
                }}
                placeholder="--:--"
                required
                helperText={!endTime ? "Click to select end time" : ""}
              />
            </Grid>

            <Grid size={{ xs: 12, md: 2 }}>
              <Button
                fullWidth
                variant="contained"
                onClick={handleAddAvailability}
                disabled={addAvailabilityMutation.isPending || !dayOfWeek || !startTime || !endTime}
                sx={{ height: '56px' }}
              >
                {addAvailabilityMutation.isPending ? <CircularProgress size={24} /> : '+ Add Slot'}
              </Button>
            </Grid>
          </>
        )}
      </Grid>
    </Box>
  );
}
