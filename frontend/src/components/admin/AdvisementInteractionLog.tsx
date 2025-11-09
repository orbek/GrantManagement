'use client';

import { useState } from 'react';
import {
  Box,
  Typography,
  TextField,
  Button,
  Paper,
  Alert,
  CircularProgress,
  Grid,
  FormControl,
  FormLabel,
  RadioGroup,
  FormControlLabel,
  Radio,
  MenuItem,
  Select,
  InputLabel,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Chip,
} from '@mui/material';
import { DataGrid, GridColDef, GridRowSelectionModel } from '@mui/x-data-grid';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminApi } from '@/services/api/adminApi';
import { useAdmin } from '@/contexts/AdminContext';

interface Interaction {
  interaction_id: string;
  interaction_date: string;
  services: string;
  modality: string;
  notes: string;
  advisor_username: string;
}

export function AdvisementInteractionLog() {
  const queryClient = useQueryClient();
  const { adminData } = useAdmin();

  // State
  const [studentId, setStudentId] = useState('');
  const [loadedStudentId, setLoadedStudentId] = useState('');
  const [studentName, setStudentName] = useState('');
  const [studentInfo, setStudentInfo] = useState<{
    acad_program?: string;
    acad_plan?: string;
    acad_plan_descr?: string;
  }>({});
  const [selectedInteractionId, setSelectedInteractionId] = useState<string | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // Form state
  const [interactionDate, setInteractionDate] = useState(new Date().toISOString().split('T')[0]);
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [modality, setModality] = useState('In-Person');
  const [notes, setNotes] = useState('');
  const [servicesMenuOpen, setServicesMenuOpen] = useState(false);

  // Validation
  const isValidStudentId = (id: string): boolean => {
    return id.length === 10 && /^\d+$/.test(id) && (id.startsWith('1') || id.startsWith('4'));
  };

  const validationError = studentId && !isValidStudentId(studentId)
    ? studentId.length !== 10
      ? `Student ID must be exactly 10 digits (currently ${studentId.length})`
      : !(/^\d+$/.test(studentId))
      ? 'Student ID must contain only digits'
      : 'Student ID must start with 1 or 4'
    : null;

  // Available services (hardcoded as per Streamlit reference)
  const availableServices = [
    "Activities & Event Information",
    "Advisement",
    "BSBS Program Information",
    "Change of Major",
    "Coaching/Mentoring",
    "Evaluation Services",
    "Fall Registration",
    "FCL Exam",
    "Financial Aid",
    "Graduation",
    "Holds",
    "Internship",
    "MAP",
    "Program Review",
    "Research",
    "SAP Appeal",
    "Shark PALS",
    "Smart Plan",
    "Spring Registration",
    "Summer Registration",
    "Transfer AA-BS",
  ];

  // Get interactions for loaded student
  const { data: interactions = [], isLoading: interactionsLoading, refetch: refetchInteractions } = useQuery<Interaction[]>({
    queryKey: ['interactions', loadedStudentId],
    queryFn: async () => {
      const response = await adminApi.getInteractionsByStudent(loadedStudentId);
      const rawInteractions = response.interactions || response || [];
      // Map PascalCase to snake_case
      return rawInteractions.map((i: any) => ({
        interaction_id: i.InteractionID || i.interaction_id,
        interaction_date: i.InteractionDate || i.interaction_date,
        services: i.Services || i.services,
        modality: i.Modality || i.modality,
        notes: i.Notes || i.notes || '',
        advisor_username: i.AdvisorUsername || i.advisor_username,
      }));
    },
    enabled: !!loadedStudentId,
  });

  // Load student
  const handleLoadStudent = async () => {
    if (!isValidStudentId(studentId)) return;

    try {
      // Fetch student name
      const nameResponse = await adminApi.fetchStudentName(studentId);

      if (nameResponse.student_name) {
        setStudentName(nameResponse.student_name);

        // Fetch academic plan information
        const acadPlanResponse = await adminApi.getStudentAcadPlan(studentId);

        if (acadPlanResponse && acadPlanResponse.academic_plans && acadPlanResponse.academic_plans.length > 0) {
          const plan = acadPlanResponse.academic_plans[0]; // Get the first (most recent) plan
          setStudentInfo({
            acad_program: plan.ACAD_PROG,
            acad_plan: plan.ACAD_PLAN,
            acad_plan_descr: plan.ACAD_PLAN_DESCR,
          });
        }

        setLoadedStudentId(studentId);
        // Reset form
        resetForm();
      } else {
        alert('Student not found');
      }
    } catch (error) {
      console.error('Error loading student:', error);
      alert('Failed to load student information');
    }
  };

  const resetForm = () => {
    setInteractionDate(new Date().toISOString().split('T')[0]);
    setSelectedServices([]);
    setModality('In-Person');
    setNotes('');
    setSelectedInteractionId(null);
    setIsEditMode(false);
  };

  // Add interaction mutation
  const addInteractionMutation = useMutation({
    mutationFn: async (data: any) => {
      return await adminApi.addAdvisementInteraction(data);
    },
    onSuccess: () => {
      refetchInteractions();
      resetForm();
      alert('Interaction added successfully!');
    },
    onError: () => {
      alert('Failed to add interaction');
    },
  });

  // Update interaction mutation
  const updateInteractionMutation = useMutation({
    mutationFn: async (data: any) => {
      return await adminApi.updateAdvisementInteraction(data);
    },
    onSuccess: () => {
      refetchInteractions();
      resetForm();
      alert('Interaction updated successfully!');
    },
    onError: () => {
      alert('Failed to update interaction');
    },
  });

  // Delete interaction mutation
  const deleteInteractionMutation = useMutation({
    mutationFn: async (interactionId: string) => {
      return await adminApi.deleteAdvisementInteraction(interactionId);
    },
    onSuccess: () => {
      refetchInteractions();
      setDeleteDialogOpen(false);
      setDeleteConfirmId(null);
      alert('Interaction deleted successfully!');
    },
    onError: () => {
      alert('Failed to delete interaction');
    },
  });

  const handleSubmit = () => {
    if (selectedServices.length === 0) {
      alert('Please select at least one service');
      return;
    }

    const data = {
      student_id: loadedStudentId,
      interaction_date: interactionDate,
      services: selectedServices.join(', '),
      modality,
      notes,
      advisor_username: adminData?.email || 'unknown',
    };

    if (isEditMode && selectedInteractionId) {
      updateInteractionMutation.mutate({
        ...data,
        interaction_id: selectedInteractionId,
      });
    } else {
      addInteractionMutation.mutate(data);
    }
  };

  const handleEdit = (interactionId: string) => {
    const interaction = interactions.find(i => i.interaction_id === interactionId);
    if (interaction) {
      setSelectedInteractionId(interactionId);
      setIsEditMode(true);
      setInteractionDate(interaction.interaction_date);
      setSelectedServices(interaction.services.split(', ').filter(s => s));
      setModality(interaction.modality);
      setNotes(interaction.notes || '');
    }
  };

  const handleDeleteClick = (interactionId: string) => {
    setDeleteConfirmId(interactionId);
    setDeleteDialogOpen(true);
  };

  const handleDeleteConfirm = () => {
    if (deleteConfirmId) {
      deleteInteractionMutation.mutate(deleteConfirmId);
    }
  };

  const columns: GridColDef[] = [
    { field: 'interaction_id', headerName: 'ID', width: 80 },
    { field: 'interaction_date', headerName: 'Date', width: 120 },
    { field: 'services', headerName: 'Services', width: 250, flex: 1 },
    { field: 'modality', headerName: 'Modality', width: 120 },
    { field: 'notes', headerName: 'Notes', width: 200, flex: 1 },
    { field: 'advisor_username', headerName: 'Advisor', width: 150 },
    {
      field: 'actions',
      headerName: 'Actions',
      width: 180,
      renderCell: (params) => (
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button
            size="small"
            variant="outlined"
            onClick={() => handleEdit(params.row.interaction_id)}
          >
            Edit
          </Button>
          <Button
            size="small"
            variant="outlined"
            color="error"
            onClick={() => handleDeleteClick(params.row.interaction_id)}
          >
            Delete
          </Button>
        </Box>
      ),
    },
  ];

  const uniqueAdvisors = interactions.length > 0
    ? new Set(interactions.map(i => i.advisor_username)).size
    : 0;
  const mostRecentDate = interactions.length > 0
    ? interactions.reduce((latest, i) =>
        i.interaction_date > latest ? i.interaction_date : latest,
        interactions[0].interaction_date
      )
    : 'N/A';

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        ✍️ Advisement Interaction Log
      </Typography>
      <Typography variant="body2" color="text.secondary" gutterBottom sx={{ mb: 3 }}>
        Track and manage student advisement interactions
      </Typography>

      {/* Student Lookup */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" gutterBottom>
          🔍 Student Lookup
        </Typography>
        <Grid container spacing={2} alignItems="flex-start">
          <Box sx={{ flex: 1 }}>
            <TextField
              fullWidth
              label="Student ID (EMPLID)"
              value={studentId}
              onChange={(e) => setStudentId(e.target.value.replace(/\D/g, ''))}
              placeholder="Enter 10-digit student ID (starts with 1 or 4)"
              inputProps={{ maxLength: 10 }}
              error={!!validationError}
              helperText={validationError || (studentId && isValidStudentId(studentId) ? '✅ Valid student ID format' : 'Student ID must be exactly 10 digits and start with 1 or 4')}
            />
          </Box>
          <Box sx={{ flex: 1 }}>
            <Button
              fullWidth
              variant="contained"
              onClick={handleLoadStudent}
              disabled={!isValidStudentId(studentId)}
              sx={{ height: 56 }}
            >
              🔍 Load Student
            </Button>
          </Box>
        </Grid>
      </Paper>

      {/* Student Information */}
      {loadedStudentId && (
        <>
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" gutterBottom>
              👤 Student Information
            </Typography>
            <Grid container spacing={2}>
              <Box sx={{ flex: 1 }}>
                <Alert severity="info">
                  <strong>Name:</strong> {studentName}
                </Alert>
              </Box>
              <Box sx={{ flex: 1 }}>
                <Alert severity="info">
                  <strong>ID:</strong> {loadedStudentId}
                </Alert>
              </Box>
              <Box sx={{ flex: 1 }}>
                <Alert severity="info">
                  <strong>Program:</strong> {studentInfo.acad_program || 'N/A'}
                </Alert>
              </Box>
              <Box sx={{ flex: 1 }}>
                <Alert severity="info">
                  <strong>Plan:</strong> {studentInfo.acad_plan || 'N/A'}
                </Alert>
              </Box>
              <Box sx={{ flex: 1 }}>
                <Alert severity="info">
                  <strong>Major:</strong> {studentInfo.acad_plan_descr || 'N/A'}
                </Alert>
              </Box>
            </Grid>
          </Paper>

          {/* Previous Interactions */}
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" gutterBottom>
              📚 Previous Interactions
            </Typography>

            {interactionsLoading ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
                <CircularProgress />
              </Box>
            ) : interactions.length > 0 ? (
              <>
                <Grid container spacing={2} sx={{ mb: 2 }}>
                  <Box sx={{ flex: 1 }}>
                    <Paper sx={{ p: 2, textAlign: 'center', bgcolor: 'primary.50' }}>
                      <Typography variant="h4" color="primary">
                        {interactions.length}
                      </Typography>
                      <Typography variant="body2">Total Interactions</Typography>
                    </Paper>
                  </Box>
                  <Box sx={{ flex: 1 }}>
                    <Paper sx={{ p: 2, textAlign: 'center', bgcolor: 'secondary.50' }}>
                      <Typography variant="h4" color="secondary">
                        {uniqueAdvisors}
                      </Typography>
                      <Typography variant="body2">Unique Advisors</Typography>
                    </Paper>
                  </Box>
                  <Box sx={{ flex: 1 }}>
                    <Paper sx={{ p: 2, textAlign: 'center', bgcolor: 'success.50' }}>
                      <Typography variant="h4" color="success.main">
                        {mostRecentDate}
                      </Typography>
                      <Typography variant="body2">Most Recent</Typography>
                    </Paper>
                  </Box>
                </Grid>

                <DataGrid
                  rows={interactions}
                  columns={columns}
                  getRowId={(row) => row.interaction_id}
                  initialState={{
                    pagination: { paginationModel: { pageSize: 10 } },
                  }}
                  pageSizeOptions={[10, 25, 50]}
                  disableRowSelectionOnClick
                  autoHeight
                />
              </>
            ) : (
              <Alert severity="info">📝 No prior interactions found for this student.</Alert>
            )}
          </Paper>

          {/* Add/Edit Interaction Form */}
          <Paper sx={{ p: 3 }}>
            <Typography variant="h6" gutterBottom>
              {isEditMode ? '✏️ Edit Interaction' : '➕ Add New Interaction'}
            </Typography>

            <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-start', flexWrap: 'nowrap' }}>
              <Box sx={{ width: '12%', flexShrink: 0 }}>
                <TextField
                  fullWidth
                  type="date"
                  label="Interaction Date"
                  value={interactionDate}
                  onChange={(e) => setInteractionDate(e.target.value)}
                  InputLabelProps={{ shrink: true }}
                  sx={{ height: 140 }}
                />
              </Box>
              <Box sx={{ width: '42%', flexShrink: 0 }}>
                <FormControl fullWidth>
                  <InputLabel>Services Provided *</InputLabel>
                  <Select
                    multiple
                    value={selectedServices}
                    onChange={(e) => setSelectedServices(e.target.value as string[])}
                    open={servicesMenuOpen}
                    onOpen={() => setServicesMenuOpen(true)}
                    onClose={() => setServicesMenuOpen(false)}
                    label="Services Provided *"
                    renderValue={(selected) =>
                      selected.length === 0 ? (
                        <Typography color="text.secondary" sx={{ py: 4 }}>
                          Select services...
                        </Typography>
                      ) : (
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, py: 1 }}>
                          {selected.map((value) => (
                            <Chip key={value} label={value} size="small" />
                          ))}
                        </Box>
                      )
                    }
                    MenuProps={{
                      PaperProps: {
                        sx: { maxHeight: 400 },
                      },
                    }}
                    sx={{
                      height: 140,
                      '& .MuiSelect-select': {
                        maxHeight: 'none !important',
                        height: '140px !important',
                        whiteSpace: 'normal',
                        display: 'flex !important',
                        alignItems: 'flex-start !important',
                      },
                    }}
                  >
                    {availableServices.map((service) => (
                      <MenuItem
                        key={service}
                        value={service}
                        sx={{
                          '&.Mui-selected': {
                            backgroundColor: 'rgba(25, 118, 210, 0.2)',
                            color: 'primary.main',
                            fontWeight: 600,
                            '&:hover': {
                              backgroundColor: 'rgba(25, 118, 210, 0.3)',
                            },
                          },
                        }}
                      >
                        {service}
                      </MenuItem>
                    ))}
                    <Box
                      sx={{
                        position: 'sticky',
                        bottom: 0,
                        backgroundColor: 'background.paper',
                        borderTop: 1,
                        borderColor: 'divider',
                        p: 1,
                      }}
                    >
                      <Button
                        fullWidth
                        variant="contained"
                        onClick={() => setServicesMenuOpen(false)}
                      >
                        Done
                      </Button>
                    </Box>
                  </Select>
                </FormControl>
              </Box>
              <Box sx={{ width: '16%', flexShrink: 0 }}>
                <FormControl component="fieldset" sx={{ height: 140, display: 'flex', justifyContent: 'center' }}>
                  <FormLabel component="legend">Modality</FormLabel>
                  <RadioGroup
                    value={modality}
                    onChange={(e) => setModality(e.target.value)}
                  >
                    <FormControlLabel value="In-Person" control={<Radio />} label="In-Person" />
                    <FormControlLabel value="Remote" control={<Radio />} label="Remote" />
                  </RadioGroup>
                </FormControl>
              </Box>
              <Box sx={{ width: '17%', flexShrink: 0 }}>
                <TextField
                  fullWidth
                  multiline
                  label="Notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Enter notes..."
                  sx={{
                    '& .MuiInputBase-root': {
                      height: 140,
                      alignItems: 'flex-start',
                    },
                  }}
                />
              </Box>
              <Box sx={{ width: '9%', flexShrink: 0 }}>
                <Button
                  fullWidth
                  variant="contained"
                  onClick={handleSubmit}
                  disabled={selectedServices.length === 0 || addInteractionMutation.isPending || updateInteractionMutation.isPending}
                  sx={{
                    height: 140,
                    minHeight: 140,
                    color: 'white',
                  }}
                >
                  {isEditMode ? 'Update' : 'Add'}
                </Button>
              </Box>
            </Box>
            {isEditMode && (
              <Box sx={{ mt: 2 }}>
                <Button variant="outlined" onClick={resetForm}>
                  Cancel Edit
                </Button>
              </Box>
            )}
          </Paper>
        </>
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)}>
        <DialogTitle>⚠️ Confirm Deletion</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to permanently delete this interaction? This action cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)}>Cancel</Button>
          <Button
            onClick={handleDeleteConfirm}
            color="error"
            variant="contained"
            disabled={deleteInteractionMutation.isPending}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
