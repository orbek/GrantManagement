'use client';

import { useState } from 'react';
import {
  Box,
  Typography,
  Grid,
  Card,
  CardContent,
  CardActions,
  Button,
  Chip,
  Paper,
  Tabs,
  Tab,
} from '@mui/material';
import { useRouter } from 'next/navigation';
import type { AdminFeature, AdminDashboard } from '@/types/admin';
import { GrantObjectivesGauge } from './GrantObjectivesGauge';
import { SessionManagement } from './SessionManagement';

interface AdminDashboardProps {
  adminData: {
    full_name?: string;
    email?: string;
    permissions?: Array<{
      role_name: string;
      page_name: string;
      page_title: string;
      description: string;
    }>;
  };
}

const adminFeatures: AdminFeature[] = [
  // Student Services
  {
    id: 'shark-pals',
    title: '🦈 Shark PALS Management',
    description: 'Shark PALS program management',
    category: 'student-services',
    icon: '🦈',
    path: '/admin/management/shark-pals',
    permissions: ['manage_programs'],
    status: 'active',
  },
  {
    id: 'advisement-log',
    title: '✍️ Advisement Interaction Log',
    description: 'Academic advising session logging',
    category: 'student-services',
    icon: '✍️',
    path: '/admin/management/advisement-log',
    permissions: ['manage_advisement'],
    status: 'active',
  },
  {
    id: 'summer-bridge',
    title: '🧪 Summer Bridge Program',
    description: 'Summer bridge program administration',
    category: 'student-services',
    icon: '🧪',
    path: '/admin/programs/summer-bridge',
    permissions: ['manage_programs'],
    status: 'active',
  },
  {
    id: 'undergraduate-research',
    title: '🔬 Undergraduate Research',
    description: 'Research program management',
    category: 'student-services',
    icon: '🔬',
    path: '/admin/programs/undergraduate-research',
    permissions: ['manage_programs'],
    status: 'active',
  },
  {
    id: 'awareness-campaigns',
    title: '📢 Awareness Campaigns',
    description: 'Community of Interest (COI) campaign tracking',
    category: 'student-services',
    icon: '📢',
    path: '/admin/programs/awareness-campaigns',
    permissions: ['manage_programs'],
    status: 'active',
  },

  // Management
  {
    id: 'class-codes',
    title: '📚 Class Code Management',
    description: 'Course code administration',
    category: 'management',
    icon: '📚',
    path: '/admin/management/class-codes',
    permissions: ['manage_class_codes'],
    status: 'active',
  },
  {
    id: 'events',
    title: '📅 Event Management',
    description: 'Event creation, management, and tracking',
    category: 'management',
    icon: '📅',
    path: '/admin/management/events',
    permissions: ['manage_events'],
    status: 'active',
  },
  {
    id: 'users',
    title: '👤 User Management',
    description: 'Complete user administration',
    category: 'management',
    icon: '👤',
    path: '/admin/management/users',
    permissions: ['manage_users'],
    status: 'active',
  },
  {
    id: 'reefs-laptops',
    title: '💻 REEFS Laptops',
    description: 'Laptop inventory and checkout system',
    category: 'management',
    icon: '💻',
    path: '/admin/technology/reefs-laptops',
    permissions: ['manage_technology'],
    status: 'active',
  },

  // Reports
  {
    id: 'tutoring-sessions',
    title: '📊 Tutoring Session Report',
    description: 'Comprehensive session analytics and metrics',
    category: 'reports',
    icon: '📊',
    path: '/admin/reports/tutoring-sessions',
    permissions: ['view_reports'],
    status: 'active',
  },
  {
    id: 'event-attendance',
    title: '🎉 Event Attendance Report',
    description: 'Event participation and attendance tracking',
    category: 'reports',
    icon: '🎉',
    path: '/admin/reports/event-attendance',
    permissions: ['view_reports'],
    status: 'active',
  },
  {
    id: 'reefs-attendance',
    title: '🏢 REEFS Attendance Report',
    description: 'REEFS program attendance analytics',
    category: 'reports',
    icon: '🏢',
    path: '/admin/reports/reefs-attendance',
    permissions: ['view_reports'],
    status: 'active',
  },
  {
    id: 'bs-requirements',
    title: '🎓 BS Requirements Report',
    description: 'Bachelor\'s degree requirements tracking',
    category: 'reports',
    icon: '🎓',
    path: '/admin/reports/bs-requirements',
    permissions: ['view_reports'],
    status: 'active',
  },
  {
    id: 'advisement-interaction',
    title: '👥 Advisement Interaction Report',
    description: 'Academic advising interaction analytics',
    category: 'reports',
    icon: '👥',
    path: '/admin/reports/advisement-interaction',
    permissions: ['view_reports'],
    status: 'active',
  },
  {
    id: 'feedback-analytics',
    title: '💬 Feedback Analytics',
    description: 'Student feedback analysis and insights',
    category: 'reports',
    icon: '💬',
    path: '/admin/reports/feedback-analytics',
    permissions: ['view_reports'],
    status: 'active',
  },
  {
    id: 'weekly-reports',
    title: '📈 Weekly Reports',
    description: 'Automated weekly system reports',
    category: 'reports',
    icon: '📈',
    path: '/admin/reports/weekly',
    permissions: ['view_reports'],
    status: 'active',
  },
  {
    id: 'external-data',
    title: '📊 External Data Reporting',
    description: 'Integration with external data sources',
    category: 'reports',
    icon: '📊',
    path: '/admin/reports/external-data',
    permissions: ['view_reports'],
    status: 'active',
  },
  {
    id: 'activity-logs',
    title: '📝 Activity Logs',
    description: 'System activity and audit trail',
    category: 'reports',
    icon: '📝',
    path: '/admin/management/activity-logs',
    permissions: ['view_logs'],
    status: 'active',
  },
];

