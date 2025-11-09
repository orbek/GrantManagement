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
  Chip,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  FormControl,
  FormLabel,
  FormGroup,
  FormControlLabel,
  Checkbox,
} from '@mui/material';
import { DataGrid, GridColDef } from '@mui/x-data-grid';
import { useQuery } from '@tanstack/react-query';
import { adminApi } from '@/services/api/adminApi';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import DownloadIcon from '@mui/icons-material/Download';

interface BSRequirementsResult {
  EMPLID: string;
  'Student Name': string;
  'Academic Plan Description': string;
  GPA: number;
  'Requirements Status': string;
  'AA Grad': string;
  'AS Grad': string;
  "Bachelor's Grad": string;
  Ethnicity: string;
  Gender: string;
  'Home Campus': string;
  FTIC: string;
}

interface BSRequirementsSummary {
  total_students: number;
  requirements_met: number;
  success_rate: number;
}

interface BSRequirementsResponse {
  status: string;
  data: BSRequirementsResult[];
  summary: BSRequirementsSummary;
  requirements_used: any;
  message?: string;
}

export function BSRequirementsReport() {
  const [studentIds, setStudentIds] = useState<string>('');
  const [singleStudentId, setSingleStudentId] = useState<string>('');
  const [shouldCheck, setShouldCheck] = useState(false);
  const [customRequirements, setCustomRequirements] = useState(false);
  const [requiredCourses, setRequiredCourses] = useState<string>(
    'BSC2010\nBSC2010L\nBSC2011\nBSC2011L\nCHM1045\nCHM1045L\nCHM1046\nCHM1046L\nCHM2210\nCHM2210L\nCHM2211\nCHM2211L\nMAC1105\nMAC2311'
  );
  const [validGrades, setValidGrades] = useState<string[]>(['A', 'B', 'C']);

  // Process student IDs
  const getStudentIdList = (): string[] => {
    const ids: string[] = [];

    if (singleStudentId.trim()) {
      ids.push(singleStudentId.trim());
    }

    if (studentIds.trim()) {
      const lines = studentIds.split('\n');
      lines.forEach(line => {
        const lineIds = line.split(',').map(id => id.trim()).filter(id => id);
        ids.push(...lineIds);
      });
    }

    // Remove duplicates
    return Array.from(new Set(ids));
  };

  const studentIdList = getStudentIdList();

  // Query for BS requirements check
  const { data: resultsData, isLoading, error } = useQuery<BSRequirementsResponse>({
    queryKey: ['bsRequirements', studentIdList, customRequirements ? requiredCourses : null],
    queryFn: async () => {
      const requirements = customRequirements ? {
        required_all: requiredCourses.split('\n').map(c => c.trim()).filter(c => c),
        valid_grades: validGrades,
        either_group_1: [['MAC1114', 'MAC1140'], ['MAC1147']],
        either_group_2: [['MAC2312'], ['STA2023']],
      } : undefined;

      return adminApi.checkBSRequirements(studentIdList, requirements);
    },
    enabled: shouldCheck && studentIdList.length > 0,
  });

  const results = resultsData?.data || [];
  const summary = resultsData?.summary;

  const handleCheck = () => {
    if (studentIdList.length > 0) {
      setShouldCheck(true);
    }
  };

  const handleReset = () => {
    setShouldCheck(false);
    setStudentIds('');
    setSingleStudentId('');
  };

  const columns: GridColDef[] = [
    { field: 'EMPLID', headerName: 'Student ID', width: 130 },
    { field: 'Student Name', headerName: 'Name', width: 200 },
    { field: 'Academic Plan Description', headerName: 'Academic Plan', width: 250 },
    {
      field: 'GPA',
      headerName: 'GPA',
      width: 100,
      valueGetter: (value: any) => {
        const gpa = parseFloat(value);
        return isNaN(gpa) ? 'N/A' : gpa.toFixed(2);
      },
    },
    {
      field: 'Requirements Status',
      headerName: 'Requirements',
      width: 150,
      renderCell: (params) => {
        const status = params.value?.toString().toLowerCase() || '';
        const isMet = status.includes('met') || status.includes('yes') || status.includes('complete');
        return (
          <Chip
            label={params.value || 'N/A'}
            size="small"
            color={isMet ? 'success' : 'warning'}
            sx={{ fontWeight: 600 }}
          />
        );
      },
    },
    { field: 'AA Grad', headerName: 'AA Grad', width: 100 },
    { field: 'AS Grad', headerName: 'AS Grad', width: 100 },
    { field: "Bachelor's Grad", headerName: "Bachelor's Grad", width: 130 },
    { field: 'Ethnicity', headerName: 'Ethnicity', width: 150 },
    { field: 'Gender', headerName: 'Gender', width: 100 },
    { field: 'Home Campus', headerName: 'Campus', width: 130 },
    { field: 'FTIC', headerName: 'FTIC', width: 80 },
  ];

  const handleDownloadCSV = () => {
    if (results.length === 0) return;

    const headers = columns.map(col => col.headerName).join(',');
    const rows = results.map((record: any) =>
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
    a.download = `bs_requirements_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  };

  const handleToggleGrade = (grade: string) => {
    setValidGrades(prev =>
      prev.includes(grade) ? prev.filter(g => g !== grade) : [...prev, grade]
    );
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
        🎓 Bachelor&apos;s Degree Requirements Check
      </Typography>

      <Typography variant="body1" sx={{ mb: 3, color: 'text.secondary' }}>
        Verify student progress toward BS degree requirements with comprehensive student information
      </Typography>

      {/* Input Section */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" sx={{ mb: 2 }}>📝 Student Information Input</Typography>

        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 6 }}>
            <TextField
              fullWidth
              label="👤 Single Student ID"
              placeholder="1234567890"
              value={singleStudentId}
              onChange={(e) => setSingleStudentId(e.target.value)}
              disabled={isLoading}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <Alert severity="info" sx={{ height: '100%', display: 'flex', alignItems: 'center' }}>
              Enter one or multiple student IDs below
            </Alert>
          </Grid>
        </Grid>

        <Box sx={{ mt: 2 }}>
          <TextField
            fullWidth
            multiline
            rows={4}
            label="✏️ Enter Multiple IDs (one per line or comma-separated)"
            placeholder="1234567890&#10;2345678901&#10;3456789012"
            value={studentIds}
            onChange={(e) => setStudentIds(e.target.value)}
            disabled={isLoading}
          />
        </Box>

        {studentIdList.length > 0 && (
          <Alert severity="info" sx={{ mt: 2 }}>
            📊 Found {studentIdList.length} unique student ID(s) to check
            {studentIdList.length <= 10 && (
              <Box sx={{ mt: 1, fontWeight: 600 }}>
                Student IDs: {studentIdList.join(', ')}
              </Box>
            )}
          </Alert>
        )}

        {/* Custom Requirements */}
        <Accordion sx={{ mt: 2 }}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Typography>⚙️ Advanced Requirements Configuration</Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Typography variant="subtitle2" sx={{ mb: 2 }}>
              📚 Customize Requirements (Optional)
            </Typography>

            <FormControlLabel
              control={
                <Checkbox
                  checked={customRequirements}
                  onChange={(e) => setCustomRequirements(e.target.checked)}
                />
              }
              label="Use custom requirements"
            />

            {customRequirements && (
              <Grid container spacing={2} sx={{ mt: 1 }}>
                <Grid size={{ xs: 12, md: 6 }}>
                  <TextField
                    fullWidth
                    multiline
                    rows={10}
                    label="Required Courses (one per line)"
                    value={requiredCourses}
                    onChange={(e) => setRequiredCourses(e.target.value)}
                  />
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                  <FormControl component="fieldset">
                    <FormLabel component="legend">Valid Grades</FormLabel>
                    <FormGroup>
                      {['A', 'B', 'C', 'D'].map(grade => (
                        <FormControlLabel
                          key={grade}
                          control={
                            <Checkbox
                              checked={validGrades.includes(grade)}
                              onChange={() => handleToggleGrade(grade)}
                            />
                          }
                          label={grade}
                        />
                      ))}
                    </FormGroup>
                  </FormControl>
                </Grid>
              </Grid>
            )}
          </AccordionDetails>
        </Accordion>

        {/* Action Buttons */}
        <Box sx={{ mt: 3, display: 'flex', gap: 2 }}>
          <Button
            variant="contained"
            color="primary"
            onClick={handleCheck}
            disabled={studentIdList.length === 0 || isLoading}
            startIcon={isLoading ? <CircularProgress size={20} /> : null}
          >
            🔍 Check Requirements
          </Button>
          <Button variant="outlined" onClick={handleReset} disabled={isLoading}>
            Clear
          </Button>
        </Box>
      </Paper>

      {/* Results Section */}
      {isLoading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
          <CircularProgress />
        </Box>
      )}

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          Error checking requirements: {error instanceof Error ? error.message : 'Unknown error'}
        </Alert>
      )}

      {results.length > 0 && summary && (
        <>
          {/* Summary Statistics */}
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" sx={{ mb: 2 }}>📈 Summary Statistics</Typography>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <Card>
                  <CardContent>
                    <Typography color="text.secondary" gutterBottom>
                      👥 Students Checked
                    </Typography>
                    <Typography variant="h4">{summary.total_students}</Typography>
                  </CardContent>
                </Card>
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <Card>
                  <CardContent>
                    <Typography color="text.secondary" gutterBottom>
                      ✅ Requirements Met
                    </Typography>
                    <Typography variant="h4" color="success.main">
                      {summary.requirements_met}
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <Card>
                  <CardContent>
                    <Typography color="text.secondary" gutterBottom>
                      📊 Average GPA
                    </Typography>
                    <Typography variant="h4">
                      {(results.reduce((sum, r) => sum + (parseFloat(r.GPA as any) || 0), 0) / results.length).toFixed(2)}
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <Card>
                  <CardContent>
                    <Typography color="text.secondary" gutterBottom>
                      📈 Success Rate
                    </Typography>
                    <Typography variant="h4" color="primary">
                      {summary.success_rate}%
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>
            </Grid>
          </Paper>

          {/* Detailed Results Table */}
          <Paper sx={{ p: 3 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Typography variant="h6">📋 Detailed Results</Typography>
              <Button
                variant="outlined"
                startIcon={<DownloadIcon />}
                onClick={handleDownloadCSV}
              >
                Download CSV
              </Button>
            </Box>

            <DataGrid
              rows={results.map((row, idx) => ({ id: idx, ...row }))}
              columns={columns}
              initialState={{
                pagination: { paginationModel: { pageSize: 10 } },
              }}
              pageSizeOptions={[10, 25, 50, 100]}
              autoHeight
              disableRowSelectionOnClick
              sx={{
                '& .MuiDataGrid-cell': {
                  borderBottom: '1px solid #f0f0f0',
                },
                '& .MuiDataGrid-columnHeaders': {
                  backgroundColor: '#f5f5f5',
                  fontWeight: 700,
                },
              }}
            />
          </Paper>
        </>
      )}
    </Box>
  );
}
