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
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  IconButton,
  FormControl,
  InputLabel,
  Select,
  Chip,
} from '@mui/material';
import {
  Delete as DeleteIcon,
  Edit as EditIcon,
  Download as DownloadIcon,
} from '@mui/icons-material';
import { DataGrid, GridColDef, GridRenderCellParams } from '@mui/x-data-grid';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminApi } from '@/services/api/adminApi';
import type { UndergraduateResearch as UGResearch } from '@/services/api/adminApi';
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
      id={`undergrad-research-tabpanel-${index}`}
      aria-labelledby={`undergrad-research-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ pt: 3 }}>{children}</Box>}
    </div>
  );
}

export function UndergraduateResearch() {
  const [tabValue, setTabValue] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const options = adminApi.getUndergraduateResearchOptions();

  return (
    <Box>
      <Typography variant="body1" sx={{ mb: 3, color: 'text.secondary' }}>
        Manage undergraduate research participation and track student progress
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
          <Tab label="📋 Manage Records" />
          <Tab label="📊 Generate Reports" />
          <Tab label="📈 Analytics" />
        </Tabs>
      </Box>

      {/* Tab 1: Manage Records */}
      <TabPanel value={tabValue} index={0}>
        <ManageRecordsTab options={options} onSuccess={setSuccess} onError={setError} />
      </TabPanel>

      {/* Tab 2: Generate Reports */}
      <TabPanel value={tabValue} index={1}>
        <GenerateReportsTab options={options} onSuccess={setSuccess} onError={setError} />
      </TabPanel>

      {/* Tab 3: Analytics */}
      <TabPanel value={tabValue} index={2}>
        <AnalyticsTab options={options} />
      </TabPanel>
    </Box>
  );
}

// Manage Records Tab Component
function ManageRecordsTab({ options, onSuccess, onError }: {
  options: ReturnType<typeof adminApi.getUndergraduateResearchOptions>;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [subTab, setSubTab] = useState(0);

  return (
    <>
      <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
        <Tabs value={subTab} onChange={(e, newValue) => setSubTab(newValue)}>
          <Tab label="👁️ View Records" />
          <Tab label="➕ Add Record" />
        </Tabs>
      </Box>

      <TabPanel value={subTab} index={0}>
        <ViewRecordsSubTab options={options} onSuccess={onSuccess} onError={onError} />
      </TabPanel>

      <TabPanel value={subTab} index={1}>
        <AddRecordSubTab options={options} onSuccess={onSuccess} onError={onError} />
      </TabPanel>
    </>
  );
}

// View Records Sub-Tab
function ViewRecordsSubTab({ options, onSuccess, onError }: {
  options: ReturnType<typeof adminApi.getUndergraduateResearchOptions>;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const { adminEmail } = useAdmin();
  const [selectedTerm, setSelectedTerm] = useState<string>('All Terms');
  const [loadRecords, setLoadRecords] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<any | null>(null);
  const [conferenceMenuOpen, setConferenceMenuOpen] = useState(false);

  const queryClient = useQueryClient();

  const { data: recordsData, isLoading } = useQuery({
    queryKey: ['undergradResearchView', selectedTerm, loadRecords],
    queryFn: () => selectedTerm === 'All Terms'
      ? adminApi.getAllUndergraduateResearch()
      : adminApi.getUndergraduateResearchByTerm(selectedTerm),
    enabled: loadRecords,
  });

  const records = recordsData?.data || [];

  const deleteRecordMutation = useMutation({
    mutationFn: (researchId: number) => adminApi.deleteUndergraduateResearch(researchId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['undergradResearchView'] });
      onSuccess('✅ Research record deleted successfully!');
      setDeleteDialogOpen(false);
      setSelectedRecord(null);
    },
    onError: (err: any) => {
      onError(err instanceof Error ? err.message : 'Failed to delete record');
    },
  });

  const updateRecordMutation = useMutation({
    mutationFn: (data: any) => adminApi.updateUndergraduateResearch(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['undergradResearchView'] });
      onSuccess('✅ Research record updated successfully!');
      setEditDialogOpen(false);
      setSelectedRecord(null);
    },
    onError: (err: any) => {
      onError(err instanceof Error ? err.message : 'Failed to update record');
    },
  });

  const handleEdit = (record: any) => {
    setSelectedRecord({
      ...record,
      ConferenceAttendance: record.ConferenceAttendance ?
        (Array.isArray(record.ConferenceAttendance) ? record.ConferenceAttendance : record.ConferenceAttendance.split(',').map((s: string) => s.trim()))
        : []
    });
    setEditDialogOpen(true);
  };

  const handleDelete = (record: any) => {
    setSelectedRecord(record);
    setDeleteDialogOpen(true);
  };

  const handleSaveEdit = () => {
    if (!selectedRecord) return;

    const data = {
      research_id: selectedRecord.ResearchID,
      student_id: selectedRecord.StudentID,
      term: selectedRecord.Term,
      modality: selectedRecord.Modality,
      project_title: selectedRecord.ProjectTitle,
      status: selectedRecord.Status,
      location: selectedRecord.Location,
      mentor_faculty: selectedRecord.MentorFaculty,
      assignment: selectedRecord.Assignment || undefined,
      conference_attendance: selectedRecord.ConferenceAttendance?.length > 0 ? selectedRecord.ConferenceAttendance : undefined,
      updated_by: adminEmail || 'system@mdc.edu',
    };

    updateRecordMutation.mutate(data);
  };

  const handleConfirmDelete = () => {
    if (selectedRecord?.ResearchID) {
      deleteRecordMutation.mutate(selectedRecord.ResearchID);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Completed':
        return '#28a745'; // green
      case 'Incompleted':
        return '#ff9800'; // orange
      case 'Dropped':
        return '#dc3545'; // red
      default:
        return '#6c757d'; // gray
    }
  };

  const columns: GridColDef[] = [
    { field: 'StudentID', headerName: 'Student ID', width: 120 },
    { field: 'StudentName', headerName: 'Student Name', width: 180 },
    { field: 'Term', headerName: 'Term', width: 130 },
    { field: 'Modality', headerName: 'Modality', width: 110 },
    { field: 'ProjectTitle', headerName: 'Project Title', width: 200 },
    { field: 'MentorFaculty', headerName: 'Mentor/Faculty', width: 150 },
    { field: 'Location', headerName: 'Location', width: 100 },
    {
      field: 'Status',
      headerName: 'Status',
      width: 130,
      renderCell: (params: GridRenderCellParams) => (
        <Chip
          label={params.value}
          size="small"
          sx={{
            backgroundColor: getStatusColor(params.value as string),
            color: '#ffffff',
            fontWeight: 600,
          }}
        />
      ),
    },
    {
      field: 'actions',
      headerName: 'Actions',
      width: 120,
      renderCell: (params: GridRenderCellParams) => (
        <Box sx={{ display: 'flex', gap: 1 }}>
          <IconButton
            size="small"
            onClick={() => handleEdit(params.row)}
            color="primary"
          >
            <EditIcon />
          </IconButton>
          <IconButton
            size="small"
            onClick={() => handleDelete(params.row)}
            color="error"
          >
            <DeleteIcon />
          </IconButton>
        </Box>
      ),
    },
  ];

  return (
    <>
      <Box sx={{ mb: 3, display: 'flex', gap: 2, alignItems: 'center' }}>
        <TextField
          select
          label="🗓️ Filter by Term"
          value={selectedTerm}
          onChange={(e) => setSelectedTerm(e.target.value)}
          sx={{ minWidth: 200 }}
        >
          <MenuItem value="All Terms">All Terms</MenuItem>
          {options.terms.map((term) => (
            <MenuItem key={term} value={term}>{term}</MenuItem>
          ))}
        </TextField>
        <Button
          variant="contained"
          onClick={() => setLoadRecords(true)}
          disabled={isLoading}
        >
          🔍 Load Records
        </Button>
      </Box>

      {isLoading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
          <CircularProgress />
        </Box>
      ) : loadRecords && records.length === 0 ? (
        <Alert severity="info">📝 No research records found for {selectedTerm}</Alert>
      ) : loadRecords && records.length > 0 ? (
        <>
          <Alert severity="success" sx={{ mb: 2 }}>
            ✅ Found {records.length} research records
          </Alert>
          <Paper sx={{ height: 600, width: '100%' }}>
            <DataGrid
              rows={records.map((r, idx) => ({ ...r, id: r.research_id || idx }))}
              columns={columns}
              pageSizeOptions={[10, 25, 50, 100]}
              initialState={{
                pagination: { paginationModel: { pageSize: 25 } },
              }}
            />
          </Paper>
        </>
      ) : null}

      {/* Edit Dialog */}
      <Dialog open={editDialogOpen} onClose={() => setEditDialogOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>✏️ Edit Research Record</DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 1 }}>
            <Box sx={{ flex: 1 }}>
              <TextField
                fullWidth
                label="Student ID"
                value={selectedRecord?.StudentID || ''}
                disabled
                sx={{ mb: 2 }}
              />
              <TextField
                fullWidth
                label="Student Name"
                value={selectedRecord?.StudentName || ''}
                disabled
                sx={{ mb: 2 }}
              />
              <TextField
                select
                fullWidth
                label="Term"
                value={selectedRecord?.Term || ''}
                onChange={(e) => setSelectedRecord({ ...selectedRecord, Term: e.target.value })}
                sx={{ mb: 2 }}
              >
                {options.terms.map((t) => (
                  <MenuItem key={t} value={t}>{t}</MenuItem>
                ))}
              </TextField>
              <TextField
                select
                fullWidth
                label="Modality"
                value={selectedRecord?.Modality || ''}
                onChange={(e) => setSelectedRecord({ ...selectedRecord, Modality: e.target.value })}
                sx={{ mb: 2 }}
              >
                {options.modalities.map((m) => (
                  <MenuItem key={m} value={m}>{m}</MenuItem>
                ))}
              </TextField>
              <TextField
                select
                fullWidth
                label="Status"
                value={selectedRecord?.Status || ''}
                onChange={(e) => setSelectedRecord({ ...selectedRecord, Status: e.target.value })}
                sx={{ mb: 2 }}
              >
                {options.statuses.map((s) => (
                  <MenuItem key={s} value={s}>{s}</MenuItem>
                ))}
              </TextField>
            </Box>
            <Box sx={{ flex: 1 }}>
              <TextField
                fullWidth
                label="Project Title"
                value={selectedRecord?.ProjectTitle || ''}
                onChange={(e) => setSelectedRecord({ ...selectedRecord, ProjectTitle: e.target.value })}
                sx={{ mb: 2 }}
              />
              <TextField
                fullWidth
                label="Mentor/Faculty"
                value={selectedRecord?.MentorFaculty || ''}
                onChange={(e) => setSelectedRecord({ ...selectedRecord, MentorFaculty: e.target.value })}
                sx={{ mb: 2 }}
              />
              <TextField
                select
                fullWidth
                label="Location"
                value={selectedRecord?.Location || ''}
                onChange={(e) => setSelectedRecord({ ...selectedRecord, Location: e.target.value })}
                sx={{ mb: 2 }}
              >
                {options.locations.map((l) => (
                  <MenuItem key={l} value={l}>{l}</MenuItem>
                ))}
              </TextField>
              <TextField
                fullWidth
                label="Assignment"
                value={selectedRecord?.Assignment || ''}
                onChange={(e) => setSelectedRecord({ ...selectedRecord, Assignment: e.target.value })}
                sx={{ mb: 2 }}
              />
              <FormControl fullWidth sx={{ mb: 2 }}>
                <InputLabel>Conference Attendance</InputLabel>
                <Select
                  multiple
                  value={selectedRecord?.ConferenceAttendance || []}
                  onChange={(e) => setSelectedRecord({ ...selectedRecord, ConferenceAttendance: e.target.value as string[] })}
                  open={conferenceMenuOpen}
                  onOpen={() => setConferenceMenuOpen(true)}
                  onClose={() => setConferenceMenuOpen(false)}
                  label="Conference Attendance"
                  renderValue={(selected) => (
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                      {selected.map((value) => (
                        <Chip key={value} label={value} size="small" />
                      ))}
                    </Box>
                  )}
                >
                  {options.conferences.map((conf) => (
                    <MenuItem
                      key={conf}
                      value={conf}
                      selected={(selectedRecord?.ConferenceAttendance || []).indexOf(conf) > -1}
                    >
                      {conf}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Box>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleSaveEdit} variant="contained" color="primary">
            Save Changes
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)}>
        <DialogTitle>🗑️ Delete Research Record</DialogTitle>
        <DialogContent>
          <Alert severity="warning" sx={{ mb: 2 }}>
            Are you sure you want to delete this research record?
          </Alert>
          <Typography variant="body2">
            <strong>Student:</strong> {selectedRecord?.StudentName} ({selectedRecord?.StudentID})<br />
            <strong>Project:</strong> {selectedRecord?.ProjectTitle}<br />
            <strong>Term:</strong> {selectedRecord?.Term}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleConfirmDelete} variant="contained" color="error">
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

// Add Record Sub-Tab
function AddRecordSubTab({ options, onSuccess, onError }: {
  options: ReturnType<typeof adminApi.getUndergraduateResearchOptions>;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const { adminEmail } = useAdmin();
  const [studentId, setStudentId] = useState('');
  const [term, setTerm] = useState(options.terms[0] || '');
  const [modality, setModality] = useState(options.modalities[0] || '');
  const [status, setStatus] = useState(options.statuses[0] || '');
  const [location, setLocation] = useState(options.locations[0] || '');
  const [projectTitle, setProjectTitle] = useState('');
  const [mentorFaculty, setMentorFaculty] = useState('');
  const [assignment, setAssignment] = useState('');
  const [conferenceAttendance, setConferenceAttendance] = useState<string[]>([]);
  const [conferenceMenuOpen, setConferenceMenuOpen] = useState(false);

  const queryClient = useQueryClient();

  const addRecordMutation = useMutation({
    mutationFn: (data: Partial<UGResearch>) => adminApi.addUndergraduateResearch(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['undergradResearchView'] });
      onSuccess('✅ Research record added successfully!');
      // Reset form
      setStudentId('');
      setProjectTitle('');
      setMentorFaculty('');
      setAssignment('');
      setConferenceAttendance([]);
    },
    onError: (err: any) => {
      onError(err instanceof Error ? err.message : 'Failed to add record');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!studentId || studentId.length !== 10 || !/^\d+$/.test(studentId)) {
      onError('❌ Student ID must be exactly 10 digits');
      return;
    }
    if (!projectTitle.trim() || !mentorFaculty.trim()) {
      onError('❌ Please fill in all required fields (marked with *)');
      return;
    }

    const data: Partial<UGResearch> = {
      student_id: studentId,
      term,
      modality,
      project_title: projectTitle,
      status,
      location,
      mentor_faculty: mentorFaculty,
      assignment: assignment || undefined,
      conference_attendance: conferenceAttendance.length > 0 ? conferenceAttendance : undefined,
      created_by: adminEmail || 'system@mdc.edu',
    };

    addRecordMutation.mutate(data);
  };

  return (
    <Box component="form" onSubmit={handleSubmit}>
      <Grid container spacing={3}>
        <Box sx={{ flex: 1 }}>
          <Typography variant="h6" gutterBottom>Basic Information</Typography>
          <TextField
            fullWidth
            label="👤 Student ID (EMPLID) *"
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            placeholder="1234567890"
            required
            sx={{ mb: 2 }}
          />
          <TextField
            select
            fullWidth
            label="📅 Term *"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            required
            sx={{ mb: 2 }}
          >
            {options.terms.map((t) => (
              <MenuItem key={t} value={t}>{t}</MenuItem>
            ))}
          </TextField>
          <TextField
            select
            fullWidth
            label="🌐 Modality *"
            value={modality}
            onChange={(e) => setModality(e.target.value)}
            required
            sx={{ mb: 2 }}
          >
            {options.modalities.map((m) => (
              <MenuItem key={m} value={m}>{m}</MenuItem>
            ))}
          </TextField>
          <TextField
            select
            fullWidth
            label="📊 Status *"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            required
            sx={{ mb: 2 }}
          >
            {options.statuses.map((s) => (
              <MenuItem key={s} value={s}>{s}</MenuItem>
            ))}
          </TextField>
          <TextField
            select
            fullWidth
            label="🏫 Research Location *"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            required
          >
            {options.locations.map((l) => (
              <MenuItem key={l} value={l}>{l}</MenuItem>
            ))}
          </TextField>
        </Box>

        <Box sx={{ flex: 1 }}>
          <Typography variant="h6" gutterBottom>Research Details</Typography>
          <TextField
            fullWidth
            multiline
            rows={2}
            label="📝 Project Title *"
            value={projectTitle}
            onChange={(e) => setProjectTitle(e.target.value)}
            placeholder="Enter the research project title"
            required
            sx={{ mb: 2 }}
          />
          <TextField
            fullWidth
            label="👨‍🏫 Mentor/Faculty *"
            value={mentorFaculty}
            onChange={(e) => setMentorFaculty(e.target.value)}
            placeholder="Dr. Jane Smith"
            required
            sx={{ mb: 2 }}
          />
          <TextField
            fullWidth
            multiline
            rows={2}
            label="📋 Assignment Description"
            value={assignment}
            onChange={(e) => setAssignment(e.target.value)}
            placeholder="Optional: Describe the student's specific assignment"
            sx={{ mb: 2 }}
          />
          <FormControl fullWidth>
            <InputLabel>🎤 Conference Attendance</InputLabel>
            <Select
              multiple
              value={conferenceAttendance}
              onChange={(e) => setConferenceAttendance(e.target.value as string[])}
              open={conferenceMenuOpen}
              onOpen={() => setConferenceMenuOpen(true)}
              onClose={() => setConferenceMenuOpen(false)}
              label="🎤 Conference Attendance"
              renderValue={(selected) =>
                selected.length === 0 ? (
                  <Typography color="text.secondary">Select conferences...</Typography>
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
              {options.conferences.map((conf) => (
                <MenuItem key={conf} value={conf} selected={conferenceAttendance.indexOf(conf) > -1}>
                  {conf}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>

        <Grid size={{ xs: 12 }}>
          <Button
            type="submit"
            variant="contained"
            size="large"
            fullWidth
            disabled={addRecordMutation.isPending}
          >
            {addRecordMutation.isPending ? <CircularProgress size={24} /> : '✨ Add Research Record'}
          </Button>
        </Grid>
      </Grid>
    </Box>
  );
}

// Generate Reports Tab Component
function GenerateReportsTab({ options, onSuccess, onError }: {
  options: ReturnType<typeof adminApi.getUndergraduateResearchOptions>;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [termFilter, setTermFilter] = useState<string>('All Terms');
  const [statusFilter, setStatusFilter] = useState<string>('All Statuses');

  const { data: reportData, isLoading, refetch } = useQuery({
    queryKey: ['undergradResearchReport', startDate, endDate, termFilter, statusFilter],
    queryFn: () => adminApi.getUndergraduateResearchReport(
      startDate,
      endDate,
      termFilter === 'All Terms' ? undefined : termFilter,
      statusFilter === 'All Statuses' ? undefined : statusFilter
    ),
    enabled: false,
  });

  const handleGenerateReport = () => {
    if (!startDate || !endDate) {
      onError('❌ Please select both start and end dates');
      return;
    }
    refetch();
  };

  const handleDownload = () => {
    if (!reportData?.data || reportData.data.length === 0) return;

    const headers = ['student_id', 'student_name', 'term', 'modality', 'project_title', 'mentor_faculty', 'location', 'status', 'date_assigned'];
    const csvContent = [
      headers.join(','),
      ...reportData.data.map(row =>
        headers.map(header => JSON.stringify(row[header as keyof UGResearch] || '')).join(',')
      )
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `undergraduate_research_report_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onSuccess('✅ Report downloaded successfully!');
  };

  const records = reportData?.data || [];
  const summary = reportData?.summary || {};

  return (
    <Box>
      <Typography variant="h6" gutterBottom>📊 Generate Research Report</Typography>

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <TextField
            fullWidth
            type="date"
            label="Start Date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            InputLabelProps={{ shrink: true }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <TextField
            fullWidth
            type="date"
            label="End Date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            InputLabelProps={{ shrink: true }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <TextField
            select
            fullWidth
            label="Term Filter"
            value={termFilter}
            onChange={(e) => setTermFilter(e.target.value)}
          >
            <MenuItem value="All Terms">All Terms</MenuItem>
            {options.terms.map((term) => (
              <MenuItem key={term} value={term}>{term}</MenuItem>
            ))}
          </TextField>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <TextField
            select
            fullWidth
            label="Status Filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <MenuItem value="All Statuses">All Statuses</MenuItem>
            {options.statuses.map((status) => (
              <MenuItem key={status} value={status}>{status}</MenuItem>
            ))}
          </TextField>
        </Grid>
      </Grid>

      <Box sx={{ display: 'flex', gap: 2, mb: 3 }}>
        <Button
          variant="contained"
          onClick={handleGenerateReport}
          disabled={isLoading}
        >
          {isLoading ? <CircularProgress size={24} /> : '📊 Generate Report'}
        </Button>
        {records.length > 0 && (
          <Button
            variant="outlined"
            startIcon={<DownloadIcon />}
            onClick={handleDownload}
          >
            Download CSV
          </Button>
        )}
      </Box>

      {records.length > 0 && (
        <>
          <Alert severity="success" sx={{ mb: 2 }}>
            ✅ Found {records.length} research records
          </Alert>
          <Paper sx={{ height: 600, width: '100%' }}>
            <DataGrid
              rows={records.map((r, idx) => ({ ...r, id: r.research_id || idx }))}
              columns={[
                { field: 'StudentID', headerName: 'Student ID', width: 120 },
                { field: 'StudentName', headerName: 'Student Name', width: 180 },
                { field: 'Term', headerName: 'Term', width: 130 },
                { field: 'ProjectTitle', headerName: 'Project Title', width: 250 },
                { field: 'MentorFaculty', headerName: 'Mentor', width: 180 },
                { field: 'Location', headerName: 'Location', width: 100 },
                { field: 'Status', headerName: 'Status', width: 120 },
              ]}
              pageSizeOptions={[10, 25, 50, 100]}
              initialState={{
                pagination: { paginationModel: { pageSize: 25 } },
              }}
            />
          </Paper>
        </>
      )}
    </Box>
  );
}

// Analytics Tab Component
function AnalyticsTab({ options }: {
  options: ReturnType<typeof adminApi.getUndergraduateResearchOptions>;
}) {
  return (
    <Box>
      <Alert severity="info">
        📈 Analytics dashboard coming soon! This will include charts showing research participation trends, status breakdown, and location distribution.
      </Alert>
    </Box>
  );
}
