'use client';

import { useState, useEffect } from 'react';
import {
  Box,
  Paper,
  Typography,
  TextField,
  Button,
  Card,
  CardContent,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Alert,
  CircularProgress,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';
import { DataGrid, GridColDef, GridRenderCellParams } from '@mui/x-data-grid';
import { adminApi } from '@/services/api/adminApi';
import { useActivityLogger } from '@/hooks/useActivityLogger';
import { AdminLayout } from '@/components/admin/AdminLayout';

interface ActivityLog {
  LogID: number;
  ActionType: string;
  UserEmail: string;
  Details: string;
  Result: string;
  ErrorMessage?: string;
  Timestamp: string;
}

interface ActivitySummary {
  total_actions: number;
  unique_users: number;
  successful_actions: number;
  failed_actions: number;
  success_rate: number;
  first_action?: string;
  last_action?: string;
  action_breakdown: Record<string, number>;
}

export default function ActivityLogsPage() {
  // Get user email from session/auth - replace with your auth context
  const userEmail = 'admin@mdc.edu'; // TODO: Get from auth context
  const { logSearch, logDataExport } = useActivityLogger(userEmail);

  // Filter state
  const [startDate, setStartDate] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() - 7);
    return date.toISOString().split('T')[0];
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [userFilter, setUserFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('All Actions');

  // Data state
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [summary, setSummary] = useState<ActivitySummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Detail dialog state
  const [selectedLog, setSelectedLog] = useState<ActivityLog | null>(null);
  const [detailDialogOpen, setDetailDialogOpen] = useState(false);

  const actionTypes = [
    'All Actions',
    'login',
    'logout',
    'page_access',
    'form_submission',
    'data_export',
    'database_action',
    'user_management',
    'error',
  ];

  const handleLoadLogs = async () => {
    setLoading(true);
    setError(null);

    try {
      const filters = {
        start_date: startDate,
        end_date: endDate,
        user_email: userFilter || undefined,
        action_type: actionFilter !== 'All Actions' ? actionFilter : undefined,
      };

      // Fetch logs and summary in parallel
      const [logsData, summaryData] = await Promise.all([
        adminApi.getActivityLogs(filters),
        adminApi.getActivitySummary(filters),
      ]);

      setLogs(logsData);
      setSummary(summaryData.summary || summaryData);

      // Log the search/filter action
      logSearch('Activity Logs', filters, logsData.length);
    } catch (err) {
      console.error('Error loading activity logs:', err);
      setError(err instanceof Error ? err.message : 'Failed to load activity logs');
    } finally {
      setLoading(false);
    }
  };

  const handleShowDetails = (log: ActivityLog) => {
    setSelectedLog(log);
    setDetailDialogOpen(true);
  };

  const getResultColor = (result: string) => {
    return result === 'success' ? 'success' : 'error';
  };

  const formatTimestamp = (timestamp: string) => {
    try {
      return new Date(timestamp).toLocaleString();
    } catch {
      return timestamp;
    }
  };

  const exportToCSV = () => {
    if (logs.length === 0) return;

    const fileName = `activity_logs_${startDate}_to_${endDate}.csv`;
    const headers = ['LogID', 'Timestamp', 'UserEmail', 'ActionType', 'Result', 'Details', 'ErrorMessage'];
    const csvContent = [
      headers.join(','),
      ...logs.map(log => [
        log.LogID,
        log.Timestamp,
        log.UserEmail,
        log.ActionType,
        log.Result,
        `"${log.Details}"`,
        `"${log.ErrorMessage || ''}"`,
      ].join(',')),
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    window.URL.revokeObjectURL(url);

    // Log the export action
    logDataExport('Activity Logs', logs.length, fileName, {
      filters: {
        startDate,
        endDate,
        userFilter: userFilter || 'All',
        actionFilter
      }
    });
  };

  // DataGrid columns configuration
  const columns: GridColDef[] = [
    {
      field: 'LogID',
      headerName: 'Log ID',
      width: 100,
      type: 'number',
    },
    {
      field: 'Timestamp',
      headerName: 'Timestamp',
      width: 200,
      valueFormatter: (params) => formatTimestamp(params),
    },
    {
      field: 'UserEmail',
      headerName: 'User Email',
      width: 250,
      flex: 1,
    },
    {
      field: 'ActionType',
      headerName: 'Action Type',
      width: 180,
      renderCell: (params: GridRenderCellParams) => (
        <Chip label={params.value} size="small" />
      ),
    },
    {
      field: 'Result',
      headerName: 'Result',
      width: 120,
      renderCell: (params: GridRenderCellParams) => (
        <Chip
          label={params.value}
          color={getResultColor(params.value)}
          size="small"
        />
      ),
    },
    {
      field: 'actions',
      headerName: 'Actions',
      width: 150,
      sortable: false,
      filterable: false,
      renderCell: (params: GridRenderCellParams) => (
        <Button
          size="small"
          variant="outlined"
          onClick={() => handleShowDetails(params.row as ActivityLog)}
        >
          View Details
        </Button>
      ),
    },
  ];

  return (
    <AdminLayout title="Activity Logs">
      <Typography variant="h4" gutterBottom>
        📝 User Activity Logs
      </Typography>
      <Typography variant="body2" color="text.secondary" paragraph>
        Monitor and audit all user actions in the admin system
      </Typography>

      {/* Filters */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" gutterBottom>
          🔍 Filter Logs
        </Typography>
        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
          <Box sx={{ flex: '1 1 200px', minWidth: '200px' }}>
            <TextField
              fullWidth
              label="📅 Start Date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
            />
          </Box>
          <Box sx={{ flex: '1 1 200px', minWidth: '200px' }}>
            <TextField
              fullWidth
              label="📅 End Date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
            />
          </Box>
          <Box sx={{ flex: '1 1 200px', minWidth: '200px' }}>
            <TextField
              fullWidth
              label="👤 User Email Filter"
              placeholder="user@mdc.edu"
              value={userFilter}
              onChange={(e) => setUserFilter(e.target.value)}
            />
          </Box>
          <Box sx={{ flex: '1 1 200px', minWidth: '200px' }}>
            <FormControl fullWidth>
              <InputLabel>🎯 Action Type</InputLabel>
              <Select
                value={actionFilter}
                label="🎯 Action Type"
                onChange={(e) => setActionFilter(e.target.value)}
              >
                {actionTypes.map((type) => (
                  <MenuItem key={type} value={type}>
                    {type}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
        </Box>
        <Box sx={{ mt: 2 }}>
          <Button
            variant="contained"
            onClick={handleLoadLogs}
            disabled={loading}
            sx={{ mr: 2 }}
          >
            {loading ? <CircularProgress size={24} /> : '🔍 Load Activity Logs'}
          </Button>
          {logs.length > 0 && (
            <Button variant="outlined" onClick={exportToCSV}>
              📥 Download CSV
            </Button>
          )}
        </Box>
      </Paper>

      {/* Error Alert */}
      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      {/* Summary Cards */}
      {summary && (
        <Box sx={{ display: 'flex', gap: 2, mb: 3, flexWrap: 'wrap' }}>
          <Box sx={{ flex: '1 1 200px', minWidth: '200px' }}>
            <Card>
              <CardContent>
                <Typography color="text.secondary" gutterBottom>
                  📝 Total Actions
                </Typography>
                <Typography variant="h4">{summary.total_actions}</Typography>
              </CardContent>
            </Card>
          </Box>
          <Box sx={{ flex: '1 1 200px', minWidth: '200px' }}>
            <Card>
              <CardContent>
                <Typography color="text.secondary" gutterBottom>
                  👥 Active Users
                </Typography>
                <Typography variant="h4">{summary.unique_users}</Typography>
              </CardContent>
            </Card>
          </Box>
          <Box sx={{ flex: '1 1 200px', minWidth: '200px' }}>
            <Card>
              <CardContent>
                <Typography color="text.secondary" gutterBottom>
                  ✅ Successful Actions
                </Typography>
                <Typography variant="h4" color="success.main">
                  {summary.successful_actions}
                </Typography>
              </CardContent>
            </Card>
          </Box>
          <Box sx={{ flex: '1 1 200px', minWidth: '200px' }}>
            <Card>
              <CardContent>
                <Typography color="text.secondary" gutterBottom>
                  ❌ Failed Actions
                </Typography>
                <Typography variant="h4" color="error.main">
                  {summary.failed_actions}
                </Typography>
              </CardContent>
            </Card>
          </Box>
        </Box>
      )}

      {/* Action Breakdown */}
      {summary?.action_breakdown && Object.keys(summary.action_breakdown).length > 0 && (
        <Paper sx={{ p: 3, mb: 3 }}>
          <Typography variant="h6" gutterBottom>
            📊 Action Breakdown
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {Object.entries(summary.action_breakdown).map(([action, count]) => (
              <Chip key={action} label={`${action}: ${count}`} />
            ))}
          </Box>
        </Paper>
      )}

      {/* Logs DataGrid */}
      {logs.length > 0 ? (
        <Paper sx={{ height: 600, width: '100%' }}>
          <DataGrid
            rows={logs}
            columns={columns}
            getRowId={(row) => row.LogID}
            pageSizeOptions={[10, 25, 50, 100]}
            initialState={{
              pagination: { paginationModel: { pageSize: 25 } },
              sorting: {
                sortModel: [{ field: 'LogID', sort: 'desc' }],
              },
            }}
            disableRowSelectionOnClick
            sx={{
              border: 0,
              '& .MuiDataGrid-cell:focus': { outline: 'none' },
              '& .MuiDataGrid-row:hover': { backgroundColor: 'action.hover' },
              '& .MuiDataGrid-cell': {
                borderBottom: '1px solid',
                borderColor: 'divider',
              },
            }}
          />
        </Paper>
      ) : (
        !loading && summary && (
          <Alert severity="info">
            📝 No activity logs found for the selected filters.
          </Alert>
        )
      )}

      {/* Detail Dialog */}
      <Dialog
        open={detailDialogOpen}
        onClose={() => setDetailDialogOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>🔍 Activity Log Details</DialogTitle>
        <DialogContent>
          {selectedLog && (
            <Box sx={{ mt: 2 }}>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                <strong>Log ID:</strong> {selectedLog.LogID}
              </Typography>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                <strong>Timestamp:</strong> {formatTimestamp(selectedLog.Timestamp)}
              </Typography>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                <strong>User Email:</strong> {selectedLog.UserEmail}
              </Typography>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                <strong>Action Type:</strong> {selectedLog.ActionType}
              </Typography>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                <strong>Result:</strong>{' '}
                <Chip
                  label={selectedLog.Result}
                  color={getResultColor(selectedLog.Result)}
                  size="small"
                />
              </Typography>
              <Typography variant="body2" color="text.secondary" gutterBottom sx={{ mt: 2 }}>
                <strong>Details:</strong>
              </Typography>
              <Paper sx={{ p: 2, bgcolor: 'grey.100', overflow: 'auto' }}>
                <pre style={{
                  margin: 0,
                  fontSize: '0.875rem',
                  fontFamily: 'Consolas, Monaco, "Courier New", monospace'
                }}>
                  {(() => {
                    try {
                      // Try to parse and pretty-print JSON
                      const parsed = JSON.parse(selectedLog.Details);
                      return JSON.stringify(parsed, null, 2);
                    } catch {
                      // If not JSON, show as-is
                      return selectedLog.Details;
                    }
                  })()}
                </pre>
              </Paper>
              {selectedLog.ErrorMessage && (
                <>
                  <Typography variant="body2" color="text.secondary" gutterBottom sx={{ mt: 2 }}>
                    <strong>Error Message:</strong>
                  </Typography>
                  <Paper sx={{ p: 2, bgcolor: 'error.light' }}>
                    <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', color: 'error.contrastText' }}>
                      {selectedLog.ErrorMessage}
                    </Typography>
                  </Paper>
                </>
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDetailDialogOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </AdminLayout>
  );
}
