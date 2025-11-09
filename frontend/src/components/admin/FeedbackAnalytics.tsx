'use client';

import React, { useState } from 'react';
import {
  Box,
  Typography,
  Paper,
  Button,
  Grid,
  TextField,
  Card,
  CardContent,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Alert,
  CircularProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  Chip,
  LinearProgress,
} from '@mui/material';
import {
  Download as DownloadIcon,
  Refresh as RefreshIcon,
  TrendingUp as TrendingUpIcon,
  Star as StarIcon,
  Comment as CommentIcon,
} from '@mui/icons-material';
import { useQuery } from '@tanstack/react-query';
import { adminApi } from '@/services/api/adminApi';

interface FeedbackStats {
  total_feedback: number;
  average_score: number;
  score_distribution: {
    score: number;
    count: number;
    percentage: number;
  }[];
  recent_feedback: number;
  positive_feedback: number;
  negative_feedback: number;
  neutral_feedback: number;
}

interface FeedbackDetail {
  id: string;
  score: number;
  comments: string;
  device_id: string;
  location: string;
  submitted_at: string;
  student_id?: string;
}

export function FeedbackAnalytics() {
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [startDate, setStartDate] = useState(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [scoreFilter, setScoreFilter] = useState('all');
  const [error, setError] = useState<string | null>(null);

  // Get feedback statistics
  const { data: stats, isLoading: statsLoading, error: statsError } = useQuery({
    queryKey: ['feedbackStats', startDate, endDate],
    queryFn: () => adminApi.getFeedbackStats({ start_date: startDate, end_date: endDate }),
  });

  // Log stats response
  React.useEffect(() => {
    if (stats) {
      console.log('📊 Feedback stats response:', stats);
    }
    if (statsError) {
      console.error('❌ Feedback stats error:', statsError);
    }
  }, [stats, statsError]);

  // Get feedback details
  const { data: feedbackDetails = [], isLoading: detailsLoading, refetch, error: detailsError } = useQuery({
    queryKey: ['feedbackDetails', startDate, endDate, scoreFilter],
    queryFn: () => adminApi.getFeedbackDetails({ 
      start_date: startDate, 
      end_date: endDate, 
      score_filter: scoreFilter === 'all' ? undefined : scoreFilter 
    } as any),
  });

  // Log details response
  React.useEffect(() => {
    if (feedbackDetails) {
      console.log('📝 Feedback details response:', feedbackDetails);
    }
    if (detailsError) {
      console.error('❌ Feedback details error:', detailsError);
    }
  }, [feedbackDetails, detailsError]);

  // Calculate stats from feedback details if API stats are not available
  const computedStats = React.useMemo(() => {
    if (!feedbackDetails || feedbackDetails.length === 0) {
      return {
        total_feedback: 0,
        average_score: 0,
        positive_feedback: 0,
        negative_feedback: 0,
        neutral_feedback: 0,
        score_distribution: []
      };
    }

    const total = feedbackDetails.length;
    const scores = feedbackDetails.map((f: any) => f.score || 0);
    const average = scores.reduce((sum, score) => sum + score, 0) / total;
    
    // Map 4-level feedback to numeric scores: 1=poor, 2=average, 3=good, 4=excellent
    const positive = scores.filter(score => score >= 3).length; // good and excellent
    const negative = scores.filter(score => score <= 2).length; // poor and average
    const neutral = scores.filter(score => score === 2).length; // average only

    // Calculate score distribution for 4-level system
    const distribution = [1, 2, 3, 4].map(score => {
      const count = scores.filter(s => s === score).length;
      const labels = ['Poor', 'Average', 'Good', 'Excellent'];
      return {
        score,
        label: labels[score - 1],
        count,
        percentage: total > 0 ? (count / total) * 100 : 0
      };
    });

    return {
      total_feedback: total,
      average_score: average,
      positive_feedback: positive,
      negative_feedback: negative,
      neutral_feedback: neutral,
      score_distribution: distribution
    };
  }, [feedbackDetails]);

  // Use API stats if available, otherwise use computed stats
  const displayStats = stats && stats.total_feedback > 0 ? stats : computedStats;

  const handleExport = () => {
    // TODO: Implement export functionality
    console.log('Export feedback data:', { stats, feedbackDetails });
  };

  const getScoreColor = (score: number) => {
    if (score === 4) return 'success'; // Excellent
    if (score === 3) return 'info';    // Good
    if (score === 2) return 'warning'; // Average
    return 'error'; // Poor
  };

  const getScoreLabel = (score: number) => {
    const labels = ['', 'Poor', 'Average', 'Good', 'Excellent'];
    return labels[score] || 'Unknown';
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString();
  };

  const formatDateTime = (dateString: string) => {
    try {
      // Handle different date formats
      let date;
      if (dateString.includes('T')) {
        // ISO format
        date = new Date(dateString);
      } else if (dateString.includes('-')) {
        // Date only format
        date = new Date(dateString + 'T00:00:00');
      } else {
        // Try parsing as is
        date = new Date(dateString);
      }
      
      if (isNaN(date.getTime())) {
        return 'Invalid Date';
      }
      
      return date.toLocaleString();
    } catch (error) {
      console.error('Date formatting error:', error, 'Input:', dateString);
      return 'Invalid Date';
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
          💬 Feedback Analytics
        </Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={() => refetch()}
            disabled={statsLoading || detailsLoading}
          >
            Refresh
          </Button>
          <Button
            variant="contained"
            startIcon={<DownloadIcon />}
            onClick={handleExport}
            disabled={feedbackDetails.length === 0}
          >
            Export
          </Button>
        </Box>
      </Box>

      {/* Filters */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" gutterBottom>
          🔍 Filters
        </Typography>
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <TextField
              fullWidth
              label="Start Date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <TextField
              fullWidth
              label="End Date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <FormControl fullWidth>
              <InputLabel>Score Filter</InputLabel>
              <Select
                value={scoreFilter}
                onChange={(e) => setScoreFilter(e.target.value)}
                label="Score Filter"
              >
                <MenuItem value="all">All Ratings</MenuItem>
                <MenuItem value="4">Excellent Only</MenuItem>
                <MenuItem value="3">Good + Excellent</MenuItem>
                <MenuItem value="2">Average + Good + Excellent</MenuItem>
                <MenuItem value="1">Poor Only</MenuItem>
              </Select>
            </FormControl>
          </Grid>
        </Grid>
      </Paper>

      {/* Statistics Cards */}
      {statsLoading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
          <CircularProgress />
        </Box>
      ) : (
        <Grid container spacing={3} sx={{ mb: 4 }}>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card>
              <CardContent sx={{ textAlign: 'center' }}>
                <Typography variant="h3" color="primary" gutterBottom>
                  {displayStats.total_feedback || 0}
                </Typography>
                <Typography variant="h6" color="text.secondary">
                  Total Feedback
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card>
              <CardContent sx={{ textAlign: 'center' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', mb: 1 }}>
                  <StarIcon color="primary" sx={{ mr: 1 }} />
                  <Typography variant="h3" color="primary">
                    {displayStats.average_score?.toFixed(1) || '0.0'}
                  </Typography>
                </Box>
                <Typography variant="h6" color="text.secondary">
                  Average Score
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card>
              <CardContent sx={{ textAlign: 'center' }}>
                <Typography variant="h3" color="success.main" gutterBottom>
                  {displayStats.positive_feedback || 0}
                </Typography>
                <Typography variant="h6" color="text.secondary">
                  Positive (Good + Excellent)
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card>
              <CardContent sx={{ textAlign: 'center' }}>
                <Typography variant="h3" color="error.main" gutterBottom>
                  {displayStats.negative_feedback || 0}
                </Typography>
                <Typography variant="h6" color="text.secondary">
                  Negative (Poor + Average)
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      {/* Score Distribution */}
      {displayStats?.score_distribution && displayStats.score_distribution.length > 0 && (
        <Paper sx={{ p: 3, mb: 3 }}>
          <Typography variant="h6" gutterBottom>
            📊 Score Distribution
          </Typography>
          <Grid container spacing={2}>
            {displayStats.score_distribution.map((item) => (
              <Grid size={{ xs: 12, sm: 6, md: 2.4 }} key={item.score}>
                <Card variant="outlined">
                  <CardContent sx={{ textAlign: 'center' }}>
                    <Typography variant="h6" color="primary" gutterBottom>
                      {item.label}
                    </Typography>
                    <Typography variant="h4" color="primary" gutterBottom>
                      {item.count}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" gutterBottom>
                      {item.percentage.toFixed(1)}%
                    </Typography>
                    <LinearProgress
                      variant="determinate"
                      value={item.percentage}
                      sx={{ mt: 1 }}
                    />
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
        </Paper>
      )}

      {/* Feedback Details Table */}
      <Paper>
        <Typography variant="h6" gutterBottom sx={{ p: 2, pb: 0 }}>
          📝 Feedback Details
        </Typography>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Score</TableCell>
                <TableCell>Comments</TableCell>
                <TableCell>Location</TableCell>
                <TableCell>Submitted</TableCell>
                <TableCell>Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {detailsLoading ? (
                <TableRow>
                  <TableCell colSpan={5} sx={{ textAlign: 'center', py: 4 }}>
                    <CircularProgress />
                  </TableCell>
                </TableRow>
              ) : feedbackDetails.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} sx={{ textAlign: 'center', py: 4 }}>
                    No feedback found for the selected filters
                  </TableCell>
                </TableRow>
              ) : (
                feedbackDetails
                  .slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)
                  .map((feedback: FeedbackDetail) => (
                    <TableRow key={feedback.id} hover>
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Chip
                            label={getScoreLabel(feedback.score)}
                            color={getScoreColor(feedback.score) as any}
                            size="small"
                          />
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Box sx={{ maxWidth: 300 }}>
                          <Typography variant="body2" noWrap>
                            {feedback.comments || 'No comments provided'}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">
                          {feedback.location || 'Unknown'}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          Device: {feedback.device_id || 'N/A'}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">
                          {formatDateTime(feedback.submitted_at)}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Button size="small" variant="outlined">
                          View Details
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          rowsPerPageOptions={[10, 25, 50, 100]}
          component="div"
          count={feedbackDetails.length}
          rowsPerPage={rowsPerPage}
          page={page}
          onPageChange={(_, newPage) => setPage(newPage)}
          onRowsPerPageChange={(event) => {
            setRowsPerPage(parseInt(event.target.value, 10));
            setPage(0);
          }}
        />
      </Paper>
    </Box>
  );
}
