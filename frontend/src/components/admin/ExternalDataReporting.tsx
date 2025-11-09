'use client';

import { useState } from 'react';
import {
  Box,
  Typography,
  Paper,
  Button,
  Grid,
  TextField,
  FormControlLabel,
  Checkbox,
  Card,
  CardContent,
  CardActions,
  Chip,
  Alert,
  CircularProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Divider,
  IconButton,
  Tooltip,
} from '@mui/material';
import {
  Download as DownloadIcon,
  Refresh as RefreshIcon,
  PlayArrow as GenerateIcon,
  CheckCircle as CheckCircleIcon,
  Error as ErrorIcon,
  Schedule as ScheduleIcon,
  GetApp as GetAppIcon,
  Clear as ClearIcon,
} from '@mui/icons-material';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminApi } from '@/services/api/adminApi';

interface GeneratedReport {
  report_type: string;
  status: 'success' | 'error';
  record_count?: number;
  date_range?: string;
  csv_data?: string;
  message?: string;
}

interface GeneratedReports {
  status: 'success' | 'error';
  reports: Record<string, GeneratedReport>;
  message?: string;
}

const REPORT_TYPES = {
  "Advisement": "📝 Advisement interactions and sessions",
  "Activities": "🎯 Student activities and participation tracking", 
  "Shark PALS": "🦈 Shark PALS program participation and outcomes",
  "Summer Bridge Program": "🧪 Summer Bridge program enrollment and completion",
  "Cohort": "👥 Cohort tracking and progression data",
  "Undergraduate Research": "🎓 Undergraduate research participation and outcomes"
};

