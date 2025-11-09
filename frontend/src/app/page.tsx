'use client';
// Main homepage component for Tutors Track application

import {
  Box,
  Container,
  Typography,
  Card,
  CardContent,
  CardActions,
  Button,
  Grid,
} from '@mui/material';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import SchoolIcon from '@mui/icons-material/School';
import PersonIcon from '@mui/icons-material/Person';
import EventIcon from '@mui/icons-material/Event';
import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings';

export default function HomePage() {
  const router = useRouter();

  return (
    <Container maxWidth="lg">
      <Box sx={{ my: 4 }}>
        {/* Hero Section */}
        <Box sx={{ textAlign: 'center', mb: 6 }}>
          <Box sx={{ mb: 3 }}>
            <Box
              sx={{
                width: 120,
                height: 120,
                borderRadius: 4,
                overflow: 'hidden',
                backgroundColor: '#ffffff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 8px 32px rgba(0, 0, 0, 0.1)',
                border: '3px solid #f4c430',
              }}
            >
              <Image
                src="/logo.png"
                alt="STEM PACTS Logo"
                width={100}
                height={100}
                style={{
                  objectFit: 'contain',
                }}
              />
            </Box>
          </Box>
          <Typography
            variant="h2"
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
            Welcome to STEM PACTS
          </Typography>
          <Typography variant="h5" color="text.secondary" paragraph>
            Supporting Student Success in STEM Education
          </Typography>
          <Typography variant="body1" color="text.secondary" sx={{ maxWidth: 600, mx: 'auto' }}>
            PATHWAYS FOR ACCELERATION, COMPLETION, AND TRANSFER SUCCESS
          </Typography>
        </Box>

        {/* Quick Access Cards */}
        <Typography variant="h4" gutterBottom sx={{ mb: 3, fontWeight: 'medium' }}>
          🚀 Quick Access
        </Typography>

        <Grid container spacing={3}>
          {/* Students Card */}
          <Grid size={{ xs: 12, md: 6, lg: 3 }}>
            <Card
              sx={{
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                transition: 'transform 0.2s, box-shadow 0.2s',
                '&:hover': {
                  transform: 'translateY(-4px)',
                  boxShadow: 4,
                },
              }}
            >
              <CardContent sx={{ flexGrow: 1 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                  <SchoolIcon sx={{ fontSize: 40, mr: 1, color: 'primary.main' }} />
                  <Typography variant="h5" component="h2">
                    Students
                  </Typography>
                </Box>
                <Typography variant="body2" color="text.secondary">
                  Schedule one-on-one tutoring sessions with available tutors
                </Typography>
              </CardContent>
              <CardActions sx={{ p: 2, pt: 0 }}>
                <Button
                  fullWidth
                  variant="contained"
                  size="large"
                  onClick={() => router.push('/student/booking')}
                >
                  Tutor Booking
                </Button>
              </CardActions>
            </Card>
          </Grid>

          {/* Tutors Card */}
          <Grid size={{ xs: 12, md: 6, lg: 3 }}>
            <Card
              sx={{
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                transition: 'transform 0.2s, box-shadow 0.2s',
                '&:hover': {
                  transform: 'translateY(-4px)',
                  boxShadow: 4,
                },
              }}
            >
              <CardContent sx={{ flexGrow: 1 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                  <PersonIcon sx={{ fontSize: 40, mr: 1, color: 'success.main' }} />
                  <Typography variant="h5" component="h2">
                    Tutors
                  </Typography>
                </Box>
                <Typography variant="body2" color="text.secondary">
                  Log tutoring sessions and manage your schedule
                </Typography>
              </CardContent>
              <CardActions sx={{ p: 2, pt: 0 }}>
                <Button
                  fullWidth
                  variant="contained"
                  color="success"
                  size="large"
                  onClick={() => router.push('/tutor/session')}
                >
                  Session Tracker
                </Button>
              </CardActions>
            </Card>
          </Grid>

          {/* Events Card */}
          <Grid size={{ xs: 12, md: 6, lg: 3 }}>
            <Card
              sx={{
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                transition: 'transform 0.2s, box-shadow 0.2s',
                '&:hover': {
                  transform: 'translateY(-4px)',
                  boxShadow: 4,
                },
              }}
            >
              <CardContent sx={{ flexGrow: 1 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                  <EventIcon sx={{ fontSize: 40, mr: 1, color: 'warning.main' }} />
                  <Typography variant="h5" component="h2">
                    Events
                  </Typography>
                </Box>
                <Typography variant="body2" color="text.secondary">
                  Check in to events and track your participation
                </Typography>
              </CardContent>
              <CardActions sx={{ p: 2, pt: 0 }}>
                <Button
                  fullWidth
                  variant="contained"
                  color="warning"
                  size="large"
                  onClick={() => router.push('/events/attendance')}
                >
                  Event Attendance
                </Button>
              </CardActions>
            </Card>
          </Grid>

          {/* Admin Card */}
          <Grid size={{ xs: 12, md: 6, lg: 3 }}>
            <Card
              sx={{
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                transition: 'transform 0.2s, box-shadow 0.2s',
                '&:hover': {
                  transform: 'translateY(-4px)',
                  boxShadow: 4,
                },
              }}
            >
              <CardContent sx={{ flexGrow: 1 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                  <AdminPanelSettingsIcon
                    sx={{ fontSize: 40, mr: 1, color: 'error.main' }}
                  />
                  <Typography variant="h5" component="h2">
                    Administrators
                  </Typography>
                </Box>
                <Typography variant="body2" color="text.secondary">
                  Manage users, events, and system settings
                </Typography>
              </CardContent>
              <CardActions sx={{ p: 2, pt: 0 }}>
                <Button
                  fullWidth
                  variant="contained"
                  color="error"
                  size="large"
                  onClick={() => router.push('/admin')}
                >
                  Admin Dashboard
                </Button>
              </CardActions>
            </Card>
          </Grid>
        </Grid>
      </Box>
    </Container>
  );
}
