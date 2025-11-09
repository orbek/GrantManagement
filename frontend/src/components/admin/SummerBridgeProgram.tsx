'use client';

import { useState } from 'react';
import {
  Box,
  Typography,
  Paper,
  Button,
  Alert,
  CircularProgress,
  Grid,
  Tabs,
  Tab,
  TextField,
  MenuItem,
  Card,
  CardContent,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  IconButton,
  FormControl,
  InputLabel,
  Select,
} from '@mui/material';
import {
  Refresh as RefreshIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  Upload as UploadIcon,
  Download as DownloadIcon,
} from '@mui/icons-material';
import { DataGrid, GridColDef, GridRenderCellParams } from '@mui/x-data-grid';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminApi } from '@/services/api/adminApi';
import type { SummerBridgeStudent } from '@/services/api/adminApi';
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
      id={`summer-bridge-tabpanel-${index}`}
      aria-labelledby={`summer-bridge-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ pt: 3 }}>{children}</Box>}
    </div>
  );
}

export function SummerBridgeProgram() {
  const [tabValue, setTabValue] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  return (
    <Box>
      <Typography variant="body1" sx={{ mb: 3, color: 'text.secondary' }}>
        Manage entry-level chemistry and mathematics courses for students transitioning from high school to college.
        The Summer Bridge Program is designed to help incoming students strengthen their foundational knowledge in STEM subjects.
      </Typography>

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
          <Tab label="📊 Dashboard" />
          <Tab label="📝 Data Management" />
        </Tabs>
      </Box>

      {/* Tab 1: Dashboard */}
      <TabPanel value={tabValue} index={0}>
        <DashboardTab onError={setError} />
      </TabPanel>

      {/* Tab 2: Data Management */}
      <TabPanel value={tabValue} index={1}>
        <DataManagementTab onSuccess={setSuccess} onError={setError} />
      </TabPanel>
    </Box>
  );
}

// Dashboard Tab Component
function DashboardTab({ onError }: { onError: (msg: string) => void }) {
  const [selectedYears, setSelectedYears] = useState<number[]>([]);

  const { data: analyticsData, isLoading } = useQuery({
    queryKey: ['summerBridgeAnalytics'],
    queryFn: () => adminApi.getSummerBridgeAnalytics(),
  });

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (analyticsData?.error) {
    return <Alert severity="error">Error loading dashboard data: {analyticsData.error}</Alert>;
  }

  const yearSummary = analyticsData?.year_summary || [];
  const studentData = analyticsData?.student_data || [];
  const overallStats = analyticsData?.overall_stats;

  if (yearSummary.length === 0 && studentData.length === 0) {
    return <Alert severity="info">📝 No data available yet. Start by adding student records in the Data Management tab.</Alert>;
  }

  const availableYears = [...new Set(yearSummary.map(item => item.year))].sort((a, b) => b - a);

  // Set default selected years (last 2 years)
  if (selectedYears.length === 0 && availableYears.length > 0) {
    setSelectedYears(availableYears.slice(0, Math.min(2, availableYears.length)));
  }

  const filteredYearData = yearSummary.filter(item => selectedYears.includes(item.year));

  // Calculate student count per year from student_data
  const studentCountByYear = studentData.reduce((acc: Record<number, number>, student: any) => {
    const year = student.year;
    acc[year] = (acc[year] || 0) + 1;
    return acc;
  }, {});

  // Create student count data for the chart
  const studentCountData = selectedYears.map(year => ({
    year: year.toString(),
    Students: studentCountByYear[year] || 0,
  }));

  return (
    <>
      {/* Overall Statistics */}
      {overallStats && (
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card>
              <CardContent>
                <Typography color="text.secondary" gutterBottom>📅 Years Active</Typography>
                <Typography variant="h4">{overallStats.years_active}</Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card>
              <CardContent>
                <Typography color="text.secondary" gutterBottom>👥 Total Students</Typography>
                <Typography variant="h4">{overallStats.total_students}</Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card>
              <CardContent>
                <Typography color="text.secondary" gutterBottom>📈 Avg Math Improvement</Typography>
                <Typography variant="h4">
                  {overallStats.overall_math_improvement != null
                    ? `${overallStats.overall_math_improvement.toFixed(1)} pts`
                    : 'N/A'}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card>
              <CardContent>
                <Typography color="text.secondary" gutterBottom>⚗️ Avg Chemistry Improvement</Typography>
                <Typography variant="h4">
                  {overallStats.overall_chem_improvement != null
                    ? `${overallStats.overall_chem_improvement.toFixed(1)} pts`
                    : 'N/A'}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      {/* Year Filter */}
      <FormControl sx={{ mb: 3, minWidth: 300 }}>
        <InputLabel>🗓️ Filter by Year(s)</InputLabel>
        <Select
          multiple
          value={selectedYears}
          onChange={(e) => setSelectedYears(e.target.value as number[])}
          label="🗓️ Filter by Year(s)"
          renderValue={(selected) => selected.join(', ')}
        >
          {availableYears.map((year) => (
            <MenuItem key={year} value={year}>
              {year}
            </MenuItem>
          ))}
        </Select>
      </FormControl>

      {selectedYears.length === 0 ? (
        <Alert severity="warning">⚠️ Please select at least one year to display charts.</Alert>
      ) : filteredYearData.length === 0 ? (
        <Alert severity="warning">⚠️ No data available for the selected year(s).</Alert>
      ) : (
        <>
          {/* Math Scores Chart */}
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" gutterBottom>📊 Math Average Test Scores</Typography>
            <ResponsiveContainer width="100%" height={350}>
              <BarChart data={filteredYearData.map(d => ({
                year: d.year.toString(),
                'Pre-Test': d.avg_math_pre_score,
                'Post-Test': d.avg_math_post_score,
              }))}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="year" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="Pre-Test" fill="#ff7f0e" label={{ position: 'top', fill: '#ff7f0e', fontSize: 12 }} />
                <Bar dataKey="Post-Test" fill="#1f77b4" label={{ position: 'top', fill: '#1f77b4', fontSize: 12 }} />
              </BarChart>
            </ResponsiveContainer>
          </Paper>

          {/* Chemistry Scores Chart */}
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" gutterBottom>⚗️ Chemistry Average Test Scores</Typography>
            <ResponsiveContainer width="100%" height={350}>
              <BarChart data={filteredYearData.map(d => ({
                year: d.year.toString(),
                'Pre-Test': d.avg_chem_pre_score,
                'Post-Test': d.avg_chem_post_score,
              }))}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="year" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="Pre-Test" fill="#ff7f0e" label={{ position: 'top', fill: '#ff7f0e', fontSize: 12 }} />
                <Bar dataKey="Post-Test" fill="#2ca02c" label={{ position: 'top', fill: '#2ca02c', fontSize: 12 }} />
              </BarChart>
            </ResponsiveContainer>
          </Paper>

          {/* Student Count by Year */}
          <Paper sx={{ p: 3 }}>
            <Typography variant="h6" gutterBottom>👥 Student Count by Year</Typography>
            <ResponsiveContainer width="100%" height={350}>
              <BarChart data={studentCountData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="year" />
                <YAxis allowDecimals={false} domain={[0, 'auto']} />
                <Tooltip />
                <Legend />
                <Bar dataKey="Students" fill="#8884d8" label={{ position: 'top', fill: '#8884d8', fontSize: 12 }} />
              </BarChart>
            </ResponsiveContainer>
          </Paper>
        </>
      )}
    </>
  );
}

// Data Management Tab Component
function DataManagementTab({ onSuccess, onError }: {
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [subTab, setSubTab] = useState(0);

  return (
    <>
      <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
        <Tabs value={subTab} onChange={(e, newValue) => setSubTab(newValue)}>
          <Tab label="👥 View Students" />
          <Tab label="➕ Add Student" />
          <Tab label="📤 Bulk Import" />
        </Tabs>
      </Box>

      <TabPanel value={subTab} index={0}>
        <ViewStudentsTab onSuccess={onSuccess} onError={onError} />
      </TabPanel>

      <TabPanel value={subTab} index={1}>
        <AddStudentTab onSuccess={onSuccess} onError={onError} />
      </TabPanel>

      <TabPanel value={subTab} index={2}>
        <BulkImportTab onSuccess={onSuccess} onError={onError} />
      </TabPanel>
    </>
  );
}

// View Students Sub-Tab
function ViewStudentsTab({ onSuccess, onError }: {
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [filterYear, setFilterYear] = useState<string>('All Years');
  const [filterGrantYear, setFilterGrantYear] = useState<string>('All Grant Years');
  const [filterStudent, setFilterStudent] = useState('');
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<SummerBridgeStudent | null>(null);

  const queryClient = useQueryClient();

  const { data: yearsData } = useQuery({
    queryKey: ['summerBridgeYears'],
    queryFn: () => adminApi.getSummerBridgeYears(),
  });

  const availableYears = yearsData?.years?.sort((a, b) => b - a) || [];

  const filters: any = {};
  if (filterYear !== 'All Years') filters.year = parseInt(filterYear);
  if (filterGrantYear !== 'All Grant Years') filters.grant_year = parseInt(filterGrantYear);
  if (filterStudent) {
    if (/^\d+$/.test(filterStudent)) {
      filters.student_id = filterStudent;
    } else {
      filters.student_name = filterStudent;
    }
  }

  const { data: studentsResponse, isLoading, refetch } = useQuery({
    queryKey: ['summerBridgeStudents', filters],
    queryFn: () => adminApi.getSummerBridgeStudents(filters),
  });

  const deleteStudentMutation = useMutation({
    mutationFn: (recordId: number) => adminApi.deleteSummerBridgeStudent(recordId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['summerBridgeStudents'] });
      queryClient.invalidateQueries({ queryKey: ['summerBridgeAnalytics'] });
      setDeleteDialogOpen(false);
      setSelectedStudent(null);
      onSuccess('Student deleted successfully!');
    },
    onError: (error) => {
      onError(error instanceof Error ? error.message : 'Failed to delete student');
    },
  });

  const students = studentsResponse?.students || [];

  const columns: GridColDef[] = [
    { field: 'Year', headerName: 'Year', width: 80 },
    { field: 'GrantYear', headerName: 'Grant Yr', width: 90 },
    { field: 'StudentID', headerName: 'Student ID', width: 120 },
    { field: 'StudentName', headerName: 'Student Name', width: 180 },
    { field: 'MathPreTestScore', headerName: 'Math Pre', width: 100 },
    { field: 'MathPostTestScore', headerName: 'Math Post', width: 100 },
    { field: 'ChemistryPreTestScore', headerName: 'Chem Pre', width: 100 },
    { field: 'ChemistryPostTestScore', headerName: 'Chem Post', width: 100 },
    {
      field: 'actions',
      headerName: 'Actions',
      width: 100,
      renderCell: (params: GridRenderCellParams) => (
        <IconButton
          size="small"
          onClick={() => {
            setSelectedStudent(params.row as SummerBridgeStudent);
            setDeleteDialogOpen(true);
          }}
          color="error"
        >
          <DeleteIcon />
        </IconButton>
      ),
    },
  ];

  return (
    <>
      {/* Filters */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            select
            fullWidth
            label="🗓️ Filter by Year"
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
          >
            <MenuItem value="All Years">All Years</MenuItem>
            {availableYears.map((year) => (
              <MenuItem key={year} value={year.toString()}>{year}</MenuItem>
            ))}
          </TextField>
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            select
            fullWidth
            label="🎓 Filter by Grant Year"
            value={filterGrantYear}
            onChange={(e) => setFilterGrantYear(e.target.value)}
          >
            <MenuItem value="All Grant Years">All Grant Years</MenuItem>
            {[1, 2, 3, 4, 5].map((gy) => (
              <MenuItem key={gy} value={gy.toString()}>{gy}</MenuItem>
            ))}
          </TextField>
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            fullWidth
            label="🔍 Search by Student ID or Name"
            value={filterStudent}
            onChange={(e) => setFilterStudent(e.target.value)}
            placeholder="Enter student ID or name..."
          />
        </Grid>
      </Grid>

      {/* Students Table */}
      {isLoading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
          <CircularProgress />
        </Box>
      ) : students.length === 0 ? (
        <Alert severity="info">📝 No student records found matching the criteria.</Alert>
      ) : (
        <>
          <Alert severity="success" sx={{ mb: 2 }}>
            📊 Found {students.length} student record(s)
          </Alert>
          <Paper sx={{ height: 600, width: '100%' }}>
            <DataGrid
              rows={students.map((s, idx) => ({ ...s, id: s.RecordID || idx }))}
              columns={columns}
              pageSizeOptions={[10, 25, 50, 100]}
              initialState={{
                pagination: { paginationModel: { pageSize: 25 } },
              }}
            />
          </Paper>
        </>
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)}>
        <DialogTitle>Confirm Delete</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete this student record? This action cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)}>Cancel</Button>
          <Button
            onClick={() => selectedStudent?.RecordID && deleteStudentMutation.mutate(selectedStudent.RecordID)}
            color="error"
            variant="contained"
            disabled={deleteStudentMutation.isPending}
          >
            {deleteStudentMutation.isPending ? <CircularProgress size={20} /> : 'Delete'}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

// Add Student Sub-Tab
function AddStudentTab({ onSuccess, onError }: {
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [year, setYear] = useState(new Date().getFullYear());
  const [studentId, setStudentId] = useState('');
  const [mathPre, setMathPre] = useState<number | ''>('');
  const [mathPost, setMathPost] = useState<number | ''>('');
  const [chemPre, setChemPre] = useState<number | ''>('');
  const [chemPost, setChemPost] = useState<number | ''>('');
  const [notes, setNotes] = useState('');

  const queryClient = useQueryClient();

  const addStudentMutation = useMutation({
    mutationFn: (studentData: Partial<SummerBridgeStudent>) =>
      adminApi.addSummerBridgeStudent(studentData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['summerBridgeStudents'] });
      queryClient.invalidateQueries({ queryKey: ['summerBridgeAnalytics'] });
      onSuccess('✅ Student added successfully!');
      // Reset form
      setStudentId('');
      setMathPre('');
      setMathPost('');
      setChemPre('');
      setChemPost('');
      setNotes('');
    },
    onError: (error: any) => {
      onError(error instanceof Error ? error.message : 'Failed to add student');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!studentId || studentId.length !== 10 || !/^\d+$/.test(studentId)) {
      onError('⚠️ Please enter a valid 10-digit student ID');
      return;
    }

    const studentData: Partial<SummerBridgeStudent> = {
      Year: year,
      StudentID: studentId,
      MathPreTestScore: mathPre === '' ? undefined : mathPre,
      MathPostTestScore: mathPost === '' ? undefined : mathPost,
      ChemistryPreTestScore: chemPre === '' ? undefined : chemPre,
      ChemistryPostTestScore: chemPost === '' ? undefined : chemPost,
      Notes: notes || undefined,
    };

    addStudentMutation.mutate(studentData);
  };

  return (
    <Box component="form" onSubmit={handleSubmit}>
      <Grid container spacing={3}>
        <Box sx={{ flex: 1 }}>
          <Typography variant="h6" gutterBottom>Basic Information</Typography>
          <TextField
            fullWidth
            type="number"
            label="📅 Year *"
            value={year}
            onChange={(e) => setYear(parseInt(e.target.value))}
            inputProps={{ min: 2020, max: 2030 }}
            required
            sx={{ mb: 2 }}
          />
          <TextField
            fullWidth
            label="🆔 Student ID (EMPLID) *"
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            placeholder="Enter 10-digit student ID"
            required
          />
        </Box>

        <Box sx={{ flex: 1 }}>
          <Typography variant="h6" gutterBottom>Test Scores</Typography>
          <Grid container spacing={2}>
            <Grid size={{ xs: 6 }}>
              <TextField
                fullWidth
                type="number"
                label="📊 Math Pre-Test Score"
                value={mathPre}
                onChange={(e) => setMathPre(e.target.value === '' ? '' : parseFloat(e.target.value))}
                inputProps={{ min: 0, max: 100, step: 0.1 }}
                sx={{ mb: 2 }}
              />
            </Grid>
            <Grid size={{ xs: 6 }}>
              <TextField
                fullWidth
                type="number"
                label="📈 Math Post-Test Score"
                value={mathPost}
                onChange={(e) => setMathPost(e.target.value === '' ? '' : parseFloat(e.target.value))}
                inputProps={{ min: 0, max: 100, step: 0.1 }}
                sx={{ mb: 2 }}
              />
            </Grid>
            <Grid size={{ xs: 6 }}>
              <TextField
                fullWidth
                type="number"
                label="⚗️ Chemistry Pre-Test Score"
                value={chemPre}
                onChange={(e) => setChemPre(e.target.value === '' ? '' : parseFloat(e.target.value))}
                inputProps={{ min: 0, max: 100, step: 0.1 }}
              />
            </Grid>
            <Grid size={{ xs: 6 }}>
              <TextField
                fullWidth
                type="number"
                label="🧪 Chemistry Post-Test Score"
                value={chemPost}
                onChange={(e) => setChemPost(e.target.value === '' ? '' : parseFloat(e.target.value))}
                inputProps={{ min: 0, max: 100, step: 0.1 }}
              />
            </Grid>
          </Grid>
        </Box>

        <Grid size={{ xs: 12 }}>
          <TextField
            fullWidth
            multiline
            rows={3}
            label="📝 Notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional notes about the student..."
          />
        </Grid>

        <Grid size={{ xs: 12 }}>
          <Button
            type="submit"
            variant="contained"
            size="large"
            fullWidth
            disabled={addStudentMutation.isPending}
          >
            {addStudentMutation.isPending ? <CircularProgress size={24} /> : '➕ Add Student'}
          </Button>
        </Grid>
      </Grid>
    </Box>
  );
}

// Bulk Import Sub-Tab
function BulkImportTab({ onSuccess, onError }: {
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const { adminEmail } = useAdmin();
  const [csvData, setCsvData] = useState('');

  const queryClient = useQueryClient();

  const bulkImportMutation = useMutation({
    mutationFn: (students: Partial<SummerBridgeStudent>[]) =>
      adminApi.bulkImportSummerBridgeStudents(students, adminEmail || 'admin'),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['summerBridgeStudents'] });
      queryClient.invalidateQueries({ queryKey: ['summerBridgeAnalytics'] });
      onSuccess(`✅ Import complete! Success: ${result.success_count}, Errors: ${result.error_count}`);
      setCsvData('');
    },
    onError: (error: any) => {
      onError(error instanceof Error ? error.message : 'Failed to import students');
    },
  });

  const handleDownloadTemplate = () => {
    const template = 'Year,StudentID,MathPreTestScore,MathPostTestScore,ChemistryPreTestScore,ChemistryPostTestScore,Notes\n2024,1234567890,75.5,85.3,70.2,82.1,Sample student';
    const blob = new Blob([template], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'summer_bridge_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = () => {
    if (!csvData.trim()) {
      onError('Please paste CSV data');
      return;
    }

    try {
      const lines = csvData.trim().split('\n');
      const headers = lines[0].split(',').map(h => h.trim());

      const students: Partial<SummerBridgeStudent>[] = lines.slice(1).map(line => {
        const values = line.split(',').map(v => v.trim());
        const student: any = {};

        headers.forEach((header, index) => {
          const value = values[index];
          if (value) {
            if (header === 'Year') student.Year = parseInt(value);
            else if (header === 'StudentID') student.StudentID = value;
            else if (header.includes('Score')) student[header] = parseFloat(value);
            else student[header] = value;
          }
        });

        return student;
      });

      bulkImportMutation.mutate(students);
    } catch (error) {
      onError('Failed to parse CSV data. Please check the format.');
    }
  };

  return (
    <Box>
      <Alert severity="info" sx={{ mb: 3 }}>
        Import multiple students at once using CSV format. Download the template to see the required format.
      </Alert>

      <Button
        variant="outlined"
        startIcon={<DownloadIcon />}
        onClick={handleDownloadTemplate}
        sx={{ mb: 3 }}
      >
        Download CSV Template
      </Button>

      <TextField
        fullWidth
        multiline
        rows={10}
        label="📋 Paste CSV Data"
        value={csvData}
        onChange={(e) => setCsvData(e.target.value)}
        placeholder="Paste your CSV data here..."
        sx={{ mb: 3 }}
      />

      <Button
        variant="contained"
        size="large"
        fullWidth
        onClick={handleImport}
        disabled={bulkImportMutation.isPending || !csvData.trim()}
        startIcon={<UploadIcon />}
      >
        {bulkImportMutation.isPending ? <CircularProgress size={24} /> : 'Import Students'}
      </Button>
    </Box>
  );
}
