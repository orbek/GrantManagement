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
  Grid,
} from '@mui/material';
import {
  Delete as DeleteIcon,
  Add as AddIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material';
import { DataGrid, GridRenderCellParams } from '@mui/x-data-grid';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminApi } from '@/services/api/adminApi';
import type { ClassCode } from '@/services/api/adminApi';

export function ClassCodeManagement() {
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedCode, setSelectedCode] = useState<ClassCode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [newCode, setNewCode] = useState('');

  const queryClient = useQueryClient();

  // Get class codes
  const { data: classCodes = [], isLoading, refetch } = useQuery({
    queryKey: ['adminClassCodes'],
    queryFn: () => adminApi.getClassCodes(),
  });

  // Add class code mutation
  const addClassCodeMutation = useMutation({
    mutationFn: (code: string) => adminApi.addClassCode({ code }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminClassCodes'] });
      setAddDialogOpen(false);
      setNewCode('');
      setSuccess('Class code added successfully!');
    },
    onError: (error) => {
      setError(error instanceof Error ? error.message : 'Failed to add class code');
    },
  });

  // Delete class code mutation
  const deleteClassCodeMutation = useMutation({
    mutationFn: (codeId: string) => adminApi.deleteClassCode(codeId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminClassCodes'] });
      setDeleteDialogOpen(false);
      setSelectedCode(null);
      setSuccess('Class code deleted successfully!');
    },
    onError: (error) => {
      setError(error instanceof Error ? error.message : 'Failed to delete class code');
    },
  });

  const handleDeleteCode = (code: ClassCode) => {
    setSelectedCode(code);
    setDeleteDialogOpen(true);
  };

  const handleConfirmDelete = () => {
    if (selectedCode) {
      deleteClassCodeMutation.mutate(selectedCode.id);
    }
  };

  const handleAddCode = () => {
    if (newCode.trim()) {
      addClassCodeMutation.mutate(newCode.trim());
    }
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
          📚 Class Code Management
        </Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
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
            Add Class Code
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

      {/* Class Codes Table */}
      {isLoading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
          <CircularProgress />
        </Box>
      ) : !classCodes || classCodes.length === 0 ? (
        <Alert severity="info">
          No class codes found. Click "Add Class Code" to create a new class code.
        </Alert>
      ) : (
        <Paper sx={{ height: 600, width: '100%' }}>
          <DataGrid
            rows={Array.isArray(classCodes) ? classCodes.map((code: any, index: number) => ({
              id: String(code.id || code.ID || `temp-${index}`),
              classCode: code.class_code || code.code || code.ClassCode || 'N/A',
              rawCode: code,
            })) : []}
            columns={[
              { field: 'id', headerName: 'ID', width: 100, filterable: true },
              { field: 'classCode', headerName: 'Class Code', width: 300, filterable: true },
              {
                field: 'actions',
                headerName: 'Actions',
                width: 120,
                sortable: false,
                filterable: false,
                renderCell: (params: GridRenderCellParams) => (
                  <IconButton
                    size="small"
                    onClick={() => handleDeleteCode(params.row.rawCode)}
                    color="error"
                  >
                    <DeleteIcon />
                  </IconButton>
                ),
              },
            ]}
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

      {/* Add Class Code Dialog */}
      <Dialog open={addDialogOpen} onClose={() => setAddDialogOpen(false)}>
        <DialogTitle>Add New Class Code</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            margin="dense"
            label="Class Code"
            fullWidth
            value={newCode}
            onChange={(e) => setNewCode(e.target.value)}
            disabled={addClassCodeMutation.isPending}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddDialogOpen(false)}>Cancel</Button>
          <Button
            onClick={handleAddCode}
            variant="contained"
            disabled={addClassCodeMutation.isPending || !newCode.trim()}
          >
            {addClassCodeMutation.isPending ? <CircularProgress size={20} /> : 'Add'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)}>
        <DialogTitle>Confirm Delete</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete class code "{selectedCode?.code}"? This action cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)}>Cancel</Button>
          <Button
            onClick={handleConfirmDelete}
            color="error"
            variant="contained"
            disabled={deleteClassCodeMutation.isPending}
          >
            {deleteClassCodeMutation.isPending ? <CircularProgress size={20} /> : 'Delete'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
