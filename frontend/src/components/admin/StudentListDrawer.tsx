'use client';

import { useState } from 'react';
import {
  Drawer,
  Box,
  Typography,
  IconButton,
  CircularProgress,
  Alert,
  Button,
  Chip,
} from '@mui/material';
import {
  Close as CloseIcon,
  Download as DownloadIcon,
} from '@mui/icons-material';
import { DataGrid, GridColDef, GridRenderCellParams } from '@mui/x-data-grid';
import { useQuery } from '@tanstack/react-query';
import { grantApi } from '@/services/api/grantApi';
import type { MetricDrillDownFilters, StudentDrillDownRecord, CampaignDrillDownRecord } from '@/types/grant';

interface StudentListDrawerProps {
  open: boolean;
  onClose: () => void;
  metricName: string;
  metricDisplayName: string;
  grantYear: number | 'current';
  startDate?: string;
  endDate?: string;
}

export function StudentListDrawer({
  open,
  onClose,
  metricName,
  metricDisplayName,
  grantYear,
  startDate,
  endDate,
}: StudentListDrawerProps) {
  // Fetch drill-down data
  const { data: drillDownData, isLoading, error } = useQuery({
    queryKey: ['metricDrillDown', metricName, grantYear, startDate, endDate],
    queryFn: () => {
      const filters: MetricDrillDownFilters = {
        metric_name: metricName,
        grant_year: grantYear,
      };
      if (startDate && endDate) {
        filters.start_date = startDate;
        filters.end_date = endDate;
      }
      return grantApi.getMetricDrillDown(filters);
    },
    enabled: open,
  });

  // Export to CSV
  const handleExport = () => {
    if (!drillDownData || drillDownData.status === 'error') return;

    let csvContent = '';
    let headers: string[] = [];
    let rows: string[][] = [];

    if (drillDownData.students) {
      // Student data export
      headers = ['Student ID', 'First Name', 'Last Name', 'Email', 'Participation Date', 'Term', 'Program', 'Activity'];

      // Add metric-specific headers
      const firstStudent = drillDownData.students[0];
      if (firstStudent) {
        if ('session_count' in firstStudent) {
          headers.push('First Session', 'Session Count');
        } else if ('visit_count' in firstStudent) {
          headers.push('Visit Count', 'First Visit', 'Last Visit');
        } else if ('participation_year' in firstStudent) {
          headers.push('Participation Year');
        }
      }

      rows = drillDownData.students.map((student) => {
        const baseRow = [
          student.student_id || '',
          student.first_name || '',
          student.last_name || '',
          student.email || '',
          student.participation_date || '',
          student.term || '',
          student.program || '',
          student.activity || '',
        ];

        // Add metric-specific data
        if ('session_count' in student) {
          baseRow.push(student.first_session || '', String(student.session_count || ''));
        } else if ('visit_count' in student) {
          baseRow.push(
            String(student.visit_count || ''),
            student.first_visit || '',
            student.last_visit || ''
          );
        } else if ('participation_year' in student) {
          baseRow.push(String(student.participation_year || ''));
        }

        return baseRow;
      });
    } else if (drillDownData.campaigns) {
      // Campaign data export
      headers = ['Campaign Date', 'Description', 'Students Reached', 'Method', 'Notes'];
      rows = drillDownData.campaigns.map((campaign) => [
        campaign.campaign_date || '',
        campaign.description || '',
        String(campaign.students_reached || ''),
        campaign.method || '',
        campaign.notes || '',
      ]);
    }

    csvContent = [headers.join(','), ...rows.map(row => row.map(cell => `"${cell}"`).join(','))].join('\n');

    // Download file
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `${metricName}_${grantYear}_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Define DataGrid columns based on metric type
  const getColumns = (): GridColDef[] => {
    if (!drillDownData || drillDownData.status === 'error') return [];

    if (drillDownData.campaigns) {
      // Columns for awareness campaigns
      return [
        {
          field: 'campaign_date',
          headerName: 'Campaign Date',
          width: 130,
          valueFormatter: (value) => new Date(value).toLocaleDateString(),
        },
        { field: 'description', headerName: 'Description', width: 350, flex: 1 },
        {
          field: 'students_reached',
          headerName: 'Students Reached',
          width: 150,
          type: 'number',
        },
        { field: 'method', headerName: 'Method', width: 150 },
        { field: 'notes', headerName: 'Notes', width: 200 },
      ];
    }

    // Base columns for student data
    const baseColumns: GridColDef[] = [
      { field: 'student_id', headerName: 'Student ID', width: 120 },
      { field: 'first_name', headerName: 'First Name', width: 130 },
      { field: 'last_name', headerName: 'Last Name', width: 130 },
      { field: 'email', headerName: 'Email', width: 200 },
    ];

    // Add metric-specific columns
    const firstStudent = drillDownData.students?.[0];
    if (firstStudent) {
      if ('session_count' in firstStudent) {
        // Tutoring services
        baseColumns.push(
          {
            field: 'first_session',
            headerName: 'First Session',
            width: 130,
            valueFormatter: (value) => value ? new Date(value).toLocaleDateString() : '',
          },
          {
            field: 'session_count',
            headerName: 'Sessions',
            width: 100,
            type: 'number',
          }
        );
      } else if ('visit_count' in firstStudent) {
        // REEFS attendance
        baseColumns.push(
          {
            field: 'visit_count',
            headerName: 'Visits',
            width: 100,
            type: 'number',
          },
          {
            field: 'first_visit',
            headerName: 'First Visit',
            width: 130,
            valueFormatter: (value) => value ? new Date(value).toLocaleDateString() : '',
          },
          {
            field: 'last_visit',
            headerName: 'Last Visit',
            width: 130,
            valueFormatter: (value) => value ? new Date(value).toLocaleDateString() : '',
          }
        );
      } else if ('participation_year' in firstStudent) {
        // Summer Bridge
        baseColumns.push(
          {
            field: 'participation_year',
            headerName: 'Year',
            width: 100,
            type: 'number',
          },
          { field: 'activity', headerName: 'Activity', width: 200 }
        );
      } else {
        // Default columns
        baseColumns.push(
          {
            field: 'participation_date',
            headerName: 'Participation Date',
            width: 150,
            valueFormatter: (value) => value ? new Date(value).toLocaleDateString() : '',
          },
          { field: 'term', headerName: 'Term', width: 120 },
          { field: 'activity', headerName: 'Activity', width: 200 }
        );
      }

      baseColumns.push({ field: 'program', headerName: 'Program', width: 200 });
    }

    return baseColumns;
  };

  const columns = getColumns();
  const rows = drillDownData?.campaigns || drillDownData?.students || [];

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      sx={{
        '& .MuiDrawer-paper': {
          width: { xs: '100%', sm: '90%', md: '80%', lg: '70%' },
          maxWidth: 1200,
        },
      }}
    >
      <Box sx={{ p: 3, height: '100%', display: 'flex', flexDirection: 'column' }}>
        {/* Header */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
          <Box>
            <Typography variant="h5" sx={{ fontWeight: 600 }}>
              {metricDisplayName}
            </Typography>
            {drillDownData?.date_range && (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                {new Date(drillDownData.date_range.start).toLocaleDateString()} -{' '}
                {new Date(drillDownData.date_range.end).toLocaleDateString()}
              </Typography>
            )}
          </Box>
          <IconButton onClick={onClose} edge="end">
            <CloseIcon />
          </IconButton>
        </Box>

        {/* Summary */}
        {drillDownData && drillDownData.status === 'success' && (
          <Box sx={{ mb: 2, display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
            {drillDownData.total_count !== undefined && (
              <Chip
                label={`Total Students: ${drillDownData.total_count}`}
                color="primary"
                variant="outlined"
              />
            )}
            {drillDownData.total_campaigns !== undefined && (
              <Chip
                label={`Total Campaigns: ${drillDownData.total_campaigns}`}
                color="primary"
                variant="outlined"
              />
            )}
            {drillDownData.total_students_reached !== undefined && (
              <Chip
                label={`Total Reached: ${drillDownData.total_students_reached}`}
                color="secondary"
                variant="outlined"
              />
            )}
            <Button
              variant="outlined"
              startIcon={<DownloadIcon />}
              onClick={handleExport}
              size="small"
            >
              Export CSV
            </Button>
          </Box>
        )}

        {/* Error State */}
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            Failed to load student data. Please try again later.
          </Alert>
        )}

        {/* Loading State */}
        {isLoading && (
          <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', flex: 1 }}>
            <CircularProgress />
          </Box>
        )}

        {/* Data Grid */}
        {!isLoading && drillDownData && drillDownData.status === 'success' && (
          <Box sx={{ flex: 1, minHeight: 0 }}>
            <DataGrid
              rows={rows}
              columns={columns}
              getRowId={(row) =>
                'student_id' in row
                  ? row.student_id + Math.random()
                  : 'campaign_date' in row
                  ? row.campaign_date + row.description
                  : Math.random()
              }
              pageSizeOptions={[25, 50, 100]}
              initialState={{
                pagination: { paginationModel: { pageSize: 25 } },
              }}
              sx={{
                '& .MuiDataGrid-cell:focus': { outline: 'none' },
                '& .MuiDataGrid-row:hover': { backgroundColor: 'action.hover' },
              }}
            />
          </Box>
        )}

        {/* Empty State */}
        {!isLoading && drillDownData && drillDownData.status === 'success' && rows.length === 0 && (
          <Alert severity="info">
            No data available for this metric in the selected date range.
          </Alert>
        )}
      </Box>
    </Drawer>
  );
}
