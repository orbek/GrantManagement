'use client';

import { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Paper,
  Button,
  Grid,
  TextField,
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
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Switch,
  FormControlLabel,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
} from '@mui/material';
import {
  Refresh as RefreshIcon,
  Settings as SettingsIcon,
  Email as EmailIcon,
} from '@mui/icons-material';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminApi } from '@/services/api/adminApi';

interface WeeklyReportConfig {
  ConfigID: string;
  ConfigName: string;
  PeriodType: 'weekly' | 'monthly' | 'custom';
  Recipients: string;
  ScheduleEnabled: boolean;
  CronExpression?: string;
  TimezoneOffset?: number;
  CreatedBy: string;
  CreatedAt: string;
  ModifiedBy?: string;
  ModifiedAt?: string;
  IncludeAIInsights: boolean;
  EmailFormat?: string;
  CustomStartDate?: string;
  CustomEndDate?: string;
  LastRun?: string;
  NextRun?: string;
}

export function WeeklyReports() {
  const [configDialogOpen, setConfigDialogOpen] = useState(false);
  const [selectedConfig, setSelectedConfig] = useState<WeeklyReportConfig | null>(null);
  const [startDate, setStartDate] = useState(new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]);
  const [recipients, setRecipients] = useState('');
  const [includeAI, setIncludeAI] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Configuration management state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showDetails, setShowDetails] = useState<Record<string, boolean>>({});
  const [newConfig, setNewConfig] = useState({
    config_name: '',
    recipients: '',
    period_type: 'weekly' as 'weekly' | 'monthly' | 'custom',
    custom_start_date: '',
    custom_end_date: '',
    include_ai_insights: true,
  });
  const [scheduleBuilder, setScheduleBuilder] = useState({
    frequency: 'weekly' as 'weekly' | 'monthly',
    time: '09:00',
    day_of_week: 'Monday',
    day_of_month: 1,
  });

  const queryClient = useQueryClient();

  // Get weekly report configurations
  const { data: configsResponse, isLoading: configsLoading, refetch: refetchConfigs } = useQuery({
    queryKey: ['weeklyReportConfigs'],
    queryFn: () => adminApi.listWeeklyReportConfigs(),
  });

  // Extract configs array from response
  const configs = configsResponse?.configs || [];

  // Get current weekly report config
  const { data: currentConfig } = useQuery({
    queryKey: ['currentWeeklyReportConfig'],
    queryFn: () => adminApi.getWeeklyReportConfig(),
  });

  // Set default recipients from config only on initial load
  useEffect(() => {
    if (currentConfig?.config?.Recipients && recipients === '') {
      setRecipients(currentConfig.config.Recipients);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentConfig]);

  // Generate and send weekly report mutation
  const generateReportMutation = useMutation({
    mutationFn: (params: { start_date: string; end_date: string; include_ai: boolean; recipients: string }) =>
      adminApi.generateAndSendWeeklyReport(params),
  });

  // Handle mutation success/error
  useEffect(() => {
    if (generateReportMutation.isSuccess) {
      setSuccess('Weekly report generated and sent successfully!');
      setRecipients(''); // Clear recipients after successful send
    }
    if (generateReportMutation.isError) {
      setError(generateReportMutation.error instanceof Error ? generateReportMutation.error.message : 'Failed to generate and send weekly report');
    }
  }, [generateReportMutation.isSuccess, generateReportMutation.isError, generateReportMutation.error]);

  // Toggle config enabled status
  const toggleConfigMutation = useMutation({
    mutationFn: ({ configId, enabled }: { configId: string; enabled: boolean }) =>
      adminApi.toggleWeeklyReportSchedule(configId, enabled, 'admin@mdc.edu'),
    onSuccess: () => {
      refetchConfigs();
      setSuccess('Configuration updated successfully!');
    },
    onError: (error) => {
      setError(error instanceof Error ? error.message : 'Failed to update configuration');
    },
  });

  // Delete configuration
  const deleteConfigMutation = useMutation({
    mutationFn: (configId: string) =>
      adminApi.deleteWeeklyReportConfig(configId),
    onSuccess: () => {
      refetchConfigs();
      setSuccess('Configuration deleted successfully!');
    },
    onError: (error) => {
      setError(error instanceof Error ? error.message : 'Failed to delete configuration');
    },
  });

  // Create new configuration
  const createConfigMutation = useMutation({
    mutationFn: (config: typeof newConfig) =>
      adminApi.saveWeeklyReportConfig(config, 'admin@mdc.edu'),
    onSuccess: () => {
      refetchConfigs();
      setSuccess('Configuration created successfully!');
      setShowCreateForm(false);
      setNewConfig({
        config_name: '',
        recipients: '',
        period_type: 'weekly',
        custom_start_date: '',
        custom_end_date: '',
        include_ai_insights: true,
      });
    },
    onError: (error) => {
      setError(error instanceof Error ? error.message : 'Failed to create configuration');
    },
  });

  const handleGenerateReport = () => {
    if (!recipients.trim()) {
      setError('Please enter at least one email recipient');
      return;
    }
    
    generateReportMutation.mutate({
      start_date: startDate,
      end_date: endDate,
      include_ai: includeAI,
      recipients: recipients.trim(),
    });
  };

  const handleToggleConfig = (configId: string, enabled: boolean) => {
    toggleConfigMutation.mutate({ configId, enabled });
  };

  const handleDeleteConfig = (configId: string, configName: string) => {
    if (window.confirm(`Are you sure you want to delete "${configName}"? This action cannot be undone.`)) {
      deleteConfigMutation.mutate(configId);
    }
  };

  const handleCreateConfig = () => {
    if (!newConfig.config_name.trim() || !newConfig.recipients.trim()) {
      setError('Please fill in all required fields');
      return;
    }

    // Add schedule parameters from schedule builder to the config
    const configWithSchedule = {
      ...newConfig,
      schedule_frequency: scheduleBuilder.frequency,
      schedule_time: scheduleBuilder.time,
      schedule_day_of_week: scheduleBuilder.frequency === 'weekly' ? scheduleBuilder.day_of_week : undefined,
      schedule_day_of_month: scheduleBuilder.frequency === 'monthly' ? scheduleBuilder.day_of_month : undefined,
    };

    createConfigMutation.mutate(configWithSchedule);
  };

  const toggleDetails = (configId: string) => {
    setShowDetails(prev => ({
      ...prev,
      [configId]: !prev[configId]
    }));
  };

  const getFrequencyColor = (frequency: string) => {
    switch (frequency) {
      case 'daily': return 'success';
      case 'weekly': return 'info';
      case 'monthly': return 'warning';
      default: return 'default';
    }
  };

  const formatScheduleTime = (time: string) => {
    return new Date(`2000-01-01T${time}`).toLocaleTimeString([], { 
      hour: '2-digit', 
      minute: '2-digit' 
    });
  };

  return (
    <Box>
      {/* Header */}
      <Box sx={{ mb: 3 }}>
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
          📈 Weekly Reports
        </Typography>
        <Typography variant="body1" color="text.secondary" sx={{ mt: 1, mb: 2 }}>
          Generate and send comprehensive weekly reports with tutoring, events, REEFS, and research metrics.
        </Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={() => refetchConfigs()}
            disabled={configsLoading}
          >
            Refresh
          </Button>
          <Button
            variant="outlined"
            startIcon={<SettingsIcon />}
            onClick={() => setConfigDialogOpen(true)}
          >
            Manage Configs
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

      {/* Generate Report Form */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" gutterBottom>
          📤 Generate & Send Weekly Report
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          Generate a comprehensive weekly report and send it via email to specified recipients.
        </Typography>
        <Grid container spacing={3}>
          <Grid size={{ xs: 12 }}>
            <TextField
              fullWidth
              label="📧 Email Recipients"
              value={recipients}
              onChange={(e) => setRecipients(e.target.value)}
              placeholder="admin@mdc.edu, manager@mdc.edu"
              helperText="Enter email addresses separated by commas"
              required
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              fullWidth
              label="📅 Start Date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
              required
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              fullWidth
              label="📅 End Date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
              required
            />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <FormControlLabel
              control={
                <Switch
                  checked={includeAI}
                  onChange={(e) => setIncludeAI(e.target.checked)}
                />
              }
              label="🤖 Include AI Analysis and Insights"
            />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
              <Button
                variant="contained"
                onClick={handleGenerateReport}
                disabled={generateReportMutation.isPending || !recipients.trim()}
                startIcon={generateReportMutation.isPending ? <CircularProgress size={16} /> : <EmailIcon />}
                size="large"
              >
                {generateReportMutation.isPending ? 'Sending...' : 'Send Report'}
              </Button>
            </Box>
          </Grid>
        </Grid>
      </Paper>




      {/* Configuration Management Dialog */}
      <Dialog open={configDialogOpen} onClose={() => setConfigDialogOpen(false)} maxWidth="lg" fullWidth>
        <DialogTitle>⚙️ Manage Report Configurations</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            Configure automated weekly report generation schedules. Reports can be generated weekly, 
            monthly, or with custom date ranges at specific times.
          </Typography>

          {/* Current Configuration Status */}
          {currentConfig && (
            <Paper sx={{ p: 3, mb: 3 }}>
              <Typography variant="h6" gutterBottom>
                ⚙️ Current Configuration Status
              </Typography>
              <Grid container spacing={2}>
                <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                  <Card variant="outlined">
                    <CardContent>
                      <Typography variant="h6" color="primary">
                        {currentConfig.frequency || 'N/A'}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        Frequency
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                  <Card variant="outlined">
                    <CardContent>
                      <Typography variant="h6" color="primary">
                        {currentConfig.schedule_time ? formatScheduleTime(currentConfig.schedule_time) : 'N/A'}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        Schedule Time
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                  <Card variant="outlined">
                    <CardContent>
                      <Typography variant="h6" color="primary">
                        {currentConfig.last_run ? new Date(currentConfig.last_run).toLocaleDateString() : 'Never'}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        Last Run
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                  <Card variant="outlined">
                    <CardContent>
                      <Typography variant="h6" color="primary">
                        {currentConfig.next_run ? new Date(currentConfig.next_run).toLocaleDateString() : 'Not scheduled'}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        Next Run
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
              </Grid>
            </Paper>
          )}

          {/* Existing Configurations */}
          <Typography variant="h6" gutterBottom sx={{ mt: 3 }}>
            📋 All Configurations
          </Typography>
          
          {configsLoading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
              <CircularProgress />
            </Box>
          ) : configs.length === 0 ? (
            <Alert severity="info">
              No configurations found. Create a new configuration to get started.
            </Alert>
          ) : (
            <Box sx={{ mb: 3 }}>
              {configs.map((config: WeeklyReportConfig) => (
                <Card key={config.ConfigID} sx={{ mb: 2 }}>
                  <CardContent>
                    <Grid container spacing={2} alignItems="center">
                      <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                        <Typography variant="h6" gutterBottom>
                          {config.ConfigName}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          ID: {config.ConfigID} • Type: {config.PeriodType}
                        </Typography>
                      </Grid>
                      <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                        <Typography variant="body2" gutterBottom>
                          <strong>Recipients:</strong> {config.Recipients}
                        </Typography>
                        {config.CronExpression && (
                          <Typography variant="caption" color="text.secondary">
                            Schedule: {config.CronExpression}
                          </Typography>
                        )}
                      </Grid>
                      <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Chip
                            label={config.ScheduleEnabled ? 'Enabled' : 'Disabled'}
                            color={config.ScheduleEnabled ? 'success' : 'default'}
                            size="small"
                          />
                          {config.TimezoneOffset && (
                            <Typography variant="caption" color="text.secondary">
                              UTC{config.TimezoneOffset > 0 ? '+' : ''}{config.TimezoneOffset}
                            </Typography>
                          )}
                        </Box>
                      </Grid>
                      <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                          <Button
                            size="small"
                            variant={config.ScheduleEnabled ? 'outlined' : 'contained'}
                            color={config.ScheduleEnabled ? 'error' : 'success'}
                            onClick={() => handleToggleConfig(config.ConfigID, !config.ScheduleEnabled)}
                            disabled={toggleConfigMutation.isPending}
                          >
                            {config.ScheduleEnabled ? 'Disable' : 'Enable'}
                          </Button>
                          <Button
                            size="small"
                            variant="outlined"
                            onClick={() => toggleDetails(config.ConfigID)}
                          >
                            {showDetails[config.ConfigID] ? 'Hide' : 'Details'}
                          </Button>
                          <Button
                            size="small"
                            variant="outlined"
                            color="error"
                            onClick={() => handleDeleteConfig(config.ConfigID, config.ConfigName)}
                            disabled={deleteConfigMutation.isPending}
                          >
                            Delete
                          </Button>
                        </Box>
                      </Grid>
                    </Grid>

                    {/* Configuration Details */}
                    {showDetails[config.ConfigID] && (
                      <Box sx={{ mt: 2, pt: 2, borderTop: 1, borderColor: 'divider' }}>
                        <Grid container spacing={2}>
                          <Grid size={{ xs: 12, sm: 6 }}>
                            <Typography variant="subtitle2" gutterBottom>
                              Configuration Details:
                            </Typography>
                            <Typography variant="body2">
                              • Created by: {config.CreatedBy}
                            </Typography>
                            <Typography variant="body2">
                              • Created at: {new Date(config.CreatedAt).toLocaleString()}
                            </Typography>
                            <Typography variant="body2">
                              • Include AI: {config.IncludeAIInsights ? 'Yes' : 'No'}
                            </Typography>
                            <Typography variant="body2">
                              • Email format: {config.EmailFormat || 'text'}
                            </Typography>
                          </Grid>
                          <Grid size={{ xs: 12, sm: 6 }}>
                            {(config.CustomStartDate || config.CustomEndDate) && (
                              <>
                                <Typography variant="subtitle2" gutterBottom>
                                  Custom Date Range:
                                </Typography>
                                <Typography variant="body2">
                                  • Start: {config.CustomStartDate || 'Not set'}
                                </Typography>
                                <Typography variant="body2">
                                  • End: {config.CustomEndDate || 'Not set'}
                                </Typography>
                              </>
                            )}
                            {config.ModifiedBy && (
                              <>
                                <Typography variant="subtitle2" gutterBottom sx={{ mt: 1 }}>
                                  Last Modified:
                                </Typography>
                                <Typography variant="body2">
                                  • By: {config.ModifiedBy}
                                </Typography>
                                <Typography variant="body2">
                                  • At: {config.ModifiedAt ? new Date(config.ModifiedAt).toLocaleString() : 'Unknown'}
                                </Typography>
                              </>
                            )}
                          </Grid>
                        </Grid>
                      </Box>
                    )}
                  </CardContent>
                </Card>
              ))}
            </Box>
          )}

          {/* Add New Configuration */}
          <Box sx={{ mt: 3 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Typography variant="h6">
                ➕ Add New Configuration
              </Typography>
              <Button
                variant={showCreateForm ? 'outlined' : 'contained'}
                onClick={() => setShowCreateForm(!showCreateForm)}
              >
                {showCreateForm ? 'Cancel' : 'Create New'}
              </Button>
            </Box>

            {showCreateForm && (
              <Paper sx={{ p: 3 }}>
                <Grid container spacing={3}>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      fullWidth
                      label="Configuration Name"
                      value={newConfig.config_name}
                      onChange={(e) => setNewConfig(prev => ({ ...prev, config_name: e.target.value }))}
                      required
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      fullWidth
                      label="Recipients (comma separated)"
                      value={newConfig.recipients}
                      onChange={(e) => setNewConfig(prev => ({ ...prev, recipients: e.target.value }))}
                      placeholder="admin@mdc.edu, manager@mdc.edu"
                      required
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <FormControl fullWidth>
                      <InputLabel>Period Type</InputLabel>
                      <Select
                        value={newConfig.period_type}
                        onChange={(e) => setNewConfig(prev => ({ ...prev, period_type: e.target.value as any }))}
                        label="Period Type"
                      >
                        <MenuItem value="weekly">Weekly</MenuItem>
                        <MenuItem value="monthly">Monthly</MenuItem>
                        <MenuItem value="custom">Custom Date Range</MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={newConfig.include_ai_insights}
                          onChange={(e) => setNewConfig(prev => ({ ...prev, include_ai_insights: e.target.checked }))}
                        />
                      }
                      label="Include AI Insights"
                    />
                  </Grid>
                  
                  {newConfig.period_type === 'custom' && (
                    <>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField
                          fullWidth
                          label="Custom Start Date"
                          type="date"
                          value={newConfig.custom_start_date}
                          onChange={(e) => setNewConfig(prev => ({ ...prev, custom_start_date: e.target.value }))}
                          InputLabelProps={{ shrink: true }}
                        />
                      </Grid>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField
                          fullWidth
                          label="Custom End Date"
                          type="date"
                          value={newConfig.custom_end_date}
                          onChange={(e) => setNewConfig(prev => ({ ...prev, custom_end_date: e.target.value }))}
                          InputLabelProps={{ shrink: true }}
                        />
                      </Grid>
                    </>
                  )}

                  {/* Schedule Builder */}
                  <Grid size={{ xs: 12 }}>
                    <Paper variant="outlined" sx={{ p: 2 }}>
                      <Typography variant="subtitle2" gutterBottom>
                        🕒 Schedule Builder
                      </Typography>
                      <Grid container spacing={2} alignItems="end">
                        <Grid size={{ xs: 12, sm: 3 }}>
                          <FormControl fullWidth>
                            <InputLabel>Frequency</InputLabel>
                            <Select
                              value={scheduleBuilder.frequency}
                              onChange={(e) => setScheduleBuilder(prev => ({ ...prev, frequency: e.target.value as any }))}
                              label="Frequency"
                            >
                              <MenuItem value="weekly">Weekly</MenuItem>
                              <MenuItem value="monthly">Monthly</MenuItem>
                            </Select>
                          </FormControl>
                        </Grid>
                        <Grid size={{ xs: 12, sm: 3 }}>
                          <FormControl fullWidth>
                            <InputLabel>Time (EST)</InputLabel>
                            <Select
                              value={scheduleBuilder.time}
                              onChange={(e) => setScheduleBuilder(prev => ({ ...prev, time: e.target.value }))}
                              label="Time (EST)"
                            >
                              <MenuItem value="00:00">12:00 AM</MenuItem>
                              <MenuItem value="00:30">12:30 AM</MenuItem>
                              <MenuItem value="01:00">1:00 AM</MenuItem>
                              <MenuItem value="01:30">1:30 AM</MenuItem>
                              <MenuItem value="02:00">2:00 AM</MenuItem>
                              <MenuItem value="02:30">2:30 AM</MenuItem>
                              <MenuItem value="03:00">3:00 AM</MenuItem>
                              <MenuItem value="03:30">3:30 AM</MenuItem>
                              <MenuItem value="04:00">4:00 AM</MenuItem>
                              <MenuItem value="04:30">4:30 AM</MenuItem>
                              <MenuItem value="05:00">5:00 AM</MenuItem>
                              <MenuItem value="05:30">5:30 AM</MenuItem>
                              <MenuItem value="06:00">6:00 AM</MenuItem>
                              <MenuItem value="06:30">6:30 AM</MenuItem>
                              <MenuItem value="07:00">7:00 AM</MenuItem>
                              <MenuItem value="07:30">7:30 AM</MenuItem>
                              <MenuItem value="08:00">8:00 AM</MenuItem>
                              <MenuItem value="08:30">8:30 AM</MenuItem>
                              <MenuItem value="09:00">9:00 AM</MenuItem>
                              <MenuItem value="09:30">9:30 AM</MenuItem>
                              <MenuItem value="10:00">10:00 AM</MenuItem>
                              <MenuItem value="10:30">10:30 AM</MenuItem>
                              <MenuItem value="11:00">11:00 AM</MenuItem>
                              <MenuItem value="11:30">11:30 AM</MenuItem>
                              <MenuItem value="12:00">12:00 PM</MenuItem>
                              <MenuItem value="12:30">12:30 PM</MenuItem>
                              <MenuItem value="13:00">1:00 PM</MenuItem>
                              <MenuItem value="13:30">1:30 PM</MenuItem>
                              <MenuItem value="14:00">2:00 PM</MenuItem>
                              <MenuItem value="14:30">2:30 PM</MenuItem>
                              <MenuItem value="15:00">3:00 PM</MenuItem>
                              <MenuItem value="15:30">3:30 PM</MenuItem>
                              <MenuItem value="16:00">4:00 PM</MenuItem>
                              <MenuItem value="16:30">4:30 PM</MenuItem>
                              <MenuItem value="17:00">5:00 PM</MenuItem>
                              <MenuItem value="17:30">5:30 PM</MenuItem>
                              <MenuItem value="18:00">6:00 PM</MenuItem>
                              <MenuItem value="18:30">6:30 PM</MenuItem>
                              <MenuItem value="19:00">7:00 PM</MenuItem>
                              <MenuItem value="19:30">7:30 PM</MenuItem>
                              <MenuItem value="20:00">8:00 PM</MenuItem>
                              <MenuItem value="20:30">8:30 PM</MenuItem>
                              <MenuItem value="21:00">9:00 PM</MenuItem>
                              <MenuItem value="21:30">9:30 PM</MenuItem>
                              <MenuItem value="22:00">10:00 PM</MenuItem>
                              <MenuItem value="22:30">10:30 PM</MenuItem>
                              <MenuItem value="23:00">11:00 PM</MenuItem>
                              <MenuItem value="23:30">11:30 PM</MenuItem>
                            </Select>
                          </FormControl>
                        </Grid>
                        {scheduleBuilder.frequency === 'weekly' ? (
                          <Grid size={{ xs: 12, sm: 3 }}>
                            <FormControl fullWidth>
                              <InputLabel>Day of Week</InputLabel>
                              <Select
                                value={scheduleBuilder.day_of_week}
                                onChange={(e) => setScheduleBuilder(prev => ({ ...prev, day_of_week: e.target.value }))}
                                label="Day of Week"
                              >
                                <MenuItem value="Monday">Monday</MenuItem>
                                <MenuItem value="Tuesday">Tuesday</MenuItem>
                                <MenuItem value="Wednesday">Wednesday</MenuItem>
                                <MenuItem value="Thursday">Thursday</MenuItem>
                                <MenuItem value="Friday">Friday</MenuItem>
                                <MenuItem value="Saturday">Saturday</MenuItem>
                                <MenuItem value="Sunday">Sunday</MenuItem>
                              </Select>
                            </FormControl>
                          </Grid>
                        ) : (
                          <Grid size={{ xs: 12, sm: 3 }}>
                            <TextField
                              fullWidth
                              label="Day of Month"
                              type="number"
                              value={scheduleBuilder.day_of_month}
                              onChange={(e) => setScheduleBuilder(prev => ({ ...prev, day_of_month: parseInt(e.target.value) }))}
                              inputProps={{ min: 1, max: 31 }}
                            />
                          </Grid>
                        )}
                      </Grid>

                      <Alert severity="info" sx={{ mt: 2 }}>
                        ⏰ Reports are sent every 30 minutes (on the hour and half-hour). Select your preferred time from the dropdown above, and the schedule will be automatically created for you.
                      </Alert>
                    </Paper>
                  </Grid>

                  <Grid size={{ xs: 12 }}>
                    <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
                      <Button
                        onClick={() => setShowCreateForm(false)}
                        disabled={createConfigMutation.isPending}
                      >
                        Cancel
                      </Button>
                      <Button
                        variant="contained"
                        onClick={handleCreateConfig}
                        disabled={createConfigMutation.isPending || !newConfig.config_name.trim() || !newConfig.recipients.trim()}
                        startIcon={createConfigMutation.isPending ? <CircularProgress size={16} /> : <SettingsIcon />}
                      >
                        {createConfigMutation.isPending ? 'Creating...' : 'Create Configuration'}
                      </Button>
                    </Box>
                  </Grid>
                </Grid>
              </Paper>
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfigDialogOpen(false)}>
            Close
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
