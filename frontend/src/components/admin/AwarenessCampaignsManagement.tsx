'use client';

import { useState } from 'react';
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
  MenuItem,
  Chip,
  Stack,
} from '@mui/material';
import {
  Delete as DeleteIcon,
  Edit as EditIcon,
  Add as AddIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material';
import { DataGrid, GridRenderCellParams, GridColDef } from '@mui/x-data-grid';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { grantApi } from '@/services/api/grantApi';
import type {
  AwarenessCampaign,
  CampaignFormData,
  CampaignFilters,
} from '@/types/grant';
import { CAMPAIGN_METHODS, GRANT_YEARS } from '@/types/grant';

// Helper function to calculate grant year from date
const calculateGrantYear = (dateString: string): number => {
  const date = new Date(dateString);
  const year = date.getFullYear();
  const month = date.getMonth() + 1; // 0-indexed

  // Grant years run Oct 1 - Sept 30
  // Year 1: 10/01/2021 - 09/30/2022
  // Year 2: 10/01/2022 - 09/30/2023
  // Year 3: 10/01/2023 - 09/30/2024
  // Year 4: 10/01/2024 - 09/30/2025
  // Year 5: 10/01/2025 - 09/30/2026

  let grantYear = 1;
  if (month >= 10) {
    // Oct-Dec
    grantYear = year - 2021 + 1;
  } else {
    // Jan-Sep
    grantYear = year - 2021;
  }

  // Clamp to 1-5
  return Math.max(1, Math.min(5, grantYear));
};

export function AwarenessCampaignsManagement() {
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedCampaign, setSelectedCampaign] = useState<AwarenessCampaign | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [grantYearFilter, setGrantYearFilter] = useState<number | undefined>(undefined);

  // Form state
  const [formData, setFormData] = useState<CampaignFormData>({
    campaign_date: new Date().toISOString().split('T')[0],
    description: '',
    campaign_size: 0,
    method: '',
    grant_year: calculateGrantYear(new Date().toISOString().split('T')[0]),
    notes: '',
  });

  const queryClient = useQueryClient();

  // Fetch campaigns
  const { data: campaignsResponse, isLoading, refetch } = useQuery({
    queryKey: ['awarenessCampaigns', grantYearFilter],
    queryFn: () => grantApi.listCampaigns({ grant_year: grantYearFilter }),
  });

  const campaigns = campaignsResponse?.campaigns || [];

  // Create campaign mutation
  const createCampaignMutation = useMutation({
    mutationFn: (data: CampaignFormData) => grantApi.createCampaign(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['awarenessCampaigns'] });
      setAddDialogOpen(false);
      resetForm();
      setSuccess('Campaign created successfully!');
    },
    onError: (error) => {
      setError(error instanceof Error ? error.message : 'Failed to create campaign');
    },
  });

  // Update campaign mutation
  const updateCampaignMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<CampaignFormData> }) =>
      grantApi.updateCampaign(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['awarenessCampaigns'] });
      setEditDialogOpen(false);
      setSelectedCampaign(null);
      resetForm();
      setSuccess('Campaign updated successfully!');
    },
    onError: (error) => {
      setError(error instanceof Error ? error.message : 'Failed to update campaign');
    },
  });

  // Delete campaign mutation
  const deleteCampaignMutation = useMutation({
    mutationFn: (campaignId: number) => grantApi.deleteCampaign(campaignId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['awarenessCampaigns'] });
      setDeleteDialogOpen(false);
      setSelectedCampaign(null);
      setSuccess('Campaign deleted successfully!');
    },
    onError: (error) => {
      setError(error instanceof Error ? error.message : 'Failed to delete campaign');
    },
  });

  const resetForm = () => {
    const today = new Date().toISOString().split('T')[0];
    setFormData({
      campaign_date: today,
      description: '',
      campaign_size: 0,
      method: '',
      grant_year: calculateGrantYear(today),
      notes: '',
    });
  };

  const handleEdit = (campaign: AwarenessCampaign) => {
    setSelectedCampaign(campaign);
    setFormData({
      campaign_date: campaign.campaign_date.split('T')[0],
      description: campaign.description,
      campaign_size: campaign.campaign_size,
      method: campaign.method,
      grant_year: campaign.grant_year,
      notes: campaign.notes || '',
    });
    setEditDialogOpen(true);
  };

  const handleDelete = (campaign: AwarenessCampaign) => {
    setSelectedCampaign(campaign);
    setDeleteDialogOpen(true);
  };

  const handleSubmitCreate = () => {
    if (!formData.description || !formData.method || formData.campaign_size <= 0) {
      setError('Please fill in all required fields');
      return;
    }
    createCampaignMutation.mutate(formData);
  };

  const handleSubmitEdit = () => {
    if (!selectedCampaign?.campaign_id) return;
    if (!formData.description || !formData.method || formData.campaign_size <= 0) {
      setError('Please fill in all required fields');
      return;
    }
    updateCampaignMutation.mutate({
      id: selectedCampaign.campaign_id,
      data: formData,
    });
  };

  const handleConfirmDelete = () => {
    if (selectedCampaign?.campaign_id) {
      deleteCampaignMutation.mutate(selectedCampaign.campaign_id);
    }
  };

  // DataGrid columns
  const columns: GridColDef[] = [
    {
      field: 'campaign_date',
      headerName: 'Date',
      width: 120,
      valueFormatter: (value) => new Date(value).toLocaleDateString(),
    },
    { field: 'description', headerName: 'Description', width: 300, flex: 1 },
    {
      field: 'campaign_size',
      headerName: 'Students Reached',
      width: 150,
      type: 'number',
    },
    { field: 'method', headerName: 'Method', width: 150 },
    {
      field: 'grant_year',
      headerName: 'Grant Year',
      width: 120,
      renderCell: (params: GridRenderCellParams) => (
        <Chip label={`Year ${params.value}`} size="small" color="primary" variant="outlined" />
      ),
    },
    {
      field: 'actions',
      headerName: 'Actions',
      width: 120,
      sortable: false,
      filterable: false,
      renderCell: (params: GridRenderCellParams) => (
        <Box>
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
    <Box>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="body1" sx={{ color: 'text.secondary' }}>
          Track Community of Interest (COI) awareness campaigns for Grant Objective 2
        </Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <TextField
            select
            size="small"
            label="Grant Year"
            value={grantYearFilter || 'all'}
            onChange={(e) => setGrantYearFilter(e.target.value === 'all' ? undefined : Number(e.target.value))}
            sx={{ width: 150 }}
          >
            <MenuItem value="all">All Years</MenuItem>
            {GRANT_YEARS.map((year) => (
              <MenuItem key={year} value={year}>
                Year {year}
              </MenuItem>
            ))}
          </TextField>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={() => refetch()}
            disabled={isLoading}
          >
            Refresh
          </Button>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => setAddDialogOpen(true)}
          >
            Add Campaign
          </Button>
        </Box>
      </Box>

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

      {/* Campaigns Table */}
      {isLoading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
          <CircularProgress />
        </Box>
      ) : !campaigns || campaigns.length === 0 ? (
        <Alert severity="info">
          No campaigns found. Click "Add Campaign" to create a new awareness campaign.
        </Alert>
      ) : (
        <Paper sx={{ height: 600, width: '100%' }}>
          <DataGrid
            rows={campaigns}
            columns={columns}
            getRowId={(row) => row.campaign_id || Math.random()}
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

      {/* Add Campaign Dialog */}
      <Dialog
        open={addDialogOpen}
        onClose={() => {
          setAddDialogOpen(false);
          resetForm();
        }}
        maxWidth="lg"
        fullWidth
      >
        <DialogTitle>Add New Awareness Campaign</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Box>
              <TextField
                label="Campaign Date"
                type="date"
                fullWidth
                value={formData.campaign_date}
                onChange={(e) => {
                  const newDate = e.target.value;
                  setFormData({
                    ...formData,
                    campaign_date: newDate,
                    grant_year: calculateGrantYear(newDate)
                  });
                }}
                required
                InputLabelProps={{ shrink: true }}
                helperText={`Grant Year ${formData.grant_year} (auto-calculated)`}
              />
            </Box>
            <Box>
              <TextField
                label="Description"
                fullWidth
                multiline
                rows={4}
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                required
                placeholder="Describe the awareness campaign activity..."
              />
            </Box>
            <Box sx={{ flex: 1, minWidth: 200 }}>
              <TextField
                label="Students Reached"
                type="number"
                fullWidth
                value={formData.campaign_size}
                onChange={(e) => setFormData({ ...formData, campaign_size: Number(e.target.value) })}
                required
                inputProps={{ min: 0 }}
              />
            </Box>
            <Box sx={{ flex: 1, minWidth: 200 }}>
              <TextField
                label="Method"
                select
                fullWidth
                value={formData.method}
                onChange={(e) => setFormData({ ...formData, method: e.target.value })}
                required
              >
                {CAMPAIGN_METHODS.map((method) => (
                  <MenuItem key={method} value={method}>
                    {method}
                  </MenuItem>
                ))}
              </TextField>
            </Box>
            <Box>
              <TextField
                label="Notes (Optional)"
                fullWidth
                multiline
                rows={4}
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                placeholder="Additional notes about the campaign..."
              />
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => {
            setAddDialogOpen(false);
            resetForm();
          }}>
            Cancel
          </Button>
          <Button
            onClick={handleSubmitCreate}
            variant="contained"
            disabled={createCampaignMutation.isPending}
          >
            {createCampaignMutation.isPending ? 'Creating...' : 'Create'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Edit Campaign Dialog */}
      <Dialog
        open={editDialogOpen}
        onClose={() => {
          setEditDialogOpen(false);
          setSelectedCampaign(null);
          resetForm();
        }}
        maxWidth="lg"
        fullWidth
      >
        <DialogTitle>Edit Campaign</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Box>
              <TextField
                label="Campaign Date"
                type="date"
                fullWidth
                value={formData.campaign_date}
                onChange={(e) => {
                  const newDate = e.target.value;
                  setFormData({
                    ...formData,
                    campaign_date: newDate,
                    grant_year: calculateGrantYear(newDate)
                  });
                }}
                required
                InputLabelProps={{ shrink: true }}
                helperText={`Grant Year ${formData.grant_year} (auto-calculated)`}
              />
            </Box>
            <Box>
              <TextField
                label="Description"
                fullWidth
                multiline
                rows={4}
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                required
                placeholder="Describe the awareness campaign activity..."
              />
            </Box>
            <Box sx={{ flex: 1, minWidth: 200 }}>
              <TextField
                label="Students Reached"
                type="number"
                fullWidth
                value={formData.campaign_size}
                onChange={(e) => setFormData({ ...formData, campaign_size: Number(e.target.value) })}
                required
                inputProps={{ min: 0 }}
              />
            </Box>
            <Box sx={{ flex: 1, minWidth: 200 }}>
              <TextField
                label="Method"
                select
                fullWidth
                value={formData.method}
                onChange={(e) => setFormData({ ...formData, method: e.target.value })}
                required
              >
                {CAMPAIGN_METHODS.map((method) => (
                  <MenuItem key={method} value={method}>
                    {method}
                  </MenuItem>
                ))}
              </TextField>
            </Box>
            <Box>
              <TextField
                label="Notes (Optional)"
                fullWidth
                multiline
                rows={4}
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                placeholder="Additional notes about the campaign..."
              />
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => {
            setEditDialogOpen(false);
            setSelectedCampaign(null);
            resetForm();
          }}>
            Cancel
          </Button>
          <Button
            onClick={handleSubmitEdit}
            variant="contained"
            disabled={updateCampaignMutation.isPending}
          >
            {updateCampaignMutation.isPending ? 'Updating...' : 'Update'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)}>
        <DialogTitle>Confirm Delete</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete the campaign "{selectedCampaign?.description}"?
            This action cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)}>Cancel</Button>
          <Button
            onClick={handleConfirmDelete}
            color="error"
            variant="contained"
            disabled={deleteCampaignMutation.isPending}
          >
            {deleteCampaignMutation.isPending ? 'Deleting...' : 'Delete'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