export function AdminDashboard({ adminData }: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState(0);
  const router = useRouter();

  const handleFeatureClick = (feature: AdminFeature) => {
    router.push(feature.path);
  };

  const getCategoryFeatures = (category: string) => {
    return adminFeatures.filter(feature => feature.category === category);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'success';
      case 'maintenance': return 'warning';
      case 'coming_soon': return 'default';
      default: return 'default';
    }
  };

  const categories = [
    { id: 'student-services', label: '🎓 Student Services', count: getCategoryFeatures('student-services').length },
    { id: 'management', label: '⚙️ Management', count: getCategoryFeatures('management').length },
    { id: 'reports', label: '📊 Reports', count: getCategoryFeatures('reports').length },
  ];

  return (
    <Box>
      {/* Header */}
      <Box sx={{ mb: 4 }}>
        <Typography
          variant="h3"
          component="h1"
          gutterBottom
          sx={{
            background: 'linear-gradient(45deg, #1e3a5f, #2c5082)',
            backgroundClip: 'text',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            fontWeight: 700,
          }}
        >
          Admin Dashboard
        </Typography>
        <Typography variant="h6" color="text.secondary" gutterBottom>
          Welcome back, <strong>{adminData.full_name}</strong> ({adminData.email})
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Roles: {adminData.permissions ? [...new Set(adminData.permissions.map(p => p.role_name))].join(', ') : 'No roles assigned'}
        </Typography>
      </Box>

      {/* Grant Objectives Gauge */}
      <GrantObjectivesGauge />

      {/* Feature Categories */}
      <Paper sx={{ p: 3 }}>
        <Typography variant="h5" gutterBottom sx={{ mb: 3 }}>
          🚀 Admin Features
        </Typography>

        <Tabs
          value={activeTab}
          onChange={(_, newValue) => setActiveTab(newValue)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{ mb: 3 }}
        >
          {categories.map((category, index) => (
            <Tab
              key={category.id}
              label={`${category.label} (${category.count})`}
              value={index}
            />
          ))}
        </Tabs>

        {categories.map((category, categoryIndex) => (
          activeTab === categoryIndex && (
            <Grid container spacing={3} key={category.id}>
              {getCategoryFeatures(category.id).map((feature) => (
                <Grid size={{ xs: 12, sm: 6, md: 4 }} key={feature.id}>
                  <Card
                    sx={{
                      height: '100%',
                      display: 'flex',
                      flexDirection: 'column',
                      cursor: 'pointer',
                      transition: 'all 0.3s ease',
                      '&:hover': {
                        transform: 'translateY(-4px)',
                        boxShadow: 6,
                      },
                    }}
                    onClick={() => handleFeatureClick(feature)}
                  >
                    <CardContent sx={{ flexGrow: 1 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                        <Typography variant="h4" sx={{ mr: 1 }}>
                          {feature.icon}
                        </Typography>
                        <Chip
                          label={feature.status}
                          color={getStatusColor(feature.status) as any}
                          size="small"
                        />
                      </Box>
                      <Typography variant="h6" gutterBottom>
                        {feature.title}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {feature.description}
                      </Typography>
                    </CardContent>
                    <CardActions>
                      <Button
                        size="small"
                        variant="contained"
                        fullWidth
                        disabled={feature.status !== 'active'}
                      >
                        {feature.status === 'active' ? 'Open' : 'Coming Soon'}
                      </Button>
                    </CardActions>
                  </Card>
                </Grid>
              ))}
            </Grid>
          )
        ))}
      </Paper>

      {/* Quick Actions */}
      <Paper sx={{ p: 3, mt: 3 }}>
        <Typography variant="h6" gutterBottom>
          ⚡ Quick Actions
        </Typography>
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Button
              variant="outlined"
              fullWidth
              onClick={() => router.push('/admin/management/users')}
            >
              👤 Manage Users
            </Button>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Button
              variant="outlined"
              fullWidth
              onClick={() => router.push('/admin/reports/tutoring-sessions')}
            >
              📊 View Reports
            </Button>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Button
              variant="outlined"
              fullWidth
              onClick={() => router.push('/admin/management/events')}
            >
              📅 Manage Events
            </Button>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Button
              variant="outlined"
              fullWidth
              onClick={() => router.push('/admin/management/activity-logs')}
            >
              📝 View Logs
            </Button>
          </Grid>
        </Grid>
      </Paper>

      {/* Session Management */}
      <Box sx={{ mt: 3 }}>
        <SessionManagement adminData={adminData} />
      </Box>
    </Box>
  );
}