export function ExternalDataReporting() {
  const [selectedReports, setSelectedReports] = useState<Record<string, boolean>>({});
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [generatedReports, setGeneratedReports] = useState<GeneratedReports | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const queryClient = useQueryClient();

  // Generate external data reports mutation
  const generateReportsMutation = useMutation({
    mutationFn: (params: { reportTypes: string[]; startDate?: string; endDate?: string }) =>
      adminApi.generateExternalDataReports(params.reportTypes, {
        start_date: params.startDate || undefined,
        end_date: params.endDate || undefined
      }),
    onSuccess: (data) => {
      console.log('✅ External Data Reports Response:', data);
      setGeneratedReports(data);
      setSuccess(`Successfully generated ${Object.keys(selectedReports).filter(key => selectedReports[key]).length} report(s)`);
      setError(null);
    },
    onError: (error) => {
      console.error('❌ External Data Reports Error:', error);
      setError(error instanceof Error ? error.message : 'Failed to generate reports');
      setSuccess(null);
    },
  });

  const handleGenerateReports = () => {
    const selectedReportNames = Object.keys(selectedReports).filter(key => selectedReports[key]);
    
    if (selectedReportNames.length === 0) {
      setError('Please select at least one report type');
      return;
    }

    if (startDate && endDate && new Date(startDate) > new Date(endDate)) {
      setError('Start date cannot be after end date');
      return;
    }

    setError(null);
    generateReportsMutation.mutate({
      reportTypes: selectedReportNames,
      startDate: startDate || undefined,
      endDate: endDate || undefined
    });
  };

  const handleDownloadReport = (reportType: string, csvData: string) => {
    try {
      // Decode base64 CSV data
      const csvContent = atob(csvData);
      
      // Create blob and download
      const blob = new Blob([csvContent], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      
      // Generate filename with timestamp
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const filename = `${reportType.toLowerCase().replace(' ', '_')}_report_${timestamp}.csv`;
      link.download = filename;
      
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      setError(`Failed to download ${reportType} report: ${error}`);
    }
  };

  const handleDownloadAll = () => {
    if (!generatedReports?.reports) return;

    Object.entries(generatedReports.reports).forEach(([reportType, report]) => {
      if (report.status === 'success' && report.csv_data) {
        handleDownloadReport(reportType, report.csv_data);
      }
    });
  };

  const handleClearReports = () => {
    setGeneratedReports(null);
    setSelectedReports({});
    setStartDate('');
    setEndDate('');
    setError(null);
    setSuccess(null);
  };

  const handleReportToggle = (reportType: string) => {
    setSelectedReports(prev => ({
      ...prev,
      [reportType]: !prev[reportType]
    }));
  };

  const getDateRangeInfo = () => {
    if (startDate && endDate) {
      return `📅 Date range: ${startDate} to ${endDate}`;
    } else if (startDate) {
      return `📅 From: ${startDate} onwards`;
    } else if (endDate) {
      return `📅 Up to: ${endDate}`;
    } else {
      return '📅 Including all available data';
    }
  };

  const selectedCount = Object.values(selectedReports).filter(Boolean).length;
  const hasSuccessfulReports = generatedReports?.reports && 
    Object.values(generatedReports.reports).some(report => report.status === 'success');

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
          📊 External Data Reporting
        </Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={() => queryClient.invalidateQueries({ queryKey: ['externalReports'] })}
          >
            Refresh
          </Button>
          {hasSuccessfulReports && (
            <Button
              variant="contained"
              startIcon={<GetAppIcon />}
              onClick={handleDownloadAll}
              color="success"
            >
              Download All
            </Button>
          )}
        </Box>
      </Box>

      <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
        Generate CSV reports for external stakeholders with customizable date ranges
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

      {/* Report Type Selection */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" gutterBottom>
          📋 Select Report Types
        </Typography>
        <Alert severity="info" sx={{ mb: 2 }}>
          Check the reports you want to generate. You can select multiple reports at once.
        </Alert>
        
        <Grid container spacing={2}>
          {Object.entries(REPORT_TYPES).map(([reportName, description], index) => (
            <Grid size={{ xs: 12, sm: 6, md: 4 }} key={reportName}>
              <Card 
                variant="outlined" 
                sx={{ 
                  height: '100%',
                  border: selectedReports[reportName] ? '2px solid #1e3a5f' : '1px solid #e0e0e0',
                  backgroundColor: selectedReports[reportName] ? '#f8f9ff' : 'white'
                }}
              >
                <CardContent>
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={selectedReports[reportName] || false}
                        onChange={() => handleReportToggle(reportName)}
                        color="primary"
                      />
                    }
                    label={
                      <Typography variant="h6" sx={{ fontWeight: 600 }}>
                        {reportName}
                      </Typography>
                    }
                    sx={{ width: '100%', m: 0 }}
                  />
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                    {description}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      </Paper>

      {/* Date Range Selection */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" gutterBottom>
          📅 Date Range Selection
        </Typography>
        <Alert severity="info" sx={{ mb: 2 }}>
          Select the date range for your reports. Leave blank to include all data.
        </Alert>
        
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              fullWidth
              label="Start Date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
              helperText="Reports will include data from this date onwards"
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              fullWidth
              label="End Date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
              helperText="Reports will include data up to this date"
            />
          </Grid>
        </Grid>
      </Paper>

      {/* Generate Reports Section */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
          <Typography variant="h6">
            📊 Generate Reports
          </Typography>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button
              variant="outlined"
              startIcon={<ClearIcon />}
              onClick={handleClearReports}
              disabled={!generatedReports && selectedCount === 0}
            >
              Clear All
            </Button>
            <Button
              variant="contained"
              startIcon={generateReportsMutation.isPending ? <CircularProgress size={16} /> : <GenerateIcon />}
              onClick={handleGenerateReports}
              disabled={selectedCount === 0 || generateReportsMutation.isPending}
              color="primary"
            >
              {generateReportsMutation.isPending ? 'Generating...' : `Generate ${selectedCount} Report${selectedCount !== 1 ? 's' : ''}`}
            </Button>
          </Box>
        </Box>

        {selectedCount > 0 && (
          <Alert severity="info" sx={{ mb: 2 }}>
            <Typography variant="body2">
              <strong>Selected Reports:</strong> {Object.keys(selectedReports).filter(key => selectedReports[key]).join(', ')}
            </Typography>
            <Typography variant="body2" sx={{ mt: 1 }}>
              {getDateRangeInfo()}
            </Typography>
          </Alert>
        )}
      </Paper>

      {/* Generated Reports Display */}
      {generatedReports && (
        <Paper sx={{ p: 3 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Typography variant="h6">
              📥 Download Reports
            </Typography>
            <Chip
              label={`${Object.values(generatedReports.reports).filter(r => r.status === 'success').length} of ${Object.keys(generatedReports.reports).length} completed`}
              color="primary"
              variant="outlined"
            />
          </Box>
          
          <Alert severity="info" sx={{ mb: 2 }}>
            Click the download button for each report you need. Reports remain available until you refresh the page.
          </Alert>

          <Alert severity="info" sx={{ mb: 2 }}>
            {getDateRangeInfo()}
          </Alert>

          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Report Type</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Records</TableCell>
                  <TableCell>Date Range</TableCell>
                  <TableCell>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {Object.entries(generatedReports.reports).map(([reportType, report]) => (
                  <TableRow key={reportType} hover>
                    <TableCell>
                      <Typography variant="body2" fontWeight="medium">
                        {reportType}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Chip
                        icon={report.status === 'success' ? <CheckCircleIcon /> : <ErrorIcon />}
                        label={report.status === 'success' ? 'Success' : 'Failed'}
                        color={report.status === 'success' ? 'success' : 'error'}
                        size="small"
                      />
                    </TableCell>
                    <TableCell>
                      {report.record_count !== undefined ? report.record_count : '-'}
                    </TableCell>
                    <TableCell>
                      {report.date_range || 'All dates'}
                    </TableCell>
                    <TableCell>
                      {report.status === 'success' && report.csv_data ? (
                        <Button
                          size="small"
                          startIcon={<DownloadIcon />}
                          onClick={() => handleDownloadReport(reportType, report.csv_data!)}
                          variant="contained"
                          color="primary"
                        >
                          Download
                        </Button>
                      ) : (
                        <Typography variant="body2" color="text.secondary">
                          {report.message || 'No data available'}
                        </Typography>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}

      {/* No Reports Generated State */}
      {!generatedReports && (
        <Paper sx={{ p: 3, textAlign: 'center' }}>
          <Typography variant="h6" color="text.secondary" sx={{ mb: 1 }}>
            📈 Report Generation Status
          </Typography>
          <Typography color="text.secondary" sx={{ py: 4 }}>
            No reports generated yet. Select report types and click "Generate Reports" to create new reports.
          </Typography>
        </Paper>
      )}
    </Box>
  );
}