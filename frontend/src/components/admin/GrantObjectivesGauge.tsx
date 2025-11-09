'use client';

import { useState } from 'react';
import {
  Box,
  Typography,
  Paper,
  CircularProgress,
  LinearProgress,
  Chip,
  Card,
  CardContent,
  Alert,
  Tooltip,
  Collapse,
  IconButton,
  Table,
  TableBody,
  TableRow,
  TableCell,
  ToggleButtonGroup,
  ToggleButton,
  Stack,
  TextField,
  MenuItem,
  Button,
  Popover,
} from '@mui/material';
import {
  CheckCircle as CheckIcon,
  Warning as WarningIcon,
  TrendingUp as TrendingUpIcon,
  ExpandMore as ExpandMoreIcon,
  DateRange as DateRangeIcon,
} from '@mui/icons-material';
import { useQuery } from '@tanstack/react-query';
import { grantApi } from '@/services/api/grantApi';
import { StudentListDrawer } from './StudentListDrawer';

export function GrantObjectivesGauge() {
  const [expandedObjective, setExpandedObjective] = useState<number | null>(null);
  const [selectedGrantYear, setSelectedGrantYear] = useState<number | 'current'>('current');
  const [drillDownOpen, setDrillDownOpen] = useState(false);
  const [selectedMetric, setSelectedMetric] = useState<{ name: string; displayName: string } | null>(null);
  const [dateRangeAnchorEl, setDateRangeAnchorEl] = useState<HTMLButtonElement | null>(null);
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');

  // Fetch grant year metrics
  const { data: metricsResponse, isLoading, error } = useQuery({
    queryKey: ['grantMetrics', selectedGrantYear],
    queryFn: () => grantApi.getGrantMetrics(selectedGrantYear === 'current' ? undefined : selectedGrantYear),
    staleTime: 4 * 60 * 60 * 1000, // Consider data fresh for 4 hours
    gcTime: 24 * 60 * 60 * 1000, // Keep in cache for 24 hours
    refetchOnMount: false, // Don't refetch on component mount if data is fresh
    refetchOnWindowFocus: false, // Don't refetch when user returns to window
  });

  const metrics = metricsResponse?.overall_progress;
  const grantYear = metricsResponse?.grant_year;
  const period = metricsResponse?.period;

  if (error) {
    return (
      <Paper sx={{ p: 3, mb: 3 }}>
        <Alert severity="error">
          Failed to load grant objectives metrics. Please try again later.
        </Alert>
      </Paper>
    );
  }

  if (isLoading || !metrics) {
    return (
      <Paper sx={{ p: 3, mb: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <CircularProgress size={24} />
          <Typography>Loading grant objectives...</Typography>
        </Box>
      </Paper>
    );
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'excellent':
        return 'success';
      case 'good':
        return 'info';
      case 'needs_attention':
        return 'warning';
      default:
        return 'default';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'excellent':
        return <CheckIcon sx={{ fontSize: 40, color: 'success.main' }} />;
      case 'good':
        return <TrendingUpIcon sx={{ fontSize: 40, color: 'info.main' }} />;
      case 'needs_attention':
        return <WarningIcon sx={{ fontSize: 40, color: 'warning.main' }} />;
      default:
        return null;
    }
  };

  const getStatusMessage = (status: string, percentage: number) => {
    if (status === 'excellent') {
      return `Outstanding progress! ${percentage}% of grant objectives are on track.`;
    } else if (status === 'good') {
      return `Good progress! ${percentage}% of grant objectives are on track.`;
    } else {
      return `Attention needed. Only ${percentage}% of grant objectives are on track.`;
    }
  };

  const grantYears = [
    { value: 'current' as const, label: 'Current Year' },
    { value: 1, label: 'Year 1', period: '2021-10-01 to 2022-09-30' },
    { value: 2, label: 'Year 2', period: '2022-10-01 to 2023-09-30' },
    { value: 3, label: 'Year 3', period: '2023-10-01 to 2024-09-30' },
    { value: 4, label: 'Year 4', period: '2024-10-01 to 2025-09-30' },
    { value: 5, label: 'Year 5', period: '2025-10-01 to 2026-09-30' },
  ];

  const handleMetricClick = (metricKey: string, displayName: string) => {
    setSelectedMetric({ name: metricKey, displayName });
    setDrillDownOpen(true);
  };

  return (
    <Paper
      sx={{
        p: 3,
        mb: 3,
        background: 'linear-gradient(135deg, #1e3a5f 0%, #2c5082 100%)',
        color: 'white',
      }}
    >
      {/* Grant Year Selector and Custom Date Range */}
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 2, mb: 3, flexWrap: 'wrap' }}>
        <ToggleButtonGroup
          value={selectedGrantYear}
          exclusive
          onChange={(_, newValue) => {
            if (newValue !== null) {
              setSelectedGrantYear(newValue);
              setExpandedObjective(null); // Reset expanded state when switching years
              setCustomStartDate(''); // Clear custom dates when switching years
              setCustomEndDate('');
            }
          }}
          sx={{
            '& .MuiToggleButton-root': {
              color: 'rgba(255,255,255,0.7)',
              borderColor: 'rgba(255,255,255,0.3)',
              '&.Mui-selected': {
                backgroundColor: 'rgba(255,255,255,0.2)',
                color: 'white',
                fontWeight: 600,
                '&:hover': {
                  backgroundColor: 'rgba(255,255,255,0.3)',
                },
              },
              '&:hover': {
                backgroundColor: 'rgba(255,255,255,0.1)',
              },
            },
          }}
        >
          {grantYears.map((year) => (
            <ToggleButton key={year.value} value={year.value}>
              <Tooltip title={year.period || 'Current active grant year'} arrow>
                <span>{year.label}</span>
              </Tooltip>
            </ToggleButton>
          ))}
        </ToggleButtonGroup>

        <Tooltip title="Select custom date range" arrow>
          <Button
            variant="outlined"
            startIcon={<DateRangeIcon />}
            onClick={(e) => setDateRangeAnchorEl(e.currentTarget)}
            sx={{
              color: 'white',
              borderColor: 'rgba(255,255,255,0.3)',
              '&:hover': {
                borderColor: 'rgba(255,255,255,0.5)',
                backgroundColor: 'rgba(255,255,255,0.1)',
              },
            }}
          >
            Custom Range
          </Button>
        </Tooltip>
      </Box>

      {/* Custom Date Range Popover */}
      <Popover
        open={Boolean(dateRangeAnchorEl)}
        anchorEl={dateRangeAnchorEl}
        onClose={() => setDateRangeAnchorEl(null)}
        anchorOrigin={{
          vertical: 'bottom',
          horizontal: 'center',
        }}
        transformOrigin={{
          vertical: 'top',
          horizontal: 'center',
        }}
      >
        <Box sx={{ p: 3, minWidth: 300 }}>
          <Typography variant="h6" sx={{ mb: 2 }}>
            Custom Date Range
          </Typography>
          <Stack spacing={2}>
            <TextField
              label="Start Date"
              type="date"
              value={customStartDate}
              onChange={(e) => setCustomStartDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
              fullWidth
            />
            <TextField
              label="End Date"
              type="date"
              value={customEndDate}
              onChange={(e) => setCustomEndDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
              fullWidth
            />
            <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
              <Button
                onClick={() => {
                  setCustomStartDate('');
                  setCustomEndDate('');
                  setDateRangeAnchorEl(null);
                }}
              >
                Cancel
              </Button>
              <Button
                variant="contained"
                onClick={() => {
                  if (customStartDate && customEndDate) {
                    setDateRangeAnchorEl(null);
                    // The custom dates will be used when opening drill-down
                  }
                }}
                disabled={!customStartDate || !customEndDate}
              >
                Apply
              </Button>
            </Box>
          </Stack>
        </Box>
      </Popover>

      <Box sx={{ display: "flex", gap: 3, alignItems: "center", flexWrap: "wrap" }}>
        {/* Left: Status Icon and Title */}
        <Box sx={{ flex: { xs: "1 1 100%", md: "1 1 30%" }, minWidth: 200 }}>
          <Box sx={{ textAlign: 'center' }}>
            {getStatusIcon(metrics.status)}
            <Typography variant="h5" sx={{ mt: 2, fontWeight: 700 }}>
              Grant Objectives
            </Typography>
            <Chip
              label={`Year ${grantYear} (${period?.start} to ${period?.end})`}
              size="small"
              sx={{
                mt: 1,
                backgroundColor: 'rgba(255,255,255,0.2)',
                color: 'white',
              }}
            />
          </Box>
        </Box>

        {/* Center: Progress Circle */}
        <Box sx={{ flex: { xs: "1 1 100%", md: "1 1 30%" }, minWidth: 200 }}>
          <Box sx={{ position: 'relative', display: 'inline-flex', width: '100%', justifyContent: 'center' }}>
            <Box sx={{ position: 'relative' }}>
              <CircularProgress
                variant="determinate"
                value={100}
                size={180}
                thickness={4}
                sx={{
                  color: 'rgba(255,255,255,0.2)',
                  position: 'absolute',
                }}
              />
              <CircularProgress
                variant="determinate"
                value={metrics.overall_percentage}
                size={180}
                thickness={4}
                sx={{
                  color: 'white',
                  position: 'relative',
                }}
              />
              <Box
                sx={{
                  top: 0,
                  left: 0,
                  bottom: 0,
                  right: 0,
                  position: 'absolute',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexDirection: 'column',
                }}
              >
                <Typography variant="h3" component="div" sx={{ fontWeight: 700 }}>
                  {Math.round(metrics.overall_percentage)}%
                </Typography>
                <Typography variant="caption">Complete</Typography>
              </Box>
            </Box>
          </Box>
        </Box>

        {/* Right: Metrics Details */}
        <Box sx={{ flex: { xs: "1 1 100%", md: "1 1 30%" }, minWidth: 200 }}>
          <Box>
            <Typography variant="body1" sx={{ mb: 2, opacity: 0.9 }}>
              {getStatusMessage(metrics.status, Math.round(metrics.overall_percentage))}
            </Typography>
            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
              <Tooltip title="Number of metrics meeting or exceeding targets">
                <Chip
                  label={`${metrics.metrics_on_track} On Track`}
                  sx={{
                    backgroundColor: 'rgba(255,255,255,0.3)',
                    color: 'white',
                    fontWeight: 600,
                  }}
                />
              </Tooltip>
              <Tooltip title="Total number of tracked metrics across all 5 objectives">
                <Chip
                  label={`${metrics.total_metrics} Total Metrics`}
                  sx={{
                    backgroundColor: 'rgba(255,255,255,0.2)',
                    color: 'white',
                  }}
                />
              </Tooltip>
              <Chip
                label={metrics.status.toUpperCase().replace('_', ' ')}
                color={getStatusColor(metrics.status)}
                sx={{ fontWeight: 600 }}
              />
            </Box>
          </Box>
        </Box>
      </Box>

      {/* Objectives Breakdown */}
      <Box sx={{ mt: 3, pt: 3, borderTop: '1px solid rgba(255,255,255,0.2)' }}>
        <Typography variant="h6" sx={{ mb: 2 }}>
          5 Grant Objectives
        </Typography>
        <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
          {metricsResponse?.objectives?.map((objective, index) => {
            // Count metrics that are on track for this objective
            const objectiveMetrics = Object.entries(objective.metrics || {}).filter(
              ([key, metric]: [string, any]) => metric.percentage !== undefined
            );
            const onTrackMetrics = objectiveMetrics.filter(
              ([key, metric]: [string, any]) => metric.percentage >= 100 || metric.status === 'exceeded' || metric.status === 'on_track'
            );
            const objectivePercentage = objectiveMetrics.length > 0
              ? Math.round((onTrackMetrics.length / objectiveMetrics.length) * 100)
              : 0;
            const isExpanded = expandedObjective === index;

            return (
              <Box key={index} sx={{ flex: { xs: "1 1 100%", sm: "1 1 45%", md: "1 1 18%" }, minWidth: 180 }}>
                <Card
                  sx={{
                    backgroundColor: 'rgba(255,255,255,0.15)',
                    color: 'white',
                    backdropFilter: 'blur(10px)',
                    cursor: 'pointer',
                    transition: 'all 0.3s ease',
                    '&:hover': {
                      backgroundColor: 'rgba(255,255,255,0.25)',
                      transform: 'translateY(-2px)',
                    },
                  }}
                  onClick={() => setExpandedObjective(isExpanded ? null : index)}
                >
                  <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <Box sx={{ flex: 1 }}>
                        <Typography variant="caption" sx={{ opacity: 0.8, display: 'block', mb: 0.5 }}>
                          Objective {index + 1}
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 600, mb: 1, fontSize: '0.85rem' }}>
                          {objective.objective}
                        </Typography>
                      </Box>
                      <IconButton
                        size="small"
                        sx={{
                          color: 'white',
                          transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
                          transition: 'transform 0.3s',
                          ml: 0.5,
                        }}
                      >
                        <ExpandMoreIcon fontSize="small" />
                      </IconButton>
                    </Box>
                    <LinearProgress
                      variant="determinate"
                      value={objectivePercentage}
                      sx={{
                        height: 6,
                        borderRadius: 3,
                        backgroundColor: 'rgba(255,255,255,0.2)',
                        '& .MuiLinearProgress-bar': {
                          backgroundColor: objectivePercentage >= 80 ? '#4caf50' : objectivePercentage >= 60 ? '#2196f3' : '#ff9800',
                        },
                      }}
                    />
                    <Typography variant="caption" sx={{ display: 'block', mt: 0.5, opacity: 0.9 }}>
                      {onTrackMetrics.length}/{objectiveMetrics.length} metrics on track
                    </Typography>

                    {/* Expanded Metrics Details */}
                    <Collapse in={isExpanded} timeout="auto" unmountOnExit>
                      <Box sx={{ mt: 2, pt: 2, borderTop: '1px solid rgba(255,255,255,0.2)' }}>
                        <Typography variant="caption" sx={{ display: 'block', mb: 1, fontWeight: 600, opacity: 0.9 }}>
                          Individual Metrics:
                        </Typography>
                        <Table size="small" sx={{ '& td, & th': { border: 0, color: 'white', fontSize: '0.7rem' } }}>
                          <TableBody>
                            {objectiveMetrics.map(([metricKey, metric]: [string, any]) => {
                              // Custom formatting for specific metric names
                              const formatMetricName = (key: string) => {
                                const customNames: Record<string, string> = {
                                  'coi_awareness': 'COI Awareness',
                                  'stem_activities': 'STEM Activities',
                                  'shark_pals': 'Shark PALS',
                                  'stem_center_satisfaction': 'STEM Center Satisfaction',
                                  'reefs_attendance': 'REEFS Attendance',
                                };

                                if (customNames[key]) {
                                  return customNames[key];
                                }

                                // Default: convert snake_case to Title Case
                                return key.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase());
                              };

                              const displayName = formatMetricName(metricKey);

                              return (
                              <TableRow
                                key={metricKey}
                                onClick={() => handleMetricClick(metricKey, displayName)}
                                sx={{
                                  cursor: 'pointer',
                                  '&:hover': {
                                    backgroundColor: 'rgba(255, 255, 255, 0.1)',
                                  },
                                  transition: 'background-color 0.2s',
                                }}
                              >
                                <TableCell sx={{ py: 0.5, px: 0, opacity: 0.8 }}>
                                  {displayName}
                                </TableCell>
                                <TableCell align="right" sx={{ py: 0.5, px: 0 }}>
                                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 0.5 }}>
                                    <Typography variant="caption" sx={{ fontWeight: 600 }}>
                                      {metric.actual}/{metric.target}
                                    </Typography>
                                    <Chip
                                      label={`${Math.round(metric.percentage)}%`}
                                      size="small"
                                      sx={{
                                        height: 16,
                                        fontSize: '0.65rem',
                                        backgroundColor: metric.status === 'exceeded' || metric.status === 'on_track' ? '#4caf50' : '#ff9800',
                                        color: 'white',
                                      }}
                                    />
                                  </Box>
                                </TableCell>
                              </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </Box>
                    </Collapse>
                  </CardContent>
                </Card>
              </Box>
            );
          })}
        </Box>
      </Box>

      {/* Student List Drawer */}
      {selectedMetric && (
        <StudentListDrawer
          open={drillDownOpen}
          onClose={() => {
            setDrillDownOpen(false);
            setSelectedMetric(null);
          }}
          metricName={selectedMetric.name}
          metricDisplayName={selectedMetric.displayName}
          grantYear={selectedGrantYear}
          startDate={customStartDate || undefined}
          endDate={customEndDate || undefined}
        />
      )}
    </Paper>
  );
}
